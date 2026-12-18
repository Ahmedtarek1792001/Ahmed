import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  ShieldAlert,
  Upload,
  X,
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
  TripPrefillDraft,
  Vehicle,
} from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import {
  COMMON_GRAIN_ITEMS,
  normalizeArabicText,
} from '../lib/cargoClassification';
import {
  compressUploadedImage,
  isSupportedImageFile,
  rotateImageDataUrl,
} from '../lib/imageUpload';
import { findMatchingVehicles } from '../lib/vehicleLookup';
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
  prefillDraft?: TripPrefillDraft | null;
  onClearPrefillDraft?: () => void;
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
  prefillDraft,
  onClearPrefillDraft,
  onAddTrip,
}) => {
  const t = useCallback(
    (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k),
    [lang]
  );

  const ticketFileInputRef = useRef<HTMLInputElement | null>(null);
  const ticketCameraInputRef = useRef<HTMLInputElement | null>(null);
  const ticketScanInFlightRef = useRef(false);
  const ticketCacheRef = useRef<Map<string, Record<string, unknown>>>(new Map());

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

  // Weighbridge ticket / bill of lading OCR scanner state
  const [ticketPreviewUrl, setTicketPreviewUrl] = useState<string | null>(null);
  const [isScanningTicket, setIsScanningTicket] = useState(false);
  const [ticketScanError, setTicketScanError] = useState<string | null>(null);
  const [ticketScanSuccess, setTicketScanSuccess] = useState<string | null>(null);
  const [ticketCooldownSec, setTicketCooldownSec] = useState(0);
  const [isDraggingTicket, setIsDraggingTicket] = useState(false);

  useEffect(() => {
    if (ticketCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setTicketCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ticketCooldownSec]);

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

  const handleDestinationChange = useCallback(
    (val: string) => {
      setDestination(val);
      const norm = normalizeArabicText(val);
      const matched = norm ? destinationLookup.get(norm) : undefined;
      if (matched) {
        setPoints(normalizeTripPoints(matched.defaultPoints));
        setAutoAppliedDest(matched.name);
      } else {
        setAutoAppliedDest(null);
      }
    },
    [destinationLookup]
  );

  useEffect(() => {
    if (!prefillDraft) return;
    setTruckId(prefillDraft.truckId || '');
    setTruckSearch('');
    setDriverName(prefillDraft.driverName || '');
    setCargo(prefillDraft.cargo || '');
    setItem(prefillDraft.item || '');
    setBerth(prefillDraft.berth || '');
    handleDestinationChange(prefillDraft.destination || '');
    setShift(prefillDraft.shift || 'morning');
    onClearPrefillDraft?.();
  }, [prefillDraft, onClearPrefillDraft, handleDestinationChange]);

  const matchCatalogName = useCallback(
    (rawVal: string, candidates: string[]): string => {
      const clean = rawVal.trim();
      const norm = normalizeArabicText(clean);
      if (!norm) return clean;
      const exact = candidates.find((c) => normalizeArabicText(c) === norm);
      if (exact) return exact;
      if (norm.length >= 3) {
        const fuzzy = candidates.find((c) => {
          const cNorm = normalizeArabicText(c);
          return cNorm.length >= 3 && (cNorm.includes(norm) || norm.includes(cNorm));
        });
        if (fuzzy) return fuzzy;
      }
      return clean;
    },
    []
  );

  const applyExtractedTicket = useCallback(
    (extracted: {
      vehiclePlate?: string;
      trailerPlate?: string;
      driverName?: string;
      vesselName?: string;
      item?: string;
      berth?: string;
      destination?: string;
      tons?: number;
      date?: string;
      shift?: 'morning' | 'night' | '';
      ticketNumber?: string;
    }) => {
      const summaryParts: string[] = [];
      if (extracted.ticketNumber) {
        summaryParts.push(
          lang === 'ar'
            ? `تذكرة #${extracted.ticketNumber}`
            : `Ticket #${extracted.ticketNumber}`
        );
      }

      // Match vehicle against fleet (by vehiclePlate, trailerPlate, or code)
      const plateQuery = extracted.vehiclePlate?.trim() || '';
      const trailerQuery = extracted.trailerPlate?.trim() || '';
      let matchedVehicle: Vehicle | undefined;
      if (plateQuery) {
        matchedVehicle = findMatchingVehicles(plateQuery, vehicles)[0];
      }
      if (!matchedVehicle && trailerQuery) {
        matchedVehicle = findMatchingVehicles(trailerQuery, vehicles)[0];
      }

      if (matchedVehicle) {
        setTruckSearch(matchedVehicle.code);
        if (matchedVehicle.status === 'available') {
          setTruckId(matchedVehicle.id);
        } else {
          setTruckId('');
        }
        summaryParts.push(
          lang === 'ar'
            ? `سيارة ${matchedVehicle.code}`
            : `Truck ${matchedVehicle.code}`
        );
      } else if (plateQuery) {
        setTruckSearch(plateQuery);
        setTruckId('');
        summaryParts.push(plateQuery);
      }

      if (extracted.driverName?.trim()) {
        setDriverName(extracted.driverName.trim());
      }
      if (extracted.vesselName?.trim()) {
        const matchedVessel = matchCatalogName(
          extracted.vesselName,
          vesselSuggestions
        );
        setCargo(matchedVessel);
      }
      if (extracted.item?.trim()) {
        const matchedItem = matchCatalogName(extracted.item, itemSuggestions);
        setItem(matchedItem);
        summaryParts.push(matchedItem);
      }
      if (extracted.berth?.trim()) {
        const matchedBerth = matchCatalogName(extracted.berth, berthSuggestions);
        setBerth(matchedBerth);
      }
      if (extracted.destination?.trim()) {
        const matchedDest = matchCatalogName(
          extracted.destination,
          destinationEntries.map((d) => d.name)
        );
        handleDestinationChange(matchedDest);
      }
      if (typeof extracted.tons === 'number' && extracted.tons > 0) {
        setTons(String(extracted.tons));
        summaryParts.push(
          lang === 'ar'
            ? `صافي ${extracted.tons} طن`
            : `Net ${extracted.tons}t`
        );
      }
      if (extracted.date && /^\d{4}-\d{2}-\d{2}$/.test(extracted.date)) {
        setTripDate(extracted.date);
      }
      if (extracted.shift === 'morning' || extracted.shift === 'night') {
        setShift(extracted.shift);
      }

      if (summaryParts.length > 0) {
        setTicketScanSuccess(
          lang === 'ar'
            ? `تمت القراءة: ${summaryParts.join(' · ')}`
            : `Scanned: ${summaryParts.join(' · ')}`
        );
      } else {
        setTicketScanSuccess(
          lang === 'ar'
            ? 'تمت قراءة البيانات المتاحة وتعبئتها في النموذج.'
            : 'Available ticket fields extracted into the form.'
        );
      }
    },
    [
      berthSuggestions,
      destinationEntries,
      handleDestinationChange,
      itemSuggestions,
      lang,
      matchCatalogName,
      vehicles,
      vesselSuggestions,
    ]
  );

  const scanTicketDataUrl = useCallback(
    async (dataUrl: string, forceRefresh = false) => {
      if (ticketScanInFlightRef.current) return;

      const cacheKey = `${dataUrl.length}:${dataUrl.slice(0, 48)}:${dataUrl.slice(-48)}`;
      if (!forceRefresh) {
        const cached = ticketCacheRef.current.get(cacheKey);
        if (cached) {
          setTicketScanError(null);
          applyExtractedTicket(cached);
          return;
        }
      }

      if (ticketCooldownSec > 0) {
        setTicketScanError(
          lang === 'ar'
            ? `يرجى الانتظار ${ticketCooldownSec} ثانية قبل إعادة القراءة.`
            : `Please wait ${ticketCooldownSec}s before re-scanning.`
        );
        return;
      }

      ticketScanInFlightRef.current = true;
      setIsScanningTicket(true);
      setTicketScanError(null);
      setTicketScanSuccess(null);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 45_000);

      try {
        const res = await fetch('/api/extract-ticket', {
          method: 'POST',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            forceRefresh,
            image: { dataUrl },
          }),
        });

        const rawText = await res.text();
        let data: {
          vehiclePlate?: string;
          trailerPlate?: string;
          driverName?: string;
          vesselName?: string;
          item?: string;
          berth?: string;
          destination?: string;
          tons?: number;
          date?: string;
          shift?: 'morning' | 'night' | '';
          ticketNumber?: string;
          retryAfterSec?: number;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          data = {};
        }

        if (!res.ok) {
          if (res.status === 429) {
            const waitSec =
              typeof data.retryAfterSec === 'number' && data.retryAfterSec > 0
                ? data.retryAfterSec
                : 15;
            setTicketCooldownSec(waitSec);
          }
          throw new Error(
            data.error ||
              (res.status === 413
                ? 'حجم الصورة كبير جداً، يرجى اختيار صورة أصغر.'
                : `${t('ticketScanFailed')} (HTTP ${res.status})`)
          );
        }

        const hasUsefulData = Boolean(
          data.vehiclePlate ||
            data.trailerPlate ||
            (typeof data.tons === 'number' && data.tons > 0) ||
            data.vesselName ||
            data.destination ||
            data.driverName ||
            data.item
        );

        if (!hasUsefulData) {
          setTicketScanError(t('ticketScanNoData'));
          return;
        }

        ticketCacheRef.current.set(cacheKey, data);
        applyExtractedTicket(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setTicketScanError(t('ticketScanTimeout'));
        } else {
          setTicketScanError(
            err instanceof Error ? err.message : t('ticketScanFailed')
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        ticketScanInFlightRef.current = false;
        setIsScanningTicket(false);
      }
    },
    [applyExtractedTicket, lang, t, ticketCooldownSec]
  );

  const handleTicketFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!isSupportedImageFile(file)) {
        setTicketScanError(
          lang === 'ar'
            ? 'يرجى اختيار ملف صورة صالح (JPG / PNG / WEBP).'
            : 'Please select a valid image file (JPG / PNG / WEBP).'
        );
        return;
      }
      try {
        setTicketScanError(null);
        setTicketScanSuccess(null);
        const compressed = await compressUploadedImage(file);
        setTicketPreviewUrl(compressed);
        void scanTicketDataUrl(compressed, false);
      } catch {
        setTicketScanError(t('ticketScanFailed'));
      }
    },
    [lang, scanTicketDataUrl, t]
  );

  const handleRotateTicket = async () => {
    if (!ticketPreviewUrl || isScanningTicket) return;
    try {
      const rotated = await rotateImageDataUrl(ticketPreviewUrl, 90);
      setTicketPreviewUrl(rotated);
      void scanTicketDataUrl(rotated, true);
    } catch {
      setTicketScanError(t('ticketScanFailed'));
    }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const clipItem of Array.from(items)) {
        if (clipItem.kind === 'file' && clipItem.type.startsWith('image/')) {
          const blob = clipItem.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleTicketFile(blob);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleTicketFile]);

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
    setTicketPreviewUrl(null);
    setTicketScanError(null);
    setTicketScanSuccess(null);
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
      setTicketPreviewUrl(null);
      setTicketScanError(null);
      setTicketScanSuccess(null);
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
          {/* Weighbridge Ticket / Bill of Lading Camera & Upload OCR Scanner */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingTicket(true);
            }}
            onDragLeave={() => setIsDraggingTicket(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingTicket(false);
              const file = e.dataTransfer.files?.[0];
              void handleTicketFile(file);
            }}
            className={`rounded-2xl border p-4 transition-colors ${
              isDraggingTicket
                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/35'
                : 'border-dashed border-emerald-300/80 bg-emerald-50/35 dark:border-emerald-800/70 dark:bg-emerald-950/15'
            }`}
          >
            <input
              ref={ticketCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleTicketFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={ticketFileInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                void handleTicketFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                  <ScanLine className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {t('ticketScanTitle')}
                  </h3>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {t('ticketScanSubtitle')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isScanningTicket}
                  onClick={() => ticketCameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{t('ticketScanCameraBtn')}</span>
                </button>
                <button
                  type="button"
                  disabled={isScanningTicket}
                  onClick={() => ticketFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t('ticketScanUploadBtn')}</span>
                </button>
              </div>
            </div>

            {ticketPreviewUrl && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/80 bg-white/85 p-2.5 dark:border-slate-800 dark:bg-slate-900/75">
                <img
                  src={ticketPreviewUrl}
                  alt={t('ticketScanTitle')}
                  className="h-16 w-20 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isScanningTicket}
                    onClick={() => void handleRotateTicket()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RotateCw className="h-3 w-3" />
                    <span>{t('ticketScanRotateBtn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isScanningTicket || ticketCooldownSec > 0}
                    onClick={() => void scanTicketDataUrl(ticketPreviewUrl, true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>
                      {ticketCooldownSec > 0
                        ? `${t('ticketScanRescanBtn')} (${ticketCooldownSec}s)`
                        : t('ticketScanRescanBtn')}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isScanningTicket}
                    onClick={() => {
                      setTicketPreviewUrl(null);
                      setTicketScanError(null);
                      setTicketScanSuccess(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  >
                    <X className="h-3 w-3" />
                    <span>{t('ticketScanClearBtn')}</span>
                  </button>
                </div>
              </div>
            )}

            {isScanningTicket && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>{t('ticketScanInProgress')}</span>
              </div>
            )}

            {ticketScanSuccess && !isScanningTicket && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{ticketScanSuccess}</span>
              </div>
            )}

            {ticketScanError && !isScanningTicket && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{ticketScanError}</span>
              </div>
            )}
          </div>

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
