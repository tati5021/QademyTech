import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  bannerProblem,
  cleanBanner,
  cleanLandingPage,
  landingAddressProblem,
  landingPageProblem,
  SITE_LIMITS,
  SiteContentErrorCode as Code,
  type AdminBanner,
  type BannerArt,
  type BannerInput,
  type LandingPage,
  type LandingPageInput,
  type SessionUser,
  type SiteContent,
} from '@qademy/shared';
import { activeSales } from '../commerce/sales';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';
import { bestsellerIds, summarySelect, toSummary } from './catalog.service';

type Tx = Prisma.TransactionClient;
type BannerRow = Prisma.HomeBannerGetPayload<object>;

const pickedSelect = { slug: true, title: true, status: true, instructor: { select: { name: true } } } satisfies Prisma.CourseSelect;
const picked = (c: Prisma.CourseGetPayload<{ select: typeof pickedSelect }>) => ({ slug: c.slug, title: c.title, instructor: c.instructor.name, published: c.status === 'PUBLISHED' });
const banner = ({ id, title, body, buttonLabel, link, art, visible }: BannerRow): AdminBanner => ({ id, title, body, buttonLabel, link, art: art as BannerArt, visible });

const invalid = (message: string, code: string = Code.INVALID) => new BadRequestException({ code, message });
const notFound = (what: string) => new NotFoundException({ code: Code.NOT_FOUND, message: `That ${what} is no longer here. Refresh to see the latest.` });
const lastBanner = () => new ConflictException({ code: Code.LAST_BANNER, message: 'The home page needs at least one banner. Show another one first.' });

