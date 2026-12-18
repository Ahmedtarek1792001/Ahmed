import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AuthorizationCompany,
  CatalogCategory,
  CatalogItem,
  DailyDistributionLedger,
  DistributionGroup,
  DistributionHistoryEntry,
  DistributionItem,
  DistributionStatus,
  Driver,
  DriverAuthorization,
  FleetClient,
  InternalStorageRecord,
  normalizeTripPoints,
  SavedDriverLicense,
  ShiftStage,
  ShiftType,
  ShiftVehicleState,
  Trip,
  Vehicle,
  VehicleStatus,
  VehicleType,
  WeeklyTripRecord,
} from '../types/fleet';
import {
  DefaultCatalogSeed,
  DefaultVehicleSeed,
  generateId,
  getLocalDateString,
} from '../data/defaultFleet';
import { db, handleFirestoreError, OperationType } from './firebase';
import { deriveVisitorVaultToken, isValidVisitorUsername } from './visitorAuth';

export interface WorkspaceInfo {
  id: string;
  name: string;
  ownerId: string;
  authorizedUids: string[];
  invitesPaused?: boolean;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function toSafeFirestoreId(rawId: string): string {
  if (rawId && VALID_ID_REGEX.test(rawId) && rawId.length <= 128) {
    return rawId;
  }
  return generateId();
}

function clampStr(val: string | undefined, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampTons(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(10000, Math.round(num * 100) / 100);
}

function clampTripsCount(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(10000, Math.round(num));
}

function clampLicenseDate(val: string | undefined): string {
  const trimmed = String(val ?? '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : '';
}

export async function listUserWorkspaces(uid: string): Promise<WorkspaceInfo[]> {
  const path = 'workspaces';
  try {
    const q = query(
      collection(db, path),
      where('authorizedUids', 'array-contains', uid)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? 'Main Fleet'),
        ownerId: String(data.ownerId ?? ''),
        authorizedUids: Array.isArray(data.authorizedUids)
          ? data.authorizedUids.map(String)
          : [uid],
        invitesPaused: Boolean(data.invitesPaused),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureUserWorkspace(
  uid: string,
  preferredWorkspaceId: string | null,
  localVehicles: Vehicle[],
  localDrivers: Driver[],
  localTrips: Trip[],
  defaultName: string,
  localInternalStorage: InternalStorageRecord[] = [],
  localWeeklyTrips: WeeklyTripRecord[] = [],
  localCatalogItems: CatalogItem[] = []
): Promise<WorkspaceInfo> {
  const existingWorkspaces = await listUserWorkspaces(uid);

  if (existingWorkspaces.length > 0) {
    if (preferredWorkspaceId) {
      const found = existingWorkspaces.find(
        (w) => w.id === preferredWorkspaceId
      );
      if (found) return found;
    }
    const owned = existingWorkspaces.find((w) => w.ownerId === uid);
    return owned ?? existingWorkspaces[0];
  }

  // Check directly if ws-${uid} already exists before creating (prevents setDoc triggering update rule)
  const wsId = `ws-${uid}`;
  const wsPath = `workspaces/${wsId}`;
  const authorizedUids = [uid];

  try {
    const existingSnap = await getDoc(doc(db, 'workspaces', wsId));
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      const existingUids = Array.isArray(data.authorizedUids)
        ? data.authorizedUids.map(String)
        : [];
      const nextUids = existingUids.includes(uid)
        ? existingUids
        : [uid, ...existingUids.filter((id) => id !== uid)].slice(0, 10);
      if (!existingUids.includes(uid)) {
        await updateDoc(doc(db, 'workspaces', wsId), {
          authorizedUids: nextUids,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        id: existingSnap.id,
        name: String(
          data.name ?? (clampStr(defaultName, 80) || 'Main Fleet')
        ),
        ownerId: String(data.ownerId ?? uid),
        authorizedUids: nextUids,
        invitesPaused: Boolean(data.invitesPaused),
      };
    }
  } catch {
    // Document does not exist yet -> proceed to create
  }

  try {
    await setDoc(doc(db, 'workspaces', wsId), {
      name: clampStr(defaultName, 80) || 'Main Fleet',
      ownerId: uid,
      authorizedUids,
      invitesPaused: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, wsPath);
  }

  // Seed initial local data (vehicles, drivers, trips) into Firestore using chunked batches
  const ops: Array<() => void> = [];
  let batch = writeBatch(db);
  let count = 0;

  const commitIfFull = async (force = false) => {
    if (count >= 400 || (force && count > 0)) {
      await batch.commit();
      batch = writeBatch(db);
      count = 0;
    }
  };

  // Remap legacy non-alphanumeric IDs safely so trip references remain intact
  const vehicleIdMap = new Map<string, string>();
  for (const v of localVehicles) {
    const safeId = toSafeFirestoreId(v.id);
    vehicleIdMap.set(v.id, safeId);
  }

  const driverIdMap = new Map<string, string>();
  for (const d of localDrivers) {
    const safeId = toSafeFirestoreId(d.id);
    driverIdMap.set(d.id, safeId);
  }

  try {
    for (const v of localVehicles) {
      const safeId = vehicleIdMap.get(v.id) ?? generateId();
      const ref = doc(db, 'workspaces', wsId, 'vehicles', safeId);
      batch.set(ref, {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        code: clampStr(v.code, 30) || 'V001',
        plate: clampStr(v.plate, 30),
        trailerPlate: clampStr(v.trailerPlate, 30),
        type: v.type === 'flatbed' ? 'flatbed' : 'tipper',
        status:
          v.status === 'maintenance' || v.status === 'stopped'
            ? v.status
            : 'available',
        licenseExpiryDate: clampLicenseDate(v.licenseExpiryDate),
        trailerLicenseExpiryDate: clampLicenseDate(v.trailerLicenseExpiryDate),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const d of localDrivers) {
      const safeId = driverIdMap.get(d.id) ?? generateId();
      const ref = doc(db, 'workspaces', wsId, 'drivers', safeId);
      batch.set(ref, {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        name: clampStr(d.name, 80) || 'Driver',
        phone: clampStr(d.phone, 30),
        status:
          d.status === 'leave' || d.status === 'stopped'
            ? d.status
            : 'available',
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const tr of localTrips) {
      const safeId = toSafeFirestoreId(tr.id);
      const safeTruckId = toSafeFirestoreId(
        vehicleIdMap.get(tr.truckId) ?? tr.truckId
      );
      const safeDriverId = toSafeFirestoreId(
        driverIdMap.get(tr.driverId) ?? tr.driverId
      );
      const safeDate =
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tr.date)
          ? tr.date
          : new Date().toISOString().slice(0, 10);

      const ref = doc(db, 'workspaces', wsId, 'trips', safeId);
      batch.set(ref, {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        date: safeDate,
        time: clampStr(tr.time, 30),
        truckId: safeTruckId,
        truck: clampStr(tr.truck, 30) || 'V001',
        driverId: safeDriverId,
        driver: clampStr(tr.driver, 80) || 'Driver',
        cargo: clampStr(tr.cargo, 100),
        item: clampStr(tr.item, 100),
        berth: clampStr(tr.berth, 60),
        destination: clampStr(tr.destination, 100),
        tons: clampTons(tr.tons),
        shift: tr.shift === 'night' ? 'night' : 'morning',
        points: normalizeTripPoints(tr.points),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of localInternalStorage) {
      const safeId = toSafeFirestoreId(rec.id);
      const safeDate =
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
          ? rec.date
          : getLocalDateString();
      const ref = doc(db, 'workspaces', wsId, 'internalStorage', safeId);
      batch.set(ref, {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        date: safeDate,
        truckNumber: clampStr(rec.truckNumber, 40) || 'V001',
        driverName: clampStr(rec.driverName, 80) || 'Driver',
        tripsCount: clampTripsCount(rec.tripsCount),
        vesselName: clampStr(rec.vesselName, 100),
        cargoType: clampStr(rec.cargoType, 100),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of localWeeklyTrips) {
      const safeId = toSafeFirestoreId(rec.id);
      const safeDate =
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
          ? rec.date
          : getLocalDateString();
      const ref = doc(db, 'workspaces', wsId, 'weeklyTrips', safeId);
      batch.set(ref, {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        date: safeDate,
        truckCode: clampStr(rec.truckCode, 40) || 'V001',
        driverName: clampStr(rec.driverName, 80) || 'Driver',
        distribution: clampStr(rec.distribution, 120) || '-',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const item of localCatalogItems) {
      const safeId = toSafeFirestoreId(item.id);
      const cleanName = clampStr(item.name, 120);
      if (!cleanName) continue;
      const cat: CatalogCategory =
        item.category === 'vessel' ||
        item.category === 'item' ||
        item.category === 'berth'
          ? item.category
          : 'destination';
      const payload: Record<string, unknown> = {
        workspaceId: wsId,
        ownerId: uid,
        authorizedUids,
        category: cat,
        name: cleanName,
        notes: clampStr(item.notes, 160),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cat === 'destination') {
        payload.defaultPoints = normalizeTripPoints(item.defaultPoints);
      }
      const ref = doc(db, 'workspaces', wsId, 'catalogItems', safeId);
      batch.set(ref, payload);
      count++;
      await commitIfFull();
    }

    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }

  void ops;
  return {
    id: wsId,
    name: clampStr(defaultName, 80) || 'Main Fleet',
    ownerId: uid,
    authorizedUids,
    invitesPaused: false,
  };
}

export function subscribeWorkspaceData(
  workspaceId: string,
  uid: string,
  onVehicles: (vehicles: Vehicle[]) => void,
  onDrivers: (drivers: Driver[]) => void,
  onTrips: (trips: Trip[]) => void,
  onWorkspaceMeta: (ws: WorkspaceInfo | null) => void,
  onPermissionDenied?: () => void,
  onInternalStorage?: (records: InternalStorageRecord[]) => void,
  onWeeklyTrips?: (records: WeeklyTripRecord[]) => void,
  onCatalogItems?: (items: CatalogItem[]) => void,
  onAuthorizations?: (items: DriverAuthorization[]) => void,
  onSavedLicenses?: (items: SavedDriverLicense[]) => void,
  onShiftStates?: (items: ShiftVehicleState[]) => void,
  onClients?: (items: FleetClient[]) => void,
  onDailyLedgers?: (items: DailyDistributionLedger[]) => void,
  onDistributionGroups?: (items: DistributionGroup[]) => void,
  onDistributionItems?: (items: DistributionItem[]) => void,
  onDistributionHistory?: (items: DistributionHistoryEntry[]) => void
): () => void {
  const handleListenerError = (
    err: unknown,
    op: OperationType,
    path: string
  ) => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      onPermissionDenied?.();
      return;
    }
    console.error('Firestore listener error:', op, path, err);
  };

  const wsPath = `workspaces/${workspaceId}`;
  const unsubWs = onSnapshot(
    doc(db, 'workspaces', workspaceId),
    (snap) => {
      if (!snap.exists()) {
        onWorkspaceMeta(null);
        return;
      }
      const data = snap.data();
      onWorkspaceMeta({
        id: snap.id,
        name: String(data.name ?? 'Main Fleet'),
        ownerId: String(data.ownerId ?? ''),
        authorizedUids: Array.isArray(data.authorizedUids)
          ? data.authorizedUids.map(String)
          : [],
        invitesPaused: Boolean(data.invitesPaused),
      });
    },
    (err) => handleListenerError(err, OperationType.GET, wsPath)
  );

  const vehiclesPath = `workspaces/${workspaceId}/vehicles`;
  const unsubVehicles = onSnapshot(
    query(
      collection(db, vehiclesPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: Vehicle[] = snap.docs
        .map((d) => {
          const data = d.data();
          const licenseExpiryDate = clampLicenseDate(
            typeof data.licenseExpiryDate === 'string'
              ? data.licenseExpiryDate
              : undefined
          );
          const trailerLicenseExpiryDate = clampLicenseDate(
            typeof data.trailerLicenseExpiryDate === 'string'
              ? data.trailerLicenseExpiryDate
              : undefined
          );
          const trailerPlate = clampStr(
            typeof data.trailerPlate === 'string' ? data.trailerPlate : '',
            30
          );
          return {
            id: d.id,
            code: String(data.code ?? ''),
            plate: String(data.plate ?? ''),
            ...(trailerPlate ? { trailerPlate } : {}),
            type: (data.type === 'flatbed' ? 'flatbed' : 'tipper') as VehicleType,
            status: (data.status === 'maintenance' || data.status === 'stopped'
              ? data.status
              : 'available') as VehicleStatus,
            ...(licenseExpiryDate ? { licenseExpiryDate } : {}),
            ...(trailerLicenseExpiryDate ? { trailerLicenseExpiryDate } : {}),
          };
        })
        .sort((a, b) => a.code.localeCompare(b.code));
      onVehicles(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, vehiclesPath)
  );

  const driversPath = `workspaces/${workspaceId}/drivers`;
  const unsubDrivers = onSnapshot(
    query(
      collection(db, driversPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: Driver[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            phone: String(data.phone ?? ''),
            status: (data.status === 'leave' || data.status === 'stopped'
              ? data.status
              : 'available') as Driver['status'],
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onDrivers(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, driversPath)
  );

  const tripsPath = `workspaces/${workspaceId}/trips`;
  const unsubTrips = onSnapshot(
    query(
      collection(db, tripsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const withSort = snap.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          data.createdAt &&
          typeof data.createdAt === 'object' &&
          typeof data.createdAt.toMillis === 'function'
            ? (data.createdAt.toMillis() as number)
            : 0;
        const trip: Trip = {
          id: d.id,
          date: String(data.date ?? ''),
          time: String(data.time ?? ''),
          truckId: String(data.truckId ?? ''),
          truck: String(data.truck ?? ''),
          driverId: String(data.driverId ?? ''),
          driver: String(data.driver ?? ''),
          cargo: String(data.cargo ?? ''),
          item: String(data.item ?? ''),
          berth: String(data.berth ?? ''),
          destination: String(data.destination ?? ''),
          tons: Number(data.tons) || 0,
          shift: (data.shift === 'night' ? 'night' : 'morning') as ShiftType,
          points: normalizeTripPoints(data.points),
        };
        return { trip, createdAtMs };
      });
      withSort.sort((a, b) => {
        const dateCmp = a.trip.date.localeCompare(b.trip.date);
        if (dateCmp !== 0) return dateCmp;
        if (a.createdAtMs !== b.createdAtMs) {
          return a.createdAtMs - b.createdAtMs;
        }
        return a.trip.time.localeCompare(b.trip.time);
      });
      onTrips(withSort.map((entry) => entry.trip));
    },
    (err) => handleListenerError(err, OperationType.LIST, tripsPath)
  );

  const internalStoragePath = `workspaces/${workspaceId}/internalStorage`;
  const unsubInternalStorage = onSnapshot(
    query(
      collection(db, internalStoragePath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const withSort = snap.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          data.createdAt &&
          typeof data.createdAt === 'object' &&
          typeof data.createdAt.toMillis === 'function'
            ? (data.createdAt.toMillis() as number)
            : 0;
        const record: InternalStorageRecord = {
          id: d.id,
          date: String(data.date ?? ''),
          truckNumber: String(data.truckNumber ?? ''),
          driverName: String(data.driverName ?? ''),
          tripsCount: clampTripsCount(Number(data.tripsCount) || 0),
          vesselName: String(data.vesselName ?? ''),
          cargoType: String(data.cargoType ?? ''),
        };
        return { record, createdAtMs };
      });
      withSort.sort((a, b) => {
        const dateCmp = b.record.date.localeCompare(a.record.date);
        if (dateCmp !== 0) return dateCmp;
        return b.createdAtMs - a.createdAtMs;
      });
      onInternalStorage?.(withSort.map((entry) => entry.record));
    },
    (err) => handleListenerError(err, OperationType.LIST, internalStoragePath)
  );

  const weeklyTripsPath = `workspaces/${workspaceId}/weeklyTrips`;
  const unsubWeeklyTrips = onSnapshot(
    query(
      collection(db, weeklyTripsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const withSort = snap.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          data.createdAt &&
          typeof data.createdAt === 'object' &&
          typeof data.createdAt.toMillis === 'function'
            ? (data.createdAt.toMillis() as number)
            : 0;
        const record: WeeklyTripRecord = {
          id: d.id,
          date: String(data.date ?? ''),
          truckCode: String(data.truckCode ?? ''),
          driverName: String(data.driverName ?? ''),
          distribution: String(data.distribution ?? ''),
        };
        return { record, createdAtMs };
      });
      withSort.sort((a, b) => {
        const dateCmp = b.record.date.localeCompare(a.record.date);
        if (dateCmp !== 0) return dateCmp;
        return b.createdAtMs - a.createdAtMs;
      });
      onWeeklyTrips?.(withSort.map((entry) => entry.record));
    },
    (err) => handleListenerError(err, OperationType.LIST, weeklyTripsPath)
  );

  const catalogItemsPath = `workspaces/${workspaceId}/catalogItems`;
  const unsubCatalogItems = onSnapshot(
    query(
      collection(db, catalogItemsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: CatalogItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          const category: CatalogCategory =
            data.category === 'vessel' ||
            data.category === 'item' ||
            data.category === 'berth'
              ? data.category
              : 'destination';
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            160
          );
          return {
            id: d.id,
            category,
            name: String(data.name ?? ''),
            ...(category === 'destination'
              ? { defaultPoints: normalizeTripPoints(data.defaultPoints) }
              : {}),
            ...(notes ? { notes } : {}),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onCatalogItems?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, catalogItemsPath)
  );

  const authorizationsPath = `workspaces/${workspaceId}/authorizations`;
  const unsubAuthorizations = onSnapshot(
    query(
      collection(db, authorizationsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const withSort = snap.docs.map((d) => {
        const data = d.data();
        const createdAtMs =
          data.createdAt &&
          typeof data.createdAt === 'object' &&
          typeof data.createdAt.toMillis === 'function'
            ? (data.createdAt.toMillis() as number)
            : 0;
        const company: AuthorizationCompany =
          data.company === 'bustan' ? 'bustan' : 'manasek';
        const nationalId = clampStr(
          typeof data.nationalId === 'string' ? data.nationalId : '',
          25
        );
        const truckCode = clampStr(
          typeof data.truckCode === 'string' ? data.truckCode : '',
          30
        );
        const item: DriverAuthorization = {
          id: d.id,
          company,
          driverName: String(data.driverName ?? ''),
          vehiclePlate: String(data.vehiclePlate ?? ''),
          trailerPlate: String(data.trailerPlate ?? ''),
          startDate: String(data.startDate ?? ''),
          endDate: String(data.endDate ?? ''),
          ...(nationalId ? { nationalId } : {}),
          ...(truckCode ? { truckCode } : {}),
          showStamp: data.showStamp !== false,
        };
        return { item, createdAtMs };
      });
      withSort.sort((a, b) => {
        if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
        return b.item.startDate.localeCompare(a.item.startDate);
      });
      onAuthorizations?.(withSort.map((entry) => entry.item));
    },
    (err) => handleListenerError(err, OperationType.LIST, authorizationsPath)
  );

  const savedLicensesPath = `workspaces/${workspaceId}/savedLicenses`;
  const unsubSavedLicenses = onSnapshot(
    query(
      collection(db, savedLicensesPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: SavedDriverLicense[] = snap.docs
        .map((d) => {
          const data = d.data();
          const updatedAtMs =
            data.updatedAt &&
            typeof data.updatedAt === 'object' &&
            typeof data.updatedAt.toMillis === 'function'
              ? (data.updatedAt.toMillis() as number)
              : 0;
          const company: AuthorizationCompany =
            data.company === 'bustan' ? 'bustan' : 'manasek';
          const truckCode = clampStr(
            typeof data.truckCode === 'string' ? data.truckCode : '',
            30
          );
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            160
          );
          const photoFingerprints = Array.isArray(data.photoFingerprints)
            ? data.photoFingerprints
                .map((s: unknown) => clampStr(String(s ?? ''), 80))
                .filter(Boolean)
                .slice(0, 8)
            : [];
          return {
            id: d.id,
            company,
            driverName: String(data.driverName ?? ''),
            nationalId: clampStr(
              typeof data.nationalId === 'string' ? data.nationalId : '',
              25
            ),
            vehiclePlate: clampStr(
              typeof data.vehiclePlate === 'string' ? data.vehiclePlate : '',
              40
            ),
            trailerPlate: clampStr(
              typeof data.trailerPlate === 'string' ? data.trailerPlate : '',
              40
            ),
            ...(truckCode ? { truckCode } : {}),
            photoFingerprints,
            ...(notes ? { notes } : {}),
            updatedAtMs,
          };
        })
        .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onSavedLicenses?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, savedLicensesPath)
  );

  const shiftStatesPath = `workspaces/${workspaceId}/shiftStates`;
  const unsubShiftStates = onSnapshot(
    query(
      collection(db, shiftStatesPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: ShiftVehicleState[] = snap.docs.map((d) => {
        const data = d.data();
        const rawStage = String(data.stage ?? 'yard');
        const stage: ShiftStage =
          rawStage === 'loading' ||
          rawStage === 'transit' ||
          rawStage === 'unloading' ||
          rawStage === 'maintenance'
            ? rawStage
            : 'yard';
        const nextAssignment = clampStr(
          typeof data.nextAssignment === 'string' ? data.nextAssignment : '',
          160
        );
        const notes = clampStr(
          typeof data.notes === 'string' ? data.notes : '',
          160
        );
        const updatedByName = clampStr(
          typeof data.updatedByName === 'string' ? data.updatedByName : '',
          80
        );
        return {
          id: d.id,
          vehicleId: clampStr(
            typeof data.vehicleId === 'string' ? data.vehicleId : d.id,
            128
          ),
          stage,
          driverName: clampStr(
            typeof data.driverName === 'string' ? data.driverName : '',
            80
          ),
          cargo: clampStr(
            typeof data.cargo === 'string' ? data.cargo : '',
            100
          ),
          item: clampStr(
            typeof data.item === 'string' ? data.item : '',
            100
          ),
          berth: clampStr(
            typeof data.berth === 'string' ? data.berth : '',
            60
          ),
          destination: clampStr(
            typeof data.destination === 'string' ? data.destination : '',
            100
          ),
          shift: (data.shift === 'night' ? 'night' : 'morning') as ShiftType,
          stageStartedAtMs:
            typeof data.stageStartedAtMs === 'number' &&
            Number.isFinite(data.stageStartedAtMs) &&
            data.stageStartedAtMs >= 0
              ? Math.min(data.stageStartedAtMs, 9999999999999)
              : Date.now(),
          ...(nextAssignment ? { nextAssignment } : {}),
          ...(notes ? { notes } : {}),
          ...(updatedByName ? { updatedByName } : {}),
        };
      });
      onShiftStates?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, shiftStatesPath)
  );

  const clientsPath = `workspaces/${workspaceId}/clients`;
  const unsubClients = onSnapshot(
    query(
      collection(db, clientsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: FleetClient[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs =
            data.createdAt &&
            typeof data.createdAt === 'object' &&
            typeof data.createdAt.toMillis === 'function'
              ? (data.createdAt.toMillis() as number)
              : 0;
          const updatedAtMs =
            data.updatedAt &&
            typeof data.updatedAt === 'object' &&
            typeof data.updatedAt.toMillis === 'function'
              ? (data.updatedAt.toMillis() as number)
              : 0;
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            200
          );
          return {
            id: d.id,
            name: String(data.name ?? ''),
            ...(notes ? { notes } : {}),
            createdByName: clampStr(
              typeof data.createdByName === 'string' ? data.createdByName : '',
              80
            ),
            updatedByName: clampStr(
              typeof data.updatedByName === 'string' ? data.updatedByName : '',
              80
            ),
            createdAtMs,
            updatedAtMs,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      onClients?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, clientsPath)
  );

  const dailyLedgersPath = `workspaces/${workspaceId}/dailyLedgers`;
  const unsubDailyLedgers = onSnapshot(
    query(
      collection(db, dailyLedgersPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: DailyDistributionLedger[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs =
            data.createdAt &&
            typeof data.createdAt === 'object' &&
            typeof data.createdAt.toMillis === 'function'
              ? (data.createdAt.toMillis() as number)
              : 0;
          const updatedAtMs =
            data.updatedAt &&
            typeof data.updatedAt === 'object' &&
            typeof data.updatedAt.toMillis === 'function'
              ? (data.updatedAt.toMillis() as number)
              : 0;
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            300
          );
          const copiedFromDate = clampLicenseDate(
            typeof data.copiedFromDate === 'string' ? data.copiedFromDate : ''
          );
          return {
            id: d.id,
            date: String(data.date ?? d.id),
            ...(notes ? { notes } : {}),
            ...(copiedFromDate ? { copiedFromDate } : {}),
            createdByName: clampStr(
              typeof data.createdByName === 'string' ? data.createdByName : '',
              80
            ),
            updatedByName: clampStr(
              typeof data.updatedByName === 'string' ? data.updatedByName : '',
              80
            ),
            createdAtMs,
            updatedAtMs,
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      onDailyLedgers?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, dailyLedgersPath)
  );

  const distGroupsPath = `workspaces/${workspaceId}/distributionGroups`;
  const unsubDistGroups = onSnapshot(
    query(
      collection(db, distGroupsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: DistributionGroup[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs =
            data.createdAt &&
            typeof data.createdAt === 'object' &&
            typeof data.createdAt.toMillis === 'function'
              ? (data.createdAt.toMillis() as number)
              : 0;
          const updatedAtMs =
            data.updatedAt &&
            typeof data.updatedAt === 'object' &&
            typeof data.updatedAt.toMillis === 'function'
              ? (data.updatedAt.toMillis() as number)
              : 0;
          const cargoType = clampStr(
            typeof data.cargoType === 'string' ? data.cargoType : '',
            100
          );
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            240
          );
          return {
            id: d.id,
            date: String(data.date ?? ''),
            clientId: String(data.clientId ?? ''),
            clientName: String(data.clientName ?? ''),
            ...(cargoType ? { cargoType } : {}),
            orderIndex: Math.max(0, Number(data.orderIndex) || 0),
            ...(notes ? { notes } : {}),
            createdByName: clampStr(
              typeof data.createdByName === 'string' ? data.createdByName : '',
              80
            ),
            updatedByName: clampStr(
              typeof data.updatedByName === 'string' ? data.updatedByName : '',
              80
            ),
            createdAtMs,
            updatedAtMs,
          };
        })
        .sort((a, b) => {
          const dateCmp = b.date.localeCompare(a.date);
          if (dateCmp !== 0) return dateCmp;
          if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
          return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
        });
      onDistributionGroups?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, distGroupsPath)
  );

  const distItemsPath = `workspaces/${workspaceId}/distributionItems`;
  const unsubDistItems = onSnapshot(
    query(
      collection(db, distItemsPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: DistributionItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          const rawStatus = String(data.status ?? 'loading_vessel');
          const status: DistributionStatus =
            rawStatus === 'en_route' ||
            rawStatus === 'unloading' ||
            rawStatus === 'returning'
              ? rawStatus
              : 'loading_vessel';
          const trailerPlate = clampStr(
            typeof data.trailerPlate === 'string' ? data.trailerPlate : '',
            40
          );
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            240
          );
          const createdAtMs =
            data.createdAt &&
            typeof data.createdAt === 'object' &&
            typeof data.createdAt.toMillis === 'function'
              ? (data.createdAt.toMillis() as number)
              : 0;
          const updatedAtMs =
            data.updatedAt &&
            typeof data.updatedAt === 'object' &&
            typeof data.updatedAt.toMillis === 'function'
              ? (data.updatedAt.toMillis() as number)
              : 0;
          return {
            id: d.id,
            date: String(data.date ?? ''),
            groupId: String(data.groupId ?? ''),
            clientId: String(data.clientId ?? ''),
            clientName: String(data.clientName ?? ''),
            driverId: String(data.driverId ?? ''),
            driverName: String(data.driverName ?? ''),
            vehicleId: String(data.vehicleId ?? ''),
            vehicleCode: String(data.vehicleCode ?? ''),
            vehiclePlate: String(data.vehiclePlate ?? ''),
            ...(trailerPlate ? { trailerPlate } : {}),
            status,
            statusStartedAtMs: Math.max(0, Number(data.statusStartedAtMs) || 0),
            unloadingStartedAtMs: Math.max(
              0,
              Number(data.unloadingStartedAtMs) || 0
            ),
            unloadingTotalMs: Math.max(0, Number(data.unloadingTotalMs) || 0),
            orderIndex: Math.max(0, Number(data.orderIndex) || 0),
            ...(notes ? { notes } : {}),
            createdByName: clampStr(
              typeof data.createdByName === 'string' ? data.createdByName : '',
              80
            ),
            updatedByName: clampStr(
              typeof data.updatedByName === 'string' ? data.updatedByName : '',
              80
            ),
            createdAtMs,
            updatedAtMs,
          };
        })
        .sort((a, b) => {
          if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
          return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
        });
      onDistributionItems?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, distItemsPath)
  );

  const distHistoryPath = `workspaces/${workspaceId}/distributionHistory`;
  const unsubDistHistory = onSnapshot(
    query(
      collection(db, distHistoryPath),
      where('authorizedUids', 'array-contains', uid)
    ),
    (snap) => {
      const list: DistributionHistoryEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          const rawFrom = String(data.fromStatus ?? '');
          const fromStatus: DistributionStatus | '' =
            rawFrom === 'loading_vessel' ||
            rawFrom === 'en_route' ||
            rawFrom === 'unloading' ||
            rawFrom === 'returning'
              ? rawFrom
              : '';
          const rawTo = String(data.toStatus ?? 'loading_vessel');
          const toStatus: DistributionStatus =
            rawTo === 'en_route' ||
            rawTo === 'unloading' ||
            rawTo === 'returning'
              ? rawTo
              : 'loading_vessel';
          const notes = clampStr(
            typeof data.notes === 'string' ? data.notes : '',
            240
          );
          return {
            id: d.id,
            date: String(data.date ?? ''),
            itemId: String(data.itemId ?? ''),
            groupId: String(data.groupId ?? ''),
            clientId: String(data.clientId ?? ''),
            clientName: String(data.clientName ?? ''),
            vehicleId: String(data.vehicleId ?? ''),
            vehicleCode: String(data.vehicleCode ?? ''),
            vehiclePlate: String(data.vehiclePlate ?? ''),
            driverName: String(data.driverName ?? ''),
            fromStatus,
            toStatus,
            durationMs: Math.max(0, Number(data.durationMs) || 0),
            changedAtMs: Math.max(0, Number(data.changedAtMs) || 0),
            changedByName: clampStr(
              typeof data.changedByName === 'string' ? data.changedByName : '',
              80
            ),
            changedByUid: String(data.changedByUid ?? ''),
            ...(notes ? { notes } : {}),
          };
        })
        .sort((a, b) => b.changedAtMs - a.changedAtMs);
      onDistributionHistory?.(list);
    },
    (err) => handleListenerError(err, OperationType.LIST, distHistoryPath)
  );

  return () => {
    unsubWs();
    unsubVehicles();
    unsubDrivers();
    unsubTrips();
    unsubInternalStorage();
    unsubWeeklyTrips();
    unsubCatalogItems();
    unsubAuthorizations();
    unsubSavedLicenses();
    unsubShiftStates();
    unsubClients();
    unsubDailyLedgers();
    unsubDistGroups();
    unsubDistItems();
    unsubDistHistory();
  };
}

// =========================
// CRUD Operations
// =========================

export async function createVehicleDoc(
  ws: WorkspaceInfo,
  vehicle: Vehicle
): Promise<void> {
  const path = `workspaces/${ws.id}/vehicles/${vehicle.id}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'vehicles', vehicle.id), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      code: clampStr(vehicle.code, 30),
      plate: clampStr(vehicle.plate, 30),
      trailerPlate: clampStr(vehicle.trailerPlate, 30),
      type: vehicle.type,
      status: vehicle.status,
      licenseExpiryDate: clampLicenseDate(vehicle.licenseExpiryDate),
      trailerLicenseExpiryDate: clampLicenseDate(
        vehicle.trailerLicenseExpiryDate
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVehicleDoc(
  wsId: string,
  vehicleId: string,
  patch: Partial<Vehicle>
): Promise<void> {
  const path = `workspaces/${wsId}/vehicles/${vehicleId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.code !== undefined) payload.code = clampStr(patch.code, 30);
  if (patch.plate !== undefined) payload.plate = clampStr(patch.plate, 30);
  if (patch.trailerPlate !== undefined) {
    payload.trailerPlate = clampStr(patch.trailerPlate, 30);
  }
  if (patch.type !== undefined) payload.type = patch.type;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.licenseExpiryDate !== undefined) {
    payload.licenseExpiryDate = clampLicenseDate(patch.licenseExpiryDate);
  }
  if (patch.trailerLicenseExpiryDate !== undefined) {
    payload.trailerLicenseExpiryDate = clampLicenseDate(
      patch.trailerLicenseExpiryDate
    );
  }
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'vehicles', vehicleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVehicleDoc(
  wsId: string,
  vehicleId: string
): Promise<void> {
  const path = `workspaces/${wsId}/vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreVehiclesBatch(
  ws: WorkspaceInfo,
  additions: Vehicle[]
): Promise<void> {
  if (additions.length === 0) return;
  const path = `workspaces/${ws.id}/vehicles`;
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const v of additions) {
      batch.set(doc(db, 'workspaces', ws.id, 'vehicles', v.id), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        code: clampStr(v.code, 30),
        plate: clampStr(v.plate, 30),
        trailerPlate: clampStr(v.trailerPlate, 30),
        type: v.type,
        status: v.status,
        licenseExpiryDate: clampLicenseDate(v.licenseExpiryDate),
        trailerLicenseExpiryDate: clampLicenseDate(v.trailerLicenseExpiryDate),
        updatedAt: serverTimestamp(),
      });
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDefault46FleetLicenses(
  ws: WorkspaceInfo,
  existingVehicles: Vehicle[],
  seeds: DefaultVehicleSeed[]
): Promise<number> {
  const path = `workspaces/${ws.id}/vehicles`;
  const byCode = new Map<string, Vehicle>();
  for (const v of existingVehicles) {
    const key = v.code.trim().toUpperCase();
    if (key) byCode.set(key, v);
  }

  const findExisting = (seedCode: string): Vehicle | undefined => {
    const upper = seedCode.toUpperCase();
    const direct = byCode.get(upper);
    if (direct) return direct;
    const unpaddedM = upper.replace(/^M0([1-9][0-9])$/, 'M$1');
    if (unpaddedM !== upper) {
      const mMatch = byCode.get(unpaddedM);
      if (mMatch) return mMatch;
    }
    const unpaddedB = upper.replace(/^B0([1-9][0-9])$/, 'B$1');
    if (unpaddedB !== upper) {
      return byCode.get(unpaddedB);
    }
    return undefined;
  };

  const hasBulkLicenses =
    existingVehicles.filter((v) =>
      Boolean(v.licenseExpiryDate || v.trailerLicenseExpiryDate)
    ).length >= 15;

  try {
    let batch = writeBatch(db);
    let opsInBatch = 0;
    let totalChanged = 0;

    const flushIfNeeded = async (force = false) => {
      if (opsInBatch >= 400 || (force && opsInBatch > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    };

    for (const seed of seeds) {
      const existing = findExisting(seed.code);
      const nextTruckDate = clampLicenseDate(seed.licenseExpiryDate);
      const nextTrailerDate = clampLicenseDate(seed.trailerLicenseExpiryDate);
      const nextTrailerPlate = clampStr(seed.trailerPlate, 30);

      if (!existing) {
        const newId = generateId();
        batch.set(doc(db, 'workspaces', ws.id, 'vehicles', newId), {
          workspaceId: ws.id,
          ownerId: ws.ownerId,
          authorizedUids: ws.authorizedUids,
          code: clampStr(seed.code, 30),
          plate: clampStr(seed.plate, 30),
          trailerPlate: nextTrailerPlate,
          type: seed.type,
          status: 'available',
          licenseExpiryDate: nextTruckDate,
          trailerLicenseExpiryDate: nextTrailerDate,
          updatedAt: serverTimestamp(),
        });
        opsInBatch++;
        totalChanged++;
        await flushIfNeeded();
        continue;
      }

      const curTruckDate = clampLicenseDate(existing.licenseExpiryDate);
      const curTrailerDate = clampLicenseDate(existing.trailerLicenseExpiryDate);
      const curTrailerPlate = clampStr(existing.trailerPlate, 30);
      const curPlate = clampStr(existing.plate, 30);
      const nextPlate = clampStr(seed.plate, 30);
      const nextPlateDigits = nextPlate.replace(/\D/g, '');

      const patchPayload: Record<string, unknown> = {};
      if (
        nextPlate &&
        (!curPlate ||
          (nextPlateDigits && curPlate === nextPlateDigits) ||
          !/[\u0600-\u06FFa-zA-Z]/.test(curPlate))
      ) {
        patchPayload.plate = nextPlate;
      }
      if (!curTrailerPlate && nextTrailerPlate) {
        patchPayload.trailerPlate = nextTrailerPlate;
      }
      if (!hasBulkLicenses) {
        if (nextTruckDate && curTruckDate !== nextTruckDate) {
          patchPayload.licenseExpiryDate = nextTruckDate;
        }
        if (nextTrailerDate && curTrailerDate !== nextTrailerDate) {
          patchPayload.trailerLicenseExpiryDate = nextTrailerDate;
        }
      } else {
        if (!curTruckDate && nextTruckDate) {
          patchPayload.licenseExpiryDate = nextTruckDate;
        }
        if (!curTrailerDate && nextTrailerDate) {
          patchPayload.trailerLicenseExpiryDate = nextTrailerDate;
        }
      }

      if (Object.keys(patchPayload).length > 0) {
        patchPayload.updatedAt = serverTimestamp();
        batch.update(
          doc(db, 'workspaces', ws.id, 'vehicles', existing.id),
          patchPayload
        );
        opsInBatch++;
        totalChanged++;
        await flushIfNeeded();
      }
    }

    await flushIfNeeded(true);
    return totalChanged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createDriverDoc(
  ws: WorkspaceInfo,
  driver: Driver
): Promise<void> {
  const path = `workspaces/${ws.id}/drivers/${driver.id}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'drivers', driver.id), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      name: clampStr(driver.name, 80),
      phone: clampStr(driver.phone, 30),
      status: driver.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDriverDoc(
  wsId: string,
  driverId: string,
  patch: Partial<Driver>
): Promise<void> {
  const path = `workspaces/${wsId}/drivers/${driverId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 80);
  if (patch.phone !== undefined) payload.phone = clampStr(patch.phone, 30);
  if (patch.status !== undefined) payload.status = patch.status;
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'drivers', driverId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDriverDoc(
  wsId: string,
  driverId: string
): Promise<void> {
  const path = `workspaces/${wsId}/drivers/${driverId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'drivers', driverId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTripDoc(
  ws: WorkspaceInfo,
  uid: string,
  trip: Trip
): Promise<void> {
  const safeTripId = toSafeFirestoreId(trip.id);
  const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trip.date)
    ? trip.date
    : getLocalDateString();
  const path = `workspaces/${ws.id}/trips/${safeTripId}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'trips', safeTripId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      time: clampStr(trip.time, 30),
      truckId: toSafeFirestoreId(trip.truckId),
      truck: clampStr(trip.truck, 30) || 'V001',
      driverId: toSafeFirestoreId(trip.driverId),
      driver: clampStr(trip.driver, 80),
      cargo: clampStr(trip.cargo, 100),
      item: clampStr(trip.item, 100),
      berth: clampStr(trip.berth, 60),
      destination: clampStr(trip.destination, 100),
      tons: clampTons(trip.tons),
      shift: trip.shift === 'night' ? 'night' : 'morning',
      points: normalizeTripPoints(trip.points),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTripDoc(
  wsId: string,
  tripId: string,
  patch: Partial<Trip>
): Promise<void> {
  const path = `workspaces/${wsId}/trips/${tripId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (
    patch.date !== undefined &&
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(patch.date)
  ) {
    payload.date = patch.date;
  }
  if (patch.time !== undefined) payload.time = clampStr(patch.time, 30);
  if (patch.truckId !== undefined)
    payload.truckId = toSafeFirestoreId(patch.truckId);
  if (patch.truck !== undefined)
    payload.truck = clampStr(patch.truck, 30) || 'V001';
  if (patch.driverId !== undefined)
    payload.driverId = toSafeFirestoreId(patch.driverId);
  if (patch.driver !== undefined) payload.driver = clampStr(patch.driver, 80);
  if (patch.cargo !== undefined) payload.cargo = clampStr(patch.cargo, 100);
  if (patch.item !== undefined) payload.item = clampStr(patch.item, 100);
  if (patch.berth !== undefined) payload.berth = clampStr(patch.berth, 60);
  if (patch.destination !== undefined)
    payload.destination = clampStr(patch.destination, 100);
  if (patch.tons !== undefined) payload.tons = clampTons(patch.tons);
  if (patch.shift !== undefined)
    payload.shift = patch.shift === 'night' ? 'night' : 'morning';
  if (patch.points !== undefined)
    payload.points = normalizeTripPoints(patch.points);

  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'trips', tripId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTripDoc(
  wsId: string,
  tripId: string
): Promise<void> {
  const path = `workspaces/${wsId}/trips/${tripId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'trips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearTripsByIdsBatch(
  wsId: string,
  tripIds: string[]
): Promise<void> {
  if (tripIds.length === 0) return;
  const path = `workspaces/${wsId}/trips`;
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const id of tripIds) {
      batch.delete(doc(db, 'workspaces', wsId, 'trips', id));
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createInternalStorageDoc(
  ws: WorkspaceInfo,
  uid: string,
  record: InternalStorageRecord
): Promise<void> {
  const path = `workspaces/${ws.id}/internalStorage/${record.id}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'internalStorage', record.id), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: record.date,
      truckNumber: clampStr(record.truckNumber, 40),
      driverName: clampStr(record.driverName, 80),
      tripsCount: clampTripsCount(record.tripsCount),
      vesselName: clampStr(record.vesselName, 100),
      cargoType: clampStr(record.cargoType, 100),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInternalStorageDoc(
  wsId: string,
  recordId: string,
  patch: Partial<InternalStorageRecord>
): Promise<void> {
  const path = `workspaces/${wsId}/internalStorage/${recordId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.date !== undefined) payload.date = patch.date;
  if (patch.truckNumber !== undefined)
    payload.truckNumber = clampStr(patch.truckNumber, 40);
  if (patch.driverName !== undefined)
    payload.driverName = clampStr(patch.driverName, 80);
  if (patch.tripsCount !== undefined)
    payload.tripsCount = clampTripsCount(patch.tripsCount);
  if (patch.vesselName !== undefined)
    payload.vesselName = clampStr(patch.vesselName, 100);
  if (patch.cargoType !== undefined)
    payload.cargoType = clampStr(patch.cargoType, 100);

  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'internalStorage', recordId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInternalStorageDoc(
  wsId: string,
  recordId: string
): Promise<void> {
  const path = `workspaces/${wsId}/internalStorage/${recordId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'internalStorage', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createWeeklyTripDoc(
  ws: WorkspaceInfo,
  uid: string,
  record: WeeklyTripRecord
): Promise<void> {
  const path = `workspaces/${ws.id}/weeklyTrips/${record.id}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'weeklyTrips', record.id), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: record.date,
      truckCode: clampStr(record.truckCode, 40) || 'V001',
      driverName: clampStr(record.driverName, 80) || 'Driver',
      distribution: clampStr(record.distribution, 120) || '-',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWeeklyTripDoc(
  wsId: string,
  recordId: string,
  patch: Partial<WeeklyTripRecord>
): Promise<void> {
  const path = `workspaces/${wsId}/weeklyTrips/${recordId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.date !== undefined) payload.date = patch.date;
  if (patch.truckCode !== undefined)
    payload.truckCode = clampStr(patch.truckCode, 40) || 'V001';
  if (patch.driverName !== undefined)
    payload.driverName = clampStr(patch.driverName, 80) || 'Driver';
  if (patch.distribution !== undefined)
    payload.distribution = clampStr(patch.distribution, 120) || '-';

  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'weeklyTrips', recordId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWeeklyTripDoc(
  wsId: string,
  recordId: string
): Promise<void> {
  const path = `workspaces/${wsId}/weeklyTrips/${recordId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'weeklyTrips', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCatalogItemDoc(
  ws: WorkspaceInfo,
  uid: string,
  item: CatalogItem
): Promise<void> {
  const safeId = toSafeFirestoreId(item.id);
  const path = `workspaces/${ws.id}/catalogItems/${safeId}`;
  const cat: CatalogCategory =
    item.category === 'vessel' ||
    item.category === 'item' ||
    item.category === 'berth'
      ? item.category
      : 'destination';
  const payload: Record<string, unknown> = {
    workspaceId: ws.id,
    ownerId: ws.ownerId,
    authorizedUids: ws.authorizedUids,
    category: cat,
    name: clampStr(item.name, 120) || '-',
    notes: clampStr(item.notes, 160),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cat === 'destination') {
    payload.defaultPoints = normalizeTripPoints(item.defaultPoints);
  }
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'catalogItems', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCatalogItemDoc(
  wsId: string,
  itemId: string,
  patch: Partial<CatalogItem>
): Promise<void> {
  const path = `workspaces/${wsId}/catalogItems/${itemId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120) || '-';
  if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 160);
  if (patch.defaultPoints !== undefined) {
    payload.defaultPoints = normalizeTripPoints(patch.defaultPoints);
  }
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'catalogItems', itemId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCatalogItemDoc(
  wsId: string,
  itemId: string
): Promise<void> {
  const path = `workspaces/${wsId}/catalogItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'catalogItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreCatalogItemsBatch(
  ws: WorkspaceInfo,
  uid: string,
  items: CatalogItem[]
): Promise<void> {
  if (items.length === 0) return;
  const path = `workspaces/${ws.id}/catalogItems`;
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const item of items) {
      const safeId = toSafeFirestoreId(item.id);
      const cat: CatalogCategory =
        item.category === 'vessel' ||
        item.category === 'item' ||
        item.category === 'berth'
          ? item.category
          : 'destination';
      const payload: Record<string, unknown> = {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        category: cat,
        name: clampStr(item.name, 120) || '-',
        notes: clampStr(item.notes, 160),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cat === 'destination') {
        payload.defaultPoints = normalizeTripPoints(item.defaultPoints);
      }
      batch.set(doc(db, 'workspaces', ws.id, 'catalogItems', safeId), payload);
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDefaultCatalogItems(
  ws: WorkspaceInfo,
  uid: string,
  existingItems: CatalogItem[],
  seeds: DefaultCatalogSeed[]
): Promise<number> {
  if (existingItems.length > 0) return 0;
  const toCreate: CatalogItem[] = seeds.map((seed) => ({
    id: generateId(),
    category: seed.category,
    name: seed.name,
    ...(seed.category === 'destination'
      ? { defaultPoints: normalizeTripPoints(seed.defaultPoints) }
      : {}),
    ...(seed.notes ? { notes: seed.notes } : {}),
  }));
  await restoreCatalogItemsBatch(ws, uid, toCreate);
  return toCreate.length;
}

export async function unifyCatalogNameBatch(
  wsId: string,
  category: CatalogCategory,
  targetName: string,
  tripIds: string[],
  weeklyIds: string[],
  internalIds: string[]
): Promise<void> {
  const path = `workspaces/${wsId}/unifyNames`;
  const cleanTarget = clampStr(targetName, 120);
  if (!cleanTarget) return;
  try {
    let batch = writeBatch(db);
    let count = 0;
    const commitIfFull = async (force = false) => {
      if (count >= 400 || (force && count > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };

    for (const id of tripIds) {
      const field =
        category === 'destination'
          ? 'destination'
          : category === 'vessel'
            ? 'cargo'
            : category === 'item'
              ? 'item'
              : 'berth';
      const maxLen = category === 'berth' ? 60 : 100;
      batch.update(doc(db, 'workspaces', wsId, 'trips', id), {
        [field]: clampStr(cleanTarget, maxLen),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    if (category === 'destination') {
      for (const id of weeklyIds) {
        batch.update(doc(db, 'workspaces', wsId, 'weeklyTrips', id), {
          distribution: clampStr(cleanTarget, 120),
          updatedAt: serverTimestamp(),
        });
        count++;
        await commitIfFull();
      }
    }

    if (category === 'vessel' || category === 'item') {
      const field = category === 'vessel' ? 'vesselName' : 'cargoType';
      for (const id of internalIds) {
        batch.update(doc(db, 'workspaces', wsId, 'internalStorage', id), {
          [field]: clampStr(cleanTarget, 100),
          updatedAt: serverTimestamp(),
        });
        count++;
        await commitIfFull();
      }
    }

    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAuthorizationDoc(
  ws: WorkspaceInfo,
  uid: string,
  authRecord: DriverAuthorization
): Promise<void> {
  const safeId = toSafeFirestoreId(authRecord.id);
  const path = `workspaces/${ws.id}/authorizations/${safeId}`;
  const fallbackDate = getLocalDateString();
  const startDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(authRecord.startDate)
    ? authRecord.startDate
    : fallbackDate;
  const endDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(authRecord.endDate)
    ? authRecord.endDate
    : startDate;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'authorizations', safeId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      company: authRecord.company === 'bustan' ? 'bustan' : 'manasek',
      driverName: clampStr(authRecord.driverName, 100) || '-',
      vehiclePlate: clampStr(authRecord.vehiclePlate, 40) || '-',
      trailerPlate: clampStr(authRecord.trailerPlate, 40),
      startDate,
      endDate,
      nationalId: clampStr(authRecord.nationalId, 25),
      truckCode: clampStr(authRecord.truckCode, 30),
      showStamp: authRecord.showStamp !== false,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAuthorizationDoc(
  wsId: string,
  authorizationId: string,
  patch: Partial<DriverAuthorization>
): Promise<void> {
  const path = `workspaces/${wsId}/authorizations/${authorizationId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.company !== undefined) {
    payload.company = patch.company === 'bustan' ? 'bustan' : 'manasek';
  }
  if (patch.driverName !== undefined) {
    payload.driverName = clampStr(patch.driverName, 100) || '-';
  }
  if (patch.vehiclePlate !== undefined) {
    payload.vehiclePlate = clampStr(patch.vehiclePlate, 40) || '-';
  }
  if (patch.trailerPlate !== undefined) {
    payload.trailerPlate = clampStr(patch.trailerPlate, 40);
  }
  if (patch.startDate !== undefined && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(patch.startDate)) {
    payload.startDate = patch.startDate;
  }
  if (patch.endDate !== undefined && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(patch.endDate)) {
    payload.endDate = patch.endDate;
  }
  if (patch.nationalId !== undefined) {
    payload.nationalId = clampStr(patch.nationalId, 25);
  }
  if (patch.truckCode !== undefined) {
    payload.truckCode = clampStr(patch.truckCode, 30);
  }
  if (patch.showStamp !== undefined) {
    payload.showStamp = Boolean(patch.showStamp);
  }
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'authorizations', authorizationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAuthorizationDoc(
  wsId: string,
  authorizationId: string
): Promise<void> {
  const path = `workspaces/${wsId}/authorizations/${authorizationId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'authorizations', authorizationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function clampFingerprints(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = clampStr(String(item ?? ''), 80);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 8) break;
    }
  }
  return out;
}

export async function createSavedLicenseDoc(
  ws: WorkspaceInfo,
  uid: string,
  lic: SavedDriverLicense
): Promise<void> {
  const safeId = toSafeFirestoreId(lic.id);
  const path = `workspaces/${ws.id}/savedLicenses/${safeId}`;
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'savedLicenses', safeId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      company: lic.company === 'bustan' ? 'bustan' : 'manasek',
      driverName: clampStr(lic.driverName, 100) || '-',
      nationalId: clampStr(lic.nationalId, 25),
      vehiclePlate: clampStr(lic.vehiclePlate, 40),
      trailerPlate: clampStr(lic.trailerPlate, 40),
      truckCode: clampStr(lic.truckCode, 30),
      photoFingerprints: clampFingerprints(lic.photoFingerprints),
      notes: clampStr(lic.notes, 160),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedLicenseDoc(
  wsId: string,
  licenseId: string,
  patch: Partial<SavedDriverLicense>
): Promise<void> {
  const path = `workspaces/${wsId}/savedLicenses/${licenseId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.company !== undefined) {
    payload.company = patch.company === 'bustan' ? 'bustan' : 'manasek';
  }
  if (patch.driverName !== undefined) {
    payload.driverName = clampStr(patch.driverName, 100) || '-';
  }
  if (patch.nationalId !== undefined) {
    payload.nationalId = clampStr(patch.nationalId, 25);
  }
  if (patch.vehiclePlate !== undefined) {
    payload.vehiclePlate = clampStr(patch.vehiclePlate, 40);
  }
  if (patch.trailerPlate !== undefined) {
    payload.trailerPlate = clampStr(patch.trailerPlate, 40);
  }
  if (patch.truckCode !== undefined) {
    payload.truckCode = clampStr(patch.truckCode, 30);
  }
  if (patch.photoFingerprints !== undefined) {
    payload.photoFingerprints = clampFingerprints(patch.photoFingerprints);
  }
  if (patch.notes !== undefined) {
    payload.notes = clampStr(patch.notes, 160);
  }
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'savedLicenses', licenseId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedLicenseDoc(
  wsId: string,
  licenseId: string
): Promise<void> {
  const path = `workspaces/${wsId}/savedLicenses/${licenseId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'savedLicenses', licenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertShiftVehicleStateDoc(
  ws: WorkspaceInfo,
  state: ShiftVehicleState,
  existsOnServer: boolean
): Promise<void> {
  const safeVehicleId = toSafeFirestoreId(state.vehicleId || state.id);
  const path = `workspaces/${ws.id}/shiftStates/${safeVehicleId}`;
  const clampedStartedAt =
    Number.isFinite(state.stageStartedAtMs) && state.stageStartedAtMs >= 0
      ? Math.min(Math.round(state.stageStartedAtMs), 9999999999999)
      : Date.now();
  const mutableFields: Record<string, unknown> = {
    stage: state.stage,
    driverName: clampStr(state.driverName, 80),
    cargo: clampStr(state.cargo, 100),
    item: clampStr(state.item, 100),
    berth: clampStr(state.berth, 60),
    destination: clampStr(state.destination, 100),
    shift: state.shift === 'night' ? 'night' : 'morning',
    stageStartedAtMs: clampedStartedAt,
    nextAssignment: clampStr(state.nextAssignment, 160),
    notes: clampStr(state.notes, 160),
    updatedByName: clampStr(state.updatedByName, 80),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsOnServer) {
      await updateDoc(
        doc(db, 'workspaces', ws.id, 'shiftStates', safeVehicleId),
        mutableFields
      );
    } else {
      await setDoc(doc(db, 'workspaces', ws.id, 'shiftStates', safeVehicleId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        vehicleId: safeVehicleId,
        ...mutableFields,
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsOnServer ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteShiftVehicleStateDoc(
  wsId: string,
  vehicleId: string
): Promise<void> {
  const safeVehicleId = toSafeFirestoreId(vehicleId);
  const path = `workspaces/${wsId}/shiftStates/${safeVehicleId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'shiftStates', safeVehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateWorkspaceMembersBatch(
  ws: WorkspaceInfo,
  nextAuthorizedUids: string[],
  vehicles: Vehicle[],
  drivers: Driver[],
  trips: Trip[],
  internalStorage: InternalStorageRecord[] = [],
  weeklyTrips: WeeklyTripRecord[] = [],
  catalogItems: CatalogItem[] = [],
  authorizations: DriverAuthorization[] = [],
  savedLicenses: SavedDriverLicense[] = [],
  shiftStates: ShiftVehicleState[] = [],
  clients: FleetClient[] = [],
  dailyLedgers: DailyDistributionLedger[] = [],
  distributionGroups: DistributionGroup[] = [],
  distributionItems: DistributionItem[] = [],
  distributionHistory: DistributionHistoryEntry[] = []
): Promise<void> {
  const uniqueUids = [
    ws.ownerId,
    ...nextAuthorizedUids.filter((u) => u !== ws.ownerId),
  ].slice(0, 10);

  const path = `workspaces/${ws.id}`;
  try {
    let batch = writeBatch(db);
    let count = 0;

    const commitIfFull = async (force = false) => {
      if (count >= 400 || (force && count > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };

    batch.update(doc(db, 'workspaces', ws.id), {
      authorizedUids: uniqueUids,
      updatedAt: serverTimestamp(),
    });
    count++;

    for (const v of vehicles) {
      batch.update(doc(db, 'workspaces', ws.id, 'vehicles', v.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const d of drivers) {
      batch.update(doc(db, 'workspaces', ws.id, 'drivers', d.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const tr of trips) {
      batch.update(doc(db, 'workspaces', ws.id, 'trips', tr.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of internalStorage) {
      batch.update(doc(db, 'workspaces', ws.id, 'internalStorage', rec.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of weeklyTrips) {
      batch.update(doc(db, 'workspaces', ws.id, 'weeklyTrips', rec.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const item of catalogItems) {
      batch.update(doc(db, 'workspaces', ws.id, 'catalogItems', item.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const authRec of authorizations) {
      batch.update(doc(db, 'workspaces', ws.id, 'authorizations', authRec.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const lic of savedLicenses) {
      batch.update(doc(db, 'workspaces', ws.id, 'savedLicenses', lic.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const st of shiftStates) {
      batch.update(doc(db, 'workspaces', ws.id, 'shiftStates', st.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const c of clients) {
      batch.update(doc(db, 'workspaces', ws.id, 'clients', c.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const ledger of dailyLedgers) {
      batch.update(doc(db, 'workspaces', ws.id, 'dailyLedgers', ledger.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const grp of distributionGroups) {
      batch.update(doc(db, 'workspaces', ws.id, 'distributionGroups', grp.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const item of distributionItems) {
      batch.update(doc(db, 'workspaces', ws.id, 'distributionItems', item.id), {
        authorizedUids: uniqueUids,
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const entry of distributionHistory) {
      batch.update(doc(db, 'workspaces', ws.id, 'distributionHistory', entry.id), {
        authorizedUids: uniqueUids,
      });
      count++;
      await commitIfFull();
    }

    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWorkspaceName(
  wsId: string,
  name: string
): Promise<void> {
  const path = `workspaces/${wsId}`;
  try {
    await updateDoc(doc(db, 'workspaces', wsId), {
      name: clampStr(name, 80) || 'Main Fleet',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setWorkspaceInvitesPaused(
  wsId: string,
  invitesPaused: boolean
): Promise<void> {
  const path = `workspaces/${wsId}`;
  try {
    await updateDoc(doc(db, 'workspaces', wsId), {
      invitesPaused,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function importBackupBatch(
  ws: WorkspaceInfo,
  uid: string,
  importedVehicles: Vehicle[],
  importedDrivers: Driver[],
  importedTrips: Trip[],
  importedInternalStorage: InternalStorageRecord[] = [],
  importedWeeklyTrips: WeeklyTripRecord[] = [],
  importedCatalogItems: CatalogItem[] = [],
  importedAuthorizations: DriverAuthorization[] = [],
  importedSavedLicenses: SavedDriverLicense[] = []
): Promise<void> {
  const path = `workspaces/${ws.id}/backupImport`;
  try {
    let batch = writeBatch(db);
    let count = 0;

    const commitIfFull = async (force = false) => {
      if (count >= 400 || (force && count > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };

    const vehicleIdMap = new Map<string, string>();
    for (const v of importedVehicles) {
      const newId = generateId();
      if (v.id) vehicleIdMap.set(v.id, newId);
      batch.set(doc(db, 'workspaces', ws.id, 'vehicles', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        code: clampStr(v.code, 30) || 'V001',
        plate: clampStr(v.plate, 30),
        trailerPlate: clampStr(v.trailerPlate, 30),
        type: v.type === 'flatbed' ? 'flatbed' : 'tipper',
        status:
          v.status === 'maintenance' || v.status === 'stopped'
            ? v.status
            : 'available',
        licenseExpiryDate: clampLicenseDate(v.licenseExpiryDate),
        trailerLicenseExpiryDate: clampLicenseDate(v.trailerLicenseExpiryDate),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    const driverIdMap = new Map<string, string>();
    for (const d of importedDrivers) {
      const newId = generateId();
      if (d.id) driverIdMap.set(d.id, newId);
      batch.set(doc(db, 'workspaces', ws.id, 'drivers', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        name: clampStr(d.name, 80) || 'Driver',
        phone: clampStr(d.phone, 30),
        status:
          d.status === 'leave' || d.status === 'stopped'
            ? d.status
            : 'available',
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    const fallbackDate = getLocalDateString();
    for (const tr of importedTrips) {
      const newId = generateId();
      const mappedTruckId = vehicleIdMap.get(tr.truckId) ?? toSafeFirestoreId(tr.truckId);
      const mappedDriverId = driverIdMap.get(tr.driverId) ?? toSafeFirestoreId(tr.driverId);
      const safeDate =
        typeof tr.date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tr.date)
          ? tr.date
          : fallbackDate;

      batch.set(doc(db, 'workspaces', ws.id, 'trips', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeDate,
        time: clampStr(tr.time, 30),
        truckId: mappedTruckId,
        truck: clampStr(tr.truck, 30) || 'V001',
        driverId: mappedDriverId,
        driver: clampStr(tr.driver, 80) || 'Driver',
        cargo: clampStr(tr.cargo, 100),
        item: clampStr(tr.item, 100),
        berth: clampStr(tr.berth, 60),
        destination: clampStr(tr.destination, 100),
        tons: clampTons(tr.tons),
        shift: tr.shift === 'night' ? 'night' : 'morning',
        points: normalizeTripPoints(tr.points),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of importedInternalStorage) {
      const newId = generateId();
      const safeDate =
        typeof rec.date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
          ? rec.date
          : fallbackDate;
      batch.set(doc(db, 'workspaces', ws.id, 'internalStorage', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeDate,
        truckNumber: clampStr(rec.truckNumber, 40) || 'V001',
        driverName: clampStr(rec.driverName, 80) || 'Driver',
        tripsCount: clampTripsCount(rec.tripsCount),
        vesselName: clampStr(rec.vesselName, 100),
        cargoType: clampStr(rec.cargoType, 100),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const rec of importedWeeklyTrips) {
      const newId = generateId();
      const safeDate =
        typeof rec.date === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
          ? rec.date
          : fallbackDate;
      batch.set(doc(db, 'workspaces', ws.id, 'weeklyTrips', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeDate,
        truckCode: clampStr(rec.truckCode, 40) || 'V001',
        driverName: clampStr(rec.driverName, 80) || 'Driver',
        distribution: clampStr(rec.distribution, 120) || '-',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const item of importedCatalogItems) {
      const newId = generateId();
      const cleanName = clampStr(item.name, 120);
      if (!cleanName) continue;
      const cat: CatalogCategory =
        item.category === 'vessel' ||
        item.category === 'item' ||
        item.category === 'berth'
          ? item.category
          : 'destination';
      const payload: Record<string, unknown> = {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        category: cat,
        name: cleanName,
        notes: clampStr(item.notes, 160),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cat === 'destination') {
        payload.defaultPoints = normalizeTripPoints(item.defaultPoints);
      }
      batch.set(doc(db, 'workspaces', ws.id, 'catalogItems', newId), payload);
      count++;
      await commitIfFull();
    }

    for (const authRec of importedAuthorizations) {
      const newId = generateId();
      const driverName = clampStr(authRec.driverName, 100);
      const vehiclePlate = clampStr(authRec.vehiclePlate, 40);
      if (!driverName || !vehiclePlate) continue;
      const startDate =
        typeof authRec.startDate === 'string' &&
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(authRec.startDate)
          ? authRec.startDate
          : fallbackDate;
      const endDate =
        typeof authRec.endDate === 'string' &&
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(authRec.endDate)
          ? authRec.endDate
          : startDate;
      batch.set(doc(db, 'workspaces', ws.id, 'authorizations', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        company: authRec.company === 'bustan' ? 'bustan' : 'manasek',
        driverName,
        vehiclePlate,
        trailerPlate: clampStr(authRec.trailerPlate, 40),
        startDate,
        endDate,
        nationalId: clampStr(authRec.nationalId, 25),
        truckCode: clampStr(authRec.truckCode, 30),
        showStamp: authRec.showStamp !== false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const lic of importedSavedLicenses) {
      const newId = generateId();
      const driverName = clampStr(lic.driverName, 100);
      if (!driverName) continue;
      batch.set(doc(db, 'workspaces', ws.id, 'savedLicenses', newId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        company: lic.company === 'bustan' ? 'bustan' : 'manasek',
        driverName,
        nationalId: clampStr(lic.nationalId, 25),
        vehiclePlate: clampStr(lic.vehiclePlate, 40),
        trailerPlate: clampStr(lic.trailerPlate, 40),
        truckCode: clampStr(lic.truckCode, 30),
        photoFingerprints: clampFingerprints(lic.photoFingerprints),
        notes: clampStr(lic.notes, 160),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface JoinRequest {
  id: string;
  workspaceId: string;
  ownerId: string;
  uid: string;
  email: string;
  displayName: string;
  status?: 'pending' | 'rejected';
}

export async function createJoinRequest(
  workspaceId: string,
  ownerId: string,
  uid: string,
  email: string,
  displayName: string
): Promise<'pending' | 'rejected'> {
  const path = `workspaces/${workspaceId}/joinRequests/${uid}`;
  const docRef = doc(db, 'workspaces', workspaceId, 'joinRequests', uid);
  try {
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        return existingData.status === 'rejected' ? 'rejected' : 'pending';
      }
    } catch {
      // Proceed to setDoc if doc doesn't exist yet (get on missing doc returns permission-denied when existing() is evaluated)
    }
    await setDoc(docRef, {
      workspaceId: toSafeFirestoreId(workspaceId),
      ownerId: toSafeFirestoreId(ownerId),
      uid: toSafeFirestoreId(uid),
      email: clampStr(email, 120),
      displayName: clampStr(displayName, 80),
      status: 'pending',
      requestedAt: serverTimestamp(),
    });
    return 'pending';
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeJoinRequests(
  workspaceId: string,
  ownerUid: string,
  onRequests: (requests: JoinRequest[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/joinRequests`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', ownerUid)),
    (snap) => {
      const list: JoinRequest[] = snap.docs
        .map((d) => {
          const data = d.data();
          const status: 'pending' | 'rejected' =
            data?.status === 'rejected' ? 'rejected' : 'pending';
          return {
            id: d.id,
            workspaceId: String(data?.workspaceId ?? workspaceId),
            ownerId: String(data?.ownerId ?? ownerUid),
            uid: String(data?.uid ?? d.id),
            email: String(data?.email ?? ''),
            displayName: String(data?.displayName ?? ''),
            status,
          };
        })
        .filter((req) => req.status !== 'rejected');
      onRequests(list);
    },
    (err) => {
      console.error('Join requests listener error:', path, err);
    }
  );
}

export async function rejectJoinRequest(
  workspaceId: string,
  requesterUid: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/joinRequests/${requesterUid}`;
  try {
    await updateDoc(
      doc(db, 'workspaces', workspaceId, 'joinRequests', requesterUid),
      {
        status: 'rejected',
        rejectedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJoinRequest(
  workspaceId: string,
  requesterUid: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/joinRequests/${requesterUid}`;
  try {
    await deleteDoc(
      doc(db, 'workspaces', workspaceId, 'joinRequests', requesterUid)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface BlockedUser {
  id: string;
  workspaceId: string;
  ownerId: string;
  uid: string;
  email: string;
  displayName: string;
}

export async function blockUserFromWorkspace(
  workspaceId: string,
  ownerId: string,
  blockedUid: string,
  email: string,
  displayName: string
): Promise<void> {
  const safeUid = toSafeFirestoreId(blockedUid);
  const path = `workspaces/${workspaceId}/blockedUsers/${safeUid}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'blockedUsers', safeUid), {
      workspaceId: toSafeFirestoreId(workspaceId),
      ownerId: toSafeFirestoreId(ownerId),
      uid: safeUid,
      email: clampStr(email, 120),
      displayName: clampStr(displayName, 80),
      blockedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUserFromWorkspace(
  workspaceId: string,
  blockedUid: string
): Promise<void> {
  const safeUid = toSafeFirestoreId(blockedUid);
  const path = `workspaces/${workspaceId}/blockedUsers/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'blockedUsers', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeBlockedUsers(
  workspaceId: string,
  ownerUid: string,
  onBlocked: (users: BlockedUser[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/blockedUsers`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', ownerUid)),
    (snap) => {
      const list: BlockedUser[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workspaceId: String(data?.workspaceId ?? workspaceId),
          ownerId: String(data?.ownerId ?? ownerUid),
          uid: String(data?.uid ?? d.id),
          email: String(data?.email ?? ''),
          displayName: String(data?.displayName ?? ''),
        };
      });
      onBlocked(list);
    },
    (err) => {
      console.error('Blocked users listener error:', path, err);
    }
  );
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  ownerId: string;
  uid: string;
  email: string;
  displayName: string;
}

export async function upsertWorkspaceMemberProfile(
  workspaceId: string,
  ownerId: string,
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  const safeWsId = toSafeFirestoreId(workspaceId);
  const safeOwnerId = toSafeFirestoreId(ownerId);
  const safeUid = toSafeFirestoreId(uid);
  const path = `workspaces/${safeWsId}/members/${safeUid}`;
  const docRef = doc(db, 'workspaces', safeWsId, 'members', safeUid);
  const cleanEmail = clampStr(email, 120);
  const cleanName = clampStr(displayName, 80);

  try {
    let exists = false;
    try {
      const snap = await getDoc(docRef);
      exists = snap.exists();
    } catch {
      exists = false;
    }

    if (exists) {
      await updateDoc(docRef, {
        email: cleanEmail,
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        workspaceId: safeWsId,
        ownerId: safeOwnerId,
        uid: safeUid,
        email: cleanEmail,
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkspaceMemberProfile(
  workspaceId: string,
  memberUid: string
): Promise<void> {
  const safeWsId = toSafeFirestoreId(workspaceId);
  const safeUid = toSafeFirestoreId(memberUid);
  const path = `workspaces/${safeWsId}/members/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'workspaces', safeWsId, 'members', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeWorkspaceMembers(
  workspaceId: string,
  ownerUid: string,
  onMembers: (members: WorkspaceMember[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/members`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', ownerUid)),
    (snap) => {
      const list: WorkspaceMember[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workspaceId: String(data?.workspaceId ?? workspaceId),
          ownerId: String(data?.ownerId ?? ownerUid),
          uid: String(data?.uid ?? d.id),
          email: String(data?.email ?? ''),
          displayName: String(data?.displayName ?? ''),
        };
      });
      onMembers(list);
    },
    (err) => {
      console.error('Workspace members listener error:', path, err);
    }
  );
}

export interface VisitorPassRecord {
  id: string;
  workspaceId: string;
  ownerId: string;
  username: string;
  label: string;
  vaultToken: string;
  revoked: boolean;
  expiresAtMs: number;
  createdAtMs: number;
}

export interface VisitorSessionData {
  vaultToken: string;
  workspaceName: string;
  username: string;
  label: string;
  expiresAtMs: number;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  internalStorage: InternalStorageRecord[];
  weeklyTrips: WeeklyTripRecord[];
  catalogItems: CatalogItem[];
}

export async function createVisitorPass(params: {
  ws: WorkspaceInfo;
  username: string;
  password: string;
  label: string;
  durationMs: number;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  internalStorage: InternalStorageRecord[];
  weeklyTrips?: WeeklyTripRecord[];
  catalogItems?: CatalogItem[];
}): Promise<VisitorPassRecord> {
  const {
    ws,
    username,
    password,
    label,
    durationMs,
    vehicles,
    drivers,
    trips,
    internalStorage,
    weeklyTrips = [],
    catalogItems = [],
  } = params;

  const cleanUsername = username.trim().toLowerCase();
  const cleanLabel = clampStr(label, 60);
  const vaultToken = await deriveVisitorVaultToken(cleanUsername, password);
  const passId = generateId();
  const expiresAtMs = Date.now() + Math.max(60_000, durationMs);
  const expiresAtTs = Timestamp.fromMillis(expiresAtMs);

  const safeVehicles = vehicles.slice(0, 200).map((v) => ({
    id: toSafeFirestoreId(v.id),
    code: clampStr(v.code, 30) || 'V001',
    plate: clampStr(v.plate, 30),
    trailerPlate: clampStr(v.trailerPlate, 30),
    type: v.type === 'flatbed' ? 'flatbed' : 'tipper',
    status:
      v.status === 'maintenance' || v.status === 'stopped'
        ? v.status
        : 'available',
    licenseExpiryDate: clampLicenseDate(v.licenseExpiryDate),
    trailerLicenseExpiryDate: clampLicenseDate(v.trailerLicenseExpiryDate),
  }));

  // Strip driver phone numbers so PII is never stored in visitor vault
  const safeDrivers = drivers.slice(0, 200).map((d) => ({
    id: toSafeFirestoreId(d.id),
    name: clampStr(d.name, 80) || 'Driver',
    phone: '',
    status:
      d.status === 'leave' || d.status === 'stopped' ? d.status : 'available',
  }));

  const safeTrips = trips.slice(-400).map((tr) => ({
    id: toSafeFirestoreId(tr.id),
    date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(tr.date)
      ? tr.date
      : getLocalDateString(),
    time: clampStr(tr.time, 30),
    truckId: toSafeFirestoreId(tr.truckId),
    truck: clampStr(tr.truck, 30) || 'V001',
    driverId: toSafeFirestoreId(tr.driverId),
    driver: clampStr(tr.driver, 80) || 'Driver',
    cargo: clampStr(tr.cargo, 100),
    item: clampStr(tr.item, 100),
    berth: clampStr(tr.berth, 60),
    destination: clampStr(tr.destination, 100),
    tons: clampTons(tr.tons),
    shift: tr.shift === 'night' ? 'night' : 'morning',
    points: normalizeTripPoints(tr.points),
  }));

  const safeInternalStorage = internalStorage.slice(0, 400).map((rec) => ({
    id: toSafeFirestoreId(rec.id),
    date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
      ? rec.date
      : getLocalDateString(),
    truckNumber: clampStr(rec.truckNumber, 40) || 'V001',
    driverName: clampStr(rec.driverName, 80) || 'Driver',
    tripsCount: clampTripsCount(rec.tripsCount),
    vesselName: clampStr(rec.vesselName, 100),
    cargoType: clampStr(rec.cargoType, 100),
  }));

  const safeWeeklyTrips = weeklyTrips.slice(0, 400).map((rec) => ({
    id: toSafeFirestoreId(rec.id),
    date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date)
      ? rec.date
      : getLocalDateString(),
    truckCode: clampStr(rec.truckCode, 40) || 'V001',
    driverName: clampStr(rec.driverName, 80) || 'Driver',
    distribution: clampStr(rec.distribution, 120) || '-',
  }));

  const safeCatalogItems = catalogItems.slice(0, 300).map((item) => ({
    id: toSafeFirestoreId(item.id),
    category:
      item.category === 'vessel' ||
      item.category === 'item' ||
      item.category === 'berth'
        ? item.category
        : 'destination',
    name: clampStr(item.name, 120) || '-',
    ...(item.category === 'destination'
      ? { defaultPoints: normalizeTripPoints(item.defaultPoints) }
      : {}),
    ...(item.notes ? { notes: clampStr(item.notes, 160) } : {}),
  }));

  const passPath = `workspaces/${ws.id}/visitorPasses/${passId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'visitorVault', vaultToken), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      workspaceName: clampStr(ws.name, 80) || 'Main Fleet',
      username: cleanUsername.slice(0, 40),
      label: cleanLabel,
      revoked: false,
      expiresAt: expiresAtTs,
      createdAt: serverTimestamp(),
      vehicles: safeVehicles,
      drivers: safeDrivers,
      trips: safeTrips,
      internalStorage: safeInternalStorage,
      weeklyTrips: safeWeeklyTrips,
      catalogItems: safeCatalogItems,
    });
    batch.set(doc(db, 'workspaces', ws.id, 'visitorPasses', passId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      username: cleanUsername.slice(0, 40),
      label: cleanLabel,
      vaultToken,
      revoked: false,
      expiresAt: expiresAtTs,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, passPath);
  }

  return {
    id: passId,
    workspaceId: ws.id,
    ownerId: ws.ownerId,
    username: cleanUsername.slice(0, 40),
    label: cleanLabel,
    vaultToken,
    revoked: false,
    expiresAtMs,
    createdAtMs: Date.now(),
  };
}

export function subscribeVisitorPasses(
  workspaceId: string,
  ownerUid: string,
  onPasses: (passes: VisitorPassRecord[]) => void
): () => void {
  const path = `workspaces/${workspaceId}/visitorPasses`;
  return onSnapshot(
    query(collection(db, path), where('ownerId', '==', ownerUid)),
    (snap) => {
      const list: VisitorPassRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const expiresAtMs =
            data.expiresAt &&
            typeof data.expiresAt === 'object' &&
            typeof data.expiresAt.toMillis === 'function'
              ? (data.expiresAt.toMillis() as number)
              : 0;
          const createdAtMs =
            data.createdAt &&
            typeof data.createdAt === 'object' &&
            typeof data.createdAt.toMillis === 'function'
              ? (data.createdAt.toMillis() as number)
              : 0;
          return {
            id: d.id,
            workspaceId: String(data.workspaceId ?? workspaceId),
            ownerId: String(data.ownerId ?? ownerUid),
            username: String(data.username ?? ''),
            label: String(data.label ?? ''),
            vaultToken: String(data.vaultToken ?? ''),
            revoked: Boolean(data.revoked),
            expiresAtMs,
            createdAtMs,
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onPasses(list);
    },
    (err) => {
      console.error('Visitor passes listener error:', path, err);
    }
  );
}

export async function revokeVisitorPass(
  workspaceId: string,
  passId: string,
  vaultToken: string
): Promise<void> {
  const passPath = `workspaces/${workspaceId}/visitorPasses/${passId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'visitorPasses', passId), {
      revoked: true,
    });
    if (/^[a-f0-9]{64}$/.test(vaultToken)) {
      await updateDoc(doc(db, 'visitorVault', vaultToken), {
        revoked: true,
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, passPath);
  }
}

export async function deleteVisitorPass(
  workspaceId: string,
  passId: string,
  vaultToken: string
): Promise<void> {
  const passPath = `workspaces/${workspaceId}/visitorPasses/${passId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'visitorPasses', passId));
    if (/^[a-f0-9]{64}$/.test(vaultToken)) {
      batch.delete(doc(db, 'visitorVault', vaultToken));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, passPath);
  }
}

export async function verifyVisitorLogin(
  username: string,
  password: string
): Promise<VisitorSessionData | null> {
  const cleanUser = username.trim();
  const cleanPass = password.trim();
  if (!isValidVisitorUsername(cleanUser) || cleanPass.length < 4) {
    return null;
  }

  const vaultToken = await deriveVisitorVaultToken(cleanUser, cleanPass);
  try {
    const snap = await getDoc(doc(db, 'visitorVault', vaultToken));
    if (!snap.exists()) return null;
    const data = snap.data();
    const expiresAtMs =
      data.expiresAt &&
      typeof data.expiresAt === 'object' &&
      typeof data.expiresAt.toMillis === 'function'
        ? (data.expiresAt.toMillis() as number)
        : 0;
    if (Boolean(data.revoked) || expiresAtMs <= Date.now()) {
      return null;
    }

    const vehicles: Vehicle[] = Array.isArray(data.vehicles)
      ? data.vehicles.map((item: Record<string, unknown>) => {
          const licenseExpiryDate = clampLicenseDate(
            typeof item.licenseExpiryDate === 'string'
              ? item.licenseExpiryDate
              : undefined
          );
          const trailerLicenseExpiryDate = clampLicenseDate(
            typeof item.trailerLicenseExpiryDate === 'string'
              ? item.trailerLicenseExpiryDate
              : undefined
          );
          const trailerPlate = clampStr(
            typeof item.trailerPlate === 'string' ? item.trailerPlate : '',
            30
          );
          return {
            id: String(item.id ?? generateId()),
            code: String(item.code ?? ''),
            plate: String(item.plate ?? ''),
            ...(trailerPlate ? { trailerPlate } : {}),
            type: (item.type === 'flatbed' ? 'flatbed' : 'tipper') as VehicleType,
            status: (item.status === 'maintenance' || item.status === 'stopped'
              ? item.status
              : 'available') as VehicleStatus,
            ...(licenseExpiryDate ? { licenseExpiryDate } : {}),
            ...(trailerLicenseExpiryDate ? { trailerLicenseExpiryDate } : {}),
          };
        })
      : [];

    const drivers: Driver[] = Array.isArray(data.drivers)
      ? data.drivers.map((item: Record<string, unknown>) => ({
          id: String(item.id ?? generateId()),
          name: String(item.name ?? ''),
          phone: '',
          status: (item.status === 'leave' || item.status === 'stopped'
            ? item.status
            : 'available') as Driver['status'],
        }))
      : [];

    const trips: Trip[] = Array.isArray(data.trips)
      ? data.trips.map((item: Record<string, unknown>) => ({
          id: String(item.id ?? generateId()),
          date: String(item.date ?? ''),
          time: String(item.time ?? ''),
          truckId: String(item.truckId ?? ''),
          truck: String(item.truck ?? ''),
          driverId: String(item.driverId ?? ''),
          driver: String(item.driver ?? ''),
          cargo: String(item.cargo ?? ''),
          item: String(item.item ?? ''),
          berth: String(item.berth ?? ''),
          destination: String(item.destination ?? ''),
          tons: Number(item.tons) || 0,
          shift: (item.shift === 'night' ? 'night' : 'morning') as ShiftType,
          points: normalizeTripPoints(item.points),
        }))
      : [];

    const internalStorage: InternalStorageRecord[] = Array.isArray(
      data.internalStorage
    )
      ? data.internalStorage.map((item: Record<string, unknown>) => ({
          id: String(item.id ?? generateId()),
          date: String(item.date ?? ''),
          truckNumber: String(item.truckNumber ?? ''),
          driverName: String(item.driverName ?? ''),
          tripsCount: clampTripsCount(Number(item.tripsCount) || 0),
          vesselName: String(item.vesselName ?? ''),
          cargoType: String(item.cargoType ?? ''),
        }))
      : [];

    const weeklyTrips: WeeklyTripRecord[] = Array.isArray(data.weeklyTrips)
      ? data.weeklyTrips.map((item: Record<string, unknown>) => ({
          id: String(item.id ?? generateId()),
          date: String(item.date ?? ''),
          truckCode: String(item.truckCode ?? ''),
          driverName: String(item.driverName ?? ''),
          distribution: String(item.distribution ?? ''),
        }))
      : [];

    const catalogItems: CatalogItem[] = Array.isArray(data.catalogItems)
      ? data.catalogItems.map((item: Record<string, unknown>) => {
          const category: CatalogCategory =
            item.category === 'vessel' ||
            item.category === 'item' ||
            item.category === 'berth'
              ? item.category
              : 'destination';
          const notes = clampStr(
            typeof item.notes === 'string' ? item.notes : '',
            160
          );
          return {
            id: String(item.id ?? generateId()),
            category,
            name: String(item.name ?? ''),
            ...(category === 'destination'
              ? { defaultPoints: normalizeTripPoints(item.defaultPoints) }
              : {}),
            ...(notes ? { notes } : {}),
          };
        })
      : [];

    return {
      vaultToken,
      workspaceName: String(data.workspaceName ?? 'Main Fleet'),
      username: String(data.username ?? cleanUser),
      label: String(data.label ?? ''),
      expiresAtMs,
      vehicles,
      drivers,
      trips,
      internalStorage,
      weeklyTrips,
      catalogItems,
    };
  } catch {
    return null;
  }
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  updatedAtMs: number;
}

const MAINTENANCE_DOC_PATH = 'siteSettings/maintenance';

export function subscribeMaintenanceMode(
  onChange: (config: MaintenanceConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'siteSettings', 'maintenance'),
    (snap) => {
      if (!snap.exists()) {
        onChange({ enabled: false, message: '', updatedAtMs: 0 });
        return;
      }
      const data = snap.data();
      const updatedAtMs =
        data.updatedAt &&
        typeof data.updatedAt === 'object' &&
        typeof data.updatedAt.toMillis === 'function'
          ? (data.updatedAt.toMillis() as number)
          : 0;
      onChange({
        enabled: Boolean(data.enabled),
        message: typeof data.message === 'string' ? data.message : '',
        updatedAtMs,
      });
    },
    () => {
      // Fail open to regular auth screen if maintenance doc cannot be read
      onChange({ enabled: false, message: '', updatedAtMs: 0 });
    }
  );
}

export async function setMaintenanceMode(
  enabled: boolean,
  message: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'siteSettings', 'maintenance'), {
      enabled: Boolean(enabled),
      message: clampStr(message, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MAINTENANCE_DOC_PATH);
  }
}

export interface BrandingConfig {
  companyName: string;
  companySubtitle: string;
  managedByName: string;
  logoDataUrl: string;
  updatedAtMs: number;
}

export const DEFAULT_BRANDING_CONFIG: BrandingConfig = {
  companyName: '',
  companySubtitle: '',
  managedByName: '',
  logoDataUrl: '',
  updatedAtMs: 0,
};

const BRANDING_DOC_PATH = 'siteSettings/branding';
const SAFE_LOGO_REGEX =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function sanitizeLogoDataUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80000) return '';
  return SAFE_LOGO_REGEX.test(trimmed) ? trimmed : '';
}

export function subscribeSiteBranding(
  onChange: (config: BrandingConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'siteSettings', 'branding'),
    (snap) => {
      if (!snap.exists()) {
        onChange(DEFAULT_BRANDING_CONFIG);
        return;
      }
      const data = snap.data();
      const updatedAtMs =
        data.updatedAt &&
        typeof data.updatedAt === 'object' &&
        typeof data.updatedAt.toMillis === 'function'
          ? (data.updatedAt.toMillis() as number)
          : 0;
      onChange({
        companyName: typeof data.companyName === 'string' ? data.companyName : '',
        companySubtitle:
          typeof data.companySubtitle === 'string' ? data.companySubtitle : '',
        managedByName:
          typeof data.managedByName === 'string' ? data.managedByName : '',
        logoDataUrl: sanitizeLogoDataUrl(data.logoDataUrl),
        updatedAtMs,
      });
    },
    () => {
      onChange(DEFAULT_BRANDING_CONFIG);
    }
  );
}

export async function saveSiteBranding(input: {
  companyName: string;
  companySubtitle: string;
  managedByName: string;
  logoDataUrl: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'siteSettings', 'branding'), {
      companyName: clampStr(input.companyName, 80),
      companySubtitle: clampStr(input.companySubtitle, 100),
      managedByName: clampStr(input.managedByName, 80),
      logoDataUrl: sanitizeLogoDataUrl(input.logoDataUrl),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, BRANDING_DOC_PATH);
  }
}

// =========================
// Clients & Daily Fleet Distribution CRUD
// =========================

function clampMs(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(9999999999999, Math.round(num));
}

function clampOrderIndex(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(10000, Math.round(num));
}

function clampDistDate(val: string | undefined): string {
  const trimmed = String(val ?? '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed)
    ? trimmed
    : getLocalDateString();
}

export async function createClientDoc(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  client: FleetClient
): Promise<void> {
  const safeId = toSafeFirestoreId(client.id);
  const path = `workspaces/${ws.id}/clients/${safeId}`;
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'clients', safeId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      name: clampStr(client.name, 120) || '-',
      notes: clampStr(client.notes, 200),
      createdBy: uid,
      createdByName: cleanActor,
      updatedByName: cleanActor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClientDoc(
  wsId: string,
  clientId: string,
  actorName: string,
  patch: Partial<FleetClient>
): Promise<void> {
  const safeId = toSafeFirestoreId(clientId);
  const path = `workspaces/${wsId}/clients/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedByName: clampStr(actorName, 80) || 'Supervisor',
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120) || '-';
  if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 200);
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'clients', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClientDoc(
  wsId: string,
  clientId: string
): Promise<void> {
  const safeId = toSafeFirestoreId(clientId);
  const path = `workspaces/${wsId}/clients/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'clients', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importClientsBatch(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  newClients: FleetClient[]
): Promise<void> {
  if (newClients.length === 0) return;
  const path = `workspaces/${ws.id}/clients`;
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  try {
    for (let offset = 0; offset < newClients.length; offset += 400) {
      const chunk = newClients.slice(offset, offset + 400);
      const batch = writeBatch(db);
      for (const client of chunk) {
        const safeId = toSafeFirestoreId(client.id);
        batch.set(doc(db, 'workspaces', ws.id, 'clients', safeId), {
          workspaceId: ws.id,
          ownerId: ws.ownerId,
          authorizedUids: ws.authorizedUids,
          name: clampStr(client.name, 120) || '-',
          notes: clampStr(client.notes, 200),
          createdBy: uid,
          createdByName: cleanActor,
          updatedByName: cleanActor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createDailyLedgerDoc(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  ledger: DailyDistributionLedger
): Promise<void> {
  const safeDate = clampDistDate(ledger.date);
  const path = `workspaces/${ws.id}/dailyLedgers/${safeDate}`;
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  try {
    await setDoc(doc(db, 'workspaces', ws.id, 'dailyLedgers', safeDate), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      notes: clampStr(ledger.notes, 300),
      copiedFromDate: clampLicenseDate(ledger.copiedFromDate),
      createdBy: uid,
      createdByName: cleanActor,
      updatedByName: cleanActor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDailyLedgerDoc(
  wsId: string,
  date: string,
  actorName: string,
  notes: string
): Promise<void> {
  const safeDate = clampDistDate(date);
  const path = `workspaces/${wsId}/dailyLedgers/${safeDate}`;
  try {
    await updateDoc(doc(db, 'workspaces', wsId, 'dailyLedgers', safeDate), {
      notes: clampStr(notes, 300),
      updatedByName: clampStr(actorName, 80) || 'Supervisor',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createDistributionGroupDoc(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  group: DistributionGroup,
  createLedgerIfMissing = false,
  newClientToCreate?: FleetClient
): Promise<void> {
  const safeId = toSafeFirestoreId(group.id);
  const safeDate = clampDistDate(group.date);
  const path = `workspaces/${ws.id}/distributionGroups/${safeId}`;
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  try {
    const batch = writeBatch(db);
    if (newClientToCreate) {
      const safeClientId = toSafeFirestoreId(newClientToCreate.id);
      batch.set(doc(db, 'workspaces', ws.id, 'clients', safeClientId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        name: clampStr(newClientToCreate.name, 120) || '-',
        notes: clampStr(newClientToCreate.notes, 200),
        createdBy: uid,
        createdByName: cleanActor,
        updatedByName: cleanActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (createLedgerIfMissing) {
      batch.set(doc(db, 'workspaces', ws.id, 'dailyLedgers', safeDate), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeDate,
        notes: '',
        copiedFromDate: '',
        createdBy: uid,
        createdByName: cleanActor,
        updatedByName: cleanActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'workspaces', ws.id, 'distributionGroups', safeId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      clientId: toSafeFirestoreId(group.clientId),
      clientName: clampStr(group.clientName, 120) || '-',
      cargoType: clampStr(group.cargoType, 100),
      orderIndex: clampOrderIndex(group.orderIndex),
      notes: clampStr(group.notes, 240),
      createdBy: uid,
      createdByName: cleanActor,
      updatedByName: cleanActor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDistributionGroupDoc(
  wsId: string,
  groupId: string,
  actorName: string,
  patch: Partial<DistributionGroup>
): Promise<void> {
  const safeId = toSafeFirestoreId(groupId);
  const path = `workspaces/${wsId}/distributionGroups/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedByName: clampStr(actorName, 80) || 'Supervisor',
    updatedAt: serverTimestamp(),
  };
  if (patch.clientId !== undefined) {
    payload.clientId = toSafeFirestoreId(patch.clientId);
  }
  if (patch.clientName !== undefined) {
    payload.clientName = clampStr(patch.clientName, 120) || '-';
  }
  if (patch.cargoType !== undefined) {
    payload.cargoType = clampStr(patch.cargoType, 100);
  }
  if (patch.orderIndex !== undefined) {
    payload.orderIndex = clampOrderIndex(patch.orderIndex);
  }
  if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 240);
  try {
    await updateDoc(
      doc(db, 'workspaces', wsId, 'distributionGroups', safeId),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDistributionGroupBundle(
  wsId: string,
  groupId: string,
  itemIds: string[]
): Promise<void> {
  const safeGroupId = toSafeFirestoreId(groupId);
  const path = `workspaces/${wsId}/distributionGroups/${safeGroupId}`;
  try {
    let batch = writeBatch(db);
    let count = 0;
    const commitIfFull = async (force = false) => {
      if (count >= 400 || (force && count > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };
    for (const itemId of itemIds) {
      batch.delete(
        doc(db, 'workspaces', wsId, 'distributionItems', toSafeFirestoreId(itemId))
      );
      count++;
      await commitIfFull();
    }
    batch.delete(
      doc(db, 'workspaces', wsId, 'distributionGroups', safeGroupId)
    );
    count++;
    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createDistributionItemWithHistoryBatch(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  item: DistributionItem,
  initialLog: DistributionHistoryEntry
): Promise<void> {
  const safeItemId = toSafeFirestoreId(item.id);
  const safeLogId = toSafeFirestoreId(initialLog.id);
  const safeDate = clampDistDate(item.date);
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  const path = `workspaces/${ws.id}/distributionItems/${safeItemId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', ws.id, 'distributionItems', safeItemId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      groupId: toSafeFirestoreId(item.groupId),
      clientId: toSafeFirestoreId(item.clientId),
      clientName: clampStr(item.clientName, 120) || '-',
      driverId: item.driverId ? toSafeFirestoreId(item.driverId) : '',
      driverName: clampStr(item.driverName, 80) || '-',
      vehicleId: toSafeFirestoreId(item.vehicleId),
      vehicleCode: clampStr(item.vehicleCode, 30) || '-',
      vehiclePlate: clampStr(item.vehiclePlate, 40),
      trailerPlate: clampStr(item.trailerPlate, 40),
      status: item.status,
      statusStartedAtMs: clampMs(item.statusStartedAtMs),
      unloadingStartedAtMs: clampMs(item.unloadingStartedAtMs),
      unloadingTotalMs: clampMs(item.unloadingTotalMs),
      orderIndex: clampOrderIndex(item.orderIndex),
      notes: clampStr(item.notes, 240),
      createdBy: uid,
      createdByName: cleanActor,
      updatedByName: cleanActor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', ws.id, 'distributionHistory', safeLogId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      itemId: safeItemId,
      groupId: toSafeFirestoreId(initialLog.groupId),
      clientId: toSafeFirestoreId(initialLog.clientId),
      clientName: clampStr(initialLog.clientName, 120) || '-',
      vehicleId: toSafeFirestoreId(initialLog.vehicleId),
      vehicleCode: clampStr(initialLog.vehicleCode, 30) || '-',
      vehiclePlate: clampStr(initialLog.vehiclePlate, 40),
      driverName: clampStr(initialLog.driverName, 80) || '-',
      fromStatus: '',
      toStatus: initialLog.toStatus,
      durationMs: clampMs(initialLog.durationMs),
      changedAtMs: clampMs(initialLog.changedAtMs),
      changedByName: cleanActor,
      changedByUid: uid,
      notes: clampStr(initialLog.notes, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDistributionItemDoc(
  wsId: string,
  itemId: string,
  actorName: string,
  patch: Partial<DistributionItem>
): Promise<void> {
  const safeId = toSafeFirestoreId(itemId);
  const path = `workspaces/${wsId}/distributionItems/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedByName: clampStr(actorName, 80) || 'Supervisor',
    updatedAt: serverTimestamp(),
  };
  if (patch.groupId !== undefined) {
    payload.groupId = toSafeFirestoreId(patch.groupId);
  }
  if (patch.clientId !== undefined) {
    payload.clientId = toSafeFirestoreId(patch.clientId);
  }
  if (patch.clientName !== undefined) {
    payload.clientName = clampStr(patch.clientName, 120) || '-';
  }
  if (patch.driverId !== undefined) {
    payload.driverId = patch.driverId ? toSafeFirestoreId(patch.driverId) : '';
  }
  if (patch.driverName !== undefined) {
    payload.driverName = clampStr(patch.driverName, 80) || '-';
  }
  if (patch.vehicleId !== undefined) {
    payload.vehicleId = toSafeFirestoreId(patch.vehicleId);
  }
  if (patch.vehicleCode !== undefined) {
    payload.vehicleCode = clampStr(patch.vehicleCode, 30) || '-';
  }
  if (patch.vehiclePlate !== undefined) {
    payload.vehiclePlate = clampStr(patch.vehiclePlate, 40);
  }
  if (patch.trailerPlate !== undefined) {
    payload.trailerPlate = clampStr(patch.trailerPlate, 40);
  }
  if (patch.orderIndex !== undefined) {
    payload.orderIndex = clampOrderIndex(patch.orderIndex);
  }
  if (patch.notes !== undefined) {
    payload.notes = clampStr(patch.notes, 240);
  }
  try {
    await updateDoc(
      doc(db, 'workspaces', wsId, 'distributionItems', safeId),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDistributionItemDoc(
  wsId: string,
  itemId: string
): Promise<void> {
  const safeId = toSafeFirestoreId(itemId);
  const path = `workspaces/${wsId}/distributionItems/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', wsId, 'distributionItems', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderDistributionItemsBatch(
  wsId: string,
  actorName: string,
  updates: Array<{ id: string; orderIndex: number }>
): Promise<void> {
  if (updates.length === 0) return;
  const path = `workspaces/${wsId}/distributionItems`;
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(
        doc(db, 'workspaces', wsId, 'distributionItems', toSafeFirestoreId(u.id)),
        {
          orderIndex: clampOrderIndex(u.orderIndex),
          updatedByName: cleanActor,
          updatedAt: serverTimestamp(),
        }
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function changeDistributionItemStatusBatch(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  item: DistributionItem,
  nextStatus: DistributionStatus,
  nowMs: number,
  nextUnloadingStartedAtMs: number,
  nextUnloadingTotalMs: number,
  logEntry: DistributionHistoryEntry
): Promise<void> {
  const safeItemId = toSafeFirestoreId(item.id);
  const safeLogId = toSafeFirestoreId(logEntry.id);
  const safeDate = clampDistDate(item.date);
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  const path = `workspaces/${ws.id}/distributionItems/${safeItemId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', ws.id, 'distributionItems', safeItemId), {
      status: nextStatus,
      statusStartedAtMs: clampMs(nowMs),
      unloadingStartedAtMs: clampMs(nextUnloadingStartedAtMs),
      unloadingTotalMs: clampMs(nextUnloadingTotalMs),
      updatedByName: cleanActor,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', ws.id, 'distributionHistory', safeLogId), {
      workspaceId: ws.id,
      ownerId: ws.ownerId,
      authorizedUids: ws.authorizedUids,
      date: safeDate,
      itemId: safeItemId,
      groupId: toSafeFirestoreId(item.groupId),
      clientId: toSafeFirestoreId(item.clientId),
      clientName: clampStr(item.clientName, 120) || '-',
      vehicleId: toSafeFirestoreId(item.vehicleId),
      vehicleCode: clampStr(item.vehicleCode, 30) || '-',
      vehiclePlate: clampStr(item.vehiclePlate, 40),
      driverName: clampStr(item.driverName, 80) || '-',
      fromStatus: logEntry.fromStatus,
      toStatus: nextStatus,
      durationMs: clampMs(logEntry.durationMs),
      changedAtMs: clampMs(nowMs),
      changedByName: cleanActor,
      changedByUid: uid,
      notes: clampStr(logEntry.notes, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function copyPreviousDayDistributionsBatch(
  ws: WorkspaceInfo,
  uid: string,
  actorName: string,
  targetDate: string,
  sourceDate: string,
  targetLedgerExists: boolean,
  newGroups: DistributionGroup[],
  newItems: DistributionItem[],
  newLogs: DistributionHistoryEntry[]
): Promise<void> {
  const safeTargetDate = clampDistDate(targetDate);
  const safeSourceDate = clampDistDate(sourceDate);
  const cleanActor = clampStr(actorName, 80) || 'Supervisor';
  const path = `workspaces/${ws.id}/dailyLedgers/${safeTargetDate}`;
  try {
    let batch = writeBatch(db);
    let count = 0;
    const commitIfFull = async (force = false) => {
      if (count >= 400 || (force && count > 0)) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    };

    if (!targetLedgerExists) {
      batch.set(
        doc(db, 'workspaces', ws.id, 'dailyLedgers', safeTargetDate),
        {
          workspaceId: ws.id,
          ownerId: ws.ownerId,
          authorizedUids: ws.authorizedUids,
          date: safeTargetDate,
          notes: '',
          copiedFromDate: safeSourceDate,
          createdBy: uid,
          createdByName: cleanActor,
          updatedByName: cleanActor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
      count++;
      await commitIfFull();
    }

    for (const grp of newGroups) {
      const safeGid = toSafeFirestoreId(grp.id);
      batch.set(doc(db, 'workspaces', ws.id, 'distributionGroups', safeGid), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeTargetDate,
        clientId: toSafeFirestoreId(grp.clientId),
        clientName: clampStr(grp.clientName, 120) || '-',
        cargoType: clampStr(grp.cargoType, 100),
        orderIndex: clampOrderIndex(grp.orderIndex),
        notes: clampStr(grp.notes, 240),
        createdBy: uid,
        createdByName: cleanActor,
        updatedByName: cleanActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const item of newItems) {
      const safeItemId = toSafeFirestoreId(item.id);
      batch.set(doc(db, 'workspaces', ws.id, 'distributionItems', safeItemId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeTargetDate,
        groupId: toSafeFirestoreId(item.groupId),
        clientId: toSafeFirestoreId(item.clientId),
        clientName: clampStr(item.clientName, 120) || '-',
        driverId: item.driverId ? toSafeFirestoreId(item.driverId) : '',
        driverName: clampStr(item.driverName, 80) || '-',
        vehicleId: toSafeFirestoreId(item.vehicleId),
        vehicleCode: clampStr(item.vehicleCode, 30) || '-',
        vehiclePlate: clampStr(item.vehiclePlate, 40),
        trailerPlate: clampStr(item.trailerPlate, 40),
        status: item.status,
        statusStartedAtMs: clampMs(item.statusStartedAtMs),
        unloadingStartedAtMs: clampMs(item.unloadingStartedAtMs),
        unloadingTotalMs: clampMs(item.unloadingTotalMs),
        orderIndex: clampOrderIndex(item.orderIndex),
        notes: clampStr(item.notes, 240),
        createdBy: uid,
        createdByName: cleanActor,
        updatedByName: cleanActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    for (const log of newLogs) {
      const safeLogId = toSafeFirestoreId(log.id);
      batch.set(doc(db, 'workspaces', ws.id, 'distributionHistory', safeLogId), {
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        authorizedUids: ws.authorizedUids,
        date: safeTargetDate,
        itemId: toSafeFirestoreId(log.itemId),
        groupId: toSafeFirestoreId(log.groupId),
        clientId: toSafeFirestoreId(log.clientId),
        clientName: clampStr(log.clientName, 120) || '-',
        vehicleId: toSafeFirestoreId(log.vehicleId),
        vehicleCode: clampStr(log.vehicleCode, 30) || '-',
        vehiclePlate: clampStr(log.vehiclePlate, 40),
        driverName: clampStr(log.driverName, 80) || '-',
        fromStatus: '',
        toStatus: log.toStatus,
        durationMs: clampMs(log.durationMs),
        changedAtMs: clampMs(log.changedAtMs),
        changedByName: cleanActor,
        changedByUid: uid,
        notes: clampStr(log.notes, 240),
        createdAt: serverTimestamp(),
      });
      count++;
      await commitIfFull();
    }

    await commitIfFull(true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
