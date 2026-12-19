export const DEVELOPER_NAME_EN = 'Ahmed Tarek';
export const DEVELOPER_NAME_AR = 'أحمد طارق';
export const DEVELOPER_ROLE = 'Software Developer';
export const OFFICIAL_SITE_NAME = 'نظام إدارة الحركة والنقل | Ahmed Tarek';
export const OFFICIAL_SYSTEM_NAME_AR = 'نظام إدارة الحركة والنقل';
export const OFFICIAL_SYSTEM_NAME_EN = 'Fleet & Transport Operations System';
export const DEVELOPER_SITE_ORIGIN = 'https://byahmedtarek.online';
export const DEVELOPER_FACEBOOK_URL = 'https://www.facebook.com/share/18Ze1eLY4p/';
export const DEVELOPER_LINKEDIN_URL = 'https://www.linkedin.com/in/ahmed-tarek179';
export const DEVELOPER_WHATSAPP_URL = 'https://wa.me/201014017684';

export const INDEXABLE_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1';
export const NOINDEX_ROBOTS = 'noindex, nofollow, noarchive';

export type SeoRouteMode = 'home-portfolio' | 'about-developer' | 'login' | 'internal';

export interface ResolvePageSeoInput {
  mode: SeoRouteMode;
  lang: 'ar' | 'en';
  origin: string;
  pathname: string;
  brandTitle: string;
  internalPageLabel?: string;
}

export interface ResolvedPageSeo {
  isIndexable: boolean;
  robots: string;
  title: string;
  description: string;
  ogType: 'profile' | 'website';
  ogUrl: string;
  canonicalUrl: string | null;
  ogImageUrl: string;
  ogImageAlt: string;
  siteName: string;
  jsonLdGraph: Record<string, unknown>[];
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function resolvePageSeo(input: ResolvePageSeoInput): ResolvedPageSeo {
  const { mode, lang, pathname, brandTitle, internalPageLabel } = input;
  const cleanOrigin = stripTrailingSlash(input.origin || DEVELOPER_SITE_ORIGIN);
  const ogImageUrl = `${cleanOrigin}/og-cover.jpg`;
  const isAr = lang === 'ar';

  const personNode: Record<string, unknown> = {
    '@type': 'Person',
    '@id': `${DEVELOPER_SITE_ORIGIN}/#person`,
    name: DEVELOPER_NAME_EN,
    alternateName: DEVELOPER_NAME_AR,
    jobTitle: DEVELOPER_ROLE,
    description: isAr
      ? `مطوّر برمجيات — مصمم ومطوّر ${OFFICIAL_SYSTEM_NAME_AR}.`
      : `${DEVELOPER_ROLE} — Designer & Developer of ${OFFICIAL_SYSTEM_NAME_EN}.`,
    url: DEVELOPER_SITE_ORIGIN,
    sameAs: [
      DEVELOPER_SITE_ORIGIN,
      DEVELOPER_LINKEDIN_URL,
      DEVELOPER_FACEBOOK_URL,
    ],
  };

  const websiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': `${cleanOrigin}/#website`,
    url: `${cleanOrigin}/`,
    name: OFFICIAL_SITE_NAME,
    alternateName: `${DEVELOPER_NAME_EN} — ${DEVELOPER_ROLE}`,
    inLanguage: ['ar', 'en'],
    creator: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
    publisher: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
  };

  if (mode === 'home-portfolio') {
    const canonicalUrl = `${cleanOrigin}/`;
    const title = OFFICIAL_SITE_NAME;
    const description = isAr
      ? `الصفحة الشخصية للمطوّر ${DEVELOPER_NAME_EN} (${DEVELOPER_NAME_AR}) — ${DEVELOPER_ROLE}، مصمم ومطوّر ${OFFICIAL_SYSTEM_NAME_AR}. الموقع الرسمي: ${DEVELOPER_SITE_ORIGIN}`
      : `Personal developer profile of ${DEVELOPER_NAME_EN} — ${DEVELOPER_ROLE}, designer & developer of ${OFFICIAL_SYSTEM_NAME_EN}. Official site: ${DEVELOPER_SITE_ORIGIN}`;

    return {
      isIndexable: true,
      robots: INDEXABLE_ROBOTS,
      title,
      description,
      ogType: 'profile',
      ogUrl: canonicalUrl,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: OFFICIAL_SITE_NAME,
      siteName: OFFICIAL_SITE_NAME,
      jsonLdGraph: [
        personNode,
        websiteNode,
        {
          '@type': 'ProfilePage',
          '@id': `${cleanOrigin}/#profilepage`,
          url: canonicalUrl,
          name: title,
          inLanguage: ['ar', 'en'],
          isPartOf: { '@id': `${cleanOrigin}/#website` },
          mainEntity: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
        },
      ],
    };
  }

  if (mode === 'about-developer') {
    const canonicalUrl = `${cleanOrigin}/about-developer`;
    const title = isAr
      ? `عن المطوّر | ${OFFICIAL_SITE_NAME}`
      : `About the Developer | ${OFFICIAL_SITE_NAME}`;
    const description = isAr
      ? `${DEVELOPER_NAME_AR} (${DEVELOPER_NAME_EN}) — ${DEVELOPER_ROLE}، مصمم ومطوّر ${OFFICIAL_SYSTEM_NAME_AR}. الموقع الرسمي: ${DEVELOPER_SITE_ORIGIN}`
      : `${DEVELOPER_NAME_EN} (${DEVELOPER_NAME_AR}) — ${DEVELOPER_ROLE}, designer & developer of ${OFFICIAL_SYSTEM_NAME_EN}. Official site: ${DEVELOPER_SITE_ORIGIN}`;

    return {
      isIndexable: true,
      robots: INDEXABLE_ROBOTS,
      title,
      description,
      ogType: 'profile',
      ogUrl: canonicalUrl,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: OFFICIAL_SITE_NAME,
      siteName: OFFICIAL_SITE_NAME,
      jsonLdGraph: [
        personNode,
        websiteNode,
        {
          '@type': 'ProfilePage',
          '@id': `${cleanOrigin}/about-developer#profilepage`,
          url: canonicalUrl,
          name: title,
          inLanguage: ['ar', 'en'],
          isPartOf: { '@id': `${cleanOrigin}/#website` },
          mainEntity: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
        },
      ],
    };
  }

  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const isLogin = mode === 'login';
  const title = isLogin
    ? `${isAr ? 'تسجيل الدخول' : 'Sign In'} | ${OFFICIAL_SITE_NAME}`
    : `${internalPageLabel || brandTitle} | ${OFFICIAL_SITE_NAME}`;
  const description = isAr
    ? 'مساحة تشغيل خاصة — Designed & Developed by Ahmed Tarek.'
    : 'Private operational workspace — Designed & Developed by Ahmed Tarek.';

  return {
    isIndexable: false,
    robots: NOINDEX_ROBOTS,
    title,
    description,
    ogType: 'website',
    ogUrl: `${cleanOrigin}${normalizedPath}`,
    canonicalUrl: null,
    ogImageUrl,
    ogImageAlt: OFFICIAL_SITE_NAME,
    siteName: OFFICIAL_SITE_NAME,
    jsonLdGraph: [personNode],
  };
}
