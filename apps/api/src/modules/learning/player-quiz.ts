/**
 * Marking quizzes on the server (FR-LRN-007, finding F-12): two small changes to a course package's js/player.js as the
 * site serves it. They do nothing unless the bridge (qademy-site.js) offers window.__qademyQuiz, which it does only for
 * an enrolled learner, whose questions come without their answers:
 *
 *  - Starting a try tells the server, which counts the time limit from then.
 *  - Submitting sends the answers to the server instead of marking them in the browser. The bridge shows the result
 *    the server returns, and fills in the right answers and explanations for the answer review.
 *
 * Every player the course builder and the imported packages use has these two functions as written here; a player that
 * doesn't is served unchanged (and its quizzes can't be passed by an enrolled learner, so tests check every template).
 */
const START = /function startQuiz\(\) \{/;
const SUBMIT = /function submitQuiz\(\) \{(\s*)clearInterval\(Q\.timer\);/;

/** Whether a player has the two functions the patch changes. */
export const canPatchPlayerQuiz = (source: string) => START.test(source) && SUBMIT.test(source);

export function patchPlayerQuiz(source: string): string {
  if (!canPatchPlayerQuiz(source)) return source;
  return source
    .replace(START, 'function startQuiz() { if (window.__qademyQuiz) window.__qademyQuiz.start(Q.p);')
    .replace(
      SUBMIT,
      (_m, space: string) =>
        `function submitQuiz() {${space}clearInterval(Q.timer);` +
        `${space}if (window.__qademyQuiz) { const T = Q; window.__qademyQuiz.submit(T, () => { if (Q === T) renderQuiz(); }); return; }`,
    );
}
