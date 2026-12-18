import {
  Driver,
  DriverAuthorization,
  Language,
  normalizeTripPoints,
  PageId,
  ShiftType,
  ShiftVehicleState,
  Trip,
  Vehicle,
} from '../types/fleet';
import { normalizeArabicText } from './cargoClassification';
import {
  getDeviceNotificationState,
  getLicenseDaysRemaining,
  getVehicleLicenseAlerts,
  isValidIsoDate,
  sendDeviceNotification,
} from './licenseAlerts';

export type SmartAlertSeverity = 'critical' | 'warning' | 'info';
export type SmartAlertCategory =
  | 'license'
  | 'authorization'
  | 'fairness'
  | 'maintenance'
  | 'shift';

export interface SmartAlert {
  id: string;
  category: SmartAlertCategory;
  severity: SmartAlertSeverity;
  title: string;
  message: string;
  meta?: string;
  actionType?:
    | 'navigate'
    | 'renew-auth'
    | 'assign-vehicle'
    | 'copy-whatsapp';
  actionLabel?: string;
  targetPage?: PageId;
  authorization?: DriverAuthorization;
  vehicleId?: string;
}

export interface TripDraftWarning {
  id: string;
  level: 'critical' | 'warning';
  message: string;
}

const STATUS_SINCE_KEY = 'smart_status_since_v1';
const WHATSAPP_COPIED_KEY = 'whatsapp_summary_copied_dates_v1';
const DISMISSED_ALERTS_KEY = 'smart_alerts_dismissed_v1';
const AUTH_NOTIFIED_KEY = 'auth_notified_v1';
const SHIFT_DELAY_THRESHOLD_KEY = 'shift_delay_threshold_hours_v1';

export function readShiftDelayThresholdHours(): number {
  try {
    const raw = localStorage.getItem(SHIFT_DELAY_THRESHOLD_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 1 && num <= 24) return num;
  } catch {
    // ignore storage errors
  }
  return 3;
}

