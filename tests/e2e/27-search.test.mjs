/**
 * Course search (FR-DSC-002, suite API-SRC): typed searches forgive typos and look through each course's description
 * and syllabus as well as its title, best matches first; without Meilisearch the database search still covers the
 * description and syllabus. UI-46 searches with a typo from the header in Chrome.
 *
 * Uses the imported catalog. The typo tests need Meilisearch (MEILI_HOST, npm run infra:up); without it they are
 * skipped, saying so.
 */
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, prisma } from './helpers.mjs';

const MEILI = process.env.MEILI_HOST?.replace(/\/$/, '');
const meiliUp = MEILI
  ? await fetch(`${MEILI}/health`).then(
      (r) => r.ok,
      () => false,
    )
  : false;
const needsMeili = meiliUp
  ? {}
  : { skip: 'Meilisearch is not running (MEILI_HOST, npm run infra:up)' };

await assertStackUp();
const published = await prisma.course.findMany({
  where: { status: 'PUBLISHED' },
  orderBy: { slug: 'asc' }, // the same samples in every run
  select: {
    id: true,
    slug: true,
    title: true,
    subtitle: true,
    description: true,
    category: { select: { slug: true } },
    sections: { select: { title: true, lectures: { select: { title: true } } } },
  },
});
const python = published.filter((c) => c.category?.slug === 'python').map((c) => c.slug);
const slugs = async (q) => {
  const res = await api('GET', `/catalog/courses?q=${encodeURIComponent(q)}`);
  assert.equal(res.status, 200, q);
  return res.body.courses.map((c) => c.slug);
};

/** A word of 8 letters or more in one course's description and in no title, subtitle, syllabus or other description. */
function descriptionOnlyWord() {
  const words = (s) => (s ?? '').toLowerCase().match(/[a-z]{8,}/g) ?? [];
  const everywhere = new Map();
  for (const c of published) {
    const own = new Set([
      ...words(c.title),
      ...words(c.subtitle),
      ...c.sections.flatMap((s) => [
        ...words(s.title),
        ...s.lectures.flatMap((l) => words(l.title)),
      ]),
    ]);
    for (const w of own) everywhere.set(w, (everywhere.get(w) ?? 0) + 99);
    for (const w of new Set(words(c.description))) everywhere.set(w, (everywhere.get(w) ?? 0) + 1);
  }
  for (const c of published)
    for (const w of new Set(words(c.description)))
      // Not part of a longer word either: "application" rightly finds "applications" too.
      if (everywhere.get(w) === 1 && ![...everywhere.keys()].some((k) => k !== w && k.includes(w))) return { word: w, slug: c.slug };
  return null;
}

/** A page title found in one course's syllabus and in no course's title, subtitle or description. */
function syllabusOnlyTitle() {
  for (const c of published) {
    for (const l of c.sections.flatMap((s) => s.lectures)) {
      const t = l.title.trim();
      if (t.split(/\s+/).length < 3 || t.length > 60 || /[^\p{L}\p{N} ]/u.test(t)) continue;
      const lower = t.toLowerCase();
      const elsewhere = published.some(
        (o) =>
          [o.title, o.subtitle, o.description].some((s) =>
            (s ?? '').toLowerCase().includes(lower),
          ) ||
          (o.id !== c.id &&
            o.sections.some((s) => s.lectures.some((x) => x.title.toLowerCase() === lower))),
      );
      if (!elsewhere) return { title: t, slug: c.slug };
    }
  }
  return null;
}

after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.$disconnect();
});

// ------------------------------------------------------------------------------------------------ API

