/**
 * The course builder's shared rules (packages/shared/src/course-builder.ts): web addresses, the starter curriculum,
 * the checks the API runs on every save (parseDraftContent), what stops a course being submitted (draftProblems),
 * and who may build and review courses.
 */
import assert from 'node:assert/strict';
import { allPages, canReview, canTeach, COURSE_THUMBNAIL, draftProblems, freePageIds, previewSummary, setFreePage, emptyContent, ITEM_ID, LIMITS, MIN_PAGES, moveInOutline, outlineMoveProblem, outlineNumber, outlineStep, pageCountProblem, parseDraftContent, questionType, renderLessonMarkdown, SLUG, slugify } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

let n = 0;
const id = () => `id${String(++n).padStart(6, '0')}`;

const page = (kind, over = {}) => ({ id: id(), title: `${kind} page`, kind, markdown: 'Some text.', ...over });
const quizPage = (over = {}) =>
  page('quiz', { markdown: '', quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: 'Pick one', options: ['A', 'B'], answer: [0] }] }, ...over });
const course = (pages) => ({ modules: [{ id: id(), title: 'Module 1', lessons: [{ id: id(), title: 'Lesson 1', pages }] }] });
const fullCourse = () => course([page('text'), page('code', { code: 'print(1)', file: 'hello' }), page('lab', { code: '# go', solution: 'print(2)' }), quizPage()]);
const details = (over = {}) => ({
  slug: 'sql-basics',
  title: 'SQL Basics',
  subtitle: 'Query a database.',
  description: 'Learn to read data with SELECT, filter it with WHERE and sort it with ORDER BY.',
  level: 'BEGINNER',
  outcomes: ['Read rows', 'Filter rows'],
  requirements: [],
  priceMinor: 0,
  codeLanguage: 'PYTHON',
  previewPages: 1,
  categoryId: null,
  ...over,
});

/** Asserts parseDraftContent refuses the content with a message matching `re`. */
const refused = (content, re) => assert.throws(() => parseDraftContent(content), re);

tc('UT-BLD-01', () => {
  assert.equal(slugify('Intro to SQL & Data!'), 'intro-to-sql-data');
  assert.equal(slugify('C++ Essentials 1'), 'cpp-essentials-1');
  assert.equal(slugify('Café Basics'), 'cafe-basics');
  assert.equal(slugify('  --Hello   World--  '), 'hello-world');
  assert.equal(slugify('!!!'), '', 'nothing usable gives an empty address (the API then uses "course")');
  const long = slugify('word '.repeat(40));
  assert.ok(long.length <= LIMITS.slug, 'at most 80 characters');
  assert.match(long, SLUG, 'never ends with a dash after being cut');
  for (const s of ['sql-basics', 'c2', 'a-b-c']) assert.match(s, SLUG);
  for (const s of ['SQL', 'sql--basics', '-sql', 'sql-', 'sql basics', 'sql_basics']) assert.doesNotMatch(s, SLUG);
});

tc('UT-BLD-02', () => {
  const a = emptyContent();
  const b = emptyContent();
  assert.equal(a.modules.length, 1);
  assert.equal(a.modules[0].lessons.length, 1);
  assert.deepEqual(allPages(a).map((p) => p.kind), ['text']);
  const ids = [a, b].flatMap((c) => [c.modules[0].id, c.modules[0].lessons[0].id, allPages(c)[0].id]);
  for (const x of ids) assert.match(x, ITEM_ID);
  assert.equal(new Set(ids).size, ids.length, 'every new item gets its own id');
  assert.deepEqual(parseDraftContent(a), a, 'the starter curriculum passes the save checks unchanged');
});

