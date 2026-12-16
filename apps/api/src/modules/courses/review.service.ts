import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { loadCoursePackage, packageDir, packageStats, prisma, syncCurriculum, videoLengths, type Prisma } from '@qademy/db';
import {
  freePageIds,
  pageCountProblem,
  slugify,
  type AdminCourseRow,
  type CategoryOption,
  type DraftContent,
  type DraftDetail,
  type DraftSummary,
  type ReviewBoard,
  type InstructorOption,
  type SessionUser,
} from '@qademy/shared';
import { archiveDir, coursesDir, draftToPackage, inside, previewsDir, writePackage } from './course-folders';
import { NotificationsService } from '../notifications/notifications.service';
import { draftInclude, DraftsService } from './drafts.service';

/** "Before you start" for a course that lists nothing itself (the same note the imported courses carry). */
const DEFAULT_REQUIREMENT = {
  code: 'A computer with an up-to-date Chrome, Edge or Firefox. Code runs in the browser, so there is nothing to install.',
  plain: 'A computer with an up-to-date Chrome, Edge or Firefox.',
};

/**
 * Reviewing submitted courses (FR-ADM): admins and content moderators approve or reject a whole course.
 *
 * Approving publishes it: the course is written as a package into COURSES_DIR/<category>/<subcategory>/<slug>/
 * (replacing the previous version of the course, if any), and its Course, Section and Lecture rows are created or
 * updated from that package, so the player serves it like any other course.
 */
@Injectable()
export class ReviewService {
  private readonly logger = new Logger(ReviewService.name);

  constructor(
    private readonly drafts: DraftsService,
    private readonly notifications: NotificationsService,
  ) {}