tc(
  'API-SRC-01',
  async () => {
    // One letter swapped, missing or wrong still finds the course.
    const pyhton = await slugs('pyhton');
    for (const s of python) assert.ok(pyhton.includes(s), `pyhton finds ${s}`);
    assert.ok(python.includes(pyhton[0]), 'a Python course first');
    const js = await slugs('javscript');
    assert.ok(js.length >= 2 && js.every((s) => s.startsWith('javascript-')), `javscript: ${js}`);
    assert.equal((await slugs('file procesing'))[0], 'python-file-processing');
    assert.equal((await slugs('data analytcs'))[0], 'python-for-data-analytics-101');
    // Short words have to be right: one letter off in a word under 5 letters is a different word.
    assert.deepEqual(await slugs('zzzz'), []);
    // A hyphenated word is looked for whole: "zzzz-no-match" doesn't find courses that mention "match".
    assert.deepEqual(await slugs('zzzz-no-match'), []);
    assert.ok(
      (await slugs('object-oriented')).length > 0,
      'a real hyphenated word still finds courses',
    );
    // A search that is a category's name still means that category, and the level filter still applies.
    assert.deepEqual(
      (await slugs('C')).sort(),
      published
        .filter((c) => c.category?.slug === 'c')
        .map((c) => c.slug)
        .sort(),
    );
    const beginner = await api('GET', '/catalog/courses?q=pyhton&level=BEGINNER');
    assert.ok(
      beginner.body.total > 0 && beginner.body.courses.every((c) => c.level === 'BEGINNER'),
    );
  },
  needsMeili,
);

tc(
  'API-SRC-02',
  async () => {
    // Words found only in a course's description, or only in its syllabus, find it.
    const d = descriptionOnlyWord();
    assert.ok(d, 'the catalog has a word only one description uses');
    assert.ok(
      (await slugs(d.word)).includes(d.slug),
      `"${d.word}" finds ${d.slug} by its description`,
    );
    const s = syllabusOnlyTitle();
    assert.ok(s, 'the catalog has a page title only one syllabus uses');
    assert.equal((await slugs(s.title))[0], s.slug, `"${s.title}" finds ${s.slug} by its syllabus`);

    // Title matches rank above description matches, and other sorts still apply to search results.
    const oop = await slugs('oop');
    assert.equal(oop[0], 'advanced-oop-in-python');
    const byTitle = await api('GET', '/catalog/courses?q=pyhton&sort=title');
    const titles = byTitle.body.courses.map((c) => c.title);
    assert.deepEqual(
      titles,
      [...titles].sort((a, b) => a.localeCompare(b)),
    );

    // The index follows the catalog: an unpublished course drops out of search at once, and comes back.
    const target = published.find((c) => c.slug === 'python-file-processing');
    await prisma.course.update({ where: { id: target.id }, data: { status: 'DRAFT' } });
    try {
      assert.ok(!(await slugs('file procesing')).includes(target.slug), 'unpublished: not found');
    } finally {
      await prisma.course.update({ where: { id: target.id }, data: { status: 'PUBLISHED' } });
    }
    assert.equal((await slugs('file procesing'))[0], target.slug, 'published again: found');
  },
  needsMeili,
);

tc('API-SRC-03', async () => {
  // Without Meilisearch the API searches the database: every word somewhere in the title, subtitle, description,
  // category or syllabus, ignoring case, with no typo tolerance.
  const { databaseSearchWhere, courseSearchDocument, searchSelect } =
    await import('../../apps/api/dist/modules/catalog/course-search.js');
  const find = async (q) =>
    (
      await prisma.course.findMany({
        where: { status: 'PUBLISHED', ...databaseSearchWhere(q) },
        select: { slug: true },
      })
    ).map((c) => c.slug);
  const d = descriptionOnlyWord();
  assert.deepEqual(await find(d.word.toUpperCase()), [d.slug], 'by description, any case');
  const s = syllabusOnlyTitle();
  assert.ok((await find(s.title)).includes(s.slug), 'by syllabus');
  assert.ok((await find('Python')).length >= python.length, 'by category');
  assert.deepEqual(await find('pyhton'), [], 'no typo tolerance');
  assert.deepEqual(await find(`${d.word} zzzz`), [], 'every word must match');

  // What the index keeps for a course: title, subtitle, category, outcomes, syllabus, description and instructor.
  const row = await prisma.course.findUniqueOrThrow({
    where: { slug: 'python-file-processing' },
    select: searchSelect,
  });
  const doc = courseSearchDocument(row);
  assert.equal(doc.id, row.id);
  assert.deepEqual(doc.category, ['Programming languages', 'Python']);
  assert.ok(doc.syllabus.length > 0 && doc.description.length > 0 && doc.instructor);
  assert.equal(new Set(doc.syllabus).size, doc.syllabus.length, 'no repeated syllabus lines');
});

