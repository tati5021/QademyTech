/**
 * The course builder's shared rules (packages/shared/src/course-builder.ts): web addresses, the starter curriculum,
 * the checks the API runs on every save (parseDraftContent), what stops a course being submitted (draftProblems),
 * and who may build and review courses.
 */
import assert from 'node:assert/strict';
import { allPages, canReview, canTeach, draftProblems, emptyContent, ITEM_ID, LIMITS, MIN_PAGES, pageCountProblem, parseDraftContent, questionType, renderLessonMarkdown, SLUG, slugify } from '@qademy/shared';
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
