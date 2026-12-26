import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { findPassages, indexPages, type CourseIndex } from '@qademy/ai';
import { prisma } from '@qademy/db';
import { checkTutorQuestion, TUTOR_LIMITS, type SessionUser, type TutorEvent, type TutorSource } from '@qademy/shared';
import { PlayerService } from '../learning/player.service';
import { AttemptStore } from '../limits/attempt-store';
import { StudyQueue } from './study-queue';
import { StudyService } from './study.service';

const DAY = 86_400_000;

/**
 * The AI tutor (FR-ADV-001): it answers an enrolled learner from the passages of their course that fit the question, and
 * names the lecture and time each part comes from. Questions and answers are not kept, and the model never gets the
 * learner's name.
 */
@Injectable()
export class TutorService {
  private readonly logger = new Logger(TutorService.name);
  /** Courses ready to be searched, until their content changes. */
  private readonly indexes = new WeakMap<object, CourseIndex>();

  constructor(
    private readonly queue: StudyQueue,
    private readonly study: StudyService,
    private readonly player: PlayerService,
    private readonly attempts: AttemptStore,
  ) {}

  /** Everything that can be refused, before the answer starts. */
  async ask(user: SessionUser, slug: string, body: unknown, signal: AbortSignal): Promise<AsyncIterable<TutorEvent>> {
    const course = await this.study.enrolled(user, slug);
    const asked = checkTutorQuestion(body);
    if ('problem' in asked) throw new BadRequestException({ code: 'TUTOR_QUESTION', message: asked.problem });
    const model = this.queue.model;
    if (!model) throw new ServiceUnavailableException({ code: 'AI_OFF', message: 'This isn’t set up on this server yet.' });
    const key = `tutor:${user.id}`;
    const { count } = await this.attempts.hit(key, DAY);
    if (count > TUTOR_LIMITS.perDay) throw new HttpException({ code: 'TUTOR_LIMIT', message: `You have asked ${TUTOR_LIMITS.perDay} questions in 24 hours. Ask again tomorrow, or ask in the Q&A.` }, HttpStatus.TOO_MANY_REQUESTS);
    if ((await this.attempts.hit('tutor-all', DAY)).count > (Number(process.env.AI_DAILY_QUESTIONS) || 2000)) {
      await this.attempts.undo(key);
      this.logger.error('The tutor reached AI_DAILY_QUESTIONS');
      throw new ServiceUnavailableException({ code: 'TUTOR_BUSY', message: 'The tutor is very busy today. Try again tomorrow, or ask in the Q&A.' });
    }
    const { language } = await prisma.course.findUniqueOrThrow({ where: { id: course.courseId }, select: { language: true } });
    const sources = this.player.sources(course.dir, language);
    let index = this.indexes.get(sources);
    if (!index) this.indexes.set(sources, (index = indexPages(sources)));
    return this.stream({ index, course, key, asked, left: TUTOR_LIMITS.perDay - count, model, signal });
  }

  private async *stream({ index, course, key, asked, left, model, signal }: { index: CourseIndex; course: { title: string }; key: string; asked: Exclude<ReturnType<typeof checkTutorQuestion>, { problem: string }>; left: number; model: NonNullable<StudyQueue['model']>; signal: AbortSignal }): AsyncIterable<TutorEvent> {
    let started = false;
    try {
      // "And why?" is about the question before it.
      const about = [asked.turns.at(-1)?.question, asked.question].filter(Boolean).join(' ');
      let found = findPassages(index, asked.question, asked.pageId);
      if (!found.matched) found = findPassages(index, `${about} ${await model.searchWords(course.title, asked.question)}`, asked.pageId);
      else if (asked.turns.length) found = findPassages(index, about, asked.pageId);
      const seen = new Map<string, TutorSource>();
      const currentPage = index.pages.find((p) => p.pageId === asked.pageId)?.title ?? null;
      for await (const part of model.answer({ courseTitle: course.title, question: asked.question, turns: asked.turns, pages: found.pages, currentPage, signal })) {
        started = true;
        if ('text' in part) {
          yield { type: 'text', text: part.text };
          continue;
        }
        const page = found.pages[part.page];
        const passage = page?.passages[part.passage];
        if (!passage) continue;
        const at = `${page.pageId}:${passage.seconds}`;
        if (!seen.has(at)) seen.set(at, { n: seen.size + 1, pageId: page.pageId, title: page.title, seconds: passage.seconds });
        yield { type: 'source', source: seen.get(at)! };
      }
      yield { type: 'done', left };
    } catch (err) {
      if (signal.aborted) return;
      this.logger.error(`The tutor could not answer: ${(err as Error).message}`);
      // A question that got nothing isn't counted.
      if (!started) await this.attempts.undo(key).catch(() => {});
      yield { type: 'error', message: 'The tutor can’t answer right now. Try again, or ask in the Q&A.' };
    }
  }
}