tc('UT-BLD-03', () => {
  const input = fullCourse();
  const [text, code, lab, quiz] = allPages(input);
  input.modules[0].locked = true;
  input.modules[0].lessons[0].locked = 'yes'; // only true counts
  input.modules[0].evil = '<script>';
  text.videoUrl = '  https://www.youtube.com/watch?v=dQw4w9WgXcQ  ';
  text.solution = 'not for a text page';
  code.solution = 'not for a code page';
  quiz.quiz.kind = 'Exam';
  quiz.quiz.questions[0] = { q: 'Pick all', options: ['A', 'B', 'C'], answer: [2, 0, 2], extra: 1 };

  const out = parseDraftContent(input);
  const [t, c, l, q] = allPages(out);
  assert.equal(out.modules[0].locked, true);
  assert.equal('locked' in out.modules[0].lessons[0], false);
  assert.equal('evil' in out.modules[0], false, 'unknown fields are dropped');
  assert.equal(t.videoUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'the video link is trimmed');
  assert.equal('solution' in t, false);
  assert.deepEqual([c.file, c.code, 'solution' in c], ['hello', 'print(1)', false]);
  assert.deepEqual([l.code, l.solution], ['# go', 'print(2)']);
  assert.equal(q.quiz.kind, 'Quiz', 'anything but "Test" is a quiz');
  assert.deepEqual(q.quiz.questions[0].answer, [0, 2], 'answers are de-duplicated and sorted');
  assert.equal('extra' in q.quiz.questions[0], false);
  for (const url of ['https://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/76979871']) {
    assert.equal(allPages(parseDraftContent(course([page('text', { videoUrl: url })])))[0].videoUrl, url);
  }
});

tc('UT-BLD-04', () => {
  refused(null, /content is not an object/);
  refused({ modules: 'x' }, /modules is not a list/);
  refused({ modules: [{ id: 'BAD ID', title: 'M', lessons: [] }] }, /module 1 id is not a valid id/);
  refused({ modules: [{ id: id(), lessons: [] }] }, /module 1 title is missing/);
  const dup = course([page('text'), page('text')]);
  allPages(dup)[1].id = allPages(dup)[0].id;
  refused(dup, /is used twice/);
  refused(course([page('video')]), /unknown kind/);
  // Hosted .mp4, .webm and .m3u8 files over https are videos too (FR-LRN-001); other files and plain http are not.
  refused(course([page('text', { videoUrl: 'https://example.com/v.mov' })]), /YouTube or Vimeo/);
  refused(course([page('text', { videoUrl: 'http://example.com/v.mp4' })]), /YouTube or Vimeo/);
  refused(course([page('code', { file: '../etc/passwd' })]), /file name may only use/);
  refused(course([quizPage({ quiz: { kind: 'Quiz', minutes: 241, pass: 70, questions: [] } })]), /time limit must be a whole number from 0 to 240/);
  refused(course([quizPage({ quiz: { kind: 'Quiz', minutes: -1, pass: 70, questions: [] } })]), /time limit must be a whole number from 0 to 240/);
  const untimed = parseDraftContent(course([quizPage({ quiz: { kind: 'Test', minutes: 0, pass: 70, questions: [] } })]));
  assert.equal(allPages(untimed)[0].quiz.minutes, 0, 'a time limit of 0 is no limit');
  refused(course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 101, questions: [] } })]), /pass mark must be a whole number from 1 to 100/);
  refused(course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: 'Q', options: ['A', 'B'], answer: [2] }] } })]), /answer must be a whole number from 0 to 1/);
  refused(course([page('text', { title: 42 })]), /title is not text/);
});

