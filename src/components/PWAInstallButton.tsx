import React, { useState } from 'react';
import { Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { Language } from '../types/fleet';
import { getTranslation } from '../i18n/translations';
import { PWAEnvironmentState } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  pwa: PWAEnvironmentState;
  variant?: 'header' | 'sidebar' | 'auth' | 'auth-card';
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  pwa,
  variant = 'header',
  compact = false,
}) => {
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install prompt when already running in standalone installed mode
  if (pwa.isInstalled) {
    return null;
  }

  // In the compact top header, only show when direct Chromium install or iOS guidance is active
  if (variant === 'header' && !pwa.isInstallable && !pwa.isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (pwa.isInstallable) {
      await pwa.install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'sidebar'
      ? `flex w-full items-center ${compact ? 'justify-center px-2' : 'gap-2.5 px-2.5'} rounded-lg py-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/15`
      : variant === 'auth'
        ? 'group inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-400/35 bg-blue-500/20 px-2.5 py-1 text-[11px] font-semibold text-blue-200 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-blue-300/55 hover:bg-blue-500/30 hover:text-white hover:shadow-[0_6px_16px_-4px_rgba(59,130,246,0.45)] active:translate-y-0 active:scale-[0.97]'
        : variant === 'auth-card'
          ? 'group inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:border-blue-300/55 dark:hover:bg-blue-500/25 dark:hover:text-white'
          : 'inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 shadow-2xs transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 whitespace-nowrap shrink-0';

  const standaloneUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={compact ? t('pwaInstallBtn') : undefined}
        className={buttonClass}
      >
        {variant === 'sidebar' ? (
          <Smartphone className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        ) : (
          <Download className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5" />
        )}
        {!compact && <span className="truncate">{t('pwaInstallBtn')}</span>}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <Smartphone className="h-4.5 w-4.5" />
                </span>
                <h3
                  id="pwa-install-guide-title"
                  className="text-base font-extrabold text-slate-900 dark:text-slate-100"
                >
                  {t('pwaGuideTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={t('cancel')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pwa.isIOS ? (
              <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t('pwaGuideIosDesc')}
                </p>
                <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs font-medium dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="flex items-center gap-2">
                    <Share className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span>{t('pwaGuideIosStep1')}</span>
                  </p>
                  <p>{t('pwaGuideIosStep2')}</p>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {t('pwaGuideBrowserDesc')}
                </p>
                <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs font-medium leading-relaxed dark:border-slate-800 dark:bg-slate-800/50">
                  <p>{t('pwaGuideBrowserStep1')}</p>
                  <p>{t('pwaGuideBrowserStep2')}</p>
                </div>
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('pwaOpenStandaloneTab')}</span>
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
