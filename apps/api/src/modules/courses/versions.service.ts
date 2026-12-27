import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { requireTwoStep } from '../auth/staff';
import {
  parseCaptions,
  parseTranslations,
  compareVersions,
  outlineCounts,
  VersionErrorCode,
  type CourseVersions,
  type CourseVersionSummary,
  type DraftContent,
  type SessionUser,
  type VersionComparison,
  type VersionSnapshot,
} from '@qademy/shared';

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;

const versionSelect = {
  id: true,
  status: true,
  authorId: true,
  title: true,
  subtitle: true,
  description: true,
  level: true,
  priceMinor: true,
  currency: true,
  language: true,
  codeLanguage: true,
  previewPages: true,
  thumbnailUrl: true,
  promoVideoUrl: true,
  promoCaptions: true,
  outcomes: true,
  requirements: true,
  translations: true,
  content: true,
  reviewedAt: true,
  updatedAt: true,
  newCategoryName: true,
  author: { select: { name: true } },
  reviewer: { select: { name: true } },
  category: { select: { name: true, parent: { select: { name: true } } } },
} satisfies Prisma.CourseDraftSelect;
type VersionRow = Prisma.CourseDraftGetPayload<{ select: typeof versionSelect }>;

const courseNotFound = () => new NotFoundException({ code: VersionErrorCode.NOT_FOUND, message: 'There is no such course, or you can’t see its versions.' });

/**
 * Course versions (FR-INS-009): the approved versions of a published course, numbered from the first approval, and
 * comparing any two of them, or the newest and a change in progress. For the course's instructor, who also sees their
 * own change in progress, and for reviewers (admins and content moderators), who also see changes submitted for
 * review and their own direct edits.
 */
@Injectable()
export class VersionsService {
  private async rows(user: SessionUser, slug: string) {
    const course = SLUG.test(slug) ? await prisma.course.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, status: true, instructorId: true } }) : null;
    const teaches = course?.instructorId === user.id;
    if (!course || !(teaches || user.canReview)) throw courseNotFound();
    // Reviewing someone else's course is an admin screen: staff need two-step sign-in on, as elsewhere.
    if (!teaches) requireTwoStep(user);
    const approved = await prisma.courseDraft.findMany({ where: { courseId: course.id, status: 'APPROVED' }, orderBy: [{ reviewedAt: 'asc' }, { createdAt: 'asc' }], select: versionSelect });
    // Changes not yet approved: the instructor's own; for reviewers, those submitted and their own edits.
    const open = await prisma.courseDraft.findMany({
      where: {
        courseId: course.id,
        status: { not: 'APPROVED' },
        OR: [{ authorId: user.id }, ...(user.canReview ? [{ status: 'IN_REVIEW' as const }] : [])],
      },
      orderBy: { updatedAt: 'desc' },
      select: versionSelect,
    });
    return { course, approved, open };
  }

  private summary(row: VersionRow, number: number | null, live: boolean): CourseVersionSummary {
    return {
      id: row.id,
      number,
      status: row.status,
      live,
      title: row.title,
      priceMinor: row.priceMinor,
      currency: row.currency,
      pageCount: outlineCounts(row.content as unknown as DraftContent).pages,
      author: row.author.name,
      reviewer: row.reviewer?.name ?? null,
      publishedAt: row.status === 'APPROVED' ? (row.reviewedAt?.toISOString() ?? null) : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private summaries({ course, approved, open }: Awaited<ReturnType<VersionsService['rows']>>) {
    const live = course.status === 'PUBLISHED' ? approved.at(-1)?.id : undefined;
    const numbered = approved.map((r, i) => this.summary(r, i + 1, r.id === live));
    return [...open.map((r) => this.summary(r, null, false)), ...numbered.reverse()];
  }

  /** GET /api/studio/courses/:slug/versions: newest first, a change in progress at the top. */
  async list(user: SessionUser, slug: string): Promise<CourseVersions> {
    const rows = await this.rows(user, slug);
    return { course: { slug: rows.course.slug, title: rows.course.title, status: rows.course.status }, versions: this.summaries(rows) };
  }

  /**
   * GET /api/studio/courses/:slug/versions/compare?from=&to=: what changed from one version to another. Left out,
   * `to` is the newest (a change in progress first) and `from` the version before it.
   */
  async compare(user: SessionUser, slug: string, fromId?: string, toId?: string): Promise<VersionComparison> {
    const rows = await this.rows(user, slug);
    const list = this.summaries(rows);
    const byId = new Map([...rows.approved, ...rows.open].map((r) => [r.id, r]));
    const unknown = (id: string) => new NotFoundException({ code: VersionErrorCode.UNKNOWN_VERSION, message: `This course has no version ${id}.` });
    if (fromId && !byId.has(fromId)) throw unknown(fromId);
    if (toId && !byId.has(toId)) throw unknown(toId);
    // The default: the newest against the one before it, or against the newest approved when `to` is older.
    const to = toId ? list.find((v) => v.id === toId)! : list[0];
    const from = fromId ? list.find((v) => v.id === fromId)! : list.find((v) => v.number !== null && v.id !== to?.id && (to.number === null || v.number < to.number));
    if (!to || !from) {
      const message = list.length < 2 ? 'This course has only one version, so there is nothing to compare yet.' : 'There is no earlier version to compare it with.';
      throw new BadRequestException({ code: VersionErrorCode.NOTHING_TO_COMPARE, message });
    }
    if (from.id === to.id) throw new BadRequestException({ code: VersionErrorCode.SAME_VERSION, message: 'Choose two different versions to compare.' });
    const result = compareVersions(snapshot(byId.get(from.id)!), snapshot(byId.get(to.id)!));
    return { course: { slug: rows.course.slug, title: rows.course.title }, from, to, ...result };
  }
}

function snapshot(row: VersionRow): VersionSnapshot {
  const category = row.category ? (row.category.parent ? `${row.category.parent.name} › ${row.category.name}` : row.category.name) : row.newCategoryName ? `${row.newCategoryName} (proposed)` : null;
  return {
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    level: row.level,
    priceMinor: row.priceMinor,
    currency: row.currency,
    language: row.language,
    codeLanguage: row.codeLanguage,
    previewPages: row.previewPages,
    category,
    thumbnailUrl: row.thumbnailUrl,
    promoVideoUrl: row.promoVideoUrl,
    promoCaptions: parseCaptions(row.promoCaptions),
    outcomes: row.outcomes,
    requirements: row.requirements,
    translations: parseTranslations(row.translations),
    content: row.content as unknown as DraftContent,
  };
}
