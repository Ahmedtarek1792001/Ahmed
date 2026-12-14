import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Layers,
  LayoutGrid,
  LogIn,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { BrandLogo } from './BrandLogo';

interface AboutDeveloperViewProps {
  lang: Language;
  setLang: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  onBackHome: () => void;
  onSignInClick: () => void;
  isAuthenticated?: boolean;
  brandTitle?: string;
  logoDataUrl?: string;
}

const OFFICIAL_WEBSITE_URL = 'https://byahmedtarek.online';

export const AboutDeveloperView: React.FC<AboutDeveloperViewProps> = ({
  lang,
  setLang,
  theme,
  toggleTheme,
  onBackHome,
  onSignInClick,
  isAuthenticated = false,
  brandTitle,
  logoDataUrl,
}) => {
  const isAr = lang === 'ar';
  const BackArrow = isAr ? ArrowRight : ArrowLeft;
  const resolvedBrandTitle =
    brandTitle?.trim() ||
    (isAr ? 'نظام إدارة الحركة والنقل' : 'Fleet & Transport Operations');

  const capabilities = isAr
    ? [
        {
          num: '01',
          icon: LayoutGrid,
          title: 'تصميم وهندسة واجهات التشغيل الميداني',
          desc: 'تطوير تجربة استخدام عربية واضحة وسريعة لقراءة بيانات الأسطول والسائقين والتوازيع دون تعقيد.',
        },
        {
          num: '02',
          icon: Layers,
          title: 'تطوير الأنظمة السحابية وإدارة البيانات',
          desc: 'ربط لحظي وآمن بين الورديات والمشرفين عبر Firebase مع الحفاظ على خصوصية بيانات كل منشأة.',
        },
        {
          num: '03',
          icon: Smartphone,
          title: 'توافق كامل مع الهاتف والكمبيوتر وPWA',
          desc: 'تجربة مرنة تعمل بنفس الكفاءة من المكتب أو من الميدان مع دعم التثبيت وطباعة تقارير A4.',
        },
        {
          num: '04',
          icon: ShieldCheck,
          title: 'موثوقية الأداء وبنية SEO نظيفة',
          desc: 'هيكلة برمجية متوازنة تجمع بين سرعة الاستجابة، حماية الوصول، وجاهزية محركات البحث.',
        },
      ]
    : [
        {
          num: '01',
          icon: LayoutGrid,
          title: 'Operational Interface Design & Architecture',
          desc: 'Crafting fast, legible bilingual workflows tailored for dispatch teams, truck fleets, and daily supervision.',
        },
        {
          num: '02',
          icon: Layers,
          title: 'Real-Time Cloud Systems & Data Governance',
          desc: 'Reliable synchronization across shifts and authorized supervisors backed by structured Firebase access rules.',
        },
        {
          num: '03',
          icon: Smartphone,
          title: 'Responsive Desktop, Mobile & PWA Readiness',
          desc: 'Consistent usability from desktop dispatch desks to mobile phones in the yard, including A4 print output.',
        },
        {
          num: '04',
          icon: ShieldCheck,
          title: 'Engineering Quality & Search Standards',
          desc: 'Semantic structure, clean metadata, and strict separation between public identity and private operational workspaces.',
        },
      ];

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F8FAFC] text-slate-900 selection:bg-blue-600 selection:text-white dark:bg-[#070B14] dark:text-slate-100"
    >
      {/* 3-Zone Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#070B14]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          <button
            type="button"
            onClick={onBackHome}
            className="flex min-w-0 shrink-0 items-center gap-3 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <BrandLogo
              logoDataUrl={logoDataUrl}
              alt={resolvedBrandTitle}
              className="h-8 w-8 shrink-0"
              roundedClassName="rounded-lg"
            />
            <span className="truncate whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
              {resolvedBrandTitle}
            </span>
          </button>

          <nav
            aria-label={isAr ? 'تنقل صفحة المطور' : 'Developer page navigation'}
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <button
              type="button"
              onClick={onBackHome}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {isAuthenticated
                ? isAr
                  ? 'لوحة التحكم'
                  : 'Dashboard'
                : isAr
                  ? 'تسجيل الدخول'
                  : 'Sign In'}
            </button>
            <a
              href="#developer-profile"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              About the Developer
            </a>
            <a
              href="#engineering-pillars"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {isAr ? 'منهجية التصميم والتطوير' : 'Engineering Focus'}
            </a>
            <a
              href={OFFICIAL_WEBSITE_URL}
              target="_blank"
              rel="noopener noreferrer author"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              byahmedtarek.online
            </a>
          </nav>

          <div className="flex shrink-0 items-center">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-500 dark:hover:bg-blue-400 sm:px-5"
              >
                <BackArrow className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'العودة للنظام' : 'Back to System'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInClick}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-500 dark:hover:bg-blue-400 sm:px-5"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'تسجيل الدخول' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Developer Profile Hero */}
        <section
          id="developer-profile"
          className="border-b border-slate-200/80 py-12 dark:border-slate-800/80 sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <BackArrow className="h-4 w-4 shrink-0" />
                <span>
                  {isAuthenticated
                    ? isAr
                      ? 'العودة إلى لوحة التحكم'
                      : 'Back to Dashboard'
                    : isAr
                      ? 'العودة لتسجيل الدخول'
                      : 'Back to Sign In'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col justify-center lg:col-span-7">
                <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
                  About the Developer · {isAr ? 'الهوية الرقمية للمطور' : 'Developer Profile'}
                </p>

                <h1
                  className="mt-3 text-3xl font-bold leading-[1.18] tracking-tight text-slate-950 dark:text-white sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  About the Developer
                </h1>

                <div className="mt-6 space-y-2 border-y border-slate-200 py-5 dark:border-slate-800">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="text-2xl font-bold text-slate-950 dark:text-white">
                      Ahmed Tarek
                    </h2>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-lg font-semibold text-slate-700 dark:text-slate-200">
                      أحمد طارق
                    </span>
                  </div>
                  <p className="text-base font-semibold text-blue-700 dark:text-blue-400">
                    Software Designer &amp; Developer
                  </p>
                  <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">
                    مصمم ومطور نظام إدارة الحركة والنقل.
                  </p>
                </div>

                <p className="mt-6 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                  {isAr
                    ? 'يركّز التصميم والتطوير في هذا النظام على تحويل حركة التشغيل اليومية لأساطيل الشاحنات والسائقين والتوازيع إلى منصة رقمية دقيقة، سريعة، وسهلة الاستخدام على الهواتف وأجهزة الكمبيوتر، مع بنية سحابية موثوقة.'
                    : 'Focused on designing and engineering reliable web applications and operational platforms—turning daily fleet logistics, driver scheduling, and dispatch reporting into a fast, cohesive experience across desktop and mobile.'}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <a
                    href={OFFICIAL_WEBSITE_URL}
                    target="_blank"
                    rel="noopener noreferrer author"
                    className="inline-flex min-h-[48px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Globe className="h-4 w-4 shrink-0" />
                    <span dir="ltr">byahmedtarek.online</span>
                    <ExternalLink className="h-4 w-4 shrink-0" />
                  </a>

                  {!isAuthenticated && (
                    <button
                      type="button"
                      onClick={onSignInClick}
                      className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                    >
                      <LogIn className="h-4 w-4 shrink-0" />
                      <span>{isAr ? 'تسجيل الدخول للنظام' : 'Sign In to System'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Architectural Identity Card */}
              <aside className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 font-mono text-lg font-bold tracking-wider text-white dark:bg-blue-600">
                      AT
                    </div>
                    <div className="text-end font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      <div dir="ltr">byahmedtarek.online</div>
                    </div>
                  </div>

                  <dl className="mt-6 space-y-4 text-sm">
                    <div className="flex flex-col gap-1 border-b border-slate-100 pb-3.5 dark:border-slate-800/80">
                      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {isAr ? 'الاسم الرسمي' : 'Developer Name'}
                      </dt>
                      <dd className="font-bold text-slate-950 dark:text-white">
                        Ahmed Tarek · أحمد طارق
                      </dd>
                    </div>

                    <div className="flex flex-col gap-1 border-b border-slate-100 pb-3.5 dark:border-slate-800/80">
                      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {isAr ? 'التخصص المهني' : 'Discipline'}
                      </dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100">
                        Software Designer &amp; Developer
                      </dd>
                    </div>

                    <div className="flex flex-col gap-1 border-b border-slate-100 pb-3.5 dark:border-slate-800/80">
                      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {isAr ? 'النظام المرتبط' : 'Project Attribution'}
                      </dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100">
                        مصمم ومطور نظام إدارة الحركة والنقل
                      </dd>
                    </div>

                    <div className="flex flex-col gap-1">
                      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {isAr ? 'الموقع الرسمي للمطور' : 'Official Website'}
                      </dt>
                      <dd>
                        <a
                          href={OFFICIAL_WEBSITE_URL}
                          target="_blank"
                          rel="noopener noreferrer author"
                          dir="ltr"
                          className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-400"
                        >
                          <span>https://byahmedtarek.online</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>

                <p className="mt-6 border-t border-slate-200 pt-5 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Designed &amp; Developed by Ahmed Tarek
                </p>
              </aside>
            </div>
          </div>
        </section>

        {/* Engineering Pillars Section */}
        <section id="engineering-pillars" className="py-14 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2
                className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                {isAr
                  ? 'معايير تصميم وتطوير نظام إدارة الحركة والنقل'
                  : 'Design & Engineering Principles'}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'تم بناء المنظومة لتجمع بين سرعة الإدخال اليومي ودقة الرقابة والتقارير.'
                  : 'Built with strict attention to operational clarity, reliable cloud sync, and mobile readiness.'}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {capabilities.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.num}
                    className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 sm:p-7"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        {item.num}
                      </span>
                      <Icon className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-slate-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                      {item.desc}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Consistent Architectural Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#060911] dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo
                logoDataUrl={logoDataUrl}
                alt={resolvedBrandTitle}
                className="h-7 w-7 shrink-0"
                roundedClassName="rounded-lg"
              />
              <span className="font-bold text-slate-900 dark:text-white">
                {resolvedBrandTitle}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Designed &amp; Developed by{' '}
              <a
                href={OFFICIAL_WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer author"
                className="font-semibold text-slate-900 underline-offset-4 hover:underline dark:text-white"
              >
                Ahmed Tarek
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={toggleTheme}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label={
                theme === 'dark'
                  ? isAr
                    ? 'التبديل للوضع الفاتح'
                    : 'Switch to light mode'
                  : isAr
                    ? 'التبديل للوضع الداكن'
                    : 'Switch to dark mode'
              }
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              <span>
                {theme === 'dark'
                  ? isAr
                    ? 'الوضع الفاتح'
                    : 'Light'
                  : isAr
                    ? 'الوضع الداكن'
                    : 'Dark'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{isAr ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
            >
              <BackArrow className="h-3.5 w-3.5" />
              <span>
                {isAuthenticated
                  ? isAr
                    ? 'العودة للنظام'
                    : 'Back to System'
                  : isAr
                    ? 'العودة لتسجيل الدخول'
                    : 'Back to Sign In'}
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
