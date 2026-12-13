import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FileDown,
  FileUp,
  MessageCircle,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  Driver,
  InternalStorageRecord,
  Language,
  normalizeTripPoints,
  ShiftType,
  Trip,
  Vehicle,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { buildWhatsAppDailySummary } from '../lib/whatsappSummary';
import { buildDistributionCommodityBreakdown } from '../lib/cargoClassification';
import standaloneHtmlTemplate from '../templates/transport-fleet-system.html?raw';
import firebaseConfig from '../../firebase-applet-config.json';
import { BrandLogo, isSafeLogoDataUrl } from './BrandLogo';

interface ReportsViewProps {
  lang: Language;
  theme?: 'light' | 'dark';
  isOwner: boolean;
  workspaceId?: string;
  ownerId?: string;
  todayDate: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  internalStorage: InternalStorageRecord[];
  onCopyWhatsAppSummary: (summaryText: string) => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (trip: Trip) => void;
  onClearDateTrips: (date: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  brandTitle?: string;
  brandSubtitle?: string;
  managedByName?: string;
  logoDataUrl?: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  lang,
  theme = 'light',
  isOwner,
  workspaceId,
  ownerId,
  todayDate,
  vehicles,
  drivers,
  trips,
  internalStorage,
  onCopyWhatsAppSummary,
  onEditTrip,
  onDeleteTrip,
  onClearDateTrips,
  onExportBackup,
  onImportBackup,
  brandTitle,
  brandSubtitle,
  managedByName,
  logoDataUrl,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);
  const resolvedBrandTitle = brandTitle?.trim() || t('brandTitle');
  const resolvedManagedByName = managedByName?.trim() || t('managedByName');
  const resolvedPrintSubtitle = brandSubtitle?.trim() || t('printSummaryTitle');

  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');
  const [cargoFilter, setCargoFilter] = useState<string>('all');
  const [showActiveOnly, setShowActiveOnly] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const uniqueCargosForDate = useMemo(() => {
    const set = new Set<string>();
    for (const tr of trips) {
      if (tr.date === selectedDate && tr.cargo.trim()) {
        set.add(tr.cargo.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [trips, selectedDate]);

  const dateTrips = useMemo(() => {
    return trips.filter((tr) => {
      if (tr.date !== selectedDate) return false;
      if (shiftFilter !== 'all' && tr.shift !== shiftFilter) return false;
      if (cargoFilter !== 'all' && tr.cargo.trim() !== cargoFilter) return false;
      return true;
    });
  }, [trips, selectedDate, shiftFilter, cargoFilter]);

  const summaryStats = useMemo(() => {
    let totalTons = 0;
    let morningCount = 0;
    let nightCount = 0;
    for (const tr of dateTrips) {
      totalTons += tr.tons;
      if (tr.shift === 'morning') morningCount += 1;
      else nightCount += 1;
    }
    return {
      totalTrips: dateTrips.length,
      totalTons,
      morningCount,
      nightCount,
    };
  }, [dateTrips]);

  const cargoItemRows = useMemo(() => {
    const map = new Map<
      string,
      { cargo: string; item: string; trips: number; tons: number }
    >();
    for (const tr of dateTrips) {
      const c = tr.cargo.trim() || t('unspecifiedCargo');
      const it = tr.item.trim() || t('unspecifiedItem');
      const key = `${c}__${it}`;
      const cur = map.get(key) ?? { cargo: c, item: it, trips: 0, tons: 0 };
      cur.trips += 1;
      cur.tons += tr.tons;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.tons - a.tons || b.trips - a.trips
    );
  }, [dateTrips, lang]);

  const vehicleRows = useMemo(() => {
    const byVehicle = new Map<
      string,
      { points: number; trips: number; tons: number }
    >();
    for (const tr of dateTrips) {
      const cur = byVehicle.get(tr.truckId) ?? { points: 0, trips: 0, tons: 0 };
      cur.points += normalizeTripPoints(tr.points);
      cur.trips += 1;
      cur.tons += tr.tons;
      byVehicle.set(tr.truckId, cur);
    }

    return vehicles
      .map((v) => {
        const stats = byVehicle.get(v.id) ?? { points: 0, trips: 0, tons: 0 };
        return {
          vehicle: v,
          pointsCount: stats.points,
          tripsCount: stats.trips,
          tonsCount: stats.tons,
        };
      })
      .filter((row) => (showActiveOnly ? row.tripsCount > 0 : true))
      .sort(
        (a, b) =>
          b.pointsCount - a.pointsCount ||
          b.tripsCount - a.tripsCount ||
          b.tonsCount - a.tonsCount
      );
  }, [vehicles, dateTrips, showActiveOnly]);

  const dateInternalStorage = useMemo(
    () => internalStorage.filter((r) => r.date === selectedDate),
    [internalStorage, selectedDate]
  );

  const internalSummary = useMemo(() => {
    let totalTrips = 0;
    for (const r of dateInternalStorage) {
      totalTrips += r.tripsCount;
    }
    return {
      totalRecords: dateInternalStorage.length,
      totalTrips,
    };
  }, [dateInternalStorage]);

  const activeVehiclePrintRows = useMemo(() => {
    const byVehicle = new Map<
      string,
      { points: number; trips: number; tons: number }
    >();
    for (const tr of dateTrips) {
      const cur = byVehicle.get(tr.truckId) ?? { points: 0, trips: 0, tons: 0 };
      cur.points += normalizeTripPoints(tr.points);
      cur.trips += 1;
      cur.tons += tr.tons;
      byVehicle.set(tr.truckId, cur);
    }
    return vehicles
      .map((v) => {
        const stats = byVehicle.get(v.id);
        if (!stats || stats.trips === 0) return null;
        return {
          vehicle: v,
          tripsCount: stats.trips,
          tonsCount: stats.tons,
        };
      })
      .filter(
        (
          row
        ): row is { vehicle: Vehicle; tripsCount: number; tonsCount: number } =>
          row !== null
      )
      .sort(
        (a, b) =>
          b.tripsCount - a.tripsCount ||
          b.tonsCount - a.tonsCount ||
          a.vehicle.code.localeCompare(b.vehicle.code)
      );
  }, [vehicles, dateTrips]);

  const vehiclePrintColumns = useMemo(() => {
    const count = activeVehiclePrintRows.length;
    if (count === 0) return [];
    const colCount = count > 18 ? 3 : count > 7 ? 2 : 1;
    const perCol = Math.ceil(count / colCount);
    const cols: Array<typeof activeVehiclePrintRows> = [];
    for (let i = 0; i < colCount; i++) {
      const slice = activeVehiclePrintRows.slice(i * perCol, (i + 1) * perCol);
      if (slice.length > 0) cols.push(slice);
    }
    return cols;
  }, [activeVehiclePrintRows]);

  const distributionBreakdown = useMemo(
    () =>
      buildDistributionCommodityBreakdown(
        dateTrips,
        vehicles,
        t('unspecifiedDestination'),
        t('unspecifiedSubtype')
      ),
    [dateTrips, vehicles, lang]
  );

  const activeDistributionSections = useMemo(() => {
    const defs = [
      {
        key: 'corn' as const,
        title: t('cornCategory'),
        alwaysShowSubtype: false,
        section: distributionBreakdown.corn,
        headerBg:
          'border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100',
        subBg:
          'bg-amber-50/50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-200',
        cardBorder: 'border-amber-200/80 dark:border-amber-800/60',
        badgeText: 'text-amber-800 dark:text-amber-300',
      },
      {
        key: 'seed' as const,
        title: t('seedCategory'),
        alwaysShowSubtype: true,
        section: distributionBreakdown.seed,
        headerBg:
          'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100',
        subBg:
          'bg-emerald-50/50 text-emerald-900 dark:bg-emerald-950/25 dark:text-emerald-200',
        cardBorder: 'border-emerald-200/80 dark:border-emerald-800/60',
        badgeText: 'text-emerald-800 dark:text-emerald-300',
      },
      {
        key: 'wheat' as const,
        title: t('wheatCategory'),
        alwaysShowSubtype: true,
        section: distributionBreakdown.wheat,
        headerBg:
          'border-blue-200 bg-blue-50/80 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-100',
        subBg:
          'bg-blue-50/50 text-blue-900 dark:bg-blue-950/25 dark:text-blue-200',
        cardBorder: 'border-blue-200/80 dark:border-blue-800/60',
        badgeText: 'text-blue-800 dark:text-blue-300',
      },
      {
        key: 'other' as const,
        title: t('otherCategory'),
        alwaysShowSubtype: false,
        section: distributionBreakdown.other,
        headerBg:
          'border-slate-200 bg-slate-100/90 text-slate-900 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100',
        subBg:
          'bg-slate-50 text-slate-800 dark:bg-slate-800/40 dark:text-slate-200',
        cardBorder: 'border-slate-200 dark:border-slate-800',
        badgeText: 'text-slate-700 dark:text-slate-300',
      },
    ];
    return defs.filter((d) => d.section.totalTrips > 0);
  }, [distributionBreakdown, lang]);

  const exportCSV = (rowsToExport: Trip[], filename: string) => {
    const headers = [
      'Date',
      'Time',
      'Vehicle',
      'Driver',
      'Cargo',
      'Item',
      'Berth',
      'Destination',
      'Tons',
      'Points',
      'Shift',
    ];
    const rows = [
      headers,
      ...rowsToExport.map((tr) => [
        tr.date,
        tr.time,
        tr.truck,
        tr.driver,
        tr.cargo,
        tr.item,
        tr.berth,
        tr.destination,
        tr.tons.toFixed(2),
        String(normalizeTripPoints(tr.points)),
        tr.shift === 'morning' ? t('morning') : t('night'),
      ]),
    ];

    const escapeCsvCell = (val: unknown): string => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const csv = rows
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob(['\ufeff' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Dedicated Single-Page Print Layout (A4 Portrait) */}
      <div className="print-only hidden bg-white text-slate-900 space-y-2 text-[10.5px] leading-tight">
        {/* Compact Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2">
          <div className="flex items-center gap-2.5">
            {isSafeLogoDataUrl(logoDataUrl) && (
              <BrandLogo
                logoDataUrl={logoDataUrl}
                alt={resolvedBrandTitle}
                className="h-9 w-9 shrink-0"
                roundedClassName="rounded-lg"
              />
            )}
            <div>
              <h1 className="text-base font-bold text-slate-900">
                {resolvedBrandTitle}
              </h1>
              <div className="text-[11px] font-semibold text-slate-600">
                {resolvedPrintSubtitle}
              </div>
            </div>
          </div>
          <div className="text-end">
            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {selectedDate}
            </div>
            <div className="text-[10px] text-slate-600">
              {shiftFilter === 'all'
                ? t('allShifts')
                : shiftFilter === 'morning'
                  ? t('morning')
                  : t('night')}{' '}
              · {cargoFilter === 'all' ? t('allCargos') : cargoFilter} ·{' '}
              {t('managedByLabel')}{' '}
              <strong className="text-slate-900">{resolvedManagedByName}</strong>
            </div>
          </div>
        </div>

        {/* Key KPIs (5 compact boxes) */}
        <div className="grid grid-cols-5 gap-2">
          <div className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500">
              {t('dateTripsLabel')}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {summaryStats.totalTrips}
            </div>
          </div>
          <div className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500">
              {t('totalTons')}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {summaryStats.totalTons.toFixed(2)}
            </div>
          </div>
          <div className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500">
              {t('morning')} / {t('night')}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {summaryStats.morningCount} / {summaryStats.nightCount}
            </div>
          </div>
          <div className="rounded border border-slate-400 bg-slate-100 px-2.5 py-1.5">
            <div className="text-[10px] font-bold text-slate-700">
              {t('totalInternalTrips')}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {internalSummary.totalTrips}
            </div>
          </div>
          <div className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500">
              {t('activeVehiclesCount')}
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums">
              {activeVehiclePrintRows.length}
            </div>
          </div>
        </div>

        {/* Section 1: Internal Storage Summary (كام نقلة تخزين) */}
        <div className="rounded border border-slate-300">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-2.5 py-1">
            <h2 className="text-xs font-bold text-slate-900">
              {t('dailyInternalStorageTitle')}
            </h2>
            <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
              {internalSummary.totalTrips} {t('tripsUnit')}
            </span>
          </div>
          {dateInternalStorage.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[10.5px] text-slate-500">
              {t('noInternalStorageForDate')}
            </div>
          ) : (
            <table className="w-full border-collapse text-start text-[10.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-2 py-1 text-start">{t('truckNumber')}</th>
                  <th className="px-2 py-1 text-start">{t('vesselName')}</th>
                  <th className="px-2 py-1 text-start">{t('cargoType')}</th>
                  <th className="px-2 py-1 text-end">{t('internalTripsCount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dateInternalStorage.map((rec) => (
                  <tr key={rec.id}>
                    <td className="px-2 py-1 font-mono font-bold text-slate-900">
                      {rec.truckNumber}
                    </td>
                    <td className="px-2 py-1 text-slate-700">
                      {rec.vesselName || '-'}
                    </td>
                    <td className="px-2 py-1 text-slate-700">
                      {rec.cargoType || '-'}
                    </td>
                    <td className="px-2 py-1 text-end font-mono font-bold text-slate-900 tabular-nums">
                      {rec.tripsCount}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 font-bold text-slate-900">
                  <td colSpan={3} className="px-2 py-1 text-start">
                    {t('totalLabel')} ({internalSummary.totalRecords}{' '}
                    {t('recordsUnit')})
                  </td>
                  <td className="px-2 py-1 text-end font-mono tabular-nums">
                    {internalSummary.totalTrips}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* Section 2: Distributions by Commodity & Destination (توازيع اليوم مفصولة ذرة / بذرة ونوعها / قمح ونوعه) */}
        <div className="rounded border border-slate-300">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-2.5 py-1">
            <h2 className="text-xs font-bold text-slate-900">
              {t('distributionSummaryTitle')}
            </h2>
            <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
              {distributionBreakdown.totalDestinations} · {summaryStats.totalTrips}{' '}
              {t('tripsUnit')} · {summaryStats.totalTons.toFixed(2)}{' '}
              {t('tonsUnit')}
            </span>
          </div>
          {activeDistributionSections.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[10.5px] text-slate-500">
              {t('noDistributionsForDate')}
            </div>
          ) : (
            <div className="divide-y divide-slate-300">
              {activeDistributionSections.map((cat) => (
                <div key={cat.key} className="p-1.5 space-y-1.5">
                  <div className="flex items-center justify-between rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-900">
                    <span>{cat.title}</span>
                    <span className="font-mono tabular-nums">
                      {cat.section.totalTrips} {t('trucksUnit')} ·{' '}
                      {cat.section.totalTons.toFixed(2)} {t('tonsUnit')}
                    </span>
                  </div>

                  {cat.section.subtypes.map((sub) => {
                    const showSubtypeHeader =
                      cat.alwaysShowSubtype || sub.subtype !== '';
                    return (
                      <div key={sub.subtypeKey} className="space-y-1">
                        {showSubtypeHeader && (
                          <div className="flex items-center justify-between rounded bg-slate-50 px-2 py-0.5 text-[9.5px] font-bold text-slate-800 border border-slate-200">
                            <span>
                              {t('commodityTypeLabel')}: {sub.displayName}
                            </span>
                            <span className="font-mono tabular-nums">
                              {sub.totalTrips} {t('trucksUnit')} ·{' '}
                              {sub.totalTons.toFixed(2)} {t('tonsUnit')}
                            </span>
                          </div>
                        )}
                        <div
                          className={`grid gap-1.5 ${
                            sub.destinations.length >= 3
                              ? 'grid-cols-3'
                              : sub.destinations.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                          }`}
                        >
                          {sub.destinations.map((group) => (
                            <div
                              key={group.key}
                              className="break-inside-avoid rounded border border-slate-300 overflow-hidden"
                            >
                              <div className="flex items-center justify-between gap-1.5 border-b border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                                <span className="truncate">
                                  {group.destination}
                                </span>
                                <span className="shrink-0 font-mono text-slate-700 tabular-nums">
                                  {group.trips.length} {t('trucksUnit')}
                                </span>
                              </div>
                              <table className="w-full border-collapse text-start text-[9.5px]">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                                    <th className="px-1.5 py-0.5 text-start">
                                      {t('truckNumber')}
                                    </th>
                                    <th className="px-1.5 py-0.5 text-end">
                                      {t('weightTons')}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {group.trips.map((tr) => (
                                    <tr key={tr.id}>
                                      <td className="px-1.5 py-0.5 font-mono font-bold text-slate-900">
                                        {tr.truck}
                                        {tr.plate ? (
                                          <span className="ms-1 text-[8.5px] font-normal text-slate-500">
                                            ({tr.plate})
                                          </span>
                                        ) : null}
                                      </td>
                                      <td className="px-1.5 py-0.5 text-end font-mono font-semibold text-slate-900 tabular-nums">
                                        {tr.tons.toFixed(2)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot>
                                  <tr className="border-t border-slate-300 bg-slate-50 font-bold text-slate-900">
                                    <td className="px-1.5 py-0.5 text-start">
                                      {t('totalLabel')}
                                    </td>
                                    <td className="px-1.5 py-0.5 text-end font-mono tabular-nums">
                                      {group.totalTons.toFixed(2)}{' '}
                                      {t('tonsUnit')}
                                    </td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 3: Trips per Vehicle (كام نقلة للعربية) */}
        <div className="rounded border border-slate-300">
          <div className="flex items-center justify-between border-b border-slate-300 bg-slate-100 px-2.5 py-1">
            <h2 className="text-xs font-bold text-slate-900">
              {t('printVehicleTripsTitle')}
            </h2>
            <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
              {activeVehiclePrintRows.length} · {summaryStats.totalTrips}{' '}
              {t('tripsUnit')} · {summaryStats.totalTons.toFixed(2)}{' '}
              {t('tonsUnit')}
            </span>
          </div>
          {activeVehiclePrintRows.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[10.5px] text-slate-500">
              {t('noDataForDate')}
            </div>
          ) : (
            <div
              className={`grid gap-2 p-2 ${
                vehiclePrintColumns.length === 3
                  ? 'grid-cols-3'
                  : vehiclePrintColumns.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
              }`}
            >
              {vehiclePrintColumns.map((colRows, colIdx) => (
                <table
                  key={colIdx}
                  className="w-full border-collapse border border-slate-200 text-start text-[10px]"
                >
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <th className="px-1.5 py-0.5 text-start">{t('truck')}</th>
                      <th className="px-1.5 py-0.5 text-center">
                        {t('tripsNumber')}
                      </th>
                      <th className="px-1.5 py-0.5 text-end">{t('tonsUnit')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {colRows.map(({ vehicle, tripsCount, tonsCount }) => (
                      <tr key={vehicle.id}>
                        <td className="px-1.5 py-0.5 font-mono font-bold text-slate-900">
                          {vehicle.code}
                          {vehicle.plate ? (
                            <span className="ms-1 text-[9px] font-normal text-slate-500">
                              ({vehicle.plate})
                            </span>
                          ) : null}
                        </td>
                        <td className="px-1.5 py-0.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                          {tripsCount}
                        </td>
                        <td className="px-1.5 py-0.5 text-end font-mono text-slate-700 tabular-nums">
                          {tonsCount.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          )}
        </div>

        {/* Section 4: Vessels & Cargo Types Summary */}
        {cargoItemRows.length > 0 && (
          <div className="rounded border border-slate-300">
            <div className="border-b border-slate-300 bg-slate-100 px-2.5 py-1">
              <h2 className="text-xs font-bold text-slate-900">
                {t('cargoSummaryTitle')}
              </h2>
            </div>
            <table className="w-full border-collapse text-start text-[10.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="px-2 py-1 text-start">{t('cargo')}</th>
                  <th className="px-2 py-1 text-start">{t('item')}</th>
                  <th className="px-2 py-1 text-end">{t('tripsNumber')}</th>
                  <th className="px-2 py-1 text-end">{t('totalTons')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cargoItemRows.map((row, idx) => (
                  <tr key={`${row.cargo}-${row.item}-${idx}`}>
                    <td className="px-2 py-1 font-semibold text-slate-900">
                      {row.cargo}
                    </td>
                    <td className="px-2 py-1 text-slate-700">{row.item}</td>
                    <td className="px-2 py-1 text-end font-mono font-bold text-slate-900 tabular-nums">
                      {row.trips}
                    </td>
                    <td className="px-2 py-1 text-end font-mono font-semibold text-slate-900 tabular-nums">
                      {row.tons.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Screen-Only Filter & Export Toolbar */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('dailyReport')}
            </h2>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value || todayDate);
                  setCargoFilter('all');
                }}
                aria-label={t('reportDate')}
                className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              />
            </div>

            <select
              value={shiftFilter}
              onChange={(e) =>
                setShiftFilter(e.target.value as 'all' | ShiftType)
              }
              aria-label={t('shift')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allShifts')}</option>
              <option value="morning">{t('morning')}</option>
              <option value="night">{t('night')}</option>
            </select>

            <select
              value={cargoFilter}
              onChange={(e) => setCargoFilter(e.target.value)}
              aria-label={t('cargo')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allCargos')}</option>
              {uniqueCargosForDate.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                onCopyWhatsAppSummary(
                  buildWhatsAppDailySummary({
                    lang,
                    date: selectedDate,
                    shiftFilter,
                    cargoFilter,
                    trips,
                    vehicles,
                    internalStorage,
                    brandTitle: resolvedBrandTitle,
                    managedByName: resolvedManagedByName,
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
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 dark:border dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t('printReport')}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportCSV(dateTrips, `trips-${selectedDate}.csv`)
              }
              disabled={dateTrips.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('exportSelectedCSV')}</span>
            </button>

            <button
              type="button"
              onClick={() => exportCSV(trips, 'trips-all.csv')}
              disabled={trips.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('exportAllCSV')}</span>
            </button>

            <button
              type="button"
              onClick={() => onClearDateTrips(selectedDate)}
              disabled={
                trips.filter((tr) => tr.date === selectedDate).length === 0
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('deleteDayTrips')}</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3 lg:grid-cols-5 dark:border-slate-800/80">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('todayTrips')}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {summaryStats.totalTrips}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalTons')}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
              {summaryStats.totalTons.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('morningTrips')}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400 tabular-nums">
              {summaryStats.morningCount}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('nightTrips')}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-700 dark:text-slate-300 tabular-nums">
              {summaryStats.nightCount}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalInternalTrips')}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
              {internalSummary.totalTrips}
            </div>
          </div>
        </div>
      </section>

      {/* Daily Internal Storage Summary (Screen) */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('dailyInternalStorageTitle')}
          </h3>
          <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {internalSummary.totalTrips} {t('tripsUnit')}
          </span>
        </div>

        {dateInternalStorage.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noInternalStorageForDate')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('truckNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('vesselName')}</th>
                  <th className="px-4 py-3.5 text-start">{t('cargoType')}</th>
                  <th className="px-4 py-3.5 text-end">{t('internalTripsCount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {dateInternalStorage.map((rec) => (
                  <tr
                    key={rec.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {rec.truckNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {rec.vesselName || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {rec.cargoType || '-'}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {rec.tripsCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Distributions by Commodity & Destination (Screen) */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('distributionSummaryTitle')}
          </h3>
          <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 tabular-nums">
            {distributionBreakdown.totalDestinations} · {summaryStats.totalTons.toFixed(2)}{' '}
            {t('tonsUnit')}
          </span>
        </div>

        {activeDistributionSections.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noDistributionsForDate')}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {activeDistributionSections.map((cat) => (
              <div key={cat.key} className="p-5 space-y-4">
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 ${cat.headerBg}`}
                >
                  <span className="text-sm font-bold">{cat.title}</span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${cat.badgeText}`}
                  >
                    {cat.section.totalTrips} {t('trucksUnit')} ·{' '}
                    {cat.section.totalTons.toFixed(2)} {t('tonsUnit')}
                  </span>
                </div>

                {cat.section.subtypes.map((sub) => {
                  const showSubtypeHeader =
                    cat.alwaysShowSubtype || sub.subtype !== '';
                  return (
                    <div key={sub.subtypeKey} className="space-y-3">
                      {showSubtypeHeader && (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3.5 py-2 text-xs font-bold dark:border-slate-800 ${cat.subBg}`}
                        >
                          <span>
                            {t('commodityTypeLabel')}: {sub.displayName}
                          </span>
                          <span className="font-mono tabular-nums">
                            {sub.totalTrips} {t('trucksUnit')} ·{' '}
                            {sub.totalTons.toFixed(2)} {t('tonsUnit')}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {sub.destinations.map((group) => (
                          <div
                            key={group.key}
                            className={`overflow-hidden rounded-xl border bg-slate-50/40 dark:bg-slate-950/40 ${cat.cardBorder}`}
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-100/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                              <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                                {group.destination}
                              </span>
                              <span
                                className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${cat.badgeText}`}
                              >
                                {group.trips.length} {t('trucksUnit')}
                              </span>
                            </div>
                            <table className="w-full border-collapse text-start text-sm">
                              <thead>
                                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                  <th className="px-4 py-2 text-start">
                                    {t('truckNumber')}
                                  </th>
                                  <th className="px-4 py-2 text-end">
                                    {t('weightTons')}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {group.trips.map((tr) => (
                                  <tr key={tr.id}>
                                    <td className="px-4 py-2 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                      {tr.truck}
                                      {tr.plate ? (
                                        <span className="ms-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                          ({tr.plate})
                                        </span>
                                      ) : null}
                                    </td>
                                    <td className="px-4 py-2 text-end font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                      {tr.tons.toFixed(2)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="border-t border-slate-200 bg-slate-100/70 font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                                  <td className="px-4 py-2 text-start">
                                    {t('totalLabel')}
                                  </td>
                                  <td className="px-4 py-2 text-end font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                                    {group.totalTons.toFixed(2)} {t('tonsUnit')}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Vessel / Cargo & Item Summary */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('cargoSummaryTitle')}
          </h3>
        </div>

        {cargoItemRows.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noDataForDate')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('cargo')}</th>
                  <th className="px-4 py-3.5 text-start">{t('item')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tripsNumber')}</th>
                  <th className="px-4 py-3.5 text-end">{t('totalTons')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {cargoItemRows.map((row, idx) => (
                  <tr
                    key={`${row.cargo}-${row.item}-${idx}`}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                      {row.cargo}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {row.item}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {row.trips}
                    </td>
                    <td className="px-4 py-3 text-end font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {row.tons.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Vehicle Breakdown */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('vehicleSummary')}
          </h3>
          <button
            type="button"
            onClick={() => setShowActiveOnly((prev) => !prev)}
            className="no-print rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {showActiveOnly ? t('showAllVehicles') : t('showActiveOnly')}
          </button>
        </div>

        {vehicleRows.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noDataForDate')}
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs dark:bg-slate-800/95">
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th className="px-4 py-3 text-start">{t('truck')}</th>
                  <th className="px-4 py-3 text-start">{t('truckType')}</th>
                  <th className="px-4 py-3 text-end">{t('pointsLabel')}</th>
                  <th className="px-4 py-3 text-end">{t('tripsNumber')}</th>
                  <th className="px-4 py-3 text-end">{t('totalTons')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {vehicleRows.map(
                  ({ vehicle, pointsCount, tripsCount, tonsCount }) => (
                    <tr
                      key={vehicle.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {vehicle.code}
                        {vehicle.plate ? (
                          <span className="ms-2 text-xs font-normal text-slate-400 dark:text-slate-500">
                            {vehicle.plate}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {vehicle.type === 'flatbed'
                          ? t('flatbed')
                          : t('tipper')}
                      </td>
                      <td className="px-4 py-2.5 text-end font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                        {pointsCount}
                      </td>
                      <td className="px-4 py-2.5 text-end font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {tripsCount}
                      </td>
                      <td className="px-4 py-2.5 text-end font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                        {tonsCount.toFixed(2)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detailed Trip Log */}
      <section className="no-print overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
          <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('tripLog')}
          </h3>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {dateTrips.length} {t('tripsUnit')}
          </span>
        </div>

        {dateTrips.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noDataForDate')}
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
                  <th className="px-4 py-3.5 text-start">{t('berth')}</th>
                  <th className="px-4 py-3.5 text-start">{t('destination')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tons')}</th>
                  <th className="px-4 py-3.5 text-end">{t('pointsLabel')}</th>
                  <th className="px-4 py-3.5 text-start">{t('shift')}</th>
                  <th className="no-print px-4 py-3.5 text-end">
                    {t('actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {[...dateTrips].reverse().map((trip) => (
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
                      {trip.berth || '-'}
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
                    <td className="no-print px-4 py-3 text-end whitespace-nowrap">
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

      {/* JSON Backup & Restore + Standalone HTML (Owner Only) */}
      {isOwner && (
        <section className="no-print flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('backupTitle')}
            </h3>
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              · {t('ownerOnlyLabel')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4" />
              <span>{t('exportBackup')}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportBackup(file);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FileUp className="h-4 w-4" />
              <span>{t('importBackup')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isOwner) return;
                const safeJson = JSON.stringify({
                  vehicles,
                  drivers,
                  trips,
                  lang,
                  theme,
                  workspaceId: workspaceId ?? '',
                  ownerId: ownerId ?? '',
                  firebaseConfig: {
                    apiKey: firebaseConfig.apiKey,
                    authDomain: firebaseConfig.authDomain,
                    projectId: firebaseConfig.projectId,
                    appId: firebaseConfig.appId,
                    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
                  },
                }).replace(/<\/script/gi, '<\\/script');
                const html = standaloneHtmlTemplate.replace(
                  '<!-- SNAPSHOT_PLACEHOLDER -->',
                  `<script>window.__INITIAL_SNAPSHOT__ = ${safeJson};</script>`
                );
                const blob = new Blob([html], {
                  type: 'text/html;charset=utf-8',
                });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'transport-fleet-system.html';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-950 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{t('downloadHtmlFile')}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