tc('UT-BLD-05', () => {
  const many = (count, make) => Array.from({ length: count }, make);
  refused({ modules: many(LIMITS.modules + 1, () => ({ id: id(), title: 'M', lessons: [] })) }, /modules has more than 60 items/);
  refused({ modules: [{ id: id(), title: 'M', lessons: many(LIMITS.lessonsPerModule + 1, () => ({ id: id(), title: 'L', pages: [] })) }] }, /lessons has more than 60 items/);
  refused(course(many(LIMITS.pagesPerLesson + 1, () => page('text'))), /pages has more than 60 items/);
  // 26 lessons of 58 pages: within every per-lesson limit, over the course limit of 1500 pages.
  const big = { modules: [{ id: id(), title: 'M', lessons: many(26, () => ({ id: id(), title: 'L', pages: many(58, () => page('text')) })) }] };
  refused(big, /at most 1500 pages/);
  refused(course([page('text', { markdown: 'x'.repeat(LIMITS.markdown + 1) })]), /text is longer than 100000 characters/);
  refused(course([page('text', { title: 'x'.repeat(LIMITS.title + 1) })]), /title is longer than 120 characters/);
  refused(course([page('code', { code: 'x'.repeat(LIMITS.code + 1) })]), /code is longer than 50000 characters/);
  refused(course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: 'Q', options: many(LIMITS.options + 1, () => 'o'), answer: [0] }] } })]), /choices has more than 8 items/);
  assert.equal(allPages(parseDraftContent(course(many(LIMITS.pagesPerLesson, () => page('text'))))).length, 60, 'exactly at the limit is fine');
});

tc('UT-BLD-06', () => {
  assert.deepEqual(draftProblems(details(), fullCourse()), [], 'a finished course has nothing missing');
  const problems = draftProblems(details({ title: ' ', slug: 'Not A Slug', subtitle: '', description: 'Too short.', outcomes: [' '] }), { modules: [] });
  for (const re of [/a title/, /web address/, /subtitle/, /at least 50 characters/, /at least one thing/, /at least one page/]) {
    assert.ok(problems.some((p) => re.test(p)), `${re} is listed (got: ${problems.join(' | ')})`);
  }
  assert.equal(problems.length, 6);
  assert.deepEqual(draftProblems(details({ outcomes: ['Only one', ' '] }), fullCourse()), [], 'one outcome is enough');
  // One page of any kind is enough: a lesson, or a quiz on its own.
  assert.equal(MIN_PAGES, 1);
  assert.equal(pageCountProblem({ modules: [] }), 'A course needs at least one page.');
  assert.equal(pageCountProblem(course([page('text')])), null, 'one lesson page is enough');
  assert.equal(pageCountProblem(course([quizPage()])), null, 'one quiz page is enough');
  assert.deepEqual(draftProblems(details(), course([page('text')])), [], 'a finished one-page course can be submitted');
});

tc('UT-BLD-07', () => {
  const p = (kind, over) => page(kind, { title: kind, ...over });
  const content = course([
    p('text', { markdown: '  ' }),
    p('text', { markdown: '', videoUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
    p('code', { code: '' }),
    p('lab', { code: 'x', solution: ' ' }),
    p('quiz', { markdown: '', quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [] } }),
    p('quiz', { title: 'quiz 2', markdown: '', quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: ' ', options: ['A', ''], answer: [] }] } }),
  ]);
  const problems = draftProblems(details(), content);
  const has = (re) => assert.ok(problems.some((x) => re.test(x)), `${re} (got: ${problems.join(' | ')})`);
  has(/› text: the page is empty/);
  has(/› code: add the starting code/);
  has(/› lab: add a sample solution/);
  has(/› quiz: add at least one question/);
  has(/quiz 2, question 1: write the question/);
  has(/quiz 2, question 1: give at least two choices, none of them empty/);
  has(/quiz 2, question 1: mark the right answer/);
  assert.equal(problems.filter((x) => /the page is empty/.test(x)).length, 1, 'a page with only a video is not empty');

  const noCode = draftProblems(details({ codeLanguage: 'NONE' }), fullCourse());
  assert.equal(noCode.filter((x) => /no code language/.test(x)).length, 2, 'the code page and the lab are flagged');

  const locked = course([p('text', { markdown: '' }), p('text'), p('text')]);
  locked.modules[0].locked = true;
  locked.modules[0].lessons.push({ id: id(), title: '', pages: [] });
  const lockedProblems = draftProblems(details(), locked);
  assert.ok(lockedProblems.length >= 3);
  for (const x of lockedProblems) assert.match(x, /The module is locked: unlock it first\./, 'every problem in a locked module says how to fix it');
});

