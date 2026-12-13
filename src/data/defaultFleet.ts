import {
  AuthorizationCompany,
  CatalogCategory,
  CatalogItem,
  Driver,
  DriverAuthorization,
  InternalStorageRecord,
  normalizeTripPoints,
  SavedDriverLicense,
  Trip,
  Vehicle,
  VehicleType,
  WeeklyTripRecord,
} from '../types/fleet';

export interface DefaultVehicleSeed {
  code: string;
  plate: string;
  trailerPlate?: string;
  type: VehicleType;
  licenseExpiryDate?: string;
  trailerLicenseExpiryDate?: string;
}

export const DEFAULT_TRUCKS: DefaultVehicleSeed[] = [
  { code: 'M001', plate: 'ل ب ه 8291', trailerPlate: 'ل س ج 8456', type: 'flatbed', licenseExpiryDate: '2027-05-05', trailerLicenseExpiryDate: '2027-05-24' },
  { code: 'M002', plate: 'ل ق ع 3528', trailerPlate: 'ل س ج 7825', type: 'flatbed', licenseExpiryDate: '2027-03-23', trailerLicenseExpiryDate: '2027-03-23' },
  { code: 'M003', plate: 'ل ب ع 2371', trailerPlate: 'ل س ج 8152', type: 'flatbed', licenseExpiryDate: '2027-05-08', trailerLicenseExpiryDate: '2027-05-08' },
  { code: 'M004', plate: 'ل ب ي 1326', trailerPlate: 'ل ق ط 9371', type: 'flatbed', licenseExpiryDate: '2027-02-01', trailerLicenseExpiryDate: '2027-05-23' },
  { code: 'M005', plate: 'ل ب ي 1327', trailerPlate: 'ل س ج 8237', type: 'flatbed', licenseExpiryDate: '2027-02-01', trailerLicenseExpiryDate: '2027-10-29' },
  { code: 'M006', plate: 'ل ى ج 5461', trailerPlate: 'ل س ج 8263', type: 'flatbed', licenseExpiryDate: '2027-10-29', trailerLicenseExpiryDate: '2027-10-29' },

  { code: 'M007', plate: 'ل ب ع 3695', trailerPlate: 'ل ع د 4138', type: 'tipper', licenseExpiryDate: '2026-12-16', trailerLicenseExpiryDate: '2026-12-16' },
  { code: 'M008', plate: 'ل ق ص 1476', trailerPlate: 'ل ع د 4175', type: 'tipper', licenseExpiryDate: '2027-03-09', trailerLicenseExpiryDate: '2027-03-09' },
  { code: 'M009', plate: 'ل ق ص 1478', trailerPlate: 'ل ع د 4173', type: 'tipper', licenseExpiryDate: '2027-03-09', trailerLicenseExpiryDate: '2027-03-09' },
  { code: 'M010', plate: 'ل ق ص 1932', trailerPlate: 'ل ع د 4216', type: 'tipper', licenseExpiryDate: '2027-05-24', trailerLicenseExpiryDate: '2027-05-23' },
  { code: 'M011', plate: 'ل ب ه 9238', trailerPlate: 'ل ق ط 8692', type: 'tipper', licenseExpiryDate: '2027-09-21', trailerLicenseExpiryDate: '2027-09-21' },
  { code: 'M012', plate: 'ل ب ه 9237', trailerPlate: 'ل ق ط 8693', type: 'tipper', licenseExpiryDate: '2027-09-21', trailerLicenseExpiryDate: '2027-09-21' },
  { code: 'M013', plate: 'ل ب ه 9241', trailerPlate: 'ل ق ط 8691', type: 'tipper', licenseExpiryDate: '2027-09-21', trailerLicenseExpiryDate: '2027-09-21' },
  { code: 'M014', plate: 'ل ب ه 9264', trailerPlate: 'ل ق ط 8697', type: 'tipper', licenseExpiryDate: '2027-09-24', trailerLicenseExpiryDate: '2027-09-24' },
  { code: 'M015', plate: 'ل ب ه 9312', trailerPlate: 'ل ق ط 8714', type: 'tipper', licenseExpiryDate: '2027-09-28', trailerLicenseExpiryDate: '2027-09-28' },
  { code: 'M016', plate: 'ل ب ه 9287', trailerPlate: 'ل ق ط 8713', type: 'tipper', licenseExpiryDate: '2027-09-30', trailerLicenseExpiryDate: '2027-09-29' },
  { code: 'M017', plate: 'ل ق ع 1682', trailerPlate: 'ل ق ط 8923', type: 'tipper', licenseExpiryDate: '2027-06-17', trailerLicenseExpiryDate: '2027-06-17' },
  { code: 'M018', plate: 'ل ق ع 1683', trailerPlate: 'ل ق ط 8925', type: 'tipper', licenseExpiryDate: '2027-06-17', trailerLicenseExpiryDate: '2027-06-17' },
  { code: 'M019', plate: 'ل ق ع 1786', trailerPlate: 'ل ق ط 8934', type: 'tipper', licenseExpiryDate: '2027-07-10', trailerLicenseExpiryDate: '2027-07-10' },
  { code: 'M020', plate: 'ل ق ع 1684', trailerPlate: 'ل ق ط 8924', type: 'tipper', licenseExpiryDate: '2027-06-23', trailerLicenseExpiryDate: '2027-06-23' },
  { code: 'M021', plate: 'ل ب ه 8374', trailerPlate: 'ل ن ع 1983', type: 'tipper', licenseExpiryDate: '2027-08-17', trailerLicenseExpiryDate: '2027-08-17' },
  { code: 'M022', plate: 'ل ب ه 8359', trailerPlate: 'ل ن ع 1984', type: 'tipper', licenseExpiryDate: '2027-08-17', trailerLicenseExpiryDate: '2027-08-17' },
  { code: 'M023', plate: 'ل ب ه 9524', trailerPlate: 'ل ن ع 2143', type: 'tipper', licenseExpiryDate: '2026-12-11', trailerLicenseExpiryDate: '2026-12-11' },
  { code: 'M024', plate: 'ل ب ه 9524', trailerPlate: 'ل ن ع 2143', type: 'tipper', licenseExpiryDate: '2026-12-15', trailerLicenseExpiryDate: '2026-12-15' },
  { code: 'M025', plate: 'ل ب ه 9386', trailerPlate: 'ل ن ع 2137', type: 'tipper', licenseExpiryDate: '2026-12-11', trailerLicenseExpiryDate: '2026-12-11' },
  { code: 'M026', plate: 'ل ب ه 9534', trailerPlate: 'ل ن ع 2139', type: 'tipper', licenseExpiryDate: '2026-12-15', trailerLicenseExpiryDate: '2026-12-15' },

  { code: 'B001', plate: 'ل ب ع 2896', trailerPlate: 'ل ع د 3971', type: 'tipper', licenseExpiryDate: '2027-09-15', trailerLicenseExpiryDate: '2027-09-15' },
  { code: 'B002', plate: 'ل ب ع 3596', trailerPlate: 'ل ع د 4135', type: 'tipper', licenseExpiryDate: '2026-12-05', trailerLicenseExpiryDate: '2026-12-05' },
  { code: 'B003', plate: 'ل ب ع 3564', trailerPlate: 'ل ع د 4132', type: 'tipper', licenseExpiryDate: '2026-12-01', trailerLicenseExpiryDate: '2026-12-01' },
  { code: 'B004', plate: 'ل ب ع 3251', trailerPlate: 'ل ع د 3985', type: 'tipper', licenseExpiryDate: '2027-10-14', trailerLicenseExpiryDate: '2027-10-14' },
  { code: 'B005', plate: 'ل ب ع 2897', trailerPlate: 'ل ع د 3972', type: 'tipper', licenseExpiryDate: '2027-09-15', trailerLicenseExpiryDate: '2027-09-15' },
  { code: 'B006', plate: 'ل ب ع 2895', trailerPlate: 'ل ع د 3974', type: 'tipper', licenseExpiryDate: '2027-09-14', trailerLicenseExpiryDate: '2027-09-14' },
  { code: 'B007', plate: 'ل ب ع 3249', trailerPlate: 'ل ع د 3986', type: 'tipper', licenseExpiryDate: '2027-10-22', trailerLicenseExpiryDate: '2027-10-22' },
  { code: 'B008', plate: 'ل ب ع 3256', trailerPlate: 'ل ع د 3984', type: 'tipper', licenseExpiryDate: '2027-10-14', trailerLicenseExpiryDate: '2027-10-14' },
  { code: 'B009', plate: 'ل ب ع 3254', trailerPlate: 'ل ع د 3987', type: 'tipper', licenseExpiryDate: '2027-10-14', trailerLicenseExpiryDate: '2027-10-14' },
  { code: 'B010', plate: 'ل ب ع 3517', trailerPlate: 'ل ع د 4129', type: 'tipper', licenseExpiryDate: '2027-11-10', trailerLicenseExpiryDate: '2027-11-09' },
  { code: 'B011', plate: 'ل ب ه 9216', trailerPlate: 'ل ق ط 8679', type: 'tipper', licenseExpiryDate: '2027-09-18', trailerLicenseExpiryDate: '2027-09-18' },
  { code: 'B012', plate: 'ل ب ه 9258', trailerPlate: 'ل ق ط 8694', type: 'tipper', licenseExpiryDate: '2027-09-24', trailerLicenseExpiryDate: '2027-09-24' },
  { code: 'B013', plate: 'ل ب ه 9263', trailerPlate: 'ل ق ط 8695', type: 'tipper', licenseExpiryDate: '2027-09-24', trailerLicenseExpiryDate: '2027-09-24' },
  { code: 'B014', plate: 'ل ب ه 9285', trailerPlate: 'ل ق ط 8712', type: 'tipper', licenseExpiryDate: '2027-09-29', trailerLicenseExpiryDate: '2027-09-29' },
  { code: 'B015', plate: 'ل ب ه 9286', trailerPlate: 'ل ق ط 8715', type: 'tipper', licenseExpiryDate: '2027-09-28', trailerLicenseExpiryDate: '2027-09-28' },
  { code: 'B016', plate: 'ل ق ع 1389', trailerPlate: 'ل ق ط 8795', type: 'tipper', licenseExpiryDate: '2027-05-17', trailerLicenseExpiryDate: '2027-05-03' },
  { code: 'B017', plate: 'ل ق ع 1394', trailerPlate: 'ل ق ط 8796', type: 'tipper', licenseExpiryDate: '2027-05-17', trailerLicenseExpiryDate: '2027-05-17' },
  { code: 'B018', plate: 'ل ق ع 1392', trailerPlate: 'ل ق ط 8794', type: 'tipper', licenseExpiryDate: '2027-05-03', trailerLicenseExpiryDate: '2027-05-03' },
  { code: 'B019', plate: 'ل ق ع 1728', trailerPlate: 'ل ق ط 8931', type: 'tipper', licenseExpiryDate: '2027-06-24', trailerLicenseExpiryDate: '2027-06-24' },
  { code: 'B020', plate: 'ل ق ع 1729', trailerPlate: 'ل ق ط 8927', type: 'tipper', licenseExpiryDate: '2027-06-24', trailerLicenseExpiryDate: '2027-06-25' },
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns local calendar date in YYYY-MM-DD format (avoids UTC midnight offset bugs).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function loadInitialVehicles(): Vehicle[] {
  let stored: Vehicle[] = [];
  try {
    const raw = localStorage.getItem('trucks');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed.map((v) => {
          const rawLicense =
            typeof v.licenseExpiryDate === 'string'
              ? v.licenseExpiryDate.trim()
              : '';
          const licenseExpiryDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawLicense)
            ? rawLicense
            : undefined;
          const rawTrailerLicense =
            typeof v.trailerLicenseExpiryDate === 'string'
              ? v.trailerLicenseExpiryDate.trim()
              : '';
          const trailerLicenseExpiryDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(
            rawTrailerLicense
          )
            ? rawTrailerLicense
            : undefined;
          const trailerPlate =
            typeof v.trailerPlate === 'string' && v.trailerPlate.trim()
              ? v.trailerPlate.trim()
              : undefined;
          return {
            id: String(v.id ?? generateId()),
            code: String(v.code ?? '').trim(),
            plate: String(v.plate ?? '').trim(),
            ...(trailerPlate ? { trailerPlate } : {}),
            type: v.type === 'flatbed' ? 'flatbed' : 'tipper',
            status:
              v.status === 'maintenance' || v.status === 'stopped'
                ? v.status
                : 'available',
            ...(licenseExpiryDate ? { licenseExpiryDate } : {}),
            ...(trailerLicenseExpiryDate ? { trailerLicenseExpiryDate } : {}),
          };
        });
      }
    }
  } catch {
    stored = [];
  }

  // Only seed default 46 trucks on first visit (or if storage was empty)
  // Note: We track a flag so if a user intentionally deletes a default truck, it stays deleted unless they reset fleet.
  const seeded = localStorage.getItem('fleet_seeded_v1');
  if (!seeded && stored.length === 0) {
    const initial: Vehicle[] = DEFAULT_TRUCKS.map((item) => ({
      id: generateId(),
      code: item.code,
      plate: item.plate,
      ...(item.trailerPlate ? { trailerPlate: item.trailerPlate } : {}),
      type: item.type,
      status: 'available',
      ...(item.licenseExpiryDate ? { licenseExpiryDate: item.licenseExpiryDate } : {}),
      ...(item.trailerLicenseExpiryDate
        ? { trailerLicenseExpiryDate: item.trailerLicenseExpiryDate }
        : {}),
    }));
    localStorage.setItem('trucks', JSON.stringify(initial));
    localStorage.setItem('fleet_seeded_v1', 'true');
    localStorage.setItem('fleet_licenses_46_local_v1', 'true');
    localStorage.setItem('fleet_trailers_46_local_v2', 'true');
    localStorage.setItem('fleet_plates_letters_46_local_v3', 'true');
    return initial;
  }

  // If upgrading from old HTML where fleet_seeded_v1 wasn't set yet, ensure missing defaults are merged once
  if (!seeded) {
    const existingCodes = new Set(stored.map((v) => v.code.toUpperCase()));
    const merged = [...stored];
    for (const item of DEFAULT_TRUCKS) {
      if (!existingCodes.has(item.code.toUpperCase())) {
        merged.push({
          id: generateId(),
          code: item.code,
          plate: item.plate,
          ...(item.trailerPlate ? { trailerPlate: item.trailerPlate } : {}),
          type: item.type,
          status: 'available',
          ...(item.licenseExpiryDate
            ? { licenseExpiryDate: item.licenseExpiryDate }
            : {}),
          ...(item.trailerLicenseExpiryDate
            ? { trailerLicenseExpiryDate: item.trailerLicenseExpiryDate }
            : {}),
        });
      }
    }
    localStorage.setItem('trucks', JSON.stringify(merged));
    localStorage.setItem('fleet_seeded_v1', 'true');
    return merged;
  }

  // One-time local merge of the 46 license dates, plate letters, trailer plates, and M023-M026 when upgrading an existing owner device
  const localPlatesSynced = localStorage.getItem('fleet_plates_letters_46_local_v3');
  if (!localPlatesSynced && stored.length > 0) {
    const byCode = new Map(stored.map((v) => [v.code.trim().toUpperCase(), v]));
    const updated = [...stored];
    const hasBulkLicenses =
      stored.filter((v) => Boolean(v.licenseExpiryDate || v.trailerLicenseExpiryDate))
        .length >= 15;

    for (const item of DEFAULT_TRUCKS) {
      const key = item.code.toUpperCase();
      const existing = byCode.get(key);
      if (!existing) {
        updated.push({
          id: generateId(),
          code: item.code,
          plate: item.plate,
          ...(item.trailerPlate ? { trailerPlate: item.trailerPlate } : {}),
          type: item.type,
          status: 'available',
          ...(item.licenseExpiryDate
            ? { licenseExpiryDate: item.licenseExpiryDate }
            : {}),
          ...(item.trailerLicenseExpiryDate
            ? { trailerLicenseExpiryDate: item.trailerLicenseExpiryDate }
            : {}),
        });
      } else {
        const curPlate = existing.plate.trim();
        const seedDigits = item.plate.replace(/\D/g, '');
        if (!curPlate || (seedDigits && curPlate === seedDigits) || !/[\u0600-\u06FFa-zA-Z]/.test(curPlate)) {
          existing.plate = item.plate;
        }
        if (!existing.trailerPlate && item.trailerPlate) {
          existing.trailerPlate = item.trailerPlate;
        }
        if (!hasBulkLicenses) {
          if (item.licenseExpiryDate) existing.licenseExpiryDate = item.licenseExpiryDate;
          if (item.trailerLicenseExpiryDate) {
            existing.trailerLicenseExpiryDate = item.trailerLicenseExpiryDate;
          }
        }
      }
    }
    localStorage.setItem('trucks', JSON.stringify(updated));
    localStorage.setItem('fleet_licenses_46_local_v1', 'true');
    localStorage.setItem('fleet_trailers_46_local_v2', 'true');
    localStorage.setItem('fleet_plates_letters_46_local_v3', 'true');
    return updated;
  }

  return stored;
}