  async queue(status: 'IN_REVIEW' | 'DONE'): Promise<DraftSummary[]> {
    const rows = await prisma.courseDraft.findMany({
      where: status === 'IN_REVIEW' ? { status: 'IN_REVIEW' } : { status: { in: ['APPROVED', 'REJECTED'] } },
      include: draftInclude,
      orderBy: status === 'IN_REVIEW' ? { submittedAt: 'asc' } : { reviewedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => this.drafts.summary(r));
  }

  /**
   * The review page's four groups, in order: under review, awaiting review, sent back (waiting for the instructor:
   * still REJECTED, or already being changed again), and the approved version of each published course.
   */
  async board(): Promise<ReviewBoard> {
    const [submitted, sentBack, approved] = await Promise.all([
      prisma.courseDraft.findMany({ where: { status: 'IN_REVIEW' }, include: draftInclude, orderBy: { submittedAt: 'asc' } }),
      prisma.courseDraft.findMany({
        where: { OR: [{ status: 'REJECTED' }, { status: 'DRAFT', reviewNote: { not: null }, reviewedAt: { not: null } }] },
        include: draftInclude,
        orderBy: { reviewedAt: 'desc' },
        take: 200,
      }),
      // Newest decision first; only the latest approved version of each course is kept below.
      prisma.courseDraft.findMany({ where: { status: 'APPROVED' }, include: draftInclude, orderBy: { reviewedAt: 'desc' } }),
    ]);
    const seen = new Set<string>();
    const published = approved.filter((d) => d.courseId && !seen.has(d.courseId) && seen.add(d.courseId));
    const summary = (d: (typeof submitted)[number]) => this.drafts.summary(d);
    return {
      inProgress: submitted.filter((d) => d.reviewStartedAt).map(summary),
      awaiting: submitted.filter((d) => !d.reviewStartedAt).map(summary),
      sentBack: sentBack.map(summary),
      published: published.map(summary),
    };
  }

  /**
   * A reviewer opens a submitted course: it moves to "Review under progress" with their name. The first reviewer to
   * open it keeps it; the author can't review their own course.
   */
  async start(reviewer: SessionUser, id: string): Promise<{ reviewer: string | null; reviewStartedAt: string | null }> {
    const row = await prisma.courseDraft.findUnique({ where: { id }, select: { status: true, authorId: true } });
    if (!row || row.status === 'DRAFT') throw new NotFoundException({ code: 'DRAFT_NOT_FOUND', message: 'There is no such course waiting for review.' });
    if (row.status === 'IN_REVIEW' && row.authorId !== reviewer.id) {
      await prisma.courseDraft.updateMany({ where: { id, status: 'IN_REVIEW', reviewStartedAt: null }, data: { reviewerId: reviewer.id, reviewStartedAt: new Date() } });
    }
    const now = await prisma.courseDraft.findUnique({ where: { id }, select: { reviewStartedAt: true, reviewer: { select: { name: true } } } });
    return { reviewer: now?.reviewer?.name ?? null, reviewStartedAt: now?.reviewStartedAt?.toISOString() ?? null };
  }

  // ------------------------------------------------------------------------------------------ who teaches what

  /** Every course with its instructor and any change in progress, for Admin › Courses. */
  async courses(): Promise<AdminCourseRow[]> {
    const rows = await prisma.course.findMany({
      orderBy: [{ category: { name: 'asc' } }, { title: 'asc' }],
      select: {
        slug: true,
        title: true,
        status: true,
        category: { select: { name: true, parent: { select: { name: true } } } },
        instructor: { select: { id: true, name: true, email: true } },
        drafts: { where: { status: { not: 'APPROVED' } }, select: { id: true, status: true, author: { select: { name: true } } }, take: 1 },
        _count: { select: { enrollments: true, orderItems: true } },
      },
    });
    return rows.map((c) => ({
      slug: c.slug,
      title: c.title,
      status: c.status,
      category: c.category ? { name: c.category.name, parent: c.category.parent?.name ?? null } : null,
      instructor: c.instructor,
      openDraft: c.drafts[0] ? { id: c.drafts[0].id, author: c.drafts[0].author.name, status: c.drafts[0].status } : null,
      learners: c._count.enrollments,
      purchases: c._count.orderItems,
    }));
  }

  /** Accounts that can teach (instructors), to assign courses to. */
  async instructors(): Promise<InstructorOption[]> {
    return prisma.user.findMany({
      where: { roles: { has: 'INSTRUCTOR' }, deletedAt: null, suspendedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, email: true },
    });
  }

  /**
   * Hand a course to an instructor: from then on they see it in My courses and can change it in the course builder
   * (the changes are reviewed as usual). A change already started by the previous instructor moves with the course,
   * unless it is being reviewed: decide on that first.
   */
  async assign(admin: SessionUser, slug: string, instructorId: string): Promise<AdminCourseRow[]> {
    const course = await prisma.course.findUnique({
      where: { slug },
      select: { id: true, title: true, instructorId: true, drafts: { where: { status: { not: 'APPROVED' } }, select: { id: true, status: true } } },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course.' });
    const teacher = await prisma.user.findFirst({ where: { id: instructorId, roles: { has: 'INSTRUCTOR' }, deletedAt: null }, select: { id: true, name: true } });
    if (!teacher) throw new BadRequestException({ code: 'NOT_INSTRUCTOR', message: 'Choose an instructor account.' });
    if (course.instructorId === teacher.id) return this.courses();
    if (course.drafts.some((d) => d.status === 'IN_REVIEW')) {
      throw new ConflictException({ code: 'IN_REVIEW', message: 'A change to this course is waiting for review. Approve it or send it back before handing the course over.' });
    }
    await prisma.$transaction([
      prisma.course.update({ where: { id: course.id }, data: { instructorId: teacher.id } }),
      prisma.courseDraft.updateMany({ where: { courseId: course.id, status: { not: 'APPROVED' } }, data: { authorId: teacher.id } }),
      prisma.auditLog.create({
        data: { actorId: admin.id, action: 'course.assign', targetType: 'Course', targetId: course.id, before: { instructorId: course.instructorId }, after: { instructorId: teacher.id } },
      }),
    ]);
    await this.notifications.notify('course-updates', 'course.assigned', [
      {
        userId: teacher.id,
        title: `You now teach “${course.title}”`,
        body: 'Open it from My courses to change it in the course builder. Changes are reviewed before learners see them.',
        link: '/instructor',
      },
    ]);
    this.logger.log(`${admin.email} assigned ${slug} to ${teacher.name}`);
    return this.courses();
  }

  // ------------------------------------------------------------------------------------------ unpublish, publish, delete

  private async courseBySlug(slug: string) {
    const course = await prisma.course.findUnique({
      where: { slug },
      select: { id: true, slug: true, title: true, status: true, contentPath: true, instructorId: true, _count: { select: { enrollments: true, orderItems: true } } },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course.' });
    return course;
  }

  /**
   * Take a course out of the catalog and send it back to its instructor to check: nobody can find, enrol in or buy it
   * any more, while learners already enrolled (free or paid) keep it and go on learning.
   *
   * The instructor gets the course in the builder as a change sent back with the reviewer's reason (Moderator waiting
   * for my response): their open change if they have one (even one being reviewed), or a new one from the published
   * version. When they submit it and a reviewer approves it, the course is back in the catalog.
   */
  async unpublish(admin: SessionUser, slug: string, reason: string): Promise<AdminCourseRow[]> {
    const course = await this.courseBySlug(slug);
    if (course.status !== 'PUBLISHED') throw new ConflictException({ code: 'NOT_PUBLISHED', message: 'This course is not published.' });
    const note = reason.trim();
    // A course the builder can't open (an imported one whose files are missing or use settings it can't keep) is still
    // unpublished: its instructor is told why, without a change to open.
    let draft: { id: string; status: string } | null = null;
    try {
      draft = await this.drafts.openChange(course.instructorId, slug);
    } catch (err) {
      if (!(err instanceof ConflictException) || (err.getResponse() as { code?: string }).code === 'EDIT_IN_PROGRESS') throw err;
      this.logger.warn(`${slug} can't be opened in the builder, so it is unpublished without a change for its instructor: ${(err as Error).message}`);
    }
    const now = new Date();
    await prisma.$transaction([
      prisma.course.update({ where: { id: course.id }, data: { status: 'UNPUBLISHED' } }),
      ...(draft
        ? [
            prisma.courseDraft.update({
              where: { id: draft.id },
              data: { status: 'REJECTED', reviewNote: note, reviewerId: admin.id, reviewedAt: now, submittedAt: null },
            }),
          ]
        : []),
      prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: 'course.unpublish',
          targetType: 'Course',
          targetId: course.id,
          before: { status: course.status, draftStatus: draft?.status ?? null },
          after: { status: 'UNPUBLISHED', reason: note, draftId: draft?.id ?? null },
        },
      }),
    ]);
    await this.notifications.notify('course-updates', 'course.unpublished', [
      {
        userId: course.instructorId,
        title: draft ? `“${course.title}” was unpublished and sent back to you` : `“${course.title}” was unpublished`,
        body: draft
          ? `${note}\n\nCheck the course, make any changes, and submit it for review. Once it is approved it is back in the catalog. Learners already enrolled can still take it meanwhile.`
          : `${note}\n\nThis course can't be opened in the course builder, so talk to the reviewer about it. Learners already enrolled can still take it meanwhile.`,
        link: draft ? `/instructor/courses/${draft.id}` : '/instructor',
      },
    ]);
    this.logger.log(`${admin.email} unpublished ${slug}${draft ? ` and sent it back to its instructor (draft ${draft.id})` : ''}`);
    return this.courses();
  }

  /**
   * Put an unpublished course back in the catalog as it is, without waiting for its instructor. The change it was sent
   * back with no longer waits for them: it is removed if they haven't touched it, or kept (without the note) as their
   * change in progress if they have.
   */
  async republish(admin: SessionUser, slug: string): Promise<AdminCourseRow[]> {
    const course = await this.courseBySlug(slug);
    if (course.status !== 'UNPUBLISHED') throw new ConflictException({ code: 'NOT_UNPUBLISHED', message: 'Only an unpublished course can be published again.' });
    if (!course.contentPath || !packageDir(course.contentPath)) {
      throw new ConflictException({ code: 'NO_CONTENT', message: 'The course’s files are missing, so it cannot be published. Approve a new version of it from the course builder.' });
    }
    // The change it was sent back with: still sent back, or taken back after a submit (a draft that keeps the note).
    const sentBack = await prisma.courseDraft.findFirst({
      where: { courseId: course.id, OR: [{ status: 'REJECTED' }, { status: 'DRAFT', reviewNote: { not: null }, reviewedAt: { not: null } }] },
      select: { id: true, updatedAt: true, reviewedAt: true },
    });
    if (sentBack) {
      const untouched = !!sentBack.reviewedAt && sentBack.updatedAt.getTime() - sentBack.reviewedAt.getTime() < 2000;
      if (untouched) {
        await prisma.courseDraft.delete({ where: { id: sentBack.id } });
        rmSync(inside(previewsDir(), sentBack.id), { recursive: true, force: true });
      } else await prisma.courseDraft.update({ where: { id: sentBack.id }, data: { status: 'DRAFT', reviewNote: null, reviewedAt: null } });
    }
    await this.setStatus(admin, course, 'PUBLISHED', {
      title: `“${course.title}” is published again`,
      body: sentBack ? 'A reviewer put it back in the catalog, so it no longer needs your check. Learners can find it again.' : 'Learners can find it in the catalog now.',
    });
    return this.courses();
  }

  private async setStatus(
    admin: SessionUser,
    course: { id: string; slug: string; status: string; instructorId: string },
    status: 'PUBLISHED' | 'UNPUBLISHED',
    note: { title: string; body: string },
  ) {
    await prisma.$transaction([
      prisma.course.update({ where: { id: course.id }, data: { status } }),
      prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: status === 'PUBLISHED' ? 'course.republish' : 'course.unpublish',
          targetType: 'Course',
          targetId: course.id,
          before: { status: course.status },
          after: { status },
        },
      }),
    ]);
    await this.notifications.notify('course-updates', `course.${status.toLowerCase()}`, [
      { userId: course.instructorId, title: note.title, body: note.body, link: status === 'PUBLISHED' ? `/courses/${course.slug}` : '/instructor' },
    ]);
    this.logger.log(`${admin.email} set ${course.slug} to ${status}`);
  }

