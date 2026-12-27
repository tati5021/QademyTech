import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { loadCoursePackage, packageDir, prisma, type CourseDraft, type Prisma } from '@qademy/db';
import {
  coursePriceProblem,
  PriceTierErrorCode,
  allPages,
  CATEGORY_NEEDED,
  cleanResourceName,
  COURSE_LANGUAGE_OPTIONS,
  extensionOf,
  isResourceType,
  isSubtitleType,
  parseCaptions,
  type DraftCaption,
  readSubtitles,
  uploadedSubtitles,
  uploadedSubtitlesUrl,
  newItemId,
  PREVIEW_ALL,
  draftProblems,
  emptyContent,
  LIMITS,
  parseChecklist,
  parseDraftContent,
  parseTranslations,
  type CourseTranslations,
  resubmitted,
  unfinished,
  slugify,
  SLUG,
  THUMBNAIL,
  type CategoryOption,
  type DraftContent,
  type DraftDetail,
  type DraftDetails,
  type DraftResource,
  type DraftSummary,
  type SessionUser,
  type TaughtCourse,
  type UploadedSubtitles,
} from '@qademy/shared';
import { isStaffEdit, mayChangeDraft } from '../auth/staff';
import { mediaPath, promoSubtitlesFile, saveMedia, saveResource, saveSubtitles, subtitlesPath } from '../media/media-store';
import { draftVideoAddress, uploadedVideoProblems } from '../media/videos.service';
import { priceTiers } from '../commerce/price-tiers.service';
import { NotificationsService } from '../notifications/notifications.service';
import { builtByBuilder, draftToPackage, inside, previewsDir, writePackage } from './course-folders';
import { packageLanguage, packageToDraft } from './course-import';

/** Uploaded subtitles a page names whose file isn't there, worded like the builder's other checks. */
const missingSubtitles = (content: DraftContent, promo: DraftCaption[]): string[] => [
  ...promo.flatMap((c) => {
    const file = uploadedSubtitles(c.url);
    return file && !existsSync(subtitlesPath(file)) ? [`Promo video: the ${c.label || c.lang} subtitles were not found. Upload them again.`] : [];
  }),
  ...content.modules.flatMap((m) =>
    m.lessons.flatMap((l) =>
      l.pages.flatMap((p) =>
        (p.captions ?? []).flatMap((c) => {
          const file = uploadedSubtitles(c.url);
          return file && !existsSync(subtitlesPath(file)) ? [`${m.title} › ${l.title} › ${p.title}: the ${c.label || c.lang} subtitles were not found. Upload them again.`] : [];
        }),
      ),
    ),
  ),
];

export const draftInclude = {
  author: { select: { name: true, email: true } },
  category: { select: { name: true, parent: { select: { name: true } } } },
  course: {
    select: {
      slug: true,
      status: true,
      contentPath: true,
      categoryId: true,
      instructorId: true,
      priceMinor: true,
      instructor: { select: { name: true } },
      // When the published version was last replaced, to warn about a change started before that.
      drafts: { where: { status: 'APPROVED' }, orderBy: { reviewedAt: 'desc' }, take: 1, select: { reviewedAt: true } },
    },
  },
  reviewer: { select: { name: true } },
} satisfies Prisma.CourseDraftInclude;
type DraftRow = Prisma.CourseDraftGetPayload<{ include: typeof draftInclude }>;

/** Raise when draftToPackage changes what it writes, so previews rendered before are rendered again. */
const PREVIEW_FORMAT = 3; // 2: a module's own title is its short label in the player; 3: imported courses' too

const notFound = () => new NotFoundException({ code: 'DRAFT_NOT_FOUND', message: 'There is no such course draft.' });

/**
 * Course drafts in the course builder (FR-INS): an instructor's own drafts, saved whole on every change, submitted
 * for review as a whole course. Reviewers can read any submitted draft (ReviewService approves or rejects them).
 */
