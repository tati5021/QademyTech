import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type CourseDraft, type Prisma } from '@qademy/db';
import {
  allPages,
  draftProblems,
  emptyContent,
  LIMITS,
  parseDraftContent,
  slugify,
  SLUG,
  type CategoryOption,
  type DraftContent,
  type DraftDetail,
  type DraftDetails,
  type DraftSummary,
  type SessionUser,
} from '@qademy/shared';
import { draftToPackage, inside, previewsDir, writePackage } from './course-folders';

const draftInclude = {
  author: { select: { name: true, email: true } },
  category: { select: { name: true, parent: { select: { name: true } } } },
  course: { select: { slug: true, contentPath: true } },
} satisfies Prisma.CourseDraftInclude;
type DraftRow = Prisma.CourseDraftGetPayload<{ include: typeof draftInclude }>;

const notFound = () => new NotFoundException({ code: 'DRAFT_NOT_FOUND', message: 'There is no such course draft.' });

/**
 * Course drafts in the course builder (FR-INS): an instructor's own drafts, saved whole on every change, submitted
 * for review as a whole course. Reviewers can read any submitted draft (ReviewService approves or rejects them).
 */
@Injectable()
export class DraftsService {
  // ------------------------------------------------------------------------------------------ reading

  summary(row: DraftRow): DraftSummary {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status,
      courseSlug: row.course?.slug ?? null,
      isUpdate: !!row.courseId && row.status !== 'APPROVED',
      pageCount: allPages(row.content as unknown as DraftContent).length,
      category: row.category ? { name: row.category.name, parent: row.category.parent?.name ?? null } : null,
      author: row.author,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewNote: row.reviewNote,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  detail(row: DraftRow): DraftDetail {
    return {
      ...this.summary(row),
      subtitle: row.subtitle ?? '',
      description: row.description ?? '',
      level: row.level,
      outcomes: row.outcomes,
      requirements: row.requirements,
      priceMinor: row.priceMinor,
      codeLanguage: row.codeLanguage,
      previewPages: row.previewPages,
      categoryId: row.categoryId,
      content: row.content as unknown as DraftContent,
      contentPath: row.course?.contentPath ?? null,
      editable: row.status === 'DRAFT' || row.status === 'REJECTED',
    };
  }

  /** The draft, if this user may see it: its author, or a reviewer once it has been submitted. */
  async find(user: SessionUser, id: string): Promise<DraftRow> {
    const row = await prisma.courseDraft.findUnique({ where: { id }, include: draftInclude });
    if (!row) throw notFound();
    const mine = row.authorId === user.id;
    if (!mine && !(user.canReview && row.status !== 'DRAFT')) throw notFound();
    return row;
  }

  private async findOwn(user: SessionUser, id: string): Promise<DraftRow> {
    const row = await this.find(user, id);
    if (row.authorId !== user.id) throw notFound();
    return row;
  }

  async mine(user: SessionUser): Promise<DraftSummary[]> {
    const rows = await prisma.courseDraft.findMany({ where: { authorId: user.id }, include: draftInclude, orderBy: { updatedAt: 'desc' } });
    // A course's approved drafts are history once a newer draft of it exists: show the newest of each course.
    const seen = new Set<string>();
    return rows
      .filter((r) => {
        if (!r.courseId) return true;
        if (seen.has(r.courseId)) return false;
        seen.add(r.courseId);
        return true;
      })
      .map((r) => this.summary(r));
  }

  async categories(): Promise<CategoryOption[]> {
    const top = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, slug: true, children: { orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, name: true, slug: true } } },
    });
    return top;
  }

  // ------------------------------------------------------------------------------------------ writing

  async create(user: SessionUser, title: string): Promise<DraftDetail> {
    const clean = title.trim().slice(0, LIMITS.title) || 'Untitled course';
    const base = slugify(clean) || 'course';
    let slug = base;
    for (let n = 2; await this.slugTaken(slug); n++) slug = `${base}-${n}`;
    const row = await prisma.courseDraft.create({
      data: { authorId: user.id, title: clean, slug, content: emptyContent() as unknown as Prisma.InputJsonValue, outcomes: [], requirements: [] },
      include: draftInclude,
    });
    return this.detail(row);
  }

  /** Whether a course or another new course's draft already uses this web address. */
  private async slugTaken(slug: string, exceptDraft?: string): Promise<boolean> {
    const [course, draft] = await Promise.all([
      prisma.course.findUnique({ where: { slug }, select: { id: true } }),
      prisma.courseDraft.findFirst({ where: { slug, courseId: null, ...(exceptDraft ? { id: { not: exceptDraft } } : {}) }, select: { id: true } }),
    ]);
    return !!course || !!draft;
  }

  async save(user: SessionUser, id: string, details: DraftDetails, rawContent: unknown): Promise<DraftDetail> {
    const row = await this.findOwn(user, id);
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'This course is being reviewed. Withdraw it from review to change it.' });
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'This version is published. Start a new edit of the course to change it.' });
    let content: DraftContent;
    try {
      content = parseDraftContent(rawContent);
    } catch (err) {
      throw new BadRequestException({ code: 'BAD_CONTENT', message: `The course content could not be saved: ${(err as Error).message}.` });
    }
    // The web address of a published course never changes, so links and progress keep working.
    const slug = row.courseId ? row.slug : details.slug;
    if (!row.courseId && slug !== row.slug && (await this.slugTaken(slug, row.id))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `Another course already uses the address /courses/${slug}. Choose another one.` });
    }
    if (details.categoryId && !(await prisma.category.findFirst({ where: { id: details.categoryId, parentId: { not: null } }, select: { id: true } }))) {
      throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'Choose a subcategory, such as Programming languages › Python.' });
    }
    const saved = await prisma.courseDraft.update({
      where: { id: row.id },
      data: {
        slug,
        title: details.title,
        subtitle: details.subtitle || null,
        description: details.description || null,
        level: details.level,
        outcomes: details.outcomes,
        requirements: details.requirements,
        priceMinor: details.priceMinor,
        codeLanguage: details.codeLanguage,
        previewPages: details.previewPages,
        categoryId: details.categoryId,
        content: content as unknown as Prisma.InputJsonValue,
        // Changing a course that was sent back makes it a draft again.
        status: 'DRAFT',
      },
      include: draftInclude,
    });
    return this.detail(saved);
  }

  async submit(user: SessionUser, id: string): Promise<DraftDetail> {
    const row = await this.findOwn(user, id);
    if (row.status !== 'DRAFT' && row.status !== 'REJECTED') throw new ConflictException({ code: 'NOT_A_DRAFT', message: 'Only a draft can be submitted for review.' });
    const detail = this.detail(row);
    const problems = draftProblems(detail, detail.content);
    if (problems.length) throw new BadRequestException({ code: 'NOT_READY', message: 'The course is not ready for review yet.', problems });
    if (!row.courseId && (await this.slugTaken(row.slug, row.id))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `Another course already uses the address /courses/${row.slug}. Choose another one.` });
    }
    const saved = await prisma.courseDraft.update({
      where: { id: row.id },
      data: { status: 'IN_REVIEW', submittedAt: new Date(), reviewerId: null, reviewedAt: null },
      include: draftInclude,
    });
    // Tell the reviewers there is a course waiting.
    const reviewers = await prisma.user.findMany({
      where: { roles: { has: 'ADMIN' }, deletedAt: null, OR: [{ adminRole: null }, { adminRole: { in: ['SUPER_ADMIN', 'CONTENT_MODERATOR'] } }] },
      select: { id: true },
    });
    if (reviewers.length) {
      await prisma.notification.createMany({
        data: reviewers.map((r) => ({
          userId: r.id,
          type: 'course.submitted',
          title: `“${row.title}” is waiting for review`,
          body: `${user.name} submitted ${row.courseId ? 'changes to a published course' : 'a new course'}.`,
          link: `/admin/review/${row.id}`,
        })),
      });
    }
    return this.detail(saved);
  }

  /** Take a course out of review, back to a draft the author can change. */
  async withdraw(user: SessionUser, id: string): Promise<DraftDetail> {
    const row = await this.findOwn(user, id);
    if (row.status !== 'IN_REVIEW') throw new ConflictException({ code: 'NOT_IN_REVIEW', message: 'This course is not waiting for review.' });
    const saved = await prisma.courseDraft.update({ where: { id: row.id }, data: { status: 'DRAFT', submittedAt: null }, include: draftInclude });
    return this.detail(saved);
  }

  /** Delete a draft that was never published (an edit of a published course just stops; the course stays as it is). */
  async remove(user: SessionUser, id: string): Promise<void> {
    const row = await this.findOwn(user, id);
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'A published version cannot be deleted.' });
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'Withdraw the course from review before deleting it.' });
    await prisma.courseDraft.delete({ where: { id: row.id } });
  }

  /**
   * Start changing a published course: a new draft with the approved version's content. Returns the open draft if
   * there already is one. Only courses built in the course builder can be edited here.
   */
  async editPublished(user: SessionUser, slug: string): Promise<DraftDetail> {
    if (!SLUG.test(slug)) throw notFound();
    const course = await prisma.course.findUnique({ where: { slug }, select: { id: true, instructorId: true } });
    if (!course || course.instructorId !== user.id) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'You have no published course at this address.' });
    const open = await prisma.courseDraft.findFirst({ where: { courseId: course.id, status: { not: 'APPROVED' } }, include: draftInclude });
    if (open) return this.detail(open);
    const approved = await prisma.courseDraft.findFirst({ where: { courseId: course.id, status: 'APPROVED' }, orderBy: { reviewedAt: 'desc' } });
    if (!approved) throw new ConflictException({ code: 'NOT_BUILT_HERE', message: 'This course was not made in the course builder, so it cannot be edited here.' });
    const copy = await prisma.courseDraft.create({
      data: {
        ...pick(approved),
        authorId: user.id,
        courseId: course.id,
        status: 'DRAFT',
        content: approved.content as Prisma.InputJsonValue,
      },
      include: draftInclude,
    });
    return this.detail(copy);
  }

  // ------------------------------------------------------------------------------------------ preview

  /**
   * The draft rendered as a package in previews/<id>/, rewritten when the draft has changed since. Instructors and
   * reviewers try it in the real player; learners never see it.
   */
  async previewDir(user: SessionUser, id: string): Promise<{ dir: string; row: DraftRow }> {
    const row = await this.find(user, id);
    const dir = inside(previewsDir(), row.id);
    const stampFile = join(dir, '.draft-version');
    const stamp = row.updatedAt.toISOString();
    if (!existsSync(stampFile) || readFileSync(stampFile, 'utf8') !== stamp) {
      const content = row.content as unknown as DraftContent;
      const pkg = draftToPackage({ title: row.title, codeLanguage: row.codeLanguage, content });
      writePackage(dir, pkg, `# Preview of “${row.title}”\n\nRendered from course draft ${row.id} for the course builder. Not shown to learners.\n`).commit();
      writeFileSync(stampFile, stamp);
    }
    return { dir, row };
  }

  /** Page ids of a draft, in order (all of them are open in a preview). */
  pageIds(row: CourseDraft): string[] {
    return allPages(row.content as unknown as DraftContent).map((p) => p.id);
  }
}

/** The fields of a draft that carry over into a new draft of the same course. */
function pick(d: CourseDraft) {
  return {
    slug: d.slug,
    title: d.title,
    subtitle: d.subtitle,
    description: d.description,
    level: d.level,
    outcomes: d.outcomes,
    requirements: d.requirements,
    priceMinor: d.priceMinor,
    currency: d.currency,
    codeLanguage: d.codeLanguage,
    previewPages: d.previewPages,
    categoryId: d.categoryId,
  };
}
