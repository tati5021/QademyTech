/** Learning paths (FR-CRT-004): the rules, and the combined certificate as a PDF (UT-LPA-01, UT-LPA-02). */
import assert from 'node:assert/strict';
import { begunPaths, cleanLearningPath, learningPathAddressProblem, learningPathProblem, PATH_LIMITS, pathComplete } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

const path = (more = {}) => ({ title: 'Developer', summary: 'Two courses.', body: '', courses: ['a-course', 'b-course'], published: true, ...more });

tc('UT-LPA-01', () => {
  const clean = cleanLearningPath(path({ title: '  Web \n developer ', body: ' One.\r\n\r\nTwo. ', courses: ['b', 'a', 'b'] }));
  assert.deepEqual([clean.title, clean.body, clean.courses], ['Web developer', 'One.\n\nTwo.', ['b', 'a']], 'the order is kept, each course once');

  assert.equal(learningPathProblem(path()), null);
  assert.equal(learningPathProblem(path({ courses: [], published: false })), null, 'an unpublished one may still lack courses');
  assert.match(learningPathProblem(path({ courses: ['a'] })), /at least 2 courses/);
  const many = (n) => Array.from({ length: n }, (_, i) => `c${i}`);
  assert.equal(learningPathProblem(path({ courses: many(PATH_LIMITS.maxCourses) })), null);
  assert.match(learningPathProblem(path({ courses: many(PATH_LIMITS.maxCourses + 1), published: false })), /at most 20 courses/);
  assert.match(learningPathProblem(path({ title: '' })), /Give the title/);
  assert.match(learningPathProblem(path({ summary: 'x'.repeat(201) })), /summary can have at most 200/);
  assert.match(learningPathProblem(path({ body: 'x'.repeat(5001) })), /5,000/);
  assert.equal(learningPathAddressProblem('web-developer'), null);
  for (const bad of ['', 'Web Developer', '-x', 'mine']) assert.ok(learningPathAddressProblem(bad), bad);

  assert.equal(pathComplete(['a', 'b'], new Set(['a', 'b', 'c'])), true);
  assert.equal(pathComplete(['a', 'b'], new Set(['a'])), false);
  assert.equal(pathComplete(['a'], new Set(['a'])), false, 'one course is not a path');
  const p = (title, completed, courses, certificateCode = null) => ({ title, completed, courses, certificateCode });
  assert.deepEqual(begunPaths([p('none', 0, 2), p('done', 2, 2, 'X'), p('third', 1, 3), p('half', 1, 2), p('none b', 0, 2)]).map((x) => x.title), ['half', 'third', 'none'], 'nearest to finished first, finished ones left out');
});

tc('UT-LPA-02', async () => {
  const { certificatePdf } = await import('../../apps/api/dist/modules/certificates/certificate-pdf.js');
  const view = (courses) => ({ code: '7K3M-9P2X-WT4R', learnerName: 'Asha Rao', courseTitle: 'Web developer', courseSlug: null, instructorName: '', path: { slug: null, courses }, issuedAt: '2026-12-13T06:00:00Z' });
  const words = async (courses) => pdfText(await certificatePdf(view(courses), 'https://example.test/certificates/x')).replace(/\s+/g, ' ');
  const two = await words(['HTML basics', 'தமிழில் Python']);
  for (const want of ['Asha Rao', 'learning path', 'Web developer', 'Awarded on 13 December 2026', '2 courses', 'HTML basics', 'தமிழில்', '7K3M-9P2X-WT4R']) assert.ok(two.includes(want), want);
  assert.ok(!two.includes('Instructor'), 'its courses may have several');
  // The most courses with long titles: all of them are there.
  const long = await words(Array.from({ length: PATH_LIMITS.maxCourses }, (_, i) => `Course${i + 1} with quite a long title about something useful to learn`));
  for (let i = 1; i <= PATH_LIMITS.maxCourses; i++) assert.ok(long.includes(`Course${i} `), `course ${i}`);
});
