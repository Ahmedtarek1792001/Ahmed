import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Download,
  Eye,
  FileBadge2,
  FolderArchive,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Printer,
  RefreshCw,
  RotateCw,
  Save,
  ScanLine,
  Search,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  AuthorizationCompany,
  DriverAuthorization,
  Language,
  SavedDriverLicense,
  Vehicle,
} from '../types/fleet';
import {
  computeImageFingerprints,
  deleteLicensePhotosLocal,
  findMatchingSavedLicense,
  getLicensePhotosLocal,
  listLicenseIdsWithPhotos,
  renderDigitalLicenseCardPng,
  saveLicensePhotosLocal,
  StoredLicensePhoto,
} from '../lib/licensePhotoStore';
import { getTranslation } from '../i18n/translations';

interface AuthorizationsViewProps {
  lang: Language;
  todayDate: string;
  isVisitorMode: boolean;
  vehicles: Vehicle[];
  driverSuggestions: string[];
  authorizations: DriverAuthorization[];
  savedLicenses: SavedDriverLicense[];
  onSaveAuthorization: (input: {
    id?: string;
    company: AuthorizationCompany;
    driverName: string;
    vehiclePlate: string;
    trailerPlate: string;
    startDate: string;
    endDate: string;
    nationalId?: string;
    truckCode?: string;
    showStamp: boolean;
  }) => boolean;
  onDeleteAuthorization: (record: DriverAuthorization) => void;
  onUpsertSavedLicense: (input: {
    id?: string;
    company: AuthorizationCompany;
    driverName: string;
    nationalId: string;
    vehiclePlate: string;
    trailerPlate: string;
    truckCode?: string;
    photoFingerprints: string[];
    notes?: string;
  }) => string | null;
  onDeleteSavedLicense: (
    record: SavedDriverLicense,
    onDeleted?: () => void
  ) => void;
  onCopyText: (text: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface UploadedLicenseImage {
  id: string;
  name: string;
  dataUrl: string;
}

function triggerDownloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function addMonthsToIsoDate(isoDate: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, monthIdx + months, day, 12, 0, 0);
  // Handle month-end overflow cleanly (e.g. Jan 31 -> Feb 28)
  if (d.getDate() !== day) {
    d.setDate(0);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatTemplateSlashDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  return `${m[1]}/${Number(m[2])}/${Number(m[3])}`;
}

function normalizePlateCompare(val: string): string {
  return val
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\u0640/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function extractPlateDigits(val: string): string {
  return val
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
}

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
}

function isHeicLikeFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    /\.(heic|heif)$/i.test(file.name)
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function drawResizedToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge = 2200
): string {
  let width = Math.max(1, srcWidth);
  let height = Math.max(1, srcHeight);
  if (width > maxEdge || height > maxEdge) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxEdge) / width));
      width = maxEdge;
    } else {
      width = Math.max(1, Math.round((width * maxEdge) / height));
      height = maxEdge;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

async function compressLicenseImage(file: File): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      try {
        return drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, 2200);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fallback to FileReader + <img>
    }
  }

  const rawUrl = await readFileAsDataUrl(file);
  if (!rawUrl.startsWith('data:')) {
    throw new Error('Invalid image file');
  }

  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          resolve(drawResizedToJpeg(img, w, h, 2200));
        } catch {
          reject(new Error('DECODE_FAILED'));
        }
      };
      img.onerror = () => reject(new Error('DECODE_FAILED'));
      img.src = rawUrl;
    });
  } catch (err) {
    // Some desktop/Android browsers cannot decode HEIC locally, while Gemini accepts image/heic directly
    if (isHeicLikeFile(file) && file.size <= 10 * 1024 * 1024) {
      const mime = /\.heif$/i.test(file.name) || file.type === 'image/heif'
        ? 'image/heif'
        : 'image/heic';
      if (rawUrl.startsWith('data:image/')) {
        return rawUrl;
      }
      const commaIdx = rawUrl.indexOf(',');
      if (commaIdx !== -1) {
        return `data:${mime};base64,${rawUrl.slice(commaIdx + 1)}`;
      }
    }
    throw err;
  }
}

async function rotateDataUrl(
  dataUrl: string,
  degrees: 90 | 180 | 270
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const swap = degrees === 90 || degrees === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? h : w;
      canvas.height = swap ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('DECODE_FAILED'));
    img.src = dataUrl;
  });
}

function getDateDiffDays(fromIso: string, toIso: string): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toIso);
  if (!a || !b) return null;
  const t1 = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const t2 = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((t2 - t1) / 86_400_000);
}

