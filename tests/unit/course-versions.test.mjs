/** Course versions (FR-INS-009): suite UT-CVR. */
import assert from 'node:assert/strict';
import { compareVersions, priceLabel, textDiff, versionName } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const page = (id, title, extra = {}) => ({ id, title, kind: 'text', markdown: `${title} text`, ...extra });
const base = () => ({
  title: 'Python Basics',
  subtitle: 'Start here',
  description: 'Learn Python.',
  level: 'BEGINNER',
  priceMinor: 0,
  currency: 'INR',
  language: 'en',
  codeLanguage: 'PYTHON',
  previewPages: 5,
  category: 'Programming › Python',
  thumbnailUrl: null,
  promoVideoUrl: null,
  outcomes: ['Write a loop', 'Use lists'],
  requirements: ['A computer'],
  content: {
    modules: [
      { id: 'm1', title: 'Basics', lessons: [
        { id: 'l1', title: 'Getting started', pages: [page('p1', 'Welcome'), page('p2', 'Setup'), page('p3', 'First program')] },
        { id: 'l2', title: 'Loops', pages: [page('p4', 'For loops', { kind: 'quiz', quiz: { questions: [{ text: 'Q', options: ['a', 'b'], answer: 0 }] } })] },
      ] },
      { id: 'm2', title: 'Data', lessons: [{ id: 'l3', title: 'Lists', pages: [page('p5', 'Lists')] }] },
    ],
  },
});
const copy = (v) => JSON.parse(JSON.stringify(v));

tc('UT-CVR-01', () => {
  const a = base();
  assert.equal(compareVersions(a, copy(a)).same, true);

  // Spaces around text and the order of keys inside a page are not changes.
  const b = copy(a);
  b.title = ' Python Basics ';
  const quiz = b.content.modules[0].lessons[1].pages[0].quiz.questions[0];
  b.content.modules[0].lessons[1].pages[0].quiz.questions[0] = { answer: quiz.answer, options: quiz.options, text: quiz.text };
  assert.equal(compareVersions(a, b).same, true);

  const c = copy(a);
  Object.assign(c, { title: 'Python Basics 2', level: 'ALL_LEVELS', priceMinor: 49900, category: 'Programming › Data', promoVideoUrl: 'https://youtu.be/x' });
  c.outcomes = ['Write a loop', 'Use dictionaries'];
  c.requirements = [];
  const r = compareVersions(a, c);
  assert.deepEqual(r.details.map((d) => [d.label, d.before, d.after]), [
    ['Title', 'Python Basics', 'Python Basics 2'],
    ['Category', 'Programming › Python', 'Programming › Data'],
    ['Level', 'Beginner', 'All levels'],
    ['Price', 'Free', '₹499'],
    ['Promo video', '(none)', 'https://youtu.be/x'],
  ]);
  assert.deepEqual(r.lists, [
    { field: 'outcomes', label: 'What learners will learn', added: ['Use dictionaries'], removed: ['Use lists'] },
    { field: 'requirements', label: 'Requirements', added: [], removed: ['A computer'] },
  ]);
  assert.equal(r.outline.length, 0);
  assert.deepEqual([priceLabel(0), priceLabel(49900), priceLabel(49950)], ['Free', '₹499', '₹499.50']);
  assert.deepEqual(
    [versionName({ number: 3, status: 'APPROVED' }), versionName({ number: null, status: 'DRAFT' }), versionName({ number: null, status: 'IN_REVIEW' }), versionName({ number: null, status: 'REJECTED' })],
    ['Version 3', 'Change in progress', 'Change waiting for review', 'Change sent back'],
  );
});

tc('UT-CVR-02', () => {
  const a = base();
  const b = copy(a);
  const [m1, m2] = b.content.modules;
  const [l1, l2] = m1.lessons;
  // p2 and p3 swap places (one of them is marked as moved); p2 is renamed and its text changes; p4's quiz and p1's downloads change.
  l1.pages = [l1.pages[0], l1.pages[2], l1.pages[1]];
  l1.pages[2].title = 'Installing Python';
  l1.pages[2].markdown = 'Setup text\nline 2';
  l1.pages[0].resources = [{ name: 'notes.pdf', url: '/files/notes.pdf' }];
  l2.pages[0].quiz.questions[0].answer = 1;
  // p5 moves to lesson l2; module m2 and its lesson l3 are removed; a new module with a lesson and page is added.
  l2.pages.push(m2.lessons[0].pages[0]);
  b.content.modules = [m1, { id: 'm3', title: 'Projects', lessons: [{ id: 'l9', title: 'A game', pages: [page('p9', 'Plan')] }] }];

  const r = compareVersions(a, b);
  const lines = r.outline.map((o) => [o.change, o.item, o.title, o.where, o.before ?? o.from ?? (o.parts ?? []).join('+')]);
  assert.deepEqual(lines, [
    ['added', 'module', 'Projects', '', ''],
    ['removed', 'module', 'Data', '', ''],
    ['edited', 'page', 'Welcome', 'Basics › Getting started', 'Downloads'],
    ['renamed', 'page', 'Installing Python', 'Basics › Getting started', 'Setup'],
    // Two pages that swap places: one of them is marked as moved (here the one now last).
    ['moved', 'page', 'Installing Python', 'Basics › Getting started', ''],
    ['edited', 'page', 'Installing Python', 'Basics › Getting started', 'Text'],
    ['edited', 'page', 'For loops', 'Basics › Loops', 'Quiz'],
    ['moved', 'page', 'Lists', 'Basics › Loops', 'Data › Lists'],
  ]);
  assert.deepEqual(r.counts, { before: { modules: 2, lessons: 3, pages: 5 }, after: { modules: 2, lessons: 3, pages: 6 } });
  assert.deepEqual(r.outline.find((o) => o.text).text, [{ type: 'same', text: 'Setup text' }, { type: 'added', text: 'line 2' }]);

  // Only the lines that changed, with two lines of context; long unchanged runs become one gap.
  const before = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n');
  const after = before.replace('line 10', 'line ten');
  assert.deepEqual(textDiff(before, after), [
    { type: 'gap', text: '' },
    { type: 'same', text: 'line 8' },
    { type: 'same', text: 'line 9' },
    { type: 'removed', text: 'line 10' },
    { type: 'added', text: 'line ten' },
    { type: 'same', text: 'line 11' },
    { type: 'same', text: 'line 12' },
    { type: 'gap', text: '' },
  ]);
  assert.equal(textDiff('a\n'.repeat(2001), 'b'), null);
});
