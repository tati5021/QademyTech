import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, page, prisma } from './helpers.mjs';

/** Published courses in the database, by subcategory slug. Filled in before the tests. */
let published = [];

before(async () => {
  await assertStackUp();
  published = await prisma.course.findMany({
    where: { status: 'PUBLISHED' },
    select: { slug: true, title: true, contentPath: true, ratingCount: true, category: { select: { slug: true } } },
  });
  assert.ok(published.length > 0, 'There are published courses: run npm run import:courses -w @qademy/db first');
});
after(() => prisma.$disconnect());

const slugsIn = (sub) => published.filter((c) => c.category?.slug === sub).map((c) => c.slug).sort();
const sorted = (list) => [...list].sort();
const textOf = (html) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
/** Course page links (/courses/<slug>) in some HTML. */
const courseLinks = (html) => [...new Set([...html.matchAll(/href="\/courses\/([a-z0-9-]+)"/g)].map((m) => m[1]))].sort();

// ------------------------------------------------------------------------------------------------ API

tc('API-CAT-01', async () => {
  const { status, body } = await api('GET', '/catalog/categories');
  assert.equal(status, 200);
  const top = body.find((c) => c.slug === 'programming-languages');
  assert.ok(top, 'Programming languages is listed');
  assert.deepEqual(top.children.map((c) => c.name), ['Python', 'C', 'C++', 'JavaScript']);
  for (const sub of top.children) assert.equal(sub.courseCount, slugsIn(sub.slug).length, `${sub.name} count`);
  assert.equal(top.courseCount, top.children.reduce((n, c) => n + c.courseCount, 0));
});

tc('API-CAT-02', async () => {
  const all = await api('GET', '/catalog/courses');
  assert.equal(all.status, 200);
  assert.equal(all.body.total, published.length);
  assert.deepEqual(sorted(all.body.courses.map((c) => c.slug)), sorted(published.map((c) => c.slug)));

  const cat = await api('GET', '/catalog/courses?category=programming-languages');
  assert.equal(cat.body.total, published.filter((c) => ['python', 'c', 'cpp', 'javascript'].includes(c.category?.slug)).length);

  for (const sub of ['python', 'c', 'cpp', 'javascript']) {
    const { body } = await api('GET', `/catalog/courses?category=programming-languages&sub=${sub}`);
    assert.deepEqual(sorted(body.courses.map((c) => c.slug)), slugsIn(sub), `sub=${sub}`);
  }
  // Learning-path order: the Essentials 1 course comes before Essentials 2.
  const c = await api('GET', '/catalog/courses?sub=c');
  assert.deepEqual(c.body.courses.map((x) => x.slug).slice(0, 2), ['c-essentials-1', 'c-essentials-2']);
});

tc('API-CAT-03', async () => {
  const target = published.find((c) => c.category?.slug === 'c') ?? published[0];
  const sub = target.category.slug;
  const before = (await api('GET', '/catalog/categories')).body.flatMap((c) => c.children).find((c) => c.slug === sub).courseCount;
  await prisma.course.update({ where: { slug: target.slug }, data: { status: 'DRAFT' } });
  try {
    const list = await api('GET', '/catalog/courses');
    assert.ok(!list.body.courses.some((c) => c.slug === target.slug), 'not in the full list');
    const subList = await api('GET', `/catalog/courses?sub=${sub}`);
    assert.ok(!subList.body.courses.some((c) => c.slug === target.slug), 'not in its subcategory');
    const detail = await api('GET', `/catalog/courses/${target.slug}`);
    assert.equal(detail.status, 404);
    const after = (await api('GET', '/catalog/categories')).body.flatMap((c) => c.children).find((c) => c.slug === sub)?.courseCount ?? 0;
    assert.equal(after, before - 1);
  } finally {
    await prisma.course.update({ where: { slug: target.slug }, data: { status: 'PUBLISHED' } });
  }
});

