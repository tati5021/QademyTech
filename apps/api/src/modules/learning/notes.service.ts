import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { checkNote, NOTE_LIMITS, NoteErrorCode, sortNotes, type CourseNotes, type LectureNote, type SessionUser } from '@qademy/shared';

const PAGE_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** A lecture's page id inside its course: its source key without the "<course slug>/" prefix, or its own id. */
const pageIdOf = (lecture: { id: string; sourceKey: string | null }, slug: string) =>
  lecture.sourceKey?.startsWith(`${slug}/`) ? lecture.sourceKey.slice(slug.length + 1) : lecture.id;

const noteSelect = {
  id: true,
  kind: true,
  timestampSeconds: true,
  body: true,
  createdAt: true,
  updatedAt: true,
  lecture: { select: { id: true, sourceKey: true, title: true } },
} as const;

type NoteRow = {
  id: string;
  kind: 'NOTE' | 'BOOKMARK';
  timestampSeconds: number | null;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  lecture: { id: string; sourceKey: string | null; title: string };
};

const notFound = () => new NotFoundException({ code: NoteErrorCode.NOT_FOUND, message: 'This note is no longer here.' });

/**
 * Notes and bookmarks (FR-LRN-009): a learner enrolled in a course keeps notes on its pages, at a time in the page's
 * video when it has one, and bookmarks of a moment or a page. They are the learner's own: nobody else, the instructor
 * included, sees them. A course taken out of the catalog keeps them for those enrolled; a page removed from the course
 * takes its notes with it.
 */
@Injectable()
export class NotesService {
  /** The course and the learner, who must be enrolled in it. */
  private async access(user: SessionUser | null, slug: string) {
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to keep notes.' });
    const course = await prisma.course.findFirst({
      where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } },
      select: { id: true, slug: true, title: true, status: true },
    });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const enrolled = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { id: true } });
    if (!enrolled) {
      if (course.status !== 'PUBLISHED') throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
      throw new ForbiddenException({ code: NoteErrorCode.NOT_ENROLLED, message: 'Enrol in this course to keep notes on it.' });
    }
    return { user, course };
  }

  /** The course's pages in order, by page id. */
  private async pageOrder(courseId: string, slug: string) {
    const lectures = await prisma.lecture.findMany({
      where: { section: { courseId } },
      orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      select: { id: true, sourceKey: true },
    });
    return lectures.map((l) => pageIdOf(l, slug));
  }

  private shape(slug: string, n: NoteRow): LectureNote {
    return {
      id: n.id,
      kind: n.kind,
      pageId: pageIdOf(n.lecture, slug),
      pageTitle: n.lecture.title,
      seconds: n.timestampSeconds,
      body: n.body,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    };
  }

  private async own(userId: string, courseId: string, id: string) {
    const note = await prisma.note.findFirst({ where: { id, userId, lecture: { section: { courseId } } }, select: { id: true, kind: true, timestampSeconds: true } });
    if (!note) throw notFound();
    return note;
  }

  /** The learner's notes in the course, in the course's order. */
  async list(user: SessionUser | null, slug: string): Promise<CourseNotes> {
    const { user: me, course } = await this.access(user, slug);
    const [rows, order] = await Promise.all([
      prisma.note.findMany({ where: { userId: me.id, lecture: { section: { courseId: course.id } } }, select: noteSelect }),
      this.pageOrder(course.id, course.slug),
    ]);
    return { course: { slug: course.slug, title: course.title }, notes: sortNotes(rows.map((r) => this.shape(course.slug, r)), order), pageOrder: order };
  }

  /** A new note or bookmark on a page: { pageId, kind?, seconds?, body? }. */
  async add(user: SessionUser | null, slug: string, input: unknown): Promise<LectureNote> {
    const { user: me, course } = await this.access(user, slug);
    const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    const pageId = body.pageId;
    if (typeof pageId !== 'string' || !PAGE_ID.test(pageId))
      throw new BadRequestException({ code: 'BAD_PAGE', message: 'Say which page of the course the note is on.' });
    const checked = checkNote(body);
    if (!checked.ok) throw new BadRequestException({ code: checked.code, message: checked.message });
    const lecture = await prisma.lecture.findFirst({
      where: { section: { courseId: course.id }, OR: [{ sourceKey: `${course.slug}/${pageId}` }, { id: pageId }] },
      select: { id: true },
    });
    if (!lecture) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'This course has no such page.' });
    const count = await prisma.note.count({ where: { userId: me.id, lecture: { section: { courseId: course.id } } } });
    if (count >= NOTE_LIMITS.perCourse)
      throw new ConflictException({
        code: NoteErrorCode.FULL,
        message: `You have ${NOTE_LIMITS.perCourse.toLocaleString('en-IN')} notes and bookmarks in this course, the most it keeps. Delete some to add more.`,
      });
    const row = await prisma.note.create({
      data: { userId: me.id, lectureId: lecture.id, kind: checked.value.kind, timestampSeconds: checked.value.seconds, body: checked.value.body },
      select: noteSelect,
    });
    return this.shape(course.slug, row);
  }

  /** Change a note's text or a bookmark's label: { body }. Its page, kind and time stay. */
  async change(user: SessionUser | null, slug: string, id: string, input: unknown): Promise<LectureNote> {
    const { user: me, course } = await this.access(user, slug);
    const note = await this.own(me.id, course.id, id);
    const text = input && typeof input === 'object' ? (input as Record<string, unknown>).body : undefined;
    const checked = checkNote({ kind: note.kind, seconds: note.timestampSeconds, body: text });
    if (!checked.ok) throw new BadRequestException({ code: checked.code, message: checked.message });
    const row = await prisma.note.update({ where: { id: note.id }, data: { body: checked.value.body }, select: noteSelect });
    return this.shape(course.slug, row);
  }

  async remove(user: SessionUser | null, slug: string, id: string): Promise<{ deleted: true }> {
    const { user: me, course } = await this.access(user, slug);
    const note = await this.own(me.id, course.id, id);
    await prisma.note.delete({ where: { id: note.id } });
    return { deleted: true };
  }
}
