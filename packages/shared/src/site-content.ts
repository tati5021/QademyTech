import type { CourseSummary } from './catalog';

/**
 * What staff change on the site without a code release (FR-ADM-010), at Admin › Site content: the home page's banners,
 * its row of featured courses, and landing pages for search engines at /topics/<address>. For super admins and content
 * moderators. Every change shows on the site at once.
 */
export const SITE_LIMITS = {
  banners: 8,
  bannerTitle: 80,
  bannerBody: 240,
  buttonLabel: 40,
  link: 300,
  featured: 10,
  pages: 200,
  pageAddress: 80,
  pageHeading: 100,
  /** Search engines show about this much of a title and a description. */
  seoTitle: 70,
  seoDescription: 170,
  pageBody: 10_000,
  pageCourses: 24,
} as const;

/** The drawn pictures a banner can have. */
export const BANNER_ARTS = ['learn', 'certificate', 'teach'] as const;
export type BannerArt = (typeof BANNER_ARTS)[number];
export const BANNER_ART_LABEL: Record<BannerArt, string> = { learn: 'Learning', certificate: 'Certificate', teach: 'Teaching' };

export interface BannerInput {
  title: string;
  body: string;
  buttonLabel: string;
  /** A page of this site, such as /courses?category=ai. */
  link: string;
  art: BannerArt;
  visible: boolean;
}
/** A banner as the home page shows it. */
export type HomeBanner = Omit<BannerInput, 'visible'> & { id: string };
export type AdminBanner = BannerInput & { id: string };

export interface LandingPageInput {
  heading: string;
  /** The title and description search engines show; the page's own title in the browser too. */
  seoTitle: string;
  seoDescription: string;
  /** Plain text: a blank line starts a paragraph, "## " a heading. */
  body: string;
  /** The category whose courses the page lists after the chosen ones, by its address; null for none. */
  category: string | null;
  /** The chosen courses' addresses, in order. */
  courses: string[];
  published: boolean;
}
export interface PickedCourse {
  slug: string;
  title: string;
  instructor: string;
  /** Not on the site while it is unpublished; it keeps its place. */
  published: boolean;
}
export interface AdminLandingPage extends Omit<LandingPageInput, 'courses'> {
  id: string;
  slug: string;
  courses: PickedCourse[];
  updatedAt: string;
}

/** Admin › Site content: GET /api/admin/site-content, and the reply to every change. */
export interface SiteContent {
  banners: AdminBanner[];
  featured: PickedCourse[];
  pages: AdminLandingPage[];
  /** Every category a landing page can list, subcategories as "Programming › Python". */
  categories: { slug: string; name: string }[];
}

/** GET /api/catalog/pages/:slug. */
export interface LandingPage {
  slug: string;
  heading: string;
  seoTitle: string;
  seoDescription: string;
  body: string;
  published: boolean;
  category: { slug: string; name: string } | null;
  courses: CourseSummary[];
}

export const SiteContentErrorCode = {
  INVALID: 'SITE_CONTENT_INVALID',
  NOT_FOUND: 'SITE_CONTENT_NOT_FOUND',
  /** The home page always has a banner: it carries the page's main heading. */
  LAST_BANNER: 'LAST_BANNER',
  LIMIT: 'SITE_CONTENT_LIMIT',
  /** The banners or their order changed meanwhile. */
  CHANGED: 'SITE_CONTENT_CHANGED',
  ADDRESS_TAKEN: 'LANDING_ADDRESS_TAKEN',
  UNKNOWN_COURSE: 'SITE_CONTENT_UNKNOWN_COURSE',
  UNKNOWN_CATEGORY: 'SITE_CONTENT_UNKNOWN_CATEGORY',
} as const;

const ADDRESS = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Whether a link is to a page of this site: never "//elsewhere", "/\elsewhere" or "javascript:". */
export const isSitePath = (link: string) => /^\/(?![/\\])[^\s\\\u0000-\u001f]*$/.test(link);