/** Banners, featured courses and landing pages (FR-ADM-010). Each change is in the audit log with what it was before. */
@Injectable()
export class SiteContentService {
  async board(): Promise<SiteContent> {
    const [banners, featured, pages, categories] = await Promise.all([
      prisma.homeBanner.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
      prisma.featuredCourse.findMany({ orderBy: { position: 'asc' }, select: { course: { select: pickedSelect } } }),
      prisma.landingPage.findMany({
        orderBy: [{ heading: 'asc' }, { slug: 'asc' }],
        include: { category: { select: { slug: true } }, courses: { orderBy: { position: 'asc' }, select: { course: { select: pickedSelect } } } },
      }),
      prisma.category.findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, slug: true, name: true, parentId: true } }),
    ]);
    return {
      banners: banners.map(banner),
      featured: featured.map((f) => picked(f.course)),
      pages: pages.map((p) => ({
        id: p.id,
        slug: p.slug,
        heading: p.heading,
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        body: p.body,
        category: p.category?.slug ?? null,
        courses: p.courses.map((c) => picked(c.course)),
        published: p.published,
        updatedAt: p.updatedAt.toISOString(),
      })),
      categories: categories
        .filter((c) => !c.parentId)
        .flatMap((top) => [
          { slug: top.slug, name: top.name },
          ...categories.filter((c) => c.parentId === top.id).map((c) => ({ slug: c.slug, name: `${top.name} › ${c.name}` })),
        ]),
    };
  }

  /** One change at a time, so limits, the order and "at least one banner" hold when two people edit together. */
  private async change(fn: (tx: Tx) => Promise<void>): Promise<SiteContent> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('site-content'))`;
      await fn(tx);
    });
    return this.board();
  }

  private audit(tx: Tx, admin: SessionUser, action: string, targetType: string, targetId: string, before?: Prisma.InputJsonValue, after?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId: admin.id, action, targetType, targetId, before, after } });
  }

  // ---------------------------------------------------------------------------------------------- banners

  private checkBanner(input: BannerInput): BannerInput {
    const b = cleanBanner(input);
    const problem = bannerProblem(b);
    if (problem) throw invalid(problem);
    return b;
  }

  async addBanner(admin: SessionUser, input: BannerInput): Promise<SiteContent> {
    const b = this.checkBanner(input);
    return this.change(async (tx) => {
      const { _count, _max } = await tx.homeBanner.aggregate({ _count: { _all: true }, _max: { position: true } });
      if (_count._all >= SITE_LIMITS.banners) throw new ConflictException({ code: Code.LIMIT, message: `There can be at most ${SITE_LIMITS.banners} banners. Delete one first.` });
      const row = await tx.homeBanner.create({ data: { ...b, position: (_max.position ?? -1) + 1 } });
      await this.audit(tx, admin, 'banner.create', 'HomeBanner', row.id, undefined, { ...b });
    });
  }

  async updateBanner(admin: SessionUser, id: string, input: BannerInput): Promise<SiteContent> {
    const b = this.checkBanner(input);
    return this.change(async (tx) => {
      const old = await tx.homeBanner.findUnique({ where: { id } });
      if (!old) throw notFound('banner');
      if (old.visible && !b.visible) await this.keepOneVisible(tx, id);
      await tx.homeBanner.update({ where: { id }, data: b });
      const { id: _, ...before } = banner(old);
      await this.audit(tx, admin, 'banner.update', 'HomeBanner', id, before, { ...b });
    });
  }

  async removeBanner(admin: SessionUser, id: string): Promise<SiteContent> {
    return this.change(async (tx) => {
      const old = await tx.homeBanner.findUnique({ where: { id } });
      if (!old) throw notFound('banner');
      if (old.visible) await this.keepOneVisible(tx, id);
      await tx.homeBanner.delete({ where: { id } });
      const { id: _, ...before } = banner(old);
      await this.audit(tx, admin, 'banner.delete', 'HomeBanner', id, before);
    });
  }

  private async keepOneVisible(tx: Tx, without: string) {
    if ((await tx.homeBanner.count({ where: { visible: true, id: { not: without } } })) === 0) throw lastBanner();
  }

  async orderBanners(admin: SessionUser, ids: string[]): Promise<SiteContent> {
    return this.change(async (tx) => {
      const rows = await tx.homeBanner.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true, title: true } });
      const titles = new Map(rows.map((r) => [r.id, r.title]));
      if (ids.length !== rows.length || new Set(ids).size !== ids.length || ids.some((id) => !titles.has(id))) {
        throw new ConflictException({ code: Code.CHANGED, message: 'The banners changed meanwhile. Refresh to see the latest.' });
      }
      for (const [position, id] of ids.entries()) await tx.homeBanner.update({ where: { id }, data: { position } });
      await this.audit(tx, admin, 'banner.reorder', 'HomeBanner', 'all', { order: rows.map((r) => r.title) }, { order: ids.map((id) => titles.get(id)!) });
    });
  }

  // ---------------------------------------------------------------------------------------------- courses

  /**
   * The ids of the courses at these addresses, in order. A new choice must be published; one chosen before (`kept`)
   * may have been unpublished since, and keeps its place.
   */
  private async courseIds(tx: Tx, slugs: string[], kept: ReadonlySet<string>): Promise<string[]> {
    const rows = await tx.course.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, status: true } });
    const bySlug = new Map(rows.filter((r) => r.status === 'PUBLISHED' || kept.has(r.id)).map((r) => [r.slug, r.id]));
    const missing = slugs.filter((s) => !bySlug.has(s));
    if (missing.length) throw invalid(`There is no published course at ${missing.map((s) => `“${s}”`).join(', ')}.`, Code.UNKNOWN_COURSE);
    return slugs.map((s) => bySlug.get(s)!);
  }

  async setFeatured(admin: SessionUser, courses: string[]): Promise<SiteContent> {
    const slugs = [...new Set(courses)];
    if (slugs.length > SITE_LIMITS.featured) throw invalid(`Feature at most ${SITE_LIMITS.featured} courses.`, Code.LIMIT);
    return this.change(async (tx) => {
      const old = await tx.featuredCourse.findMany({ orderBy: { position: 'asc' }, select: { courseId: true, course: { select: { slug: true } } } });
      const ids = await this.courseIds(tx, slugs, new Set(old.map((o) => o.courseId)));
      await tx.featuredCourse.deleteMany();
      await tx.featuredCourse.createMany({ data: ids.map((courseId, position) => ({ courseId, position })) });
      await this.audit(tx, admin, 'featured.update', 'FeaturedCourses', 'home', { courses: old.map((o) => o.course.slug) }, { courses: slugs });
    });
  }

  // ---------------------------------------------------------------------------------------------- landing pages

  private async checkPage(tx: Tx, input: LandingPageInput, kept: ReadonlySet<string> = new Set()) {
    const p = cleanLandingPage(input);
    const problem = landingPageProblem(p);
    if (problem) throw invalid(problem);
    const category = p.category ? await tx.category.findUnique({ where: { slug: p.category }, select: { id: true } }) : null;
    if (p.category && !category) throw invalid('That category is no longer here. Choose another.', Code.UNKNOWN_CATEGORY);
    const ids = await this.courseIds(tx, p.courses, kept);
    return {
      // What the audit log keeps.
      page: p,
      data: { heading: p.heading, seoTitle: p.seoTitle, seoDescription: p.seoDescription, body: p.body, published: p.published, categoryId: category?.id ?? null },
      courses: { createMany: { data: ids.map((courseId, position) => ({ courseId, position })) } },
    };
  }

  async addPage(admin: SessionUser, address: string, input: LandingPageInput): Promise<SiteContent> {
    const slug = address.trim();
    const problem = landingAddressProblem(slug);
    if (problem) throw invalid(problem);
    return this.change(async (tx) => {
      if ((await tx.landingPage.count()) >= SITE_LIMITS.pages) throw new ConflictException({ code: Code.LIMIT, message: `There can be at most ${SITE_LIMITS.pages} landing pages. Delete one first.` });
      if (await tx.landingPage.findUnique({ where: { slug }, select: { id: true } })) throw new ConflictException({ code: Code.ADDRESS_TAKEN, message: `There is already a page at /topics/${slug}. Choose another address.` });
      const { page, data, courses } = await this.checkPage(tx, input);
      const row = await tx.landingPage.create({ data: { slug, ...data, courses } });
      await this.audit(tx, admin, 'landing-page.create', 'LandingPage', row.id, undefined, this.record(slug, page));
    });
  }

  /** Everything but the address, which stays: search engines and links already have it. */
  async updatePage(admin: SessionUser, id: string, input: LandingPageInput): Promise<SiteContent> {
    return this.change(async (tx) => {
      const old = await this.oldPage(tx, id);
      const { page, data, courses } = await this.checkPage(tx, input, old.courseIds);
      await tx.landingPageCourse.deleteMany({ where: { pageId: id } });
      await tx.landingPage.update({ where: { id }, data: { ...data, courses } });
      await this.audit(tx, admin, 'landing-page.update', 'LandingPage', id, old.record, this.record(old.slug, page));
    });
  }

  async removePage(admin: SessionUser, id: string): Promise<SiteContent> {
    return this.change(async (tx) => {
      const old = await this.oldPage(tx, id);
      await tx.landingPage.delete({ where: { id } });
      await this.audit(tx, admin, 'landing-page.delete', 'LandingPage', id, old.record);
    });
  }

  private record(slug: string, p: LandingPageInput): Prisma.InputJsonObject {
    return { slug, heading: p.heading, seoTitle: p.seoTitle, seoDescription: p.seoDescription, body: p.body, category: p.category, courses: p.courses, published: p.published };
  }

  private async oldPage(tx: Tx, id: string) {
    const row = await tx.landingPage.findUnique({
      where: { id },
      include: { category: { select: { slug: true } }, courses: { orderBy: { position: 'asc' }, select: { courseId: true, course: { select: { slug: true } } } } },
    });
    if (!row) throw notFound('page');
    return {
      slug: row.slug,
      courseIds: new Set(row.courses.map((c) => c.courseId)),
      record: this.record(row.slug, { ...row, category: row.category?.slug ?? null, courses: row.courses.map((c) => c.course.slug) }),
    };
  }

  /**
   * A landing page for its visitors: its words, the chosen courses in order, then its category's other courses, most
   * learners first; published courses only. An unpublished page is found only for the staff preview (`any`). Prices are those of `country` (FR-PAY-013).
   */
  async page(slug: string, { any = false, country = null }: { any?: boolean; country?: string | null } = {}): Promise<LandingPage> {
    const row = await prisma.landingPage.findFirst({
      where: { slug, ...(any ? {} : { published: true }) },
      include: {
        category: { select: { id: true, slug: true, name: true } },
        courses: { where: { course: { status: 'PUBLISHED' } }, orderBy: { position: 'asc' }, select: { course: { select: summarySelect } } },
      },
    });
    if (!row) throw new NotFoundException({ code: Code.NOT_FOUND, message: 'There is no page at this address.' });
    const chosen = row.courses.map((c) => c.course);
    const [more, sales, best] = await Promise.all([
      row.category
        ? prisma.course.findMany({
            where: { status: 'PUBLISHED', id: { notIn: chosen.map((c) => c.id) }, category: { OR: [{ id: row.category.id }, { parentId: row.category.id }] } },
            orderBy: [{ enrollmentCount: 'desc' }, { title: 'asc' }],
            take: SITE_LIMITS.pageCourses - chosen.length,
            select: summarySelect,
          })
        : [],
      activeSales(),
      bestsellerIds(),
    ]);
    const regional = await regionalPrices(country);
    const bestSet = new Set(best);
    return {
      slug: row.slug,
      heading: row.heading,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      body: row.body,
      published: row.published,
      category: row.category && { slug: row.category.slug, name: row.category.name },
      courses: [...chosen, ...more].map((c) => toSummary(atRegionalPrice(c, regional), sales, bestSet)),
    };
  }
}