export function loadInitialDrivers(): Driver[] {
  try {
    const raw = localStorage.getItem('drivers');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((d) => ({
      id: String(d.id ?? generateId()),
      name: String(d.name ?? '').trim(),
      phone: d.phone ? String(d.phone).trim() : '',
      status:
        d.status === 'leave' || d.status === 'stopped' ? d.status : 'available',
    }));
  } catch {
    return [];
  }
}

export function loadInitialTrips(): Trip[] {
  try {
    const raw = localStorage.getItem('trips');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t) => ({
      id: String(t.id ?? generateId()),
      date: String(t.date ?? getLocalDateString()),
      time: String(t.time ?? ''),
      truckId: String(t.truckId ?? ''),
      truck: String(t.truck ?? ''),
      driverId: String(t.driverId ?? ''),
      driver: String(t.driver ?? ''),
      cargo: String(t.cargo ?? ''),
      item: String(t.item ?? ''),
      berth: String(t.berth ?? ''),
      destination: String(t.destination ?? ''),
      tons: Number(t.tons) || 0,
      shift: t.shift === 'night' ? 'night' : 'morning',
      points: normalizeTripPoints(t.points),
    }));
  } catch {
    return [];
  }
}

export function loadInitialInternalStorage(): InternalStorageRecord[] {
  try {
    const raw = localStorage.getItem('internal_storage');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r) => ({
      id: String(r.id ?? generateId()),
      date: String(r.date ?? getLocalDateString()),
      truckNumber: String(r.truckNumber ?? '').trim(),
      driverName: String(r.driverName ?? '').trim(),
      tripsCount: Math.max(0, Math.round(Number(r.tripsCount) || 0)),
      vesselName: String(r.vesselName ?? '').trim(),
      cargoType: String(r.cargoType ?? '').trim(),
    }));
  } catch {
    return [];
  }
}

