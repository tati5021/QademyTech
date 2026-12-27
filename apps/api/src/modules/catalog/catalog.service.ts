import { Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  DURATION_FILTERS,
  matchesDuration,
  matchesPrice,
  matchesRating,
  PRICE_FILTERS,
  RATING_FILTERS,
  type CatalogFacets,
  type CatalogSort,
  type CategoryNode,
  type CourseDetail,
  type CourseLevel,
  COURSES_PER_PAGE,
  type CourseList,
  type CourseStats,
  type CourseSummary,
  type DurationFilter,
  type PriceFilter,
  type RatingFilter,
  type ActiveSale,
  HOME_LIMITS,
  pickBestsellers,
  type HomeSections,
  type BannerArt,
  type HomeBanner,
  type SignedVideo,
  baseLanguage,
  parseCaptions,
  uploadedVideoId,
  type SitemapData,
} from '@qademy/shared';
import { promoSubtitlesFile } from '../media/media-store';
import { signedVideo } from '../media/video-address';
import { CourseSearch, databaseSearchWhere } from './course-search';
import { activeSales, courseSale, topCategoryOf } from '../commerce/sales';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';

/** The course fields a catalog card needs. */
export const summarySelect = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  level: true,
  priceMinor: true,
  currency: true,
  ratingAvg: true,
  ratingCount: true,
  enrollmentCount: true,
  language: true,
  thumbnailUrl: true,
  stats: true,
  contentUpdatedAt: true,
  updatedAt: true,
  publishedAt: true,
  inSales: true,
  instructor: { select: { name: true } },
  category: { select: { slug: true, name: true, id: true, parentId: true } },
} satisfies Prisma.CourseSelect;

/** A course for a card, at the reader's price (`atRegionalPrice`, FR-PAY-013). */
export type SummaryRow = Prisma.CourseGetPayload<{ select: typeof summarySelect }> & { priceCountry?: string | null };
/** What the importer keeps in Course.stats besides the counts. */
type StoredStats = CourseStats & { position?: number; prerequisites?: string[] };

/**
 * The published courses with the Bestseller badge (FR-DSC-007), best-selling first: those with the most paid purchases
 * (HOME_LIMITS). Counted afresh on each request; the order items of paid orders are few beside the courses' pages.
 */
export async function bestsellerIds(): Promise<string[]> {
  const sold = await prisma.orderItem.groupBy({
    by: ['courseId'],
    where: { order: { status: 'PAID' }, course: { status: 'PUBLISHED' } },
    _count: { _all: true },
  });
  const counted = sold.filter((s) => s._count._all >= HOME_LIMITS.bestsellerMinSales);
  if (counted.length === 0) return [];
  const learners = await prisma.course.findMany({ where: { id: { in: counted.map((s) => s.courseId) } }, select: { id: true, enrollmentCount: true } });
  const of = new Map(learners.map((c) => [c.id, c.enrollmentCount]));
  return pickBestsellers(counted.map((s) => ({ courseId: s.courseId, sold: s._count._all, learners: of.get(s.courseId) ?? 0 })));
}

/** The banners the home page shows, in order. */
async function visibleBanners(): Promise<HomeBanner[]> {
  const rows = await prisma.homeBanner.findMany({ where: { visible: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] });
  return rows.map(({ id, title, body, buttonLabel, link, art }) => ({ id, title, body, buttonLabel, link, art: art as BannerArt }));
}

/**
 * A catalog card. `sales` are the sales running now (FR-ADM-007): a course in one shows its sale price. `best` are the
 * ids of the bestsellers (`bestsellerIds`).
 */