tc('API-CAT-04', async () => {
  // Search looks beyond titles (FR-DSC-002), but a match in the title or subtitle comes first.
  const oop = await api('GET', '/catalog/courses?q=oop');
  assert.equal(oop.body.courses[0]?.slug, 'advanced-oop-in-python');

  const c = await api('GET', '/catalog/courses?q=C');
  assert.deepEqual(sorted(c.body.courses.map((x) => x.slug)), slugsIn('c'), 'q=C means the C category');

  const beginner = await api('GET', '/catalog/courses?q=essentials&level=BEGINNER');
  assert.ok(beginner.body.total > 0);
  for (const course of beginner.body.courses) assert.equal(course.level, 'BEGINNER');
  const titled = beginner.body.courses.findIndex((c) => !/essentials/i.test(c.title));
  if (titled !== -1) assert.ok(beginner.body.courses.slice(titled).every((c) => !/essentials/i.test(c.title)), 'title matches first');
  assert.match(beginner.body.courses[0].title, /essentials/i);

  const none = await api('GET', '/catalog/courses?q=zzzz-no-match');
  assert.equal(none.status, 200);
  assert.deepEqual([none.body.total, none.body.courses], [0, []]);
});

tc('API-CAT-05', async () => {
  const bad = ['level=EXPERT', 'sort=price', `category=${encodeURIComponent("'; DROP TABLE")}`, `q=${'x'.repeat(101)}`];
  for (const qs of bad) {
    const { status } = await api('GET', `/catalog/courses?${qs}`);
    assert.equal(status, 400, qs);
  }
  const unknown = await api('GET', '/catalog/courses?foo=bar');
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.total, published.length);
});

tc('API-CAT-06', async () => {
  for (const { slug } of published) {
    const { status, body } = await api('GET', `/catalog/courses/${slug}`);
    assert.equal(status, 200, slug);
    for (const field of ['title', 'subtitle', 'description', 'currency', 'updatedAt']) assert.ok(body[field], `${slug}: ${field}`);
    for (const field of ['priceMinor', 'ratingAvg', 'ratingCount', 'enrollmentCount']) assert.equal(typeof body[field], 'number', `${slug}: ${field}`);
    assert.ok(body.outcomes.length > 0, `${slug}: outcomes`);
    assert.ok(body.requirements.length > 0, `${slug}: requirements`);
    assert.ok(body.instructorProfile.name && body.instructorProfile.bio, `${slug}: instructor bio`);
    assert.ok(body.sections.length > 0, `${slug}: syllabus`);
    for (const s of body.sections) {
      assert.ok(s.lectures.length > 0, `${slug}: ${s.title} has lectures`);
      assert.equal(s.durationSeconds, s.lectures.reduce((n, l) => n + l.durationSeconds, 0), `${slug}: ${s.title} duration`);
    }
    assert.ok(!Number.isNaN(Date.parse(body.updatedAt)), `${slug}: updatedAt is a date`);
  }
});

tc('API-CAT-07', async () => {
  for (const path of ['no-such-course', 'UPPER_case', '..%2Fetc']) {
    const { status, body } = await api('GET', `/catalog/courses/${path}`);
    assert.equal(status, 404, path);
    assert.equal(body.code, 'COURSE_NOT_FOUND', path);
  }
});

/** A package's window.QADEMY, from its content files in index.html order. */
function loadPackage(dir) {
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  const context = { console: { log() {}, warn() {}, error() {} } };
  context.window = context;
  vm.createContext(context);
  for (const [, file] of index.matchAll(/<script[^>]*\ssrc="(content\/[^"]+\.js)"/g)) {
    vm.runInContext(readFileSync(join(dir, file), 'utf8'), context, { timeout: 5000 });
  }
  return JSON.parse(JSON.stringify(context.QADEMY)); // plain objects of this realm, so deepStrictEqual compares values
}

tc('API-CAT-08', async (t) => {
  const root = process.env.COURSES_DIR;
  if (!root || !existsSync(root)) return t.skip('COURSES_DIR is not set on this machine');
  const imported = published.filter((c) => c.contentPath);
  assert.ok(imported.length > 0, 'there are imported courses');
  for (const course of imported) {
    const pkg = loadPackage(join(root, course.contentPath));
    const { body } = await api('GET', `/catalog/courses/${course.slug}`);
    assert.equal(body.title, pkg.title, `${course.slug}: title`);
    assert.deepEqual(body.sections.map((s) => s.title), pkg.modules.map((m) => m.title), `${course.slug}: modules`);
    pkg.modules.forEach((m, i) => {
      const pages = m.sections.flatMap((s) => s.pages.map((p) => p.title));
      assert.deepEqual(body.sections[i].lectures.map((l) => l.title), pages, `${course.slug}: pages of ${m.title}`);
    });
  }
});

