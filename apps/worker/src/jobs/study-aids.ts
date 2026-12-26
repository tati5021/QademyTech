import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { aiModel, pageSource, sourceHash, sourceLength, type PageSource } from '@qademy/ai';
import { loadCoursePackage, packageDir, packagePages, pageIdOf, prisma, saveStudyAids } from '@qademy/db';
import { STUDY_AID_LIMITS, SUBTITLE_FILE, type StudyAidsJob } from '@qademy/shared';
import type { Queue } from 'bullmq';

/** The API's uploads folder, as media-store.ts has it. */
const uploads = () => resolve(process.env.UPLOADS_DIR || join(__dirname, '../../../api/uploads'));
const readSubtitles = (file: string) => {
  const path = join(uploads(), 'subtitles', file);
  return SUBTITLE_FILE.test(file) && existsSync(path) ? readFileSync(path, 'utf8') : null;
};

/** What can be read of the course's reading pages; quizzes, tests and assignments are left out. */
function lectures(contentPath: string, language: string): PageSource[] {
  const dir = packageDir(contentPath);
  if (!dir || !existsSync(dir)) return [];
  return packagePages(loadCoursePackage(dir))
    .filter(({ page }) => !page.quiz && !page.assignment)
    .map(({ page, section, mi, si, pi }) => pageSource({ pageId: pageIdOf(page, mi, si, pi), title: page.title, lesson: section.title, html: page.html ?? '' }, language, readSubtitles));
}

export const summaryJob = (courseId: string, pageId: string, what: 'summary' | 'practice') => ({ jobId: `${courseId}-${pageId}-${what}`, attempts: 3, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true, removeOnFail: true });

/** Lecture summaries (FR-ADV-002) and practice (FR-ADV-003). */
export async function writeStudyAids(job: StudyAidsJob, queue: Queue<StudyAidsJob>): Promise<void> {
  const model = aiModel();
  const course = await prisma.course.findUnique({ where: { id: job.courseId }, select: { id: true, title: true, language: true, contentPath: true, status: true } });
  if (!model || !course?.contentPath) return;
  const pages = lectures(course.contentPath, course.language).filter((p) => sourceLength(p) >= STUDY_AID_LIMITS.minText);

  if (!('pageId' in job)) {
    // A course was published, or the daily look: every video lecture without a summary, or whose words changed since.
    if (course.status !== 'PUBLISHED') return;
    const [runs, edited] = await Promise.all([
      prisma.studyAidRun.findMany({ where: { courseId: course.id, what: 'summary' } }),
      prisma.studyAid.findMany({ where: { courseId: course.id, kind: 'SUMMARY', edited: true }, select: { pageId: true } }),
    ]);
    const done = new Set([...runs.filter((r) => pages.some((p) => p.pageId === r.pageId && r.state !== 'FAILED' && r.sourceHash === sourceHash(p) && r.model === model.name)).map((r) => r.pageId), ...edited.map((e) => e.pageId)]);
    for (const p of pages) if (p.hasVideo && !done.has(p.pageId)) await queue.add('write', { courseId: course.id, pageId: p.pageId, what: 'summary' }, summaryJob(course.id, p.pageId, 'summary'));
    return;
  }

  const { pageId, what } = job;
  const page = pages.find((p) => p.pageId === pageId);
  if (!page) return;
  const at = { courseId: course.id, pageId, sourceHash: sourceHash(page), model: model.name };
  const run = (state: 'RUNNING' | 'READY' | 'FAILED') => {
    const data = { state, sourceHash: at.sourceHash, model: at.model };
    return prisma.studyAidRun.upsert({ where: { courseId_pageId_what: { courseId: course.id, pageId, what } }, create: { courseId: course.id, pageId, what, ...data }, update: data });
  };
  await run('RUNNING');
  try {
    const request = { courseTitle: course.title, page };
    const written =
      what === 'summary'
        ? [{ kind: 'SUMMARY' as const, data: { ...(await model.summarize(request)) } }]
        : await model.practice(request).then((p) => [...p.questions.map((q) => ({ kind: 'QUESTION' as const, data: { ...q } })), ...p.cards.map((c) => ({ kind: 'CARD' as const, data: { ...c } }))]);
    await prisma.$transaction((tx) => saveStudyAids(tx, at, written));
    await run('READY');
  } catch (err) {
    await run('FAILED').catch(() => {});
    throw err;
  }
}