export function toSummary(row: SummaryRow, sales: ActiveSale[] = [], best: ReadonlySet<string> = new Set()): CourseSummary {
  const stored = row.stats as StoredStats | null;
  // A course published from the course builder may lack some counts: a missing one is 0, never undefined.
  const stats: CourseStats | null = stored
    ? {
        modules: stored.modules ?? 0,
        pages: stored.pages ?? 0,
        labs: stored.labs ?? 0,
        codePages: stored.codePages ?? 0,
        quizzes: stored.quizzes ?? 0,
        questions: stored.questions ?? 0,
        assignments: stored.assignments ?? 0,
        minutes: stored.minutes ?? 0,
        ...(stored.subtitles?.length ? { videos: stored.videos, subtitles: stored.subtitles } : {}),
      }
    : null;
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    level: row.level as CourseLevel,
    priceMinor: row.priceMinor,
    currency: row.currency,
    priceCountry: row.priceCountry ?? null,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    enrollmentCount: row.enrollmentCount,
    instructor: row.instructor.name,
    category: row.category && { slug: row.category.slug, name: row.category.name },
    sale: courseSale({ priceMinor: row.priceMinor, topCategoryId: topCategoryOf(row.category), inSales: row.inSales }, sales),
    stats,
    updatedAt: (row.contentUpdatedAt ?? row.updatedAt).toISOString(),
    language: row.language,
    thumbnailUrl: row.thumbnailUrl,
    bestseller: best.has(row.id),
  };
}

const position = (row: SummaryRow) => (row.stats as StoredStats | null)?.position ?? 999;
const minutesOf = (row: SummaryRow) => (row.stats as StoredStats | null)?.minutes ?? null;
/** The languages a course has subtitles in, on at least one video (FR-ADV-008). */
const subtitlesOf = (row: SummaryRow) => [...new Set(((row.stats as StoredStats | null)?.subtitles ?? []).map((s) => baseLanguage(s.lang)))];
const LEVELS: CourseLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
type FacetKey = keyof CatalogFacets;

export interface CourseQuery {
  /** The page of results, from 1. */
  page?: string;
  category?: string;
  sub?: string;
  level?: CourseLevel;
  q?: string;
  topic?: string;
  sort?: CatalogSort;
  price?: PriceFilter;
  rating?: RatingFilter;
  duration?: DurationFilter;
  language?: string;
  /** Courses with subtitles in this language (FR-ADV-008). */
  subtitles?: string;
  /** Courses in any of these ("en,hi"): the person's course languages (FR-ACC-007). `language` wins over it. */
  languages?: string;
}

/**
 * Categories, the course list and course pages, for published courses only.
 * Requirements: FR-DSC-001 (browse by category), FR-DSC-002 (search, with typo tolerance, over titles, descriptions
 * and syllabus: see course-search.ts), FR-DSC-003 (filters by level, price, rating, duration and language, each with
 * its counts; sorts by relevance, rating, newest, price and title), FR-DSC-004 (course page).
 */
@Injectable()
export class CatalogService {
  constructor(private readonly search: CourseSearch) {}

  /** The category tree with published-course counts; categories with no published course are left out. */
  async categories(): Promise<CategoryNode[]> {
    const [rows, counts] = await Promise.all([
      prisma.category.findMany({
        orderBy: [{ position: 'asc' }, { name: 'asc' }],
        select: { id: true, slug: true, name: true, parentId: true },
      }),
      prisma.course.groupBy({
        by: ['categoryId'],
        where: { status: 'PUBLISHED' },
        _count: { _all: true },
      }),
    ]);
    const countOf = new Map(counts.map((c) => [c.categoryId, c._count._all]));
    const node = (row: (typeof rows)[number]): CategoryNode => {
      const children = rows
        .filter((r) => r.parentId === row.id)
        .map(node)
        .filter((c) => c.courseCount > 0);
      return {
        slug: row.slug,
        name: row.name,
        courseCount: (countOf.get(row.id) ?? 0) + children.reduce((n, c) => n + c.courseCount, 0),
        children,
      };
    };
    return rows
      .filter((r) => !r.parentId)
      .map(node)
      .filter((c) => c.courseCount > 0);
  }

