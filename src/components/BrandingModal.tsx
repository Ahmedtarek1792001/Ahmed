import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { TranslationKey } from '../i18n/translations';
import { BrandingConfig } from '../lib/fleetFirestore';
import { BrandLogo, isSafeLogoDataUrl } from './BrandLogo';

interface BrandingModalProps {
  isOpen: boolean;
  lang: Language;
  t: (key: TranslationKey) => string;
  config: BrandingConfig;
  isSaving: boolean;
  onClose: () => void;
  onSave: (
    next: {
      companyName: string;
      companySubtitle: string;
      managedByName: string;
      logoDataUrl: string;
    },
    isReset?: boolean
  ) => Promise<void>;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

async function resizeLogoFileToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('INVALID_TYPE');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('LOAD_FAILED'));
      el.src = objectUrl;
    });

    const maxDim = 192;
    const width = Math.max(1, img.naturalWidth || img.width);
    const height = Math.max(1, img.naturalHeight || img.height);
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const candidates: string[] = [];
    if (file.type === 'image/png') {
      candidates.push(canvas.toDataURL('image/png'));
    }
    candidates.push(canvas.toDataURL('image/webp', 0.86));
    candidates.push(canvas.toDataURL('image/webp', 0.72));
    candidates.push(canvas.toDataURL('image/jpeg', 0.82));

    for (const candidate of candidates) {
      if (isSafeLogoDataUrl(candidate) && candidate.length <= 75000) {
        return candidate;
      }
    }

    throw new Error('TOO_LARGE');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const BrandingModal: React.FC<BrandingModalProps> = ({
  isOpen,
  lang,
  t,
  config,
  isSaving,
  onClose,
  onSave,
}) => {
  const [companyName, setCompanyName] = useState(config.companyName);
  const [companySubtitle, setCompanySubtitle] = useState(config.companySubtitle);
  const [managedByName, setManagedByName] = useState(config.managedByName);
  const [logoDataUrl, setLogoDataUrl] = useState(config.logoDataUrl);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setCompanyName(config.companyName);
      setCompanySubtitle(config.companySubtitle);
      setManagedByName(config.managedByName);
      setLogoDataUrl(config.logoDataUrl);
      setUploadError(null);
    }
  }, [
    isOpen,
    config.companyName,
    config.companySubtitle,
    config.managedByName,
    config.logoDataUrl,
  ]);

  if (!isOpen) return null;

  const previewTitle = companyName.trim() || t('brandTitle');
  const previewSubtitle = companySubtitle.trim() || t('authCommandSubtitle');
  const previewManager = managedByName.trim() || t('managedByName');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setIsProcessingLogo(true);
    try {
      const encoded = await resizeLogoFileToDataUrl(file);
      setLogoDataUrl(encoded);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'TOO_LARGE') {
        setUploadError(t('errBrandingImageTooLarge'));
      } else {
        setUploadError(t('errBrandingInvalidImage'));
      }
    } finally {
      setIsProcessingLogo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="branding-modal-title"
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <h2
              id="branding-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {t('brandingModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('closeModal')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSave(
              {
                companyName: companyName.trim(),
                companySubtitle: companySubtitle.trim(),
                managedByName: managedByName.trim(),
                logoDataUrl,
              },
              false
            );
          }}
          className="p-5 space-y-5"
        >
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {t('brandingModalDesc')}
          </p>

          {/* Live Brand Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white dark:border-slate-700">
            <div className="mb-2.5 text-[11px] font-semibold text-slate-400">
              {t('brandingLivePreviewLabel')}
            </div>
            <div className="flex items-center gap-3.5">
              <div className="shrink-0 rounded-xl bg-white/5 p-1 ring-1 ring-white/15">
                <BrandLogo
                  logoDataUrl={logoDataUrl}
                  alt={previewTitle}
                  className="h-12 w-12"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-white">
                  {previewTitle}
                </div>
                <div className="truncate text-xs text-slate-300">
                  {previewSubtitle}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-400">
                  {t('managedByLabel')}{' '}
                  <span className="font-semibold text-slate-200">
                    {previewManager}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Logo Upload / Remove */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {t('brandingLogoLabel')}
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isProcessingLogo || isSaving}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950 whitespace-nowrap"
              >
                {isProcessingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{t('brandingUploadLogoBtn')}</span>
              </button>

              {isSafeLogoDataUrl(logoDataUrl) && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setLogoDataUrl('');
                    setUploadError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('brandingRemoveLogoBtn')}</span>
                </button>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('brandingLogoHint')}
            </p>
            {uploadError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300">
                {uploadError}
              </div>
            )}
          </div>

          {/* Company Name */}
          <div>
            <label
              htmlFor="branding-company-name"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {t('brandingCompanyNameLabel')}
            </label>
            <input
              id="branding-company-name"
              type="text"
              maxLength={80}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={t('brandingCompanyNamePlaceholder')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Company Subtitle */}
          <div>
            <label
              htmlFor="branding-subtitle"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {t('brandingSubtitleLabel')}
            </label>
            <input
              id="branding-subtitle"
              type="text"
              maxLength={100}
              value={companySubtitle}
              onChange={(e) => setCompanySubtitle(e.target.value)}
              placeholder={t('brandingSubtitlePlaceholder')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Manager Name */}
          <div>
            <label
              htmlFor="branding-manager"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {t('brandingManagerLabel')}
            </label>
            <input
              id="branding-manager"
              type="text"
              maxLength={80}
              value={managedByName}
              onChange={(e) => setManagedByName(e.target.value)}
              placeholder={t('brandingManagerPlaceholder')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setCompanyName('');
                setCompanySubtitle('');
                setManagedByName('');
                setLogoDataUrl('');
                setUploadError(null);
                void onSave(
                  {
                    companyName: '',
                    companySubtitle: '',
                    managedByName: '',
                    logoDataUrl: '',
                  },
                  true
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('brandingResetDefaultBtn')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                {t('cancel')}
              </button>

              <button
                type="submit"
                disabled={isSaving || isProcessingLogo}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {isSaving ? t('brandingSaving') : t('brandingSaveBtn')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