tc('UT-BLD-08', () => {
  assert.equal(canTeach(['LEARNER', 'INSTRUCTOR']), true);
  assert.equal(canTeach(['LEARNER']), false);
  assert.equal(canTeach(['ADMIN']), false);
  for (const role of [null, 'SUPER_ADMIN', 'CONTENT_MODERATOR']) assert.equal(canReview(['ADMIN'], role), true, `admin role ${role}`);
  for (const role of ['FINANCE', 'SUPPORT']) assert.equal(canReview(['ADMIN'], role), false, `admin role ${role}`);
  assert.equal(canReview(['INSTRUCTOR'], 'CONTENT_MODERATOR'), false, 'a moderator role without the admin role is not enough');
  assert.equal(canReview(['LEARNER'], null), false);
});

tc('UT-BLD-09', () => {
  const quiz = (questions) => course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions } })]);
  const qOf = (content) => allPages(content)[0].quiz.questions;
  const problemsOf = (questions) => draftProblems(details(), quiz(questions)).filter((p) => /question/.test(p));

  // Typed blanks keep their accepted answers (and letter case setting) and get no choices.
  const [typed] = qOf(parseDraftContent(quiz([{ type: 'blank-typed', q: 'Use ___ to show text.', options: ['x', 'y'], answer: [1], accept: ['print', 'print()'], matchCase: true }])));
  assert.deepEqual(typed, { type: 'blank-typed', q: 'Use ___ to show text.', options: [], answer: [], accept: ['print', 'print()'], matchCase: true, explain: undefined });
  const [picked] = qOf(parseDraftContent(quiz([{ type: 'blank-choice', q: 'Use ___ to show text.', options: ['print', 'echo'], answer: [0] }])));
  assert.equal(picked.type, 'blank-choice');
  assert.throws(() => parseDraftContent(quiz([{ type: 'essay', q: 'Q', options: [], answer: [] }])), /unknown kind/);

  // An imported gap question is a "pick a choice" blank; a question without a kind is multiple choice.
  assert.equal(questionType({ extra: { gap: true } }), 'blank-choice');
  assert.equal(questionType({}), 'choice');

  // What each kind needs before the course can be submitted.
  assert.match(problemsOf([{ type: 'blank-typed', q: 'No blank here.', options: [], answer: [], accept: ['print'] }]).join(), /mark the blank with ___/);
  assert.match(problemsOf([{ type: 'blank-typed', q: 'Use ___.', options: [], answer: [], accept: [' '] }]).join(), /at least one accepted answer/);
  assert.match(problemsOf([{ type: 'blank-choice', q: 'Use ___.', options: ['a', 'b'], answer: [0, 1] }]).join(), /only the one choice/);
  assert.deepEqual(problemsOf([{ type: 'blank-typed', q: 'Use ___ to show text.', options: [], answer: [], accept: ['print'] }]), []);
  assert.deepEqual(problemsOf([{ type: 'blank-choice', q: 'Use ___ to show text.', options: ['print', 'echo'], answer: [0] }]), []);
  assert.deepEqual(problemsOf([{ q: 'Pick all even numbers', options: ['1', '2', '4'], answer: [1, 2] }]), [], 'multiple choice with two right answers');
});