  /** Published courses, the categories they are in, and published landing pages and learning paths (NFR-011). */
  async sitemap(): Promise<SitemapData> {
    const published = { where: { published: true }, orderBy: { slug: 'asc' } } as const;
    const [tree, courses, topics, paths, tests, tracks] = await Promise.all([
      this.categories(),
      prisma.course.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { title: 'asc' },
        select: { slug: true, title: true, contentUpdatedAt: true, updatedAt: true, category: { select: { slug: true } } },
      }),
      prisma.landingPage.findMany({ ...published, select: { slug: true, heading: true, updatedAt: true } }),
      prisma.learningPath.findMany({ ...published, select: { slug: true, title: true, updatedAt: true } }),
      prisma.skillTest.findMany({ ...published, select: { slug: true, title: true, updatedAt: true } }),
      prisma.careerTrack.findMany({ ...published, select: { slug: true, title: true, updatedAt: true } }),
    ]);
    const changed = courses.map((c) => ({ slug: c.slug, title: c.title, category: c.category?.slug, updatedAt: (c.contentUpdatedAt ?? c.updatedAt).toISOString() }));
    // A category page changes with its newest course; a top category lists those of its subcategories too.
    const newest = (slugs: string[]) =>
      changed.reduce<string | null>((max, c) => (c.category && slugs.includes(c.category) && (!max || c.updatedAt > max) ? c.updatedAt : max), null);
    const slugsUnder = (c: CategoryNode): string[] => [c.slug, ...c.children.flatMap(slugsUnder)];
    return {
      courses: changed.map(({ slug, title, updatedAt }) => ({ slug, title, updatedAt })),
      categories: tree.flatMap((top) => [
        { slug: top.slug, name: top.name, parent: null, updatedAt: newest(slugsUnder(top)) },
        ...top.children.map((sub) => ({ slug: sub.slug, name: sub.name, parent: top.slug, updatedAt: newest(slugsUnder(sub)) })),
      ]),
      topics: topics.map((t) => ({ slug: t.slug, title: t.heading, updatedAt: t.updatedAt.toISOString() })),
      paths: paths.map((p) => ({ slug: p.slug, title: p.title, updatedAt: p.updatedAt.toISOString() })),
      tests: tests.map((p) => ({ slug: p.slug, title: p.title, updatedAt: p.updatedAt.toISOString() })),
      tracks: tracks.map((p) => ({ slug: p.slug, title: p.title, updatedAt: p.updatedAt.toISOString() })),
    };
  }

  /**
   * Published courses, optionally narrowed to a category (with its subcategories), a subcategory or a text search, and
   * filtered by level, price, rating, duration and language (FR-DSC-003). Category slugs are unique, so `sub` alone
   * decides when both are given (the header menu may name a parent we don't have).
   *
   * Each filter's options come with how many courses they would give with the other filters as they are (facets), so
   * the filter panel can show counts and never offer a choice that leaves nothing.
   */
  async courses(query: CourseQuery, country: string | null = null): Promise<CourseList> {
    const where: Prisma.CourseWhereInput = { status: 'PUBLISHED' };
    const slug = query.sub ?? query.category;
    if (slug) where.category = { OR: [{ slug }, { parent: { slug } }] };
    // A topic link searches like a typed search, but for whole words in the title: "Java" is not "JavaScript".
    const q = (query.topic ?? query.q)?.trim();
    // A search that is exactly a category's name ("C", "Python": the Explore menu's topic links) means that category,
    // not every title containing the letters.
    const named = q
      ? await prisma.category.findFirst({
          // Prisma compares with ILIKE here, so \ % and _ are escaped: "%" is not every category, nor "_" every
          // one-letter one, and a search ending in \ is not a broken pattern.
          where: { name: { equals: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } },
          select: { slug: true },
        })
      : null;
    if (named)
      where.AND = [{ category: { OR: [{ slug: named.slug }, { parent: { slug: named.slug } }] } }];
    // A typed search: Meilisearch, best matches first and forgiving typos; or the database if Meilisearch can't answer.
    let ranked: string[] | null = null;
    if (q && !named && !query.topic) {
      ranked = await this.search.search(q);
      if (ranked) where.id = { in: ranked };
      else where.AND = [databaseSearchWhere(q)];
    } else if (q && !named) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { subtitle: { contains: q, mode: 'insensitive' } },
      ];
    }
    const regional = await regionalPrices(country);
    // From here on at the reader's prices: the price filter and sorts too.
    let rows: SummaryRow[] = (await prisma.course.findMany({ where, select: summarySelect })).map((r) => atRegionalPrice(r, regional));
    if (query.topic && q && !named) {
      const word = new RegExp(
        `(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`,
        'iu',
      );
      // Titles only: a subtitle that says "writing programs" doesn't make a course about Writing.
      rows = rows.filter((r) => word.test(r.title));
    }

    const preferred = query.languages ? query.languages.split(',') : [];
    // The filters, and their options' counts with every other filter applied.
    const passes: Record<FacetKey, (r: SummaryRow) => boolean> = {
      level: (r) => !query.level || r.level === query.level,
      price: (r) => !query.price || matchesPrice(r.priceMinor, query.price),
      rating: (r) => !query.rating || matchesRating(r.ratingAvg, r.ratingCount, query.rating),
      duration: (r) => !query.duration || matchesDuration(minutesOf(r), query.duration),
      language: (r) =>
        query.language ? r.language === query.language : !preferred.length || preferred.includes(r.language),
      subtitles: (r) => !query.subtitles || subtitlesOf(r).includes(query.subtitles),
    };
    const keys = Object.keys(passes) as FacetKey[];
    const others = (skip: FacetKey) =>
      rows.filter((r) => keys.every((k) => k === skip || passes[k](r)));
    const count = (skip: FacetKey, test: (r: SummaryRow) => boolean) =>
      others(skip).filter(test).length;
    const languages = new Map<string, number>();
    for (const r of others('language'))
      languages.set(r.language, (languages.get(r.language) ?? 0) + 1);
    const subtitles = new Map<string, number>();
    for (const r of others('subtitles')) for (const lang of subtitlesOf(r)) subtitles.set(lang, (subtitles.get(lang) ?? 0) + 1);
    const facets: CatalogFacets = {
      level: LEVELS.map((value) => ({ value, count: count('level', (r) => r.level === value) })),
      price: PRICE_FILTERS.map(({ value }) => ({
        value,
        count: count('price', (r) => matchesPrice(r.priceMinor, value)),
      })),
      rating: RATING_FILTERS.map(({ value }) => ({
        value,
        count: count('rating', (r) => matchesRating(r.ratingAvg, r.ratingCount, value)),
      })),
      duration: DURATION_FILTERS.map(({ value }) => ({
        value,
        count: count('duration', (r) => matchesDuration(minutesOf(r), value)),
      })),
      language: [...languages]
        .map(([value, n]) => ({ value, count: n }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      subtitles: [...subtitles]
        .map(([value, n]) => ({ value, count: n }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    };
    rows = rows.filter((r) => keys.every((k) => passes[k](r)));

    // The catalog's own order first (a search's best matches first); the other sorts keep it among equals.
    if (ranked) {
      const rank = new Map(ranked.map((id, i) => [id, i]));
      rows.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
    } else {
      // Categories in their menu order (FR-ADM-002), each with its subcategories in order, then each one's learning
      // path in order.
      const all = await prisma.category.findMany({
        orderBy: [{ position: 'asc' }, { name: 'asc' }],
        select: { id: true, slug: true, parentId: true },
      });
      const order = new Map(
        all
          .filter((c) => !c.parentId)
          .flatMap((top) => [top, ...all.filter((c) => c.parentId === top.id)])
          .map((c, i) => [c.slug, i]),
      );
      const rank = (r: SummaryRow) => order.get(r.category?.slug ?? '') ?? 1e6;
      // A search answered by the database: courses with the words in their title or subtitle first.
      const words = q && !named && !query.topic ? q.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const inTitle = (r: SummaryRow) =>
        words.every((w) => `${r.title} ${r.subtitle ?? ''}`.toLowerCase().includes(w)) ? 0 : 1;
      rows.sort(
        (a, b) =>
          inTitle(a) - inTitle(b) ||
          rank(a) - rank(b) ||
          position(a) - position(b) ||
          a.title.localeCompare(b.title),
      );
    }
    const sort = query.sort ?? 'recommended';
    if (sort === 'title') rows.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'newest')
      rows.sort(
        (a, b) =>
          (b.contentUpdatedAt ?? b.updatedAt).getTime() -
          (a.contentUpdatedAt ?? a.updatedAt).getTime(),
      );
    // Highest rated: rated courses by their average (more ratings first among equals), then those not rated yet.
    else if (sort === 'rating')
      rows.sort(
        (a, b) =>
          Number(b.ratingCount > 0) - Number(a.ratingCount > 0) ||
          b.ratingAvg - a.ratingAvg ||
          b.ratingCount - a.ratingCount,
      );
    else if (sort === 'price-low') rows.sort((a, b) => a.priceMinor - b.priceMinor);
    else if (sort === 'price-high') rows.sort((a, b) => b.priceMinor - a.priceMinor);
    const [sales, best] = await Promise.all([activeSales(), bestsellerIds()]);
    const bestSet = new Set(best);
    const pages = Math.max(1, Math.ceil(rows.length / COURSES_PER_PAGE));
    const page = Math.min(Number(query.page ?? 1), pages);
    const shown = rows.slice((page - 1) * COURSES_PER_PAGE, page * COURSES_PER_PAGE);
    return { total: rows.length, page, pages, courses: shown.map((r) => toSummary(r, sales, bestSet)), facets };
  }

  /** Everything the course page shows. Only published courses are found. */
  async promoVideo(slug: string): Promise<SignedVideo> {
    const row = await prisma.course.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { promoVideoUrl: true } });
    const id = uploadedVideoId(row?.promoVideoUrl);
    if (!id) throw new NotFoundException({ code: 'VIDEO_NOT_FOUND', message: 'This course has no uploaded promo video.' });
    return signedVideo(id);
  }

  /** The stored file of subtitles uploaded for a published course's promo video (FR-ADV-008). */
  async promoSubtitles(slug: string, file: string): Promise<string> {
    const row = await prisma.course.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { promoCaptions: true } });
    const path = row && promoSubtitlesFile(row.promoCaptions, file);
    if (!path) throw new NotFoundException({ code: 'SUBTITLES_NOT_FOUND', message: 'This promo video has no such subtitles.' });
    return path;
  }

  async course(slug: string, country: string | null = null): Promise<CourseDetail> {
    const found = await prisma.course.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        ...summarySelect,
        description: true,
        promoVideoUrl: true,
        promoCaptions: true,
        outcomes: true,
        requirements: true,
        categoryId: true,
        instructor: { select: { name: true, headline: true, bio: true, avatarUrl: true } },
        category: {
          select: { id: true, parentId: true, slug: true, name: true, parent: { select: { slug: true, name: true } } },
        },
        sections: {
          orderBy: { position: 'asc' },
          select: {
            title: true,
            lectures: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                sourceKey: true,
                title: true,
                topic: true,
                type: true,
                durationSeconds: true,
                isFreePreview: true,
              },
            },
          },
        },
      },
    });
    if (!found)
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'There is no published course at this address.',
      });
    const regional = await regionalPrices(country);
    const row = atRegionalPrice(found, regional);

    const prerequisiteSlugs = (row.stats as StoredStats | null)?.prerequisites ?? [];
    const [prerequisites, relatedRows] = await Promise.all([
      prerequisiteSlugs.length
        ? prisma.course.findMany({
            where: { slug: { in: prerequisiteSlugs }, status: 'PUBLISHED' },
            select: { slug: true, title: true },
          })
        : [],
      row.categoryId
        ? prisma.course.findMany({
            where: { categoryId: row.categoryId, status: 'PUBLISHED', slug: { not: slug } },
            select: summarySelect,
          })
        : [],
    ]);
    relatedRows.sort((a, b) => position(a) - position(b));

    const { category } = row;
    const [sales, best] = await Promise.all([activeSales(), bestsellerIds()]);
    const bestSet = new Set(best);
    return {
      ...toSummary(
        {
          ...row,
          instructor: { name: row.instructor.name },
          category: category && { slug: category.slug, name: category.name, id: category.id, parentId: category.parentId },
        },
        sales,
        bestSet,
      ),
      description: row.description,
      promoVideoUrl: row.promoVideoUrl,
      promoCaptions: parseCaptions(row.promoCaptions),
      outcomes: row.outcomes,
      requirements: row.requirements,
      instructorProfile: row.instructor,
      categoryPath: category
        ? [
            ...(category.parent ? [category.parent] : []),
            { slug: category.slug, name: category.name },
          ]
        : [],
      sections: row.sections.map((s) => ({
        title: s.title,
        durationSeconds: s.lectures.reduce((n, l) => n + l.durationSeconds, 0),
        lectures: s.lectures.map(({ id, sourceKey, ...l }) => ({
          ...l,
          pageId: sourceKey?.startsWith(`${slug}/`) ? sourceKey.slice(slug.length + 1) : id,
        })),
      })),
      prerequisites: prerequisiteSlugs
        .map((p) => prerequisites.find((c) => c.slug === p))
        .filter((c): c is { slug: string; title: string } => !!c),
      related: relatedRows.map((r) => toSummary(atRegionalPrice(r, regional), sales, bestSet)),
    };
  }

  /**
   * The home page's rows (FR-DSC-007), from the published courses: Trending, those with the most enrolments in the last
   * HOME_LIMITS.trendingDays days; Bestsellers, those with the badge, best-selling first; New courses, those first
   * published in the last HOME_LIMITS.newDays days, newest first; and for the skill tabs the top-level categories with
   * the most published courses, each with its courses, most learners first. Above them the banners and the Featured
   * courses, which staff choose (FR-ADM-010).
   */
  async home(country: string | null = null): Promise<HomeSections> {
    const now = Date.now();
    const since = new Date(now - HOME_LIMITS.trendingDays * 86_400_000);
    const [rows, sales, best, recent, tops, banners, chosen, regional] = await Promise.all([
      prisma.course.findMany({ where: { status: 'PUBLISHED' }, select: summarySelect }),
      activeSales(),
      bestsellerIds(),
      prisma.enrollment.groupBy({
        by: ['courseId'],
        where: { createdAt: { gte: since }, course: { status: 'PUBLISHED' } },
        _count: { _all: true },
      }),
      prisma.category.findMany({ where: { parentId: null }, select: { id: true, slug: true, name: true, position: true } }),
      visibleBanners(),
      prisma.featuredCourse.findMany({ orderBy: { position: 'asc' }, select: { courseId: true } }),
      regionalPrices(country),
    ]);
    const bestSet = new Set(best);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const card = (r: SummaryRow) => toSummary(atRegionalPrice(r, regional), sales, bestSet);
    const take = <T>(list: T[]) => list.slice(0, HOME_LIMITS.perRow);
    const popular = (a: SummaryRow, b: SummaryRow) => b.enrollmentCount - a.enrollmentCount || position(a) - position(b) || a.title.localeCompare(b.title);

    const featured = chosen.filter((f) => byId.has(f.courseId)).map((f) => card(byId.get(f.courseId)!));
    const trending = take(
      recent
        .filter((e) => byId.has(e.courseId))
        .sort((a, b) => b._count._all - a._count._all || popular(byId.get(a.courseId)!, byId.get(b.courseId)!))
        .map((e) => card(byId.get(e.courseId)!)),
    );
    const bestsellers = take(best.filter((id) => byId.has(id)).map((id) => card(byId.get(id)!)));
    const newest = take(
      rows
        .filter((r) => r.publishedAt && now - r.publishedAt.getTime() < HOME_LIMITS.newDays * 86_400_000)
        .sort((a, b) => b.publishedAt!.getTime() - a.publishedAt!.getTime() || a.title.localeCompare(b.title)),
    ).map(card);

    const inTop = new Map<string, SummaryRow[]>();
    for (const r of rows) {
      const top = topCategoryOf(r.category);
      if (top) inTop.set(top, [...(inTop.get(top) ?? []), r]);
    }
    const categories = tops
      .filter((c) => inTop.has(c.id))
      .sort((a, b) => inTop.get(b.id)!.length - inTop.get(a.id)!.length || a.position - b.position || a.name.localeCompare(b.name))
      .slice(0, HOME_LIMITS.tabs)
      .map((c) => ({ slug: c.slug, name: c.name, courses: take([...inTop.get(c.id)!].sort(popular)).map(card) }));

    return { banners, featured, trending, bestsellers, newest, categories };
  }
}
