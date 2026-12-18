import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CatalogItem,
  DistributionGroup,
  DistributionItem,
  FleetClient,
  Language,
  Trip,
} from '../types/fleet';
import { getTranslation, TranslationKey } from '../i18n/translations';
import { normalizeArabicText } from '../lib/cargoClassification';

interface ClientsViewProps {
  lang: Language;
  isVisitorMode?: boolean;
  clients: FleetClient[];
  catalogItems: CatalogItem[];
  trips?: Trip[];
  distributionGroups: DistributionGroup[];
  distributionItems: DistributionItem[];
  onAddClient: (input: { name: string; notes?: string }) => boolean;
  onImportClients?: (names: string[]) => number;
  onUpdateClient: (
    id: string,
    patch: { name: string; notes?: string }
  ) => boolean;
  onDeleteClient: (client: FleetClient) => void;
  onOpenDailyDistribution: () => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  lang,
  isVisitorMode = false,
  clients,
  catalogItems,
  trips = [],
  distributionGroups,
  distributionItems,
  onAddClient,
  onImportClients,
  onUpdateClient,
  onDeleteClient,
  onOpenDailyDistribution,
}) => {
  const t = (key: TranslationKey) => getTranslation(lang, key);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const linkedCountsByClient = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of distributionGroups) {
      map.set(g.clientId, (map.get(g.clientId) ?? 0) + 1);
    }
    for (const item of distributionItems) {
      if (!distributionGroups.some((g) => g.id === item.groupId)) {
        map.set(item.clientId, (map.get(item.clientId) ?? 0) + 1);
      }
    }
    return map;
  }, [distributionGroups, distributionItems]);

  const destinationSuggestions = useMemo(() => {
    const existingNames = new Set(
      clients.map((c) => normalizeArabicText(c.name))
    );
    const seen = new Set<string>();
    const list: string[] = [];
    const pushName = (raw?: string) => {
      const clean = (raw ?? '').trim();
      const norm = normalizeArabicText(clean);
      if (!clean || !norm || existingNames.has(norm) || seen.has(norm)) return;
      seen.add(norm);
      list.push(clean);
    };
    for (const item of catalogItems) {
      if (item.category === 'destination') pushName(item.name);
    }
    for (const tr of trips) {
      pushName(tr.destination);
    }
    return list.sort((a, b) => a.localeCompare(b, 'ar'));
  }, [catalogItems, trips, clients]);

  const filteredClients = useMemo(() => {
    const q = normalizeArabicText(search);
    if (!q) return clients;
    return clients.filter(
      (c) =>
        normalizeArabicText(c.name).includes(q) ||
        normalizeArabicText(c.notes ?? '').includes(q)
    );
  }, [clients, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddClient({ name, notes });
    if (ok) {
      setName('');
      setNotes('');
    }
  };

  const startEdit = (client: FleetClient) => {
    setEditingId(client.id);
    setEditName(client.name);
    setEditNotes(client.notes ?? '');
  };

  const saveEdit = (id: string) => {
    const ok = onUpdateClient(id, { name: editName, notes: editNotes });
    if (ok) {
      setEditingId(null);
    }
  };

  const NavArrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t('clientsTitle')}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('clientsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDailyDistribution}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <span>{t('openDailyDistributionBtn')}</span>
          <NavArrow className="h-4 w-4" />
        </button>
      </div>

      {!isVisitorMode && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('addClientTitle')}
            </h3>
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-3 md:grid-cols-12"
          >
            <div className="md:col-span-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('clientNameLabel')}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('clientNamePlaceholder')}
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('clientNotesLabel')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('clientNotesPlaceholder')}
                maxLength={200}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                <span>{t('saveClientBtn')}</span>
              </button>
            </div>
          </form>

          {destinationSuggestions.length > 0 && (
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('importDestinationSuggestions')} (
                  {destinationSuggestions.length})
                </span>
                {onImportClients && (
                  <button
                    type="button"
                    onClick={() => onImportClients(destinationSuggestions)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {t('importAllTripClientsBtn')} (
                      {destinationSuggestions.length})
                    </span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {destinationSuggestions.map((clientName) => (
                  <button
                    key={clientName}
                    type="button"
                    onClick={() => setName(clientName)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                  >
                    + {clientName}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('clientsListTitle')}
            </h3>
            <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {clients.length}
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchClientsPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3.5 ps-9 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400"
            />
          </div>
        </div>

        {filteredClients.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
            <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {t('noClientsYet')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('noClientsHint')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredClients.map((client) => {
              const linkedCount = linkedCountsByClient.get(client.id) ?? 0;
              const isEditing = editingId === client.id;

              return (
                <div
                  key={client.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  {isEditing ? (
                    <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={120}
                        className="rounded-xl border border-blue-400 bg-white px-3 py-2 text-sm text-slate-900 outline-none dark:border-blue-500 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder={t('clientNotesPlaceholder')}
                        maxLength={200}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {client.name}
                        </span>
                        <span className="tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
                          · {linkedCount} {t('clientLinkedDistributionsCount')}
                        </span>
                      </div>
                      {client.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {client.notes}
                        </p>
                      )}
                      {client.updatedByName && (
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {t('distUpdatedByLabel')} {client.updatedByName}
                        </p>
                      )}
                    </div>
                  )}

                  {!isVisitorMode && (
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => saveEdit(client.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{t('save')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>{t('cancel')}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(client)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>{t('edit')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClient(client)}
                            title={
                              linkedCount > 0
                                ? t('errClientHasDistributions')
                                : t('delete')
                            }
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              linkedCount > 0
                                ? 'border-slate-200 bg-slate-100 text-slate-400 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-600'
                                : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t('delete')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
