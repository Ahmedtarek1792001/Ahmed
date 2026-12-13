import { Language, Vehicle } from '../types/fleet';

export const LICENSE_ALERT_THRESHOLD_DAYS = 3;

export type LicenseUrgency = 'expired' | 'urgent' | 'soon' | 'valid' | 'none';
export type LicenseTarget = 'truck' | 'trailer';

export interface VehicleLicenseAlert {
  vehicle: Vehicle;
  target: LicenseTarget;
  expiryDate: string;
  daysRemaining: number;
  urgency: Exclude<LicenseUrgency, 'none'>;
}

export type DeviceNotificationState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

const NOTIFIED_LOG_KEY = 'license_notified_v1';

export function isValidIsoDate(val: string | undefined): val is string {
  return Boolean(val && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val));
}

export function getLicenseDaysRemaining(
  expiryDate: string | undefined,
  todayDate: string
): number | null {
  if (!isValidIsoDate(expiryDate) || !isValidIsoDate(todayDate)) {
    return null;
  }
  const [ey, em, ed] = expiryDate.split('-').map(Number);
  const [ty, tm, td] = todayDate.split('-').map(Number);
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((expiryUtc - todayUtc) / 86_400_000);
}

export function classifyVehicleLicense(
  expiryDate: string | undefined,
  todayDate: string
): { urgency: LicenseUrgency; daysRemaining: number | null } {
  const daysRemaining = getLicenseDaysRemaining(expiryDate, todayDate);
  if (daysRemaining === null) {
    return { urgency: 'none', daysRemaining: null };
  }
  if (daysRemaining < 0) {
    return { urgency: 'expired', daysRemaining };
  }
  if (daysRemaining <= LICENSE_ALERT_THRESHOLD_DAYS) {
    return { urgency: 'urgent', daysRemaining };
  }
  if (daysRemaining <= 30) {
    return { urgency: 'soon', daysRemaining };
  }
  return { urgency: 'valid', daysRemaining };
}

export function getVehicleLicenseAlerts(
  vehicles: Vehicle[],
  todayDate: string
): {
  expired: VehicleLicenseAlert[];
  within3Days: VehicleLicenseAlert[];
  urgent: VehicleLicenseAlert[];
  soon: VehicleLicenseAlert[];
  allExpiring: VehicleLicenseAlert[];
} {
  const expired: VehicleLicenseAlert[] = [];
  const within3Days: VehicleLicenseAlert[] = [];
  const soon: VehicleLicenseAlert[] = [];

  for (const v of vehicles) {
    const checks: Array<{ target: LicenseTarget; date: string | undefined }> = [
      { target: 'truck', date: v.licenseExpiryDate },
      { target: 'trailer', date: v.trailerLicenseExpiryDate },
    ];
    for (const chk of checks) {
      if (!isValidIsoDate(chk.date)) continue;
      const { urgency, daysRemaining } = classifyVehicleLicense(
        chk.date,
        todayDate
      );
      if (daysRemaining === null || urgency === 'none' || urgency === 'valid') {
        continue;
      }
      const entry: VehicleLicenseAlert = {
        vehicle: v,
        target: chk.target,
        expiryDate: chk.date,
        daysRemaining,
        urgency,
      };
      if (urgency === 'expired') {
        expired.push(entry);
      } else if (urgency === 'urgent') {
        within3Days.push(entry);
      } else {
        soon.push(entry);
      }
    }
  }

  expired.sort((a, b) => a.daysRemaining - b.daysRemaining);
  within3Days.sort((a, b) => a.daysRemaining - b.daysRemaining);
  soon.sort((a, b) => a.daysRemaining - b.daysRemaining);

  const urgent = [...expired, ...within3Days];

  return {
    expired,
    within3Days,
    urgent,
    soon,
    allExpiring: [...urgent, ...soon],
  };
}

export function getDeviceNotificationState(): DeviceNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .getRegistration()
      .then(async (existing) => {
        if (existing) return existing;
        if (import.meta.env.DEV) {
          return navigator.serviceWorker
            .register('/sw-notifications.js')
            .catch(() => null);
        }
        return Promise.race<ServiceWorkerRegistration | null>([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) =>
            window.setTimeout(() => resolve(null), 1500)
          ),
        ]);
      })
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestDeviceNotificationPermission(): Promise<DeviceNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      await registerNotificationServiceWorker();
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function sendDeviceNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/assets/login-bg-mobile.jpg',
    badge: '/assets/login-bg-mobile.jpg',
    requireInteraction: true,
  };

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

function readNotifiedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeNotifiedMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(NOTIFIED_LOG_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export async function checkAndNotifyUrgentLicenses(
  vehicles: Vehicle[],
  todayDate: string,
  lang: Language,
  forceNotify = false
): Promise<number> {
  if (getDeviceNotificationState() !== 'granted') {
    return 0;
  }

  const { urgent } = getVehicleLicenseAlerts(vehicles, todayDate);
  if (urgent.length === 0) return 0;

  const notifiedMap = readNotifiedMap();
  const getNotifyKey = (item: VehicleLicenseAlert) =>
    `${item.vehicle.id}-${item.target}`;
  const pending = forceNotify
    ? urgent
    : urgent.filter((item) => notifiedMap[getNotifyKey(item)] !== todayDate);

  if (pending.length === 0) return 0;

  // Trigger individual notifications when <= 3 items, or combined summary + first items when many
  const toShow = pending.slice(0, 3);
  let sentCount = 0;

  for (const item of toShow) {
    const { vehicle, target, daysRemaining, expiryDate } = item;
    const plateLabel = vehicle.plate ? ` (${vehicle.plate})` : '';
    const targetLabelAr = target === 'trailer' ? 'المقطورة' : 'السيارة';
    const targetLabelEn = target === 'trailer' ? 'trailer' : 'truck';
    const targetTitleEn = target === 'trailer' ? 'Trailer' : 'Truck';

    let title = '';
    let body = '';

    if (lang === 'ar') {
      if (daysRemaining >= 2) {
        title = `تنبيه ترخيص ${targetLabelAr} ${vehicle.code}`;
        body = `فاضل ${daysRemaining} ${daysRemaining === 2 ? 'يوم' : 'أيام'} على تجديد رخصة ${targetLabelAr} للسيارة ${vehicle.code}${plateLabel} — تاريخ الانتهاء: ${expiryDate}`;
      } else if (daysRemaining === 1) {
        title = `تنبيه ترخيص ${targetLabelAr} ${vehicle.code}`;
        body = `فاضل يوم واحد على تجديد رخصة ${targetLabelAr} للسيارة ${vehicle.code}${plateLabel} — تاريخ الانتهاء: ${expiryDate}`;
      } else if (daysRemaining === 0) {
        title = `تجديد رخصة ${targetLabelAr} اليوم — ${vehicle.code}`;
        body = `اليوم هو موعد انتهاء رخصة ${targetLabelAr} للسيارة ${vehicle.code}${plateLabel} (${expiryDate})`;
      } else {
        title = `رخصة ${targetLabelAr} منتهية — ${vehicle.code}`;
        body = `انتهى ترخيص ${targetLabelAr} للسيارة ${vehicle.code}${plateLabel} منذ ${Math.abs(daysRemaining)} يوم (${expiryDate})`;
      }
    } else {
      if (daysRemaining >= 2) {
        title = `${targetTitleEn} License Renewal Soon — ${vehicle.code}`;
        body = `${daysRemaining} days remaining before ${targetLabelEn} license expires for ${vehicle.code}${plateLabel} (${expiryDate}).`;
      } else if (daysRemaining === 1) {
        title = `${targetTitleEn} License Renewal Tomorrow — ${vehicle.code}`;
        body = `1 day remaining before ${targetLabelEn} license expires for ${vehicle.code}${plateLabel} (${expiryDate}).`;
      } else if (daysRemaining === 0) {
        title = `${targetTitleEn} License Expires Today — ${vehicle.code}`;
        body = `${targetTitleEn} license for ${vehicle.code}${plateLabel} expires today (${expiryDate}).`;
      } else {
        title = `${targetTitleEn} License Expired — ${vehicle.code}`;
        body = `${targetTitleEn} license for ${vehicle.code}${plateLabel} expired ${Math.abs(daysRemaining)} day(s) ago (${expiryDate}).`;
      }
    }

    const ok = await sendDeviceNotification(
      title,
      body,
      `license-${vehicle.id}-${target}-${todayDate}`
    );
    if (ok) sentCount++;
  }

  if (pending.length > 3) {
    const extraCount = pending.length - 3;
    const title =
      lang === 'ar'
        ? `تنبيهات تراخيص إضافية (${extraCount})`
        : `${extraCount} More Vehicle License Alerts`;
    const body =
      lang === 'ar'
        ? `يوجد ${extraCount} رخص سيارات أو مقطورات قريبة من التجديد أو منتهية. راجع صفحة التراخيص.`
        : `${extraCount} more truck or trailer licenses need renewal. Open the Licenses page.`;
    await sendDeviceNotification(title, body, `license-extra-${todayDate}`);
  }

  for (const item of pending) {
    notifiedMap[getNotifyKey(item)] = todayDate;
  }
  writeNotifiedMap(notifiedMap);

  return sentCount;
}
