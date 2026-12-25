/**
 * What search engines get (NFR-011): API-SEO-01, WEB-28, WEB-29, UI-148. The tb-seo-* categories, courses, landing pages
 * and learning paths are made for the tests and removed afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const TOP = 'tb-seo-top';
const SUB = 'tb-seo-sub';
const EMPTY = 'tb-seo-empty';
const RATED = 'tb-seo-rated';
const PLAIN = 'tb-seo-plain';
const DRAFT = 'tb-seo-draft';
const CHANGED = new Date('2026-11-05T08:00:00.000Z');
/** APP_URL can name another address than the one the tests open, so only the path is compared. */
const pathOf = (url) => { const u = new URL(url); return u.pathname + u.search; };

const removeAll = async () => {
  const mine = { slug: { startsWith: 'tb-seo-' } };
  await prisma.landingPage.deleteMany({ where: mine });
  await prisma.learningPath.deleteMany({ where: mine });
  await prisma.course.deleteMany({ where: mine });
  await prisma.category.deleteMany({ where: { ...mine, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: mine });
};
const text = async (path) => {
  const res = await fetch(WEB + path);
  return { status: res.status, type: res.headers.get('content-type'), body: await res.text() };
};
const decode = (s) => s.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
/** What a search engine reads in a page made on the server, before any script runs. */
async function read(path) {
  const { status, body } = await text(path);
  const one = (re) => { const m = re.exec(body); return m && decode(m[1]); };
  return {
    status,
    body,
    title: one(/<title>(.*?)<\/title>/),
    description: one(/<meta name="description" content="([^"]*)"/),
    robots: one(/<meta name="robots" content="([^"]*)"/),
    canonical: one(/<link rel="canonical" href="([^"]*)"/),
    og: Object.fromEntries([...body.matchAll(/<meta property="og:([^"]+)" content="([^"]*)"/g)].map((m) => [m[1], decode(m[2])])),
    ld: Object.fromEntries([...body.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1])).map((d) => [d['@type'] ?? 'site', d])),
  };
}

