import React, { useEffect, useState } from 'react';
import { Eye, Loader2, Power, ShieldAlert, Wrench, X } from 'lucide-react';
import { Language } from '../types/fleet';
import { TranslationKey } from '../i18n/translations';
import { MaintenanceConfig } from '../lib/fleetFirestore';

interface MaintenanceControlModalProps {
  isOpen: boolean;
  lang: Language;
  t: (key: TranslationKey) => string;
  config: MaintenanceConfig;
  isSaving: boolean;
  onClose: () => void;
  onSaveToggle: (enabled: boolean, message: string) => Promise<void>;
  onPreviewMaintenance: () => void;
}

export const MaintenanceControlModal: React.FC<MaintenanceControlModalProps> = ({
  isOpen,
  t,
  config,
  isSaving,
  onClose,
  onSaveToggle,
  onPreviewMaintenance,
}) => {
  const [messageDraft, setMessageDraft] = useState(config.message);

  useEffect(() => {
    if (isOpen) {
      setMessageDraft(config.message);
    }
  }, [isOpen, config.message]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="maintenance-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Wrench
              className={`h-5 w-5 ${
                config.enabled
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-blue-600 dark:text-blue-400'
              }`}
            />
            <h3
              id="maintenance-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {t('maintenanceModalTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {t('maintenanceModalDesc')}
          </p>

          <div
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              config.enabled
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              {config.enabled
                ? t('maintenanceStatusActive')
                : t('maintenanceStatusLive')}
            </span>
          </div>

          <div>
            <label
              htmlFor="maintenance-custom-message"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('maintenanceMessageLabel')}
            </label>
            <textarea
              id="maintenance-custom-message"
              rows={3}
              maxLength={240}
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              placeholder={t('maintenanceMessagePlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/80 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void onSaveToggle(!config.enabled, messageDraft)}
              className={`inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap ${
                config.enabled
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              ) : (
                <Power className="h-4 w-4 shrink-0" />
              )}
              <span>
                {config.enabled
                  ? t('maintenanceDisableBtn')
                  : t('maintenanceEnableBtn')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onPreviewMaintenance();
              }}
              className="inline-flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>{t('maintenancePreviewBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
