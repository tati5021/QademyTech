/**
 * What search engines are given (NFR-011): the sitemap, and structured data in schema.org's words (JSON-LD). It only
 * says what the page itself shows.
 */
import type { CourseDetail } from './catalog';
import { PRIVACY_POLICY_DRAFT } from './privacy';
import { TERMS_DRAFT } from './terms';

/** The pages worth finding, from GET /api/catalog/sitemap. Dates are ISO 8601, null when not known. */
export interface SitemapData {
  courses: { slug: string; title: string; updatedAt: string | null }[];
  /** Categories with published courses; `parent` is the top category of a subcategory. */
  categories: { slug: string; name: string; parent: string | null; updatedAt: string | null }[];
  topics: { slug: string; title: string; updatedAt: string | null }[];
  paths: { slug: string; title: string; updatedAt: string | null }[];
  /** Skill tests (FR-ADV-006) and career tracks (FR-ADV-007). */
  tests?: { slug: string; title: string; updatedAt: string | null }[];
  tracks?: { slug: string; title: string; updatedAt: string | null }[];
}

/** One sitemap file may list this many addresses (sitemaps.org). */
export const SITEMAP_MAX_URLS = 50_000;

export const coursePath = (slug: string) => `/courses/${slug}`;
/** A category's own page; a subcategory's names its top category first, as the site's links do. */
export const categoryPath = (slug: string, parent?: string | null) => (parent ? `/courses?category=${parent}&sub=${slug}` : `/courses?category=${slug}`);

/** Every address in the sitemap, most important first. */
export function sitemapEntries(data: SitemapData): { path: string; updatedAt: string | null }[] {
  return [
    ...['/', '/courses', ...(data.paths.length ? ['/paths'] : []), ...(data.tracks?.length ? ['/career-tracks'] : []), ...(data.tests?.length ? ['/skill-tests'] : []), '/business', ...(PRIVACY_POLICY_DRAFT ? [] : ['/privacy']), ...(TERMS_DRAFT ? [] : ['/terms'])].map((path) => ({ path, updatedAt: null })),
    ...data.categories.map((c) => ({ path: categoryPath(c.slug, c.parent), updatedAt: c.updatedAt })),
    ...data.topics.map((t) => ({ path: `/topics/${t.slug}`, updatedAt: t.updatedAt })),
    ...data.paths.map((p) => ({ path: `/paths/${p.slug}`, updatedAt: p.updatedAt })),
    ...(data.tracks ?? []).map((t) => ({ path: `/career-tracks/${t.slug}`, updatedAt: t.updatedAt })),
    ...(data.tests ?? []).map((t) => ({ path: `/skill-tests/${t.slug}`, updatedAt: t.updatedAt })),
    ...data.courses.map((c) => ({ path: coursePath(c.slug), updatedAt: c.updatedAt })),
  ].slice(0, SITEMAP_MAX_URLS);
}

const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** /sitemap.xml (sitemaps.org). `site` is the site's address without a last slash. */
export function sitemapXml(site: string, data: SitemapData): string {
  const urls = sitemapEntries(data).map((e) => `<url><loc>${xmlText(site + e.path)}</loc>${e.updatedAt ? `<lastmod>${xmlText(e.updatedAt)}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Pages for one person only, which search engines needn't ask for. Those with noindex aren't here: it has to be read. */
export const ROBOTS_DISALLOW = ['/admin', '/account', '/cart', '/learn/', '/learn-player/', '/course-preview/', '/my-learning', '/notifications', '/purchases', '/wishlist', '/achievements'];

/** /robots.txt; without the site's address it can't name the sitemap. */
export const robotsText = (site: string | null) =>
  ['User-agent: *', ...ROBOTS_DISALLOW.map((p) => `Disallow: ${p}`), ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []), ''].join('\n');

/** JSON for a script element: "<" is escaped, so no text can close the element. */
export const jsonLdText = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

type JsonLd = Record<string, unknown>;

export function siteJsonLd(site: string): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${site}/#organization`, name: 'Qademy', url: `${site}/` },
      { '@type': 'WebSite', '@id': `${site}/#website`, name: 'Qademy', url: `${site}/`, publisher: { '@id': `${site}/#organization` } },
    ],
  };
}

export function breadcrumbJsonLd(site: string, crumbs: { name: string; path: string }[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${site}${c.path}` })),
  };
}

/** The courses a page lists, in its order. */
export function courseListJsonLd(site: string, slugs: string[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: slugs.map((slug, i) => ({ '@type': 'ListItem', position: i + 1, url: `${site}${coursePath(slug)}` })),
  };
}

const LEVELS = { BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' } as const;

/** A short description: the subtitle, or the start of the description, or a plain sentence. */
export function courseDescription(course: Pick<CourseDetail, 'title' | 'subtitle' | 'description'>, max = 300): string {
  const text = (course.subtitle?.trim() || course.description?.trim() || `${course.title}, an online course on Qademy.`).replace(/\s+/g, ' ');
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : undefined)}…`;
}

/** schema.org Course. The price is the one the page shows, and a rating is given only once there are reviews. */
export function courseJsonLd(site: string, course: CourseDetail): JsonLd {
  const url = `${site}${coursePath(course.slug)}`;
  const minutes = Math.round(course.stats?.minutes ?? 0);
  const price = course.sale?.priceMinor ?? course.priceMinor;
  const level = LEVELS[course.level as keyof typeof LEVELS];
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    '@id': `${url}#course`,
    url,
    name: course.title,
    description: courseDescription(course),
    provider: { '@type': 'Organization', '@id': `${site}/#organization`, name: 'Qademy', url: `${site}/` },
    inLanguage: course.language,
    ...(level ? { educationalLevel: level } : {}),
    ...(course.thumbnailUrl ? { image: new URL(course.thumbnailUrl, `${site}/`).href } : {}),
    ...(course.updatedAt ? { dateModified: course.updatedAt } : {}),
    ...(course.outcomes.length ? { teaches: course.outcomes } : {}),
    ...(course.requirements.length ? { coursePrerequisites: course.requirements } : {}),
    ...(course.ratingCount > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Math.round(course.ratingAvg * 10) / 10, ratingCount: course.ratingCount, bestRating: 5, worstRating: 1 } }
      : {}),
    offers: { '@type': 'Offer', url, category: price === 0 ? 'Free' : 'Paid', price: price / 100, priceCurrency: course.currency },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      instructor: { '@type': 'Person', name: course.instructorProfile.name },
      ...(minutes > 0 ? { courseWorkload: `PT${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)}H` : ''}${minutes % 60 ? `${minutes % 60}M` : ''}` } : {}),
    },
  };
}