tc('UT-BLD-10', () => {
  // Explanations teach with examples: up to 10,000 characters.
  const withExplain = (explain) => course([quizPage({ quiz: { kind: 'Quiz', minutes: 0, pass: 70, questions: [{ q: 'Pick one', options: ['A', 'B'], answer: [0], explain }] } })]);
  const long = 'x'.repeat(10_000);
  assert.equal(parseDraftContent(withExplain(long)).modules[0].lessons[0].pages[0].quiz.questions[0].explain, long, '10,000 characters are kept');
  refused(withExplain('x'.repeat(10_001)), /explanation is longer than 10000 characters/);

  // A question can show code in any language: the fence's language is kept, and the code is shown as text.
  const rust = '```rust\nfn main() { let v = vec![1, 2]; println!("{}", v.len()); }\n```';
  const q = (text) => parseDraftContent(course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ q: text, options: ['A', 'B'], answer: [0] }] } })])).modules[0].lessons[0].pages[0].quiz.questions[0].q;
  assert.equal(q(`What does this print?\n\n${rust}`), `What does this print?\n\n${rust}`, 'saved as written');
  for (const lang of ['rust', 'go', 'kotlin', 'csharp', 'scala', 'c++', 'f#', 'my-lang']) {
    const html = renderLessonMarkdown(`Read this:\n\n\`\`\`${lang}\nif (a < b && b > c) { x = "<b>" }\n\`\`\``);
    assert.ok(html.includes(`<pre><code class="language-${lang}">`), `${lang}: ${html}`);
    assert.ok(html.includes('if (a &lt; b &amp;&amp; b &gt; c) { x = &quot;&lt;b&gt;&quot; }') || html.includes('if (a &lt; b &amp;&amp; b &gt; c) { x = "&lt;b&gt;" }'), `${lang}: the code is text, not HTML`);
  }
  // A blank can sit in the code: it stays ___ in the draft (the package turns it into the player's gap).
  const blank = parseDraftContent(course([quizPage({ quiz: { kind: 'Quiz', minutes: 5, pass: 70, questions: [{ type: 'blank-typed', q: '```go\nfmt.___("hi")\n```', options: [], answer: [], accept: ['Println'] }] } })]));
  const bq = blank.modules[0].lessons[0].pages[0].quiz.questions[0];
  assert.equal(questionType(bq), 'blank-typed');
  assert.match(bq.q, /fmt\.___\("hi"\)/);
});

/** Two modules: One (lesson A with a1, a2, a3; lesson B with b1) and Two (lesson C with c1), ids as named. */
const outline = () => {
  const p = (i) => ({ id: i, title: i, kind: 'text', markdown: '' });
  return {
    modules: [
      { id: 'One', title: 'One', lessons: [{ id: 'A', title: 'A', pages: [p('a1'), p('a2'), p('a3')] }, { id: 'B', title: 'B', pages: [p('b1')] }] },
      { id: 'Two', title: 'Two', lessons: [{ id: 'C', title: 'C', pages: [p('c1')] }] },
    ],
  };
};
/** "One[A(a1 a2 a3) B(b1)] Two[C(c1)]" */
const shape = (c) => c.modules.map((m) => `${m.id}[${m.lessons.map((l) => `${l.id}(${l.pages.map((x) => x.id).join(' ')})`).join(' ')}]`).join(' ');
const moved = (kind, itemId, parentId, index, c = outline()) => (moveInOutline(c, kind, itemId, { parentId, index }) ? shape(c) : null);

