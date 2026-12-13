import React, { useMemo, useState } from 'react';
import {
  Check,
  FileCheck2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Language,
  Trip,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';

interface VehiclesViewProps {
  lang: Language;
  todayDate: string;
  vehicles: Vehicle[];
  trips: Trip[];
  onOpenLicenses?: () => void;
  onAddVehicle: (input: {
    code: string;
    plate: string;
    trailerPlate?: string;
    type: VehicleType | '';
    status: VehicleStatus;
    licenseExpiryDate?: string;
    trailerLicenseExpiryDate?: string;
  }) => boolean;
  onUpdateVehicle: (id: string, patch: Partial<Vehicle>) => boolean;
  onDeleteVehicle: (vehicle: Vehicle) => void;
  onRestoreDefaultFleet: () => void;
}

export const VehiclesView: React.FC<VehiclesViewProps> = ({
  lang,
  todayDate,
  vehicles,
  trips,
  onOpenLicenses,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
  onRestoreDefaultFleet,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  // Add form state
  const [code, setCode] = useState('');
  const [plate, setPlate] = useState('');
  const [trailerPlate, setTrailerPlate] = useState('');
  const [type, setType] = useState<VehicleType | ''>('');
  const [status, setStatus] = useState<VehicleStatus>('available');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');
  const [trailerLicenseExpiryDate, setTrailerLicenseExpiryDate] = useState('');

  // Search & filter state
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | VehicleType>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | VehicleStatus>('all');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editPlate, setEditPlate] = useState('');
  const [editTrailerPlate, setEditTrailerPlate] = useState('');
  const [editType, setEditType] = useState<VehicleType>('tipper');

  const tripsTodayByVehicle = useMemo(() => {
    const map = new Map<string, number>();
    for (const tr of trips) {
      if (tr.date === todayDate) {
        map.set(tr.truckId, (map.get(tr.truckId) ?? 0) + 1);
      }
    }
    return map;
  }, [trips, todayDate]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (filterType !== 'all' && v.type !== filterType) return false;
      if (filterStatus !== 'all' && v.status !== filterStatus) return false;
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        v.plate.toLowerCase().includes(q) ||
        (v.trailerPlate?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [vehicles, search, filterType, filterStatus]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddVehicle({
      code,
      plate,
      trailerPlate: trailerPlate.trim() || undefined,
      type,
      status,
      licenseExpiryDate: licenseExpiryDate.trim() || undefined,
      trailerLicenseExpiryDate: trailerLicenseExpiryDate.trim() || undefined,
    });
    if (ok) {
      setCode('');
      setPlate('');
      setTrailerPlate('');
      setType('');
      setStatus('available');
      setLicenseExpiryDate('');
      setTrailerLicenseExpiryDate('');
    }
  };

  const startEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setEditCode(v.code);
    setEditPlate(v.plate);
    setEditTrailerPlate(v.trailerPlate ?? '');
    setEditType(v.type);
  };

  const saveEdit = (id: string) => {
    const trimmedCode = editCode.trim();
    if (!trimmedCode) return;
    const ok = onUpdateVehicle(id, {
      code: trimmedCode,
      plate: editPlate.trim(),
      trailerPlate: editTrailerPlate.trim(),
      type: editType,
    });
    if (ok) {
      setEditingId(null);
    }
  };

  const statusTextColor = (s: VehicleStatus) => {
    if (s === 'available')
      return 'text-emerald-700 border-emerald-200 bg-emerald-50/50 dark:text-emerald-300 dark:border-emerald-800/70 dark:bg-emerald-950/60';
    if (s === 'maintenance')
      return 'text-amber-700 border-amber-200 bg-amber-50/50 dark:text-amber-300 dark:border-amber-800/70 dark:bg-amber-950/60';
    return 'text-rose-700 border-rose-200 bg-rose-50/50 dark:text-rose-300 dark:border-rose-800/70 dark:bg-rose-950/60';
  };

  return (
    <div className="space-y-6">
      {/* Add Vehicle Form */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800/80">
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('addTruck')}
          </h2>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenLicenses && (
              <button
                type="button"
                onClick={onOpenLicenses}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100/70 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/60 whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>{t('openLicensesPage')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRestoreDefaultFleet}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('restoreDefaultFleet')}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <div>
              <label
                htmlFor="truckCode"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('truckCode')}
              </label>
              <input
                id="truckCode"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('truckCodePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="truckPlate"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('plate')}
              </label>
              <input
                id="truckPlate"
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder={t('platePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="trailerPlate"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('trailerPlate')}
              </label>
              <input
                id="trailerPlate"
                type="text"
                value={trailerPlate}
                onChange={(e) => setTrailerPlate(e.target.value)}
                placeholder={t('trailerPlatePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="truckType"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('truckType')}
              </label>
              <select
                id="truckType"
                value={type}
                onChange={(e) => setType(e.target.value as VehicleType | '')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              >
                <option value="">{t('selectType')}</option>
                <option value="flatbed">{t('flatbed')}</option>
                <option value="tipper">{t('tipper')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="truckStatus"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('status')}
              </label>
              <select
                id="truckStatus"
                value={status}
                onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              >
                <option value="available">{t('available')}</option>
                <option value="maintenance">{t('maintenance')}</option>
                <option value="stopped">{t('stopped')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="truckLicenseExpiry"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('truckLicenseExpiryDate')}
              </label>
              <input
                id="truckLicenseExpiry"
                type="date"
                value={licenseExpiryDate}
                onChange={(e) => setLicenseExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="trailerLicenseExpiry"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('trailerLicenseExpiryDate')}
              </label>
              <input
                id="trailerLicenseExpiry"
                type="date"
                value={trailerLicenseExpiryDate}
                onChange={(e) => setTrailerLicenseExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950"
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t('saveTruck')}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Fleet Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800/80">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('truckList')}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ({filteredVehicles.length} / {vehicles.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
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
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | VehicleType)}
              aria-label={t('filterType')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allTypes')}</option>
              <option value="flatbed">{t('flatbed')}</option>
              <option value="tipper">{t('tipper')}</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'all' | VehicleStatus)
              }
              aria-label={t('filterStatus')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allStatuses')}</option>
              <option value="available">{t('available')}</option>
              <option value="maintenance">{t('maintenance')}</option>
              <option value="stopped">{t('stopped')}</option>
            </select>
          </div>
        </div>

        {filteredVehicles.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noTrucksAvailable')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('code')}</th>
                  <th className="px-4 py-3.5 text-start">{t('plate')}</th>
                  <th className="px-4 py-3.5 text-start">{t('truckType')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tripsNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('status')}</th>
                  <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredVehicles.map((v) => {
                  const isEditing = editingId === v.id;
                  const todayCount = tripsTodayByVehicle.get(v.id) ?? 0;

                  return (
                    <tr
                      key={v.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editCode}
                            onChange={(e) => setEditCode(e.target.value)}
                            className="w-24 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          v.code
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex flex-col gap-1.5">
                            <input
                              type="text"
                              value={editPlate}
                              onChange={(e) => setEditPlate(e.target.value)}
                              placeholder={t('platePlaceholder')}
                              className="w-32 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <input
                              type="text"
                              value={editTrailerPlate}
                              onChange={(e) =>
                                setEditTrailerPlate(e.target.value)
                              }
                              placeholder={t('trailerPlatePlaceholder')}
                              className="w-32 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-xs dark:border-blue-600 dark:bg-slate-950 dark:text-slate-200"
                            />
                          </div>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {v.plate || '-'}
                            </span>
                            {v.trailerPlate ? (
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {t('trailerShort')}: {v.trailerPlate}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {isEditing ? (
                          <select
                            value={editType}
                            onChange={(e) =>
                              setEditType(e.target.value as VehicleType)
                            }
                            className="rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          >
                            <option value="flatbed">{t('flatbed')}</option>
                            <option value="tipper">{t('tipper')}</option>
                          </select>
                        ) : v.type === 'flatbed' ? (
                          t('flatbed')
                        ) : (
                          t('tipper')
                        )}
                      </td>

                      <td className="px-4 py-3 text-end font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {todayCount}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={v.status}
                          onChange={(e) =>
                            onUpdateVehicle(v.id, {
                              status: e.target.value as VehicleStatus,
                            })
                          }
                          aria-label={`${t('status')} ${v.code}`}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${statusTextColor(
                            v.status
                          )}`}
                        >
                          <option value="available">{t('available')}</option>
                          <option value="maintenance">{t('maintenance')}</option>
                          <option value="stopped">{t('stopped')}</option>
                        </select>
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
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(v)}
                                className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title={t('edit')}
                                aria-label={t('edit')}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteVehicle(v)}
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

