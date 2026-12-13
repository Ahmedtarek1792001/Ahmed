import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Globe,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Wrench,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { TranslationKey } from '../i18n/translations';
import { LogisticsRouteBackdrop } from './LogisticsRouteBackdrop';
import { BrandLogo } from './BrandLogo';
import { getUserDisplayName, getUserEmail } from '../lib/userProfile';

interface MaintenanceViewProps {
  lang: Language;
  setLang: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  t: (key: TranslationKey) => string;
  message: string;
  user: User | null;
  isCheckingAuth?: boolean;
  previewMaintenance: boolean;
  isSigningIn: boolean;
  onExitPreview: () => void;
  onAdminSignIn: () => void;
  onSignOut: () => void;
  onRefreshCheck: () => void;
  brandTitle?: string;
  managedByName?: string;
  logoDataUrl?: string;
}

function formatCairoClock(now: Date, lang: Language): { dateStr: string; timeStr: string } {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  const dateStr = new Intl.DateTimeFormat(locale, {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat(locale, {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  return { dateStr, timeStr };
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  lang,
  setLang,
  theme,
  toggleTheme,
  t,
  message,
  user,
  isCheckingAuth = false,
  previewMaintenance,
  isSigningIn,
  onExitPreview,
  onAdminSignIn,
  onSignOut,
  onRefreshCheck,
  brandTitle,
  managedByName,
  logoDataUrl,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const resolvedBrandTitle = brandTitle?.trim() || t('brandTitle');
  const resolvedManagedByName = managedByName?.trim() || t('managedByName');
  const userDisplayName = getUserDisplayName(user, t('userFallbackName'));
  const userEmail = getUserEmail(user);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const { dateStr, timeStr } = formatCairoClock(now, lang);
  const displayMessage = message.trim() || t('maintenanceScreenDefaultDesc');

  const whatsappSupportUrl = `https://wa.me/201014017684?text=${encodeURIComponent(
    t('whatsappSupportPrefill')
  )}`;

  const handleRefresh = () => {
    setIsRefreshing(true);
    onRefreshCheck();
    window.setTimeout(() => setIsRefreshing(false), 600);
  };

  return (
    <div className="relative min-h-screen bg-[#020617] text-slate-100 flex flex-col overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#020617]">
        <LogisticsRouteBackdrop className="h-full w-full" />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 border-b border-white/10 bg-slate-950/55 backdrop-blur-md px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo
              logoDataUrl={logoDataUrl}
              alt={resolvedBrandTitle}
              className="h-7 w-7 shrink-0"
              roundedClassName="rounded-lg"
            />
            <span className="truncate text-sm font-semibold text-white whitespace-nowrap">
              {resolvedBrandTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {previewMaintenance && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-500 whitespace-nowrap shrink-0"
              >
                {t('exitMaintenancePreview')}
              </button>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={toggleTheme}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 transition-colors hover:bg-white/20 shrink-0"
              aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-blue-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <Globe className="h-3.5 w-3.5 text-slate-300" />
              <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Maintenance Card */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-[480px] overflow-hidden rounded-2xl border border-white/15 bg-slate-950/85 shadow-[0_32px_80px_-16px_rgba(0,0,0,0.9)] backdrop-blur-2xl">
          <div className="p-7 sm:p-9 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shadow-lg shadow-amber-950/30">
              <Wrench className="h-7 w-7" />
            </div>

            <div className="mt-4 text-xs font-semibold text-amber-300">
              {t('maintenanceScreenTag')}
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
              {t('maintenanceScreenTitle')}
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {displayMessage}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-slate-400 tabular-nums">
              <span>{dateStr}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-amber-300">{timeStr}</span>
              <span>{t('authTimeSuffix')}</span>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex flex-1 min-h-[42px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{t('maintenanceCheckAgainBtn')}</span>
              </button>

              <a
                href={whatsappSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/20 whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{t('whatsappSupportBtn')}</span>
              </a>
            </div>

            {/* Quiet Owner Bypass / Member Status Strip */}
            <div className="mt-7 border-t border-white/10 pt-5">
              {isCheckingAuth ? (
                <div className="inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400 shrink-0" />
                  <span>{t('checkingAccess')}</span>
                </div>
              ) : user && !previewMaintenance ? (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-400">{t('maintenanceSignedInBlockedNote')}</p>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-start">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        {userDisplayName}
                      </div>
                      {userEmail && (
                        <div className="truncate text-[11px] text-slate-400" dir="ltr">
                          {userEmail}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>{t('signOut')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={previewMaintenance ? onExitPreview : onAdminSignIn}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white disabled:opacity-60 whitespace-nowrap"
                >
                  {isSigningIn ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                  )}
                  <span>
                    {previewMaintenance
                      ? t('exitMaintenancePreview')
                      : t('maintenanceAdminSignInBtn')}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-slate-950/55 px-4 py-3 text-center text-xs text-slate-400 backdrop-blur-md sm:px-6">
        {t('managedByLabel')}{' '}
        <span className="font-semibold text-slate-200">
          {resolvedManagedByName}
        </span>
      </footer>
    </div>
  );
};
