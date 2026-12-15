/**
 * Catalog filters and sorts (FR-DSC-003, suite API-FLT): price, rating, duration and language filters alongside topic,
 * level and search, each option with its count; sorting by relevance, rating, newest, price and title. UI-47 filters
 * and sorts the catalog in Chrome.
 *
 * Every imported course is paid, in English and not rated yet, so for the length of this file two courses get
 * ratings, one is made free and one is marked Hindi; all are put back afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, prisma } from './helpers.mjs';

const RATED_HIGH = 'python-essentials-1'; // 4.7 from 12 ratings
const RATED_MID = 'c-essentials-1'; // 3.6 from 5
const FREE = 'python-file-processing';
const HINDI = 'cpp-essentials-1';
const touched = [RATED_HIGH, RATED_MID, FREE, HINDI];
let saved = [];
let published = [];

const list = async (qs) => {
  const res = await api('GET', `/catalog/courses${qs ? `?${qs}` : ''}`);
  assert.equal(res.status, 200, `${qs}: ${JSON.stringify(res.body).slice(0, 200)}`);
  return res.body;
};
const slugs = (body) => body.courses.map((c) => c.slug);
const counts = (options) => Object.fromEntries(options.map((o) => [o.value, o.count]));
const minutes = (slug) => published.find((c) => c.slug === slug).stats.minutes;

before(async () => {
  await assertStackUp();
  saved = await prisma.course.findMany({
    where: { slug: { in: touched } },
    select: { slug: true, priceMinor: true, ratingAvg: true, ratingCount: true, language: true },
  });
  assert.equal(
    saved.length,
    touched.length,
    'the imported catalog is there (npm run import:courses -w @qademy/db)',
  );
  await prisma.course.update({
    where: { slug: RATED_HIGH },
    data: { ratingAvg: 4.7, ratingCount: 12 },
  });
  await prisma.course.update({
    where: { slug: RATED_MID },
    data: { ratingAvg: 3.6, ratingCount: 5 },
  });
  await prisma.course.update({ where: { slug: FREE }, data: { priceMinor: 0 } });
  await prisma.course.update({ where: { slug: HINDI }, data: { language: 'hi' } });
  published = await prisma.course.findMany({
    where: { status: 'PUBLISHED' },
    select: { slug: true, priceMinor: true, level: true, language: true, stats: true, title: true },
  });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  for (const c of saved) {
    await prisma.course.update({
      where: { slug: c.slug },
      data: {
        priceMinor: c.priceMinor,
        ratingAvg: c.ratingAvg,
        ratingCount: c.ratingCount,
        language: c.language,
      },
    });
  }
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

tc('API-FLT-01', async () => {
  const all = await list('');
  assert.equal(all.total, published.length);
  // Every option's count, with nothing chosen.
  assert.deepEqual(counts(all.facets.price), { free: 1, paid: published.length - 1 });
  assert.deepEqual(counts(all.facets.rating), { 4.5: 1, 4: 1, 3.5: 2, 3: 2 });
  assert.deepEqual(counts(all.facets.language), { en: published.length - 1, hi: 1 });
  assert.equal(all.facets.language[0].value, 'en', 'most courses first');
  const hours = {
    '0-1': [0, 60],
    '1-3': [60, 180],
    '3-6': [180, 360],
    '6-17': [360, 1020],
    '17+': [1020, Infinity],
  };
  for (const [value, [from, to]] of Object.entries(hours)) {
    const expected = published
      .filter((c) => c.stats.minutes >= from && c.stats.minutes < to)
      .map((c) => c.slug)
      .sort();
    assert.equal(counts(all.facets.duration)[value], expected.length, `${value} count`);
    assert.deepEqual(
      slugs(await list(`duration=${encodeURIComponent(value)}`)).sort(),
      expected,
      `duration=${value}`,
    );
  }

  // Each filter keeps what it says.
  assert.deepEqual(slugs(await list('price=free')), [FREE]);
  assert.ok(!slugs(await list('price=paid')).includes(FREE));
  assert.deepEqual(slugs(await list('rating=4.5')), [RATED_HIGH]);
  assert.deepEqual(slugs(await list('rating=3.5')).sort(), [RATED_HIGH, RATED_MID].sort());
  assert.deepEqual(slugs(await list('language=hi')), [HINDI]);
  assert.equal((await list('language=fr')).total, 0);

  // Filters combine with each other and with topic, level and search; counts follow the other filters.
  const pyBeginner = await list('sub=python&level=BEGINNER&price=paid');
  assert.ok(pyBeginner.total > 0);
  for (const c of pyBeginner.courses)
    assert.deepEqual([c.category.slug, c.level, c.priceMinor > 0], ['python', 'BEGINNER', true]);
  assert.equal(
    counts(pyBeginner.facets.price).free,
    published.filter((c) => c.slug === FREE && c.level === 'BEGINNER').length,
    'free count ignores the price filter only',
  );
  const search = await list('q=pyhton&rating=4.5');
  assert.deepEqual(slugs(search), [RATED_HIGH], 'a search with a filter');
  const narrowed = await list('rating=3.5');
  assert.deepEqual(
    counts(narrowed.facets.language),
    { en: 2 },
    'the language counts follow the rating filter',
  );
  assert.deepEqual(
    counts(narrowed.facets.rating),
    { 4.5: 1, 4: 1, 3.5: 2, 3: 2 },
    'the rating counts ignore the rating filter',
  );

  // The course list says each course's language.
  assert.equal(all.courses.find((c) => c.slug === HINDI).language, 'hi');
});

tc('API-FLT-02', async () => {
  // Highest rated: rated courses by their average, then the rest.
  const rated = slugs(await list('sort=rating'));
  assert.deepEqual(rated.slice(0, 2), [RATED_HIGH, RATED_MID]);
  assert.equal(rated.length, published.length);
  // Price: low to high and high to low, free first in the first.
  const low = (await list('sort=price-low')).courses.map((c) => c.priceMinor);
  assert.deepEqual(
    low,
    [...low].sort((a, b) => a - b),
  );
  assert.equal((await list('sort=price-low')).courses[0].slug, FREE);
  const high = (await list('sort=price-high')).courses.map((c) => c.priceMinor);
  assert.deepEqual(
    high,
    [...high].sort((a, b) => b - a),
  );
  // Relevance is a search's best matches first, the same as recommended.
  const relevance = slugs(await list('q=file%20procesing&sort=relevance'));
  assert.equal(relevance[0], FREE);
  assert.deepEqual(relevance, slugs(await list('q=file%20procesing')));
  // Without a search, relevance is the catalog's own order.
  assert.deepEqual(slugs(await list('sort=relevance')), slugs(await list('')));
  // Sorts keep filters.
  const sortedFiltered = await list('sub=c&sort=price-high');
  assert.ok(sortedFiltered.courses.every((c) => c.category.slug === 'c'));

  // Wrong values are refused.
  for (const qs of [
    'price=cheap',
    'rating=5',
    'rating=4.0',
    'duration=2-4',
    'duration=17',
    'language=English',
    'language=en_US',
    'sort=cheapest',
  ]) {
    assert.equal((await api('GET', `/catalog/courses?${qs}`)).status, 400, qs);
  }
});

// ------------------------------------------------------------------------------------------------ browser

tc('UI-47', async () => {
  const j = await journey('UI-47');
  try {
    const { page } = j;
    await j.go('/courses');
    const filters = page.getByRole('complementary', { name: 'Filters' });
    for (const group of ['Rating', 'Duration', 'Level', 'Price', 'Language'])
      await filters.getByRole('heading', { name: group }).waitFor();
    await j.step(
      'The catalog: filters for rating, duration, level, price and language, each choice with its count',
      { fullPage: true },
    );

    await filters.getByRole('link', { name: /4\.5 & up stars/ }).click();
    await page.waitForURL('**/courses?rating=4.5');
    await page.getByText('1 course', { exact: true }).waitFor();
    assert.equal((await page.locator(`main a[href="/courses/${RATED_HIGH}"]`).count()) > 0, true);
    await j.step('Rating 4.5 & up: one course');

    await filters.getByRole('link', { name: 'Any rating' }).click();
    await page.waitForURL(/\/courses$/);
    await filters.getByRole('link', { name: /6–17 hours/ }).click();
    await page.waitForURL('**/courses?duration=6-17');
    await page.getByRole('link', { name: 'Price: low to high' }).click();
    await page.waitForURL(/duration=6-17&sort=price-low|sort=price-low&duration=6-17/);
    const prices = await page
      .locator('main ul li a[href^="/courses/"] p.font-bold')
      .allInnerTexts();
    const amounts = prices.map((p) => (p === 'Free' ? 0 : Number(p.replace(/[^\d]/g, ''))));
    assert.deepEqual(
      amounts,
      [...amounts].sort((a, b) => a - b),
      'cheapest first',
    );
    const cards = await page
      .locator('main ul li a[href^="/courses/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(9)));
    for (const s of cards) assert.ok(minutes(s) >= 360 && minutes(s) < 1020, `${s} is 6–17 hours`);
    await j.step('6–17 hours, sorted by price, low to high');

    // A choice that would leave nothing is shown but can't be picked.
    const free = filters.locator('li', { hasText: 'Free' });
    assert.equal(
      await free.getByRole('link').count(),
      0,
      'Free has no courses of this length, so it is not a link',
    );
    await filters.getByRole('link', { name: 'Clear filters' }).click();
    await page.waitForURL('**/courses?sort=price-low');
    await page.getByText(`${published.length} courses`, { exact: true }).waitFor();
    await j.step('Clear filters: every course again, still sorted by price');
  } catch (err) {
    await j
      .step(
        `FAILED here: ${String(err.message ?? err)
          .split('\n')[0]
          .slice(0, 80)}`,
      )
      .catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
