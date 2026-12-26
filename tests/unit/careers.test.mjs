/** Skill tests and career tracks (FR-ADV-006, FR-ADV-007): the text staff write them in, and the rules (UT-CAR-01 to 04). */
import assert from 'node:assert/strict';
import {
  careerAddressProblem, careerTrackProblem, cleanCareerTrack, cleanSkillTest, itemId, levelOf, markSkillTest, projectLink,
  readTestQuestions, readTrackItems, sitemapEntries, skillTestProblem, trackPct, writeTestQuestions, writeTrackItems,
} from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const TEXT = '? What does `assert` do?\n@ Basics\n* Compares\n- Opens the browser\n\n?  Which two\tare levels?\n* Unit\n- Lunch\n* System';

tc('UT-CAR-01', () => {
  const read = readTestQuestions(TEXT.replace(/\n/g, '\r\n'));
  assert.ok(read.ok);
  assert.deepEqual(read.items, [
    { question: 'What does `assert` do?', topic: 'Basics', options: ['Compares', 'Opens the browser'], answer: [0] },
    { question: 'Which two are levels?', topic: null, options: ['Unit', 'Lunch', 'System'], answer: [0, 2] },
  ]);
  assert.deepEqual(readTestQuestions(writeTestQuestions(read.items)).items, read.items);
  const says = (text, words) => {
    const r = readTestQuestions(text);
    assert.equal(r.ok, false, text);
    assert.match(r.message, words);
  };
  says('What?', /^Line 1: start it with \?/);
  says('? A\n* x\n- y\n?', /^Line 4: there is nothing/);
  says('* x', /^Line 1: write the question first/);
  says('\n? A\n- x\n- y', /line 2: mark a right choice/);
  says('? A\n* x\n* y', /mark at least one wrong/);
  says('? A\n* x', /2 to 6 choices/);
  says('? A\n* x\n- x', /the same/);
});

const level = (from, name, courses = []) => ({ from, name, advice: 'Do this.', courses });
const test = (over = {}) => ({ kind: 'SKILL', title: 'T', summary: 'S', questions: Array.from({ length: 5 }, (_, i) => ({ question: `Q${i}`, topic: null, options: ['a', 'b'], answer: [0] })), levels: [level(50, 'High', ['x']), level(0, 'Low')], published: true, ...over });

tc('UT-CAR-02', () => {
  const problem = (over) => skillTestProblem(cleanSkillTest(test(over)));
  assert.equal(problem(), null);
  assert.deepEqual(cleanSkillTest(test()).levels.map((l) => l.from), [0, 50]);
  assert.match(problem({ title: ' ' }), /Give the title/);
  assert.match(problem({ questions: test().questions.slice(1) }), /at least 5 questions/);
  assert.equal(problem({ questions: [], published: false }), null);
  assert.match(problem({ questions: [{ ...test().questions[0], answer: [7] }] }), /right choice is not among/);
  assert.match(problem({ levels: [level(10, 'Low', ['x'])] }), /start at 0%/);
  assert.match(problem({ levels: [level(0, 'A', ['x']), level(0, 'B')] }), /Two levels start at 0%/);
  assert.match(problem({ levels: [level(0, 'A', ['x']), level(NaN, 'B')] }), /whole percentage/);
  assert.match(problem({ levels: [level(0, 'A')] }), /Recommend a course/);
  assert.match(problem({ levels: [level(0, 'A', ['a', 'b', 'c', 'd'])] }), /at most 3/);
  const { levels } = cleanSkillTest(test());
  assert.deepEqual([0, 49, 50, 100].map((p) => levelOf(levels, p).name), ['Low', 'Low', 'High', 'High']);
  assert.equal(careerAddressProblem('mine'), 'Choose another address.');
  assert.equal(careerAddressProblem('test-engineer'), null);
  assert.ok(careerAddressProblem('Bad one'));
});

tc('UT-CAR-03', () => {
  const { items } = readTestQuestions(TEXT);
  items[1].topic = 'Levels';
  assert.deepEqual(markSkillTest(items, [[0], [2, 0]]), { right: 2, pct: 100, topics: [{ topic: 'Basics', right: 1, total: 1 }, { topic: 'Levels', right: 1, total: 1 }] });
  const half = markSkillTest(items, [[0], [0]]);
  assert.deepEqual([half.pct, half.topics[0].topic], [50, 'Levels']);
  assert.equal(markSkillTest(items, [[], []]).pct, 0);
  for (const bad of [null, [[0]], [[0], [9]], [[0], [0, 0]], [[0], ['0']], [0, 1]]) assert.equal(markSkillTest(items, bad), null, JSON.stringify(bad));
});

tc('UT-CAR-04', () => {
  const read = readTrackItems('# A web shop\nAutomate it.\n\n- log in\n# Second\nMore', '#', 'project');
  assert.ok(read.ok);
  assert.deepEqual(read.items.map((i) => [i.title, i.text]), [['A web shop', 'Automate it.\n\n- log in'], ['Second', 'More']]);
  assert.equal(read.items[0].id, itemId('a WEB shop'));
  assert.deepEqual(readTrackItems(writeTrackItems(read.items, '#'), '#', 'project').items, read.items);
  assert.match(readTrackItems('hello', '#', 'project').message, /start the first project with #/);
  assert.match(readTrackItems('# A', '#', 'project').message, /Write something under “A”/);
  assert.match(readTrackItems('# A\nx\n# a\ny', '#', 'project').message, /there twice/);
  const track = (over) => careerTrackProblem(cleanCareerTrack({ title: 'Tester', summary: 'S', body: '', paths: ['p'], projects: read.items, interview: read.items, test: '', published: true, ...over }));
  assert.equal(track(), null);
  assert.match(track({ interview: [] }), /Before publishing/);
  assert.equal(track({ interview: [], published: false }), null);
  // A third each for courses, projects and interview questions.
  const [a, b] = read.items.map((i) => i.id);
  const all = { paths: [{ courses: 2, completed: 2 }], projects: read.items, interview: read.items };
  assert.equal(trackPct(all, { projects: {}, ready: [] }), 33);
  assert.equal(trackPct(all, { projects: { [a]: { link: null, at: '' }, [b]: { link: null, at: '' } }, ready: [a, b, 'gone'] }), 100);
  assert.equal(projectLink(''), null);
  assert.equal(projectLink('https://github.com/someone/tests'), 'https://github.com/someone/tests');
  for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://user@example.com', 'https://localhost', 5, 'x']) assert.equal(projectLink(bad), undefined, String(bad));
  const paths = sitemapEntries({ courses: [], categories: [], topics: [], paths: [], tests: [{ slug: 't', title: 'T', updatedAt: null }], tracks: [] }).map((e) => e.path);
  assert.deepEqual(paths, ['/', '/courses', '/skill-tests', '/business', '/skill-tests/t']);
});
