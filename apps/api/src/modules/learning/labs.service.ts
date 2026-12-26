import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { learnerFilesProblem, markProject, projectRunsProblem, type ProjectFile, type ProjectRunReply, type ProjectView, type SessionUser, type TestResult } from '@qademy/shared';
import { LearningService } from './learning.service';
import { PlayerService } from './player.service';

/** Hands-on labs (FR-ADV-009): the learner's tests are kept here, run in their browser, and marked here. */
@Injectable()
export class LabsService {
  constructor(
    private readonly learning: LearningService,
    private readonly player: PlayerService,
  ) {}

  /** The lab on a page of a course the learner is enrolled in. */
  private async labAt(user: SessionUser, slug: string, pageId: string) {
    const found = await this.learning.enrolledPage(user, slug, pageId);
    const lab = this.player.projectAt(found.course.contentPath, pageId);
    if (!lab) throw new NotFoundException({ code: 'LAB_NOT_FOUND', message: 'There is no hands-on lab on this page.' });
    return { ...found, lab };
  }

  async view(user: SessionUser, slug: string, pageId: string): Promise<ProjectView> {
    const { course, lecture, lab } = await this.labAt(user, slug, pageId);
    const key = { userId: user.id, lectureId: lecture.id };
    const [work, progress] = await Promise.all([
      prisma.labWork.findUnique({ where: { userId_lectureId: key } }),
      prisma.lectureProgress.findUnique({ where: { userId_lectureId: key }, select: { completedAt: true } }),
    ]);
    return { course: { slug: course.slug, title: course.title }, pageId, title: lab.title, html: lab.html, project: lab.project, tests: work ? (work.files as unknown as ProjectFile[]) : null, completed: !!progress?.completedAt };
  }

  private async keep(userId: string, lectureId: string, files: unknown): Promise<void> {
    const problem = learnerFilesProblem(files);
    if (problem) throw new BadRequestException({ code: 'INVALID_LAB_FILES', message: problem });
    const kept = (files as ProjectFile[]).map(({ path, text }) => ({ path, text })) as unknown as Prisma.InputJsonValue;
    await prisma.labWork.upsert({ where: { userId_lectureId: { userId, lectureId } }, update: { files: kept }, create: { userId, lectureId, files: kept } });
  }

  async save(user: SessionUser, slug: string, pageId: string, files: unknown): Promise<{ saved: true }> {
    const { lecture } = await this.labAt(user, slug, pageId);
    await this.keep(user.id, lecture.id, files);
    return { saved: true };
  }

  /** Keep the tests and mark their run; the page completes when they pass on the app and find every bug. */
  async submit(user: SessionUser, slug: string, pageId: string, files: unknown, runs: unknown): Promise<ProjectRunReply> {
    const at = await this.labAt(user, slug, pageId);
    const { lecture, lab } = at;
    const problem = projectRunsProblem(runs, lab.project.bugs.length);
    if (problem) throw new ConflictException({ code: 'INVALID_LAB_RUN', message: problem });
    await this.keep(user.id, lecture.id, files);
    const mark = markProject(runs as TestResult[][], lab.project.bugs.length);
    const done = await this.learning.recordWork(user, at, mark.allPassed);
    return { ...mark, pageCompleted: done.pageCompleted, progressPct: done.progressPct };
  }
}
