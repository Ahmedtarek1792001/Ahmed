import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Check,
  Clock,
  FileCheck2,
  FileDown,
  Pencil,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { Language, Vehicle, VehicleType } from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import {
  classifyVehicleLicense,
  DeviceNotificationState,
  getVehicleLicenseAlerts,
  LicenseUrgency,
} from '../lib/licenseAlerts';

interface LicensesViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  notificationPermission: DeviceNotificationState;
  onEnableNotifications: () => void;
  onTestNotification: () => void;
  onUpdateVehicle: (id: string, patch: Partial<Vehicle>) => boolean;
}

type LicenseFilter =
  | 'all'
  | 'within3Days'
  | 'expired'
  | 'soon'
  | 'valid'
  | 'unset';
type AlertTab = 'auto' | 'all' | 'within3Days' | 'expired' | 'soon';
type LicenseSort = 'soonest' | 'code';

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const LicensesView: React.FC<LicensesViewProps> = ({
  lang,
  todayDate,
  vehicles,
  notificationPermission,
  onEnableNotifications,
  onTestNotification,
  onUpdateVehicle,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const [search, setSearch] = useState('');
  const [filterLicense, setFilterLicense] = useState<LicenseFilter>('all');
  const [alertTab, setAlertTab] = useState<AlertTab>('auto');
  const [filterType, setFilterType] = useState<'all' | VehicleType>('all');
  const [sortBy, setSortBy] = useState<LicenseSort>('soonest');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPlate, setEditPlate] = useState('');
  const [editTrailerPlate, setEditTrailerPlate] = useState('');
  const [editLicenseDate, setEditLicenseDate] = useState('');
  const [editTrailerLicenseDate, setEditTrailerLicenseDate] = useState('');

  const licenseAlerts = useMemo(
    () => getVehicleLicenseAlerts(vehicles, todayDate),
    [vehicles, todayDate]
  );

  const validLicensesCount = useMemo(() => {
    let count = 0;
    for (const v of vehicles) {
      if (classifyVehicleLicense(v.licenseExpiryDate, todayDate).urgency === 'valid') {
        count++;
      }
      if (
        classifyVehicleLicense(v.trailerLicenseExpiryDate, todayDate).urgency ===
        'valid'
      ) {
        count++;
      }
    }
    return count;
  }, [vehicles, todayDate]);

  const formatStatusLabel = (
    urgency: LicenseUrgency,
    daysRemaining: number | null
  ): string => {
    if (urgency === 'none' || daysRemaining === null) {
      return t('licenseNotSet');
    }
    if (urgency === 'expired') {
      return `${t('licenseExpiredDaysAgo')} ${Math.abs(daysRemaining)} ${t('licenseDaysUnit')}`;
    }
    if (urgency === 'urgent') {
      if (daysRemaining === 0) return t('licenseDueToday');
      if (daysRemaining === 1) return t('licenseOneDayLeft');
      return `${t('licenseDaysLeftPrefix')} ${daysRemaining} ${
        daysRemaining >= 3 ? t('licenseDaysPluralUnit') : t('licenseDaysUnit')
      }`;
    }
    if (urgency === 'soon') {
      return `${t('licenseDaysLeftPrefix')} ${daysRemaining} ${
        daysRemaining <= 10 ? t('licenseDaysPluralUnit') : t('licenseDaysUnit')
      }`;
    }
    return `${t('licenseValid')} (${daysRemaining} ${t('licenseDaysUnit')})`;
  };

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = vehicles.filter((v) => {
      if (filterType !== 'all' && v.type !== filterType) return false;

      const truckInfo = classifyVehicleLicense(v.licenseExpiryDate, todayDate);
      const trailerInfo = classifyVehicleLicense(
        v.trailerLicenseExpiryDate,
        todayDate
      );

      if (filterLicense === 'within3Days') {
        if (
          truckInfo.urgency !== 'urgent' &&
          trailerInfo.urgency !== 'urgent'
        ) {
          return false;
        }
      } else if (filterLicense === 'expired') {
        if (
          truckInfo.urgency !== 'expired' &&
          trailerInfo.urgency !== 'expired'
        ) {
          return false;
        }
      } else if (filterLicense === 'soon') {
        if (truckInfo.urgency !== 'soon' && trailerInfo.urgency !== 'soon') {
          return false;
        }
      } else if (filterLicense === 'valid') {
        const hasValid =
          truckInfo.urgency === 'valid' || trailerInfo.urgency === 'valid';
        const hasUrgentOrSoon =
          truckInfo.urgency === 'expired' ||
          truckInfo.urgency === 'urgent' ||
          truckInfo.urgency === 'soon' ||
          trailerInfo.urgency === 'expired' ||
          trailerInfo.urgency === 'urgent' ||
          trailerInfo.urgency === 'soon';
        if (!hasValid || hasUrgentOrSoon) {
          return false;
        }
      } else if (filterLicense === 'unset') {
        if (truckInfo.urgency !== 'none' && trailerInfo.urgency !== 'none') {
          return false;
        }
      }

      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        (v.trailerPlate?.toLowerCase().includes(q) ?? false)
      );
    });

    if (sortBy === 'code') {
      return [...list].sort((a, b) => a.code.localeCompare(b.code));
    }

    const getMinDays = (v: Vehicle): number => {
      const d1 = classifyVehicleLicense(v.licenseExpiryDate, todayDate).daysRemaining;
      const d2 = classifyVehicleLicense(
        v.trailerLicenseExpiryDate,
        todayDate
      ).daysRemaining;
      if (d1 !== null && d2 !== null) return Math.min(d1, d2);
      if (d1 !== null) return d1;
      if (d2 !== null) return d2;
      return Number.POSITIVE_INFINITY;
    };

    return [...list].sort((a, b) => {
      const minA = getMinDays(a);
      const minB = getMinDays(b);
      if (minA !== minB) return minA - minB;
      return a.code.localeCompare(b.code);
    });
  }, [vehicles, search, filterLicense, filterType, sortBy, todayDate]);

  const startEdit = (v: Vehicle, scrollToRow = false) => {
    setEditingId(v.id);
    setEditPlate(v.plate);
    setEditTrailerPlate(v.trailerPlate ?? '');
    setEditLicenseDate(v.licenseExpiryDate ?? '');
    setEditTrailerLicenseDate(v.trailerLicenseExpiryDate ?? '');
    if (scrollToRow) {
      window.setTimeout(() => {
        document
          .getElementById(`license-row-${v.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  };

  const saveEdit = (id: string) => {
    const ok = onUpdateVehicle(id, {
      plate: editPlate.trim(),
      trailerPlate: editTrailerPlate.trim(),
      licenseExpiryDate: editLicenseDate.trim(),
      trailerLicenseExpiryDate: editTrailerLicenseDate.trim(),
    });
    if (ok) {
      setEditingId(null);
    }
  };

  const handleExportLicensesCSV = () => {
    const headers = [
      t('code'),
      t('truckType'),
      t('plate'),
      t('truckLicenseExpiryDate'),
      t('status'),
      t('trailerPlate'),
      t('trailerLicenseExpiryDate'),
      t('status'),
    ];
    const rows = filteredVehicles.map((v) => {
      const truckInfo = classifyVehicleLicense(v.licenseExpiryDate, todayDate);
      const trailerInfo = classifyVehicleLicense(
        v.trailerLicenseExpiryDate,
        todayDate
      );
      return [
        v.code,
        v.type === 'flatbed' ? t('flatbed') : t('tipper'),
        v.plate || '-',
        v.licenseExpiryDate || '-',
        formatStatusLabel(truckInfo.urgency, truckInfo.daysRemaining),
        v.trailerPlate || '-',
        v.trailerLicenseExpiryDate || '-',
        formatStatusLabel(trailerInfo.urgency, trailerInfo.daysRemaining),
      ]
        .map(csvEscape)
        .join(',');
    });
    const csvContent = `\uFEFF${headers.map(csvEscape).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleet-licenses-${todayDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderLicenseCell = (expiryDate: string | undefined) => {
    const { urgency, daysRemaining } = classifyVehicleLicense(
      expiryDate,
      todayDate
    );
    if (urgency === 'none' || daysRemaining === null) {
      return (
        <span className="text-xs text-slate-400 dark:text-slate-500">
          {t('licenseNotSet')}
        </span>
      );
    }

    const statusLabel = formatStatusLabel(urgency, daysRemaining);
    const toneClass =
      urgency === 'expired' || urgency === 'urgent'
        ? 'text-rose-700 dark:text-rose-400'
        : urgency === 'soon'
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-emerald-700 dark:text-emerald-400';

    return (
      <div className="flex flex-col gap-0.5">
        <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
          {expiryDate}
        </span>
        <span className={`text-[11px] font-bold ${toneClass}`}>{statusLabel}</span>
      </div>
    );
  };

  const resolvedAlertTab: Exclude<AlertTab, 'auto'> =
    alertTab === 'auto'
      ? licenseAlerts.within3Days.length > 0
        ? 'within3Days'
        : 'all'
      : alertTab;

  const visibleAlertCards =
    resolvedAlertTab === 'within3Days'
      ? licenseAlerts.within3Days
      : resolvedAlertTab === 'expired'
        ? licenseAlerts.expired
        : resolvedAlertTab === 'soon'
          ? licenseAlerts.soon
          : licenseAlerts.allExpiring;

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setFilterLicense('all');
            setAlertTab('all');
          }}
          className={`rounded-2xl border bg-white p-5 text-start shadow-xs transition-colors dark:bg-slate-900/90 ${
            filterLicense === 'all'
              ? 'border-blue-400/80 dark:border-blue-600/70'
              : 'border-slate-200/80 hover:border-slate-300 dark:border-slate-800/80 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('licensesTotalTracked')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {vehicles.length}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('trucksUnit')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterLicense('within3Days');
            setAlertTab('within3Days');
          }}
          className={`rounded-2xl border bg-white p-5 text-start shadow-xs transition-colors dark:bg-slate-900/90 ${
            filterLicense === 'within3Days'
              ? 'border-rose-400/90 dark:border-rose-600/80'
              : 'border-slate-200/80 hover:border-rose-200 dark:border-slate-800/80 dark:hover:border-rose-900/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('licensesUrgentCount')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
                licenseAlerts.within3Days.length > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {licenseAlerts.within3Days.length}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('licenseUnitLabel')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterLicense('soon');
            setAlertTab('soon');
          }}
          className={`rounded-2xl border bg-white p-5 text-start shadow-xs transition-colors dark:bg-slate-900/90 ${
            filterLicense === 'soon'
              ? 'border-amber-400/90 dark:border-amber-600/80'
              : 'border-slate-200/80 hover:border-amber-200 dark:border-slate-800/80 dark:hover:border-amber-900/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('licensesSoonCount')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
                licenseAlerts.soon.length > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {licenseAlerts.soon.length}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('licenseUnitLabel')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterLicense('valid');
            setAlertTab('all');
          }}
          className={`rounded-2xl border bg-white p-5 text-start shadow-xs transition-colors dark:bg-slate-900/90 ${
            filterLicense === 'valid'
              ? 'border-emerald-400/90 dark:border-emerald-600/80'
              : 'border-slate-200/80 hover:border-emerald-200 dark:border-slate-800/80 dark:hover:border-emerald-900/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('licensesValidCount')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <FileCheck2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
              {validLicensesCount}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('licenseUnitLabel')}
            </span>
          </div>
        </button>
      </div>

      {/* License Alerts & Device Notification Settings */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                licenseAlerts.urgent.length > 0
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  : 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {t('licenseAlertsTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t('licenseAlertsSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {notificationPermission === 'granted' ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{t('notificationsEnabled')}</span>
                </span>
                <button
                  type="button"
                  onClick={onTestNotification}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{t('testNotification')}</span>
                </button>
              </>
            ) : notificationPermission === 'default' ? (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>{t('enableNotifications')}</span>
              </button>
            ) : notificationPermission === 'denied' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
                <BellOff className="h-3.5 w-3.5" />
                <span>{t('notificationsBlocked')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <BellOff className="h-3.5 w-3.5" />
                <span>{t('notificationsUnsupported')}</span>
              </span>
            )}
          </div>
        </div>

        {licenseAlerts.allExpiring.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4 space-y-3 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'within3Days' as const,
                    label: `${t('licensesUrgentCount')} (${licenseAlerts.within3Days.length})`,
                  },
                  ...(licenseAlerts.expired.length > 0
                    ? [
                        {
                          id: 'expired' as const,
                          label: `${t('licensesExpiredCount')} (${licenseAlerts.expired.length})`,
                        },
                      ]
                    : []),
                  ...(licenseAlerts.soon.length > 0
                    ? [
                        {
                          id: 'soon' as const,
                          label: `${t('licensesSoonCount')} (${licenseAlerts.soon.length})`,
                        },
                      ]
                    : []),
                  {
                    id: 'all' as const,
                    label: `${t('allTypes')} (${licenseAlerts.allExpiring.length})`,
                  },
                ]
              ).map((tab) => {
                const active = resolvedAlertTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAlertTab(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {visibleAlertCards.length === 0 ? (
              <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
                {t('noLicensesMatching')}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleAlertCards.map((alert) => {
                  const isUrgent =
                    alert.urgency === 'expired' || alert.urgency === 'urgent';
              return (
                <button
                  key={`${alert.vehicle.id}-${alert.target}`}
                  type="button"
                  onClick={() => startEdit(alert.vehicle, true)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition-colors ${
                    isUrgent
                      ? 'border-rose-200/90 bg-rose-50/70 hover:bg-rose-100/70 dark:border-rose-800/70 dark:bg-rose-950/40 dark:hover:bg-rose-950/60'
                      : 'border-amber-200/90 bg-amber-50/60 hover:bg-amber-100/60 dark:border-amber-800/70 dark:bg-amber-950/30 dark:hover:bg-amber-950/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                        {alert.vehicle.code}
                      </span>
                      {(alert.target === 'trailer'
                        ? alert.vehicle.trailerPlate || alert.vehicle.plate
                        : alert.vehicle.plate) ? (
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {alert.target === 'trailer'
                            ? alert.vehicle.trailerPlate || alert.vehicle.plate
                            : alert.vehicle.plate}
                        </span>
                      ) : null}
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        ·{' '}
                        {alert.target === 'trailer'
                          ? t('trailerLicenseShort')
                          : t('truckLicenseShort')}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      {alert.expiryDate}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-bold ${
                      isUrgent
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {alert.daysRemaining < 0
                      ? `${t('licenseExpiredDaysAgo')} ${Math.abs(alert.daysRemaining)} ${t('licenseDaysUnit')}`
                      : alert.daysRemaining === 0
                        ? t('licenseDueToday')
                        : alert.daysRemaining === 1
                          ? t('licenseOneDayLeft')
                          : `${t('licenseDaysLeftPrefix')} ${alert.daysRemaining} ${
                              alert.daysRemaining >= 3 && alert.daysRemaining <= 10
                                ? t('licenseDaysPluralUnit')
                                : t('licenseDaysUnit')
                            }`}
                  </span>
                </button>
              );
            })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Dedicated Licenses Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {t('licensesRegistryTitle')}
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ({filteredVehicles.length} / {vehicles.length})
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportLicensesCSV}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>{t('exportLicensesCSV')}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchTruckPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 ps-10 pe-3.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <select
              value={filterLicense}
              onChange={(e) =>
                setFilterLicense(e.target.value as LicenseFilter)
              }
              aria-label={t('licenseColumn')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('licenseFilterAll')}</option>
              <option value="within3Days">{t('licenseFilterUrgent')}</option>
              <option value="expired">{t('licenseFilterExpired')}</option>
              <option value="soon">{t('licenseFilterSoon')}</option>
              <option value="valid">{t('licenseFilterValid')}</option>
              <option value="unset">{t('licenseFilterUnset')}</option>
            </select>

            <select
              value={filterType}
              onChange={(e) =>
                setFilterType(e.target.value as 'all' | VehicleType)
              }
              aria-label={t('filterType')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allTypes')}</option>
              <option value="flatbed">{t('flatbed')}</option>
              <option value="tipper">{t('tipper')}</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as LicenseSort)}
              aria-label={t('licenseSortSoonest')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="soonest">{t('licenseSortSoonest')}</option>
              <option value="code">{t('licenseSortCode')}</option>
            </select>
          </div>
        </div>

        {filteredVehicles.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noLicensesMatching')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('code')}</th>
                  <th className="px-4 py-3.5 text-start">{t('plate')}</th>
                  <th className="px-4 py-3.5 text-start">
                    {t('truckLicenseExpiryDate')}
                  </th>
                  <th className="px-4 py-3.5 text-start">{t('trailerPlate')}</th>
                  <th className="px-4 py-3.5 text-start">
                    {t('trailerLicenseExpiryDate')}
                  </th>
                  <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredVehicles.map((v) => {
                  const isEditing = editingId === v.id;
                  return (
                    <tr
                      key={v.id}
                      id={`license-row-${v.id}`}
                      className={`transition-colors ${
                        isEditing
                          ? 'bg-blue-50/50 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {v.code}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {v.type === 'flatbed' ? t('flatbed') : t('tipper')}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editPlate}
                            onChange={(e) => setEditPlate(e.target.value)}
                            placeholder={t('platePlaceholder')}
                            className="w-32 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          <span className="font-semibold">{v.plate || '-'}</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="date"
                            value={editLicenseDate}
                            onChange={(e) => setEditLicenseDate(e.target.value)}
                            className="rounded-lg border border-blue-400 bg-white px-2.5 py-1 font-mono text-xs dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          renderLicenseCell(v.licenseExpiryDate)
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTrailerPlate}
                            onChange={(e) => setEditTrailerPlate(e.target.value)}
                            placeholder={t('trailerPlatePlaceholder')}
                            className="w-32 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          <span>{v.trailerPlate || '-'}</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="date"
                            value={editTrailerLicenseDate}
                            onChange={(e) =>
                              setEditTrailerLicenseDate(e.target.value)
                            }
                            className="rounded-lg border border-blue-400 bg-white px-2.5 py-1 font-mono text-xs dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          renderLicenseCell(v.trailerLicenseExpiryDate)
                        )}
                      </td>

                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(v.id)}
                                className="rounded-xl p-2 text-emerald-600 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                                title={t('save')}
                                aria-label={t('save')}
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title={t('cancel')}
                                aria-label={t('cancel')}
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(v)}
                              className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title={t('edit')}
                              aria-label={t('edit')}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
