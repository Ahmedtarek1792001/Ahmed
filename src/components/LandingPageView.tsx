import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  Globe,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  Truck,
  Users,
} from 'lucide-react';
import { Language } from '../types/fleet';
import { PWAEnvironmentState } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import heroPortYardImg from '../assets/images/hero_port_dispatch_yard_1797091360684.jpg';
import dispatchTabletImg from '../assets/images/dispatch_operations_tablet_1797091362155.jpg';
import highwayConvoyImg from '../assets/images/fleet_highway_convoy_1795620232249.jpg';

interface LandingPageViewProps {
  lang: Language;
  setLang: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  onSignInClick: () => void;
  onOpenDeveloperPage?: () => void;
  pwa?: PWAEnvironmentState;
  brandTitle?: string;
  managedByName?: string;
  logoDataUrl?: string;
}

interface MediaFrameProps {
  src: string;
  alt: string;
  aspectClassName?: string;
  imgClassName?: string;
  fallbackTitle: string;
}

const MediaFrame: React.FC<MediaFrameProps> = ({
  src,
  alt,
  aspectClassName = 'aspect-video',
  imgClassName = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 dark:border-slate-800 ${aspectClassName}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-6 text-center text-slate-200">
          <Truck className="h-10 w-10 text-blue-400" />
          <span className="text-sm font-semibold">{fallbackTitle}</span>
        </div>
      )}
    </div>
  );
};

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  lang,
  setLang,
  theme,
  toggleTheme,
  onSignInClick,
  onOpenDeveloperPage,
  pwa,
  brandTitle,
  managedByName,
  logoDataUrl,
}) => {
  const isAr = lang === 'ar';
  const ArrowDir = isAr ? ArrowLeft : ArrowRight;

  const resolvedTitle =
    brandTitle?.trim() ||
    (isAr ? 'نظام إدارة الحركة والنقل' : 'Fleet & Transport Operations');
  const resolvedManager =
    managedByName?.trim() || (isAr ? 'أحمد طارق' : 'Ahmed Tarek');

  const copy = isAr
    ? {
        navOverview: 'الرئيسية',
        navFleet: 'الأسطول والسائقون',
        navDispatch: 'التوازيع والتقارير',
        navAbout: 'عن النظام',
        navDeveloper: 'عن المطور',
        signInCta: 'تسجيل الدخول',
        exploreCta: 'استعراض أقسام النظام',
        heroKicker: 'منصة تشغيل ميدانية · أسطول الشاحنات والنقل الثقيل',
        heroTitle: 'نظام إدارة الحركة والنقل بتنظيم دقيق من البوابة حتى التقرير',
        heroSubtitle:
          'منصة تشغيل متكاملة لمتابعة أسطول السيارات والشاحنات، تنظيم وتفويض السائقين، تسجيل التوازيع والنقلات اليومية، واستخراج تقارير التشغيل بوضوح وسرعة على الكمبيوتر والهاتف.',
        heroMeta:
          'إدارة الأسطول والتراخيص · التوازيع والنقلات اليومية · تقارير يومية وأسبوعية جاهزة للطباعة',
        heroImgAlt:
          'ساحة شاحنات نقل ثقيل وقلابات وتريلات في محطة تشغيل لوجستية وقت الغروب',
        modules: [
          {
            num: '01',
            title: 'إدارة أسطول السيارات والشاحنات',
            summary: 'متابعة القلابات والتريلات، حالات الجاهزية، وتنبيهات التراخيص.',
          },
          {
            num: '02',
            title: 'إدارة وتفويض السائقين',
            summary: 'دليل السائقين، التفرغ والإجازات، وأرشفة التراخيص وتفويض السائقين للميناء.',
          },
          {
            num: '03',
            title: 'تسجيل ومتابعة التوازيع والنقلات',
            summary: 'الورديات الصباحية والمسائية، الأوزان، والوجهات بالتوزيع العادل.',
          },
          {
            num: '04',
            title: 'متابعة التشغيل والتقارير اليومية',
            summary: 'تقارير اليوم والأسبوع والتخزين الداخلي وملخصات واتساب الفورية.',
          },
        ],
        sectionCapabilitiesTitle: 'أقسام التشغيل الأساسية داخل المنظومة',
        sectionCapabilitiesDesc:
          'كل أداة في النظام مصممة لتعمل بانسجام مع حركة التشغيل اليومية دون تعقيد إداري.',
        fleetCardNum: '01',
        fleetCardTitle: 'إدارة أسطول السيارات والشاحنات',
        fleetCardDesc:
          'سجل مركزي موحد لكافة مركبات الأسطول من قلابات وفرش وتريلات بأكواد التشغيل وأرقام اللوحات، مع تحكم مباشر في حالة كل سيارة (متاح للتشغيل، صيانة، أو متوقفة) وتنبيه مبكر قبل انتهاء رخصة المركبة.',
        fleetCardPoints: [
          'تصنيف فوري لنوع الشاحنة وحالة الجاهزية التشغيلية',
          'رصد عدد النقلات والأطنان المحققة لكل مركبة خلال اليوم',
          'تنبيهات صلاحية تراخيص السيارات لمنع توقف الحركة المفاجئ',
        ],
        fleetImgAlt: 'قافلة شاحنات نقل ثقيل تتحرك على طريق ساحلي سريع',
        driversCardNum: '02',
        driversCardTitle: 'إدارة وتفويض السائقين والتراخيص',
        driversCardDesc:
          'متابعة حالة السائقين وتوزيعهم بين الورديات بوضوح، مع حفظ بيانات التواصل وأرشفة صور رخص القيادة وإصدار تفويض السائقين بصيغة رسمية جاهزة للطباعة.',
        driversCardPoints: [
          'دليل منظم للسائقين مع تمييز المتاح ومن في إجازة',
          'حفظ واسترجاع صور الرخص والبيانات لتسهيل المراجعة لاحقاً',
          'نموذج تفويض السائقين للميناء احترافي جاهز للطباعة بمقاس A4',
        ],
        tripsCardNum: '03',
        tripsCardTitle: 'تسجيل ومتابعة التوازيع والنقلات',
        tripsCardDesc:
          'توثيق دقيق لكل نقلة بالوردية الصباحية أو المسائية، وتحديد السيارة والسائق ونوع الخام أو الحمولة والوجهة والوزن بالطن، مع نظام ترشيح نقاط عادل يوازن الأحمال بين السيارات المتاحة.',
        tripsCardPoints: [
          'نظام عادل للتوازيع حسب نقاط المسار (قصير · متوسط · طويل)',
          'ربط مباشر بين الوجهات المعتمدة والخامات والناقلين',
          'تعديل ومراجعة سريعة لأي نقلة أو حركة تخزين داخلي',
        ],
        reportsCardNum: '04',
        reportsCardTitle: 'متابعة التشغيل والتقارير اليومية',
        reportsCardDesc:
          'لوحة قراءة تشغيلية تلخص إجمالي النقلات والأطنان وحركة التخزين الداخلي والتقارير الأسبوعية، مع إمكانية نسخ ملخص واتساب منسق بضغطة زر أو طباعة كشف تشغيل كامل.',
        reportsCardPoints: [
          'تقارير يومية وأسبوعية وسجل تخزين داخلي متكامل',
          'نسخ ملخص التشغيل اليومي للواتساب وتصدير نسخ احتياطية',
          'قوالب طباعة واضحة بمقاس A4 لأعمال المراجعة والاعتماد',
        ],
        reportsImgAlt:
          'مشرف حركة ونقل يراجع تقارير الأسطول والتوازيع عبر جهاز لوحي داخل غرفة التشغيل',
        aboutTitle: 'نبذة عن النظام ومميزاته',
        aboutLead:
          'تم تطوير نظام إدارة الحركة والنقل ليكون أداة العمل اليومية لإدارات النقل والأساطيل، حيث يجمع بين بساطة التسجيل الميداني ودقة الرقابة التشغيلية في بيئة سحابية آمنة.',
        aboutBody:
          'يعتمد النظام على صلاحيات دخول محكمة عبر Firebase لحماية بيانات الشركة والتوازيع، مع تزامن لحظي بين المشرفين في الورديات المختلفة دون الحاجة لتثبيت برامج معقدة أو جداول متفرقة.',
        advantages: [
          {
            title: 'تزامن سحابي وصلاحيات وصول محددة',
            desc: 'بيانات الأسطول والتوازيع محفوظة ومحدثة لحظياً بين المشرفين تحت إدارة حساب المالك فقط.',
          },
          {
            title: 'واجهة عربية سريعة متوافقة مع الهاتف والكمبيوتر',
            desc: 'يعمل بسلاسة من المكتب أو من الميدان عبر الهاتف مع إمكانية تثبيته كتطبيق على الجهاز.',
          },
          {
            title: 'منع تداخل البيانات وحفظ الأرشيف التشغيلي',
            desc: 'دليل موحد للوجهات والعملاء وتراخيص السائقين يضمن سرعة الإدخال وخلو التقارير من الأخطاء.',
          },
          {
            title: 'مخرجات جاهزة للمشاركة والاعتماد',
            desc: 'ملخصات يومية جاهزة للإرسال عبر واتساب وتقارير قابلة للطباعة المباشرة بنظام A4.',
          },
        ],
        closingTitle: 'ابدأ إدارة أسطولك وحركة النقل من لوحة تشغيل واحدة',
        closingDesc:
          'سجّل الدخول بحسابك المصرح أو برابط الدعوة للوصول إلى لوحة التحكم وبيانات الأسطول والتوازيع.',
        managedBy: 'تحت إدارة',
        copyrightSuffix: 'جميع الحقوق محفوظة',
      }
    : {
        navOverview: 'Overview',
        navFleet: 'Fleet & Drivers',
        navDispatch: 'Trips & Reports',
        navAbout: 'About',
        navDeveloper: 'About the Developer',
        signInCta: 'Sign In',
        exploreCta: 'Explore Modules',
        heroKicker: 'Field Operations Platform · Heavy Fleet & Dispatch',
        heroTitle:
          'Transport & Fleet Management Built for Clear Gate-to-Report Control',
        heroSubtitle:
          'A unified operations workspace to manage trucks and tippers, organize drivers and port authorizations, log shifts and trips fairly, and generate daily operational reports on desktop and mobile.',
        heroMeta:
          'Fleet & License Tracking · Fair Trip Dispatch · Print-Ready Daily & Weekly Reports',
        heroImgAlt:
          'Commercial flatbed and tipper truck fleet staged at a logistics terminal at golden hour',
        modules: [
          {
            num: '01',
            title: 'Vehicle & Truck Fleet Management',
            summary: 'Track tippers, flatbeds, availability status, and license renewals.',
          },
          {
            num: '02',
            title: 'Driver Directory & Authorizations',
            summary: 'Manage driver rosters, availability, license archives, and A4 permits.',
          },
          {
            num: '03',
            title: 'Trip Logging & Fair Dispatch',
            summary: 'Record morning/night shifts, tonnage, destinations, and point rotation.',
          },
          {
            num: '04',
            title: 'Operations & Daily Reports',
            summary: 'Monitor daily, weekly, and internal storage logs with instant summaries.',
          },
        ],
        sectionCapabilitiesTitle: 'Core Operational Modules',
        sectionCapabilitiesDesc:
          'Every screen works together around daily transport movement without administrative clutter.',
        fleetCardNum: '01',
        fleetCardTitle: 'Vehicle & Truck Fleet Management',
        fleetCardDesc:
          'Centralized fleet registry covering tippers, flatbeds, and tractors with operational codes, plate numbers, live status controls (available, maintenance, stopped), and advance vehicle license expiry alerts.',
        fleetCardPoints: [
          'Instant classification by truck type and operational readiness',
          'Real-time daily trip and tonnage counters per vehicle',
          'Advance vehicle license expiry warnings to prevent gate delays',
        ],
        fleetImgAlt: 'Commercial transport trucks moving along a coastal highway corridor',
        driversCardNum: '02',
        driversCardTitle: 'Driver Management, Licenses & Authorizations',
        driversCardDesc:
          'Keep driver availability and leave status organized, archive driver license files for quick review, and issue clean A4-formatted port dispatch authorizations.',
        driversCardPoints: [
          'Structured driver roster distinguishing active and on-leave drivers',
          'Saved license images and structured driver records for fast lookup',
          'Official A4 port authorization layout ready for instant printing',
        ],
        tripsCardNum: '03',
        tripsCardTitle: 'Trip Logging & Dispatch Tracking',
        tripsCardDesc:
          'Accurate shift-by-shift trip recording linking truck, driver, cargo material, destination, and tonnage—guided by fair point-based allocation across available units.',
        tripsCardPoints: [
          'Fair point-based dispatch (short, medium, long haul balance)',
          'Unified catalog of approved destinations, materials, and routes',
          'Quick trip inspection, editing, and internal yard storage tracking',
        ],
        reportsCardNum: '04',
        reportsCardTitle: 'Daily Operations & Reporting',
        reportsCardDesc:
          'Operational summaries consolidating total trips, delivered tonnage, internal storage movement, and weekly reports—with one-click WhatsApp formatting and A4 print output.',
        reportsCardPoints: [
          'Daily, weekly, and internal storage reporting views',
          'Copy-ready WhatsApp operational summaries and JSON backups',
          'Clean A4 printable sheets for supervisor handovers and audits',
        ],
        reportsImgAlt:
          'Transport supervisor reviewing daily fleet dispatch analytics on a tablet',
        aboutTitle: 'About the System & Key Advantages',
        aboutLead:
          'Designed as the daily command center for transport supervisors and fleet owners, combining rapid field logging with structured operational oversight in a secure cloud workspace.',
        aboutBody:
          'Protected by Firebase Authentication and workspace access controls, teams stay synchronized across shifts without spreadsheets or fragmented messaging.',
        advantages: [
          {
            title: 'Real-Time Cloud Sync & Role Control',
            desc: 'Fleet and trip updates sync live across authorized supervisors under workspace owner governance.',
          },
          {
            title: 'Responsive RTL/LTR Workflow & PWA Ready',
            desc: 'Built for both desktop offices and mobile field supervisors, with device installability.',
          },
          {
            title: 'Structured Directory & License Archive',
            desc: 'Shared destination catalogs and saved driver licenses reduce repetitive manual entry.',
          },
          {
            title: 'Ready-to-Share Operational Outputs',
            desc: 'Formatted WhatsApp daily summaries and crisp A4 print reports whenever management asks.',
          },
        ],
        closingTitle: 'Manage Your Entire Transport Operation in One Place',
        closingDesc:
          'Sign in with your authorized account or workspace invite to open the live fleet dashboard.',
        managedBy: 'Managed by',
        copyrightSuffix: 'All rights reserved',
      };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F8FAFC] text-slate-900 selection:bg-blue-600 selection:text-white dark:bg-[#070B14] dark:text-slate-100"
    >
      {/* Clean 3-Zone Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#070B14]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Brand Mark + Single-Line Wordmark */}
          <a
            href="#overview"
            className="flex min-w-0 shrink-0 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
          >
            <BrandLogo
              logoDataUrl={logoDataUrl}
              alt={resolvedTitle}
              className="h-8 w-8 shrink-0"
              roundedClassName="rounded-lg"
            />
            <span className="truncate whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
              {resolvedTitle}
            </span>
          </a>

          {/* Zone 2: Navigation Links */}
          <nav
            aria-label={isAr ? 'التنقل الرئيسي' : 'Primary navigation'}
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <a
              href="#overview"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {copy.navOverview}
            </a>
            <a
              href="#fleet"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {copy.navFleet}
            </a>
            <a
              href="#dispatch"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {copy.navDispatch}
            </a>
            <a
              href="#about"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
            >
              {copy.navAbout}
            </a>
            {onOpenDeveloperPage && (
              <a
                href="/about-developer"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenDeveloperPage();
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-950 hover:underline hover:underline-offset-8 dark:hover:text-white"
              >
                {copy.navDeveloper}
              </a>
            )}
          </nav>

          {/* Zone 3: Single Primary Sign-In CTA */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onSignInClick}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus-visible:ring-offset-[#070B14] sm:px-5"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>{copy.signInCta}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Section 1: Hero Split + 4-Module Architectural Strip */}
        <section
          id="overview"
          className="border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="mx-auto max-w-7xl px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pb-20 lg:pt-16">
            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
              {/* Hero Editorial Copy */}
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="mb-3 text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
                  {copy.heroKicker}
                </p>

                <h1
                  className="text-3xl font-bold leading-[1.18] tracking-tight text-slate-950 dark:text-white sm:text-4xl lg:text-[2.85rem]"
                  style={{ textWrap: 'balance' }}
                >
                  {copy.heroTitle}
                </h1>

                <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                  {copy.heroSubtitle}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={onSignInClick}
                    className="inline-flex min-h-[48px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>{copy.signInCta}</span>
                    <ArrowDir className="h-4 w-4 shrink-0" />
                  </button>

                  <a
                    href="#fleet"
                    className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                  >
                    <span>{copy.exploreCta}</span>
                  </a>
                </div>

                <p className="mt-6 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {copy.heroMeta}
                </p>
              </div>

              {/* Hero Visual Showcase */}
              <div className="lg:col-span-6">
                <MediaFrame
                  src={heroPortYardImg}
                  alt={copy.heroImgAlt}
                  aspectClassName="aspect-video lg:aspect-auto lg:h-full lg:min-h-[380px]"
                  fallbackTitle={resolvedTitle}
                />
              </div>
            </div>

            {/* Horizontal 4-Column System Modules Strip */}
            <div className="mt-12 grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x lg:rtl:divide-x-reverse">
              {copy.modules.map((mod, idx) => (
                <div
                  key={mod.num}
                  className={`p-5 sm:p-6 ${
                    idx < 2 ? 'sm:border-b sm:border-slate-200 dark:sm:border-slate-800 lg:border-b-0' : ''
                  } ${
                    idx % 2 === 0 ? 'sm:border-e sm:border-slate-200 dark:sm:border-slate-800 lg:border-e-0' : ''
                  }`}
                >
                  <div className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {mod.num}
                  </div>
                  <h2 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                    {mod.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {mod.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 2: Core Capabilities Asymmetric Bento */}
        <section
          id="fleet"
          className="border-b border-slate-200/80 py-14 dark:border-slate-800/80 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2
                className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                {copy.sectionCapabilitiesTitle}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {copy.sectionCapabilitiesDesc}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 01 Fleet Management (Wide Bento Card) */}
              <article className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 lg:col-span-7">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      {copy.fleetCardNum}
                    </span>
                    <Truck className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-950 dark:text-white sm:text-2xl">
                    {copy.fleetCardTitle}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                    {copy.fleetCardDesc}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {copy.fleetCardPoints.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <MediaFrame
                  src={highwayConvoyImg}
                  alt={copy.fleetImgAlt}
                  aspectClassName="aspect-video"
                  fallbackTitle={copy.fleetCardTitle}
                />
              </article>

              {/* 02 Drivers & Authorizations */}
              <article className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      {copy.driversCardNum}
                    </span>
                    <Users className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-950 dark:text-white sm:text-2xl">
                    {copy.driversCardTitle}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                    {copy.driversCardDesc}
                  </p>
                </div>

                <ul className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                  {copy.driversCardPoints.map((pt) => (
                    <li
                      key={pt}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </article>

              {/* 03 Trips & Fair Dispatch */}
              <article
                id="dispatch"
                className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 lg:col-span-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      {copy.tripsCardNum}
                    </span>
                    <ShieldCheck className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-950 dark:text-white sm:text-2xl">
                    {copy.tripsCardTitle}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                    {copy.tripsCardDesc}
                  </p>
                </div>

                <ul className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                  {copy.tripsCardPoints.map((pt) => (
                    <li
                      key={pt}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </article>

              {/* 04 Operations & Daily Reports (Wide Bento Card) */}
              <article className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 lg:col-span-7 md:grid-cols-12">
                <div className="md:col-span-7">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      {copy.reportsCardNum}
                    </span>
                    <FileText className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-950 dark:text-white sm:text-2xl">
                    {copy.reportsCardTitle}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                    {copy.reportsCardDesc}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {copy.reportsCardPoints.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-5">
                  <MediaFrame
                    src={dispatchTabletImg}
                    alt={copy.reportsImgAlt}
                    aspectClassName="aspect-[4/3]"
                    fallbackTitle={copy.reportsCardTitle}
                  />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Section 3: About System & Advantages */}
        <section
          id="about"
          className="border-b border-slate-200/80 py-14 dark:border-slate-800/80 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-5">
                <h2
                  className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  {copy.aboutTitle}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-700 dark:text-slate-200">
                  {copy.aboutLead}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
                  {copy.aboutBody}
                </p>

                <div className="mt-7">
                  <button
                    type="button"
                    onClick={onSignInClick}
                    className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-blue-500 dark:hover:bg-blue-400"
                  >
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>{copy.signInCta}</span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800 lg:col-span-7">
                {copy.advantages.map((adv, idx) => (
                  <div key={adv.title} className="py-5 first:pt-4 last:pb-4 sm:py-6">
                    <div className="flex items-start gap-4">
                      <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        0{idx + 1}
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-slate-950 dark:text-white">
                          {adv.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {adv.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Focused Closing Sign-In Band */}
        <section className="py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-slate-900 p-7 text-white dark:border-slate-800 dark:bg-slate-900 sm:p-10 md:flex-row md:items-center">
              <div className="max-w-2xl">
                <h2
                  className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  {copy.closingTitle}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-base">
                  {copy.closingDesc}
                </p>
              </div>

              <button
                type="button"
                onClick={onSignInClick}
                className="inline-flex min-h-[48px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>{copy.signInCta}</span>
                <ArrowDir className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Architectural Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#060911] dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo
                logoDataUrl={logoDataUrl}
                alt={resolvedTitle}
                className="h-7 w-7 shrink-0"
                roundedClassName="rounded-lg"
              />
              <span className="font-bold text-slate-900 dark:text-white">
                {resolvedTitle}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>
                {copy.managedBy}{' '}
                <strong className="font-semibold text-slate-800 dark:text-slate-200">
                  {resolvedManager}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Designed &amp; Developed by{' '}
                <a
                  href="https://byahmedtarek.online"
                  target="_blank"
                  rel="noopener noreferrer author"
                  className="font-semibold text-slate-900 underline-offset-4 hover:underline dark:text-slate-100"
                >
                  Ahmed Tarek
                </a>
              </span>
              {onOpenDeveloperPage && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <a
                    href="/about-developer"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenDeveloperPage();
                    }}
                    className="font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-400"
                  >
                    About the Developer
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pwa && <PWAInstallButton lang={lang} pwa={pwa} />}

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
              onClick={onSignInClick}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{copy.signInCta}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
