import React, { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  CatalogItem,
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

interface EditTripModalProps {
  trip: Trip | null;
  lang: Language;
  vehicles: Vehicle[];
  driverSuggestions: string[];
  catalogItems?: CatalogItem[];
  onClose: () => void;
  onSave: (tripId: string, patch: Partial<Trip>) => boolean;
}

export const EditTripModal: React.FC<EditTripModalProps> = ({
  trip,
  lang,
  vehicles,
  driverSuggestions,
  catalogItems = [],
  onClose,
  onSave,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const [truckId, setTruckId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [cargo, setCargo] = useState('');
  const [item, setItem] = useState('');
  const [berth, setBerth] = useState('');
  const [destination, setDestination] = useState('');
  const [tons, setTons] = useState('0');
  const [shift, setShift] = useState<ShiftType>('morning');
  const [points, setPoints] = useState<TripPoints>(1);
  const [autoAppliedDest, setAutoAppliedDest] = useState<string | null>(null);

  useEffect(() => {
    if (trip) {
      setTruckId(trip.truckId);
      setDriverName(trip.driver ?? '');
      setDate(trip.date);
      setTime(trip.time);
      setCargo(trip.cargo);
      setItem(trip.item);
      setBerth(trip.berth);
      setDestination(trip.destination);
      setTons(String(trip.tons));
      setShift(trip.shift);
      setPoints(normalizeTripPoints(trip.points));
      setAutoAppliedDest(null);
    }
  }, [trip]);

  const {
    destinationEntries,
    destinationLookup,
    vesselSuggestions,
    itemSuggestions,
    berthSuggestions,
  } = useMemo(() => {
    const dests: CatalogItem[] = [];
    const lookup = new Map<string, CatalogItem>();
    const vessels: string[] = [];
    const vesselsSeen = new Set<string>();
    const items: string[] = [];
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
          items.push(clean);
        }
      } else if (c.category === 'berth') {
        if (!berthsSeen.has(norm)) {
          berthsSeen.add(norm);
          berths.push(clean);
        }
      }
    }

    for (const common of COMMON_GRAIN_ITEMS) {
      const norm = normalizeArabicText(common);
      if (norm && !itemsSeen.has(norm)) {
        itemsSeen.add(norm);
        items.push(common);
      }
    }

    return {
      destinationEntries: dests.sort((a, b) => a.name.localeCompare(b.name)),
      destinationLookup: lookup,
      vesselSuggestions: vessels.sort((a, b) => a.localeCompare(b)),
      itemSuggestions: items,
      berthSuggestions: berths.sort((a, b) => a.localeCompare(b)),
    };
  }, [catalogItems]);

  if (!trip) return null;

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const vehicle = vehicles.find((v) => v.id === truckId);
    const numericTons = tons.trim() === '' ? 0 : Number(tons);

    const ok = onSave(trip.id, {
      truckId: vehicle ? vehicle.id : trip.truckId,
      truck: vehicle ? vehicle.code : trip.truck,
      driver: driverName.trim(),
      date: date || trip.date,
      time: time.trim() || trip.time,
      cargo: cargo.trim(),
      item: item.trim(),
      berth: berth.trim(),
      destination: destination.trim(),
      tons: numericTons,
      shift,
      points,
    });
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-trip-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <h3 id="edit-trip-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            {t('editTripTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('truck')}
              </label>
              <select
                value={truckId}
                onChange={(e) => setTruckId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              >
                {!vehicles.some((v) => v.id === truckId) && (
                  <option value={truckId}>{trip.truck}</option>
                )}
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.plate || '-'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('driver')}
              </label>
              <input
                type="text"
                list="edit-trip-driver-suggestions"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={t('weeklyDriverPlaceholder')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
              <datalist id="edit-trip-driver-suggestions">
                {driverSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('cargo')}
              </label>
              <input
                type="text"
                list="edit-trip-cargo-suggestions"
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
              <datalist id="edit-trip-cargo-suggestions">
                {vesselSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('item')}
              </label>
              <input
                type="text"
                list="edit-trip-item-suggestions"
                value={item}
                onChange={(e) => setItem(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
              <datalist id="edit-trip-item-suggestions">
                {itemSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('berth')}
              </label>
              <input
                type="text"
                list="edit-trip-berth-suggestions"
                value={berth}
                onChange={(e) => setBerth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
              <datalist id="edit-trip-berth-suggestions">
                {berthSuggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('destination')}
              </label>
              <input
                type="text"
                list="edit-trip-destination-suggestions"
                value={destination}
                onChange={(e) => handleDestinationChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
              <datalist id="edit-trip-destination-suggestions">
                {destinationEntries.map((d) => (
                  <option key={d.id} value={d.name} />
                ))}
              </datalist>
              {destinationEntries.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {destinationEntries.slice(0, 8).map((d) => {
                    const isPicked =
                      normalizeArabicText(destination) ===
                      normalizeArabicText(d.name);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleDestinationChange(d.name)}
                        className={`rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                          isPicked
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('tons')}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={tons}
                onChange={(e) => setTons(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('shift')}
              </label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as ShiftType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              >
                <option value="morning">{t('morning')}</option>
                <option value="night">{t('night')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('tripDate')}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('time')}
              </label>
              <input
                type="text"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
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
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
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
                      className={`flex items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tier.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Check className="h-4 w-4" />
              <span>{t('save')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