export const AuthorizationsView: React.FC<AuthorizationsViewProps> = ({
  lang,
  todayDate,
  isVisitorMode,
  vehicles,
  driverSuggestions,
  authorizations,
  savedLicenses,
  onSaveAuthorization,
  onDeleteAuthorization,
  onUpsertSavedLicense,
  onDeleteSavedLicense,
  onCopyText,
  onNotify,
}) => {
  const t = useCallback(
    (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k),
    [lang]
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Active form & document preview state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [company, setCompany] = useState<AuthorizationCompany>('manasek');
  const [driverName, setDriverName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [trailerPlate, setTrailerPlate] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [truckCode, setTruckCode] = useState('');
  const [startDate, setStartDate] = useState<string>(todayDate);
  const [endDate, setEndDate] = useState<string>(() =>
    addMonthsToIsoDate(todayDate, 1)
  );
  const [showStamp, setShowStamp] = useState(true);

  // Image upload & AI scanning state
  const [uploadedImages, setUploadedImages] = useState<UploadedLicenseImage[]>(
    []
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatusLabel, setScanStatusLabel] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccessMsg, setScanSuccessMsg] = useState<string | null>(null);
  const [cooldownSecondsLeft, setCooldownSecondsLeft] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const clientOcrCacheRef = useRef<
    Map<
      string,
      {
        driverName?: string;
        vehiclePlate?: string;
        trailerPlate?: string;
        company?: string;
        nationalId?: string;
      }
    >
  >(new Map());
  const scanInFlightRef = useRef(false);

  useEffect(() => {
    if (cooldownSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSecondsLeft]);

  // Fleet & Saved Archive quick-select filter
  const [selectedFleetId, setSelectedFleetId] = useState('');
  const [selectedSavedLicenseId, setSelectedSavedLicenseId] = useState('');

  // Saved Licenses Archive local photo index, filters, & preview modal
  const [licenseIdsWithPhotos, setLicenseIdsWithPhotos] = useState<Set<string>>(
    () => new Set()
  );
  const [savedLicenseSearch, setSavedLicenseSearch] = useState('');
  const [savedLicenseCompanyFilter, setSavedLicenseCompanyFilter] = useState<
    'all' | AuthorizationCompany
  >('all');
  const [downloadingCardId, setDownloadingCardId] = useState<string | null>(
    null
  );
  const [previewModal, setPreviewModal] = useState<{
    license: SavedDriverLicense;
    photos: StoredLicensePhoto[];
    cardPngUrl: string;
    loading: boolean;
  } | null>(null);

  const refreshLocalPhotoIndex = useCallback(async () => {
    const ids = await listLicenseIdsWithPhotos();
    setLicenseIdsWithPhotos(ids);
  }, []);

  useEffect(() => {
    void refreshLocalPhotoIndex();
  }, [refreshLocalPhotoIndex, savedLicenses.length]);

  // Saved authorizations log filter
  const [logSearch, setLogSearch] = useState('');
  const [logCompanyFilter, setLogCompanyFilter] = useState<
    'all' | AuthorizationCompany
  >('all');

  const findMatchedVehicle = useCallback(
    (rawVehiclePlate: string, rawTrailerPlate: string): Vehicle | undefined => {
      const targetPlateNorm = normalizePlateCompare(rawVehiclePlate);
      const targetTrailerNorm = normalizePlateCompare(rawTrailerPlate);
      const targetDigits = extractPlateDigits(rawVehiclePlate);
      const targetTrailerDigits = extractPlateDigits(rawTrailerPlate);

      if (targetPlateNorm) {
        const exact = vehicles.find(
          (v) => normalizePlateCompare(v.plate) === targetPlateNorm
        );
        if (exact) return exact;
      }
      if (targetTrailerNorm) {
        const exactTr = vehicles.find(
          (v) =>
            v.trailerPlate &&
            normalizePlateCompare(v.trailerPlate) === targetTrailerNorm
        );
        if (exactTr) return exactTr;
      }
      if (targetDigits.length >= 3) {
        const byDigits = vehicles.find(
          (v) => extractPlateDigits(v.plate) === targetDigits
        );
        if (byDigits) return byDigits;
      }
      if (targetTrailerDigits.length >= 3) {
        const byTrDigits = vehicles.find(
          (v) =>
            v.trailerPlate &&
            extractPlateDigits(v.trailerPlate) === targetTrailerDigits
        );
        if (byTrDigits) return byTrDigits;
      }
      return undefined;
    },
    [vehicles]
  );

  const getBatchCacheKey = (imgs: UploadedLicenseImage[]) =>
    imgs
      .map(
        (img) =>
          `${img.dataUrl.length}:${img.dataUrl.slice(0, 48)}:${img.dataUrl.slice(-48)}`
      )
      .join('|');

  const callExtractApi = useCallback(
    async (imagesToScan: UploadedLicenseImage[], forceRefresh = false) => {
      const cacheKey = getBatchCacheKey(imagesToScan);
      if (!forceRefresh) {
        const hit = clientOcrCacheRef.current.get(cacheKey);
        if (hit) return hit;
      }

      if (cooldownSecondsLeft > 0) {
        throw new Error(
          lang === 'ar'
            ? `يرجى الانتظار ${cooldownSecondsLeft} ثانية قبل إعادة القراءة.`
            : `Please wait ${cooldownSecondsLeft}s before re-scanning.`
        );
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
      let res: Response;
      try {
        res = await fetch('/api/extract-license', {
          method: 'POST',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            forceRefresh,
            images: imagesToScan.map((img) => ({ dataUrl: img.dataUrl })),
          }),
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error(
            lang === 'ar'
              ? 'استغرقت قراءة الرخصة وقتاً طويلاً، يرجى المحاولة مرة أخرى بصورة أوضح.'
              : 'License scan timed out. Please try again with a clearer image.'
          );
        }
        throw err;
      } finally {
        window.clearTimeout(timeoutId);
      }

      const rawText = await res.text();
      let data: {
        driverName?: string;
        vehiclePlate?: string;
        trailerPlate?: string;
        company?: string;
        nationalId?: string;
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
          setCooldownSecondsLeft(waitSec);
        }
        throw new Error(
          data.error ||
            (res.status === 413
              ? 'حجم الصورة كبير جداً، يرجى تقليل حجم الصورة.'
              : `${t('authScanFailed')} (HTTP ${res.status})`)
        );
      }

      if (
        (data.driverName || '').trim() ||
        (data.vehiclePlate || '').trim() ||
        (data.trailerPlate || '').trim()
      ) {
        clientOcrCacheRef.current.set(cacheKey, data);
      }
      return data;
    },
    [cooldownSecondsLeft, lang, t]
  );

  const persistLicenseToArchive = useCallback(
    async (
      imagesForArchive: UploadedLicenseImage[],
      overrideFields?: {
        id?: string;
        company?: AuthorizationCompany;
        driverName?: string;
        nationalId?: string;
        vehiclePlate?: string;
        trailerPlate?: string;
        truckCode?: string;
      },
      silentToast = false
    ): Promise<string | null> => {
      if (isVisitorMode) {
        if (!silentToast) onNotify('info', t('msgVisitorReadOnly'));
        return null;
      }

      const targetDriver = (overrideFields?.driverName ?? driverName).trim();
      if (!targetDriver) {
        if (!silentToast) onNotify('error', t('errEnterDriverName'));
        return null;
      }

      const fps = (
        await Promise.all(
          imagesForArchive.map((img) => computeImageFingerprints(img.dataUrl))
        )
      ).flat();

      const savedId = onUpsertSavedLicense({
        ...(overrideFields?.id ? { id: overrideFields.id } : {}),
        company: overrideFields?.company ?? company,
        driverName: targetDriver,
        nationalId: (overrideFields?.nationalId ?? nationalId).trim(),
        vehiclePlate: (overrideFields?.vehiclePlate ?? vehiclePlate).trim(),
        trailerPlate: (overrideFields?.trailerPlate ?? trailerPlate).trim(),
        truckCode: (overrideFields?.truckCode ?? truckCode).trim(),
        photoFingerprints: fps,
      });

      if (savedId && imagesForArchive.length > 0) {
        await saveLicensePhotosLocal(
          savedId,
          imagesForArchive.map((img) => ({
            name: img.name,
            dataUrl: img.dataUrl,
          }))
        );
        await refreshLocalPhotoIndex();
      }

      if (savedId && !silentToast) {
        setSelectedSavedLicenseId(savedId);
        onNotify('success', t('msgSavedLicenseAdded'));
      }
      return savedId;
    },
    [
      company,
      driverName,
      isVisitorMode,
      nationalId,
      onNotify,
      onUpsertSavedLicense,
      refreshLocalPhotoIndex,
      t,
      trailerPlate,
      truckCode,
      vehiclePlate,
    ]
  );

  const applySavedLicenseRecord = useCallback(
    async (lic: SavedDriverLicense, loadPhotosFromVault = true) => {
      setSelectedSavedLicenseId(lic.id);
      setCompany(lic.company);
      setDriverName(lic.driverName);
      setVehiclePlate(lic.vehiclePlate);
      setTrailerPlate(lic.trailerPlate);
      setNationalId(lic.nationalId || '');
      const matched = findMatchedVehicle(lic.vehiclePlate, lic.trailerPlate);
      setTruckCode(lic.truckCode || matched?.code || '');
      setSelectedFleetId(matched?.id || '');
      setScanError(null);
      setScanSuccessMsg(t('authScanInstantArchiveMatch'));

      if (loadPhotosFromVault) {
        const localPhotos = await getLicensePhotosLocal(lic.id);
        if (localPhotos.length > 0) {
          setUploadedImages(
            localPhotos.map((p, idx) => ({
              id: `vault-${lic.id}-${idx}`,
              name: p.name || `license-${idx + 1}.jpg`,
              dataUrl: p.dataUrl,
            }))
          );
        }
      }
    },
    [findMatchedVehicle, t]
  );

  const runLicenseExtraction = useCallback(
    async (
      imagesToScan: UploadedLicenseImage[],
      mergeWithExisting = false,
      forceRefresh = false,
      allCurrentImages?: UploadedLicenseImage[]
    ) => {
      if (imagesToScan.length === 0 || scanInFlightRef.current) return;

      const archiveImages =
        allCurrentImages && allCurrentImages.length > 0
          ? allCurrentImages
          : imagesToScan;

      scanInFlightRef.current = true;
      setIsScanning(true);
      setScanStatusLabel(t('authScanningProgress'));
      setScanError(null);
      setScanSuccessMsg(null);

      try {
        // Step 1: Instant fingerprint check against saved archive (0 AI calls, 0 wait)
        const incomingFps = (
          await Promise.all(
            imagesToScan.map((img) => computeImageFingerprints(img.dataUrl))
          )
        ).flat();

        if (!forceRefresh && savedLicenses.length > 0) {
          const archiveMatch = findMatchingSavedLicense(
            incomingFps,
            savedLicenses
          );
          if (archiveMatch) {
            setSelectedSavedLicenseId(archiveMatch.id);
            setCompany(archiveMatch.company);
            setDriverName(archiveMatch.driverName);
            setVehiclePlate(
              archiveMatch.vehiclePlate ||
                (mergeWithExisting ? vehiclePlate : '')
            );
            setTrailerPlate(
              archiveMatch.trailerPlate ||
                (mergeWithExisting ? trailerPlate : '')
            );
            setNationalId(
              archiveMatch.nationalId || (mergeWithExisting ? nationalId : '')
            );
            const matchedFleet = findMatchedVehicle(
              archiveMatch.vehiclePlate,
              archiveMatch.trailerPlate
            );
            setTruckCode(archiveMatch.truckCode || matchedFleet?.code || '');
            setSelectedFleetId(matchedFleet?.id || '');

            // Save sharp photos locally under this license ID if not yet stored on this device
            if (!licenseIdsWithPhotos.has(archiveMatch.id)) {
              await saveLicensePhotosLocal(
                archiveMatch.id,
                archiveImages.map((img) => ({
                  name: img.name,
                  dataUrl: img.dataUrl,
                }))
              );
              await refreshLocalPhotoIndex();
            }

            setScanSuccessMsg(t('authScanInstantArchiveMatch'));
            onNotify('success', t('authScanInstantArchiveMatch'));
            return;
          }
        }

        // Step 2: callExtractApi checks client cache first before enforcing cooldown
        const data = await callExtractApi(imagesToScan, forceRefresh);

        const extractedDriver = (data.driverName || '').trim();
        let extractedVehicle = (data.vehiclePlate || '').trim();
        let extractedTrailer = (data.trailerPlate || '').trim();
        const extractedId = (data.nationalId || '').trim();

        const nextVehicle =
          extractedVehicle || (mergeWithExisting ? vehiclePlate : '');
        const nextTrailer =
          extractedTrailer || (mergeWithExisting ? trailerPlate : '');
        const matched = findMatchedVehicle(nextVehicle, nextTrailer);

        // If a trailer-only card was scanned and matched a fleet trailerPlate, move it to trailerPlate & fill truck plate
        if (
          matched &&
          extractedVehicle &&
          !extractedTrailer &&
          matched.trailerPlate &&
          extractPlateDigits(extractedVehicle) ===
            extractPlateDigits(matched.trailerPlate) &&
          extractPlateDigits(matched.plate) !==
            extractPlateDigits(matched.trailerPlate)
        ) {
          extractedTrailer = matched.trailerPlate;
          extractedVehicle = matched.plate;
        }

        const finalDriver =
          extractedDriver || (mergeWithExisting ? driverName.trim() : '');

        if (extractedDriver) {
          setDriverName(extractedDriver);
        }

        let finalVehicle = mergeWithExisting ? vehiclePlate.trim() : '';
        if (extractedVehicle) {
          const verifiedPlate =
            matched?.plate &&
            extractPlateDigits(matched.plate) ===
              extractPlateDigits(extractedVehicle) &&
            /[\u0600-\u06FF]/.test(matched.plate)
              ? matched.plate
              : extractedVehicle;
          finalVehicle = verifiedPlate;
          setVehiclePlate(verifiedPlate);
        } else if (matched?.plate && !nextVehicle) {
          finalVehicle = matched.plate;
          setVehiclePlate(matched.plate);
        }

        let finalTrailer = mergeWithExisting ? trailerPlate.trim() : '';
        if (extractedTrailer) {
          const verifiedTrailer =
            matched?.trailerPlate &&
            extractPlateDigits(matched.trailerPlate) ===
              extractPlateDigits(extractedTrailer) &&
            /[\u0600-\u06FF]/.test(matched.trailerPlate)
              ? matched.trailerPlate
              : extractedTrailer;
          finalTrailer = verifiedTrailer;
          setTrailerPlate(verifiedTrailer);
        } else if (matched?.trailerPlate) {
          finalTrailer = matched.trailerPlate;
          setTrailerPlate(matched.trailerPlate);
        }

        const finalId =
          extractedId || (mergeWithExisting ? nationalId.trim() : '');
        if (extractedId) {
          setNationalId(extractedId);
        }

        const finalTruckCode =
          matched?.code || (mergeWithExisting ? truckCode.trim() : '');
        if (matched) {
          setSelectedFleetId(matched.id);
          setTruckCode(matched.code);
        }

        let resolvedCompany: AuthorizationCompany = company;
        if (data.company === 'manasek' || data.company === 'bustan') {
          resolvedCompany = data.company;
          setCompany(data.company);
        } else if (matched) {
          const upperCode = matched.code.trim().toUpperCase();
          if (upperCode.startsWith('B')) {
            resolvedCompany = 'bustan';
            setCompany('bustan');
          } else if (upperCode.startsWith('M')) {
            resolvedCompany = 'manasek';
            setCompany('manasek');
          }
        }

        if (!extractedDriver && !extractedVehicle && !extractedTrailer) {
          setScanError(t('authScanNothingFound'));
          onNotify('info', t('authScanNothingFound'));
        } else {
          setScanSuccessMsg(t('authScanSuccess'));
          onNotify('success', t('authScanSuccess'));

          // Auto-save scanned driver license + photo fingerprints & local photos for future 1-click / 0-AI reuse
          if (!isVisitorMode && finalDriver) {
            const savedId = await persistLicenseToArchive(
              archiveImages,
              {
                company: resolvedCompany,
                driverName: finalDriver,
                nationalId: finalId,
                vehiclePlate: finalVehicle,
                trailerPlate: finalTrailer,
                truckCode: finalTruckCode,
              },
              true
            );
            if (savedId) {
              setSelectedSavedLicenseId(savedId);
            }
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : t('authScanFailed');
        setScanError(msg);
        onNotify('error', msg);
      } finally {
        scanInFlightRef.current = false;
        setIsScanning(false);
        setScanStatusLabel(null);
      }
    },
    [
      callExtractApi,
      company,
      driverName,
      findMatchedVehicle,
      isVisitorMode,
      licenseIdsWithPhotos,
      nationalId,
      onNotify,
      persistLicenseToArchive,
      refreshLocalPhotoIndex,
      savedLicenses,
      t,
      trailerPlate,
      truckCode,
      vehiclePlate,
    ]
  );

  const handleFilesSelected = useCallback(
    async (files: FileList | File[], appendMode = false) => {
      const fileArray = Array.from(files).filter(isSupportedImageFile);
      if (fileArray.length === 0) {
        onNotify('error', t('errBrandingInvalidImage'));
        return;
      }

      const slotsAvailable = appendMode
        ? Math.max(0, 3 - uploadedImages.length)
        : 3;
      const picked = fileArray.slice(0, Math.max(1, slotsAvailable));

      try {
        const compressedList = await Promise.all(
          picked.map(async (file, idx) => ({
            id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name || `license-${idx + 1}.jpg`,
            dataUrl: await compressLicenseImage(file),
          }))
        );

        const nextList = appendMode
          ? [...uploadedImages, ...compressedList].slice(0, 3)
          : compressedList;
        setUploadedImages(nextList);

        // When adding another photo, only scan the newly added photo(s) and merge with existing fields
        const imagesToScan = appendMode ? compressedList : nextList;
        void runLicenseExtraction(imagesToScan, appendMode, false, nextList);
      } catch (err) {
        const isDecodeErr =
          err instanceof Error && err.message === 'DECODE_FAILED';
        const msg = isDecodeErr ? t('errImageDecodeFailed') : t('authScanFailed');
        setScanError(msg);
        onNotify('error', msg);
      }
    },
    [onNotify, runLicenseExtraction, t, uploadedImages]
  );

  const handleRotateThumbnail = useCallback(
    async (imageId: string) => {
      if (isScanning) return;
      const target = uploadedImages.find((img) => img.id === imageId);
      if (!target) return;
      try {
        const rotatedUrl = await rotateDataUrl(target.dataUrl, 90);
        const rotatedItem = { ...target, dataUrl: rotatedUrl };
        const nextList = uploadedImages.map((img) =>
          img.id === imageId ? rotatedItem : img
        );
        setUploadedImages(nextList);
        if (cooldownSecondsLeft === 0) {
          // Only re-scan the single rotated thumbnail and merge with other cards
          void runLicenseExtraction(
            [rotatedItem],
            uploadedImages.length > 1,
            true,
            nextList
          );
        }
      } catch {
        onNotify('error', t('errImageDecodeFailed'));
      }
    },
    [
      cooldownSecondsLeft,
      isScanning,
      onNotify,
      runLicenseExtraction,
      t,
      uploadedImages,
    ]
  );

  // Allow Ctrl+V / Cmd+V direct image paste from WhatsApp Web or screenshots
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleFilesSelected(
          imageFiles,
          uploadedImages.length > 0 && uploadedImages.length < 3
        );
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilesSelected, uploadedImages.length]);

  const handleFleetPick = (vehicleId: string) => {
    setSelectedFleetId(vehicleId);
    const v = vehicles.find((item) => item.id === vehicleId);
    if (!v) return;
    setVehiclePlate(v.plate || v.code);
    setTrailerPlate(v.trailerPlate || '');
    setTruckCode(v.code);
    const upperCode = v.code.trim().toUpperCase();
    if (upperCode.startsWith('B')) {
      setCompany('bustan');
    } else if (upperCode.startsWith('M')) {
      setCompany('manasek');
    }
  };

  const applyDurationPreset = (preset: '7d' | '15d' | '1m' | '3m') => {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : todayDate;
    if (preset === '7d') setEndDate(addDaysToIsoDate(base, 7));
    else if (preset === '15d') setEndDate(addDaysToIsoDate(base, 15));
    else if (preset === '1m') setEndDate(addMonthsToIsoDate(base, 1));
    else if (preset === '3m') setEndDate(addMonthsToIsoDate(base, 3));
  };

  const handleResetForm = () => {
    setEditingId(null);
    setSelectedSavedLicenseId('');
    setDriverName('');
    setVehiclePlate('');
    setTrailerPlate('');
    setNationalId('');
    setTruckCode('');
    setSelectedFleetId('');
    setStartDate(todayDate);
    setEndDate(addMonthsToIsoDate(todayDate, 1));
    setUploadedImages([]);
    setScanError(null);
    setScanSuccessMsg(null);
  };

  const handleSave = (): boolean => {
    if (isVisitorMode) {
      onNotify('info', t('msgVisitorReadOnly'));
      return false;
    }
    const ok = onSaveAuthorization({
      ...(editingId ? { id: editingId } : {}),
      company,
      driverName,
      vehiclePlate,
      trailerPlate,
      startDate,
      endDate,
      nationalId,
      truckCode,
      showStamp,
    });
    if (ok) {
      if (driverName.trim()) {
        void persistLicenseToArchive(uploadedImages, undefined, true);
      }
      setEditingId(null);
    }
    return ok;
  };

  const handlePrint = () => {
    if (!driverName.trim() || !vehiclePlate.trim()) {
      onNotify('error', t('errAuthMissingFields'));
      return;
    }
    window.print();
  };

  const handleCopyAuthorizationText = () => {
    const companyArabic =
      company === 'bustan' ? 'شركة البستان' : 'شركة مناسك';
    const lines = [
      'السلام عليكم ورحمه الله وبركاته',
      'السيد مدير اداره هيئه ميناء الاسكندريه البحريه',
      'تحيه طيبه و بعد..',
      'نود من سيادتكم التكرم بالموافقه علي صدور تصريح',
      `لسياره رقم : ${vehiclePlate.trim() || '....................'}`,
      `مقطوره رقم : ${trailerPlate.trim() || '....................'}`,
      `اسم السائق : ${driverName.trim() || '........................................'}`,
      `و ذلك من ${formatTemplateSlashDate(startDate)} الي ${formatTemplateSlashDate(endDate)}`,
      `التابعه ل${companyArabic} و ذلك للعمل داخل الدائره الجمركيه`,
      'و لكم جزيل الشكر',
    ];
    onCopyText(lines.join('\n'));
  };

  const handleLoadFromHistory = (
    rec: DriverAuthorization,
    autoRenewMonth = false
  ) => {
    setEditingId(autoRenewMonth ? null : rec.id);
    setCompany(rec.company);
    setDriverName(rec.driverName);
    setVehiclePlate(rec.vehiclePlate);
    setTrailerPlate(rec.trailerPlate);
    setNationalId(rec.nationalId || '');
    setTruckCode(rec.truckCode || '');
    setShowStamp(rec.showStamp !== false);
    if (autoRenewMonth) {
      setStartDate(todayDate);
      setEndDate(addMonthsToIsoDate(todayDate, 1));
    } else {
      setStartDate(rec.startDate);
      setEndDate(rec.endDate);
    }
    const matched = findMatchedVehicle(rec.vehiclePlate, rec.trailerPlate);
    setSelectedFleetId(matched?.id || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadClearCard = useCallback(
    async (lic: SavedDriverLicense) => {
      setDownloadingCardId(lic.id);
      try {
        const localPhotos = await getLicensePhotosLocal(lic.id);
        const pngDataUrl = await renderDigitalLicenseCardPng(lic, localPhotos);
        if (!isVisitorMode) {
          const cardFps = await computeImageFingerprints(pngDataUrl, false);
          onUpsertSavedLicense({
            id: lic.id,
            company: lic.company,
            driverName: lic.driverName,
            nationalId: lic.nationalId,
            vehiclePlate: lic.vehiclePlate,
            trailerPlate: lic.trailerPlate,
            truckCode: lic.truckCode,
            photoFingerprints: cardFps,
            notes: lic.notes,
          });
        }
        const safeName = lic.driverName.replace(/[^\u0600-\u06FF\w-]+/g, '_');
        triggerDownloadDataUrl(pngDataUrl, `license_${safeName || lic.id}.png`);
        onNotify('success', t('msgClearCardDownloaded'));
      } catch {
        onNotify('error', t('authScanFailed'));
      } finally {
        setDownloadingCardId(null);
      }
    },
    [isVisitorMode, onNotify, onUpsertSavedLicense, t]
  );

  const handleOpenLicenseModal = useCallback(async (lic: SavedDriverLicense) => {
    setPreviewModal({
      license: lic,
      photos: [],
      cardPngUrl: '',
      loading: true,
    });
    try {
      const photos = await getLicensePhotosLocal(lic.id);
      const cardPngUrl = await renderDigitalLicenseCardPng(lic, photos);
      setPreviewModal({
        license: lic,
        photos,
        cardPngUrl,
        loading: false,
      });
    } catch {
      setPreviewModal((prev) => (prev ? { ...prev, loading: false } : null));
    }
  }, []);

  const filteredSavedLicenses = useMemo(() => {
    const q = savedLicenseSearch.trim().toLowerCase();
    return savedLicenses.filter((item) => {
      if (
        savedLicenseCompanyFilter !== 'all' &&
        item.company !== savedLicenseCompanyFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.driverName.toLowerCase().includes(q) ||
        item.vehiclePlate.toLowerCase().includes(q) ||
        item.trailerPlate.toLowerCase().includes(q) ||
        item.nationalId.toLowerCase().includes(q) ||
        (item.truckCode || '').toLowerCase().includes(q)
      );
    });
  }, [savedLicenses, savedLicenseCompanyFilter, savedLicenseSearch]);

  const filteredLog = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return authorizations.filter((item) => {
      if (logCompanyFilter !== 'all' && item.company !== logCompanyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.driverName.toLowerCase().includes(q) ||
        item.vehiclePlate.toLowerCase().includes(q) ||
        item.trailerPlate.toLowerCase().includes(q) ||
        (item.truckCode || '').toLowerCase().includes(q) ||
        (item.nationalId || '').toLowerCase().includes(q)
      );
    });
  }, [authorizations, logCompanyFilter, logSearch]);

  const sortedVehicles = useMemo(
    () => [...vehicles].sort((a, b) => a.code.localeCompare(b.code)),
    [vehicles]
  );

  const sortedSavedLicenses = useMemo(
    () =>
      [...savedLicenses].sort((a, b) =>
        a.driverName.localeCompare(b.driverName, 'ar')
      ),
    [savedLicenses]
  );

  const formattedStartSlash = formatTemplateSlashDate(startDate);
  const formattedEndSlash = formatTemplateSlashDate(endDate);
  const companyBodyLabel =
    company === 'bustan' ? 'شركة البستان' : 'شركة مناسك';

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="no-print rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <FileBadge2 className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t('authPageTitle')}
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t('authPageSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Company Segmented Selector */}
            <div
              className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
              role="group"
              aria-label={t('authCompanyLabel')}
            >
              <button
                type="button"
                onClick={() => setCompany('manasek')}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  company === 'manasek'
                    ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-950 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('authCompanyManasek')}
              </button>
              <button
                type="button"
                onClick={() => setCompany('bustan')}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  company === 'bustan'
                    ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-950 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('authCompanyBustan')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Left Controls + Scanner | Right Live A4 Letter Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Controls Column */}
        <section className="no-print xl:col-span-5 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {/* AI License Uploader */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ScanLine className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{t('authUploadTitle')}</span>
              </div>
              {uploadedImages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadedImages([]);
                    setScanError(null);
                    setScanSuccessMsg(null);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 whitespace-nowrap"
                >
                  {t('authClearPhotos')}
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  const shouldAppend =
                    uploadedImages.length > 0 && uploadedImages.length < 3;
                  void handleFilesSelected(e.dataTransfer.files, shouldAppend);
                }
              }}
              className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                  : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-950/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    const shouldAppend =
                      uploadedImages.length > 0 && uploadedImages.length < 3;
                    void handleFilesSelected(files, shouldAppend);
                  }
                  e.target.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    const shouldAppend =
                      uploadedImages.length > 0 && uploadedImages.length < 3;
                    void handleFilesSelected(files, shouldAppend);
                  }
                  e.target.value = '';
                }}
              />

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {t('authUploadHint')}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {isScanning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {uploadedImages.length > 0 && uploadedImages.length < 3
                      ? t('authAddAnotherPhoto')
                      : t('authChoosePhotoBtn')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{t('authCameraBtn')}</span>
                </button>

                {uploadedImages.length > 0 && (
                  <button
                    type="button"
                    disabled={isScanning || cooldownSecondsLeft > 0}
                    onClick={() =>
                      void runLicenseExtraction(
                        uploadedImages,
                        false,
                        true,
                        uploadedImages
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {cooldownSecondsLeft > 0
                        ? `${t('authRescanBtn')} (${cooldownSecondsLeft}s)`
                        : t('authRescanBtn')}
                    </span>
                  </button>
                )}
              </div>

              {/* Uploaded Photo Thumbnails */}
              {uploadedImages.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {uploadedImages.map((img) => (
                    <div
                      key={img.id}
                      className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => void handleRotateThumbnail(img.id)}
                        title={t('authRotateBtn')}
                        aria-label={t('authRotateBtn')}
                        className="absolute start-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white transition-colors hover:bg-blue-600 disabled:opacity-50"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedImages((prev) =>
                            prev.filter((item) => item.id !== img.id)
                          )
                        }
                        aria-label={t('delete')}
                        className="absolute end-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/75 text-white transition-opacity hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isScanning && (
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 text-xs font-semibold text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>{scanStatusLabel || t('authScanningProgress')}</span>
              </div>
            )}

            {scanSuccessMsg && !isScanning && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{scanSuccessMsg}</span>
              </div>
            )}

            {scanError && !isScanning && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}
          </div>

          <hr className="border-slate-200/80 dark:border-slate-800" />

          {/* Quick Picks: Saved Licenses Archive + Registered Fleet */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <FolderArchive className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{t('authSavedLicensesQuickPick')}</span>
              </label>
              <select
                value={selectedSavedLicenseId}
                onChange={(e) => {
                  const lic = savedLicenses.find(
                    (item) => item.id === e.target.value
                  );
                  if (lic) {
                    void applySavedLicenseRecord(lic, true);
                  } else {
                    setSelectedSavedLicenseId('');
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition-colors focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">
                  {t('authSavedLicensesQuickPickPlaceholder')}
                </option>
                {sortedSavedLicenses.map((lic) => (
                  <option key={lic.id} value={lic.id}>
                    {lic.driverName}
                    {lic.vehiclePlate ? ` — ${lic.vehiclePlate}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Truck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{t('authFleetQuickPick')}</span>
              </label>
              <select
                value={selectedFleetId}
                onChange={(e) => handleFleetPick(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition-colors focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">{t('authFleetQuickPickPlaceholder')}</option>
                {sortedVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.plate}
                    {v.trailerPlate ? ` (${v.trailerPlate})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Core Form Fields */}
          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t('authDriverNameLabel')} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                list="auth-driver-suggestions"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={t('authDriverNamePlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <datalist id="auth-driver-suggestions">
                {driverSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t('authVehiclePlateLabel')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder={t('authVehiclePlatePlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t('authTrailerPlateLabel')}
                </label>
                <input
                  type="text"
                  value={trailerPlate}
                  onChange={(e) => setTrailerPlate(e.target.value)}
                  placeholder={t('authTrailerPlatePlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <IdCard className="h-3.5 w-3.5 text-slate-400" />
                <span>{t('authNationalIdLabel')}</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder={t('authNationalIdPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs font-semibold tabular-nums text-slate-900 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {/* Authorization Date Range */}
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <CalendarDays className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{t('authPeriodTitle')}</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['7d', t('authPreset7d')],
                      ['15d', t('authPreset15d')],
                      ['1m', t('authPreset1m')],
                      ['3m', t('authPreset3m')],
                    ] as const
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyDurationPreset(preset)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-blue-300 whitespace-nowrap"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {t('authStartDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    {t('authEndDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold tabular-nums text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Stamp Option */}
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
              <span>{t('authShowStampLabel')}</span>
              <input
                type="checkbox"
                checked={showStamp}
                onChange={(e) => setShowStamp(e.target.checked)}
                className="h-4 w-4 rounded accent-blue-600"
              />
            </label>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-700 whitespace-nowrap"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>{t('authPrintBtn')}</span>
            </button>

            {!isVisitorMode && (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Save className="h-4 w-4 shrink-0" />
                  <span>{editingId ? t('authUpdateBtn') : t('authSaveBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void persistLicenseToArchive(uploadedImages, undefined, false)
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap"
                >
                  <BookmarkPlus className="h-4 w-4 shrink-0" />
                  <span>{t('authSaveLicenseBtn')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCopyAuthorizationText}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <ClipboardCopy className="h-4 w-4 shrink-0" />
              <span>{t('authCopyTextBtn')}</span>
            </button>

            {(driverName || vehiclePlate || trailerPlate || nationalId || editingId) && (
              <button
                type="button"
                onClick={handleResetForm}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {t('clearForm')}
              </button>
            )}
          </div>
        </section>

        {/* Live Official A4 Letter Preview Column */}
        <section className="xl:col-span-7">
          <div className="no-print mb-2 flex items-center justify-between px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('authLivePreviewLabel')}</span>
            <span>
              {company === 'manasek'
                ? t('authCompanyManasek')
                : t('authCompanyBustan')}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 print:border-0 print:p-0 print:shadow-none">
            <div
              dir="rtl"
              className="authorization-print-sheet mx-auto flex min-h-[540px] w-full max-w-[780px] flex-col justify-between bg-white px-6 py-10 text-slate-950 sm:px-14 sm:py-14"
              style={{
                fontFamily:
                  '"Times New Roman", "Traditional Arabic", "Simplified Arabic", "Cairo", serif',
              }}
            >
              {/* Centered Official Body matching Manasek & Bustan exact wording */}
              <div className="space-y-2.5 text-center text-[19px] leading-[1.95] text-black sm:text-[22px]">
                <p>السلام عليكم ورحمه الله وبركاته</p>
                <p>السيد مدير اداره هيئه ميناء الاسكندريه البحريه</p>
                <p>تحيه طيبه و بعد..</p>
                <p>نود من سيادتكم التكرم بالموافقه علي صدور تصريح</p>
                <p>
                  لسياره رقم :{' '}
                  <span className="font-semibold">
                    {vehiclePlate.trim() || '....................'}
                  </span>
                </p>
                <p>
                  مقطوره رقم :{' '}
                  <span className="font-semibold">
                    {trailerPlate.trim() || '....................'}
                  </span>
                </p>
                <p>
                  اسم السائق :{' '}
                  <span className="font-semibold">
                    {driverName.trim() || '........................................'}
                  </span>
                </p>
                <p>
                  و ذلك من{' '}
                  <span dir="ltr" className="inline-block font-normal">
                    {formattedStartSlash}
                  </span>{' '}
                  الي{' '}
                  <span dir="ltr" className="inline-block font-normal">
                    {formattedEndSlash}
                  </span>
                </p>
                <p>
                  التابعه ل{companyBodyLabel} و ذلك للعمل داخل الدائره الجمركيه
                </p>
              </div>

              {/* Left-Aligned Closing & Official Rectangular Blue Stamp */}
              <div className="mt-10 flex flex-col items-end pl-2 sm:pl-6">
                <div className="w-fit text-center">
                  <p className="mb-5 text-[19px] text-black sm:text-[21px]">
                    و لكم جزيل الشكر
                  </p>

                  {showStamp && (
                    <div className="mt-2 select-none">
                      {company === 'manasek' ? (
                        <div
                          className="inline-flex min-w-[205px] flex-col items-center justify-center border-[2.5px] border-[#1d4ed8] px-5 py-2 text-[#1d4ed8]"
                          style={{
                            fontFamily: '"Cairo", "Tahoma", sans-serif',
                            boxShadow: 'inset 0 0 0 1px rgba(29, 78, 216, 0.25)',
                          }}
                        >
                          <span className="text-[20px] font-extrabold leading-tight tracking-tight">
                            شركة مناسك
                          </span>
                          <span className="mt-0.5 text-[14px] font-extrabold leading-tight">
                            للإستيراد والتصدير
                          </span>
                        </div>
                      ) : (
                        <div
                          className="inline-flex min-w-[205px] items-center justify-center border-[2.5px] border-[#1d4ed8] px-5 py-2.5 text-[#1d4ed8]"
                          style={{
                            fontFamily: '"Cairo", "Tahoma", sans-serif',
                            boxShadow: 'inset 0 0 0 1px rgba(29, 78, 216, 0.25)',
                          }}
                        >
                          <span className="text-[20px] font-extrabold leading-tight tracking-tight">
                            البستان للمطاحن
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Saved Driver Licenses Vault (Always Readable + Instant Auto-Match) */}
      <section className="no-print rounded-2xl border border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FolderArchive className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t('authSavedLicensesTitle')} ({filteredSavedLicenses.length})
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('authSavedLicensesSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ['all', t('allTypes')],
                  ['manasek', t('authCompanyManasek')],
                  ['bustan', t('authCompanyBustan')],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSavedLicenseCompanyFilter(val)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    savedLicenseCompanyFilter === val
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={savedLicenseSearch}
                onChange={(e) => setSavedLicenseSearch(e.target.value)}
                placeholder={t('authSavedLicensesSearchPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3 ps-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {filteredSavedLicenses.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <FolderArchive className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
              {t('authSavedLicensesEmpty')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('authSavedLicensesEmptyHint')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 p-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredSavedLicenses.map((lic) => {
              const hasLocalPhotos = licenseIdsWithPhotos.has(lic.id);
              const isRenderingCard = downloadingCardId === lic.id;

              return (
                <div
                  key={lic.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 transition-colors hover:border-blue-300/80 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                          {lic.driverName}
                        </h4>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span>
                            {lic.company === 'bustan'
                              ? t('authCompanyBustan')
                              : t('authCompanyManasek')}
                          </span>
                          {lic.truckCode && (
                            <span className="font-mono text-blue-600 dark:text-blue-400">
                              · {lic.truckCode}
                            </span>
                          )}
                        </div>
                      </div>

                      {!isVisitorMode && (
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteSavedLicense(lic, () => {
                              void deleteLicensePhotosLocal(lic.id).then(() =>
                                refreshLocalPhotoIndex()
                              );
                            })
                          }
                          aria-label={t('delete')}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                      <div>
                        <div className="text-[10px] font-semibold text-slate-400">
                          {t('authVehiclePlateLabel')}
                        </div>
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {lic.vehiclePlate || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold text-slate-400">
                          {t('authTrailerPlateLabel')}
                        </div>
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {lic.trailerPlate || '—'}
                        </div>
                      </div>
                      {lic.nationalId && (
                        <div className="col-span-2 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                          <span className="text-[10px] font-semibold text-slate-400">
                            {t('authNationalIdLabel')}:{' '}
                          </span>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {lic.nationalId}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <ImageIcon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          hasLocalPhotos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      />
                      <span
                        className={
                          hasLocalPhotos
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {hasLocalPhotos
                          ? t('authPhotosStoredLocal')
                          : t('authDataSyncedCloud')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        void applySavedLicenseRecord(lic, true);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('authUseLicenseBtn')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isRenderingCard}
                      onClick={() => void handleDownloadClearCard(lic)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 whitespace-nowrap"
                    >
                      {isRenderingCard ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <Download className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{t('authDownloadClearCardBtn')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenLicenseModal(lic)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('authViewPhotosBtn')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Authorizations Registry */}
      <section className="no-print rounded-2xl border border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200/80 p-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t('authHistoryTitle')} ({filteredLog.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('authHistorySubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ['all', t('allTypes')],
                  ['manasek', t('authCompanyManasek')],
                  ['bustan', t('authCompanyBustan')],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLogCompanyFilter(val)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    logCompanyFilter === val
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder={t('authHistorySearchPlaceholder')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3 ps-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {filteredLog.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <FileBadge2 className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
              {t('authHistoryEmpty')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('authHistoryEmptyHint')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-4 py-3 text-start font-bold">
                    {t('authCompanyLabel')}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {t('authDriverNameLabel')}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {t('authVehiclePlateLabel')}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {t('authTrailerPlateLabel')}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {t('authPeriodTitle')}
                  </th>
                  <th className="px-4 py-3 text-start font-bold">
                    {t('status')}
                  </th>
                  <th className="px-4 py-3 text-end font-bold">
                    {t('actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredLog.map((rec) => {
                  const daysLeft = getDateDiffDays(todayDate, rec.endDate);
                  const isExpired = daysLeft !== null && daysLeft < 0;
                  const isSoon =
                    daysLeft !== null && daysLeft >= 0 && daysLeft <= 3;

                  return (
                    <tr
                      key={rec.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                    >
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {rec.company === 'bustan'
                          ? t('authCompanyBustan')
                          : t('authCompanyManasek')}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        <div>{rec.driverName}</div>
                        {rec.nationalId && (
                          <div className="font-mono text-[11px] font-medium text-slate-400 tabular-nums">
                            {rec.nationalId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {rec.vehiclePlate}
                        {rec.truckCode && (
                          <span className="ms-1.5 font-mono text-[11px] text-slate-400">
                            · {rec.truckCode}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {rec.trailerPlate || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatTemplateSlashDate(rec.startDate)} ←{' '}
                        {formatTemplateSlashDate(rec.endDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {isExpired ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>{t('authStatusExpired')}</span>
                          </span>
                        ) : isSoon ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5" />
                            <span>{t('authStatusExpiringSoon')}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{t('authStatusActive')}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLoadFromHistory(rec, false)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {t('authLoadPreviewBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLoadFromHistory(rec, true)}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                          >
                            {t('authRenewMonthBtn')}
                          </button>
                          {!isVisitorMode && (
                            <button
                              type="button"
                              onClick={() => onDeleteAuthorization(rec)}
                              aria-label={t('delete')}
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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

      {/* Saved License Clear Card & Original Photos Lightbox Modal */}
      {previewModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {t('authLicenseModalTitle')} — {previewModal.license.driverName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {previewModal.license.vehiclePlate}
                  {previewModal.license.trailerPlate
                    ? ` · ${previewModal.license.trailerPlate}`
                    : ''}
                  {previewModal.license.nationalId
                    ? ` · ${previewModal.license.nationalId}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {previewModal.loading ? (
              <div className="flex items-center justify-center py-14">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                {previewModal.cardPngUrl && (
                  <div className="space-y-2.5">
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                      <img
                        src={previewModal.cardPngUrl}
                        alt={previewModal.license.driverName}
                        className="h-auto w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const safeName =
                            previewModal.license.driverName.replace(
                              /[^\u0600-\u06FF\w-]+/g,
                              '_'
                            );
                          triggerDownloadDataUrl(
                            previewModal.cardPngUrl,
                            `license_${safeName || previewModal.license.id}.png`
                          );
                          onNotify('success', t('msgClearCardDownloaded'));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                      >
                        <Download className="h-4 w-4" />
                        <span>{t('authDownloadClearCardBtn')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void applySavedLicenseRecord(
                            previewModal.license,
                            true
                          );
                          setPreviewModal(null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t('authUseLicenseBtn')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {previewModal.photos.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {previewModal.photos.map((photo, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.name}
                          className="max-h-64 w-full rounded-lg object-contain bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownloadDataUrl(
                              photo.dataUrl,
                              photo.name || `license_${idx + 1}.jpg`
                            )
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {t('authLicenseModalDownloadOriginal')} ({idx + 1})
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    {t('authLicenseModalNoLocalPhotos')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