tc('UT-BLD-11', () => {
  assert.equal(moved('page', 'a1', 'A', 3), 'One[A(a2 a3 a1) B(b1)] Two[C(c1)]', 'down, to the end');
  assert.equal(moved('page', 'a3', 'A', 0), 'One[A(a3 a1 a2) B(b1)] Two[C(c1)]', 'up, to the start');
  assert.equal(moved('page', 'a1', 'A', 2), 'One[A(a2 a1 a3) B(b1)] Two[C(c1)]');
  assert.equal(moved('page', 'a2', 'C', 0), 'One[A(a1 a3) B(b1)] Two[C(a2 c1)]', 'to a lesson of another module');
  assert.equal(moved('lesson', 'A', 'Two', 1), 'One[B(b1)] Two[C(c1) A(a1 a2 a3)]', 'a lesson takes its pages along');
  assert.equal(moved('lesson', 'C', 'One', 1), 'One[A(a1 a2 a3) C(c1) B(b1)] Two[]', 'a module can be left empty');
  assert.equal(moved('module', 'Two', null, 0), 'Two[C(c1)] One[A(a1 a2 a3) B(b1)]');
  // Both gaps next to an item are where it already is: nothing to do, and no problem either.
  for (const i of [1, 2]) {
    assert.equal(moved('page', 'a2', 'A', i), null);
    assert.equal(outlineMoveProblem(outline(), 'page', 'a2', { parentId: 'A', index: i }), null);
  }
  for (const [kind, itemId, parentId, index] of [['page', 'zz', 'A', 0], ['page', 'a1', 'One', 0], ['lesson', 'A', null, 0], ['page', 'a1', 'A', 4], ['page', 'a1', 'A', -1]])
    assert.equal(moved(kind, itemId, parentId, index), null, `${kind} ${itemId} to ${parentId} ${index}`);

  // One step at a time, as the arrow keys do: through the lesson, then into the next one, over the module's border.
  const c = outline();
  const path = [];
  for (let t; (t = outlineStep(c, 'page', 'a3', 1)); ) {
    assert.ok(moveInOutline(c, 'page', 'a3', t));
    path.push(outlineNumber(c, 'a3'));
  }
  assert.deepEqual(path, ['1.2.1', '1.2.2', '2.1.1', '2.1.2']);
  while (moveInOutline(c, 'page', 'a3', outlineStep(c, 'page', 'a3', -1) ?? { parentId: null, index: 0 }));
  assert.equal(shape(c), 'One[A(a3 a1 a2) B(b1)] Two[C(c1)]');
  assert.equal(outlineStep(c, 'module', 'One', -1), null);
});

tc('UT-BLD-12', () => {
  const with_ = (fn) => { const c = outline(); fn(c.modules); return c; };
  const refused = (c, kind, itemId, parentId, index, why) => {
    const before = shape(c);
    assert.match(outlineMoveProblem(c, kind, itemId, { parentId, index }) ?? 'allowed', why);
    assert.equal(moveInOutline(c, kind, itemId, { parentId, index }), false);
    assert.equal(shape(c), before, 'nothing changed');
  };
  const lockedTwo = with_((m) => (m[1].locked = true));
  refused(lockedTwo, 'module', 'Two', null, 0, /“Two” is locked/);
  refused(lockedTwo, 'module', 'One', null, 2, /“Two” is locked in place/);
  refused(lockedTwo, 'lesson', 'C', 'One', 0, /“Two” is locked. Unlock it to move its lessons/);
  refused(lockedTwo, 'lesson', 'A', 'Two', 1, /“Two” is locked, so nothing can be moved into it/);
  refused(lockedTwo, 'page', 'a1', 'C', 0, /“C” is locked, so nothing can be moved into it/);

  const lockedB = with_((m) => (m[0].lessons[1].locked = true));
  refused(lockedB, 'lesson', 'B', 'Two', 0, /“B” is locked/);
  refused(lockedB, 'lesson', 'A', 'One', 2, /“B” is locked in place/);
  refused(lockedB, 'lesson', 'A', 'Two', 0, /“B” is locked in place/);
  refused(lockedB, 'lesson', 'C', 'One', 1, /“B” is locked in place/);
  refused(lockedB, 'page', 'b1', 'A', 0, /“B” is locked/);
  assert.equal(moved('lesson', 'C', 'One', 2, lockedB), 'One[A(a1 a2 a3) B(b1) C(c1)] Two[]', 'after a locked lesson is fine');

  const full = with_((m) => (m[0].lessons[1].pages = Array.from({ length: LIMITS.pagesPerLesson }, (_, i) => ({ id: `f${i}`, title: 'f', kind: 'text', markdown: '' }))));
  refused(full, 'page', 'a1', 'B', 0, /“B” is full: a lesson has at most 60 pages/);
  assert.equal(moveInOutline(full, 'page', 'f0', { parentId: 'B', index: 60 }), true, 'moving inside a full lesson is fine');
});