before(async () => {
  await assertStackUp();
  await removeAll();
  const teacher = await createAccount('seo-teacher');
  await prisma.user.update({ where: { id: teacher.user.id }, data: { name: 'TB Search Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  const top = await prisma.category.create({ data: { slug: TOP, name: 'TB Search Top', position: 998 } });
  const sub = await prisma.category.create({ data: { slug: SUB, name: 'TB Search Sub', parentId: top.id } });
  await prisma.category.create({ data: { slug: EMPTY, name: 'TB Search Empty', position: 999 } });
  const base = { instructorId: teacher.user.id, categoryId: sub.id, status: 'PUBLISHED', publishedAt: new Date('2020-01-01'), contentUpdatedAt: CHANGED };
  const rated = await prisma.course.create({
    data: { ...base, slug: RATED, title: 'TB Search </script> & Rated', subtitle: 'Find “it” & keep it.', priceMinor: 49900, ratingAvg: 4.5, ratingCount: 2, level: 'BEGINNER', outcomes: ['Be found'], thumbnailUrl: '/media/courses/tb-seo.jpg' },
  });
  await prisma.course.create({ data: { ...base, slug: PLAIN, title: 'TB Search Plain', priceMinor: 0 } });
  const draft = await prisma.course.create({ data: { ...base, slug: DRAFT, title: 'TB Search Draft', status: 'DRAFT', publishedAt: null } });
  for (const [slug, published] of [['tb-seo-shown', true], ['tb-seo-hidden', false]]) {
    await prisma.landingPage.create({ data: { slug, heading: `TB Search ${slug.slice(7)} topic`, seoTitle: 'TB search', seoDescription: 'Made by the tests.', body: '', published, courses: { create: [{ courseId: rated.id, position: 0 }] } } });
    await prisma.learningPath.create({ data: { slug, title: `TB Search ${slug.slice(7)} path`, summary: 'Made by the tests.', body: '', published, courses: { create: [{ courseId: rated.id, position: 0 }, { courseId: draft.id, position: 1 }] } } });
  }
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-SEO-01', async () => {
  const { status, body } = await api('GET', '/catalog/sitemap');
  assert.equal(status, 200);
  const mine = (list) => list.filter((x) => x.slug.startsWith('tb-seo-'));
  const at = CHANGED.toISOString();
  assert.deepEqual(mine(body.courses).map((c) => [c.slug, c.updatedAt]).sort(), [[PLAIN, at], [RATED, at]]);
  assert.deepEqual(mine(body.categories), [{ slug: TOP, name: 'TB Search Top', parent: null, updatedAt: at }, { slug: SUB, name: 'TB Search Sub', parent: TOP, updatedAt: at }]);
  assert.deepEqual([mine(body.topics).map((t) => t.slug), mine(body.paths).map((p) => p.slug)], [['tb-seo-shown'], ['tb-seo-shown']]);
  assert.equal(body.courses.length, await prisma.course.count({ where: { status: 'PUBLISHED' } }));
});

tc('WEB-28', async () => {
  const map = await text('/sitemap.xml');
  assert.deepEqual([map.status, map.type], [200, 'application/xml; charset=utf-8']);
  const places = [...map.body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => decode(m[1]));
  const paths = places.map(pathOf);
  assert.equal(new Set(places.map((p) => new URL(p).origin)).size, 1);
  assert.equal(new Set(paths).size, paths.length, 'no address twice');
  assert.deepEqual(paths.filter((p) => p.includes('tb-seo')).sort(), [`/courses/${PLAIN}`, `/courses/${RATED}`, `/courses?category=${TOP}`, `/courses?category=${TOP}&sub=${SUB}`, '/paths/tb-seo-shown', '/topics/tb-seo-shown'].sort());
  // Every kind of page in it opens, and says that same address is its own.
  for (const path of ['/', '/courses', '/paths', ...paths.filter((p) => p.includes('tb-seo'))]) {
    assert.ok(paths.includes(path), path);
    const page = await read(path);
    assert.deepEqual([page.status, page.robots, pathOf(page.canonical)], [200, null, path], path);
  }
  const robots = await text('/robots.txt');
  assert.deepEqual([robots.status, robots.type], [200, 'text/plain; charset=utf-8']);
  assert.match(robots.body, /^User-agent: \*$/m);
  assert.match(robots.body, /^Disallow: \/admin$/m);
  assert.match(robots.body, /^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m);
});

tc('WEB-29', async () => {
  const c = await read(`/courses/${RATED}?coupon=ABC`);
  assert.equal(c.status, 200);
  assert.equal(c.description, 'Find “it” & keep it.');
  assert.equal(pathOf(c.canonical), `/courses/${RATED}`);
  assert.equal(c.og.title, 'TB Search </script> & Rated');
  assert.equal(pathOf(c.og.image), '/media/courses/tb-seo.jpg');
  assert.match(c.body, /<h1[^>]*>TB Search &lt;\/script&gt; &amp; Rated<\/h1>/, 'the page itself is made on the server');
  const ld = c.ld.Course;
  assert.deepEqual([ld.name, ld.provider.name, ld.hasCourseInstance.instructor.name, ld.offers.price, ld.offers.priceCurrency], ['TB Search </script> & Rated', 'Qademy', 'TB Search Teacher', 499, 'INR']);
  assert.deepEqual([ld.aggregateRating.ratingValue, ld.aggregateRating.ratingCount], [4.5, 2]);
  assert.deepEqual(c.ld.BreadcrumbList.itemListElement.map((x) => [x.name, pathOf(x.item)]), [['Courses', '/courses'], ['TB Search Top', `/courses?category=${TOP}`], ['TB Search Sub', `/courses?category=${TOP}&sub=${SUB}`], ['TB Search </script> & Rated', `/courses/${RATED}`]]);
  const plain = (await read(`/courses/${PLAIN}`)).ld.Course;
  assert.deepEqual([plain.offers.category, 'aggregateRating' in plain], ['Free', false]);

  // A category: filters and sorting keep its one address; its courses are listed.
  const cat = await read(`/courses?category=${TOP}&sub=${SUB}&sort=title&price=paid`);
  assert.equal(cat.title, 'TB Search Sub courses | Qademy');
  assert.match(cat.description, /^2 online courses in TB Search Sub, part of TB Search Top\./);
  assert.equal(pathOf(cat.canonical), `/courses?category=${TOP}&sub=${SUB}`);
  assert.deepEqual(cat.ld.ItemList.itemListElement.map((x) => pathOf(x.url)), [`/courses/${RATED}`]);
  assert.deepEqual((await read('/')).ld.site['@graph'].map((x) => x['@type']), ['Organization', 'WebSite']);
  for (const p of ['/topics/tb-seo-shown', '/paths/tb-seo-shown']) assert.deepEqual((await read(p)).ld.ItemList.itemListElement.map((x) => pathOf(x.url)), [`/courses/${RATED}`], p);

  // Not for search engines: searches, empty or unknown categories, and pages that aren't there.
  for (const p of ['/courses?q=tb', '/courses?topic=tb', `/courses?category=${EMPTY}`, '/courses?category=tb-seo-none']) {
    const page = await read(p);
    assert.deepEqual([page.status, page.robots, page.canonical], [200, 'noindex, follow', null], p);
  }
  for (const p of [`/courses/${DRAFT}`, '/topics/tb-seo-hidden', '/paths/tb-seo-hidden']) {
    const page = await read(p);
    assert.equal(page.status, 404, p);
    assert.match(page.robots, /noindex/, p);
  }
});

tc('UI-148', async () => {
  const j = await journey('UI-148');
  try {
    const { page: p } = j;
    const main = p.getByRole('main');
    const check = async () => {
      await settle(p);
      const v = await axeViolations(p);
      assert.equal(v.length, 0, describeViolations(v));
    };
    await j.go('/');
    await p.getByRole('contentinfo').getByRole('link', { name: 'Sitemap', exact: true }).click();
    await main.getByRole('heading', { name: 'Sitemap', level: 1 }).waitFor();
    const categories = main.getByRole('region', { name: 'Categories' });
    await categories.getByRole('link', { name: 'TB Search Sub', exact: true }).waitFor();
    await main.getByRole('region', { name: 'Topics', exact: true }).getByRole('link', { name: 'TB Search shown topic' }).waitFor();
    await main.getByRole('region', { name: 'Learning paths' }).getByRole('link', { name: 'TB Search shown path' }).waitFor();
    assert.equal(await main.getByText('TB Search Draft').count() + await main.getByText('TB Search hidden', { exact: false }).count() + await main.getByText('TB Search Empty').count(), 0);
    await check();
    await j.step('The sitemap, from the footer: categories, topics, learning paths and courses', { fullPage: true });
    await p.setViewportSize({ width: 360, height: 740 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than a phone');
    await check();
    await j.step('The sitemap on a phone');
    await categories.getByRole('link', { name: 'TB Search Sub', exact: true }).click();
    await main.getByRole('heading', { name: 'TB Search Sub courses', level: 1 }).waitFor();
    await j.step('A category opened from the sitemap');
  } finally {
    await j.close();
  }
});
