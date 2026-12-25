/**
 * Pages of courses, search speed and course pictures (NFR-007, NFR-008): API-SPD-01 to API-SPD-03, UI-151, UI-152. The
 * tb-spd-* category and courses and the picture are made for the tests and removed afterwards. How fast pages load is
 * measured on a production build with tests/tools/page-speed.mjs, not here: the tests run against the development server.
 */
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import sharp from 'sharp';
import { COURSES_PER_PAGE } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const CAT = 'tb-spd-courses';
const COUNT = COURSES_PER_PAGE * 2 + 2;
const PICTURE = 'tbspd-00112233445566aa.webp';
const folder = join(process.env.UPLOADS_DIR ? resolve(process.env.UPLOADS_DIR) : resolve(import.meta.dirname, '../../apps/api/uploads'), 'courses');
const slug = (n) => `tb-spd-${String(n).padStart(2, '0')}`;

const removeAll = async () => {
  await prisma.course.deleteMany({ where: { slug: { startsWith: 'tb-spd-' } } });
  await prisma.category.deleteMany({ where: { slug: CAT } });
  rmSync(join(folder, PICTURE), { force: true });
};
const list = async (qs) => {
  const { status, body } = await api('GET', `/catalog/courses?${qs}`);
  assert.equal(status, 200, qs);
  return body;
};
const found = async (q) => (await list(`q=${encodeURIComponent(q)}`)).courses.map((c) => c.slug);