tc('UT-BLD-13', () => {
  const promo = (promoVideoUrl) => draftProblems(details({ promoVideoUrl }), fullCourse()).filter((x) => x.startsWith('Promo video'));
  for (const fine of [undefined, '', '  ', 'https://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/76979871', ' https://cdn.example.com/promo.mp4 ', 'https://cdn.example.com/a/master.m3u8', `/media/videos/${'a'.repeat(24)}/master.m3u8`])
    assert.deepEqual(promo(fine), [], String(fine));
  for (const bad of ['promo', 'https://example.com/promo', 'http://cdn.example.com/promo.mp4', 'javascript:alert(1)//a.mp4', '/media/videos/../x/master.m3u8'])
    assert.equal(promo(bad).length, 1, bad);

  for (const fine of [`/media/courses/cmx1-${'a'.repeat(16)}.webp`]) assert.match(fine, COURSE_THUMBNAIL);
  for (const bad of [`/media/avatars/cmx1-${'a'.repeat(16)}.webp`, `/media/courses/../cmx1-${'a'.repeat(16)}.webp`, `https://example.com/media/courses/cmx1-${'a'.repeat(16)}.webp`, `/media/courses/cmx1-${'a'.repeat(16)}.svg`])
    assert.doesNotMatch(bad, COURSE_THUMBNAIL);
});

tc('UT-BLD-14', () => {
  const page = (id, extra = {}) => ({ id, title: id, kind: 'text', markdown: 'x', ...extra });
  const c = { modules: [{ id: 'm1', title: 'M1', lessons: [{ id: 'l1', title: 'L1', pages: [page('p1'), page('p2')] }] }, { id: 'm2', title: 'M2', lessons: [{ id: 'l2', title: 'L2', pages: [page('p3'), page('p4')] }] }] };
  const all = () => c.modules.flatMap((m) => m.lessons[0].pages);
  assert.deepEqual(freePageIds(c, 2), ['p1', 'p2']);
  assert.equal(previewSummary(c, 2), 'first 2 pages');

  // One page added, and one of the first taken out; each choice stays when the number changes.
  setFreePage(c, 'p4', true, 2);
  setFreePage(c, 'p1', false, 2);
  setFreePage(c, 'nosuch', true, 2);
  assert.deepEqual(freePageIds(c, 2), ['p2', 'p4']);
  assert.equal(previewSummary(c, 2), '2 of 4 pages');
  assert.deepEqual(freePageIds(c, 0), ['p4']);
  assert.deepEqual(freePageIds(c, 10_000), ['p2', 'p3', 'p4']);
  // It goes with the page when the page moves.
  c.modules[0].lessons[0].pages.unshift(c.modules[1].lessons[0].pages.pop());
  assert.deepEqual(freePageIds(c, 0), ['p4']);
  c.modules[1].lessons[0].pages.push(c.modules[0].lessons[0].pages.shift());

  // Back to what the number says: no mark is kept.
  setFreePage(c, 'p4', false, 2);
  setFreePage(c, 'p1', true, 2);
  assert.ok(all().every((p) => !('preview' in p)));
  for (const p of all()) setFreePage(c, p.id, false, 2);
  assert.equal(previewSummary(c, 2), 'none');
  for (const p of all()) setFreePage(c, p.id, true, 0);
  assert.equal(previewSummary(c, 0), 'all pages');

  // Saving keeps true and false, and nothing else.
  const kept = parseDraftContent({ modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L', pages: [page('a', { preview: true }), page('b', { preview: false }), page('c', { preview: 'yes' }), page('d')] }] }] });
  assert.deepEqual(kept.modules[0].lessons[0].pages.map((p) => p.preview), [true, false, undefined, undefined]);
});
