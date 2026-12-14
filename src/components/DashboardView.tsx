import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  FileBadge2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Truck,
  Route,
  Scale,
  Wrench,
} from 'lucide-react';
import {
  DriverAuthorization,
  InternalStorageRecord,
  Language,
  normalizeTripPoints,
  PageId,
  Trip,
  Vehicle,
  VehicleType,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import {
  DeviceNotificationState,
  getVehicleLicenseAlerts,
} from '../lib/licenseAlerts';
import { SmartAlert } from '../lib/smartAlerts';
import { buildWhatsAppDailySummary } from '../lib/whatsappSummary';

interface DashboardViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  trips: Trip[];
  internalStorage: InternalStorageRecord[];
  smartAlerts?: SmartAlert[];
  isVisitorMode?: boolean;
  notificationPermission: DeviceNotificationState;
  onEnableNotifications: () => void;
  onCopyWhatsAppSummary: (summaryText: string) => void;
  onNavigate: (page: PageId) => void;
  onQuickAssignVehicle: (vehicleId: string) => void;
  onRenewAuthorization?: (auth: DriverAuthorization) => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (trip: Trip) => void;
  brandTitle?: string;
  managedByName?: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  todayDate,
  vehicles,
  trips,
  internalStorage,
  smartAlerts = [],
  isVisitorMode = false,
  notificationPermission,
  onEnableNotifications,
  onCopyWhatsAppSummary,
  onNavigate,
  onQuickAssignVehicle,
  onRenewAuthorization,
  onEditTrip,
  onDeleteTrip,
  brandTitle,
  managedByName,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);
  const [typeFilter, setTypeFilter] = useState<'all' | VehicleType>('all');

  const opsSmartAlerts = useMemo(
    () => smartAlerts.filter((a) => a.category !== 'license').slice(0, 4),
    [smartAlerts]
  );

  const todayTrips = useMemo(
    () => trips.filter((tr) => tr.date === todayDate),
    [trips, todayDate]
  );

  const todayTons = useMemo(
    () => todayTrips.reduce((sum, tr) => sum + tr.tons, 0),
    [todayTrips]
  );

  const availableVehiclesCount = useMemo(
    () => vehicles.filter((v) => v.status === 'available').length,
    [vehicles]
  );

  const vehicleStatsToday = useMemo(() => {
    const map = new Map<
      string,
      { points: number; trips: number; tons: number }
    >();
    for (const tr of todayTrips) {
      const current = map.get(tr.truckId) ?? { points: 0, trips: 0, tons: 0 };
      current.points += normalizeTripPoints(tr.points);
      current.trips += 1;
      current.tons += tr.tons;
      map.set(tr.truckId, current);
    }
    return map;
  }, [todayTrips]);

  const recommendedVehicles = useMemo(() => {
    return vehicles
      .filter((v) => v.status === 'available')
      .filter((v) => (typeFilter === 'all' ? true : v.type === typeFilter))
      .map((v) => {
        const stats = vehicleStatsToday.get(v.id) ?? {
          points: 0,
          trips: 0,
          tons: 0,
        };
        return {
          vehicle: v,
          pointsCount: stats.points,
          tripsCount: stats.trips,
          tonsCount: stats.tons,
        };
      })
      .sort((a, b) => {
        if (a.pointsCount !== b.pointsCount)
          return a.pointsCount - b.pointsCount;
        if (a.tripsCount !== b.tripsCount) return a.tripsCount - b.tripsCount;
        if (a.tonsCount !== b.tonsCount) return a.tonsCount - b.tonsCount;
        return a.vehicle.code.localeCompare(b.vehicle.code);
      })
      .slice(0, 3);
  }, [vehicles, typeFilter, vehicleStatsToday]);

  const licenseAlerts = useMemo(
    () => getVehicleLicenseAlerts(vehicles, todayDate),
    [vehicles, todayDate]
  );

  const recentTrips = useMemo(() => {
    return [...todayTrips].reverse().slice(0, 10);
  }, [todayTrips]);

  const vehicleAvailabilityPct =
    vehicles.length > 0
      ? Math.round((availableVehiclesCount / vehicles.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Vehicle License Expiry Alert Strip (Only shown when licenses are expired or expiring within 30 days) */}
      {licenseAlerts.allExpiring.length > 0 && (() => {
        const hasWithin3Days = licenseAlerts.within3Days.length > 0;
        const hasExpired = licenseAlerts.expired.length > 0;
        const displayedAlerts = hasWithin3Days
          ? licenseAlerts.within3Days
          : hasExpired
            ? licenseAlerts.expired.slice(0, 4)
            : licenseAlerts.soon.slice(0, 4);
        const headlineText = hasWithin3Days
          ? `${licenseAlerts.within3Days.length} ${t('licenseUrgentSummary')}`
          : hasExpired
            ? `${licenseAlerts.expired.length} ${t('licenseExpiredSummary')}`
            : `${licenseAlerts.soon.length} ${t('licenseSoonSummary')}`;
        const isCritical = hasWithin3Days || hasExpired;

        return (
          <section
            className={`rounded-2xl border px-5 py-4 shadow-xs ${
              isCritical
                ? 'border-rose-200/90 bg-rose-50/80 dark:border-rose-900/70 dark:bg-rose-950/35'
                : 'border-amber-200/90 bg-amber-50/80 dark:border-amber-900/70 dark:bg-amber-950/35'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isCritical
                      ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400'
                      : 'bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-400'
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {headlineText}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-700 dark:text-slate-300">
                    {displayedAlerts.map((item, idx) => {
                      const statusLabel =
                        item.daysRemaining < 0
                          ? `${t('licenseExpiredDaysAgo')} ${Math.abs(item.daysRemaining)}${t('licenseDaysUnit')}`
                          : item.daysRemaining === 0
                            ? t('licenseDueToday')
                            : item.daysRemaining === 1
                              ? t('licenseOneDayLeft')
                              : `${t('licenseDaysLeftPrefix')} ${item.daysRemaining}${t('licenseDaysUnit')}`;
                      return (
                        <React.Fragment key={`${item.vehicle.id}-${item.target}`}>
                          {idx > 0 && (
                            <span
                              className="text-slate-300 dark:text-slate-600"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold tabular-nums">
                            <span className="text-slate-900 dark:text-slate-100">
                              {item.vehicle.code}
                            </span>
                            <span className="font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              (
                              {item.target === 'trailer'
                                ? t('trailerLicenseShort')
                                : t('truckLicenseShort')}
                              )
                            </span>
                            <span
                              className={
                                item.daysRemaining <= 3
                                  ? 'font-sans font-bold text-rose-600 dark:text-rose-400'
                                  : 'font-sans font-semibold text-amber-700 dark:text-amber-300'
                              }
                            >
                              {statusLabel}
                            </span>
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {notificationPermission === 'default' && (
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{t('enableNotifications')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('licenses')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <span>{t('viewVehiclesLicenses')}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
        );
      })()}

      {/* Smart Operations Alerts (Port Authorizations, Fair Dispatch, Maintenance Duration, End-of-Shift) */}
      {opsSmartAlerts.length > 0 && (
        <section className="rounded-2xl border border-blue-200/80 bg-white p-4 shadow-xs dark:border-blue-900/60 dark:bg-slate-900/90">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                {t('smartDashboardAlertsTitle')} ({opsSmartAlerts.length})
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {opsSmartAlerts.map((alert) => {
              const isCritical = alert.severity === 'critical';
              const isWarning = alert.severity === 'warning';
              const cardBorder = isCritical
                ? 'border-rose-200/90 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/25'
                : isWarning
                  ? 'border-amber-200/90 bg-amber-50/65 dark:border-amber-900/60 dark:bg-amber-950/25'
                  : 'border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50';

              const iconTone = isCritical
                ? 'text-rose-600 dark:text-rose-400'
                : isWarning
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-blue-600 dark:text-blue-400';

              const canRunAction =
                !isVisitorMode ||
                (alert.actionType !== 'renew-auth' &&
                  alert.actionType !== 'assign-vehicle');

              return (
                <div
                  key={alert.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${cardBorder}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className={`mt-0.5 shrink-0 ${iconTone}`}>
                      {alert.category === 'authorization' ? (
                        <FileBadge2 className="h-4 w-4" />
                      ) : alert.category === 'fairness' ? (
                        <Scale className="h-4 w-4" />
                      ) : alert.category === 'maintenance' ? (
                        <Wrench className="h-4 w-4" />
                      ) : (
                        <MessageCircle className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {alert.title}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {alert.message}
                      </div>
                    </div>
                  </div>

                  {alert.actionLabel && canRunAction && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          alert.actionType === 'renew-auth' &&
                          alert.authorization &&
                          onRenewAuthorization
                        ) {
                          onRenewAuthorization(alert.authorization);
                        } else if (
                          alert.actionType === 'assign-vehicle' &&
                          alert.vehicleId
                        ) {
                          onQuickAssignVehicle(alert.vehicleId);
                        } else if (alert.actionType === 'copy-whatsapp') {
                          const summary = buildWhatsAppDailySummary({
                            lang,
                            date: todayDate,
                            vehicles,
                            trips,
                            internalStorage,
                            brandTitle,
                            managedByName,
                          });
                          onCopyWhatsAppSummary(summary);
                        } else if (alert.targetPage) {
                          onNavigate(alert.targetPage);
                        }
                      }}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        alert.actionType === 'renew-auth' ||
                        alert.actionType === 'copy-whatsapp'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {alert.actionType === 'renew-auth' && (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>{alert.actionLabel}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Executive KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalTrucks')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {vehicles.length}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {availableVehiclesCount} {t('availableOfTotal')}
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
              style={{ width: `${vehicleAvailabilityPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('todayTrips')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <Route className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-blue-600 dark:text-blue-400 tabular-nums">
              {todayTrips.length}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('tripsUnit')}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalTons')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
              <Scale className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
              {todayTons.toFixed(2)}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('tonsUnit')}
            </span>
          </div>
        </div>
      </div>

      {/* Smart Fleet Distribution (2-Column Dispatch Queue — No Nested Card Borders) */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('smartDistribution')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('smartText')}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 self-start rounded-xl bg-slate-100 p-1 sm:self-auto dark:bg-slate-800/80"
            role="group"
            aria-label={t('filterType')}
          >
            {(['all', 'flatbed', 'tipper'] as const).map((filterVal) => {
              const label =
                filterVal === 'all'
                  ? t('allTypes')
                  : filterVal === 'flatbed'
                    ? t('flatbed')
                    : t('tipper');
              const active = typeFilter === filterVal;
              return (
                <button
                  key={filterVal}
                  type="button"
                  onClick={() => setTypeFilter(filterVal)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          {/* Vehicles Queue */}
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-3 dark:border-slate-800/80 dark:bg-slate-800/30">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t('smartVehiclesSection')}
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {availableVehiclesCount} {t('available')}
              </span>
            </div>

            {recommendedVehicles.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('noTrucksAvailable')}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {recommendedVehicles.map((entry, idx) => {
                  const isPrimary = idx === 0;
                  return (
                    <div
                      key={entry.vehicle.id}
                      className={`flex flex-col gap-3 px-6 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                        isPrimary
                          ? 'bg-blue-50/45 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums ${
                            isPrimary
                              ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                              {entry.vehicle.code}
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {entry.vehicle.type === 'flatbed'
                                ? t('flatbed')
                                : t('tipper')}
                            </span>
                            {entry.vehicle.plate && (
                              <>
                                <span
                                  className="text-slate-300 dark:text-slate-600"
                                  aria-hidden="true"
                                >
                                  ·
                                </span>
                                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {entry.vehicle.plate}
                                </span>
                              </>
                            )}
                          </div>
                          {entry.vehicle.trailerPlate && (
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {t('trailerShort')}: {entry.vehicle.trailerPlate}
                            </div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="tabular-nums">
                              {t('pointsToday')}:{' '}
                              <strong className="font-mono text-blue-700 dark:text-blue-400">
                                {entry.pointsCount}
                              </strong>
                            </span>
                            <span
                              className="text-slate-300 dark:text-slate-600"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <span className="tabular-nums">
                              {t('tripsCountToday')}:{' '}
                              <strong className="font-mono text-slate-800 dark:text-slate-200">
                                {entry.tripsCount}
                              </strong>
                            </span>
                            <span
                              className="text-slate-300 dark:text-slate-600"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <span className="tabular-nums">
                              {t('tonsToday')}:{' '}
                              <strong className="font-mono text-slate-800 dark:text-slate-200">
                                {entry.tonsCount.toFixed(2)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onQuickAssignVehicle(entry.vehicle.id)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isPrimary
                            ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t('assignTrip')}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Trips Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('recentTrips')}
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                onCopyWhatsAppSummary(
                  buildWhatsAppDailySummary({
                    lang,
                    date: todayDate,
                    trips,
                    vehicles,
                    internalStorage,
                    brandTitle,
                    managedByName,
                  })
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{t('copyWhatsappSummary')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <span>{t('viewAllReports')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {recentTrips.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('noTripsToday')}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t('logFirstTrip')}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('time')}</th>
                  <th className="px-4 py-3.5 text-start">{t('truck')}</th>
                  <th className="px-4 py-3.5 text-start">{t('driver')}</th>
                  <th className="px-4 py-3.5 text-start">{t('cargo')}</th>
                  <th className="px-4 py-3.5 text-start">{t('item')}</th>
                  <th className="px-4 py-3.5 text-start">{t('destination')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tons')}</th>
                  <th className="px-4 py-3.5 text-end">{t('pointsLabel')}</th>
                  <th className="px-4 py-3.5 text-start">{t('shift')}</th>
                  <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {recentTrips.map((trip) => (
                  <tr
                    key={trip.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {trip.time}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {trip.truck}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {trip.driver || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {trip.cargo || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {trip.item || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {trip.destination || '-'}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {trip.tons.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums whitespace-nowrap">
                      {normalizeTripPoints(trip.points)}
                    </td>
                    <td
                      className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                        trip.shift === 'morning'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {trip.shift === 'morning' ? t('morning') : t('night')}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTrip(trip)}
                          className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title={t('edit')}
                          aria-label={t('edit')}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTrip(trip)}
                          className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          title={t('delete')}
                          aria-label={t('delete')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