before(async () => {
  await assertStackUp();
  await removeAll();
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, PICTURE), await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#0b6b61', noise: { type: 'gaussian', mean: 128, sigma: 20 } } }).webp().toBuffer());
  const teacher = await createAccount('spd-teacher');
  await prisma.user.update({ where: { id: teacher.user.id }, data: { name: 'TB Speed Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const category = await prisma.category.create({ data: { slug: CAT, name: 'TB Speed', position: 999 } });
  await prisma.course.createMany({
    data: Array.from({ length: COUNT }, (_, i) => ({
      slug: slug(i + 1), title: `TB Speed ${String(i + 1).padStart(2, '0')}`, level: i % 2 ? 'BEGINNER' : 'ADVANCED', priceMinor: 0, status: 'PUBLISHED',
      publishedAt: new Date('2020-01-01'), contentUpdatedAt: new Date('2020-01-01'), instructorId: teacher.user.id, categoryId: category.id, thumbnailUrl: `/media/courses/${PICTURE}`,
    })),
  });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SPD-01', async () => {
  const pages = [];
  for (const n of [1, 2, 3]) pages.push(await list(`category=${CAT}&sort=title&page=${n}`));
  assert.deepEqual(pages.map((p) => [p.total, p.page, p.pages, p.courses.length]), [[COUNT, 1, 3, COURSES_PER_PAGE], [COUNT, 2, 3, COURSES_PER_PAGE], [COUNT, 3, 3, 2]]);
  assert.deepEqual(pages.flatMap((p) => p.courses.map((c) => c.slug)), Array.from({ length: COUNT }, (_, i) => slug(i + 1)), 'each course once, in order');
  // The counts beside the filters are of every page.
  assert.deepEqual(pages[2].facets.level.filter((l) => l.count), pages[0].facets.level.filter((l) => l.count));
  assert.equal(pages[0].facets.level.reduce((n, l) => n + l.count, 0), COUNT);
  const narrowed = await list(`category=${CAT}&level=BEGINNER&page=2`);
  assert.deepEqual([narrowed.total, narrowed.pages, narrowed.courses.length], [COUNT / 2, 2, COUNT / 2 - COURSES_PER_PAGE]);
  // Without a number it is the first page; past the end, the last; nothing found is one empty page.
  assert.equal((await list(`category=${CAT}`)).page, 1);
  assert.deepEqual([(await list(`category=${CAT}&page=99999`)).page, (await list(`category=${CAT}&page=99999`)).courses.length], [3, 2]);
  const none = await list('q=zzzz-no-match&page=4');
  assert.deepEqual([none.total, none.page, none.pages, none.courses], [0, 1, 1, []]);
  for (const bad of ['0', '-1', '1.5', 'two', '123456', '']) assert.equal((await api('GET', `/catalog/courses?page=${bad}`)).status, 400, `page=${bad}`);
});

tc('API-SPD-02', async () => {
  await list('q=python'); // the search index catches up with this test's courses first
  const times = [];
  const searches = ['python', 'pyhton', 'speed', 'beginner', 'c++', 'essentials', 'programming language', 'loops', 'zzzz-no-match', 'TB Speed 07'];
  for (let round = 0; round < 6; round++) {
    // Someone enrols between the searches, as on a busy day.
    await prisma.course.update({ where: { slug: slug(1) }, data: { enrollmentCount: { increment: 1 } } });
    for (const q of searches) {
      const from = performance.now();
      await list(`q=${encodeURIComponent(q)}`);
      times.push(performance.now() - from);
    }
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  assert.ok(p95 < 300, `95% of searches within ${Math.round(p95)} ms`);
});

tc('API-SPD-03', async () => {
  // Only what changed is sent to the search, and each change is found by the very next search.
  assert.deepEqual(await found('Quokka'), []);
  await prisma.course.update({ where: { slug: slug(3) }, data: { title: 'TB Speed Quokka' } });
  await prisma.course.update({ where: { slug: slug(4) }, data: { subtitle: 'All about the quokka' } });
  assert.deepEqual(await found('Quokka'), [slug(3), slug(4)], 'a title before a subtitle');
  await prisma.course.update({ where: { slug: slug(3) }, data: { ratingAvg: 5, ratingCount: 1 } });
  assert.deepEqual(await found('quoka'), [slug(3), slug(4)], 'still found after a rating, typos too');
  await prisma.course.update({ where: { slug: slug(3) }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual(await found('Quokka'), [slug(4)]);
  await prisma.course.update({ where: { slug: slug(3) }, data: { status: 'PUBLISHED' } });
  assert.deepEqual(await found('Quokka'), [slug(3), slug(4)], 'back again');
  await prisma.course.update({ where: { slug: slug(3) }, data: { title: 'TB Speed 03' } });
  await prisma.course.update({ where: { slug: slug(4) }, data: { subtitle: null } });
  assert.deepEqual(await found('Quokka'), []);
});

tc('UI-151', async () => {
  const j = await journey('UI-151');
  const { page } = j;
  const titles = () => page.locator('main article h3, main li h3').allInnerTexts();
  const nav = page.getByRole('navigation', { name: 'Pages of courses' });
  await j.go(`/courses?category=${CAT}&sort=title`);
  assert.match(await page.locator('#results').innerText(), new RegExp(`${COUNT} courses, page 1 of 3`));
  assert.equal((await titles()).length, COURSES_PER_PAGE);
  assert.equal(await nav.getByRole('link', { name: 'Previous page' }).count(), 0);
  await nav.scrollIntoViewIfNeeded();
  await j.step('The first 24 of 50 courses, with links to the other pages');
  await nav.getByRole('link', { name: 'Next page' }).click();
  await page.waitForURL(/page=2/);
  await settle(page);
  assert.match(page.url(), /sort=title/, 'the sort stays');
  assert.equal(await nav.getByRole('link', { name: 'Page 2' }).getAttribute('aria-current'), 'page');
  assert.ok((await titles()).some((t) => t.includes('TB Speed 25')));
  assert.match(await page.title(), /TB Speed courses, page 2/);
  assert.match(await page.locator('link[rel=canonical]').getAttribute('href'), new RegExp(`/courses\\?category=${CAT}&page=2$`));
  const problems = await axeViolations(page);
  assert.equal(problems.length, 0, describeViolations(problems));
  await j.step('The second page');
  await page.getByRole('link', { name: /^Beginner/ }).click();
  await page.waitForURL(/level=BEGINNER/);
  await settle(page);
  assert.doesNotMatch(page.url(), /page=/, 'a filter starts at its first page');
  assert.match(await page.locator('#results').innerText(), new RegExp(`${COUNT / 2} courses, page 1 of 2`));
  await j.step('Choosing a level starts at the first page again');
  await j.go(`/courses?category=${CAT}&page=99`);
  assert.match(await page.locator('#results').innerText(), /page 3 of 3/);
  assert.match(await page.title(), /page 3/);
  await j.go('/courses?q=zzzz-no-match');
  assert.equal(await nav.count(), 0, 'one page needs no links');
  await j.close();
});

tc('UI-152', async () => {
  const j = await journey('UI-152', { viewport: { width: 390, height: 844 } });
  const { page } = j;
  const asked = new Set();
  page.on('response', (r) => { if (r.url().includes(PICTURE)) asked.add(r.url()); });
  await j.go(`/courses/${slug(1)}`);
  await page.waitForFunction((name) => [...document.images].some((i) => i.currentSrc.includes(name) && i.complete && i.naturalWidth > 0), PICTURE);
  const main = await page.locator('main img').first().evaluate((i) => ({ loading: i.loading, priority: i.fetchPriority, src: i.currentSrc }));
  assert.deepEqual([main.loading, main.priority], ['eager', 'high']);
  await j.step('A course page on a phone: its picture comes first');
  await j.go(`/courses?category=${CAT}`);
  await settle(page);
  const cards = await page.locator('main li img').evaluateAll((all) => all.map((i) => ({ loading: i.loading, loaded: i.complete && !!i.currentSrc && i.naturalWidth > 0, src: i.currentSrc })));
  assert.equal(cards.length, COURSES_PER_PAGE);
  assert.ok(cards.every((c) => c.loading === 'lazy'));
  assert.ok(cards.some((c) => !c.loaded) || new Set(cards.map((c) => c.src)).size === 1, 'pictures far down wait');
  const full = (await (await fetch(`${WEB}/media/courses/${PICTURE}`)).arrayBuffer()).byteLength;
  assert.ok(asked.size > 0);
  for (const url of asked) {
    assert.ok(url.includes('/_next/image'), url);
    const bytes = (await (await fetch(url, { headers: { accept: 'image/webp' } })).arrayBuffer()).byteLength;
    assert.ok(bytes > 0 && bytes < full / 2, `${bytes} of ${full} bytes: ${url}`);
  }
  await j.step('The catalog on a phone: small pictures, loaded as they are reached');
  await j.close();
});
