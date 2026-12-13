import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  FileDown,
  Layers,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Ship,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import {
  CatalogItem,
  Driver,
  InternalStorageRecord,
  Language,
  Trip,
  Vehicle,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { normalizeArabicText } from '../lib/cargoClassification';

interface InternalStorageViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  trips: Trip[];
  records: InternalStorageRecord[];
  catalogItems?: CatalogItem[];
  onAddRecord: (input: {
    date: string;
    truckNumber: string;
    driverName: string;
    tripsCount: number;
    vesselName: string;
    cargoType: string;
  }) => boolean;
  onUpdateRecord: (
    id: string,
    patch: Partial<InternalStorageRecord>
  ) => boolean;
  onDeleteRecord: (record: InternalStorageRecord) => void;
}

export const InternalStorageView: React.FC<InternalStorageViewProps> = ({
  lang,
  todayDate,
  vehicles,
  drivers,
  trips,
  records,
  catalogItems = [],
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  // Add Form State
  const [date, setDate] = useState(todayDate);
  const [truckNumber, setTruckNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [tripsCount, setTripsCount] = useState('1');
  const [vesselName, setVesselName] = useState('');
  const [cargoType, setCargoType] = useState('');

  // Table Filters
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<string>(todayDate);
  const [vesselFilter, setVesselFilter] = useState<string>('all');

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTruckNumber, setEditTruckNumber] = useState('');
  const [editDriverName, setEditDriverName] = useState('');
  const [editTripsCount, setEditTripsCount] = useState('1');
  const [editVesselName, setEditVesselName] = useState('');
  const [editCargoType, setEditCargoType] = useState('');

  const truckInputRef = useRef<HTMLInputElement>(null);

  // Autocomplete Suggestions combining fleet data & historical records
  const truckSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const options: { value: string; label?: string }[] = [];
    for (const v of vehicles) {
      if (v.code && !seen.has(v.code)) {
        seen.add(v.code);
        options.push({
          value: v.code,
          label: v.plate ? `${v.code} — ${v.plate}` : v.code,
        });
      }
    }
    for (const r of records) {
      if (r.truckNumber && !seen.has(r.truckNumber)) {
        seen.add(r.truckNumber);
        options.push({ value: r.truckNumber });
      }
    }
    return options;
  }, [vehicles, records]);

  const catalogVessels = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of catalogItems) {
      if (c.category !== 'vessel') continue;
      const clean = c.name.trim();
      const norm = normalizeArabicText(clean);
      if (clean && norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogItems]);

  const catalogCargoItems = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of catalogItems) {
      if (c.category !== 'item') continue;
      const clean = c.name.trim();
      const norm = normalizeArabicText(clean);
      if (clean && norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(clean);
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogItems]);

  const vesselSuggestions = useMemo(() => {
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
    for (const v of catalogVessels) add(v);
    for (const r of records) add(r.vesselName);
    for (const tr of trips) add(tr.cargo);
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogVessels, records, trips]);

  const cargoTypeSuggestions = useMemo(() => {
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
    for (const c of catalogCargoItems) add(c);
    for (const r of records) add(r.cargoType);
    for (const tr of trips) add(tr.item);
    return list.sort((a, b) => a.localeCompare(b));
  }, [catalogCargoItems, records, trips]);

  const driverSuggestions = useMemo(() => {
    const seen = new Set<string>();
    for (const d of drivers) {
      if (d.name.trim()) seen.add(d.name.trim());
    }
    for (const r of records) {
      if (r.driverName.trim()) seen.add(r.driverName.trim());
    }
    for (const tr of trips) {
      if (tr.driver.trim()) seen.add(tr.driver.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [drivers, records, trips]);

  const uniqueVessels = useMemo(() => {
    const seen = new Set<string>();
    for (const r of records) {
      if (dateFilter !== 'all' && r.date !== dateFilter) continue;
      if (r.vesselName.trim()) seen.add(r.vesselName.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [records, dateFilter]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (dateFilter !== 'all' && r.date !== dateFilter) return false;
      if (vesselFilter !== 'all' && r.vesselName.trim() !== vesselFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.truckNumber.toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q) ||
        r.vesselName.toLowerCase().includes(q) ||
        r.cargoType.toLowerCase().includes(q)
      );
    });
  }, [records, search, dateFilter, vesselFilter]);

  const kpis = useMemo(() => {
    let totalTrips = 0;
    const vessels = new Set<string>();
    for (const r of filteredRecords) {
      totalTrips += r.tripsCount;
      if (r.vesselName.trim()) vessels.add(r.vesselName.trim());
    }
    return {
      recordsCount: filteredRecords.length,
      totalTrips,
      vesselsCount: vessels.size,
    };
  }, [filteredRecords]);

  const vesselBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { vessel: string; cargoType: string; trucks: number; trips: number }
    >();
    for (const r of filteredRecords) {
      const v = r.vesselName.trim() || t('unspecifiedCargo');
      const c = r.cargoType.trim() || t('unspecifiedItem');
      const key = `${v}__${c}`;
      const cur = map.get(key) ?? {
        vessel: v,
        cargoType: c,
        trucks: 0,
        trips: 0,
      };
      cur.trucks += 1;
      cur.trips += r.tripsCount;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.trips - a.trips);
  }, [filteredRecords, lang]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericTrips =
      tripsCount.trim() === '' ? 1 : Number(tripsCount.trim());
    const ok = onAddRecord({
      date: date || todayDate,
      truckNumber,
      driverName: driverName.trim(),
      tripsCount: numericTrips,
      vesselName,
      cargoType,
    });
    if (ok) {
      // Keep vesselName, cargoType, and date sticky for rapid multi-truck entry
      setTruckNumber('');
      setDriverName('');
      setTripsCount('1');
      if (dateFilter !== 'all' && (date || todayDate) !== dateFilter) {
        setDateFilter(date || todayDate);
      }
      truckInputRef.current?.focus();
    }
  };

  const handleReset = () => {
    setDate(todayDate);
    setTruckNumber('');
    setDriverName('');
    setTripsCount('1');
    setVesselName('');
    setCargoType('');
  };

  const startEdit = (r: InternalStorageRecord) => {
    setEditingId(r.id);
    setEditDate(r.date);
    setEditTruckNumber(r.truckNumber);
    setEditDriverName(r.driverName ?? '');
    setEditTripsCount(String(r.tripsCount));
    setEditVesselName(r.vesselName);
    setEditCargoType(r.cargoType);
  };

  const saveEdit = (id: string) => {
    const numericTrips =
      editTripsCount.trim() === '' ? 0 : Number(editTripsCount.trim());
    const ok = onUpdateRecord(id, {
      date: editDate || todayDate,
      truckNumber: editTruckNumber.trim(),
      driverName: editDriverName.trim(),
      tripsCount: numericTrips,
      vesselName: editVesselName.trim(),
      cargoType: editCargoType.trim(),
    });
    if (ok) {
      setEditingId(null);
    }
  };

  const adjustTrips = (r: InternalStorageRecord, delta: number) => {
    const next = Math.max(0, r.tripsCount + delta);
    if (next === r.tripsCount) return;
    onUpdateRecord(r.id, { tripsCount: next });
  };

  const handleExportCSV = () => {
    const headers = [
      t('date'),
      t('truckNumber'),
      t('driver'),
      t('vesselName'),
      t('cargoType'),
      t('internalTripsCount'),
    ];
    const rows = [
      headers,
      ...filteredRecords.map((r) => [
        r.date,
        r.truckNumber,
        r.driverName || '-',
        r.vesselName,
        r.cargoType,
        String(r.tripsCount),
      ]),
    ];
    const escapeCsvCell = (v: unknown): string => {
      const str = String(v ?? '');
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
    link.download = `internal-storage-${dateFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalInternalTrips')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
              <Warehouse className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.totalTrips}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('totalRecords')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <Layers className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.recordsCount}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('activeVessels')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <Ship className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.vesselsCount}
          </div>
        </div>
      </section>

      {/* Add Internal Storage Form */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="border-b border-slate-100 pb-4 dark:border-slate-800/80">
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('addInternalStorage')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('internalStorageSubtitle')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="internalTruckNumber"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('truckNumber')}
              </label>
              <input
                ref={truckInputRef}
                id="internalTruckNumber"
                list="internalTruckSuggestions"
                type="text"
                value={truckNumber}
                onChange={(e) => setTruckNumber(e.target.value)}
                placeholder={t('truckNumberPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="internalTruckSuggestions">
                {truckSuggestions.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    label={opt.label}
                  />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="internalTripsCount"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('internalTripsCount')}
              </label>
              <input
                id="internalTripsCount"
                type="number"
                min="0"
                step="1"
                value={tripsCount}
                onChange={(e) => setTripsCount(e.target.value)}
                placeholder="1"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="internalVesselName"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('vesselName')}
              </label>
              <input
                id="internalVesselName"
                list="internalVesselSuggestions"
                type="text"
                value={vesselName}
                onChange={(e) => setVesselName(e.target.value)}
                placeholder={t('vesselNamePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="internalVesselSuggestions">
                {vesselSuggestions.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
              {catalogVessels.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {catalogVessels.slice(0, 6).map((vName) => {
                    const isPicked =
                      normalizeArabicText(vesselName) ===
                      normalizeArabicText(vName);
                    return (
                      <button
                        key={vName}
                        type="button"
                        onClick={() => setVesselName(vName)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {vName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="internalCargoType"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('cargoType')}
              </label>
              <input
                id="internalCargoType"
                list="internalCargoSuggestions"
                type="text"
                value={cargoType}
                onChange={(e) => setCargoType(e.target.value)}
                placeholder={t('cargoTypePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="internalCargoSuggestions">
                {cargoTypeSuggestions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              {catalogCargoItems.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {catalogCargoItems.slice(0, 8).map((cName) => {
                    const isPicked =
                      normalizeArabicText(cargoType) ===
                      normalizeArabicText(cName);
                    return (
                      <button
                        key={cName}
                        type="button"
                        onClick={() => setCargoType(cName)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="internalDate"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('date')}
              </label>
              <input
                id="internalDate"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="internalDriverName"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('driverNameField')}
              </label>
              <input
                id="internalDriverName"
                list="internalDriverSuggestions"
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={t('driverNameFieldPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="internalDriverSuggestions">
                {driverSuggestions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800/80">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('clearForm')}</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t('saveInternalStorage')}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Vessel & Type Summary */}
      {vesselBreakdown.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800/80">
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('vesselSummaryInternal')}
            </h3>
          </div>
          <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 sm:gap-px sm:bg-slate-100 lg:grid-cols-3 dark:divide-slate-800/80 dark:sm:bg-slate-800/80">
            {vesselBreakdown.map((row) => (
              <div
                key={`${row.vessel}__${row.cargoType}`}
                className="flex items-center justify-between gap-3 bg-white px-6 py-4 dark:bg-slate-900/95"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {row.vessel}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {row.cargoType}
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <div className="font-mono text-base font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {row.trips} {t('tripsUnit')}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {row.trucks} {t('trucks')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Records Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800/80">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('internalStorageList')}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ({filteredRecords.length} / {records.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchInternalPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 ps-10 pe-3.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={dateFilter === 'all' ? '' : dateFilter}
                onChange={(e) => setDateFilter(e.target.value || 'all')}
                aria-label={t('date')}
                className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-mono text-xs text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
              />
              <button
                type="button"
                onClick={() =>
                  setDateFilter((prev) =>
                    prev === 'all' ? todayDate : 'all'
                  )
                }
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  dateFilter === 'all'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {t('allDates')}
              </button>
            </div>

            <select
              value={vesselFilter}
              onChange={(e) => setVesselFilter(e.target.value)}
              aria-label={t('vesselName')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allVessels')}</option>
              {uniqueVessels.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>{t('exportInternalCSV')}</span>
            </button>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noInternalStorage')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('date')}</th>
                  <th className="px-4 py-3.5 text-start">{t('truckNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('driver')}</th>
                  <th className="px-4 py-3.5 text-start">{t('vesselName')}</th>
                  <th className="px-4 py-3.5 text-start">{t('cargoType')}</th>
                  <th className="px-4 py-3.5 text-center">{t('internalTripsCount')}</th>
                  <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredRecords.map((r) => {
                  const isEditing = editingId === r.id;
                  return (
                    <tr
                      key={r.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="rounded-lg border border-blue-400 bg-white px-2 py-1 font-mono text-xs dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          r.date
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTruckNumber}
                            onChange={(e) => setEditTruckNumber(e.target.value)}
                            className="w-28 rounded-lg border border-blue-400 bg-white px-2 py-1 font-mono text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          r.truckNumber
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            list="internalDriverSuggestions"
                            value={editDriverName}
                            onChange={(e) => setEditDriverName(e.target.value)}
                            className="w-32 rounded-lg border border-blue-400 bg-white px-2 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          r.driverName || '-'
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            list="internalVesselSuggestions"
                            value={editVesselName}
                            onChange={(e) => setEditVesselName(e.target.value)}
                            className="w-36 rounded-lg border border-blue-400 bg-white px-2 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          r.vesselName || '-'
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            list="internalCargoSuggestions"
                            value={editCargoType}
                            onChange={(e) => setEditCargoType(e.target.value)}
                            className="w-32 rounded-lg border border-blue-400 bg-white px-2 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          r.cargoType || '-'
                        )}
                      </td>

                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editTripsCount}
                            onChange={(e) => setEditTripsCount(e.target.value)}
                            className="w-20 rounded-lg border border-blue-400 bg-white px-2 py-1 text-center font-mono text-sm tabular-nums dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustTrips(r, -1)}
                              disabled={r.tripsCount <= 0}
                              title={t('decrementTrip')}
                              aria-label={t('decrementTrip')}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[2.25rem] font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {r.tripsCount}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustTrips(r, 1)}
                              title={t('incrementTrip')}
                              aria-label={t('incrementTrip')}
                              className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(r.id)}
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
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(r)}
                                className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title={t('edit')}
                                aria-label={t('edit')}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRecord(r)}
                                className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                                title={t('delete')}
                                aria-label={t('delete')}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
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