export function loadInitialWeeklyTrips(): WeeklyTripRecord[] {
  try {
    const raw = localStorage.getItem('weekly_trips');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r) => ({
      id: String(r.id ?? generateId()),
      date: String(r.date ?? getLocalDateString()),
      truckCode: String(r.truckCode ?? '').trim(),
      driverName: String(r.driverName ?? '').trim(),
      distribution: String(r.distribution ?? '').trim(),
    }));
  } catch {
    return [];
  }
}

export interface DefaultCatalogSeed {
  category: CatalogCategory;
  name: string;
  defaultPoints?: 1 | 1.5 | 2;
  notes?: string;
}

export const DEFAULT_CATALOG_SEEDS: DefaultCatalogSeed[] = [
  // جهات التوزيع والمصانع
  { category: 'destination', name: 'المصنع', defaultPoints: 1 },
  { category: 'destination', name: 'جلوبال', defaultPoints: 1 },
  { category: 'destination', name: 'الأصدقاء', defaultPoints: 1 },
  { category: 'destination', name: 'تشوين داخلي', defaultPoints: 1 },
  { category: 'destination', name: 'الوادي', defaultPoints: 1.5 },
  { category: 'destination', name: 'نيو السادات', defaultPoints: 1.5 },
  { category: 'destination', name: 'الخليل', defaultPoints: 1.5 },
  // الأصناف الشائعة
  { category: 'item', name: 'ذرة صفراء' },
  { category: 'item', name: 'ذرة أرجنتيني' },
  { category: 'item', name: 'ذرة برازيلي' },
  { category: 'item', name: 'ذرة أوكراني' },
  { category: 'item', name: 'بذرة صويا' },
  { category: 'item', name: 'قمح روسي' },
  { category: 'item', name: 'قمح أوكراني' },
  // الأرصفة الشائعة
  { category: 'berth', name: 'رصيف 85' },
  { category: 'berth', name: 'رصيف 84' },
  { category: 'berth', name: 'رصيف 54' },
  { category: 'berth', name: 'رصيف 66' },
];

