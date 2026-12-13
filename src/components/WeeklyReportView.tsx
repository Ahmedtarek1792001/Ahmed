import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Layers,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  CatalogItem,
  Driver,
  InternalStorageRecord,
  Language,
  ShiftType,
  Trip,
  Vehicle,
  WeeklyTripRecord,
} from '../types/fleet';
import { getTranslation, TranslationKey } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import {
  findMatchingVehicles,
  resolveVehicleCode,
} from '../lib/vehicleLookup';
import { normalizeArabicText } from '../lib/cargoClassification';

interface WeeklyReportViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  internalStorage: InternalStorageRecord[];
  records: WeeklyTripRecord[];
  catalogItems?: CatalogItem[];
  onAddRecord: (input: {
    date: string;
    truckCode: string;
    driverName: string;
    distribution: string;
  }) => boolean;
  onUpdateRecord: (
    id: string,
    patch: Partial<WeeklyTripRecord>
  ) => boolean;
  onDeleteRecord: (record: WeeklyTripRecord) => void;
  onCopyWhatsAppSummary: (summaryText: string) => void;
  brandTitle?: string;
  brandSubtitle?: string;
  managedByName?: string;
  logoDataUrl?: string;
}

type ReportViewMode = 'summary' | 'matrix';
type FleetGroup = 'manasek' | 'bustan' | 'other';
type FleetGroupFilter = 'all' | 'manasek' | 'bustan';

function getFleetGroup(truckCode: string): FleetGroup {
  const code = truckCode.trim().toUpperCase();
  if (code.startsWith('M')) return 'manasek';
  if (code.startsWith('B')) return 'bustan';
  return 'other';
}

function compareTruckCodesNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

const WEEKDAY_KEYS: TranslationKey[] = [
  'weeklyDayFri',
  'weeklyDaySat',
  'weeklyDaySun',
  'weeklyDayMon',
  'weeklyDayTue',
  'weeklyDayWed',
  'weeklyDayThu',
];

function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
}

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr: string, deltaDays: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalDate(d);
}

/**
 * Weekly work window starts on Friday (5) and ends on Thursday (4).
 */
function getFridayWeekStart(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const jsDay = d.getDay(); // 0=Sun .. 5=Fri .. 6=Sat
  const offsetFromFri = (jsDay - 5 + 7) % 7;
  d.setDate(d.getDate() - offsetFromFri);
  return formatLocalDate(d);
}

function formatShortDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}`;
}

function formatFullDateDisplay(dateStr: string, lang: Language): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getWeekdayIndexFromFri(dateStr: string): number {
  const d = parseLocalDate(dateStr);
  return (d.getDay() - 5 + 7) % 7;
}

export const WeeklyReportView: React.FC<WeeklyReportViewProps> = ({
  lang,
  todayDate,
  vehicles,
  drivers,
  trips,
  internalStorage,
  records,
  catalogItems = [],
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onCopyWhatsAppSummary,
  brandTitle,
  brandSubtitle,
  managedByName,
  logoDataUrl,
}) => {
  const t = (k: TranslationKey) => getTranslation(lang, k);
  const resolvedBrandTitle = brandTitle?.trim() || t('brandTitle');
  const resolvedManagedByName = managedByName?.trim() || t('managedByName');
  const resolvedPrintSubtitle = brandSubtitle?.trim() || t('weeklyPrintTitle');

  const currentWeekStart = useMemo(
    () => getFridayWeekStart(todayDate),
    [todayDate]
  );

  const [weekStart, setWeekStart] = useState<string>(() =>
    getFridayWeekStart(todayDate)
  );
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);

  const weekDays = useMemo(() => {
    return WEEKDAY_KEYS.map((key, idx) => {
      const dateStr = addDays(weekStart, idx);
      return {
        index: idx,
        date: dateStr,
        label: t(key),
        shortDate: formatShortDate(dateStr),
      };
    });
  }, [weekStart, lang]);

  // Quick Entry Form State
  const [formDate, setFormDate] = useState<string>(todayDate);
  const [truckCode, setTruckCode] = useState('');
  const [driverName, setDriverName] = useState('');
  const [distribution, setDistribution] = useState('');

  // Report Controls State
  const [viewMode, setViewMode] = useState<ReportViewMode>('summary');
  const [fleetGroupFilter, setFleetGroupFilter] =
    useState<FleetGroupFilter>('all');
  const [search, setSearch] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [distributionFilter, setDistributionFilter] = useState('all');
  const [showActiveOnly, setShowActiveOnly] = useState(true);
  const [selectedVehicleCode, setSelectedVehicleCode] = useState<string | null>(
    null
  );

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTruckCode, setEditTruckCode] = useState('');
  const [editDriverName, setEditDriverName] = useState('');
  const [editDistribution, setEditDistribution] = useState('');

  const truckInputRef = useRef<HTMLInputElement>(null);

  // Fleet lookup map by normalized uppercase truckCode + plate/digits resolution
  const vehicleByCodeMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) {
      const key = v.code.trim().toUpperCase();
      if (key) map.set(key, v);
    }
    return map;
  }, [vehicles]);

  const resolveTruckCode = useMemo(() => {
    return (rawTruck: string): string => resolveVehicleCode(rawTruck, vehicles);
  }, [vehicles]);

  // Suggestions for datalists
  const truckSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: { value: string; label?: string }[] = [];
    for (const v of vehicles) {
      const code = v.code.trim();
      if (code && !seen.has(code.toUpperCase())) {
        seen.add(code.toUpperCase());
        const plateInfo = [v.plate, v.trailerPlate].filter(Boolean).join(' · ');
        list.push({
          value: code,
          label: plateInfo ? `${code} (${plateInfo})` : code,
        });
      }
    }
    for (const r of records) {
      const code = r.truckCode.trim();
      if (code && !seen.has(code.toUpperCase())) {
        seen.add(code.toUpperCase());
        list.push({ value: code });
      }
    }
    return list;
  }, [vehicles, records]);

  const driverSuggestions = useMemo(() => {
    const seen = new Set<string>();
    for (const d of drivers) {
      if (d.name.trim()) seen.add(d.name.trim());
    }
    for (const r of records) {
      if (r.driverName.trim()) seen.add(r.driverName.trim());
    }
    for (const r of internalStorage) {
      if (r.driverName.trim()) seen.add(r.driverName.trim());
    }
    for (const tr of trips) {
      if (tr.driver.trim()) seen.add(tr.driver.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [drivers, records, internalStorage, trips]);

  const catalogDestinations = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of catalogItems) {
      if (c.category !== 'destination') continue;
      const clean = c.name.trim();
      const norm = normalizeArabicText(clean);
      if (clean && norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogItems]);

  const distributionSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (raw: string) => {
      const clean = raw.trim();
      const norm = normalizeArabicText(clean);
      if (clean && norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    };
    for (const d of catalogDestinations) add(d);
    for (const r of records) add(r.distribution);
    for (const tr of trips) add(tr.destination);
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogDestinations, records, trips]);

  interface CombinedWeeklyEntry {
    id: string;
    date: string;
    truckCode: string;
    driverName: string;
    distribution: string;
    distGroupKey: string;
    tripsCount: number;
    source: 'weekly' | 'trip' | 'internal';
    sourceRecord?: WeeklyTripRecord;
    tripMeta?: {
      cargo: string;
      item: string;
      tons: number;
      shift: ShiftType;
    };
    internalMeta?: {
      vesselName: string;
      cargoType: string;
    };
  }

  // Combined weekly entries (manual weeklyTrips + logged trips + automatic Internal Storage runs)
  const weekEntries = useMemo<CombinedWeeklyEntry[]>(() => {
    const list: CombinedWeeklyEntry[] = [];
    const internalDistLabel = t('weeklyInternalDistLabel');
    const operatingFallbackLabel = t('weeklyOperatingDistLabel');

    for (const r of records) {
      if (r.date < weekStart || r.date > weekEnd) continue;
      list.push({
        id: r.id,
        date: r.date,
        truckCode: resolveTruckCode(r.truckCode),
        driverName: r.driverName.trim(),
        distribution: r.distribution.trim(),
        distGroupKey: r.distribution.trim(),
        tripsCount: 1,
        source: 'weekly',
        sourceRecord: r,
      });
    }

    for (const tr of trips) {
      if (tr.date < weekStart || tr.date > weekEnd) continue;
      const matchedVeh = tr.truckId
        ? vehicles.find((v) => v.id === tr.truckId)
        : undefined;
      const directByTruck = resolveTruckCode(tr.truck);
      const resolvedCode =
        (directByTruck && vehicleByCodeMap.has(directByTruck.toUpperCase())
          ? directByTruck
          : matchedVeh?.code?.trim()) || directByTruck;
      if (!resolvedCode) continue;

      const cleanDest = (tr.destination ?? '').trim();
      const cargoFallback = [tr.cargo?.trim(), tr.item?.trim()]
        .filter(Boolean)
        .join(' - ');
      const distText = cleanDest || cargoFallback || operatingFallbackLabel;

      list.push({
        id: `trip-${tr.id}`,
        date: tr.date,
        truckCode: resolvedCode,
        driverName: (tr.driver ?? '').trim(),
        distribution: distText,
        distGroupKey: distText,
        tripsCount: 1,
        source: 'trip',
        tripMeta: {
          cargo: (tr.cargo ?? '').trim(),
          item: (tr.item ?? '').trim(),
          tons: Number(tr.tons) || 0,
          shift: tr.shift,
        },
      });
    }

    for (const r of internalStorage) {
      if (r.date < weekStart || r.date > weekEnd) continue;
      const cnt = Math.round(Number(r.tripsCount) || 0);
      if (cnt <= 0) continue;
      const resolvedCode = resolveTruckCode(r.truckNumber);
      if (!resolvedCode) continue;
      list.push({
        id: `internal-${r.id}`,
        date: r.date,
        truckCode: resolvedCode,
        driverName: (r.driverName ?? '').trim(),
        distribution: `${internalDistLabel} (${cnt})`,
        distGroupKey: internalDistLabel,
        tripsCount: cnt,
        source: 'internal',
        internalMeta: {
          vesselName: (r.vesselName ?? '').trim(),
          cargoType: (r.cargoType ?? '').trim(),
        },
      });
    }

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [
    records,
    trips,
    internalStorage,
    vehicles,
    vehicleByCodeMap,
    weekStart,
    weekEnd,
    resolveTruckCode,
    lang,
  ]);

  // Unique filters inside selected week
  const weekDriverOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const r of weekEntries) {
      if (r.driverName.trim()) seen.add(r.driverName.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [weekEntries]);

  const weekDistributionOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const r of weekEntries) {
      if (r.distGroupKey.trim()) seen.add(r.distGroupKey.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [weekEntries]);

  // Filtered entries for the selected week
  const filteredWeekEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weekEntries.filter((r) => {
      if (driverFilter !== 'all' && r.driverName.trim() !== driverFilter) {
        return false;
      }
      if (
        distributionFilter !== 'all' &&
        r.distGroupKey.trim() !== distributionFilter
      ) {
        return false;
      }
      if (!q) return true;
      const fleetV = vehicleByCodeMap.get(r.truckCode.trim().toUpperCase());
      return (
        r.truckCode.toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q) ||
        r.distribution.toLowerCase().includes(q) ||
        r.distGroupKey.toLowerCase().includes(q) ||
        (r.tripMeta?.cargo ?? '').toLowerCase().includes(q) ||
        (r.tripMeta?.item ?? '').toLowerCase().includes(q) ||
        (r.internalMeta?.vesselName ?? '').toLowerCase().includes(q) ||
        (r.internalMeta?.cargoType ?? '').toLowerCase().includes(q) ||
        (fleetV?.plate ?? '').toLowerCase().includes(q) ||
        (fleetV?.trailerPlate ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    weekEntries,
    driverFilter,
    distributionFilter,
    search,
    vehicleByCodeMap,
  ]);

  // KPIs derived from filteredWeekEntries
  const kpis = useMemo(() => {
    const activeTrucks = new Set<string>();
    const uniqueDrivers = new Set<string>();
    const uniqueDists = new Set<string>();
    let totalTrips = 0;
    for (const r of filteredWeekEntries) {
      totalTrips += r.tripsCount;
      if (r.truckCode.trim()) activeTrucks.add(r.truckCode.trim().toUpperCase());
      if (r.driverName.trim()) uniqueDrivers.add(r.driverName.trim());
      if (r.distGroupKey.trim()) uniqueDists.add(r.distGroupKey.trim());
    }
    return {
      totalTrips,
      activeTrucks: activeTrucks.size,
      uniqueDrivers: uniqueDrivers.size,
      uniqueDistributions: uniqueDists.size,
    };
  }, [filteredWeekEntries]);

  // Aggregated per-vehicle rows
  interface VehicleWeeklySummaryRow {
    key: string;
    truckCode: string;
    fleetGroup: FleetGroup;
    displayCode: string;
    vehicle?: Vehicle;
    tripsCount: number;
    drivers: { name: string; count: number }[];
    distributions: { name: string; count: number }[];
    chronologicalTrips: CombinedWeeklyEntry[];
    byDay: CombinedWeeklyEntry[][]; // 7 slots Fri..Thu
  }

  const buildAggregatedRows = (
    includeAllFleetVehicles: boolean,
    sortByCodeOrder: boolean
  ): VehicleWeeklySummaryRow[] => {
    const map = new Map<
      string,
      {
        truckCode: string;
        vehicle?: Vehicle;
        trips: CombinedWeeklyEntry[];
      }
    >();

    if (includeAllFleetVehicles) {
      const q = search.trim().toLowerCase();
      for (const v of vehicles) {
        const key = v.code.trim().toUpperCase();
        if (!key) continue;
        if (
          q &&
          !v.code.toLowerCase().includes(q) &&
          !v.plate.toLowerCase().includes(q) &&
          !(v.trailerPlate ?? '').toLowerCase().includes(q)
        ) {
          continue;
        }
        map.set(key, { truckCode: v.code.trim(), vehicle: v, trips: [] });
      }
    }

    for (const rec of filteredWeekEntries) {
      const code = rec.truckCode.trim();
      if (!code) continue;
      const key = code.toUpperCase();
      const existing = map.get(key);
      if (existing) {
        existing.trips.push(rec);
      } else {
        map.set(key, {
          truckCode: vehicleByCodeMap.get(key)?.code ?? code,
          vehicle: vehicleByCodeMap.get(key),
          trips: [rec],
        });
      }
    }

    const rows: VehicleWeeklySummaryRow[] = [];
    for (const [key, entry] of map.entries()) {
      const driverCounts = new Map<string, number>();
      const distCounts = new Map<string, number>();
      const byDay: CombinedWeeklyEntry[][] = [[], [], [], [], [], [], []];

      const sortedTrips = [...entry.trips].sort((a, b) =>
        a.date.localeCompare(b.date)
      );

      let totalRowTrips = 0;
      for (const tr of sortedTrips) {
        totalRowTrips += tr.tripsCount;

        const dName = tr.driverName.trim();
        if (dName) {
          driverCounts.set(dName, (driverCounts.get(dName) ?? 0) + tr.tripsCount);
        }

        const dist = tr.distGroupKey.trim();
        if (dist) {
          distCounts.set(dist, (distCounts.get(dist) ?? 0) + tr.tripsCount);
        }

        const dayIdx = getWeekdayIndexFromFri(tr.date);
        if (dayIdx >= 0 && dayIdx < 7) {
          byDay[dayIdx].push(tr);
        }
      }

      const fleetGroup = getFleetGroup(entry.truckCode);
      const displayCode =
        fleetGroup === 'manasek'
          ? `${t('weeklyManasekPrefix')} (${entry.truckCode})`
          : fleetGroup === 'bustan'
            ? `${t('weeklyBustanPrefix')} (${entry.truckCode})`
            : entry.truckCode;

      rows.push({
        key,
        truckCode: entry.truckCode,
        fleetGroup,
        displayCode,
        vehicle: entry.vehicle,
        tripsCount: totalRowTrips,
        drivers: Array.from(driverCounts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
        distributions: Array.from(distCounts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
        chronologicalTrips: sortedTrips,
        byDay,
      });
    }

    return rows.sort((a, b) => {
      if (sortByCodeOrder) {
        return compareTruckCodesNatural(a.truckCode, b.truckCode);
      }
      return (
        b.tripsCount - a.tripsCount ||
        compareTruckCodesNatural(a.truckCode, b.truckCode)
      );
    });
  };

  const aggregatedVehicleRows = useMemo<VehicleWeeklySummaryRow[]>(() => {
    const all = buildAggregatedRows(!showActiveOnly, false);
    if (fleetGroupFilter === 'all') return all;
    return all.filter((r) => r.fleetGroup === fleetGroupFilter);
  }, [
    filteredWeekEntries,
    showActiveOnly,
    fleetGroupFilter,
    vehicles,
    vehicleByCodeMap,
    search,
    lang,
  ]);

  const matrixSheets = useMemo(() => {
    const all = buildAggregatedRows(!showActiveOnly, true);
    const manasek = all.filter((r) => r.fleetGroup === 'manasek');
    const bustan = all.filter((r) => r.fleetGroup === 'bustan');
    const other = all.filter((r) => r.fleetGroup === 'other');

    const sheets: {
      id: FleetGroup;
      title: string;
      rows: VehicleWeeklySummaryRow[];
    }[] = [];

    if (
      (fleetGroupFilter === 'all' || fleetGroupFilter === 'manasek') &&
      manasek.length > 0
    ) {
      sheets.push({
        id: 'manasek',
        title: t('weeklyFleetManasek'),
        rows: manasek,
      });
    }
    if (
      (fleetGroupFilter === 'all' || fleetGroupFilter === 'bustan') &&
      bustan.length > 0
    ) {
      sheets.push({
        id: 'bustan',
        title: t('weeklyFleetBustan'),
        rows: bustan,
      });
    }
    if (fleetGroupFilter === 'all' && other.length > 0) {
      sheets.push({
        id: 'other',
        title: t('weeklyFleetOther'),
        rows: other,
      });
    }

    return sheets;
  }, [
    filteredWeekEntries,
    showActiveOnly,
    fleetGroupFilter,
    vehicles,
    vehicleByCodeMap,
    search,
    lang,
  ]);

  const hasSearchOrAttrFilter = Boolean(
    search.trim() || driverFilter !== 'all' || distributionFilter !== 'all'
  );

  // Print sheets ALWAYS use full Manasek (Page 1) & Bustan (Page 2) lists unless narrowed by attribute filter
  const printSheets = useMemo(() => {
    const all = buildAggregatedRows(!hasSearchOrAttrFilter, true);
    const manasek = all.filter((r) => r.fleetGroup === 'manasek');
    const bustan = all.filter((r) => r.fleetGroup === 'bustan');
    const other = all.filter((r) => r.fleetGroup === 'other');

    const sheets: {
      id: FleetGroup;
      title: string;
      rows: VehicleWeeklySummaryRow[];
    }[] = [];

    if (
      (fleetGroupFilter === 'all' || fleetGroupFilter === 'manasek') &&
      manasek.length > 0
    ) {
      sheets.push({
        id: 'manasek',
        title: t('weeklyFleetManasek'),
        rows: manasek,
      });
    }
    if (
      (fleetGroupFilter === 'all' || fleetGroupFilter === 'bustan') &&
      bustan.length > 0
    ) {
      sheets.push({
        id: 'bustan',
        title: t('weeklyFleetBustan'),
        rows: bustan,
      });
    }
    if (fleetGroupFilter === 'all' && other.length > 0) {
      sheets.push({
        id: 'other',
        title: t('weeklyFleetOther'),
        rows: other,
      });
    }

    return sheets;
  }, [
    filteredWeekEntries,
    hasSearchOrAttrFilter,
    fleetGroupFilter,
    vehicles,
    vehicleByCodeMap,
    search,
    lang,
  ]);

  const displayedLogRecords = useMemo(() => {
    const base = [...filteredWeekEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    if (!selectedVehicleCode) return base;
    return base.filter(
      (r) => r.truckCode.trim().toUpperCase() === selectedVehicleCode
    );
  }, [filteredWeekEntries, selectedVehicleCode]);

  const matchedVehiclesPreview = useMemo(() => {
    return findMatchingVehicles(truckCode, vehicles);
  }, [truckCode, vehicles]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetDate = formDate || todayDate;
    const resolvedTruck = resolveTruckCode(truckCode);
    const ok = onAddRecord({
      date: targetDate,
      truckCode: resolvedTruck,
      driverName,
      distribution,
    });
    if (ok) {
      const targetWeekStart = getFridayWeekStart(targetDate);
      if (targetWeekStart !== weekStart) {
        setWeekStart(targetWeekStart);
      }
      setTruckCode('');
      setDriverName('');
      setDistribution('');
      setSelectedVehicleCode(null);
      truckInputRef.current?.focus();
    }
  };

  const handleResetForm = () => {
    setFormDate(todayDate);
    setTruckCode('');
    setDriverName('');
    setDistribution('');
  };

  const startEdit = (r: WeeklyTripRecord) => {
    setEditingId(r.id);
    setEditDate(r.date);
    setEditTruckCode(r.truckCode);
    setEditDriverName(r.driverName);
    setEditDistribution(r.distribution);
  };

  const saveEdit = (id: string) => {
    const ok = onUpdateRecord(id, {
      date: editDate || todayDate,
      truckCode: resolveTruckCode(editTruckCode),
      driverName: editDriverName.trim(),
      distribution: editDistribution.trim(),
    });
    if (ok) {
      setEditingId(null);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      t('weeklyTruckLabel'),
      t('plate'),
      t('weeklyTotalTripsKpi'),
      t('weeklyDriversInvolvedCol'),
      t('weeklyDistributionsSummaryCol'),
      t('weeklyChronologicalTripsCol'),
    ];

    const rows = aggregatedVehicleRows.map((row) => {
      const plate = row.vehicle?.plate ?? '';
      const driversText = row.drivers
        .map((d) => (d.count > 1 ? `${d.name} (${d.count})` : d.name))
        .join(' | ');
      const distText = row.distributions
        .map((d) => `${d.name} (×${d.count})`)
        .join(' | ');
      const detailsText = row.chronologicalTrips
        .map((tr) => {
          const dayLabel =
            WEEKDAY_KEYS[getWeekdayIndexFromFri(tr.date)]
              ? t(WEEKDAY_KEYS[getWeekdayIndexFromFri(tr.date)])
              : '';
          const driverSuffix = tr.driverName ? ` (${tr.driverName})` : '';
          return `${dayLabel} ${formatShortDate(tr.date)}: ${tr.distribution}${driverSuffix}`;
        })
        .join(' ; ');

      return [
        row.truckCode,
        plate,
        String(row.tripsCount),
        driversText,
        distText,
        detailsText,
      ];
    });

    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob(['\ufeff' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `weekly-vehicles-report-${weekStart}-to-${weekEnd}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyWhatsApp = () => {
    const rangeStr = `${formatFullDateDisplay(weekStart, lang)} → ${formatFullDateDisplay(weekEnd, lang)}`;
    const lines: string[] = [];
    lines.push(`*${resolvedBrandTitle}*`);
    lines.push(`*${t('weeklyPrintTitle')}*`);
    lines.push(`${rangeStr}`);
    lines.push(
      `${t('weeklyTotalTripsKpi')}: *${kpis.totalTrips}* | ${t('weeklyActiveTrucksKpi')}: *${kpis.activeTrucks}* | ${t('weeklyUniqueDriversKpi')}: *${kpis.uniqueDrivers}*`
    );
    lines.push('────────────────');

    if (aggregatedVehicleRows.length === 0) {
      lines.push(t('weeklyNoDataForWeek'));
    } else {
      for (const row of aggregatedVehicleRows) {
        if (row.tripsCount === 0) continue;
        const distPart = row.distributions
          .map((d) => `${d.name} (×${d.count})`)
          .join(' · ');
        const driverPart = row.drivers.map((d) => d.name).join('، ');
        lines.push(
          `🚛 *${row.truckCode}* (${row.tripsCount} ${t('tripsUnit')}): ${distPart}`
        );
        if (driverPart) {
          lines.push(`   👤 ${driverPart}`);
        }
      }
    }

    lines.push('────────────────');
    lines.push(`${t('managedByLabel')}: ${resolvedManagedByName}`);
    onCopyWhatsAppSummary(lines.join('\n'));
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      driverFilter !== 'all' ||
      distributionFilter !== 'all' ||
      selectedVehicleCode
  );

  const clearAllFilters = () => {
    setSearch('');
    setDriverFilter('all');
    setDistributionFilter('all');
    setSelectedVehicleCode(null);
  };

  const renderFleetSheetTable = (
    sheetTitle: string,
    rows: VehicleWeeklySummaryRow[],
    compactPrint: boolean
  ) => {
    const borderCls = compactPrint
      ? 'border border-slate-800'
      : 'border border-slate-300 dark:border-slate-700';
    const subDividerCls = compactPrint
      ? 'divide-y divide-slate-600'
      : 'divide-y divide-slate-300 dark:divide-slate-700';

    return (
      <div className={compactPrint ? '' : 'overflow-x-auto'}>
        <table
          className={
            compactPrint
              ? 'w-full table-fixed border-collapse text-center text-[8.5px] leading-tight text-slate-950'
              : 'min-w-full border-collapse text-center text-xs'
          }
        >
          <thead>
            <tr
              className={
                compactPrint
                  ? 'bg-slate-100 font-bold text-slate-950'
                  : 'bg-slate-100/90 text-[11px] font-bold text-slate-800 dark:bg-[#0B1220] dark:text-slate-200'
              }
            >
              <th
                colSpan={3}
                className={`${borderCls} ${
                  compactPrint ? 'px-1.5 py-1 text-start' : 'px-3 py-2 text-start'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={compactPrint ? 'text-[9.5px] font-extrabold' : 'text-xs font-extrabold'}>
                    {sheetTitle}
                  </span>
                  <span
                    className={
                      compactPrint
                        ? 'text-[8px] font-semibold text-slate-700 tabular-nums'
                        : 'text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums'
                    }
                  >
                    {formatShortDate(weekStart)} — {formatShortDate(weekEnd)}
                  </span>
                </div>
              </th>
              {weekDays.map((day) => (
                <th
                  key={`date-${day.date}`}
                  className={`${borderCls} font-bold tabular-nums ${
                    compactPrint ? 'w-[9.28%] px-0.5 py-1 text-[8px]' : 'min-w-[108px] px-2 py-1.5 text-[11px]'
                  }`}
                >
                  {day.shortDate}
                </th>
              ))}
            </tr>

            <tr
              className={
                compactPrint
                  ? 'bg-slate-200/80 font-extrabold text-slate-950'
                  : 'bg-slate-50 text-[11px] font-extrabold text-slate-700 dark:bg-[#0B1220]/80 dark:text-slate-300'
              }
            >
              <th
                className={`${borderCls} ${
                  compactPrint
                    ? 'w-[13%] px-1 py-1 text-[8.5px]'
                    : 'min-w-[125px] px-2.5 py-2'
                }`}
              >
                {t('weeklyDriverLabel')}
              </th>
              <th
                className={`${borderCls} ${
                  compactPrint
                    ? 'w-[11%] px-1 py-1 text-[8.5px]'
                    : 'min-w-[105px] px-2.5 py-2'
                }`}
              >
                {t('weeklyVehicleCodeCol')}
              </th>
              <th
                className={`${borderCls} ${
                  compactPrint
                    ? 'w-[11%] px-1 py-1 text-[8.5px]'
                    : 'min-w-[95px] px-2 py-2'
                }`}
              >
                {t('weeklyTruckNumberCol')}
              </th>
              {weekDays.map((day) => (
                <th
                  key={`label-${day.date}`}
                  className={`${borderCls} ${
                    compactPrint ? 'w-[9.28%] px-0.5 py-1 text-[8.5px]' : 'min-w-[108px] px-2 py-2'
                  }`}
                >
                  {day.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => {
              const tractorPlate = row.vehicle?.plate?.trim() || '—';
              const trailerPlate = row.vehicle?.trailerPlate?.trim() || '—';

              return (
                <tr
                  key={`${sheetTitle}-${row.key}`}
                  className={
                    compactPrint
                      ? 'break-inside-avoid align-middle'
                      : 'align-middle transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }
                >
                  {/* 1. اسم السائق */}
                  <td
                    className={`${borderCls} p-0 align-middle ${
                      compactPrint
                        ? 'font-bold text-slate-950'
                        : 'font-semibold text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.drivers.length === 0 ? (
                      <div className={compactPrint ? 'px-1 py-1 text-slate-400' : 'px-2.5 py-2 text-slate-300 dark:text-slate-700'}>
                        &nbsp;
                      </div>
                    ) : (
                      <div className={subDividerCls}>
                        {row.drivers.map((d) => (
                          <div
                            key={d.name}
                            className={`break-words ${
                              compactPrint ? 'px-1 py-[2px]' : 'px-2.5 py-1.5'
                            }`}
                          >
                            {d.name}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* 2. كود السيارة */}
                  <td
                    className={`${borderCls} font-extrabold ${
                      compactPrint
                        ? 'px-1 py-[2px] text-[8px] text-slate-950'
                        : 'whitespace-nowrap px-2.5 py-2 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.displayCode}
                  </td>

                  {/* 3. رقم السيارة (الراس فوق والمقطورة تحت بخط فاصل) */}
                  <td
                    className={`${borderCls} p-0 align-middle font-bold tabular-nums ${
                      compactPrint
                        ? 'text-[8px] text-slate-950'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div className={subDividerCls}>
                      <div
                        className={
                          compactPrint ? 'px-1 py-[1.5px]' : 'px-2 py-1'
                        }
                      >
                        {tractorPlate}
                      </div>
                      <div
                        className={
                          compactPrint ? 'px-1 py-[1.5px]' : 'px-2 py-1'
                        }
                      >
                        {trailerPlate}
                      </div>
                    </div>
                  </td>

                  {/* 4..10. أيام الأسبوع (الجمعة -> الخميس) */}
                  {row.byDay.map((dayTrips, idx) => (
                    <td
                      key={`${row.key}-day-${idx}`}
                      className={`${borderCls} p-0 align-middle`}
                    >
                      {dayTrips.length === 0 ? (
                        <div className={compactPrint ? 'py-1' : 'py-2'}>
                          &nbsp;
                        </div>
                      ) : (
                        <div className={subDividerCls}>
                          {dayTrips.map((tr) => (
                            <div
                              key={tr.id}
                              className={`break-words font-bold ${
                                compactPrint
                                  ? 'px-0.5 py-[2px] text-[8px] text-slate-950'
                                  : 'px-2 py-1.5 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {tr.distribution}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Print-Only 2-Page A4 Layout (Page 1: Manasek, Page 2: Bustan) */}
      <div className="print-only hidden text-slate-950">
        {printSheets.length === 0 ? (
          <div className="py-10 text-center text-sm font-bold text-slate-700">
            {t('weeklyNoDataForWeek')}
          </div>
        ) : (
          printSheets.map((sheet, sheetIdx) => (
            <div
              key={`print-sheet-${sheet.id}`}
              className={sheetIdx > 0 ? 'break-before-page' : ''}
            >
              {/* Compact Sheet Header */}
              <div className="mb-1.5 flex items-center justify-between border-b-2 border-slate-900 pb-1.5">
                <div className="flex items-center gap-2">
                  <BrandLogo
                    logoDataUrl={logoDataUrl}
                    alt={resolvedBrandTitle}
                    className="h-7 w-7 rounded-lg border border-slate-300 bg-slate-900 p-0.5"
                  />
                  <div>
                    <h1 className="text-xs font-extrabold text-slate-950">
                      {resolvedBrandTitle} — {sheet.title}
                    </h1>
                    <p className="text-[9px] font-semibold text-slate-700">
                      {resolvedPrintSubtitle}
                    </p>
                  </div>
                </div>
                <div className="text-end text-[9px]">
                  <div className="font-bold text-slate-900">
                    {t('weeklyWeekRangeLabel')}
                  </div>
                  <div className="font-bold tabular-nums text-slate-800">
                    {formatFullDateDisplay(weekStart, lang)} —{' '}
                    {formatFullDateDisplay(weekEnd, lang)}
                  </div>
                </div>
              </div>

              {renderFleetSheetTable(sheet.title, sheet.rows, true)}

              <div className="mt-1.5 flex items-center justify-between border-t border-slate-400 pt-1 text-[9px] text-slate-700">
                <span>
                  {sheet.title} ({sheet.rows.length} {t('trucksUnit')})
                </span>
                <span>
                  {t('managedByLabel')}:{' '}
                  <strong className="text-slate-950">
                    {resolvedManagedByName}
                  </strong>
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Screen Header & Actions */}
      <div className="no-print flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('weeklyReport')}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('weeklyReportSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
          >
            <MessageCircle className="h-4 w-4" />
            <span>{t('weeklyCopyWhatsapp')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111A2E] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4" />
            <span>{t('weeklyExportCSV')}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <Printer className="h-4 w-4" />
            <span>{t('printReport')}</span>
          </button>
        </div>
      </div>

      {/* Week Selector Bar */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <CalendarRange className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('weeklyWeekRangeLabel')}
              </div>
              <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatFullDateDisplay(weekStart, lang)} —{' '}
                {formatFullDateDisplay(weekEnd, lang)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekStart((prev) => addDays(prev, -7))}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {lang === 'ar' ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" />
              )}
              <span>{t('weeklyPrevWeek')}</span>
            </button>

            <button
              type="button"
              onClick={() => setWeekStart(currentWeekStart)}
              disabled={weekStart === currentWeekStart}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:cursor-default disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
            >
              {t('weeklyCurrentWeek')}
            </button>

            <button
              type="button"
              onClick={() => setWeekStart((prev) => addDays(prev, 7))}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>{t('weeklyNextWeek')}</span>
              {lang === 'ar' ? (
                <ChevronLeft className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            <input
              type="date"
              value={weekStart}
              onChange={(e) => {
                if (e.target.value) {
                  setWeekStart(getFridayWeekStart(e.target.value));
                }
              }}
              aria-label={t('weeklyWeekRangeLabel')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-800 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* 4-KPI Summary Strip */}
      <section className="no-print grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('weeklyTotalTripsKpi')}</span>
            <Layers className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {kpis.totalTrips}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('weeklyActiveTrucksKpi')}</span>
            <Truck className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {kpis.activeTrucks}
            <span className="ms-1.5 text-xs font-medium text-slate-400">
              / {vehicles.length}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('weeklyUniqueDriversKpi')}</span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {kpis.uniqueDrivers}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('weeklyDistributionsKpi')}</span>
            <MapPin className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
            {kpis.uniqueDistributions}
          </div>
        </div>
      </section>

      {/* Driver Trip Entry Form */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('weeklyEntryTitle')}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('weeklyEntryHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('clearForm')}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('weeklyTruckLabel')} *
            </label>
            <div className="relative">
              <input
                ref={truckInputRef}
                type="text"
                list="weekly-trucks-list"
                value={truckCode}
                onChange={(e) => setTruckCode(e.target.value)}
                onBlur={() => {
                  const resolved = resolveTruckCode(truckCode);
                  if (resolved && resolved !== truckCode) {
                    setTruckCode(resolved);
                  }
                }}
                placeholder={t('weeklyTruckPlaceholder')}
                className={`w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100 dark:focus:border-amber-400 ${
                  matchedVehiclesPreview.length > 0 ? 'ps-3.5 pe-24' : 'px-3.5'
                }`}
              />
              {matchedVehiclesPreview.length > 0 && (
                <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-xs font-extrabold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Check className="h-3 w-3 shrink-0" />
                  <span>{matchedVehiclesPreview[0].code}</span>
                </span>
              )}
            </div>
            {matchedVehiclesPreview.length > 0 && (
              <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <span>
                  {matchedVehiclesPreview.map((v) => v.code).join(' / ')}
                  {' · '}
                  {[
                    matchedVehiclesPreview[0].plate,
                    matchedVehiclesPreview[0].trailerPlate,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('weeklyDriverLabel')} *
            </label>
            <input
              type="text"
              list="weekly-drivers-list"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder={t('weeklyDriverPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100 dark:focus:border-amber-400"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('weeklyDistributionLabel')} *
            </label>
            <input
              type="text"
              list="weekly-distributions-list"
              value={distribution}
              onChange={(e) => setDistribution(e.target.value)}
              placeholder={t('weeklyDistributionPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100 dark:focus:border-amber-400"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('weeklyDateLabel')}
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium tabular-nums text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100 dark:focus:border-amber-400"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                <span>{t('save')}</span>
              </button>
            </div>
          </div>
        </form>

        {catalogDestinations.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800/70">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('directoryQuickPicksLabel')}
            </span>
            {catalogDestinations.slice(0, 12).map((dest) => {
              const isPicked =
                normalizeArabicText(distribution) === normalizeArabicText(dest);
              return (
                <button
                  key={dest}
                  type="button"
                  onClick={() => setDistribution(dest)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    isPicked
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {dest}
                </button>
              );
            })}
          </div>
        )}

        <datalist id="weekly-trucks-list">
          {truckSuggestions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label ?? opt.value}
            </option>
          ))}
        </datalist>

        <datalist id="weekly-drivers-list">
          {driverSuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <datalist id="weekly-distributions-list">
          {distributionSuggestions.map((dist) => (
            <option key={dist} value={dist} />
          ))}
        </datalist>
      </section>

      {/* Aggregated Report Section (Screen Interactive) */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
        {/* Toolbar */}
        <div className="border-b border-slate-200/80 p-4 dark:border-slate-800/80">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]">
                <button
                  type="button"
                  onClick={() => setViewMode('summary')}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === 'summary'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-amber-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t('weeklyViewVehicleSummary')}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('matrix')}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === 'matrix'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-amber-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t('weeklyViewDayMatrix')}
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]">
                {(
                  [
                    { id: 'all', label: t('weeklyFleetAll') },
                    { id: 'manasek', label: t('weeklyFleetManasek') },
                    { id: 'bustan', label: t('weeklyFleetBustan') },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFleetGroupFilter(item.id)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      fleetGroupFilter === item.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-amber-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowActiveOnly((prev) => !prev)}
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  showActiveOnly
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200'
                }`}
              >
                {showActiveOnly ? t('showActiveOnly') : t('showAllVehicles')}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('weeklySearchPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pe-3 ps-8 text-xs font-medium text-slate-800 outline-none focus:border-amber-500 focus:bg-white dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100"
                />
              </div>

              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <option value="all">{t('weeklyAllDrivers')}</option>
                {weekDriverOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={distributionFilter}
                onChange={(e) => setDistributionFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <option value="all">{t('weeklyAllDistributions')}</option>
                {weekDistributionOptions.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t('weeklyFilterClearBtn')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Summary View or Matrix View */}
        {(viewMode === 'summary'
          ? aggregatedVehicleRows.length === 0
          : matrixSheets.length === 0) ? (
          <div className="px-6 py-12 text-center">
            <Truck className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
              {weekEntries.length === 0
                ? t('weeklyNoDataForWeek')
                : t('weeklyNoMatchingFilter')}
            </p>
          </div>
        ) : viewMode === 'summary' ? (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="min-w-full border-collapse text-start text-xs print:w-full print:min-w-0 print:text-[10px]">
              <thead className="print:[display:table-header-group]">
                <tr className="bg-slate-50/90 text-[11px] font-bold text-slate-700 dark:bg-[#0B1220]/80 dark:text-slate-300 print:bg-slate-100 print:text-slate-900">
                  <th className="border border-slate-300 px-3 py-3 text-start dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('weeklyTruckNumberCol')}
                  </th>
                  <th className="border border-slate-300 px-3 py-3 text-start dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('weeklyDriverLabel')}
                  </th>
                  <th className="border border-slate-300 px-3 py-3 text-center dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('totalLabel')}
                  </th>
                  <th className="border border-slate-300 px-3 py-3 text-start dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('weeklyDistributionsSummaryCol')}
                  </th>
                  <th className="border border-slate-300 px-3 py-3 text-start dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('weeklyChronologicalTripsCol')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {aggregatedVehicleRows.map((row) => {
                  const isSelected = selectedVehicleCode === row.key;
                  const plateLine = row.vehicle
                    ? [row.vehicle.plate, row.vehicle.trailerPlate]
                        .filter(Boolean)
                        .join(' · ')
                    : '';

                  return (
                    <tr
                      key={row.key}
                      onClick={() =>
                        setSelectedVehicleCode((prev) =>
                          prev === row.key ? null : row.key
                        )
                      }
                      className={`cursor-pointer align-top transition print:break-inside-avoid ${
                        isSelected
                          ? 'bg-amber-50/70 dark:bg-amber-500/10'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="whitespace-nowrap border border-slate-300 px-3 py-2.5 dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 print:text-[11px] print:text-slate-950">
                          {row.truckCode}
                        </div>
                        {plateLine && (
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 print:text-[9px] print:text-slate-700">
                            {plateLine}
                          </div>
                        )}
                      </td>

                      <td className="border border-slate-300 p-0 align-top text-slate-800 dark:border-slate-700 dark:text-slate-200 print:border-slate-500 print:text-slate-900">
                        {row.drivers.length === 0 ? (
                          <div className="px-3 py-2.5 text-slate-400 print:px-2 print:py-1.5">
                            —
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-slate-700/80 print:divide-slate-400">
                            {row.drivers.map((d) => (
                              <div
                                key={d.name}
                                className="px-3 py-2 font-semibold print:px-2 print:py-1"
                              >
                                <span>{d.name}</span>
                                {d.count > 1 && (
                                  <span className="ms-1 text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400 print:text-[9px]">
                                    (×{d.count})
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap border border-slate-300 px-3 py-2.5 text-center dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                        <span className="text-base font-extrabold tabular-nums text-amber-600 dark:text-amber-400 print:text-xs print:text-slate-950">
                          {row.tripsCount}
                        </span>
                        <span className="ms-1 text-[11px] text-slate-500 dark:text-slate-400 print:text-[9px]">
                          {t('tripsUnit')}
                        </span>
                      </td>

                      <td className="border border-slate-300 p-0 align-top dark:border-slate-700 print:border-slate-500">
                        {row.distributions.length === 0 ? (
                          <div className="px-3 py-2.5 text-slate-400 print:px-2 print:py-1.5">
                            —
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-slate-700/80 print:divide-slate-400">
                            {row.distributions.map((dist) => (
                              <div
                                key={dist.name}
                                className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200 print:px-2 print:py-1 print:text-slate-900"
                              >
                                <span>{dist.name}</span>
                                <span className="ms-1.5 font-extrabold tabular-nums text-sky-700 dark:text-sky-400 print:text-slate-900">
                                  (×{dist.count})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="border border-slate-300 p-0 align-top dark:border-slate-700 print:border-slate-500">
                        {row.chronologicalTrips.length === 0 ? (
                          <div className="px-3 py-2.5 text-slate-400 print:px-2 print:py-1.5">
                            —
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-slate-700/80 print:divide-slate-400">
                            {row.chronologicalTrips.map((tr) => {
                              const dayIdx = getWeekdayIndexFromFri(tr.date);
                              const dayLabel = WEEKDAY_KEYS[dayIdx]
                                ? t(WEEKDAY_KEYS[dayIdx])
                                : '';
                              const extraDetails =
                                tr.source === 'internal'
                                  ? [
                                      tr.internalMeta?.vesselName,
                                      tr.internalMeta?.cargoType,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')
                                  : tr.source === 'trip'
                                    ? [
                                        tr.tripMeta?.cargo,
                                        tr.tripMeta?.item,
                                        tr.tripMeta?.tons
                                          ? `${tr.tripMeta.tons.toFixed(2)} ${t('tonsUnit')}`
                                          : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')
                                    : '';
                              return (
                                <div
                                  key={tr.id}
                                  className="flex flex-wrap items-baseline gap-x-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 print:px-2 print:py-1 print:text-[10px] print:text-slate-900"
                                >
                                  <span className="font-bold tabular-nums text-slate-500 dark:text-slate-400 print:text-slate-700">
                                    {dayLabel} {formatShortDate(tr.date)}:
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-slate-100 print:text-slate-950">
                                    {tr.distribution}
                                  </span>
                                  {extraDetails && (
                                    <span className="text-slate-500 dark:text-slate-400 print:text-slate-700">
                                      ({extraDetails})
                                    </span>
                                  )}
                                  {tr.driverName && (
                                    <span className="text-slate-500 dark:text-slate-400 print:text-slate-700">
                                      — {tr.driverName}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/95 font-bold text-slate-900 dark:bg-[#0B1220] dark:text-slate-100 print:bg-slate-100 print:text-slate-950">
                  <td className="border border-slate-300 px-3 py-2.5 dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {t('totalLabel')} ({aggregatedVehicleRows.length}{' '}
                    {t('trucksUnit')})
                  </td>
                  <td className="border border-slate-300 px-3 py-2.5 tabular-nums dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5">
                    {kpis.uniqueDrivers} {t('driver')}
                  </td>
                  <td className="border border-slate-300 px-3 py-2.5 text-center text-sm font-extrabold tabular-nums dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5 print:text-xs">
                    {kpis.totalTrips}
                  </td>
                  <td
                    className="border border-slate-300 px-3 py-2.5 tabular-nums dark:border-slate-700 print:border-slate-500 print:px-2 print:py-1.5"
                    colSpan={2}
                  >
                    {kpis.uniqueDistributions} {t('weeklyDistributionLabel')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          /* View 2: 7-Day Sheets (Manasek + Bustan separated) */
          <div className="space-y-6 p-4">
            {matrixSheets.map((sheet) => (
              <div
                key={`screen-sheet-${sheet.id}`}
                className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
              >
                {renderFleetSheetTable(sheet.title, sheet.rows, false)}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Detailed Chronological Weekly Log (Inline Edit & Delete) */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#111A2E]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t('weeklyDetailedLogTitle')}
            </h3>
            <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              · {displayedLogRecords.length} {t('recordsUnit')}
            </span>
          </div>

          {selectedVehicleCode && (
            <button
              type="button"
              onClick={() => setSelectedVehicleCode(null)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              <span>{selectedVehicleCode}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {displayedLogRecords.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('weeklyNoDataForWeek')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-600 dark:border-slate-800 dark:bg-[#0B1220]/60 dark:text-slate-400">
                  <th className="px-4 py-2.5 text-start">{t('date')}</th>
                  <th className="px-4 py-2.5 text-start">
                    {t('weeklyTruckLabel')}
                  </th>
                  <th className="px-4 py-2.5 text-start">
                    {t('weeklyDriverLabel')}
                  </th>
                  <th className="px-4 py-2.5 text-start">
                    {t('weeklyDistributionLabel')}
                  </th>
                  <th className="px-4 py-2.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {displayedLogRecords.map((rec) => {
                  const isWeeklyEditable =
                    rec.source === 'weekly' && Boolean(rec.sourceRecord);
                  const isEditing = isWeeklyEditable && editingId === rec.id;
                  const dayIdx = getWeekdayIndexFromFri(rec.date);
                  const dayName = WEEKDAY_KEYS[dayIdx]
                    ? t(WEEKDAY_KEYS[dayIdx])
                    : '';

                  if (isEditing && rec.sourceRecord) {
                    return (
                      <tr
                        key={rec.id}
                        className="bg-amber-50/50 dark:bg-amber-500/10"
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-600 dark:bg-[#0B1220] dark:text-slate-100"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            list="weekly-trucks-list"
                            value={editTruckCode}
                            onChange={(e) => setEditTruckCode(e.target.value)}
                            onBlur={() => {
                              const resolved = resolveTruckCode(editTruckCode);
                              if (resolved && resolved !== editTruckCode) {
                                setEditTruckCode(resolved);
                              }
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-slate-600 dark:bg-[#0B1220] dark:text-slate-100"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            list="weekly-drivers-list"
                            value={editDriverName}
                            onChange={(e) => setEditDriverName(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-600 dark:bg-[#0B1220] dark:text-slate-100"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            list="weekly-distributions-list"
                            value={editDistribution}
                            onChange={(e) =>
                              setEditDistribution(e.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-600 dark:bg-[#0B1220] dark:text-slate-100"
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => saveEdit(rec.id)}
                              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                              title={t('save')}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              title={t('cancel')}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const extraDetails =
                    rec.source === 'internal'
                      ? [
                          rec.internalMeta?.vesselName,
                          rec.internalMeta?.cargoType,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : rec.source === 'trip'
                        ? [
                            rec.tripMeta?.cargo,
                            rec.tripMeta?.item,
                            rec.tripMeta?.tons
                              ? `${rec.tripMeta.tons.toFixed(2)} ${t('tonsUnit')}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : '';

                  return (
                    <tr
                      key={rec.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {dayName}
                        </span>
                        <span className="ms-1.5 text-slate-400">
                          {rec.date}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-extrabold text-slate-900 dark:text-slate-100">
                        {rec.truckCode}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {rec.driverName || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-sky-700 dark:text-sky-400">
                        <span>{rec.distribution}</span>
                        {extraDetails && (
                          <span className="ms-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            ({extraDetails})
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-end">
                        {isWeeklyEditable && rec.sourceRecord ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(rec.sourceRecord!)}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              title={t('edit')}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec.sourceRecord!)}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                              title={t('delete')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : rec.source === 'trip' ? (
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {t('weeklyTripSourceBadge')}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            {t('weeklyInternalBadge')}
                          </span>
                        )}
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