tc('API-SRC-04', async () => {
  // Searches are plain text: pattern characters, quotes, injection attempts and markup never break the search or
  // widen it, and a search longer than 100 characters is refused.
  const all = published.map((c) => c.slug).sort();
  const cCourses = published.filter((c) => c.category?.slug === 'c').map((c) => c.slug).sort();
  for (const q of ['\\', '%', '_', 'python\\', 'C\\', '50%', "python' OR '1'='1", 'python" OR title = "x', "'; DROP TABLE \"Course\"; --", '<script>alert(1)</script>', '{"$ne":null}', '🐍 python', '../../etc/passwd']) {
    const found = await slugs(q); // 200, or the helper fails
    assert.ok(found.every((s) => all.includes(s)), `${q}: only published courses`);
  }
  // A pattern character is not a wildcard: "%" is not every course of the first category, nor "_" the one-letter "C".
  for (const q of ['%', '_', '\\']) {
    const found = (await slugs(q)).sort();
    assert.notDeepEqual(found, cCourses, `${q} is not the C category`);
    if (meiliUp) assert.deepEqual(found, all, `${q}: punctuation alone, like an empty search, lists every course`);
  }
  assert.deepEqual((await slugs('C')).sort(), cCourses, 'a category name still means that category');
  assert.deepEqual(await slugs('python" OR title = "x'), [], 'a quoted condition is words to find, not a condition');
  assert.ok((await slugs("python' OR '1'='1")).length < all.length, 'OR does not widen the search');
  assert.equal(await prisma.course.count({ where: { status: 'PUBLISHED' } }), all.length, 'nothing was dropped');

  // The database search, used without Meilisearch, also takes \ % and _ as themselves.
  const { databaseSearchWhere } = await import('../../apps/api/dist/modules/catalog/course-search.js');
  const find = async (q) =>
    (await prisma.course.findMany({ where: { status: 'PUBLISHED', ...databaseSearchWhere(q) }, select: { slug: true } })).map((c) => c.slug);
  const text = (c) => [c.title, c.subtitle, c.description, c.category?.slug, ...c.sections.flatMap((s) => [s.title, ...s.lectures.map((l) => l.title)])].join(' ');
  assert.deepEqual(await find('python%'), [], '"python%" is not "python…"');
  for (const ch of ['%', '_', '\\']) {
    const expected = published.filter((c) => text(c).includes(ch)).map((c) => c.slug).sort();
    assert.deepEqual((await find(ch)).sort(), expected, `${ch} finds only courses that contain it`);
  }

  // At most 100 characters.
  assert.equal((await api('GET', `/catalog/courses?q=${'a'.repeat(100)}`)).status, 200, '100 characters');
  assert.equal((await api('GET', `/catalog/courses?q=${'a'.repeat(101)}`)).status, 400, '101 characters');
});

// ------------------------------------------------------------------------------------------------ browser

tc(
  'UI-46',
  async () => {
    const j = await journey('UI-46');
    try {
      const { page } = j;
      await j.go('/');
      await page.getByPlaceholder('What do you want to learn?').fill('pyhton');
      await j.step('Type "pyhton", with the letters swapped, in the header search');
      await page.getByPlaceholder('What do you want to learn?').press('Enter');
      await page.waitForURL('**/courses?q=pyhton');
      await page.getByRole('heading', { name: 'Results for “pyhton”' }).waitFor();
      const found = await page
        .locator('main a[href^="/courses/"]')
        .evaluateAll((as) => [
          ...new Set(as.map((a) => a.getAttribute('href').slice('/courses/'.length))),
        ]);
      for (const s of python) assert.ok(found.includes(s), `shows ${s}`);
      await j.step('The results show the Python courses');

      await page.getByPlaceholder('What do you want to learn?').fill('data analytcs');
      await page.getByPlaceholder('What do you want to learn?').press('Enter');
      await page.getByRole('heading', { name: 'Results for “data analytcs”' }).waitFor();
      assert.equal(
        (await page.locator('main a[href="/courses/python-for-data-analytics-101"]').count()) > 0,
        true,
      );
      await j.step('"data analytcs" finds Python for Data Analytics');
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
  },
  needsMeili,
);
