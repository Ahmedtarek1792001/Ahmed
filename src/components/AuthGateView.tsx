import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  XCircle,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { TranslationKey } from '../i18n/translations';
import { PWAEnvironmentState } from '../hooks/usePWAInstall';
import { LiveFleetCanvasBackdrop } from './LiveFleetCanvasBackdrop';
import { parseVisitorCredentialsFromText } from '../lib/visitorAuth';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import { getUserDisplayName, getUserEmail, getUserUid } from '../lib/userProfile';

interface PendingInvite {
  workspaceId: string;
  ownerId: string;
}

interface AuthGateViewProps {
  lang: Language;
  setLang: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  t: (key: TranslationKey) => string;
  user: User | null;
  previewLogin: boolean;
  exitLoginPreview: () => void;
  isCheckingGateAccess: boolean;
  pendingInvite: PendingInvite | null;
  authGateLocked: boolean;
  rejectedNotice: boolean;
  inactivityLocked: boolean;
  inviteBlockedNotice: boolean;
  isSigningIn: boolean;
  isRefreshingStatus: boolean;
  pwa: PWAEnvironmentState;
  onSignIn: (sharedDevice: boolean) => void;
  onSignOut: () => void;
  onSendEmailLink?: (email: string) => Promise<boolean>;
  isSendingEmailLink?: boolean;
  sentMagicLinkEmail?: string | null;
  emailLinkError?: string | null;
  onResetEmailLink?: () => void;
  awaitingEmailLinkConfirm?: boolean;
  isCompletingEmailLink?: boolean;
  onConfirmEmailLink?: (email: string) => Promise<boolean>;
  onCancelEmailLinkConfirm?: () => void;
  onCopyUid: (uid: string) => void;
  onCopyPageUrl: () => void;
  onApplyPreLoginInvite?: (rawInput: string) => boolean;
  onClearPreLoginInvite: () => void;
  onJoinByCodeOrLink: (rawInput: string) => Promise<void>;
  onRefreshPendingStatus: () => Promise<void>;
  onCancelPendingInvite: () => Promise<void>;
  onVisitorSignIn?: (username: string, password: string) => Promise<boolean>;
  isVisitorSigningIn?: boolean;
  visitorError?: string | null;
  brandTitle?: string;
  brandSubtitle?: string;
  managedByName?: string;
  logoDataUrl?: string;
  onBackToHome?: () => void;
}

const GoogleMark: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

