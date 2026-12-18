import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  FileBadge2,
  FileCheck2,
  MessageCircle,
  RefreshCw,
  Scale,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { DriverAuthorization, Language, PageId } from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { DeviceNotificationState } from '../lib/licenseAlerts';
import { SmartAlert } from '../lib/smartAlerts';

interface SmartAlertsBellProps {
  lang: Language;
  alerts: SmartAlert[];
  dismissedCount: number;
  isVisitorMode: boolean;
  notificationPermission: DeviceNotificationState;
  onEnableNotifications: () => void;
  onNavigate: (page: PageId) => void;
  onRenewAuthorization: (auth: DriverAuthorization) => void;
  onQuickAssignVehicle: (vehicleId: string) => void;
  onCopyWhatsAppToday: () => void;
  onDismissAlert: (alertId: string) => void;
  onRestoreDismissed: () => void;
}

export const SmartAlertsBell: React.FC<SmartAlertsBellProps> = ({
  lang,
  alerts,
  dismissedCount,
  isVisitorMode,
  notificationPermission,
  onEnableNotifications,
  onNavigate,
  onRenewAuthorization,
  onQuickAssignVehicle,
  onCopyWhatsAppToday,
  onDismissAlert,
  onRestoreDismissed,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'critical' | 'ops'>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        e.target instanceof Node &&
        !containerRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const counts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let ops = 0;
    for (const a of alerts) {
      if (a.severity === 'critical') critical += 1;
      else if (a.severity === 'warning') warning += 1;
      if (
        a.category === 'fairness' ||
        a.category === 'maintenance' ||
        a.category === 'shift'
      ) {
        ops += 1;
      }
    }
    return { total: alerts.length, critical, warning, ops };
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    if (filter === 'critical') {
      return alerts.filter((a) => a.severity === 'critical');
    }
    if (filter === 'ops') {
      return alerts.filter(
        (a) =>
          a.category === 'fairness' ||
          a.category === 'maintenance' ||
          a.category === 'shift'
      );
    }
    return alerts;
  }, [alerts, filter]);

  const badgeTone =
    counts.critical > 0
      ? 'bg-rose-600 text-white'
      : counts.warning > 0
        ? 'bg-amber-500 text-slate-950'
        : 'bg-blue-600 text-white';

  const renderCategoryIcon = (alert: SmartAlert) => {
    const cls = 'h-4 w-4 shrink-0';
    if (alert.category === 'license') return <FileCheck2 className={cls} />;
    if (alert.category === 'authorization') return <FileBadge2 className={cls} />;
    if (alert.category === 'fairness') return <Scale className={cls} />;
    if (alert.category === 'maintenance') return <Wrench className={cls} />;
    if (alert.category === 'shift') return <Clock className={cls} />;
    return <MessageCircle className={cls} />;
  };

  const handleAction = (alert: SmartAlert) => {
    if (alert.actionType === 'renew-auth' && alert.authorization) {
      onRenewAuthorization(alert.authorization);
      setIsOpen(false);
      return;
    }
    if (alert.actionType === 'assign-vehicle' && alert.vehicleId) {
      onQuickAssignVehicle(alert.vehicleId);
      setIsOpen(false);
      return;
    }
    if (alert.actionType === 'copy-whatsapp') {
      onCopyWhatsAppToday();
      setIsOpen(false);
      return;
    }
    if (alert.targetPage) {
      onNavigate(alert.targetPage);
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={t('smartAlertsCenterTitle')}
        aria-label={t('smartAlertsCenterTitle')}
        aria-expanded={isOpen}
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border shadow-2xs transition-colors shrink-0 ${
          isOpen
            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
            : counts.critical > 0
              ? 'border-rose-200 bg-rose-50/80 text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
              : 'border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
        }`}
      >
        <Bell className="h-4 w-4" />
        {counts.total > 0 && (
          <span
            className={`absolute -top-1 -end-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-extrabold leading-none shadow-xs tabular-nums ${badgeTone}`}
          >
            {counts.total > 99 ? '99+' : counts.total}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t('smartAlertsCenterTitle')}
          className="fixed inset-x-3 top-18 z-50 flex max-h-[78vh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:end-0 sm:top-11 sm:w-[400px] dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle
                className={`h-4 w-4 shrink-0 ${
                  counts.critical > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              />
              <h3 className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                {t('smartAlertsCenterTitle')}
              </h3>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                {counts.total}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40">
            {(
              [
                ['all', `${t('smartAlertsFilterAll')} (${counts.total})`],
                ['critical', `${t('smartAlertsFilterCritical')} (${counts.critical})`],
                ['ops', `${t('smartAlertsFilterOps')} (${counts.ops})`],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  filter === val
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Alerts List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredAlerts.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500/80" />
                <p className="mt-2.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t('smartAlertsEmptyTitle')}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('smartAlertsEmptyDesc')}
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const iconBoxCls =
                  alert.severity === 'critical'
                    ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400'
                    : alert.severity === 'warning'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400'
                      : 'bg-blue-100 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400';

                const isDisabledAction =
                  isVisitorMode &&
                  (alert.actionType === 'renew-auth' ||
                    alert.actionType === 'assign-vehicle');

                return (
                  <div
                    key={alert.id}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/35"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBoxCls}`}
                    >
                      {renderCategoryIcon(alert)}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold leading-snug text-slate-900 dark:text-white">
                          {alert.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => onDismissAlert(alert.id)}
                          title={t('smartAlertDismissToday')}
                          aria-label={t('smartAlertDismissToday')}
                          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 shrink-0"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>

                      <p className="text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {alert.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {alert.meta ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-slate-400">
                            <Truck className="h-3 w-3" />
                            {alert.meta}
                          </span>
                        ) : (
                          <span />
                        )}

                        {alert.actionLabel && !isDisabledAction && (
                          <button
                            type="button"
                            onClick={() => handleAction(alert)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                              alert.actionType === 'renew-auth'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : alert.actionType === 'copy-whatsapp'
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                            }`}
                          >
                            {alert.actionType === 'renew-auth' && (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            {alert.actionType === 'copy-whatsapp' && (
                              <MessageCircle className="h-3 w-3" />
                            )}
                            {alert.actionType === 'assign-vehicle' && (
                              <Clock className="h-3 w-3" />
                            )}
                            <span>{alert.actionLabel}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {(notificationPermission === 'default' || dismissedCount > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              {notificationPermission === 'default' ? (
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-blue-700"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{t('enableNotifications')}</span>
                </button>
              ) : (
                <span />
              )}

              {dismissedCount > 0 && (
                <button
                  type="button"
                  onClick={onRestoreDismissed}
                  className="text-[11px] font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  {t('smartAlertsRestoreDismissed')} ({dismissedCount})
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
