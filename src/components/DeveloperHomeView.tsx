import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Globe,
  LogIn,
  Moon,
  Sun,
} from 'lucide-react';
import { Language } from '../types/fleet';
import {
  DEVELOPER_FACEBOOK_URL,
  DEVELOPER_LINKEDIN_URL,
  DEVELOPER_NAME_AR,
  DEVELOPER_NAME_EN,
  DEVELOPER_ROLE,
  DEVELOPER_SITE_ORIGIN,
  DEVELOPER_WHATSAPP_URL,
} from '../lib/seo';

interface DeveloperHomeViewProps {
  lang: Language;
  setLang: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  onSignInClick: () => void;
  onOpenAboutDeveloper: () => void;
}

const FacebookMark: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0Z"
    />
  </svg>
);

const LinkedInMark: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065Zm1.782 13.019H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003Z"
    />
  </svg>
);

const WhatsAppMark: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.34.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.31-1.65a11.9 11.9 0 0 0 5.75 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.18-3.47-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.88 9.88 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.85 9.85 0 0 1 2.9 7c0 5.47-4.44 9.88-9.9 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z"
    />
  </svg>
);

export const DeveloperHomeView: React.FC<DeveloperHomeViewProps> = ({
  lang,
  setLang,
  theme,
  toggleTheme,
  onSignInClick,
  onOpenAboutDeveloper,
}) => {
  const isAr = lang === 'ar';
  const ForwardArrow = isAr ? ArrowLeft : ArrowRight;

  const contacts = [
    {
      id: 'website',
      label: isAr ? 'الموقع الرسمي' : 'Website',
      value: 'byahmedtarek.online',
      href: DEVELOPER_SITE_ORIGIN,
      icon: Globe,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      value: 'ahmed-tarek179',
      href: DEVELOPER_LINKEDIN_URL,
      icon: LinkedInMark,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      value: isAr ? 'الصفحة الشخصية' : 'Profile',
      href: DEVELOPER_FACEBOOK_URL,
      icon: FacebookMark,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      value: '+20 10 1401 7684',
      href: DEVELOPER_WHATSAPP_URL,
      icon: WhatsAppMark,
    },
  ];

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex min-h-screen flex-col bg-[#F7F9FC] text-slate-900 transition-colors duration-300 selection:bg-blue-600 selection:text-white dark:bg-[#060A12] dark:text-slate-100"
    >
      {/* Top 3-Zone Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F7F9FC]/90 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#060A12]/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex shrink-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 font-mono text-xs font-bold tracking-wider text-white dark:bg-blue-600">
              AT
            </span>
            <span
              dir="ltr"
              className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-950 dark:text-white sm:text-[15px]"
            >
              {DEVELOPER_NAME_EN}
            </span>
          </a>

          <nav
            aria-label={isAr ? 'التنقل الرئيسي' : 'Primary navigation'}
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <button
              type="button"
              onClick={onOpenAboutDeveloper}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {isAr ? 'عن المطوّر' : 'About'}
            </button>
            <a
              href="#contact"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {isAr ? 'التواصل' : 'Contact'}
            </a>
            <a
              href={DEVELOPER_SITE_ORIGIN}
              target="_blank"
              rel="noopener noreferrer author"
              dir="ltr"
              className="shrink-0 whitespace-nowrap font-mono text-xs text-slate-500 transition-colors hover:text-slate-950 dark:text-slate-400 dark:hover:text-white"
            >
              byahmedtarek.online
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? isAr
                    ? 'التبديل للوضع الفاتح'
                    : 'Switch to light mode'
                  : isAr
                    ? 'التبديل للوضع الداكن'
                    : 'Switch to dark mode'
              }
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
              className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 font-mono text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
              {isAr ? 'EN' : 'AR'}
            </button>

            <button
              type="button"
              onClick={onSignInClick}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500 sm:h-10 sm:px-4 sm:text-[13px]"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" />
              <span>{isAr ? 'تسجيل الدخول' : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Developer Profile Hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
            {/* Typographic Intro */}
            <div className="motion-safe:animate-[devFadeUp_550ms_ease-out_both] lg:col-span-7">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-blue-700 dark:text-blue-400">
                {DEVELOPER_ROLE}
              </p>

              <h1
                dir="ltr"
                className={`mt-4 text-4xl font-bold leading-[1.06] tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-6xl ${
                  isAr ? 'text-right' : 'text-left'
                }`}
              >
                {DEVELOPER_NAME_EN}
              </h1>

              {isAr && (
                <p className="mt-2 text-xl font-semibold text-slate-500 dark:text-slate-400 sm:text-2xl">
                  {DEVELOPER_NAME_AR}
                </p>
              )}

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                {isAr
                  ? 'مطوّر برمجيات يركّز على تصميم وتطوير تطبيقات الويب العملية، بهيكلة نظيفة وتجربة استخدام سريعة ومتجاوبة.'
                  : 'Software developer focused on designing and building practical web applications with clean architecture and responsive user experiences.'}
              </p>

              {/* MADA Role Attribution (Developer-Only Scope) */}
              <div className="mt-8 max-w-xl border-t border-slate-200 pt-6 dark:border-white/10">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4">
                  <span
                    dir="ltr"
                    className="shrink-0 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500"
                  >
                    MADA
                  </span>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 sm:text-[15px]">
                    {isAr
                      ? 'مصمم ومطوّر نظام MADA (نظام إدارة الحركة والنقل) — تصميم الواجهات، هندسة التطبيق، وتجربة الاستخدام.'
                      : 'Designed & developed MADA — interface design, application architecture, and user experience.'}
                  </p>
                </div>
              </div>

              {/* Primary Sign-In Action */}
              <div className="mt-9 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={onSignInClick}
                  className="inline-flex min-h-[48px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus-visible:ring-offset-[#060A12]"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>تسجيل الدخول</span>
                  <span aria-hidden="true" className="text-white/50">
                    |
                  </span>
                  <span dir="ltr">Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenAboutDeveloper}
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-slate-700 underline-offset-8 transition-colors hover:text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-300 dark:hover:text-blue-400"
                >
                  <span>{isAr ? 'عن المطوّر' : 'About the Developer'}</span>
                  <ForwardArrow className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>

            {/* Architectural Monogram Portrait Frame */}
            <div className="motion-safe:animate-[devFadeUp_650ms_ease-out_80ms_both] lg:col-span-5">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0C1322]">
                {/* Subtle Engineering Hairline Grid */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.04)_1px,transparent_1px)] bg-[size:32px_32px] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)]"
                />

                <div className="relative flex aspect-[4/4] flex-col justify-between p-7 sm:aspect-[5/5] sm:p-9">
                  <div className="flex items-center justify-between gap-3">
                    <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                    <span
                      dir="ltr"
                      className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      byahmedtarek.online
                    </span>
                  </div>

                  <div className="my-auto flex flex-col items-center justify-center py-6">
                    <div className="flex h-32 w-32 items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 text-white transition-transform duration-300 hover:scale-[1.03] dark:border-blue-500/30 dark:bg-[#060A12] sm:h-36 sm:w-36">
                      <span
                        dir="ltr"
                        className="font-mono text-4xl font-bold tracking-[0.08em] sm:text-5xl"
                      >
                        AT
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-slate-200/80 pt-5 dark:border-white/10">
                    <p
                      dir="ltr"
                      className={`text-sm font-bold text-slate-950 dark:text-white ${
                        isAr ? 'text-right' : 'text-left'
                      }`}
                    >
                      {DEVELOPER_NAME_EN}
                    </p>
                    <p
                      dir="ltr"
                      className={`mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 ${
                        isAr ? 'text-right' : 'text-left'
                      }`}
                    >
                      Designed &amp; Developed by {DEVELOPER_NAME_EN}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Direct Contact Links (Only Verified Links Existing in Project) */}
          <div
            id="contact"
            className="mt-16 border-t border-slate-200 pt-10 dark:border-white/10 sm:mt-20"
          >
            <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              {contacts.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer author"
                    className="group flex items-start justify-between gap-3 border-b border-slate-200/70 pb-4 transition-colors hover:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/[0.08] dark:hover:border-blue-400"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-blue-600 dark:text-slate-400 dark:group-hover:text-blue-400" />
                        <span>{item.label}</span>
                      </div>
                      <div
                        dir="ltr"
                        className={`mt-1.5 truncate font-mono text-xs font-semibold text-slate-900 transition-colors group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-400 ${
                          isAr ? 'text-right' : 'text-left'
                        }`}
                      >
                        {item.value}
                      </div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-blue-400" />
                  </a>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200/80 py-6 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 sm:flex-row sm:px-8">
          <p dir="ltr" className="font-medium">
            Designed &amp; Developed by{' '}
            <a
              href={DEVELOPER_SITE_ORIGIN}
              target="_blank"
              rel="noopener noreferrer author"
              className="font-semibold text-slate-900 underline-offset-4 hover:underline dark:text-white"
            >
              {DEVELOPER_NAME_EN}
            </a>
          </p>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenAboutDeveloper}
              className="transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 dark:hover:text-white"
            >
              {isAr ? 'عن المطوّر' : 'About the Developer'}
            </button>
            <button
              type="button"
              onClick={onSignInClick}
              className="transition-colors hover:text-slate-950 hover:underline hover:underline-offset-4 dark:hover:text-white"
            >
              {isAr ? 'تسجيل الدخول' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