// ------------------------------------------------------------------------------------------------ Web

tc('WEB-09', async () => {
  const all = await page('/courses');
  assert.equal(all.status, 200);
  assert.deepEqual(courseLinks(all.html), sorted(published.map((c) => c.slug)));
  assert.match(textOf(all.html), new RegExp(`\\b${published.length} courses\\b`));

  const c = await page('/courses?category=programming-languages&sub=c');
  assert.equal(c.status, 200);
  assert.match(c.html, /<h1[^>]*>C courses<\/h1>/);
  assert.deepEqual(courseLinks(c.html), slugsIn('c'));
});

tc('WEB-10', async () => {
  const course = published.find((c) => c.ratingCount === 0);
  assert.ok(course, 'a course with no ratings');
  const { body } = await api('GET', `/catalog/courses/${course.slug}`);
  const { status, html } = await page(`/courses/${course.slug}`);
  assert.equal(status, 200);
  const text = textOf(html);
  assert.match(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '', new RegExp(course.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  for (const s of [body.title, body.subtitle, 'What you’ll learn', 'Course content', 'Requirements', 'Instructor', 'Last updated', 'No ratings yet']) {
    assert.ok(text.includes(s), `page shows "${s}"`);
  }
  assert.ok(text.includes(body.priceMinor === 0 ? 'Free' : '₹'), 'page shows the price');
  for (const s of body.sections) assert.ok(text.includes(s.title), `page lists ${s.title}`);
  assert.doesNotMatch(html, /Rated \d/, 'no star rating is shown');
});

tc('WEB-11', async () => {
  const { status } = await page('/courses/no-such-course');
  assert.equal(status, 404);
});

tc('WEB-12', async () => {
  const hit = await page('/courses?q=testing');
  assert.equal(hit.status, 200);
  assert.ok(textOf(hit.html).includes('Results for “testing”'));
  const links = courseLinks(hit.html);
  assert.ok(links.includes('python-for-testing-1') && links.includes('python-for-testing-2'));

  const miss = await page('/courses?q=zzzz-no-match');
  assert.equal(miss.status, 200);
  assert.ok(textOf(miss.html).includes('No courses match “zzzz-no-match”'));
  assert.match(miss.html, /href="\/courses"[^>]*>See all courses/);
});

tc('WEB-23', async () => {
  // The footer's skill links ask for their topic instead of opening the whole catalog.
  const home = await page('/');
  assert.match(home.html, /href="\/courses\?topic=Cloud%20engineer"[^>]*>Cloud engineer</);
  assert.match(home.html, /href="\/courses\?topic=Python"[^>]*>Python</);

  // No course yet: "Coming soon".
  const soon = await page('/courses?topic=Cloud%20engineer');
  assert.equal(soon.status, 200);
  const text = textOf(soon.html);
  assert.ok(text.includes('Coming soon'), 'the badge');
  assert.ok(text.includes('Cloud engineer courses are coming soon'));
  assert.match(soon.html, /href="\/courses"[^>]*>See all courses/);
  assert.deepEqual(courseLinks(soon.html), []);

  // A topic that is a category lists its courses.
  const python = await page('/courses?topic=Python');
  assert.ok(textOf(python.html).includes('Python courses'));
  assert.ok(!textOf(python.html).includes('coming soon'));
  for (const slug of slugsIn('python')) assert.ok(courseLinks(python.html).includes(slug), slug);

  // Topics match whole words of the title: Java is not JavaScript, and a subtitle doesn't count.
  const java = await api('GET', '/catalog/courses?topic=Java');
  assert.equal(java.status, 200);
  assert.equal(java.body.courses.filter((c) => /javascript/i.test(c.title)).length, 0, 'no JavaScript course for Java');
  const js = await api('GET', '/catalog/courses?topic=JavaScript');
  assert.ok(js.body.total > 0);
  const analytics = await api('GET', '/catalog/courses?topic=' + encodeURIComponent('Data analytics'));
  assert.ok(analytics.body.courses.every((c) => /\bdata analytics\b/i.test(c.title)));
  assert.equal((await api('GET', '/catalog/courses?topic=' + 'x'.repeat(101))).status, 400);
});
