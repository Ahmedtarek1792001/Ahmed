export type Language = 'ar' | 'en';

export type PageId =
  | 'dashboard'
  | 'dailyDistribution'
  | 'clients'
  | 'trips'
  | 'internalStorage'
  | 'directory'
  | 'authorizations'
  | 'trucks'
  | 'licenses'
  | 'weeklyReport'
  | 'reports';

export type AuthorizationCompany = 'manasek' | 'bustan';

export interface DriverAuthorization {
  id: string;
  company: AuthorizationCompany;
  driverName: string;
  vehiclePlate: string;
  trailerPlate: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  nationalId?: string;
  truckCode?: string;
  showStamp?: boolean;
}

export interface SavedDriverLicense {
  id: string;
  company: AuthorizationCompany;
  driverName: string;
  nationalId: string;
  vehiclePlate: string;
  trailerPlate: string;
  truckCode?: string;
  photoFingerprints: string[];
  notes?: string;
  updatedAtMs?: number;
}

export type CatalogCategory = 'destination' | 'vessel' | 'item' | 'berth';

export interface CatalogItem {
  id: string;
  category: CatalogCategory;
  name: string;
  defaultPoints?: TripPoints;
  notes?: string;
}

export type VehicleType = 'flatbed' | 'tipper';

export type VehicleStatus = 'available' | 'maintenance' | 'stopped';

export type DriverStatus = 'available' | 'leave' | 'stopped';

export type ShiftType = 'morning' | 'night';

export type TripPoints = 1 | 1.5 | 2;

export function normalizeTripPoints(val: unknown): TripPoints {
  const num = Number(val);
  if (num === 2) return 2;
  if (num === 1.5) return 1.5;
  return 1;
}

export interface Vehicle {
  id: string;
  code: string;
  plate: string;
  trailerPlate?: string;
  type: VehicleType;
  status: VehicleStatus;
  licenseExpiryDate?: string; // YYYY-MM-DD (optional truck license)
  trailerLicenseExpiryDate?: string; // YYYY-MM-DD (optional trailer license)
}

export interface Driver {
  id: string;
  name: string;
  phone?: string;
  status: DriverStatus;
}

export interface Trip {
  id: string;
  date: string; // YYYY-MM-DD (local time)
  time: string;
  truckId: string;
  truck: string; // vehicle code snapshot
  driverId: string;
  driver: string; // driver name snapshot
  cargo: string;
  item: string;
  berth: string;
  destination: string;
  tons: number;
  shift: ShiftType;
  points?: TripPoints;
}

export interface InternalStorageRecord {
  id: string;
  date: string; // YYYY-MM-DD (local time)
  truckNumber: string;
  driverName: string;
  tripsCount: number;
  vesselName: string;
  cargoType: string;
}

export interface WeeklyTripRecord {
  id: string;
  date: string; // YYYY-MM-DD (local time)
  truckCode: string;
  driverName: string;
  distribution: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export type ShiftStage =
  | 'yard'
  | 'loading'
  | 'transit'
  | 'unloading'
  | 'maintenance';

export interface ShiftVehicleState {
  id: string;
  vehicleId: string;
  stage: ShiftStage;
  driverName: string;
  cargo: string;
  item: string;
  berth: string;
  destination: string;
  shift: ShiftType;
  stageStartedAtMs: number;
  nextAssignment?: string;
  notes?: string;
  updatedByName?: string;
}

export interface TripPrefillDraft {
  truckId: string;
  driverName?: string;
  cargo?: string;
  item?: string;
  berth?: string;
  destination?: string;
  shift?: ShiftType;
}

export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
}

export type DistributionStatus =
  | 'loading_vessel'
  | 'en_route'
  | 'unloading'
  | 'returning';

export interface FleetClient {
  id: string;
  name: string;
  notes?: string;
  createdByName?: string;
  updatedByName?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface DailyDistributionLedger {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  notes?: string;
  copiedFromDate?: string;
  createdByName?: string;
  updatedByName?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface DistributionGroup {
  id: string;
  date: string; // YYYY-MM-DD
  clientId: string;
  clientName: string;
  cargoType?: string;
  orderIndex: number;
  notes?: string;
  createdByName?: string;
  updatedByName?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface DistributionItem {
  id: string;
  date: string; // YYYY-MM-DD
  groupId: string;
  clientId: string;
  clientName: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  vehicleCode: string;
  vehiclePlate: string;
  trailerPlate?: string;
  status: DistributionStatus;
  statusStartedAtMs: number;
  unloadingStartedAtMs: number;
  unloadingTotalMs: number;
  orderIndex: number;
  notes?: string;
  createdByName?: string;
  updatedByName?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface DistributionHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  itemId: string;
  groupId: string;
  clientId: string;
  clientName: string;
  vehicleId: string;
  vehicleCode: string;
  vehiclePlate: string;
  driverName: string;
  fromStatus: DistributionStatus | '';
  toStatus: DistributionStatus;
  durationMs: number;
  changedAtMs: number;
  changedByName: string;
  changedByUid: string;
  notes?: string;
}

