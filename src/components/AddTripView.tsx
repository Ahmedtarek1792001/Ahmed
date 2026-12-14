import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Info,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  CatalogItem,
  Driver,
  DriverAuthorization,
  Language,
  normalizeTripPoints,
  ShiftType,
  Trip,
  TripPoints,
  Vehicle,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import {
  COMMON_GRAIN_ITEMS,
  normalizeArabicText,
} from '../lib/cargoClassification';
import { analyzeTripDraft } from '../lib/smartAlerts';

interface AddTripViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  drivers?: Driver[];
  trips?: Trip[];
  authorizations?: DriverAuthorization[];
  driverSuggestions: string[];
  catalogItems?: CatalogItem[];
  preselectedTruckId: string;
  onClearPreselectedTruck: () => void;
  onAddTrip: (input: {
    truckId: string;
    driverName: string;
    cargo: string;
    item: string;
    berth: string;
    destination: string;
    tons: number;
    shift: ShiftType;
    date: string;
    points: TripPoints;
  }) => boolean;
}

export const AddTripView: React.FC<AddTripViewProps> = ({
  lang,
  todayDate,
  vehicles,
  drivers = [],
  trips = [],
  authorizations = [],
  driverSuggestions,
  catalogItems = [],
  preselectedTruckId,
  onClearPreselectedTruck,
  onAddTrip,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const [truckSearch, setTruckSearch] = useState('');
  const [truckId, setTruckId] = useState(preselectedTruckId);
  const [driverName, setDriverName] = useState('');
  const [cargo, setCargo] = useState('');
  const [item, setItem] = useState('');
  const [berth, setBerth] = useState('');
  const [destination, setDestination] = useState('');
  const [tons, setTons] = useState('');
  const [shift, setShift] = useState<ShiftType>('morning');
  const [tripDate, setTripDate] = useState(todayDate);
  const [points, setPoints] = useState<TripPoints>(1);
  const [autoAppliedDest, setAutoAppliedDest] = useState<string | null>(null);
  const [confirmCriticalBypass, setConfirmCriticalBypass] = useState(false);

  useEffect(() => {
    if (preselectedTruckId) {
      setTruckId(preselectedTruckId);
      setTruckSearch('');
      onClearPreselectedTruck();
    }
  }, [preselectedTruckId, onClearPreselectedTruck]);

  const {
    destinationEntries,
    destinationLookup,
    vesselSuggestions,
    itemSuggestions,
    catalogItemPicks,
    berthSuggestions,
  } = useMemo(() => {
    const dests: CatalogItem[] = [];
    const lookup = new Map<string, CatalogItem>();
    const vessels: string[] = [];
    const vesselsSeen = new Set<string>();
    const catItems: string[] = [];
    const itemsSeen = new Set<string>();
    const berths: string[] = [];
    const berthsSeen = new Set<string>();

    for (const c of catalogItems) {
      const clean = c.name.trim();
      const norm = normalizeArabicText(clean);
      if (!clean || !norm) continue;
      if (c.category === 'destination') {
        if (!lookup.has(norm)) {
          lookup.set(norm, c);
          dests.push(c);
        }
      } else if (c.category === 'vessel') {
        if (!vesselsSeen.has(norm)) {
          vesselsSeen.add(norm);
          vessels.push(clean);
        }
      } else if (c.category === 'item') {
        if (!itemsSeen.has(norm)) {
          itemsSeen.add(norm);
          catItems.push(clean);
        }
      } else if (c.category === 'berth') {
        if (!berthsSeen.has(norm)) {
          berthsSeen.add(norm);
          berths.push(clean);
        }
      }
    }

    const mergedItems = [...catItems];
    for (const common of COMMON_GRAIN_ITEMS) {
      const norm = normalizeArabicText(common);
      if (norm && !itemsSeen.has(norm)) {
        itemsSeen.add(norm);
        mergedItems.push(common);
      }
    }

    return {
      destinationEntries: dests.sort((a, b) => a.name.localeCompare(b.name)),
      destinationLookup: lookup,
      vesselSuggestions: vessels.sort((a, b) => a.localeCompare(b)),
      itemSuggestions: mergedItems,
      catalogItemPicks: catItems.sort((a, b) => a.localeCompare(b)),
      berthSuggestions: berths.sort((a, b) => a.localeCompare(b)),
    };
  }, [catalogItems]);

  const handleDestinationChange = (val: string) => {
    setDestination(val);
    const norm = normalizeArabicText(val);
    const matched = norm ? destinationLookup.get(norm) : undefined;
    if (matched) {
      setPoints(normalizeTripPoints(matched.defaultPoints));
      setAutoAppliedDest(matched.name);
    } else {
      setAutoAppliedDest(null);
    }
  };

  const availableVehicles = useMemo(
    () => vehicles.filter((v) => v.status === 'available'),
    [vehicles]
  );

  const filteredVehicles = useMemo(() => {
    const q = truckSearch.trim().toLowerCase();
    if (!q) return availableVehicles;
    return availableVehicles.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        (v.trailerPlate?.toLowerCase().includes(q) ?? false)
    );
  }, [availableVehicles, truckSearch]);

  const handleTruckSearchChange = (val: string) => {
    setTruckSearch(val);
    const q = val.trim().toLowerCase();
    if (q) {
      const matches = availableVehicles.filter(
        (v) =>
          v.code.toLowerCase().includes(q) ||
          v.plate.toLowerCase().includes(q) ||
          (v.trailerPlate?.toLowerCase().includes(q) ?? false)
      );
      if (matches.length === 1) {
        setTruckId(matches[0].id);
      } else if (truckId && !matches.some((v) => v.id === truckId)) {
        setTruckId('');
      }
    }
  };

  const unavailableSearchMatch = useMemo(() => {
    const q = truckSearch.trim().toLowerCase();
    if (!q) return null;
    return (
      vehicles.find(
        (v) =>
          v.status !== 'available' &&
          (v.code.toLowerCase().includes(q) ||
            v.plate.toLowerCase().includes(q) ||
            (v.trailerPlate?.toLowerCase().includes(q) ?? false))
      ) ?? null
    );
  }, [vehicles, truckSearch]);

  const draftWarnings = useMemo(
    () =>
      analyzeTripDraft({
        lang,
        truckId,
        driverName,
        cargo,
        destination,
        tons: tons.trim() === '' ? 0 : Number(tons),
        shift,
        tripDate,
        todayDate,
        vehicles,
        drivers,
        trips,
        authorizations,
      }),
    [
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
    ]
  );

  const hasCriticalWarning = useMemo(
    () => draftWarnings.some((w) => w.level === 'critical'),
    [draftWarnings]
  );

  useEffect(() => {
    setConfirmCriticalBypass(false);
  }, [truckId, driverName, cargo, destination, shift, tripDate]);

  const handleReset = () => {
    setTruckSearch('');
    setTruckId('');
    setDriverName('');
    setCargo('');
    setItem('');
    setBerth('');
    setDestination('');
    setTons('');
    setPoints(1);
    setAutoAppliedDest(null);
    setTripDate(todayDate);
    setConfirmCriticalBypass(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasCriticalWarning && !confirmCriticalBypass) {
      setConfirmCriticalBypass(true);
      return;
    }
    const numericTons = tons.trim() === '' ? 0 : Number(tons);
    const ok = onAddTrip({
      truckId,
      driverName: driverName.trim(),
      cargo,
      item,
      berth,
      destination,
      tons: numericTons,
      shift,
      date: tripDate || todayDate,
      points,
    });
    if (ok) {
      setDriverName('');
      setCargo('');
      setItem('');
      setBerth('');
      setDestination('');
      setTons('');
      setPoints(1);
      setAutoAppliedDest(null);
      setTruckSearch('');
      setTruckId('');
      setConfirmCriticalBypass(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="border-b border-slate-100 pb-4 dark:border-slate-800/80">
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('addTrip')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('addTripSubtitle')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Vehicle Selector */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4.5 dark:border-slate-800 dark:bg-slate-800/35">
            <div className="flex items-center justify-between">
              <label
                htmlFor="tripTruck"
                className="text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                {t('truck')}
              </label>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredVehicles.length} {t('matchingCount')}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="truckSearch"
                  type="text"
                  value={truckSearch}
                  onChange={(e) => handleTruckSearchChange(e.target.value)}
                  placeholder={t('searchTruckSelect')}
                  className="w-full rounded-xl border border-blue-200 bg-white py-2.5 ps-10 pe-3.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-blue-800/80 dark:bg-slate-950/80 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <select
                id="tripTruck"
                value={truckId}
                onChange={(e) => setTruckId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/80 dark:text-slate-100"
              >
                <option value="">{t('selectTruck')}</option>
                {filteredVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.plate || '-'}
                    {v.trailerPlate ? ` / ${v.trailerPlate}` : ''} (
                    {v.type === 'flatbed' ? t('flatbed') : t('tipper')})
                  </option>
                ))}
              </select>
            </div>

            {unavailableSearchMatch && filteredVehicles.length === 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  {lang === 'ar'
                    ? `السيارة ${unavailableSearchMatch.code} غير ظاهرة لأنها في حالة "${unavailableSearchMatch.status === 'maintenance' ? 'صيانة' : 'متوقفة'}".`
                    : `Truck ${unavailableSearchMatch.code} is currently marked as ${unavailableSearchMatch.status}.`}
                </span>
              </div>
            )}
          </div>

          {/* Trip Metadata Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="tripDriverName"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('driver')}
              </label>
              <input
                id="tripDriverName"
                type="text"
                list="trip-driver-suggestions"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={t('weeklyDriverPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="trip-driver-suggestions">
                {driverSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="cargo"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('cargo')}
              </label>
              <input
                id="cargo"
                type="text"
                list="trip-cargo-suggestions"
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                placeholder={t('cargoPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="trip-cargo-suggestions">
                {vesselSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              {vesselSuggestions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {vesselSuggestions.slice(0, 6).map((vName) => {
                    const isPicked =
                      normalizeArabicText(cargo) === normalizeArabicText(vName);
                    return (
                      <button
                        key={vName}
                        type="button"
                        onClick={() => setCargo(vName)}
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
                htmlFor="item"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('item')}
              </label>
              <input
                id="item"
                type="text"
                list="trip-item-suggestions"
                value={item}
                onChange={(e) => setItem(e.target.value)}
                placeholder={t('itemPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="trip-item-suggestions">
                {itemSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              {catalogItemPicks.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {catalogItemPicks.slice(0, 8).map((iName) => {
                    const isPicked =
                      normalizeArabicText(item) === normalizeArabicText(iName);
                    return (
                      <button
                        key={iName}
                        type="button"
                        onClick={() => setItem(iName)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {iName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="berth"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('berth')}
              </label>
              <input
                id="berth"
                type="text"
                list="trip-berth-suggestions"
                value={berth}
                onChange={(e) => setBerth(e.target.value)}
                placeholder={t('berthPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="trip-berth-suggestions">
                {berthSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              {berthSuggestions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {berthSuggestions.slice(0, 6).map((bName) => {
                    const isPicked =
                      normalizeArabicText(berth) === normalizeArabicText(bName);
                    return (
                      <button
                        key={bName}
                        type="button"
                        onClick={() => setBerth(bName)}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {bName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="destination"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('destination')}
              </label>
              <input
                id="destination"
                type="text"
                list="trip-destination-suggestions"
                value={destination}
                onChange={(e) => handleDestinationChange(e.target.value)}
                placeholder={t('destinationPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
              <datalist id="trip-destination-suggestions">
                {destinationEntries.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
              {destinationEntries.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {destinationEntries.slice(0, 10).map((d) => {
                    const isPicked =
                      normalizeArabicText(destination) ===
                      normalizeArabicText(d.name);
                    const pts = normalizeTripPoints(d.defaultPoints);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleDestinationChange(d.name)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{d.name}</span>
                        <span className="font-mono text-[10px] opacity-70">
                          {pts}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="tons"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('tons')}
              </label>
              <input
                id="tons"
                type="number"
                min="0"
                step="0.01"
                value={tons}
                onChange={(e) => setTons(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="shift"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('shift')}
              </label>
              <select
                id="shift"
                value={shift}
                onChange={(e) => setShift(e.target.value as ShiftType)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              >
                <option value="morning">{t('morning')}</option>
                <option value="night">{t('night')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="tripDate"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('tripDate')}
              </label>
              <input
                id="tripDate"
                type="date"
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('tripTier')}
                </span>
                {autoAppliedDest && (
                  <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    ✓ {t('directoryAutoPointsApplied')} ({autoAppliedDest})
                  </span>
                )}
              </div>
              <div
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
                role="radiogroup"
                aria-label={t('tripTier')}
              >
                {(
                  [
                    { val: 1 as TripPoints, label: t('tripTierShort') },
                    { val: 1.5 as TripPoints, label: t('tripTierMedium') },
                    { val: 2 as TripPoints, label: t('tripTierLong') },
                  ] as const
                ).map((tier) => {
                  const active = points === tier.val;
                  return (
                    <button
                      key={tier.val}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setPoints(tier.val);
                        setAutoAppliedDest(null);
                      }}
                      className={`flex items-center justify-center rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/90 text-blue-700 shadow-2xs ring-1 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 bg-slate-50/50 text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tier.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {draftWarnings.length > 0 && (
            <div
              className={`space-y-2 rounded-2xl border p-4 ${
                hasCriticalWarning
                  ? 'border-rose-200 bg-rose-50/80 dark:border-rose-900/70 dark:bg-rose-950/35'
                  : 'border-amber-200 bg-amber-50/80 dark:border-amber-900/70 dark:bg-amber-950/35'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <ShieldAlert
                  className={`h-4 w-4 shrink-0 ${
                    hasCriticalWarning
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                <span>{t('smartTripCheckTitle')}</span>
              </div>
              <ul className="space-y-1.5">
                {draftWarnings.map((w) => (
                  <li
                    key={w.id}
                    className={`flex items-start gap-2 text-xs font-semibold ${
                      w.level === 'critical'
                        ? 'text-rose-800 dark:text-rose-200'
                        : 'text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {w.level === 'critical' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
              {confirmCriticalBypass && (
                <p className="pt-1 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  {t('smartTripConfirmBypassHint')}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5 dark:border-slate-800/80">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('clearForm')}</span>
            </button>
            <button
              type="submit"
              className={`inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 whitespace-nowrap shrink-0 ${
                confirmCriticalBypass
                  ? 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-700 focus-visible:ring-rose-600'
                  : 'bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-700 focus-visible:ring-emerald-600'
              }`}
            >
              <Check className="h-4 w-4" />
              <span>
                {confirmCriticalBypass
                  ? t('smartTripConfirmSaveAnyway')
                  : t('saveTrip')}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
