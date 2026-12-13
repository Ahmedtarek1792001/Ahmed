import React, { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Driver, DriverStatus, Language, Trip } from '../types/fleet';
import { getTranslation } from '../i18n/translations';

interface DriversViewProps {
  lang: Language;
  todayDate: string;
  drivers: Driver[];
  trips: Trip[];
  onAddDriver: (input: { name: string; phone: string }) => boolean;
  onUpdateDriver: (id: string, patch: Partial<Driver>) => boolean;
  onDeleteDriver: (driver: Driver) => void;
}

export const DriversView: React.FC<DriversViewProps> = ({
  lang,
  todayDate,
  drivers,
  trips,
  onAddDriver,
  onUpdateDriver,
  onDeleteDriver,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | DriverStatus>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const nameInputRef = useRef<HTMLInputElement>(null);

  const todayStatsByDriver = useMemo(() => {
    const map = new Map<string, { trips: number; tons: number }>();
    for (const tr of trips) {
      if (tr.date === todayDate) {
        const cur = map.get(tr.driverId) ?? { trips: 0, tons: 0 };
        cur.trips += 1;
        cur.tons += tr.tons;
        map.set(tr.driverId, cur);
      }
    }
    return map;
  }, [trips, todayDate]);

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      if (filterStatus !== 'all' && d.status !== filterStatus) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [drivers, search, filterStatus]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddDriver({ name, phone });
    if (ok) {
      setName('');
      setPhone('');
      nameInputRef.current?.focus();
    }
  };

  const startEdit = (d: Driver) => {
    setEditingId(d.id);
    setEditName(d.name);
    setEditPhone(d.phone ?? '');
  };

  const saveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    const ok = onUpdateDriver(id, { name: trimmed, phone: editPhone.trim() });
    if (ok) {
      setEditingId(null);
    }
  };

  const statusStyle = (s: DriverStatus) => {
    if (s === 'available')
      return 'text-emerald-700 border-emerald-200 bg-emerald-50/50 dark:text-emerald-300 dark:border-emerald-800/70 dark:bg-emerald-950/60';
    if (s === 'leave')
      return 'text-amber-700 border-amber-200 bg-amber-50/50 dark:text-amber-300 dark:border-amber-800/70 dark:bg-amber-950/60';
    return 'text-rose-700 border-rose-200 bg-rose-50/50 dark:text-rose-300 dark:border-rose-800/70 dark:bg-rose-950/60';
  };

  return (
    <div className="space-y-6">
      {/* Add Driver Form */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="border-b border-slate-100 pb-4 dark:border-slate-800/80">
          <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('quickDriver')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('driverHint')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="driverName"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('driverName')}
              </label>
              <input
                ref={nameInputRef}
                id="driverName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('driverNamePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="driverPhone"
                className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t('driverPhone')}
              </label>
              <input
                id="driverPhone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('driverPhonePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:w-auto whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>{t('saveDriver')}</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Drivers Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('driverList')}
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ({filteredDrivers.length} / {drivers.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchDriverPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 ps-10 pe-3.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
              />
            </div>

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'all' | DriverStatus)
              }
              aria-label={t('filterStatus')}
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-950"
            >
              <option value="all">{t('allStatuses')}</option>
              <option value="available">{t('available')}</option>
              <option value="leave">{t('leave')}</option>
              <option value="stopped">{t('stopped')}</option>
            </select>
          </div>
        </div>

        {filteredDrivers.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('noDrivers')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">{t('name')}</th>
                  <th className="px-4 py-3.5 text-start">{t('phone')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tripsNumber')}</th>
                  <th className="px-4 py-3.5 text-end">{t('tonsToday')}</th>
                  <th className="px-4 py-3.5 text-start">{t('status')}</th>
                  <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredDrivers.map((d) => {
                  const isEditing = editingId === d.id;
                  const stats = todayStatsByDriver.get(d.id) ?? {
                    trips: 0,
                    tons: 0,
                  };

                  return (
                    <tr
                      key={d.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-44 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          d.name
                        )}
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="tel"
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            className="w-32 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          d.phone || '-'
                        )}
                      </td>

                      <td className="px-4 py-3 text-end font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {stats.trips}
                      </td>

                      <td className="px-4 py-3 text-end font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {stats.tons.toFixed(2)}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={d.status}
                          onChange={(e) =>
                            onUpdateDriver(d.id, {
                              status: e.target.value as DriverStatus,
                            })
                          }
                          aria-label={`${t('status')} ${d.name}`}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${statusStyle(
                            d.status
                          )}`}
                        >
                          <option value="available">{t('available')}</option>
                          <option value="leave">{t('leave')}</option>
                          <option value="stopped">{t('stopped')}</option>
                        </select>
                      </td>

                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(d.id)}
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
                                onClick={() => startEdit(d)}
                                className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title={t('edit')}
                                aria-label={t('edit')}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteDriver(d)}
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