export function loadInitialCatalogItems(): CatalogItem[] {
  let stored: CatalogItem[] = [];
  try {
    const raw = localStorage.getItem('catalog_items');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        stored = parsed
          .map((item): CatalogItem | null => {
            const name = String(item.name ?? '').trim();
            if (!name) return null;
            const category: CatalogCategory =
              item.category === 'vessel' ||
              item.category === 'item' ||
              item.category === 'berth'
                ? item.category
                : 'destination';
            const notes =
              typeof item.notes === 'string' && item.notes.trim()
                ? item.notes.trim()
                : undefined;
            return {
              id: String(item.id ?? generateId()),
              category,
              name,
              ...(category === 'destination'
                ? { defaultPoints: normalizeTripPoints(item.defaultPoints) }
                : {}),
              ...(notes ? { notes } : {}),
            };
          })
          .filter((x): x is CatalogItem => x !== null);
      }
    }
  } catch {
    stored = [];
  }

  const seeded = localStorage.getItem('fleet_catalog_seeded_v1');
  if (!seeded && stored.length === 0) {
    const initial: CatalogItem[] = DEFAULT_CATALOG_SEEDS.map((seed) => ({
      id: generateId(),
      category: seed.category,
      name: seed.name,
      ...(seed.category === 'destination'
        ? { defaultPoints: normalizeTripPoints(seed.defaultPoints) }
        : {}),
      ...(seed.notes ? { notes: seed.notes } : {}),
    }));
    localStorage.setItem('catalog_items', JSON.stringify(initial));
    localStorage.setItem('fleet_catalog_seeded_v1', 'true');
    return initial;
  }

  return stored;
}

