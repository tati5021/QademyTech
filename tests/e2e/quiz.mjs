/**
 * Quizzes marked on the server (FR-LRN-007): the right and wrong answers to a course's quiz, read from its package as
 * the server marks it, and a way to take a quiz in the course player.
 */
import { loadCoursePackage, packageDir, packagePages, pageIdOf } from '@qademy/db/dist/course-package.js';
import { prisma } from './helpers.mjs';

/** A course's quiz pages, in order, with their questions as the package has them (answers included). */
export async function quizzesOf(slug) {
  const { contentPath } = await prisma.course.findUniqueOrThrow({ where: { slug }, select: { contentPath: true } });
  const dir = packageDir(contentPath);
  if (!dir) throw new Error(`${slug} has no package`);
  return packagePages(loadCoursePackage(dir))
    .filter(({ page }) => page.quiz && Array.isArray(page.quiz.questions))
    .map(({ page, mi, si, pi }) => ({ pageId: pageIdOf(page, mi, si, pi), title: page.title, minutes: page.quiz.minutes ?? 0, pass: page.quiz.pass, questions: page.quiz.questions }));
}

/** The right answer to each question: the right options, or the first accepted typed answer. */
export const rightAnswers = (questions) => questions.map((q) => (q.typed ? [q.accept[0]] : [...q.answer]));

/** A wrong answer to each question: another option, or a typed answer nobody would accept. */
export const wrongAnswers = (questions) =>
  questions.map((q) => (q.typed ? ['tb-wrong-answer'] : [q.options.findIndex((_, i) => !q.answer.includes(i))]));

/**
 * Take the quiz shown in the player frame with these answers: Start, answer each question, Submit. Resolves once the
 * result is shown.
 */
export async function takeQuiz(frame, answers, { step } = {}) {
  await frame.locator('#q-start').click();
  for (let i = 0; i < answers.length; i++) {
    await frame.locator('.qnum', { hasText: `Question ${i + 1} of ${answers.length}` }).waitFor();
    const typed = frame.locator('#q-typed');
    if (await typed.count()) await typed.fill(String(answers[i][0]));
    // The inputs are hidden under their labels and the options are shuffled on each try, so a click at the input's place
    // can land on another option: click the input itself.
    else for (const oi of answers[i]) await frame.locator(`.opt input[value="${oi}"]`).evaluate((input) => { if (!input.checked) input.click(); });
    if (i === 0 && step) await step();
    const last = i === answers.length - 1;
    await frame.locator(last ? '#q-submit' : '#q-next').click();
  }
  await frame.locator('#q-review').waitFor();
}
