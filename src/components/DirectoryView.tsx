import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Building2,
  Check,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Ship,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  CatalogCategory,
  CatalogItem,
  InternalStorageRecord,
  Language,
  normalizeTripPoints,
  Trip,
  TripPoints,
  WeeklyTripRecord,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { normalizeArabicText } from '../lib/cargoClassification';

interface DirectoryViewProps {
  lang: Language;
  isVisitorMode: boolean;
  catalogItems: CatalogItem[];
  trips: Trip[];
  weeklyTrips: WeeklyTripRecord[];
  internalStorage: InternalStorageRecord[];
  onAddItem: (input: {
    category: CatalogCategory;
    name: string;
    defaultPoints?: TripPoints;
    notes?: string;
  }) => boolean;
  onUpdateItem: (id: string, patch: Partial<CatalogItem>) => boolean;
  onDeleteItem: (item: CatalogItem) => void;
  onRestoreDefaults: () => void;
  onUnifyName: (input: {
    category: CatalogCategory;
    sourceVariant: string;
    targetName: string;
  }) => void;
}

const CATEGORIES: CatalogCategory[] = [
  'destination',
  'vessel',
  'item',
  'berth',
];

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  lang,
  isVisitorMode,
  catalogItems,
  trips,
  weeklyTrips,
  internalStorage,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onRestoreDefaults,
  onUnifyName,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  // Add Form State
  const [category, setCategory] = useState<CatalogCategory>('destination');
  const [name, setName] = useState('');
  const [defaultPoints, setDefaultPoints] = useState<TripPoints>(1);
  const [notes, setNotes] = useState('');

  // List Filter State
  const [categoryFilter, setCategoryFilter] = useState<'all' | CatalogCategory>(
    'all'
  );
  const [search, setSearch] = useState('');

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] =
    useState<CatalogCategory>('destination');
  const [editName, setEditName] = useState('');
  const [editDefaultPoints, setEditDefaultPoints] = useState<TripPoints>(1);
  const [editNotes, setEditNotes] = useState('');

  // Spelling Unifier State
  const [unifyCategory, setUnifyCategory] =
    useState<CatalogCategory>('destination');
  const [unifySource, setUnifySource] = useState('');
  const [unifyTarget, setUnifyTarget] = useState('');

  const getCategoryShortLabel = (cat: CatalogCategory): string => {
    switch (cat) {
      case 'destination':
        return t('directoryCatDestShort');
      case 'vessel':
        return t('directoryCatVesselShort');
      case 'item':
        return t('directoryCatItemShort');
      case 'berth':
        return t('directoryCatBerthShort');
    }
  };

  const getCategoryBadgeClass = (cat: CatalogCategory): string => {
    switch (cat) {
      case 'destination':
        return 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30';
      case 'vessel':
        return 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
      case 'item':
        return 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
      case 'berth':
        return 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30';
    }
  };

  const getCategoryIcon = (cat: CatalogCategory) => {
    switch (cat) {
      case 'destination':
        return Building2;
      case 'vessel':
        return Ship;
      case 'item':
        return Package;
      case 'berth':
        return Anchor;
    }
  };

  // Counts per category
  const counts = useMemo(() => {
    const res: Record<CatalogCategory, number> = {
      destination: 0,
      vessel: 0,
      item: 0,
      berth: 0,
    };
    for (const item of catalogItems) {
      res[item.category] = (res[item.category] ?? 0) + 1;
    }
    return res;
  }, [catalogItems]);

  // Usage count map per category + normalized name
  const usageStats = useMemo(() => {
    const maps: Record<
      CatalogCategory,
      Map<string, { total: number; rawVariants: Map<string, number> }>
    > = {
      destination: new Map(),
      vessel: new Map(),
      item: new Map(),
      berth: new Map(),
    };

    const bump = (cat: CatalogCategory, rawValue: string) => {
      const trimmed = rawValue.trim();
      if (!trimmed) return;
      const norm = normalizeArabicText(trimmed);
      if (!norm) return;
      const catMap = maps[cat];
      let entry = catMap.get(norm);
      if (!entry) {
        entry = { total: 0, rawVariants: new Map() };
        catMap.set(norm, entry);
      }
      entry.total += 1;
      entry.rawVariants.set(trimmed, (entry.rawVariants.get(trimmed) ?? 0) + 1);
    };

    for (const tr of trips) {
      bump('destination', tr.destination);
      bump('vessel', tr.cargo);
      bump('item', tr.item);
      bump('berth', tr.berth);
    }
    for (const wr of weeklyTrips) {
      bump('destination', wr.distribution);
    }
    for (const ir of internalStorage) {
      bump('vessel', ir.vesselName);
      bump('item', ir.cargoType);
    }
    return maps;
  }, [trips, weeklyTrips, internalStorage]);

  // Lookup normalized names currently in catalogItems
  const catalogNormSet = useMemo(() => {
    const map: Record<CatalogCategory, Map<string, CatalogItem>> = {
      destination: new Map(),
      vessel: new Map(),
      item: new Map(),
      berth: new Map(),
    };
    for (const item of catalogItems) {
      const norm = normalizeArabicText(item.name);
      if (norm && !map[item.category].has(norm)) {
        map[item.category].set(norm, item);
      }
    }
    return map;
  }, [catalogItems]);

  // Names used in operational history that are NOT yet in the directory
  const unlistedHistory = useMemo(() => {
    const list: {
      category: CatalogCategory;
      name: string;
      count: number;
    }[] = [];

    for (const cat of CATEGORIES) {
      const catMap = usageStats[cat];
      for (const [norm, data] of catMap.entries()) {
        if (catalogNormSet[cat].has(norm)) continue;
        // Pick the most frequent raw spelling as display name
        let topName = '';
        let topCount = 0;
        for (const [raw, c] of data.rawVariants.entries()) {
          if (c > topCount) {
            topName = raw;
            topCount = c;
          }
        }
        if (topName) {
          list.push({ category: cat, name: topName, count: data.total });
        }
      }
    }

    return list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [usageStats, catalogNormSet]);

  // Exact-normalized spelling variants in history that differ from the canonical catalog spelling
  const detectedVariants = useMemo(() => {
    const list: {
      category: CatalogCategory;
      variant: string;
      canonical: string;
      count: number;
    }[] = [];

    for (const item of catalogItems) {
      const norm = normalizeArabicText(item.name);
      if (!norm) continue;
      const stats = usageStats[item.category].get(norm);
      if (!stats) continue;
      for (const [raw, cnt] of stats.rawVariants.entries()) {
        if (raw !== item.name.trim()) {
          list.push({
            category: item.category,
            variant: raw,
            canonical: item.name.trim(),
            count: cnt,
          });
        }
      }
    }

    return list.sort((a, b) => b.count - a.count);
  }, [catalogItems, usageStats]);

  // Source suggestions for manual unify dropdown based on unifyCategory
  const unifySourceOptions = useMemo(() => {
    const set = new Map<string, number>();
    for (const entry of usageStats[unifyCategory].values()) {
      for (const [raw, cnt] of entry.rawVariants.entries()) {
        set.set(raw, (set.get(raw) ?? 0) + cnt);
      }
    }
    return Array.from(set.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }, [usageStats, unifyCategory]);

  const unifyTargetOptions = useMemo(() => {
    return catalogItems
      .filter((i) => i.category === unifyCategory)
      .map((i) => i.name)
      .sort((a, b) => a.localeCompare(b));
  }, [catalogItems, unifyCategory]);

  const filteredItems = useMemo(() => {
    const q = normalizeArabicText(search);
    return catalogItems
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          normalizeArabicText(item.name).includes(q) ||
          normalizeArabicText(item.notes ?? '').includes(q)
        );
      })
      .sort((a, b) => {
        if (a.category !== b.category) {
          return CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category);
        }
        return a.name.localeCompare(b.name);
      });
  }, [catalogItems, categoryFilter, search]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddItem({
      category,
      name,
      ...(category === 'destination' ? { defaultPoints } : {}),
      notes,
    });
    if (ok) {
      setName('');
      setNotes('');
      setDefaultPoints(1);
    }
  };

  const startEdit = (item: CatalogItem) => {
    setEditingId(item.id);
    setEditCategory(item.category);
    setEditName(item.name);
    setEditDefaultPoints(normalizeTripPoints(item.defaultPoints));
    setEditNotes(item.notes ?? '');
  };

  const saveEdit = (id: string) => {
    const ok = onUpdateItem(id, {
      category: editCategory,
      name: editName.trim(),
      ...(editCategory === 'destination'
        ? { defaultPoints: editDefaultPoints }
        : {}),
      notes: editNotes.trim(),
    });
    if (ok) setEditingId(null);
  };

  const handleManualUnify = (e: React.FormEvent) => {
    e.preventDefault();
    const src = unifySource.trim();
    const tgt = unifyTarget.trim();
    if (!src || !tgt) return;
    onUnifyName({
      category: unifyCategory,
      sourceVariant: src,
      targetName: tgt,
    });
    setUnifySource('');
  };

  const formatPointsBadge = (pts?: TripPoints) => {
    const val = normalizeTripPoints(pts);
    if (val === 2) return t('tripTierLong');
    if (val === 1.5) return t('tripTierMedium');
    return t('tripTierShort');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('directory')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('directorySubtitle')}
          </p>
        </div>

        {!isVisitorMode && (
          <button
            type="button"
            onClick={onRestoreDefaults}
            className="inline-flex shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('directoryRestoreDefaultsBtn')}</span>
          </button>
        )}
      </div>

      {/* Category KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CATEGORIES.map((cat) => {
          const Icon = getCategoryIcon(cat);
          const isSelected = categoryFilter === cat;
          const label =
            cat === 'destination'
              ? t('directoryCatDestination')
              : cat === 'vessel'
                ? t('directoryCatVessel')
                : cat === 'item'
                  ? t('directoryCatItem')
                  : t('directoryCatBerth');
          return (
            <button
              key={cat}
              type="button"
              onClick={() =>
                setCategoryFilter((prev) => (prev === cat ? 'all' : cat))
              }
              className={`rounded-2xl border p-4 text-start shadow-xs transition-all ${
                isSelected
                  ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-950/35'
                  : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-900/90 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${getCategoryBadgeClass(
                    cat
                  )}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                {counts[cat]}
              </div>
            </button>
          );
        })}
      </section>

      {/* Add Entry Card */}
      {!isVisitorMode && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
          <h3 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t('directoryAddTitle')}
          </h3>

          <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
            {/* Category Selector */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('directoryCategoryLabel')}
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORIES.map((cat) => {
                  const Icon = getCategoryIcon(cat);
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600/20 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {getCategoryShortLabel(cat)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <label
                  htmlFor="catalog-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('directoryNameLabel')} *
                </label>
                <input
                  id="catalog-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('directoryNamePlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="lg:col-span-5">
                <label
                  htmlFor="catalog-notes"
                  className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('directoryNotesLabel')}
                </label>
                <input
                  id="catalog-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('directoryNotesPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-end lg:col-span-2">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t('directorySaveBtn')}</span>
                </button>
              </div>
            </div>

            {category === 'destination' && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 dark:border-blue-900/40 dark:bg-blue-950/20">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {t('directoryDefaultPointsLabel')}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {t('directoryDefaultPointsHint')}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:min-w-[360px]">
                    {(
                      [
                        { val: 1 as TripPoints, label: t('tripTierShort') },
                        { val: 1.5 as TripPoints, label: t('tripTierMedium') },
                        { val: 2 as TripPoints, label: t('tripTierLong') },
                      ] as const
                    ).map((tier) => {
                      const active = defaultPoints === tier.val;
                      return (
                        <button
                          key={tier.val}
                          type="button"
                          onClick={() => setDefaultPoints(tier.val)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </form>
        </section>
      )}

      {/* Unlisted History Discovery & Spelling Unification Row */}
      {!isVisitorMode && (unlistedHistory.length > 0 || catalogItems.length > 0) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Unlisted History Discovery */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {t('directoryDiscoverTitle')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('directoryDiscoverHint')}
                </p>
              </div>
            </div>

            {unlistedHistory.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                ✓ {t('directoryEmpty')}
              </div>
            ) : (
              <div className="mt-4 max-h-60 space-y-2 overflow-y-auto pe-1">
                {unlistedHistory.slice(0, 20).map((entry) => (
                  <div
                    key={`${entry.category}__${entry.name}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-bold ring-1 ring-inset ${getCategoryBadgeClass(
                          entry.category
                        )}`}
                      >
                        {getCategoryShortLabel(entry.category)}
                      </span>
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {entry.name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                        (×{entry.count})
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onAddItem({
                          category: entry.category,
                          name: entry.name,
                          ...(entry.category === 'destination'
                            ? { defaultPoints: 1 }
                            : {}),
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-blue-700"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t('directoryQuickAddBtn')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Spelling Unification */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <Wand2 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {t('directoryUnifyTitle')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('directoryUnifyHint')}
                </p>
              </div>
            </div>

            {detectedVariants.length > 0 && (
              <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                <div className="mb-2 text-[11px] font-bold text-indigo-900 dark:text-indigo-300">
                  {t('directoryUnifyAutoSection')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {detectedVariants.slice(0, 6).map((v) => (
                    <button
                      key={`${v.category}__${v.variant}__${v.canonical}`}
                      type="button"
                      onClick={() =>
                        onUnifyName({
                          category: v.category,
                          sourceVariant: v.variant,
                          targetName: v.canonical,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-800 transition-colors hover:bg-indigo-600 hover:text-white dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200 dark:hover:bg-indigo-600"
                    >
                      <span>"{v.variant}"</span>
                      <span>→</span>
                      <span>{v.canonical}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        ({v.count})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleManualUnify} className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {t('directoryCategoryLabel')}
                  </label>
                  <select
                    value={unifyCategory}
                    onChange={(e) => {
                      setUnifyCategory(e.target.value as CatalogCategory);
                      setUnifySource('');
                      setUnifyTarget('');
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {getCategoryShortLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {t('directoryUnifySourceLabel')}
                  </label>
                  <input
                    type="text"
                    list="directory-unify-source-list"
                    value={unifySource}
                    onChange={(e) => setUnifySource(e.target.value)}
                    placeholder={t('directoryUnifySourcePlaceholder')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                  <datalist id="directory-unify-source-list">
                    {unifySourceOptions.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        label={`${opt.value} (${opt.count})`}
                      />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {t('directoryUnifyTargetLabel')}
                  </label>
                  <input
                    type="text"
                    list="directory-unify-target-list"
                    value={unifyTarget}
                    onChange={(e) => setUnifyTarget(e.target.value)}
                    placeholder={t('directoryNamePlaceholder')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
                  />
                  <datalist id="directory-unify-target-list">
                    {unifyTargetOptions.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!unifySource.trim() || !unifyTarget.trim()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-600 hover:text-white disabled:opacity-45 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-600"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>{t('directoryUnifySubmitBtn')}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Registry Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800/80">
          <div className="flex items-baseline gap-2">
            <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t('directoryListTitle')}
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ({filteredItems.length} / {catalogItems.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  categoryFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t('directoryCatAll')}
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-blue-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {getCategoryShortLabel(cat)}
                </button>
              ))}
            </div>

            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('directorySearchPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pe-3.5 ps-10 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('directoryEmpty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3.5 text-start">
                    {t('directoryCategoryLabel')}
                  </th>
                  <th className="px-4 py-3.5 text-start">
                    {t('directoryNameLabel')}
                  </th>
                  <th className="px-4 py-3.5 text-start">
                    {t('directoryPointsCol')}
                  </th>
                  <th className="px-4 py-3.5 text-center">
                    {t('directoryUsageCountCol')}
                  </th>
                  <th className="px-4 py-3.5 text-start">
                    {t('directoryNotesCol')}
                  </th>
                  {!isVisitorMode && (
                    <th className="px-4 py-3.5 text-end">{t('actions')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredItems.map((item) => {
                  const isEditing = editingId === item.id;
                  const norm = normalizeArabicText(item.name);
                  const usageCount =
                    usageStats[item.category].get(norm)?.total ?? 0;

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        {isEditing ? (
                          <select
                            value={editCategory}
                            onChange={(e) =>
                              setEditCategory(e.target.value as CatalogCategory)
                            }
                            className="rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-semibold dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          >
                            {CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {getCategoryShortLabel(cat)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${getCategoryBadgeClass(
                              item.category
                            )}`}
                          >
                            {getCategoryShortLabel(item.category)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-slate-100">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-w-[150px] rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm font-bold dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          item.name
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        {isEditing ? (
                          editCategory === 'destination' ? (
                            <select
                              value={editDefaultPoints}
                              onChange={(e) =>
                                setEditDefaultPoints(
                                  normalizeTripPoints(e.target.value)
                                )
                              }
                              className="rounded-lg border border-blue-400 bg-white px-2 py-1 text-xs font-semibold dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value={1}>{t('tripTierShort')}</option>
                              <option value={1.5}>{t('tripTierMedium')}</option>
                              <option value={2}>{t('tripTierLong')}</option>
                            </select>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )
                        ) : item.category === 'destination' ? (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {formatPointsBadge(item.defaultPoints)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-center font-mono text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                        {usageCount}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="w-full min-w-[140px] rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-xs dark:border-blue-500 dark:bg-slate-950 dark:text-slate-100"
                          />
                        ) : (
                          item.notes || '—'
                        )}
                      </td>

                      {!isVisitorMode && (
                        <td className="whitespace-nowrap px-4 py-3 text-end">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEdit(item.id)}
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
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
                                title={t('edit')}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteItem(item)}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                                title={t('delete')}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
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
