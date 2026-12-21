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
  type CourseList,
  type CourseStats,
  type CourseSummary,
  type DurationFilter,
  type PriceFilter,
  type RatingFilter,
  type ActiveSale,
} from '@qademy/shared';
import { CourseSearch, databaseSearchWhere } from './course-search';
import { activeSales, courseSale, topCategoryOf } from '../commerce/sales';

/** The course fields a catalog card needs. */
const summarySelect = {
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
  instructor: { select: { name: true } },
  category: { select: { slug: true, name: true, id: true, parentId: true } },
} satisfies Prisma.CourseSelect;

type SummaryRow = Prisma.CourseGetPayload<{ select: typeof summarySelect }>;
/** What the importer keeps in Course.stats besides the counts. */
type StoredStats = CourseStats & { position?: number; prerequisites?: string[] };

/** A catalog card. `sales` are the sales running now (FR-ADM-007): a course in one shows its sale price. */
function toSummary(row: SummaryRow, sales: ActiveSale[] = []): CourseSummary {
  const stored = row.stats as StoredStats | null;
  const stats: CourseStats | null = stored
    ? {
        modules: stored.modules,
        pages: stored.pages,
        labs: stored.labs,
        codePages: stored.codePages,
        quizzes: stored.quizzes,
        questions: stored.questions,
        assignments: stored.assignments ?? 0,
        minutes: stored.minutes,
      }
    : null;
  return {
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    level: row.level as CourseLevel,
    priceMinor: row.priceMinor,
    currency: row.currency,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    enrollmentCount: row.enrollmentCount,
    instructor: row.instructor.name,
    category: row.category && { slug: row.category.slug, name: row.category.name },
    sale: courseSale({ priceMinor: row.priceMinor, topCategoryId: topCategoryOf(row.category) }, sales),
    stats,
    updatedAt: (row.contentUpdatedAt ?? row.updatedAt).toISOString(),
    language: row.language,
    thumbnailUrl: row.thumbnailUrl,
  };
}

const position = (row: SummaryRow) => (row.stats as StoredStats | null)?.position ?? 999;
const minutesOf = (row: SummaryRow) => (row.stats as StoredStats | null)?.minutes ?? null;
const LEVELS: CourseLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
type FacetKey = keyof CatalogFacets;

export interface CourseQuery {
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

  /**
   * Published courses, optionally narrowed to a category (with its subcategories), a subcategory or a text search, and
   * filtered by level, price, rating, duration and language (FR-DSC-003). Category slugs are unique, so `sub` alone
   * decides when both are given (the header menu may name a parent we don't have).
   *
   * Each filter's options come with how many courses they would give with the other filters as they are (facets), so
   * the filter panel can show counts and never offer a choice that leaves nothing.
   */
  async courses(query: CourseQuery): Promise<CourseList> {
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
    let rows = await prisma.course.findMany({ where, select: summarySelect });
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
    };
    const keys = Object.keys(passes) as FacetKey[];
    const others = (skip: FacetKey) =>
      rows.filter((r) => keys.every((k) => k === skip || passes[k](r)));
    const count = (skip: FacetKey, test: (r: SummaryRow) => boolean) =>
      others(skip).filter(test).length;
    const languages = new Map<string, number>();
    for (const r of others('language'))
      languages.set(r.language, (languages.get(r.language) ?? 0) + 1);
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
    const sales = await activeSales();
    return { total: rows.length, courses: rows.map((r) => toSummary(r, sales)), facets };
  }

  /** Everything the course page shows. Only published courses are found. */
  async course(slug: string): Promise<CourseDetail> {
    const row = await prisma.course.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        ...summarySelect,
        description: true,
        promoVideoUrl: true,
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
    if (!row)
      throw new NotFoundException({
        code: 'COURSE_NOT_FOUND',
        message: 'There is no published course at this address.',
      });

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
    const sales = await activeSales();
    return {
      ...toSummary(
        {
          ...row,
          instructor: { name: row.instructor.name },
          category: category && { slug: category.slug, name: category.name, id: category.id, parentId: category.parentId },
        },
        sales,
      ),
      description: row.description,
      promoVideoUrl: row.promoVideoUrl,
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
      related: relatedRows.map((r) => toSummary(r, sales)),
    };
  }
}