  /**
   * Delete an unpublished course that nobody ever enrolled in or bought (a test or a mistake): its catalog rows, its
   * drafts and their previews. Its folder is moved to the archive (archive/deleted/<path>@<time>), not erased.
   * A course with learners or orders is only ever unpublished, so their access and receipts stay intact.
   */
  async remove(admin: SessionUser, slug: string): Promise<AdminCourseRow[]> {
    const course = await this.courseBySlug(slug);
    if (course.status === 'PUBLISHED') throw new ConflictException({ code: 'PUBLISHED', message: 'Unpublish the course before deleting it.' });
    if (course._count.enrollments || course._count.orderItems) {
      throw new ConflictException({
        code: 'HAS_LEARNERS',
        message: 'Learners have enrolled in or bought this course, so it cannot be deleted. Keep it unpublished instead: they keep their access and receipts.',
      });
    }
    const drafts = await prisma.courseDraft.findMany({ where: { courseId: course.id }, select: { id: true, status: true } });
    if (drafts.some((d) => d.status === 'IN_REVIEW')) {
      throw new ConflictException({ code: 'IN_REVIEW', message: 'A change to this course is waiting for review. Send it back before deleting the course.' });
    }

    // The folder goes first (so the course can't be re-imported from it), and comes back if the database step fails.
    const from = course.contentPath ? packageDir(course.contentPath) : null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const to = from ? inside(archiveDir(), `deleted/${course.contentPath}@${stamp}`) : null;
    if (from && to) {
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
    }
    try {
      await prisma.$transaction([
        prisma.courseDraft.deleteMany({ where: { courseId: course.id } }),
        prisma.course.delete({ where: { id: course.id } }), // its sections, lectures, quizzes, reviews and wishlist entries go with it
        prisma.auditLog.create({
          data: {
            actorId: admin.id,
            action: 'course.delete',
            targetType: 'Course',
            targetId: course.id,
            before: { slug: course.slug, title: course.title, contentPath: course.contentPath, drafts: drafts.map((d) => d.id) },
            after: { archivedTo: to },
          },
        }),
      ]);
    } catch (err) {
      if (from && to) renameSync(to, from);
      throw err;
    }
    for (const d of drafts) rmSync(inside(previewsDir(), d.id), { recursive: true, force: true });
    await this.notifications.notify('course-updates', 'course.deleted', [
      { userId: course.instructorId, title: `“${course.title}” was deleted`, body: 'A reviewer deleted this course. Ask them if you need it back.', link: '/instructor' },
    ]);
    this.logger.log(`${admin.email} deleted ${slug}${to ? ` (folder archived to ${to})` : ''}`);
    return this.courses();
  }