export function loadInitialAuthorizations(): DriverAuthorization[] {
  try {
    const raw = localStorage.getItem('driver_authorizations');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item): DriverAuthorization | null => {
        const driverName = String(item.driverName ?? '').trim();
        const vehiclePlate = String(item.vehiclePlate ?? '').trim();
        if (!driverName || !vehiclePlate) return null;
        const company: AuthorizationCompany =
          item.company === 'bustan' ? 'bustan' : 'manasek';
        const fallbackDate = getLocalDateString();
        const startDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(
          String(item.startDate ?? '')
        )
          ? String(item.startDate)
          : fallbackDate;
        const endDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(
          String(item.endDate ?? '')
        )
          ? String(item.endDate)
          : fallbackDate;
        return {
          id: String(item.id ?? generateId()),
          company,
          driverName,
          vehiclePlate,
          trailerPlate: String(item.trailerPlate ?? '').trim(),
          startDate,
          endDate,
          ...(typeof item.nationalId === 'string' && item.nationalId.trim()
            ? { nationalId: item.nationalId.trim() }
            : {}),
          ...(typeof item.truckCode === 'string' && item.truckCode.trim()
            ? { truckCode: item.truckCode.trim() }
            : {}),
          showStamp: item.showStamp !== false,
        };
      })
      .filter((x): x is DriverAuthorization => x !== null);
  } catch {
    return [];
  }
}

