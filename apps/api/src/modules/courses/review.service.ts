import { existsSync, rmSync } from 'node:fs';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { loadCoursePackage, packageDir, packageStats, prisma, syncCurriculum, type Prisma } from '@qademy/db';
import { slugify, type CategoryOption, type DraftContent, type DraftDetail, type DraftSummary, type SessionUser } from '@qademy/shared';
import { coursesDir, draftToPackage, inside, writePackage } from './course-folders';
import { DraftsService } from './drafts.service';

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

  constructor(private readonly drafts: DraftsService) {}

  async queue(status: 'IN_REVIEW' | 'DONE'): Promise<DraftSummary[]> {
    const rows = await prisma.courseDraft.findMany({
      where: status === 'IN_REVIEW' ? { status: 'IN_REVIEW' } : { status: { in: ['APPROVED', 'REJECTED'] } },
      include: {
        author: { select: { name: true, email: true } },
        category: { select: { name: true, parent: { select: { name: true } } } },
        course: { select: { slug: true, contentPath: true } },
      },
      orderBy: status === 'IN_REVIEW' ? { submittedAt: 'asc' } : { reviewedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => this.drafts.summary(r));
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
    const row = await prisma.courseDraft.findUnique({ where: { id }, include: { course: { select: { id: true, slug: true, contentPath: true, publishedAt: true } } } });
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
      prisma.notification.create({
        data: { userId: row.authorId, type: 'course.rejected', title: `“${row.title}” needs changes`, body: note.trim().slice(0, 500), link: `/instructor/courses/${id}` },
      }),
    ]);
    return this.drafts.detail(await this.drafts.find(reviewer, id));
  }

  async approve(reviewer: SessionUser, id: string, categoryId: string): Promise<DraftDetail> {
    const row = await this.submitted(reviewer, id);
    const sub = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true, slug: true, parent: { select: { slug: true } } } });
    if (!sub?.parent) throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'Choose a subcategory for the course, such as Programming languages › Python.' });

    const existing = row.course;
    const slug = existing?.slug ?? row.slug;
    if (!existing && (await prisma.course.findUnique({ where: { slug }, select: { id: true } }))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `A course at /courses/${slug} was published in the meantime. Send it back so the instructor can choose another address.` });
    }

    // 1. The package, in the folder of its category. Swapped in only once complete.
    const root = coursesDir();
    const contentPath = `${sub.parent.slug}/${sub.slug}/${slug}`;
    const dir = inside(root, contentPath);
    const content = row.content as unknown as DraftContent;
    const pkg = draftToPackage({ title: row.title, codeLanguage: row.codeLanguage, content });
    const now = new Date();
    const readme =
      `# ${row.title}\n\nWritten by Qademy's course builder. Edit the course in the builder (/instructor), not here: ` +
      `the next approved version replaces this folder.\n\n- Course: /courses/${slug}\n- Draft: ${row.id}\n- Approved: ${now.toISOString()}\n`;
    const written = writePackage(dir, pkg, readme);

    try {
      // What the player will read, so the catalog counts match it exactly.
      const loaded = loadCoursePackage(dir);
      const stats = { ...packageStats(loaded, true), position: 100, prerequisites: [] as string[] };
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
          await syncCurriculum(tx, { courseId: course.id, slug, pkg: loaded, previewPages: row.previewPages });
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
          await tx.notification.create({
            data: { userId: row.authorId, type: 'course.approved', title: `“${row.title}” is published`, body: 'Learners can find it in the catalog now.', link: `/courses/${slug}` },
          });
        },
        { timeout: 120_000 },
      );
    } catch (err) {
      written.rollback();
      throw err;
    }
    written.commit();

    // The course moved to another category: remove its old folder (only a folder this builder wrote).
    if (existing?.contentPath && existing.contentPath !== contentPath) {
      const old = packageDir(existing.contentPath);
      if (old && existsSync(old)) {
        rmSync(old, { recursive: true, force: true });
        this.logger.log(`Moved ${slug} from ${existing.contentPath} to ${contentPath}`);
      }
    }
    this.logger.log(`Published ${slug} to ${contentPath}`);
    return this.drafts.detail(await this.drafts.find(reviewer, id));
  }
}