export function saveShiftDelayThresholdHours(hours: number): void {
  const clamped = Math.min(24, Math.max(1, Math.round(hours * 2) / 2));
  try {
    localStorage.setItem(SHIFT_DELAY_THRESHOLD_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}

interface StatusSinceEntry {
  status: string;
  since: string;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota issues
  }
}

export function addOneMonthIso(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, monthIdx + 1, day, 12, 0, 0);
  if (d.getDate() !== day) {
    d.setDate(0);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function markWhatsAppCopiedForDate(date: string): void {
  if (!isValidIsoDate(date)) return;
  const map = safeReadJson<Record<string, boolean>>(WHATSAPP_COPIED_KEY, {});
  const keys = Object.keys(map).sort().slice(-14);
  const next: Record<string, boolean> = {};
  for (const k of keys) next[k] = map[k];
  next[date] = true;
  safeWriteJson(WHATSAPP_COPIED_KEY, next);
}

export function hasCopiedWhatsAppForDate(date: string): boolean {
  if (!isValidIsoDate(date)) return false;
  const map = safeReadJson<Record<string, boolean>>(WHATSAPP_COPIED_KEY, {});
  return Boolean(map[date]);
}

export function readDismissedSmartAlerts(todayDate: string): Set<string> {
  const map = safeReadJson<Record<string, string>>(DISMISSED_ALERTS_KEY, {});
  const active = new Set<string>();
  for (const [id, date] of Object.entries(map)) {
    if (date === todayDate) active.add(id);
  }
  return active;
}

export function dismissSmartAlertForToday(
  alertId: string,
  todayDate: string
): void {
  const map = safeReadJson<Record<string, string>>(DISMISSED_ALERTS_KEY, {});
  const next: Record<string, string> = {};
  for (const [id, date] of Object.entries(map)) {
    if (date === todayDate) next[id] = date;
  }
  next[alertId] = todayDate;
  safeWriteJson(DISMISSED_ALERTS_KEY, next);
}

export function clearDismissedSmartAlerts(): void {
  try {
    localStorage.removeItem(DISMISSED_ALERTS_KEY);
  } catch {
    // ignore storage errors
  }
}

export function syncStatusSinceMap(
  vehicles: Vehicle[],
  drivers: Driver[],
  trips: Trip[],
  todayDate: string
): Record<string, StatusSinceEntry> {
  const prevMap = safeReadJson<Record<string, StatusSinceEntry>>(
    STATUS_SINCE_KEY,
    {}
  );
  const nextMap: Record<string, StatusSinceEntry> = {};

  // Find latest recorded trip date per truckId and normalized driver name
  const lastTruckTripDate = new Map<string, string>();
  const lastDriverTripDate = new Map<string, string>();
  for (const tr of trips) {
    if (!isValidIsoDate(tr.date)) continue;
    const prevTruck = lastTruckTripDate.get(tr.truckId);
    if (!prevTruck || tr.date > prevTruck) {
      lastTruckTripDate.set(tr.truckId, tr.date);
    }
    const normDrv = normalizeArabicText(tr.driver);
    if (normDrv) {
      const prevDrv = lastDriverTripDate.get(normDrv);
      if (!prevDrv || tr.date > prevDrv) {
        lastDriverTripDate.set(normDrv, tr.date);
      }
    }
  }

  for (const v of vehicles) {
    if (v.status === 'available') continue;
    const key = `v:${v.id}`;
    const existing = prevMap[key];
    if (existing && existing.status === v.status && isValidIsoDate(existing.since)) {
      nextMap[key] = existing;
    } else {
      const lastDate = lastTruckTripDate.get(v.id);
      const inferredSince =
        lastDate && lastDate < todayDate ? lastDate : todayDate;
      nextMap[key] = { status: v.status, since: inferredSince };
    }
  }

  for (const d of drivers) {
    if (d.status === 'available') continue;
    const key = `d:${d.id}`;
    const existing = prevMap[key];
    if (existing && existing.status === d.status && isValidIsoDate(existing.since)) {
      nextMap[key] = existing;
    } else {
      const lastDate = lastDriverTripDate.get(normalizeArabicText(d.name));
      const inferredSince =
        lastDate && lastDate < todayDate ? lastDate : todayDate;
      nextMap[key] = { status: d.status, since: inferredSince };
    }
  }

  safeWriteJson(STATUS_SINCE_KEY, nextMap);
  return nextMap;
}

export function buildSmartAlerts(params: {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  authorizations: DriverAuthorization[];
  whatsAppCopiedToday: boolean;
  shiftStates?: ShiftVehicleState[];
  shiftDelayThresholdHours?: number;
  nowHour?: number;
  nowMs?: number;
}): SmartAlert[] {
  const {
    lang,
    todayDate,
    vehicles,
    drivers,
    trips,
    authorizations,
    whatsAppCopiedToday,
    shiftStates = [],
    shiftDelayThresholdHours = 3,
    nowHour = new Date().getHours(),
    nowMs = Date.now(),
  } = params;
  const isAr = lang === 'ar';
  const alerts: SmartAlert[] = [];

  // 1. Vehicle & Trailer Licenses
  const licenseSummary = getVehicleLicenseAlerts(vehicles, todayDate);
  const topUrgentLicenses = licenseSummary.urgent.slice(0, 4);
  for (const item of topUrgentLicenses) {
    const targetName =
      item.target === 'trailer'
        ? isAr
          ? 'المقطورة'
          : 'Trailer'
        : isAr
          ? 'السيارة'
          : 'Truck';
    let title = '';
    let message = '';
    if (isAr) {
      if (item.daysRemaining < 0) {
        title = `رخصة ${targetName} منتهية — ${item.vehicle.code}`;
        message = `انتهت رخصة ${targetName} منذ ${Math.abs(item.daysRemaining)} يوم (${item.expiryDate}).`;
      } else if (item.daysRemaining === 0) {
        title = `رخصة ${targetName} تنتهي اليوم — ${item.vehicle.code}`;
        message = `اليوم آخر موعد لتجديد رخصة ${targetName} (${item.expiryDate}).`;
      } else {
        title = `رخصة ${targetName} قريبة من الانتهاء — ${item.vehicle.code}`;
        message = `متبقي ${item.daysRemaining} ${item.daysRemaining === 1 ? 'يوم' : 'أيام'} على انتهاء الرخصة (${item.expiryDate}).`;
      }
    } else {
      if (item.daysRemaining < 0) {
        title = `${targetName} License Expired — ${item.vehicle.code}`;
        message = `Expired ${Math.abs(item.daysRemaining)} day(s) ago (${item.expiryDate}).`;
      } else if (item.daysRemaining === 0) {
        title = `${targetName} License Due Today — ${item.vehicle.code}`;
        message = `Expires today (${item.expiryDate}).`;
      } else {
        title = `${targetName} License Expiring — ${item.vehicle.code}`;
        message = `${item.daysRemaining} day(s) left before expiry (${item.expiryDate}).`;
      }
    }
    alerts.push({
      id: `lic-${item.vehicle.id}-${item.target}`,
      category: 'license',
      severity: 'critical',
      title,
      message,
      meta: item.vehicle.plate || undefined,
      actionType: 'navigate',
      actionLabel: isAr ? 'فتح التراخيص' : 'Open Licenses',
      targetPage: 'licenses',
    });
  }

  if (licenseSummary.urgent.length > 4) {
    const extra = licenseSummary.urgent.length - 4;
    alerts.push({
      id: 'lic-urgent-extra',
      category: 'license',
      severity: 'critical',
      title: isAr
        ? `${extra} تراخيص عاجلة أخرى`
        : `${extra} More Urgent Licenses`,
      message: isAr
        ? 'توجد رخص أخرى منتهية أو تنتهي خلال 3 أيام، راجع صفحة التراخيص.'
        : 'Additional truck or trailer licenses are expired or due within 3 days.',
      actionType: 'navigate',
      actionLabel: isAr ? 'عرض الكل' : 'View All',
      targetPage: 'licenses',
    });
  }

  if (licenseSummary.soon.length > 0) {
    const sample = licenseSummary.soon
      .slice(0, 3)
      .map((s) => `${s.vehicle.code} (${s.daysRemaining}${isAr ? 'ي' : 'd'})`)
      .join(' · ');
    alerts.push({
      id: 'lic-soon-summary',
      category: 'license',
      severity: 'warning',
      title: isAr
        ? `${licenseSummary.soon.length} رخص تنتهي خلال 30 يوماً`
        : `${licenseSummary.soon.length} Licenses Expiring Within 30 Days`,
      message: sample,
      actionType: 'navigate',
      actionLabel: isAr ? 'مراجعة التراخيص' : 'Review Licenses',
      targetPage: 'licenses',
    });
  }

  // 2. Driver Port Authorizations Expiry (within 3 days or expired up to 14 days ago)
  const sortedAuths = [...authorizations].sort((a, b) =>
    a.endDate.localeCompare(b.endDate)
  );
  let authAlertCount = 0;
  for (const auth of sortedAuths) {
    const daysLeft = getLicenseDaysRemaining(auth.endDate, todayDate);
    if (daysLeft === null || daysLeft > 2 || daysLeft < -14) continue;
    authAlertCount += 1;
    if (authAlertCount > 5) continue;

    const severity: SmartAlertSeverity = daysLeft <= 1 ? 'critical' : 'warning';
    const title = isAr
      ? daysLeft < 0
        ? `انتهى تفويض الميناء — ${auth.driverName}`
        : daysLeft === 0
          ? `تفويض الميناء ينتهي اليوم — ${auth.driverName}`
          : `تفويض الميناء ينتهي خلال ${daysLeft === 1 ? 'يوم' : `${daysLeft} أيام`} — ${auth.driverName}`
      : daysLeft < 0
        ? `Port Authorization Expired — ${auth.driverName}`
        : daysLeft === 0
          ? `Port Authorization Expires Today — ${auth.driverName}`
          : `Port Authorization Expiring (${daysLeft}d) — ${auth.driverName}`;

    const companyName =
      auth.company === 'bustan'
        ? isAr
          ? 'شركة البستان'
          : 'Bustan'
        : isAr
          ? 'شركة مناسك'
          : 'Manasek';

    const message = isAr
      ? `${companyName} · سيارة ${auth.vehiclePlate} · ينتهي في ${auth.endDate}`
      : `${companyName} · Truck ${auth.vehiclePlate} · Ends ${auth.endDate}`;

    alerts.push({
      id: `auth-${auth.id}`,
      category: 'authorization',
      severity,
      title,
      message,
      meta: auth.truckCode || undefined,
      actionType: 'renew-auth',
      actionLabel: isAr ? 'تجديد شهر' : 'Renew 1 Month',
      targetPage: 'authorizations',
      authorization: auth,
    });
  }

  // 3. Fair Dispatch & Idle Available Vehicles
  const todayTrips = trips.filter((tr) => tr.date === todayDate);
  const availableVehicles = vehicles.filter((v) => v.status === 'available');
  if (todayTrips.length >= 2 && availableVehicles.length >= 2) {
    const counts = new Map<string, { trips: number; points: number }>();
    for (const tr of todayTrips) {
      const cur = counts.get(tr.truckId) ?? { trips: 0, points: 0 };
      cur.trips += 1;
      cur.points += normalizeTripPoints(tr.points);
      counts.set(tr.truckId, cur);
    }

    const idleVehicles = availableVehicles
      .filter((v) => (counts.get(v.id)?.trips ?? 0) === 0)
      .sort((a, b) => a.code.localeCompare(b.code));

    if (idleVehicles.length > 0 && idleVehicles.length < availableVehicles.length) {
      const codesPreview = idleVehicles
        .slice(0, 4)
        .map((v) => v.code)
        .join('، ');
      const extraIdle =
        idleVehicles.length > 4 ? ` (+${idleVehicles.length - 4})` : '';
      alerts.push({
        id: `fair-idle-${todayDate}`,
        category: 'fairness',
        severity: 'warning',
        title: isAr
          ? `${idleVehicles.length} سيارات متاحة بدون أي نقلة اليوم`
          : `${idleVehicles.length} Available Trucks With 0 Trips Today`,
        message: isAr
          ? `بينما خرجت سيارات أخرى اليوم، لم تُسجَّل نقلات لـ: ${codesPreview}${extraIdle}.`
          : `Active dispatches ran today, while these available trucks are idle: ${codesPreview}${extraIdle}.`,
        actionType: 'assign-vehicle',
        actionLabel: isAr
          ? `توجيه ${idleVehicles[0].code}`
          : `Assign ${idleVehicles[0].code}`,
        targetPage: 'trips',
        vehicleId: idleVehicles[0].id,
      });
    }

    let maxPts = 0;
    let minPts = Infinity;
    for (const v of availableVehicles) {
      const pts = counts.get(v.id)?.points ?? 0;
      if (pts > maxPts) maxPts = pts;
      if (pts < minPts) minPts = pts;
    }
    if (Number.isFinite(minPts) && maxPts - minPts >= 2.5) {
      alerts.push({
        id: `fair-gap-${todayDate}`,
        category: 'fairness',
        severity: 'info',
        title: isAr
          ? 'فجوة نقاط كبيرة في التوازيع اليوم'
          : 'Noticeable Points Gap in Today’s Dispatch',
        message: isAr
          ? `أعلى سيارة متاحة حققت ${maxPts} نقطة مقابل ${minPts} نقطة للأقل — راجع ترشيح التوزيع العادل.`
          : `Highest available truck has ${maxPts} pts vs ${minPts} pts lowest — review the Fair Queue.`,
        actionType: 'navigate',
        actionLabel: isAr ? 'مراجعة التوزيع' : 'Review Queue',
        targetPage: 'dashboard',
      });
    }
  }

  // 4. Prolonged Maintenance / Off-Duty Vehicles & Drivers (>= 3 days)
  const statusMap = syncStatusSinceMap(vehicles, drivers, trips, todayDate);
  for (const v of vehicles) {
    if (v.status === 'available') continue;
    const entry = statusMap[`v:${v.id}`];
    if (!entry) continue;
    const diff = getLicenseDaysRemaining(entry.since, todayDate);
    const daysOff = diff === null ? 0 : Math.max(0, -diff);
    if (daysOff < 3) continue;

    const statusText =
      v.status === 'maintenance'
        ? isAr
          ? 'في الصيانة'
          : 'in maintenance'
        : isAr
          ? 'متوقفة'
          : 'stopped';
    alerts.push({
      id: `maint-v-${v.id}`,
      category: 'maintenance',
      severity: daysOff >= 7 ? 'warning' : 'info',
      title: isAr
        ? `السيارة ${v.code} ${statusText} منذ ${daysOff} أيام`
        : `Truck ${v.code} ${statusText} for ${daysOff} days`,
      message: isAr
        ? `لم تعد للتشغيل منذ ${entry.since} — تحقق من حالتها في قائمة السيارات.`
        : `Marked off-duty since ${entry.since} — review readiness in Vehicles.`,
      meta: v.plate || undefined,
      actionType: 'navigate',
      actionLabel: isAr ? 'فتح السيارات' : 'Open Vehicles',
      targetPage: 'trucks',
    });
  }

  for (const d of drivers) {
    if (d.status === 'available') continue;
    const entry = statusMap[`d:${d.id}`];
    if (!entry) continue;
    const diff = getLicenseDaysRemaining(entry.since, todayDate);
    const daysOff = diff === null ? 0 : Math.max(0, -diff);
    if (daysOff < 3) continue;

    const statusText =
      d.status === 'leave'
        ? isAr
          ? 'في إجازة'
          : 'on leave'
        : isAr
          ? 'متوقف'
          : 'stopped';
    alerts.push({
      id: `maint-d-${d.id}`,
      category: 'maintenance',
      severity: 'info',
      title: isAr
        ? `السائق ${d.name} ${statusText} منذ ${daysOff} أيام`
        : `Driver ${d.name} ${statusText} for ${daysOff} days`,
      message: isAr
        ? `الحالة مسجلة منذ ${entry.since} — يُرجى مراجعة عودته للتشغيل.`
        : `Status unchanged since ${entry.since} — review availability.`,
      actionType: 'navigate',
      actionLabel: isAr ? 'لوحة التشغيل' : 'Dashboard',
      targetPage: 'dashboard',
    });
  }

  // 5. End-of-Shift & Daily WhatsApp Summary Reminder
  if (todayTrips.length > 0 && !whatsAppCopiedToday) {
    const hasMorningTrips = todayTrips.some((tr) => tr.shift === 'morning');
    const isMorningWrapWindow = nowHour >= 15 && nowHour < 18 && hasMorningTrips;
    const isEveningWrapWindow = nowHour >= 19 || nowHour < 4;

    if (isMorningWrapWindow || isEveningWrapWindow) {
      alerts.push({
        id: `shift-whatsapp-${todayDate}-${isMorningWrapWindow ? 'am' : 'pm'}`,
        category: 'shift',
        severity: 'warning',
        title: isAr
          ? isMorningWrapWindow
            ? 'تذكير ختام الوردية الصباحية'
            : 'تذكير ختام اليوم — ملخص واتساب'
          : isMorningWrapWindow
            ? 'Morning Shift Wrap-Up Reminder'
            : 'End-of-Day WhatsApp Summary Reminder',
        message: isAr
          ? `تم تسجيل ${todayTrips.length} نقلة اليوم ولم يتم نسخ ملخص الواتساب اليومي بعد.`
          : `${todayTrips.length} trip(s) logged today and the WhatsApp summary has not been copied yet.`,
        actionType: 'copy-whatsapp',
        actionLabel: isAr ? 'نسخ ملخص واتساب' : 'Copy WhatsApp Summary',
      });
    }
  }

  // 6. Prolonged Loading / Unloading Wait on Shift Board (Early Delay / Demurrage Detection)
  const thresholdMs = Math.max(1, shiftDelayThresholdHours) * 3600 * 1000;
  for (const st of shiftStates) {
    if (st.stage !== 'loading' && st.stage !== 'unloading') continue;
    if (!Number.isFinite(st.stageStartedAtMs) || st.stageStartedAtMs <= 0) continue;
    const elapsedMs = Math.max(0, nowMs - st.stageStartedAtMs);
    if (elapsedMs < thresholdMs) continue;

    const veh = vehicles.find((v) => v.id === st.vehicleId);
    if (!veh) continue;
    const totalMins = Math.floor(elapsedMs / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const durationText = isAr
      ? `${hrs} س${mins > 0 ? ` و${mins} د` : ''}`
      : `${hrs}h${mins > 0 ? ` ${mins}m` : ''}`;
    const stageName =
      st.stage === 'loading'
        ? isAr
          ? 'على الرصيف (في الشحن)'
          : 'loading at berth'
        : isAr
          ? 'عند العميل (في التفريغ)'
          : 'unloading at destination';
    const placeInfo =
      st.stage === 'loading'
        ? [st.cargo, st.berth].filter(Boolean).join(' · ')
        : [st.destination, st.cargo].filter(Boolean).join(' · ');

    alerts.push({
      id: `shift-wait-${veh.id}-${st.stage}`,
      category: 'shift',
      severity: elapsedMs >= thresholdMs * 1.5 ? 'critical' : 'warning',
      title: isAr
        ? `تأخير ${stageName} — ${veh.code} (${durationText})`
        : `Extended wait (${stageName}) — ${veh.code} (${durationText})`,
      message: isAr
        ? `${st.driverName ? `السائق: ${st.driverName}` : 'بدون سائق محدد'}${placeInfo ? ` · ${placeInfo}` : ''}. تجاوزت حد ${shiftDelayThresholdHours} ساعات.`
        : `${st.driverName ? `Driver: ${st.driverName}` : 'No driver assigned'}${placeInfo ? ` · ${placeInfo}` : ''}. Exceeded ${shiftDelayThresholdHours}h threshold.`,
      meta: veh.plate || undefined,
      actionType: 'navigate',
      actionLabel: isAr ? 'فتح دفتر التوزيعات' : 'Open Daily Distribution',
      targetPage: 'dailyDistribution',
    });
  }

  const rank: Record<SmartAlertSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function analyzeTripDraft(params: {
  lang: Language;
  truckId: string;
  driverName: string;
  cargo: string;
  destination: string;
  tons: number;
  shift: ShiftType;
  tripDate: string;
  todayDate: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  authorizations: DriverAuthorization[];
}): TripDraftWarning[] {
  const {
    lang,
    truckId,
    driverName,
    cargo,
    destination,
    tons,
    shift,
    tripDate,
    todayDate,
    vehicles,
    drivers,
    trips,
    authorizations,
  } = params;
  const isAr = lang === 'ar';
  const warnings: TripDraftWarning[] = [];

  const vehicle = vehicles.find((v) => v.id === truckId);
  if (vehicle) {
    if (vehicle.status !== 'available') {
      warnings.push({
        id: 'draft-truck-status',
        level: 'critical',
        message: isAr
          ? `تنبيه: السيارة ${vehicle.code} حالتها الحالية "${vehicle.status === 'maintenance' ? 'صيانة' : 'متوقفة'}" وليست متاحة للتشغيل.`
          : `Warning: Truck ${vehicle.code} is currently marked as ${vehicle.status}.`,
      });
    }

    const truckDays = getLicenseDaysRemaining(
      vehicle.licenseExpiryDate,
      todayDate
    );
    if (truckDays !== null && truckDays < 0) {
      warnings.push({
        id: 'draft-truck-lic-exp',
        level: 'critical',
        message: isAr
          ? `رخصة السيارة ${vehicle.code} منتهية منذ ${Math.abs(truckDays)} يوم (${vehicle.licenseExpiryDate}).`
          : `Truck ${vehicle.code} license expired ${Math.abs(truckDays)} day(s) ago.`,
      });
    } else if (truckDays !== null && truckDays <= 3) {
      warnings.push({
        id: 'draft-truck-lic-soon',
        level: 'warning',
        message: isAr
          ? `رخصة السيارة ${vehicle.code} تنتهي خلال ${truckDays} يوم (${vehicle.licenseExpiryDate}).`
          : `Truck ${vehicle.code} license expires in ${truckDays} day(s).`,
      });
    }

    const trailerDays = getLicenseDaysRemaining(
      vehicle.trailerLicenseExpiryDate,
      todayDate
    );
    if (trailerDays !== null && trailerDays < 0) {
      warnings.push({
        id: 'draft-trailer-lic-exp',
        level: 'critical',
        message: isAr
          ? `رخصة مقطورة ${vehicle.code} منتهية منذ ${Math.abs(trailerDays)} يوم.`
          : `Trailer license for ${vehicle.code} expired ${Math.abs(trailerDays)} day(s) ago.`,
      });
    }
  }

  const cleanDriver = driverName.trim();
  const normDriver = normalizeArabicText(cleanDriver);
  if (normDriver) {
    const matchedDriver = drivers.find(
      (d) => normalizeArabicText(d.name) === normDriver
    );
    if (matchedDriver && matchedDriver.status !== 'available') {
      warnings.push({
        id: 'draft-driver-status',
        level: 'critical',
        message: isAr
          ? `تنبيه: السائق "${matchedDriver.name}" مسجل حالياً في حالة "${matchedDriver.status === 'leave' ? 'إجازة' : 'متوقف'}".`
          : `Warning: Driver "${matchedDriver.name}" is marked as ${matchedDriver.status}.`,
      });
    }

    const driverAuths = authorizations
      .filter((a) => normalizeArabicText(a.driverName) === normDriver)
      .sort((a, b) => b.endDate.localeCompare(a.endDate));
    if (driverAuths.length > 0) {
      const latestAuth = driverAuths[0];
      const authDays = getLicenseDaysRemaining(latestAuth.endDate, tripDate || todayDate);
      if (authDays !== null && authDays < 0) {
        warnings.push({
          id: 'draft-driver-auth-exp',
          level: 'warning',
          message: isAr
            ? `تفويض الميناء للسائق "${latestAuth.driverName}" منتهي بتاريخ ${latestAuth.endDate}.`
            : `Port authorization for "${latestAuth.driverName}" expired on ${latestAuth.endDate}.`,
        });
      }
    }
  }

  const effectiveDate = tripDate || todayDate;
  const sameDateTrips = trips.filter((tr) => tr.date === effectiveDate);

  if (truckId) {
    const normCargo = normalizeArabicText(cargo);
    const normDest = normalizeArabicText(destination);
    const exactDup = sameDateTrips.find(
      (tr) =>
        tr.truckId === truckId &&
        tr.shift === shift &&
        (!normDest || normalizeArabicText(tr.destination) === normDest) &&
        (!normCargo || normalizeArabicText(tr.cargo) === normCargo) &&
        (normDest || normCargo)
    );
    const sameShiftCount = sameDateTrips.filter(
      (tr) => tr.truckId === truckId && tr.shift === shift
    ).length;

    if (exactDup) {
      warnings.push({
        id: 'draft-exact-duplicate',
        level: 'critical',
        message: isAr
          ? `تحذير تكرار: تم تسجيل نقلة مطابقة لنفس السيارة (${exactDup.truck}) إلى "${exactDup.destination || exactDup.cargo}" في نفس الوردية (${exactDup.time}).`
          : `Duplicate alert: A matching trip for ${exactDup.truck} in this shift was already logged at ${exactDup.time}.`,
      });
    } else if (sameShiftCount > 0) {
      warnings.push({
        id: 'draft-truck-repeat',
        level: 'warning',
        message: isAr
          ? `ملاحظة: السيارة سجلت بالفعل ${sameShiftCount} ${sameShiftCount === 1 ? 'نقلة' : 'نقلات'} في هذه الوردية بتاريخ ${effectiveDate}.`
          : `Note: This truck already has ${sameShiftCount} trip(s) in this shift on ${effectiveDate}.`,
      });
    }
  }

  if (normDriver) {
    const driverSameShift = sameDateTrips.filter(
      (tr) => tr.shift === shift && normalizeArabicText(tr.driver) === normDriver
    ).length;
    if (driverSameShift > 0) {
      warnings.push({
        id: 'draft-driver-repeat',
        level: 'warning',
        message: isAr
          ? `تنبيه: السائق "${cleanDriver}" مسجل له بالفعل ${driverSameShift} ${driverSameShift === 1 ? 'نقلة' : 'نقلات'} في نفس الوردية.`
          : `Note: Driver "${cleanDriver}" already has ${driverSameShift} trip(s) in this shift.`,
      });
    }
  }

  if (Number.isFinite(tons) && tons > 0) {
    const truckHistoryTons = truckId
      ? trips
          .filter((tr) => tr.truckId === truckId && tr.tons > 0)
          .map((tr) => tr.tons)
      : [];
    if (truckHistoryTons.length >= 3) {
      const avg =
        truckHistoryTons.reduce((sum, val) => sum + val, 0) /
        truckHistoryTons.length;
      if (avg > 0 && (tons > avg * 1.45 || tons < avg * 0.55)) {
        warnings.push({
          id: 'draft-tons-avg-mismatch',
          level: 'warning',
          message: isAr
            ? `تنبيه وزن غير معتاد: الوزن المدخل (${tons} طن) يختلف كثيراً عن متوسط هذه السيارة (${avg.toFixed(1)} طن).`
            : `Unusual tonnage: ${tons}t differs significantly from this truck's ${avg.toFixed(1)}t average.`,
        });
      }
    } else if (tons > 85 || tons < 5) {
      warnings.push({
        id: 'draft-tons-bounds',
        level: 'warning',
        message: isAr
          ? `تنبيه وزن: الوزن المدخل (${tons} طن) خارج النطاق المعتاد للشاحنات (5 – 85 طن) — تأكد من الرقم قبل الحفظ.`
          : `Unusual tonnage (${tons}t): please double-check the weight before saving.`,
      });
    }
  }

  return warnings;
}

export async function checkAndNotifyUrgentAuthorizations(
  authorizations: DriverAuthorization[],
  todayDate: string,
  lang: Language,
  force = false
): Promise<number> {
  if (getDeviceNotificationState() !== 'granted') {
    return 0;
  }

  const urgent = authorizations.filter((auth) => {
    const days = getLicenseDaysRemaining(auth.endDate, todayDate);
    return days !== null && days <= 1 && days >= -3;
  });

  if (urgent.length === 0) return 0;

  const notifiedMap = safeReadJson<Record<string, string>>(AUTH_NOTIFIED_KEY, {});
  const pending = force
    ? urgent
    : urgent.filter((a) => notifiedMap[a.id] !== todayDate);
  if (pending.length === 0) return 0;

  let sent = 0;
  for (const auth of pending.slice(0, 2)) {
    const days = getLicenseDaysRemaining(auth.endDate, todayDate) ?? 0;
    const title =
      lang === 'ar'
        ? days < 0
          ? `انتهى تفويض السائق — ${auth.driverName}`
          : days === 0
            ? `تفويض الميناء ينتهي اليوم — ${auth.driverName}`
            : `تفويض الميناء ينتهي غداً — ${auth.driverName}`
        : days < 0
          ? `Port Authorization Expired — ${auth.driverName}`
          : `Port Authorization Expiring — ${auth.driverName}`;
    const body =
      lang === 'ar'
        ? `سيارة ${auth.vehiclePlate} · تاريخ الانتهاء: ${auth.endDate}`
        : `Truck ${auth.vehiclePlate} · Ends ${auth.endDate}`;

    const ok = await sendDeviceNotification(
      title,
      body,
      `auth-${auth.id}-${todayDate}`
    );
    if (ok) sent += 1;
  }

  for (const auth of pending) {
    notifiedMap[auth.id] = todayDate;
  }
  safeWriteJson(AUTH_NOTIFIED_KEY, notifiedMap);
  return sent;
}