export function loadInitialSavedLicenses(): SavedDriverLicense[] {
  try {
    const raw = localStorage.getItem('saved_driver_licenses');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item): SavedDriverLicense | null => {
        const driverName = String(item.driverName ?? '').trim();
        if (!driverName) return null;
        const company: AuthorizationCompany =
          item.company === 'bustan' ? 'bustan' : 'manasek';
        const fps = Array.isArray(item.photoFingerprints)
          ? item.photoFingerprints
              .map((s: unknown) => String(s ?? '').trim().slice(0, 80))
              .filter(Boolean)
              .slice(0, 8)
          : [];
        return {
          id: String(item.id ?? generateId()),
          company,
          driverName,
          nationalId: String(item.nationalId ?? '').trim().slice(0, 25),
          vehiclePlate: String(item.vehiclePlate ?? '').trim().slice(0, 40),
          trailerPlate: String(item.trailerPlate ?? '').trim().slice(0, 40),
          ...(typeof item.truckCode === 'string' && item.truckCode.trim()
            ? { truckCode: item.truckCode.trim().slice(0, 30) }
            : {}),
          photoFingerprints: fps,
          ...(typeof item.notes === 'string' && item.notes.trim()
            ? { notes: item.notes.trim().slice(0, 160) }
            : {}),
          ...(typeof item.updatedAtMs === 'number'
            ? { updatedAtMs: item.updatedAtMs }
            : {}),
        };
      })
      .filter((x): x is SavedDriverLicense => x !== null);
  } catch {
    return [];
  }
}