@Injectable()
export class DraftsService {
  constructor(private readonly notifications: NotificationsService) {}

  // ------------------------------------------------------------------------------------------ reading

  summary(row: DraftRow): DraftSummary {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status,
      courseSlug: row.course?.slug ?? null,
      courseUnpublished: row.course?.status === 'UNPUBLISHED',
      isUpdate: !!row.courseId && row.status !== 'APPROVED',
      staffEdit: isStaffEdit(row),
      pageCount: allPages(row.content as unknown as DraftContent).length,
      category: row.category ? { name: row.category.name, parent: row.category.parent?.name ?? null } : null,
      author: row.author,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewNote: row.reviewNote,
      updatedAt: row.updatedAt.toISOString(),
      reviewer: row.reviewer,
      reviewStartedAt: row.reviewStartedAt?.toISOString() ?? null,
    };
  }

  detail(row: DraftRow): DraftDetail {
    const replacedAt = row.course?.drafts[0]?.reviewedAt;
    return {
      ...this.summary(row),
      subtitle: row.subtitle ?? '',
      description: row.description ?? '',
      level: row.level,
      outcomes: row.outcomes,
      requirements: row.requirements,
      translations: parseTranslations(row.translations),
      priceMinor: row.priceMinor,
      codeLanguage: row.codeLanguage,
      language: row.language,
      thumbnailUrl: row.thumbnailUrl,
      promoVideoUrl: row.promoVideoUrl ?? '',
      promoCaptions: parseCaptions(row.promoCaptions),
      previewPages: row.previewPages,
      categoryId: row.categoryId,
      newCategoryName: row.newCategoryName,
      newCategoryParentId: row.newCategoryParentId,
      newCategoryParentName: row.newCategoryParentName,
      content: row.content as unknown as DraftContent,
      contentPath: row.course?.contentPath ?? null,
      courseCategoryId: row.course?.categoryId ?? null,
      coursePriceMinor: row.course?.priceMinor ?? null,
      instructorName: row.course?.instructor.name ?? null,
      courseChangedAt: row.status !== 'APPROVED' && replacedAt && replacedAt > row.createdAt ? replacedAt.toISOString() : null,
      reviewChecklist: parseChecklist(row.reviewChecklist),
      editable: row.status === 'DRAFT' || row.status === 'REJECTED',
    };
  }

  /**
   * The draft, if this user may see it: its author, or a reviewer once it has been submitted. A reviewer's direct edit
   * closes to its author when they are no longer a reviewer.
   */
  async find(user: SessionUser, id: string): Promise<DraftRow> {
    const row = await prisma.courseDraft.findUnique({ where: { id }, include: draftInclude });
    if (!row) throw notFound();
    const mine = row.authorId === user.id && (row.status === 'APPROVED' || !isStaffEdit(row) || mayChangeDraft(user, row));
    // Staff without two-step sign-in (FR-ACC-006) don't see others' drafts until they turn it on.
    if (!mine && !(user.canReview && !user.mustTurnOnTwoStep && row.status !== 'DRAFT')) throw notFound();
    return row;
  }

  private async findOwn(user: SessionUser, id: string): Promise<DraftRow> {
    const row = await prisma.courseDraft.findUnique({ where: { id }, include: draftInclude });
    if (row && mayChangeDraft(user, row)) return row;
    if (!user.canTeach) throw new ForbiddenException({ code: 'NOT_INSTRUCTOR', message: 'Only instructors can build courses.' });
    throw notFound();
  }

  async mine(user: SessionUser): Promise<DraftSummary[]> {
    const rows = await prisma.courseDraft.findMany({ where: { authorId: user.id }, include: draftInclude, orderBy: { updatedAt: 'desc' } });
    // A course's approved drafts are history once a newer draft of it exists: show the newest of each course.
    const seen = new Set<string>();
    return rows
      .filter((r) => {
        if (!r.courseId) return true;
        // A course handed to another instructor leaves this one's list.
        if (r.course && r.course.instructorId !== user.id) return false;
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

  /**
   * Store a file for a page's downloads (FR-LRN-005) and return it as a download; the builder adds it to the page and
   * saves. Only the draft's author, while the draft can be changed; only the file types learners may be given.
   */
  async addResource(user: SessionUser, id: string, upload: { buffer: Buffer; size: number; originalname: string }): Promise<DraftResource> {
    const row = await this.findOwn(user, id);
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'This course is being reviewed. Withdraw it from review to change it.' });
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'This version is published. Start a new edit of the course to change it.' });
    // Browsers send the name as UTF-8; multer reads it as Latin-1.
    const name = cleanResourceName(Buffer.from(upload.originalname ?? '', 'latin1').toString('utf8'));
    const ext = extensionOf(name);
    if (!isResourceType(name)) {
      throw new BadRequestException({ code: 'RESOURCE_TYPE', message: `Learners can't be given ${ext ? `.${ext} files` : 'files without an extension'}. Upload a PDF, slides, a document, a spreadsheet, code, text, data, a ZIP or an image.` });
    }
    if (!upload.size) throw new BadRequestException({ code: 'RESOURCE_EMPTY', message: 'The file is empty.' });
    const file = await saveResource(ext, upload.buffer);
    return { id: newItemId(), name, file, size: upload.size };
  }

  /**
   * Store subtitles for a lesson or promo video (FR-ADV-008) and return their address; the builder adds them to it and
   * saves. Kept as WebVTT whichever of the two kinds of file was sent.
   */
  async addSubtitles(user: SessionUser, id: string, upload: { buffer: Buffer; originalname: string }): Promise<UploadedSubtitles> {
    const row = await this.findOwn(user, id);
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'This course is being reviewed. Withdraw it from review to change it.' });
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'This version is published. Start a new edit of the course to change it.' });
    const refuse = (message: string) => new BadRequestException({ code: 'SUBTITLES_UNREADABLE', message });
    if (!isSubtitleType(upload.originalname ?? '')) throw refuse('Upload a WebVTT (.vtt) or SubRip (.srt) file.');
    const { buffer } = upload;
    const utf16 = buffer[0] === 0xff && buffer[1] === 0xfe ? 'utf-16le' : buffer[0] === 0xfe && buffer[1] === 0xff ? 'utf-16be' : null;
    let text: string;
    try {
      text = new TextDecoder(utf16 ?? 'utf-8', { fatal: true }).decode(buffer);
    } catch {
      throw refuse('The file’s letters can’t be read. Save it with the encoding UTF-8 and upload it again.');
    }
    const read = readSubtitles(text);
    if ('problem' in read) throw refuse(read.problem);
    return { url: uploadedSubtitlesUrl(await saveSubtitles(read.vtt)), lines: read.lines, endSeconds: read.endSeconds };
  }

  /**
   * Store a course picture (FR-INS-005) and return its address. Its contents must be a JPEG, PNG or WebP image, large
   * enough to stay sharp on the course page. It is turned upright, cropped to 16:9 around its middle and saved as WebP,
   * which drops its metadata (camera, place). Earlier pictures stay: the published course or an undo may still use them.
   */
  async addThumbnail(user: SessionUser, id: string, image: Buffer): Promise<string> {
    const row = await this.findOwn(user, id);
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'This course is being reviewed. Withdraw it from review to change it.' });
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'This version is published. Start a new edit of the course to change it.' });
    const options = { limitInputPixels: 50_000_000 };
    const meta = await sharp(image, options).metadata().catch(() => null);
    if (!meta || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new BadRequestException({ code: 'THUMBNAIL_NOT_IMAGE', message: 'Choose a JPEG, PNG or WebP picture.' });
    const { width, height } = meta.autoOrient;
    if (width < THUMBNAIL.minWidth || height < THUMBNAIL.minHeight) {
      throw new BadRequestException({
        code: 'THUMBNAIL_TOO_SMALL',
        message: `The picture is ${width} × ${height} pixels. Choose one of at least ${THUMBNAIL.minWidth} × ${THUMBNAIL.minHeight}; ${THUMBNAIL.width} × ${THUMBNAIL.height} is best.`,
      });
    }
    let webp: Buffer;
    try {
      webp = await sharp(image, options).rotate().resize(THUMBNAIL.width, THUMBNAIL.height, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
    } catch {
      throw new BadRequestException({ code: 'THUMBNAIL_NOT_IMAGE', message: 'This picture can’t be read. Choose another JPEG, PNG or WebP picture.' });
    }
    return saveMedia('courses', row.id, webp);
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
    let translations: CourseTranslations | undefined;
    try {
      translations = details.translations && parseTranslations(details.translations);
    } catch (err) {
      throw new BadRequestException({ code: 'BAD_TRANSLATIONS', message: `The details in other languages could not be saved: ${(err as Error).message}.` });
    }
    // The web address of a published course never changes, so links and progress keep working.
    const slug = row.courseId ? row.slug : details.slug;
    if (!row.courseId && slug !== row.slug && (await this.slugTaken(slug, row.id))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `Another course already uses the address /courses/${slug}. Choose another one.` });
    }
    if (details.categoryId && !(await prisma.category.findFirst({ where: { id: details.categoryId, parentId: { not: null } }, select: { id: true } }))) {
      throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'Choose a subcategory, such as Programming languages › Python.' });
    }
    if (details.language && details.language !== row.language && !(COURSE_LANGUAGE_OPTIONS as readonly string[]).includes(details.language)) {
      throw new BadRequestException({ code: 'BAD_LANGUAGE', message: 'Choose the course language from the list.' });
    }
    // FR-INS-010: a new price is Free or a tier; a price the course already has may stay although it is no longer one.
    if (details.priceMinor !== row.priceMinor) {
      const problem = coursePriceProblem(details.priceMinor, await priceTiers(), [row.course?.priceMinor]);
      if (problem) throw new BadRequestException({ code: PriceTierErrorCode.NOT_A_TIER, message: problem });
    }
    if (details.thumbnailUrl && details.thumbnailUrl !== row.thumbnailUrl && !existsSync(mediaPath('courses', basename(details.thumbnailUrl)))) {
      throw new BadRequestException({ code: 'BAD_THUMBNAIL', message: 'The thumbnail was not found. Upload it again.' });
    }
    // A proposed new subcategory only counts when no existing one is chosen; it goes under a real top-level category.
    const newName = details.categoryId ? null : details.newCategoryName?.trim().replace(/\s+/g, ' ') || null;
    let newParent = newName ? details.newCategoryParentId ?? null : null;
    if (newName && newName.length < 2) throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'The new category name needs at least 2 characters.' });
    if (newParent && !(await prisma.category.findFirst({ where: { id: newParent, parentId: null }, select: { id: true } }))) newParent = null;
    // Or under a new top-level category the instructor names (e.g. "AI"); one that already exists is used instead.
    let newParentName = newName && !newParent ? details.newCategoryParentName?.trim().replace(/\s+/g, ' ') || null : null;
    if (newParentName) {
      if (newParentName.length < 2) throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'The new top-level category name needs at least 2 characters.' });
      const top = await prisma.category.findFirst({
        where: { parentId: null, OR: [{ slug: slugify(newParentName) }, { name: { equals: newParentName, mode: 'insensitive' } }] },
        select: { id: true },
      });
      if (top) [newParent, newParentName] = [top.id, null];
      else if (slugify(newParentName) === slugify(newName!)) {
        throw new BadRequestException({ code: 'BAD_CATEGORY', message: 'Give the subcategory a different name from its new top-level category, such as AI › Machine learning.' });
      }
    }
    let promoCaptions: DraftCaption[] | undefined;
    try {
      promoCaptions = details.promoCaptions && parseCaptions(details.promoCaptions);
    } catch (err) {
      throw new BadRequestException({ code: 'BAD_SUBTITLES', message: `The promo video’s subtitles can’t be saved: ${(err as Error).message}.` });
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
        // Left out of the save: unchanged.
        translations: translations as Prisma.InputJsonValue | undefined,
        language: details.language ?? undefined,
        thumbnailUrl: details.thumbnailUrl,
        promoVideoUrl: details.promoVideoUrl == null ? undefined : details.promoVideoUrl.trim() || null,
        promoCaptions: promoCaptions as unknown as Prisma.InputJsonValue | undefined,
        previewPages: details.previewPages,
        categoryId: details.categoryId,
        newCategoryName: newName,
        newCategoryParentId: newParent,
        newCategoryParentName: newParentName,
        content: content as unknown as Prisma.InputJsonValue,
        // Changing a course that was sent back makes it a draft again.
        status: 'DRAFT',
      },
      include: draftInclude,
    });
    return this.detail(saved);
  }

  /** What keeps a draft from being submitted or published: its details, its pages, and uploaded videos not ready yet (FR-INS-003). */
  private async problems(row: DraftRow): Promise<string[]> {
    const detail = this.detail(row);
    return [...draftProblems(detail, detail.content), ...(await uploadedVideoProblems(row, detail.content, row.promoVideoUrl)), ...missingSubtitles(detail.content, detail.promoCaptions ?? [])];
  }

  /** A reviewer's direct edit, checked and ready to publish (FR-ADM-003); ReviewService publishes it. */
  async staffEditToPublish(user: SessionUser, id: string): Promise<{ categoryId: string }> {
    const row = await this.findOwn(user, id);
    if (!isStaffEdit(row)) throw new ConflictException({ code: 'OWN_COURSE', message: 'You teach this course: submit the change, and another reviewer approves it.' });
    if (row.status !== 'DRAFT') throw new ConflictException({ code: 'NOT_A_DRAFT', message: 'This edit has already been published.' });
    const problems = await this.problems(row);
    // A proposed category is created on the review page, which a direct edit doesn't go through.
    if (!row.categoryId) problems.push(CATEGORY_NEEDED);
    if (problems.length || !row.categoryId) throw new BadRequestException({ code: 'NOT_READY', message: 'The course is not ready to publish yet.', problems });
    return { categoryId: row.categoryId };
  }

  async submit(user: SessionUser, id: string): Promise<DraftDetail> {
    const row = await this.findOwn(user, id);
    if (isStaffEdit(row)) throw new ConflictException({ code: 'STAFF_EDIT', message: 'You are editing this course directly: publish it instead of submitting it for review.' });
    if (row.status !== 'DRAFT' && row.status !== 'REJECTED') throw new ConflictException({ code: 'NOT_A_DRAFT', message: 'Only a draft can be submitted for review.' });
    const problems = await this.problems(row);
    if (problems.length) throw new BadRequestException({ code: 'NOT_READY', message: 'The course is not ready for review yet.', problems });
    if (!row.courseId && (await this.slugTaken(row.slug, row.id))) {
      throw new ConflictException({ code: 'SLUG_TAKEN', message: `Another course already uses the address /courses/${row.slug}. Choose another one.` });
    }
    const saved = await prisma.courseDraft.update({
      where: { id: row.id },
      data: { status: 'IN_REVIEW', submittedAt: new Date(), reviewerId: null, reviewedAt: null, reviewStartedAt: null, reviewChecklist: resubmitted(parseChecklist(row.reviewChecklist)) as Prisma.InputJsonValue },
      include: draftInclude,
    });
    // Tell the reviewers there is a course waiting.
    const reviewers = await prisma.user.findMany({
      where: { roles: { has: 'ADMIN' }, deletedAt: null, OR: [{ adminRole: null }, { adminRole: { in: ['SUPER_ADMIN', 'CONTENT_MODERATOR'] } }] },
      select: { id: true },
    });
    await this.notifications.notify(
      'review-queue',
      'course.submitted',
      reviewers.map((r) => ({
        userId: r.id,
        title: `“${row.title}” is waiting for review`,
        body: `${user.name} submitted ${row.courseId ? 'changes to a published course' : 'a new course'}.`,
        link: `/admin/review/${row.id}`,
      })),
    );
    return this.detail(saved);
  }

  /** Take a course out of review, back to a draft the author can change. */
  async withdraw(user: SessionUser, id: string): Promise<DraftDetail> {
    const row = await this.findOwn(user, id);
    if (row.status !== 'IN_REVIEW') throw new ConflictException({ code: 'NOT_IN_REVIEW', message: 'This course is not waiting for review.' });
    const saved = await prisma.courseDraft.update({ where: { id: row.id }, data: { status: 'DRAFT', submittedAt: null, reviewChecklist: unfinished(parseChecklist(row.reviewChecklist)) as Prisma.InputJsonValue }, include: draftInclude });
    return this.detail(saved);
  }

  /** Delete a draft that was never published (an edit of a published course just stops; the course stays as it is). */
  async remove(user: SessionUser, id: string): Promise<void> {
    const row = await this.findOwn(user, id);
    if (row.status === 'APPROVED') throw new ConflictException({ code: 'APPROVED', message: 'A published version cannot be deleted.' });
    if (row.status === 'IN_REVIEW') throw new ConflictException({ code: 'IN_REVIEW', message: 'Withdraw the course from review before deleting it.' });
    await prisma.courseDraft.delete({ where: { id: row.id } });
  }

  /** Published courses this instructor teaches (made in the builder or assigned by an admin), with any change in progress. */
  async taught(user: SessionUser): Promise<TaughtCourse[]> {
    const courses = await prisma.course.findMany({
      where: { instructorId: user.id },
      orderBy: { title: 'asc' },
      select: {
        slug: true,
        title: true,
        status: true,
        category: { select: { name: true, parent: { select: { name: true } } } },
        drafts: { where: { status: { not: 'APPROVED' }, authorId: user.id }, select: { id: true, status: true }, take: 1 },
        _count: { select: { drafts: { where: { status: 'APPROVED' } } } },
      },
    });
    return courses.map((c) => ({
      slug: c.slug,
      title: c.title,
      status: c.status,
      category: c.category ? { name: c.category.name, parent: c.category.parent?.name ?? null } : null,
      openDraft: c.drafts[0] ? { id: c.drafts[0].id, status: c.drafts[0].status } : null,
      builtHere: c._count.drafts > 0,
    }));
  }

  /**
   * Start changing a published course: a new draft with the approved version's content, or, for a course that was
   * imported from a lesson package, with the package itself (packageToDraft). Returns the open draft if there already
   * is one. Only the course's instructor can do this; reviewers use editAsStaff.
   */
  async editPublished(user: SessionUser, slug: string): Promise<DraftDetail> {
    return this.detail(await this.openChange(user.id, slug));
  }

  /**
   * A reviewer edits a course directly, without its instructor (FR-ADM-003): a change of their own from the published
   * version, which they publish themselves. It stays apart from any change the instructor has open. A course has one
   * such edit at a time: another reviewer's is taken over only when asked (takeOver). Nobody edits a course they teach
   * this way, since that would skip its review.
   */
  async editAsStaff(user: SessionUser, slug: string, takeOver: boolean): Promise<DraftDetail> {
    const course = SLUG.test(slug) ? await prisma.course.findUnique({ where: { slug }, select: { id: true, instructorId: true } }) : null;
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course.' });
    if (course.instructorId === user.id) {
      throw new ForbiddenException({ code: 'OWN_COURSE', message: 'You teach this course: change it from My courses, and another reviewer approves it.' });
    }
    const open = await prisma.courseDraft.findFirst({
      where: { courseId: course.id, status: { not: 'APPROVED' }, authorId: { not: course.instructorId } },
      include: draftInclude,
    });
    if (!open) return this.detail(await this.newChange(user.id, slug));
    if (open.authorId === user.id) return this.detail(open);
    if (!takeOver) throw new ConflictException({ code: 'EDIT_IN_PROGRESS', message: `${open.author.name} is already editing this course.` });
    return this.detail(await prisma.courseDraft.update({ where: { id: open.id }, data: { authorId: user.id }, include: draftInclude }));
  }

  /**
   * The open change to a course its instructor (authorId) teaches: the draft in progress, or a new one from the
   * approved version. Also used when a reviewer unpublishes a course and sends it back to its instructor. A reviewer's
   * direct edit (editAsStaff) is not the instructor's change.
   */
  async openChange(authorId: string, slug: string): Promise<DraftRow> {
    const course = SLUG.test(slug) ? await prisma.course.findUnique({ where: { slug }, select: { id: true, instructorId: true } }) : null;
    if (!course || course.instructorId !== authorId) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'You have no published course at this address.' });
    const open = await prisma.courseDraft.findFirst({ where: { courseId: course.id, authorId, status: { not: 'APPROVED' } }, include: draftInclude });
    return open ?? this.newChange(authorId, slug);
  }

  /** A new draft of a published course, from its newest approved version or the package it was imported from. */
  private async newChange(authorId: string, slug: string): Promise<DraftRow> {
    const course = await prisma.course.findUnique({
      where: { slug },
      select: {
        id: true,
        title: true,
        subtitle: true,
        description: true,
        level: true,
        outcomes: true,
        requirements: true,
        translations: true,
        priceMinor: true,
        currency: true,
        language: true,
        thumbnailUrl: true,
        promoVideoUrl: true,
        promoCaptions: true,
        categoryId: true,
        contentPath: true,
      },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course.' });
    const approved = await prisma.courseDraft.findFirst({ where: { courseId: course.id, status: 'APPROVED' }, orderBy: { reviewedAt: 'desc' } });
    if (!approved) return this.importPublished(authorId, slug, course);
    return prisma.courseDraft.create({
      data: {
        ...pick(approved),
        authorId,
        courseId: course.id,
        status: 'DRAFT',
        content: approved.content as Prisma.InputJsonValue,
      },
      include: draftInclude,
    });
  }

  /** The first draft of a course imported from a lesson package: its package, as it is, and its catalog details. */
  private async importPublished(
    authorId: string,
    slug: string,
    course: Pick<Prisma.CourseGetPayload<object>, 'id' | 'title' | 'subtitle' | 'description' | 'level' | 'outcomes' | 'requirements' | 'translations' | 'priceMinor' | 'currency' | 'language' | 'thumbnailUrl' | 'promoVideoUrl' | 'promoCaptions' | 'categoryId' | 'contentPath'>,
  ): Promise<DraftRow> {
    const dir = course.contentPath ? packageDir(course.contentPath) : null;
    if (!dir) throw new ConflictException({ code: 'PACKAGE_MISSING', message: 'The files of this course are not on the server, so it cannot be opened in the builder.' });
    const pkg = loadCoursePackage(dir);
    const { content, unknownKeys } = packageToDraft(pkg);
    // Never open a course in a form that would silently drop part of it when it is published again.
    if (unknownKeys.length) {
      throw new ConflictException({ code: 'PACKAGE_UNSUPPORTED', message: `This course uses page settings the builder can't keep yet (${unknownKeys.join(', ')}).` });
    }
    let parsed: DraftContent;
    try {
      parsed = parseDraftContent(content);
    } catch (err) {
      throw new ConflictException({ code: 'PACKAGE_UNSUPPORTED', message: `This course can't be opened in the builder: ${(err as Error).message}.` });
    }
    // Its free previews so far: all of its lectures is "All".
    const [previewPages, lectures] = await Promise.all([
      prisma.lecture.count({ where: { section: { courseId: course.id }, isFreePreview: true } }),
      prisma.lecture.count({ where: { section: { courseId: course.id } } }),
    ]);
    return prisma.courseDraft.create({
      data: {
        authorId,
        courseId: course.id,
        slug,
        title: course.title,
        subtitle: course.subtitle,
        description: course.description,
        level: course.level,
        outcomes: course.outcomes,
        requirements: course.requirements,
        translations: course.translations as Prisma.InputJsonValue,
        priceMinor: course.priceMinor,
        currency: course.currency,
        language: course.language,
        thumbnailUrl: course.thumbnailUrl,
        promoVideoUrl: course.promoVideoUrl,
        promoCaptions: course.promoCaptions as Prisma.InputJsonValue,
        codeLanguage: packageLanguage(pkg),
        previewPages: lectures > 0 && previewPages >= lectures ? PREVIEW_ALL : previewPages,
        categoryId: course.categoryId,
        status: 'DRAFT',
        content: parsed as unknown as Prisma.InputJsonValue,
      },
      include: draftInclude,
    });
  }

  /**
   * The player files for a draft's package: a course imported from a hand-made package keeps its own (they may
   * support settings the shared templates don't); everything else uses the template for its language.
   */
  templateFor(row: { content: unknown; course: { contentPath: string | null } | null }): string | undefined {
    if ((row.content as DraftContent).source !== 'package' || !row.course?.contentPath) return undefined;
    const dir = packageDir(row.course.contentPath);
    if (!dir) throw new ConflictException({ code: 'PACKAGE_MISSING', message: 'The published files of this course are missing on the server.' });
    return dir;
  }

  /** Whether publishing over the course's folder should keep the hand-made version it replaces. */
  isHandMade(contentPath: string | null): boolean {
    const dir = contentPath ? packageDir(contentPath) : null;
    return !!dir && !builtByBuilder(dir);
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
    const stamp = `${PREVIEW_FORMAT}:${row.updatedAt.toISOString()}`;
    if (!existsSync(stampFile) || readFileSync(stampFile, 'utf8') !== stamp) {
      const content = row.content as unknown as DraftContent;
      const pkg = draftToPackage({ title: row.title, codeLanguage: row.codeLanguage, content });
      writePackage(dir, pkg, `# Preview of “${row.title}”\n\nRendered from course draft ${row.id} for the course builder. Not shown to learners.\n`, {
        template: this.templateFor(row),
      }).commit();
      writeFileSync(stampFile, stamp);
    }
    return { dir, row };
  }

  /** Where an uploaded video of a draft plays from, for whoever may open the draft (NFR-002). */
  async videoAddress(user: SessionUser, id: string, videoId: string) {
    return draftVideoAddress(await this.find(user, id), videoId);
  }

  /** The stored file of subtitles uploaded for a draft's promo video, or null. */
  promoSubtitles(row: CourseDraft, file: string): string | null {
    return promoSubtitlesFile(row.promoCaptions, file);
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
    translations: d.translations as Prisma.InputJsonValue,
    priceMinor: d.priceMinor,
    currency: d.currency,
    codeLanguage: d.codeLanguage,
    language: d.language,
    thumbnailUrl: d.thumbnailUrl,
    promoVideoUrl: d.promoVideoUrl,
    promoCaptions: d.promoCaptions as Prisma.InputJsonValue,
    previewPages: d.previewPages,
    categoryId: d.categoryId,
    newCategoryName: d.newCategoryName,
    newCategoryParentId: d.newCategoryParentId,
    newCategoryParentName: d.newCategoryParentName,
  };
}