/** "Learn Python in 2027!" as "learn-python-in-2027". */
export const landingAddress = (heading: string) =>
  heading
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SITE_LIMITS.pageAddress)
    .replace(/^-+|-+$/g, '');

const line = (s: string) => s.replace(/\s+/g, ' ').trim();
const needs = (value: string, name: string, max: number): string | null =>
  !value ? `Give the ${name}.` : value.length > max ? `The ${name} can have at most ${max.toLocaleString('en-IN')} characters.` : null;

/** Spaces tidied, so what is checked is what is kept. */
export const cleanBanner = (b: BannerInput): BannerInput => ({ title: line(b.title), body: line(b.body), buttonLabel: line(b.buttonLabel), link: b.link.trim(), art: b.art, visible: b.visible });

/** Why a (cleaned) banner can't be saved, or null. */
export function bannerProblem(b: BannerInput): string | null {
  return (
    needs(b.title, 'title', SITE_LIMITS.bannerTitle) ??
    needs(b.body, 'text', SITE_LIMITS.bannerBody) ??
    needs(b.buttonLabel, 'button’s words', SITE_LIMITS.buttonLabel) ??
    needs(b.link, 'button’s link', SITE_LIMITS.link) ??
    (isSitePath(b.link) ? null : 'The link has to be a page on Qademy, starting with /, such as /courses.') ??
    ((BANNER_ARTS as readonly string[]).includes(b.art) ? null : 'Choose one of the pictures.')
  );
}

export const cleanLandingPage = (p: LandingPageInput): LandingPageInput => ({
  ...p,
  heading: line(p.heading),
  seoTitle: line(p.seoTitle),
  seoDescription: line(p.seoDescription),
  body: p.body.replace(/\r\n?/g, '\n').trim(),
  category: p.category || null,
  courses: [...new Set(p.courses)],
});

/** Why a (cleaned) landing page can't be saved, or null. A page may wait unpublished with nothing to list yet. */
export function landingPageProblem(p: LandingPageInput): string | null {
  return (
    needs(p.heading, 'heading', SITE_LIMITS.pageHeading) ??
    needs(p.seoTitle, 'title for search engines', SITE_LIMITS.seoTitle) ??
    needs(p.seoDescription, 'description for search engines', SITE_LIMITS.seoDescription) ??
    (p.body.length > SITE_LIMITS.pageBody ? `The text can have at most ${SITE_LIMITS.pageBody.toLocaleString('en-IN')} characters.` : null) ??
    (p.courses.length > SITE_LIMITS.pageCourses ? `Choose at most ${SITE_LIMITS.pageCourses} courses.` : null) ??
    (p.published && !p.category && p.courses.length === 0 ? 'Choose a category or some courses before publishing the page.' : null)
  );
}

export function landingAddressProblem(slug: string): string | null {
  if (!slug) return 'Give the page’s address.';
  if (slug.length > SITE_LIMITS.pageAddress) return `The address can have at most ${SITE_LIMITS.pageAddress} characters.`;
  return ADDRESS.test(slug) ? null : 'The address can have small letters, digits and single hyphens between them, such as learn-python.';
}

export type LandingBlock = { kind: 'heading' | 'paragraph'; text: string };

/** A landing page's text as headings and paragraphs, shown as plain text (nothing in it is HTML). */
export function landingBlocks(body: string): LandingBlock[] {
  const blocks: LandingBlock[] = [];
  let open: string[] = [];
  const close = () => {
    if (open.length) blocks.push({ kind: 'paragraph', text: open.join(' ') });
    open = [];
  };
  for (const raw of body.split(/\r\n?|\n/)) {
    const text = raw.trim();
    const heading = /^##\s+(.+)$/.exec(text);
    if (heading || !text) close();
    if (heading) blocks.push({ kind: 'heading', text: heading[1] });
    else if (text) open.push(text);
  }
  close();
  return blocks;
}