  // ------------------------------------------------------------------------------------------ categories

  /** A new category, or a subcategory of a top-level one (two levels only). Its slug is also its folder name. */
  async createCategory(name: string, parentId?: string): Promise<CategoryOption[]> {
    const clean = name.trim().replace(/\s+/g, ' ');
    const slug = slugify(clean);
    if (!slug) throw new BadRequestException({ code: 'BAD_NAME', message: 'Give the category a name with letters or digits.' });
    if (parentId) {
      const parent = await prisma.category.findUnique({ where: { id: parentId }, select: { parentId: true } });
      if (!parent) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'There is no such category.' });
      if (parent.parentId) throw new BadRequestException({ code: 'TOO_DEEP', message: 'Categories have two levels: a subcategory cannot have its own subcategories.' });
    }
    // Category slugs are unique across both levels (they are also used in catalog filters).
    if (await prisma.category.findUnique({ where: { slug }, select: { id: true } })) {
      throw new ConflictException({ code: 'CATEGORY_EXISTS', message: `There is already a category called “${clean}” (${slug}).` });
    }
    const position = await prisma.category.count({ where: { parentId: parentId ?? null } });
    await prisma.category.create({ data: { name: clean, slug, parentId: parentId ?? null, position } });
    return this.drafts.categories();
  }

  // ------------------------------------------------------------------------------------------ decisions

  private async submitted(reviewer: SessionUser, id: string) {
    const row = await prisma.courseDraft.findUnique({ where: { id }, include: { course: { select: { id: true, slug: true, status: true, contentPath: true, publishedAt: true, categoryId: true, stats: true } } } });
    if (!row || row.status === 'DRAFT') throw new NotFoundException({ code: 'DRAFT_NOT_FOUND', message: 'There is no such course waiting for review.' });
    if (row.status !== 'IN_REVIEW') throw new ConflictException({ code: 'ALREADY_REVIEWED', message: 'This course has already been reviewed.' });
    if (row.authorId === reviewer.id) throw new ForbiddenException({ code: 'OWN_COURSE', message: 'Another reviewer must review your own course.' });
    return row;
  }

  async reject(reviewer: SessionUser, id: string, note: string): Promise<DraftDetail> {
    const row = await this.submitted(reviewer, id);
    await prisma.$transaction([
      prisma.courseDraft.update({ where: { id }, data: { status: 'REJECTED', reviewerId: reviewer.id, reviewedAt: new Date(), reviewNote: note.trim() } }),
      prisma.auditLog.create({ data: { actorId: reviewer.id, action: 'course.reject', targetType: 'CourseDraft', targetId: id, after: { note: note.trim() } } }),
    ]);
    await this.notifications.notify('course-updates', 'course.rejected', [
      { userId: row.authorId, title: `“${row.title}” needs changes`, body: note.trim().slice(0, 500), link: `/instructor/courses/${id}` },
    ]);
    return this.drafts.detail(await this.drafts.find(reviewer, id));
  }

  async approve(reviewer: SessionUser, id: string, categoryId: string): Promise<DraftDetail> {
    const row = await this.submitted(reviewer, id);
    // The same minimum as for submitting: a course (or a quiz on its own) is published only with at least one page.
    const tooSmall = pageCountProblem(row.content as unknown as DraftContent);
    if (tooSmall) throw new BadRequestException({ code: 'TOO_FEW_PAGES', message: `${tooSmall} Send it back so the instructor can add one.` });
    const sub = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true, slug: true, parent: { select: { slug: true } } } });
    if (!sub?.parent) throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'Choose a subcategory for the course, such as Programming languages › Python.' });

    const existing = row.course;
    const slug = existing?.slug ?? row.slug;
    // An unpublished course was sent back to its instructor: approving their change puts it back in the catalog.
    const republished = existing?.status === 'UNPUBLISHED';
    if (!existing && (await prisma.course.findUnique({ where: { slug }, select: { id: true } }))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `A course at /courses/${slug} was published in the meantime. Send it back so the instructor can choose another address.` });
    }

    // 1. The package, in the folder of its category (a course that stays in its category keeps its folder, even one
    //    named before the builder existed). Swapped in only once complete.
    const root = coursesDir();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sameFolder = !!existing?.contentPath && existing.categoryId === sub.id;
    const contentPath = sameFolder ? existing!.contentPath! : `${sub.parent.slug}/${sub.slug}/${slug}`;
    const dir = inside(root, contentPath);
    const content = row.content as unknown as DraftContent;
    const pkg = draftToPackage({ title: row.title, codeLanguage: row.codeLanguage, content });
    const now = new Date();
    const readme =
      `# ${row.title}\n\nWritten by Qademy's course builder. Edit the course in the builder (/instructor), not here: ` +
      `the next approved version replaces this folder.\n\n- Course: /courses/${slug}\n- Draft: ${row.id}\n- Approved: ${now.toISOString()}\n`;
    // The hand-made package a course was imported from is kept in the archive the first time it is replaced.
    const oldHandMade = this.drafts.isHandMade(existing?.contentPath ?? null);
    const archived = existing?.contentPath ? inside(archiveDir(), `${existing.contentPath}@${stamp}`) : undefined;
    const written = writePackage(dir, pkg, readme, {
      template: this.drafts.templateFor({ content: row.content, course: existing }),
      archiveTo: sameFolder && oldHandMade ? archived : undefined,
    });

    try {
      // What the player will read, so the catalog counts match it exactly. An imported course keeps its place in
      // the catalog, its prerequisites and its way of counting modules (only those called "Module …").
      const loaded = loadCoursePackage(dir);
      const before = (existing?.stats ?? {}) as { position?: number; prerequisites?: string[] };
      const stats = {
        ...packageStats(loaded, content.source !== 'package', await videoLengths(prisma, loaded)),
        position: before.position ?? 100,
        prerequisites: before.prerequisites ?? ([] as string[]),
      };
      const data = {
        title: row.title,
        subtitle: row.subtitle,
        description: row.description,
        level: row.level,
        outcomes: row.outcomes,
        // Every course page lists what learners need (FR-DSC-004); a course without its own list gets the browser note.
        requirements: row.requirements.length ? row.requirements : [DEFAULT_REQUIREMENT[row.codeLanguage === 'NONE' ? 'plain' : 'code']],
        priceMinor: row.priceMinor,
        currency: row.currency,
        language: row.language,
        thumbnailUrl: row.thumbnailUrl,
        promoVideoUrl: row.promoVideoUrl,
        status: 'PUBLISHED' as const,
        rejectionReason: null,
        contentPath,
        contentUpdatedAt: now,
        stats: stats as Prisma.InputJsonValue,
        instructorId: row.authorId,
        categoryId: sub.id,
      };
      await prisma.$transaction(
        async (tx) => {
          const course = existing
            ? await tx.course.update({ where: { id: existing.id }, data: { ...data, publishedAt: existing.publishedAt ?? now } })
            : await tx.course.create({ data: { ...data, slug, publishedAt: now } });
          await syncCurriculum(tx, { courseId: course.id, slug, pkg: loaded, previewPages: new Set(freePageIds(content, row.previewPages)) });
          await tx.courseDraft.update({
            where: { id },
            data: { status: 'APPROVED', courseId: course.id, categoryId: sub.id, reviewerId: reviewer.id, reviewedAt: now, reviewNote: null },
          });
          await tx.auditLog.create({
            data: {
              actorId: reviewer.id,
              action: existing ? 'course.approve-update' : 'course.approve',
              targetType: 'Course',
              targetId: course.id,
              before: existing ? { contentPath: existing.contentPath } : undefined,
              after: { draftId: id, contentPath },
            },
          });
        },
        { timeout: 120_000 },
      );
    } catch (err) {
      written.rollback();
      throw err;
    }
    written.commit();
    await this.notifications.notify('course-updates', 'course.approved', [
      {
        userId: row.authorId,
        title: republished ? `“${row.title}” is published again` : `“${row.title}” is published`,
        body: 'Learners can find it in the catalog now.',
        link: `/courses/${slug}`,
      },
    ]);

    // The course moved to another category: remove its old folder, or archive it if it was a hand-made package.
    if (existing?.contentPath && existing.contentPath !== contentPath) {
      const old = packageDir(existing.contentPath);
      if (old && existsSync(old)) {
        if (oldHandMade && archived) {
          mkdirSync(dirname(archived), { recursive: true });
          renameSync(old, archived);
        } else rmSync(old, { recursive: true, force: true });
        this.logger.log(`Moved ${slug} from ${existing.contentPath} to ${contentPath}`);
      }
    }
    this.logger.log(`Published ${slug} to ${contentPath}`);
    return this.drafts.detail(await this.drafts.find(reviewer, id));
  }
}
