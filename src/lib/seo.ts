export const DEVELOPER_NAME_EN = 'Ahmed Tarek';
export const DEVELOPER_NAME_AR = 'أحمد طارق';
export const DEVELOPER_ROLE = 'Software Developer';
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
      ? 'مطوّر برمجيات — مصمم ومطوّر نظام MADA (نظام إدارة الحركة والنقل).'
      : 'Software Developer — Designer & Developer of MADA.',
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
    name: DEVELOPER_NAME_EN,
    alternateName: `${DEVELOPER_NAME_EN} — ${DEVELOPER_ROLE}`,
    inLanguage: ['ar', 'en'],
    creator: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
    publisher: { '@id': `${DEVELOPER_SITE_ORIGIN}/#person` },
  };

  if (mode === 'home-portfolio') {
    const canonicalUrl = `${cleanOrigin}/`;
    const title = isAr
      ? 'Ahmed Tarek | مطوّر برمجيات — Software Developer'
      : 'Ahmed Tarek | Software Developer';
    const description = isAr
      ? 'الصفحة الشخصية للمطوّر Ahmed Tarek (أحمد طارق) — Software Developer، مصمم ومطوّر نظام MADA. الموقع الرسمي: https://byahmedtarek.online'
      : 'Personal developer profile of Ahmed Tarek — Software Developer, creator of MADA. Official site: https://byahmedtarek.online';

    return {
      isIndexable: true,
      robots: INDEXABLE_ROBOTS,
      title,
      description,
      ogType: 'profile',
      ogUrl: canonicalUrl,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: 'Ahmed Tarek — Software Developer',
      siteName: DEVELOPER_NAME_EN,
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
      ? `عن المطوّر | ${DEVELOPER_NAME_AR} (${DEVELOPER_NAME_EN}) — ${DEVELOPER_ROLE}`
      : `About the Developer | ${DEVELOPER_NAME_EN} — ${DEVELOPER_ROLE}`;
    const description = isAr
      ? `${DEVELOPER_NAME_AR} (${DEVELOPER_NAME_EN}) — ${DEVELOPER_ROLE}، مصمم ومطوّر نظام MADA. الموقع الرسمي: ${DEVELOPER_SITE_ORIGIN}`
      : `${DEVELOPER_NAME_EN} (${DEVELOPER_NAME_AR}) — ${DEVELOPER_ROLE}, designer & developer of MADA. Official site: ${DEVELOPER_SITE_ORIGIN}`;

    return {
      isIndexable: true,
      robots: INDEXABLE_ROBOTS,
      title,
      description,
      ogType: 'profile',
      ogUrl: canonicalUrl,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: `${DEVELOPER_NAME_EN} — ${DEVELOPER_ROLE}`,
      siteName: DEVELOPER_NAME_EN,
      jsonLdGraph: [
        personNode,
        websiteNode,
        {
          '@type': 'ProfilePage',
          '@id': `${cleanOrigin}/about-developer#profilepage`,
          url: canonicalUrl,
          name: `About the Developer — ${DEVELOPER_NAME_EN}`,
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
    ? `${isAr ? 'تسجيل الدخول' : 'Sign In'} | ${brandTitle}`
    : `${internalPageLabel || brandTitle} | ${brandTitle}`;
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
    ogImageAlt: brandTitle,
    siteName: brandTitle,
    jsonLdGraph: [personNode],
  };
}
