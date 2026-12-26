import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { sourceHash, sourceLength } from '@qademy/ai';
import { packageDir, prisma, type Prisma, type StudyAid } from '@qademy/db';
import { checkStudyAid, STUDY_AID_LIMITS, type CourseStudy, type CourseStudyAids, type Flashcard, type PagePractice, type PracticeQuestion, type SessionUser, type StudyAidData, type StudyAidItem, type StudyAidWhat } from '@qademy/shared';
import { LearningService } from '../learning/learning.service';
import { PlayerService } from '../learning/player.service';
import { StudyQueue } from './study-queue';

const noItem = () => new NotFoundException({ code: 'STUDY_AID_NOT_FOUND', message: 'This is no longer here.' });

@Injectable()
export class StudyService {
  constructor(
    private readonly queue: StudyQueue,
    private readonly player: PlayerService,
    private readonly learning: LearningService,
  ) {}

  // ------------------------------------------------------------------------------------------ learners

  /** The course and its folder, for someone enrolled in it now. */
  async enrolled(user: SessionUser, slug: string) {
    const course = await this.player.locate(slug, user.id);
    if (!(await this.learning.state(user, course.slug)).enrolled) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'You are not enrolled in this course.' });
    return course;
  }

  async study(user: SessionUser, slug: string): Promise<CourseStudy> {
    const course = await this.enrolled(user, slug);
    const rows = await prisma.studyAid.findMany({ where: { courseId: course.courseId, status: 'APPROVED', kind: { in: ['QUESTION', 'CARD'] } }, distinct: ['pageId'], select: { pageId: true } });
    return { tutor: this.queue.available, practicePageIds: rows.map((r) => r.pageId) };
  }

  async practice(user: SessionUser, slug: string, pageId: string): Promise<PagePractice> {
    const course = await this.enrolled(user, slug);
    const rows = await prisma.studyAid.findMany({ where: { courseId: course.courseId, pageId, status: 'APPROVED', kind: { in: ['QUESTION', 'CARD'] } }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
    return {
      questions: rows.filter((r) => r.kind === 'QUESTION').map((r) => ({ id: r.id, ...(r.data as unknown as PracticeQuestion) })),
      cards: rows.filter((r) => r.kind === 'CARD').map((r) => ({ id: r.id, ...(r.data as unknown as Flashcard) })),
    };
  }

  // ------------------------------------------------------------------------------------------ the instructor

  /** A course of this instructor's, published or taken out of the catalog. */
  private async own(user: SessionUser, slug: string) {
    const course = await prisma.course.findFirst({ where: { slug, instructorId: user.id }, select: { id: true, slug: true, title: true, language: true, contentPath: true } });
    const dir = course?.contentPath ? packageDir(course.contentPath) : null;
    if (!course || !dir) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such course among yours.' });
    return { ...course, sources: this.player.sources(dir, course.language) };
  }

  async list(user: SessionUser, slug: string): Promise<CourseStudyAids> {
    const course = await this.own(user, slug);
    const [aids, runs] = await Promise.all([
      prisma.studyAid.findMany({ where: { courseId: course.id }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
      prisma.studyAidRun.findMany({ where: { courseId: course.id } }),
    ]);
    return {
      slug: course.slug,
      title: course.title,
      ai: this.queue.available,
      pages: course.sources.map((p) => {
        const hash = sourceHash(p);
        const mine = aids.filter((a) => a.pageId === p.pageId);
        const summary = mine.find((a) => a.kind === 'SUMMARY');
        const run = (what: StudyAidWhat) => {
          const r = runs.find((k) => k.pageId === p.pageId && k.what === what);
          return r ? { state: r.state } : null;
        };
        return {
          pageId: p.pageId,
          title: p.title,
          lesson: p.lesson,
          hasVideo: p.hasVideo,
          canMake: sourceLength(p) >= STUDY_AID_LIMITS.minText,
          summary: summary ? this.item(summary, hash) : null,
          items: mine.filter((a) => a.kind !== 'SUMMARY').map((a) => this.item(a, hash)),
          runs: { summary: run('summary'), practice: run('practice') },
        };
      }),
    };
  }

  private item(a: StudyAid, hash?: string): StudyAidItem {
    return { id: a.id, kind: a.kind, status: a.status, data: a.data as unknown as StudyAidData, edited: a.edited, outdated: !!hash && a.sourceHash !== hash, standIn: a.model === 'stand-in' };
  }

  async make(user: SessionUser, slug: string, pageId: string, what: unknown): Promise<void> {
    if (what !== 'summary' && what !== 'practice') throw new BadRequestException({ code: 'STUDY_AID_WHAT', message: 'Ask for a summary or for practice.' });
    const course = await this.own(user, slug);
    if (!this.queue.model) throw new ServiceUnavailableException({ code: 'AI_OFF', message: 'This isn’t set up on this server yet.' });
    const page = course.sources.find((p) => p.pageId === pageId);
    if (!page) throw new NotFoundException({ code: 'PAGE_NOT_FOUND', message: 'There is no such page in the course.' });
    if (sourceLength(page) < STUDY_AID_LIMITS.minText) throw new BadRequestException({ code: 'TOO_SHORT', message: 'There is too little text on this page. Add subtitles to its video, or more text.' });
    // Asked for again: the instructor wants a new one in place of their own words.
    if (what === 'summary') await prisma.studyAid.updateMany({ where: { courseId: course.id, pageId, kind: 'SUMMARY' }, data: { edited: false } });
    const key = { courseId: course.id, pageId, what };
    await prisma.studyAidRun.upsert({ where: { courseId_pageId_what: key }, create: { ...key, state: 'QUEUED' }, update: { state: 'QUEUED' } });
    await this.queue.add(key);
  }

  private async ownItem(user: SessionUser, slug: string, id: string) {
    const item = await prisma.studyAid.findFirst({ where: { id, course: { slug, instructorId: user.id } } });
    if (!item) throw noItem();
    return item;
  }

  /** Approve, hide or change one. Approving is the instructor's word for it, so their name and the time are kept. */
  async change(user: SessionUser, slug: string, id: string, body: { status?: unknown; data?: unknown }): Promise<StudyAidItem> {
    const old = await this.ownItem(user, slug, id);
    const change: Prisma.StudyAidUpdateInput = {};
    if (body?.data !== undefined) {
      const data = checkStudyAid(old.kind, body.data);
      if (!data) throw new BadRequestException({ code: 'STUDY_AID_DATA', message: 'Fill in every field, keep it short, and make the choices different from each other.' });
      change.data = { ...data };
      change.edited = true;
    }
    if (body?.status !== undefined) {
      if (body.status !== 'APPROVED' && body.status !== 'HIDDEN') throw new BadRequestException({ code: 'STUDY_AID_STATUS', message: 'It can be approved or hidden.' });
      change.status = body.status;
      if (body.status === 'APPROVED' && old.status !== 'APPROVED') Object.assign(change, { approvedById: user.id, approvedAt: new Date() });
    }
    // Changed by someone else (or written again) in the meantime: what they saw is not what they would approve.
    const done = await prisma.studyAid.updateMany({ where: { id, updatedAt: old.updatedAt }, data: change as Prisma.StudyAidUpdateManyMutationInput });
    if (!done.count) throw new ConflictException({ code: 'CHANGED', message: 'This changed in the meantime. Look at it again.' });
    return this.item(await this.ownItem(user, slug, id));
  }

  async remove(user: SessionUser, slug: string, id: string): Promise<void> {
    const item = await this.ownItem(user, slug, id);
    if (item.kind === 'SUMMARY') throw new BadRequestException({ code: 'STUDY_AID_STATUS', message: 'Hide a summary instead of deleting it.' });
    await prisma.studyAid.deleteMany({ where: { id } });
  }
}