function formatCairoClock(
  now: Date,
  lang: Language
): { dateStr: string; timeStr: string } {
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

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  lang,
  setLang,
  theme,
  toggleTheme,
  t,
  user,
  previewLogin,
  exitLoginPreview,
  isCheckingGateAccess,
  pendingInvite,
  authGateLocked,
  rejectedNotice,
  inactivityLocked,
  inviteBlockedNotice,
  isSigningIn,
  isRefreshingStatus,
  pwa,
  onSignIn,
  onSignOut,
  onSendEmailLink,
  isSendingEmailLink = false,
  sentMagicLinkEmail = null,
  emailLinkError = null,
  onResetEmailLink,
  awaitingEmailLinkConfirm = false,
  isCompletingEmailLink = false,
  onConfirmEmailLink,
  onCancelEmailLinkConfirm,
  onCopyUid,
  onCopyPageUrl,
  onApplyPreLoginInvite,
  onClearPreLoginInvite,
  onJoinByCodeOrLink,
  onRefreshPendingStatus,
  onCancelPendingInvite,
  onVisitorSignIn,
  isVisitorSigningIn = false,
  visitorError = null,
  brandTitle,
  brandSubtitle,
  managedByName,
  logoDataUrl,
  onBackToHome,
}) => {
  const resolvedBrandTitle = brandTitle?.trim() || t('brandTitle');
  const resolvedBrandSubtitle =
    brandSubtitle?.trim() || t('authCommandSubtitle');
  const resolvedManagedByName = managedByName?.trim() || t('managedByName');

  const [authTab, setAuthTab] = useState<'work' | 'visitor'>('work');
  const [magicEmail, setMagicEmail] = useState('');
  const [confirmLinkEmail, setConfirmLinkEmail] = useState('');
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [preLoginInviteInput, setPreLoginInviteInput] = useState('');
  const [gateJoinCode, setGateJoinCode] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [visitorUser, setVisitorUser] = useState('');
  const [visitorPass, setVisitorPass] = useState('');
  const [showVisitorPass, setShowVisitorPass] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<{
    type: 'success' | 'info';
    text: string;
  } | null>(null);

  const showPasteToast = (type: 'success' | 'info', text: string) => {
    setPasteFeedback({ type, text });
    window.setTimeout(() => {
      setPasteFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  const applyParsedCredentials = (rawText: string): boolean => {
    const parsed = parseVisitorCredentialsFromText(rawText);
    if (!parsed || (!parsed.username && !parsed.password)) {
      return false;
    }
    if (parsed.username) setVisitorUser(parsed.username);
    if (parsed.password) setVisitorPass(parsed.password);
    if (parsed.username && parsed.password) {
      showPasteToast('success', t('pasteCredentialsSuccess'));
    }
    return Boolean(parsed.username && parsed.password);
  };

  const handleAutoPasteClick = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!applyParsedCredentials(clipText)) {
        showPasteToast('info', t('pasteCredentialsNotFound'));
      }
    } catch {
      showPasteToast('info', t('pasteCredentialsNotFound'));
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const { dateStr, timeStr } = formatCairoClock(now, lang);

  const userDisplayName = getUserDisplayName(user, t('userFallbackName'));
  const userEmail = getUserEmail(user);
  const userUid = getUserUid(user);

  const whatsappSupportText = (() => {
    const base = t('whatsappSupportPrefill');
    if (userEmail) {
      return `${base}\nEmail: ${userEmail}${userUid ? `\nUID: ${userUid}` : ''}`;
    }
    return base;
  })();
  const whatsappSupportUrl = `https://wa.me/201014017684?text=${encodeURIComponent(
    whatsappSupportText
  )}`;

  const isUnauthenticatedView = !user || previewLogin;

  return (
    <div className="relative flex min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Single Real-Time 60fps Live Fleet & Highway Corridor Canvas Backdrop */}
      <LiveFleetCanvasBackdrop theme={theme} />

      {/* Main Centered Stage: Frosted Glass Card Centered Over Vivid Fleet Yard */}
      <div className="relative z-10 flex min-h-screen w-full justify-center p-4 sm:p-6">
        <aside className="my-auto flex w-full max-w-[440px] flex-col justify-between rounded-2xl border border-white/25 bg-gradient-to-b from-slate-900/72 via-slate-900/80 to-slate-950/88 shadow-[0_32px_90px_-12px_rgba(2,6,23,0.78),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl">
          {/* Top Utility Strip Inside Dock */}
          <div className="flex items-center justify-between gap-3 border-b border-white/15 px-6 py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandLogo
                logoDataUrl={logoDataUrl}
                alt={resolvedBrandTitle}
                className="h-8 w-8 shrink-0"
                roundedClassName="rounded-lg"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight text-white">
                  {resolvedBrandTitle}
                </div>
                <div className="truncate text-[11px] font-medium text-slate-300">
                  {resolvedBrandSubtitle}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {previewLogin && (
                <button
                  type="button"
                  onClick={exitLoginPreview}
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.55)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_10px_22px_-4px_rgba(59,130,246,0.7)] active:translate-y-0 active:scale-[0.97]"
                >
                  {t('exitLoginPreview')}
                </button>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                onClick={toggleTheme}
                className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-slate-100 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20 hover:shadow-[0_6px_18px_-6px_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5 text-amber-300 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-slate-100 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
                className="group inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-slate-100 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20 hover:shadow-[0_6px_18px_-6px_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
              >
                <Globe className="h-3.5 w-3.5 text-slate-200 transition-transform duration-200 group-hover:rotate-12" />
                <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
              </button>
            </div>
          </div>

          {/* Centerpiece Clock + Access Controls */}
          <main className="flex flex-1 flex-col justify-center px-6 py-6 sm:px-7">
            {/* Large Crisp Tabular Clock Hero */}
            <div className="mb-6 text-center">
              <div className="font-mono text-4xl font-bold tracking-tight text-white tabular-nums sm:text-[42px]">
                {timeStr}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-200 tabular-nums">
                <span>{dateStr}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="text-slate-300">{t('authTimeSuffix')}</span>
              </div>
            </div>

            {isCheckingGateAccess ? (
              <div className="space-y-3 py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-blue-300">
                  <Clock className="h-6 w-6 animate-pulse" />
                </div>
                <p className="text-sm font-semibold text-slate-100">
                  {t('checkingAccess')}
                </p>
              </div>
            ) : isUnauthenticatedView || !user ? (
              <div className="space-y-5">
                {/* Contextual Gate Heading (only when invite/lock context applies, or clean lead-in) */}
                {(pendingInvite || authGateLocked) && (
                  <div className="space-y-1 text-center">
                    <h2 className="text-base font-bold text-white [text-wrap:balance]">
                      {pendingInvite
                        ? t('inviteGateTitleSignIn')
                        : t('authGateTitleSignIn')}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {pendingInvite
                        ? t('inviteGateDescSignIn')
                        : t('authGateDescSignIn')}
                    </p>
                  </div>
                )}

                {/* In-App Browser Warning */}
                {pwa.isInAppBrowser && (
                  <div className="space-y-2.5 rounded-xl border border-amber-400/40 bg-amber-950/50 p-3.5 text-amber-100">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <div className="space-y-1 text-xs">
                        <div className="font-bold">
                          {t('inAppBrowserTitle')}
                          {pwa.inAppName ? ` (${pwa.inAppName})` : ''}
                        </div>
                        <p className="leading-relaxed text-amber-200/90">
                          {pwa.isIOS
                            ? t('inAppBrowserDescIos')
                            : t('inAppBrowserDescAndroid')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onCopyPageUrl}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300/35 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-100 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-amber-200/55 hover:bg-amber-500/30 hover:shadow-[0_6px_18px_-6px_rgba(245,158,11,0.45)] active:translate-y-0 active:scale-[0.98]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('copyPageLink')}</span>
                    </button>
                  </div>
                )}

                {/* Owner Rejection Notice */}
                {rejectedNotice && !previewLogin && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-3 text-rose-100">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold">{t('rejectedGateTitle')}</div>
                      <div className="leading-relaxed text-rose-200/90">
                        {t('rejectedGateDesc')}
                      </div>
                    </div>
                  </div>
                )}

                {/* Invite Blocked or Paused Notice */}
                {inviteBlockedNotice && !previewLogin && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-3 text-rose-100">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold">
                        {t('inviteBlockedGateTitle')}
                      </div>
                      <div className="leading-relaxed text-rose-200/90">
                        {t('inviteBlockedGateDesc')}
                      </div>
                    </div>
                  </div>
                )}

                {/* Inactivity Auto-Lock Notice */}
                {inactivityLocked && !rejectedNotice && !previewLogin && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-950/50 px-3.5 py-3 text-amber-100">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold">
                        {t('inactivityLockedTitle')}
                      </div>
                      <div className="leading-relaxed text-amber-200/90">
                        {t('inactivityLockedDesc')}
                      </div>
                    </div>
                  </div>
                )}

                {/* Direct-Link Invite Ready Notice */}
                {pendingInvite && !previewLogin && (
                  <div className="flex items-start justify-between gap-2 rounded-xl border border-blue-400/40 bg-blue-950/55 px-3.5 py-3 text-xs text-blue-100">
                    <div className="flex min-w-0 items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" />
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {t('inviteCodeReadyTitle')}
                        </div>
                        <p className="leading-relaxed text-blue-200/90">
                          {t('inviteCodeReadyDesc')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onClearPreLoginInvite}
                      className="shrink-0 whitespace-nowrap rounded-md border border-transparent px-2 py-1 text-[11px] font-semibold text-blue-200 transition-all duration-200 hover:border-blue-400/30 hover:bg-blue-900/60 hover:text-white active:scale-[0.97]"
                    >
                      {t('clearInviteCode')}
                    </button>
                  </div>
                )}

                {awaitingEmailLinkConfirm && !previewLogin ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!onConfirmEmailLink || isCompletingEmailLink) return;
                      void onConfirmEmailLink(confirmLinkEmail);
                    }}
                    className="space-y-4 rounded-xl border border-blue-400/30 bg-slate-950/50 p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-300" />
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-white">
                          {t('emailLinkConfirmTitle')}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {t('emailLinkConfirmDesc')}
                        </p>
                      </div>
                    </div>

                    <input
                      type="email"
                      dir="ltr"
                      required
                      autoComplete="email"
                      value={confirmLinkEmail}
                      onChange={(e) => setConfirmLinkEmail(e.target.value)}
                      placeholder={t('emailLinkPlaceholder')}
                      className="min-h-[44px] w-full rounded-xl border border-white/25 bg-slate-950/55 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                    />

                    {emailLinkError && (
                      <div className="rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-2.5 text-xs text-rose-100">
                        {emailLinkError}
                      </div>
                    )}

                    <div className="flex flex-col gap-2">
                      <button
                        type="submit"
                        disabled={isCompletingEmailLink}
                        className="group relative inline-flex min-h-[44px] w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_14px_30px_-6px_rgba(59,130,246,0.75),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
                        />
                        {isCompletingEmailLink ? (
                          <>
                            <Loader2 className="relative h-4 w-4 shrink-0 animate-spin" />
                            <span className="relative">{t('signingInProgress')}</span>
                          </>
                        ) : (
                          <span className="relative">{t('emailLinkConfirmBtn')}</span>
                        )}
                      </button>

                      {onCancelEmailLinkConfirm && (
                        <button
                          type="button"
                          onClick={onCancelEmailLinkConfirm}
                          className="inline-flex min-h-[38px] w-full items-center justify-center whitespace-nowrap rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-[0.985]"
                        >
                          {t('cancel')}
                        </button>
                      )}
                    </div>
                  </form>
                ) : (
                  <>
                    {/* Sleek Segmented Switcher: Work Account | Visitor Pass */}
                    {onVisitorSignIn && (
                      <div
                        role="tablist"
                        className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-slate-950/55 p-1"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={authTab === 'work'}
                          onClick={() => setAuthTab('work')}
                          className={`min-h-[38px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] ${
                            authTab === 'work'
                              ? 'border-white/20 bg-gradient-to-b from-white/20 to-white/10 text-white shadow-[0_2px_10px_-2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
                              : 'border-transparent text-slate-300 hover:bg-white/[0.08] hover:text-white'
                          }`}
                        >
                          {t('authTabWork')}
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={authTab === 'visitor'}
                          onClick={() => setAuthTab('visitor')}
                          className={`min-h-[38px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] ${
                            authTab === 'visitor'
                              ? 'border-white/20 bg-gradient-to-b from-white/20 to-white/10 text-white shadow-[0_2px_10px_-2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
                              : 'border-transparent text-slate-300 hover:bg-white/[0.08] hover:text-white'
                          }`}
                        >
                          {t('authTabVisitor')}
                        </button>
                      </div>
                    )}

                    {authTab === 'work' || !onVisitorSignIn ? (
                      <div className="space-y-4">
                        {/* Primary Google Sign-In CTA */}
                        <button
                          type="button"
                          disabled={isSigningIn}
                          onClick={
                            previewLogin ? exitLoginPreview : () => onSignIn(false)
                          }
                          className="group relative inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 overflow-hidden whitespace-nowrap rounded-xl border border-white/80 bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-[0_10px_26px_-6px_rgba(2,6,23,0.55),inset_0_1px_0_rgba(255,255,255,1)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_14px_32px_-6px_rgba(255,255,255,0.38),0_6px_16px_-4px_rgba(59,130,246,0.25)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-blue-500/12 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
                          />
                          {isSigningIn ? (
                            <>
                              <Loader2 className="relative h-4 w-4 shrink-0 animate-spin text-blue-600" />
                              <span className="relative">{t('signingInProgress')}</span>
                            </>
                          ) : (
                            <>
                              <GoogleMark className="relative h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                              <span className="relative">{t('signInGoogle')}</span>
                            </>
                          )}
                        </button>

                        {/* Passwordless Email Magic Link Section */}
                        {onSendEmailLink && !previewLogin && (
                          <>
                            <div className="relative flex items-center">
                              <div className="flex-grow border-t border-white/20" />
                              <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-300">
                                {t('emailLinkDivider')}
                              </span>
                              <div className="flex-grow border-t border-white/20" />
                            </div>

                            {sentMagicLinkEmail ? (
                              <div className="space-y-3 rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-4 text-xs">
                                <div className="flex items-start gap-2.5">
                                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                                  <div className="min-w-0 space-y-1">
                                    <div className="font-bold text-emerald-100">
                                      {t('emailLinkSentTitle')}
                                    </div>
                                    <div className="truncate font-mono text-[11px] text-emerald-200">
                                      {sentMagicLinkEmail}
                                    </div>
                                    <p className="leading-relaxed text-emerald-100/85">
                                      {t('emailLinkSentDesc')}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={isSendingEmailLink}
                                    onClick={() =>
                                      void onSendEmailLink(sentMagicLinkEmail)
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300/35 bg-emerald-500/20 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-emerald-300/55 hover:bg-emerald-500/30 hover:shadow-[0_6px_16px_-4px_rgba(16,185,129,0.4)] active:translate-y-0 active:scale-[0.97] disabled:opacity-60 disabled:hover:translate-y-0"
                                  >
                                    {isSendingEmailLink ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <RefreshCw className="h-3 w-3" />
                                    )}
                                    <span>{t('emailLinkResend')}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMagicEmail(sentMagicLinkEmail);
                                      onResetEmailLink?.();
                                    }}
                                    className="whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-[0.97]"
                                  >
                                    {t('emailLinkChangeEmail')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (isSendingEmailLink) return;
                                  void onSendEmailLink(magicEmail);
                                }}
                                className="space-y-2.5"
                              >
                                <label
                                  htmlFor="auth-magic-email"
                                  className="block text-xs font-semibold text-slate-100"
                                >
                                  {t('emailLinkLabel')}
                                </label>
                                <input
                                  id="auth-magic-email"
                                  type="email"
                                  dir="ltr"
                                  required
                                  autoComplete="email"
                                  value={magicEmail}
                                  onChange={(e) => setMagicEmail(e.target.value)}
                                  placeholder={t('emailLinkPlaceholder')}
                                  className="min-h-[44px] w-full rounded-xl border border-white/25 bg-slate-950/45 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 transition-all duration-200 hover:border-white/40 hover:bg-slate-950/55 focus:border-blue-400 focus:bg-slate-950/65 focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                                />

                                {emailLinkError && (
                                  <div className="rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-2.5 text-xs leading-relaxed text-rose-100">
                                    {emailLinkError}
                                  </div>
                                )}

                                <button
                                  type="submit"
                                  disabled={isSendingEmailLink}
                                  className="group relative inline-flex min-h-[44px] w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_14px_30px_-6px_rgba(59,130,246,0.75),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
                                  />
                                  {isSendingEmailLink ? (
                                    <>
                                      <Loader2 className="relative h-4 w-4 shrink-0 animate-spin" />
                                      <span className="relative">{t('emailLinkSending')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Mail className="relative h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                                      <span className="relative">{t('emailLinkSendBtn')}</span>
                                    </>
                                  )}
                                </button>
                              </form>
                            )}
                          </>
                        )}

                        {!previewLogin && onApplyPreLoginInvite && (
                          <div className="flex justify-center pt-0.5">
                            <button
                              type="button"
                              onClick={() => setShowInviteInput((v) => !v)}
                              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-blue-300 transition-all duration-200 hover:bg-blue-400/12 hover:text-blue-200 active:scale-[0.97]"
                            >
                              {showInviteInput
                                ? t('hideInviteCodeToggle')
                                : t('haveInviteCodeToggle')}
                            </button>
                          </div>
                        )}

                        {!previewLogin && showInviteInput && onApplyPreLoginInvite && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (onApplyPreLoginInvite(preLoginInviteInput)) {
                                setPreLoginInviteInput('');
                                setShowInviteInput(false);
                              }
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              dir="ltr"
                              value={preLoginInviteInput}
                              onChange={(e) => setPreLoginInviteInput(e.target.value)}
                              placeholder={t('joinByCodePlaceholder')}
                              className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-white/25 bg-slate-950/50 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-400 transition-all duration-200 hover:border-white/40 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/25"
                            />
                            <button
                              type="submit"
                              className="inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.6)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_10px_22px_-4px_rgba(59,130,246,0.75)] active:translate-y-0 active:scale-[0.97]"
                            >
                              {t('applyInviteCode')}
                            </button>
                          </form>
                        )}

                        {previewLogin && (
                          <button
                            type="button"
                            onClick={exitLoginPreview}
                            className="inline-flex min-h-[40px] w-full items-center justify-center whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/20 hover:shadow-[0_8px_20px_-6px_rgba(255,255,255,0.25)] active:translate-y-0 active:scale-[0.985]"
                          >
                            {t('exitLoginPreview')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (isVisitorSigningIn) return;
                          void onVisitorSignIn(visitorUser, visitorPass);
                        }}
                        className="space-y-3"
                      >
                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label
                              htmlFor="auth-visitor-username"
                              className="block text-xs font-semibold text-slate-100"
                            >
                              {t('visitorUsernameLabel')}
                            </label>
                            <button
                              type="button"
                              onClick={() => void handleAutoPasteClick()}
                              className="group inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20 hover:shadow-[0_6px_16px_-6px_rgba(255,255,255,0.28)] active:translate-y-0 active:scale-[0.97]"
                            >
                              <ClipboardPaste className="h-3 w-3 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                              <span>{t('pasteCredentialsBtn')}</span>
                            </button>
                          </div>
                          <input
                            id="auth-visitor-username"
                            type="text"
                            dir="ltr"
                            required
                            autoComplete="username"
                            value={visitorUser}
                            onChange={(e) => setVisitorUser(e.target.value)}
                            onPaste={(e) => {
                              const pasted = e.clipboardData.getData('text');
                              if (applyParsedCredentials(pasted)) {
                                e.preventDefault();
                              }
                            }}
                            placeholder="visit-1234"
                            className="min-h-[44px] w-full rounded-xl border border-white/25 bg-slate-950/45 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-400 transition-all duration-200 hover:border-white/40 hover:bg-slate-950/55 focus:border-blue-400 focus:bg-slate-950/65 focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="auth-visitor-password"
                            className="mb-1.5 block text-xs font-semibold text-slate-100"
                          >
                            {t('visitorPasswordLabel')}
                          </label>
                          <div className="relative">
                            <input
                              id="auth-visitor-password"
                              type={showVisitorPass ? 'text' : 'password'}
                              dir="ltr"
                              required
                              autoComplete="current-password"
                              value={visitorPass}
                              onChange={(e) => setVisitorPass(e.target.value)}
                              onPaste={(e) => {
                                const pasted = e.clipboardData.getData('text');
                                if (applyParsedCredentials(pasted)) {
                                  e.preventDefault();
                                }
                              }}
                              placeholder="XXXX-XXXX-XXXX"
                              className="min-h-[44px] w-full rounded-xl border border-white/25 bg-slate-950/45 px-3.5 py-2.5 pe-11 font-mono text-sm text-white placeholder:text-slate-400 transition-all duration-200 hover:border-white/40 hover:bg-slate-950/55 focus:border-blue-400 focus:bg-slate-950/65 focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                            />
                            <button
                              type="button"
                              onClick={() => setShowVisitorPass((p) => !p)}
                              aria-label={t('visitorPasswordLabel')}
                              className="absolute inset-y-1 end-1 flex min-w-[38px] items-center justify-center rounded-lg px-2 text-slate-300 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-95"
                              tabIndex={-1}
                            >
                              {showVisitorPass ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {pasteFeedback ? (
                          <div
                            className={`rounded-xl border px-3 py-2 text-xs ${
                              pasteFeedback.type === 'success'
                                ? 'border-emerald-400/40 bg-emerald-950/55 text-emerald-100'
                                : 'border-amber-400/40 bg-amber-950/55 text-amber-100'
                            }`}
                          >
                            {pasteFeedback.text}
                          </div>
                        ) : (
                          <p className="text-[11px] leading-relaxed text-slate-300">
                            {t('visitorSmartPasteHint')}
                          </p>
                        )}

                        {visitorError && (
                          <div className="rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-2.5 text-xs text-rose-100">
                            {visitorError}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={isVisitorSigningIn}
                          className="group relative inline-flex min-h-[44px] w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_14px_30px_-6px_rgba(59,130,246,0.75),inset_0_1px_0_rgba(255,255,255,0.3)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
                          />
                          {isVisitorSigningIn ? (
                            <>
                              <Loader2 className="relative h-4 w-4 shrink-0 animate-spin" />
                              <span className="relative">{t('visitorLoginChecking')}</span>
                            </>
                          ) : (
                            <span className="relative">{t('visitorLoginSubmit')}</span>
                          )}
                        </button>
                      </form>
                    )}
                  </>
                )}
                {onBackToHome &&
                  !previewLogin &&
                  !pendingInvite &&
                  !awaitingEmailLinkConfirm && (
                    <div className="border-t border-white/15 pt-4 text-center">
                      <button
                        type="button"
                        onClick={onBackToHome}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70"
                      >
                        {lang === 'ar' ? (
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {lang === 'ar'
                            ? 'العودة للصفحة الرئيسية'
                            : 'Back to Home Page'}
                        </span>
                      </button>
                    </div>
                  )}
              </div>
            ) : pendingInvite ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/20 text-amber-300">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-white [text-wrap:balance]">
                      {t('inviteGateTitleWaiting')}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200">
                      {t('inviteGateDescWaiting')}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 border-y border-white/15 py-3.5">
                  <div className="text-[11px] font-semibold text-amber-300">
                    {t('inviteGateBadgePending')}
                  </div>
                  <div className="truncate text-sm font-bold text-white">
                    {userDisplayName}
                  </div>
                  {userEmail && (
                    <div className="truncate text-xs text-slate-300">
                      {userEmail}
                    </div>
                  )}
                  {userUid && (
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <code className="truncate font-mono text-[11px] text-slate-200">
                        {userUid}
                      </code>
                      <button
                        type="button"
                        onClick={() => onCopyUid(userUid)}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20 active:translate-y-0 active:scale-[0.97]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{t('copy')}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={isRefreshingStatus}
                    onClick={() => void onRefreshPendingStatus()}
                    className="group relative inline-flex min-h-[42px] w-full items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.6)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_12px_26px_-6px_rgba(59,130,246,0.75)] active:translate-y-0 active:scale-[0.985] disabled:opacity-70 disabled:hover:translate-y-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 transition-transform duration-300 ${
                        isRefreshingStatus ? 'animate-spin' : 'group-hover:rotate-45'
                      }`}
                    />
                    <span>{t('refreshStatus')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/20 hover:shadow-[0_8px_20px_-6px_rgba(255,255,255,0.22)] active:translate-y-0 active:scale-[0.985]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t('inviteGateSwitchAccount')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onCancelPendingInvite()}
                    className="inline-flex min-h-[38px] w-full items-center justify-center whitespace-nowrap rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-all duration-200 hover:bg-white/10 hover:text-white active:scale-[0.985]"
                  >
                    {t('cancelJoinRequest')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/20 text-amber-300">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-white [text-wrap:balance]">
                      {t('noAccessTitle')}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200">
                      {t('noAccessDesc')}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = gateJoinCode.trim();
                    if (!clean) return;
                    void onJoinByCodeOrLink(clean);
                    setGateJoinCode('');
                  }}
                  className="space-y-2.5"
                >
                  <label className="block text-xs font-semibold text-slate-100">
                    {t('joinByCodeHint')}
                  </label>
                  <input
                    type="text"
                    value={gateJoinCode}
                    onChange={(e) => setGateJoinCode(e.target.value)}
                    placeholder={t('joinByCodePlaceholder')}
                    dir="ltr"
                    className="min-h-[42px] w-full rounded-xl border border-white/25 bg-slate-950/45 px-3.5 py-2 font-mono text-xs text-white placeholder:text-slate-400 transition-all duration-200 hover:border-white/40 hover:bg-slate-950/55 focus:border-blue-400 focus:bg-slate-950/65 focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                  />
                  <button
                    type="submit"
                    className="group relative inline-flex min-h-[42px] w-full items-center justify-center overflow-hidden whitespace-nowrap rounded-xl border border-blue-400/35 bg-gradient-to-b from-blue-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.6)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:from-blue-400 hover:to-blue-600 hover:shadow-[0_12px_26px_-6px_rgba(59,130,246,0.75)] active:translate-y-0 active:scale-[0.985]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full motion-reduce:hidden"
                    />
                    <span className="relative">{t('sendJoinRequest')}</span>
                  </button>
                </form>

                <div className="space-y-1.5 border-y border-white/15 py-3.5">
                  <div className="text-[11px] font-medium text-slate-300">
                    {t('inviteGateSignedInAs')}
                  </div>
                  <div className="truncate text-sm font-bold text-white">
                    {userDisplayName}
                  </div>
                  {userEmail && (
                    <div className="truncate text-xs text-slate-300">
                      {userEmail}
                    </div>
                  )}
                  {userUid && (
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <code className="truncate font-mono text-[11px] text-slate-200">
                        {userUid}
                      </code>
                      <button
                        type="button"
                        onClick={() => onCopyUid(userUid)}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20 active:translate-y-0 active:scale-[0.97]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{t('copy')}</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-white/35 hover:bg-white/20 hover:shadow-[0_8px_20px_-6px_rgba(255,255,255,0.22)] active:translate-y-0 active:scale-[0.985]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('inviteGateSwitchAccount')}</span>
                </button>
              </div>
            )}
          </main>

          {/* Dock Footer */}
          <footer className="border-t border-white/15 px-6 py-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {t('managedByLabel')}{' '}
                <span className="font-semibold text-white">
                  {resolvedManagedByName}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <PWAInstallButton lang={lang} pwa={pwa} variant="auth" />
                <a
                  href={whatsappSupportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-emerald-300/55 hover:bg-emerald-500/25 hover:text-emerald-100 hover:shadow-[0_6px_16px_-4px_rgba(16,185,129,0.42)] active:translate-y-0 active:scale-[0.97]"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                  <span>{t('whatsappSupportBtn')}</span>
                </a>
              </div>
            </div>
            <div className="mt-2.5 border-t border-white/10 pt-2 text-center text-[11px] text-slate-400">
              Designed &amp; Developed by{' '}
              <a
                href="https://byahmedtarek.online"
                target="_blank"
                rel="noopener noreferrer author"
                className="font-semibold text-slate-200 underline-offset-4 hover:text-white hover:underline"
              >
                Ahmed Tarek
              </a>
            </div>
          </footer>
        </aside>
      </div>
      <OfflineIndicator lang={lang} />
    </div>
  );
};
