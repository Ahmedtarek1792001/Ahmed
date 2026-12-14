import React, { useState } from 'react';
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
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { TranslationKey } from '../i18n/translations';
import { PWAEnvironmentState } from '../hooks/usePWAInstall';
import { parseVisitorCredentialsFromText } from '../lib/visitorAuth';
import { BrandLogo } from './BrandLogo';
import { LoginHudVisual } from './LoginHudVisual';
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

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  lang,
  setLang,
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
    <div
      dir="ltr"
      className="flex min-h-screen w-full flex-col bg-black text-slate-100 lg:flex-row"
    >
      {/* Left Visual HUD Stage (Pure Black + Glowing Cyan HUD) */}
      <section className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        <div className="w-full lg:hidden">
          <LoginHudVisual brandTitle={resolvedBrandTitle} compact />
        </div>
        <div className="hidden h-full w-full lg:flex">
          <LoginHudVisual brandTitle={resolvedBrandTitle} />
        </div>
      </section>

      {/* Right Deep Slate-Teal Login Sidebar */}
      <aside
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="flex w-full shrink-0 flex-col justify-between border-t border-cyan-500/20 bg-[#0d202a] px-6 py-6 text-slate-100 shadow-2xl sm:px-8 lg:w-[400px] lg:border-s lg:border-t-0 xl:w-[430px]"
      >
        {/* Top Utility Strip */}
        <div className="flex items-center justify-between gap-2">
          <div>
            {previewLogin ? (
              <button
                type="button"
                onClick={exitLoginPreview}
                className="inline-flex h-8 items-center whitespace-nowrap rounded-md bg-cyan-500/20 px-3 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/30"
              >
                {t('exitLoginPreview')}
              </button>
            ) : onBackToHome ? (
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                {lang === 'ar' ? (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
              </button>
            ) : (
              <span />
            )}
          </div>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-cyan-500/25 bg-[#122b38] px-2.5 text-xs font-semibold text-cyan-100 transition-colors hover:border-cyan-400/50 hover:bg-[#173646]"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-300" />
            <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
          </button>
        </div>

        {/* Main Center Block: Brand Mark + Auth Form */}
        <div className="my-auto py-6">
          {/* Centered Brand Mark (matching top logo in screenshot) */}
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <BrandLogo
                logoDataUrl={logoDataUrl}
                alt={resolvedBrandTitle}
                className="h-11 w-11 shrink-0"
                roundedClassName="rounded-lg"
              />
              <div className="text-start">
                <h1 className="text-lg font-extrabold tracking-tight text-white [text-wrap:balance]">
                  {resolvedBrandTitle}
                </h1>
                <p className="text-[11px] font-medium text-cyan-200/75">
                  {resolvedBrandSubtitle}
                </p>
              </div>
            </div>
          </div>

          {isCheckingGateAccess ? (
            <div className="space-y-3 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-cyan-500/30 bg-[#122b38] text-cyan-300">
                <Clock className="h-6 w-6 animate-pulse" />
              </div>
              <p className="text-sm font-semibold text-slate-200">
                {t('checkingAccess')}
              </p>
            </div>
          ) : isUnauthenticatedView || !user ? (
            <div className="space-y-4">
              {(pendingInvite || authGateLocked) && (
                <div className="rounded-md border border-cyan-400/25 bg-[#122b38] px-3.5 py-2.5 text-xs text-cyan-100">
                  <div className="font-bold">
                    {pendingInvite
                      ? t('inviteGateTitleSignIn')
                      : t('authGateTitleSignIn')}
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-300">
                    {pendingInvite
                      ? t('inviteGateDescSignIn')
                      : t('authGateDescSignIn')}
                  </p>
                </div>
              )}

              {/* In-App Browser Warning */}
              {pwa.isInAppBrowser && (
                <div className="space-y-2 rounded-md border border-amber-400/40 bg-amber-950/50 p-3 text-amber-100">
                  <div className="flex items-start gap-2">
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
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-amber-300/35 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('copyPageLink')}</span>
                  </button>
                </div>
              )}

              {/* Owner Rejection Notice */}
              {rejectedNotice && !previewLogin && (
                <div className="flex items-start gap-2 rounded-md border border-rose-400/40 bg-rose-950/55 px-3 py-2.5 text-rose-100">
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
                <div className="flex items-start gap-2 rounded-md border border-rose-400/40 bg-rose-950/55 px-3 py-2.5 text-rose-100">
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
                <div className="flex items-start gap-2 rounded-md border border-amber-400/40 bg-amber-950/50 px-3 py-2.5 text-amber-100">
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
                <div className="flex items-start justify-between gap-2 rounded-md border border-cyan-400/35 bg-cyan-950/45 px-3 py-2.5 text-xs text-cyan-100">
                  <div className="flex min-w-0 items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                    <div className="space-y-0.5">
                      <div className="font-bold">
                        {t('inviteCodeReadyTitle')}
                      </div>
                      <p className="leading-relaxed text-cyan-200/90">
                        {t('inviteCodeReadyDesc')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearPreLoginInvite}
                    className="shrink-0 whitespace-nowrap rounded px-2 py-1 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20 hover:text-white"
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
                  className="space-y-3 rounded-md border border-cyan-500/25 bg-[#102733] p-4"
                >
                  <div className="flex items-start gap-2.5">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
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
                    className="h-10 w-full rounded-md border border-transparent bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                  />

                  {emailLinkError && (
                    <div className="rounded-md border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
                      {emailLinkError}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={isCompletingEmailLink}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#324f5e] px-4 text-xs font-bold text-white transition-colors hover:bg-[#3f6274] disabled:opacity-70"
                    >
                      {isCompletingEmailLink ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t('signingInProgress')}</span>
                        </>
                      ) : (
                        <span>{t('emailLinkConfirmBtn')}</span>
                      )}
                    </button>

                    {onCancelEmailLinkConfirm && (
                      <button
                        type="button"
                        onClick={onCancelEmailLinkConfirm}
                        className="inline-flex h-9 w-full items-center justify-center whitespace-nowrap rounded-md text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        {t('cancel')}
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <>
                  {onVisitorSignIn && (
                    <div
                      role="tablist"
                      className="grid grid-cols-2 border-b border-cyan-500/20"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authTab === 'work'}
                        onClick={() => setAuthTab('work')}
                        className={`-mb-px min-h-[40px] whitespace-nowrap border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
                          authTab === 'work'
                            ? 'border-cyan-400 text-white'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {t('authTabWork')}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authTab === 'visitor'}
                        onClick={() => setAuthTab('visitor')}
                        className={`-mb-px min-h-[40px] whitespace-nowrap border-b-2 px-3 py-2 text-xs font-bold transition-colors ${
                          authTab === 'visitor'
                            ? 'border-cyan-400 text-white'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {t('authTabVisitor')}
                      </button>
                    </div>
                  )}

                  {authTab === 'work' || !onVisitorSignIn ? (
                    <div className="space-y-4 pt-1">
                      {/* Primary Google Sign-In CTA */}
                      <button
                        type="button"
                        disabled={isSigningIn}
                        onClick={
                          previewLogin ? exitLoginPreview : () => onSignIn(false)
                        }
                        className="inline-flex h-11 w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-md bg-white px-4 text-sm font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {isSigningIn ? (
                          <>
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                            <span>{t('signingInProgress')}</span>
                          </>
                        ) : (
                          <>
                            <GoogleMark className="h-4 w-4 shrink-0" />
                            <span>{t('signInGoogle')}</span>
                          </>
                        )}
                      </button>

                      {/* Passwordless Email Magic Link */}
                      {onSendEmailLink && !previewLogin && (
                        <>
                          <div className="relative flex items-center py-0.5">
                            <div className="flex-grow border-t border-cyan-500/20" />
                            <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400">
                              {t('emailLinkDivider')}
                            </span>
                            <div className="flex-grow border-t border-cyan-500/20" />
                          </div>

                          {sentMagicLinkEmail ? (
                            <div className="space-y-3 rounded-md border border-emerald-400/35 bg-emerald-950/40 p-3.5 text-xs">
                              <div className="flex items-start gap-2">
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
                                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-300/35 bg-emerald-500/20 px-3 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/30 disabled:opacity-60"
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
                                  className="whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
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
                                className="block text-xs font-medium text-slate-300"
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
                                className="h-10 w-full rounded-md border border-transparent bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                              />
                              <button
                                type="submit"
                                disabled={isSendingEmailLink}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#324f5e] px-4 text-xs font-bold text-white transition-colors hover:bg-[#3f6274] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-70"
                              >
                                {isSendingEmailLink ? (
                                  <>
                                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                                    <span>{t('emailLinkSending')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Mail className="h-4 w-4 shrink-0" />
                                    <span>{t('emailLinkSendBtn')}</span>
                                  </>
                                )}
                              </button>

                              {emailLinkError && (
                                <div className="rounded-md border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs leading-relaxed text-rose-100">
                                  {emailLinkError}
                                </div>
                              )}
                            </form>
                          )}
                        </>
                      )}

                      {!previewLogin && onApplyPreLoginInvite && (
                        <div className="flex justify-center pt-1">
                          <button
                            type="button"
                            onClick={() => setShowInviteInput((v) => !v)}
                            className="rounded px-2 py-1 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/10 hover:text-cyan-200"
                          >
                            {showInviteInput
                              ? t('hideInviteCodeToggle')
                              : t('haveInviteCodeToggle')}
                          </button>
                        </div>
                      )}

                      {!previewLogin &&
                        showInviteInput &&
                        onApplyPreLoginInvite && (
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
                              onChange={(e) =>
                                setPreLoginInviteInput(e.target.value)
                              }
                              placeholder={t('joinByCodePlaceholder')}
                              className="h-9 min-w-0 flex-1 rounded-md border border-transparent bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                            />
                            <button
                              type="submit"
                              className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md bg-[#324f5e] px-3 text-xs font-bold text-white transition-colors hover:bg-[#3f6274]"
                            >
                              {t('applyInviteCode')}
                            </button>
                          </form>
                        )}

                      {previewLogin && (
                        <button
                          type="button"
                          onClick={exitLoginPreview}
                          className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-md border border-cyan-500/30 bg-[#122b38] px-4 text-xs font-semibold text-cyan-100 transition-colors hover:bg-[#173646]"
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
                      className="space-y-3 pt-1"
                    >
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor="auth-visitor-username"
                            className="block text-xs font-medium text-slate-300"
                          >
                            {t('visitorUsernameLabel')}
                          </label>
                          <button
                            type="button"
                            onClick={() => void handleAutoPasteClick()}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-cyan-500/25 bg-[#122b38] px-2 py-0.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-[#173646]"
                          >
                            <ClipboardPaste className="h-3 w-3 shrink-0" />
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
                          className="h-10 w-full rounded-md border border-transparent bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="auth-visitor-password"
                          className="mb-1.5 block text-xs font-medium text-slate-300"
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
                            className="h-10 w-full rounded-md border border-transparent bg-white px-3 pe-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                          />
                          <button
                            type="button"
                            onClick={() => setShowVisitorPass((p) => !p)}
                            aria-label={t('visitorPasswordLabel')}
                            className="absolute inset-y-1 end-1 flex min-w-[34px] items-center justify-center rounded px-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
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
                          className={`rounded-md border px-3 py-2 text-xs ${
                            pasteFeedback.type === 'success'
                              ? 'border-emerald-400/40 bg-emerald-950/55 text-emerald-100'
                              : 'border-amber-400/40 bg-amber-950/55 text-amber-100'
                          }`}
                        >
                          {pasteFeedback.text}
                        </div>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-slate-400">
                          {t('visitorSmartPasteHint')}
                        </p>
                      )}

                      {visitorError && (
                        <div className="rounded-md border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-100">
                          {visitorError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isVisitorSigningIn}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#324f5e] px-4 text-sm font-bold text-white transition-colors hover:bg-[#3f6274] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {isVisitorSigningIn ? (
                          <>
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                            <span>{t('visitorLoginChecking')}</span>
                          </>
                        ) : (
                          <span>{t('visitorLoginSubmit')}</span>
                        )}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          ) : pendingInvite ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-amber-400/40 bg-amber-500/20 text-amber-300">
                  <Clock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white [text-wrap:balance]">
                    {t('inviteGateTitleWaiting')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {t('inviteGateDescWaiting')}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 border-y border-cyan-500/20 py-3">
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
                    <code className="truncate font-mono text-[11px] text-cyan-200">
                      {userUid}
                    </code>
                    <button
                      type="button"
                      onClick={() => onCopyUid(userUid)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-cyan-500/30 bg-[#122b38] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#173646]"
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
                  className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#324f5e] px-4 text-xs font-bold text-white transition-colors hover:bg-[#3f6274] disabled:opacity-70"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isRefreshingStatus ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{t('refreshStatus')}</span>
                </button>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-cyan-500/25 bg-[#122b38] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#173646]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('inviteGateSwitchAccount')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onCancelPendingInvite()}
                  className="inline-flex h-9 w-full items-center justify-center whitespace-nowrap rounded-md px-4 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {t('cancelJoinRequest')}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-amber-400/40 bg-amber-500/20 text-amber-300">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white [text-wrap:balance]">
                    {t('noAccessTitle')}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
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
                <label className="block text-xs font-medium text-slate-300">
                  {t('joinByCodeHint')}
                </label>
                <input
                  type="text"
                  value={gateJoinCode}
                  onChange={(e) => setGateJoinCode(e.target.value)}
                  placeholder={t('joinByCodePlaceholder')}
                  dir="ltr"
                  className="h-10 w-full rounded-md border border-transparent bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 w-full items-center justify-center whitespace-nowrap rounded-md bg-[#324f5e] px-4 text-xs font-bold text-white transition-colors hover:bg-[#3f6274]"
                >
                  {t('sendJoinRequest')}
                </button>
              </form>

              <div className="space-y-1.5 border-y border-cyan-500/20 py-3">
                <div className="text-[11px] font-medium text-slate-400">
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
                    <code className="truncate font-mono text-[11px] text-cyan-200">
                      {userUid}
                    </code>
                    <button
                      type="button"
                      onClick={() => onCopyUid(userUid)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-cyan-500/30 bg-[#122b38] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#173646]"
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
                className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-cyan-500/25 bg-[#122b38] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#173646]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('inviteGateSwitchAccount')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Quiet Bottom Copyright & Support Footer */}
        <footer className="space-y-3 border-t border-cyan-500/15 pt-4 text-center text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <PWAInstallButton lang={lang} pwa={pwa} variant="auth-card" />
            <a
              href={whatsappSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:border-emerald-300/55 hover:bg-emerald-500/25"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{t('whatsappSupportBtn')}</span>
            </a>
          </div>

          <div>
            © {resolvedManagedByName} ·{' '}
            <a
              href="https://byahmedtarek.online"
              target="_blank"
              rel="noopener noreferrer author"
              className="font-semibold text-cyan-300/90 underline-offset-4 hover:text-white hover:underline"
            >
              Ahmed Tarek
            </a>
          </div>
        </footer>
      </aside>

      <OfflineIndicator lang={lang} />
    </div>
  );
};
