/** What search engines are given (NFR-011): the sitemap, robots.txt and structured data (UT-SEO-01 to UT-SEO-03). */
import assert from 'node:assert/strict';
import { breadcrumbJsonLd, courseDescription, courseJsonLd, courseListJsonLd, jsonLdText, robotsText, SITEMAP_MAX_URLS, sitemapEntries, sitemapXml } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const SITE = 'https://qademy.test';
const DAY = '2026-12-20T10:00:00.000Z';
const course = (more = {}) => ({
  slug: 'a-course', title: 'A course', subtitle: 'Learn it.', description: 'Longer words.', level: 'BEGINNER', priceMinor: 49900, currency: 'INR', sale: null,
  ratingAvg: 0, ratingCount: 0, stats: { minutes: 150 }, updatedAt: DAY, thumbnailUrl: null, language: 'en', outcomes: ['Do it'], requirements: [],
  instructorProfile: { name: 'TB Teacher' }, ...more,
});

tc('UT-SEO-01', () => {
  const data = {
    courses: [{ slug: 'a-course', title: 'A course', updatedAt: DAY }],
    categories: [{ slug: 'code', name: 'Code', parent: null, updatedAt: DAY }, { slug: 'python', name: 'Python', parent: 'code', updatedAt: null }],
    topics: [{ slug: 'learn-code', title: 'Learn code', updatedAt: DAY }],
    paths: [{ slug: 'a-path', title: 'A path', updatedAt: DAY }],
  };
  assert.deepEqual(sitemapEntries(data).map((e) => e.path), ['/', '/courses', '/paths', '/business', '/courses?category=code', '/courses?category=code&sub=python', '/topics/learn-code', '/paths/a-path', '/courses/a-course']);
  const xml = sitemapXml(SITE, data);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.includes(`<url><loc>${SITE}/courses?category=code&amp;sub=python</loc></url>`), 'the & is escaped, and no date is made up');
  assert.ok(xml.includes(`<url><loc>${SITE}/courses/a-course</loc><lastmod>${DAY}</lastmod></url>`));
  // No learning paths: their page has nothing to find. Too many courses: the limit of one file.
  assert.ok(!sitemapEntries({ ...data, paths: [] }).some((e) => e.path.startsWith('/paths')));
  const many = Array.from({ length: SITEMAP_MAX_URLS + 5 }, (_, i) => ({ slug: `c-${i}`, title: 'C', updatedAt: null }));
  assert.equal(sitemapEntries({ ...data, courses: many }).length, SITEMAP_MAX_URLS);

  const robots = robotsText(SITE);
  assert.match(robots, /^User-agent: \*\nDisallow: \/admin\n/);
  assert.ok(robots.endsWith(`\nSitemap: ${SITE}/sitemap.xml\n`));
  // Pages in the sitemap aren't refused.
  const refused = [...robots.matchAll(/^Disallow: (.+)$/gm)].map((m) => m[1]);
  for (const e of sitemapEntries(data)) assert.ok(!refused.some((r) => e.path.startsWith(r)), e.path);
  assert.doesNotMatch(robotsText(null), /Sitemap/);
});

tc('UT-SEO-02', () => {
  const ld = courseJsonLd(SITE, course());
  assert.deepEqual([ld['@context'], ld['@type'], ld.name, ld.description, ld.url], ['https://schema.org', 'Course', 'A course', 'Learn it.', `${SITE}/courses/a-course`]);
  assert.equal(ld.provider.name, 'Qademy');
  assert.deepEqual([ld.offers.category, ld.offers.price, ld.offers.priceCurrency], ['Paid', 499, 'INR']);
  assert.deepEqual([ld.hasCourseInstance.courseMode, ld.hasCourseInstance.courseWorkload, ld.hasCourseInstance.instructor.name], ['Online', 'PT2H30M', 'TB Teacher']);
  assert.equal(ld.educationalLevel, 'Beginner');
  // Nothing is claimed that the page doesn't show.
  for (const key of ['aggregateRating', 'image', 'coursePrerequisites']) assert.ok(!(key in ld), key);
  const rated = courseJsonLd(SITE, course({ ratingAvg: 4.4567, ratingCount: 12, thumbnailUrl: '/media/courses/x.jpg', sale: { priceMinor: 39900 }, level: 'ALL_LEVELS' }));
  assert.deepEqual([rated.aggregateRating.ratingValue, rated.aggregateRating.ratingCount, rated.image, rated.offers.price], [4.5, 12, `${SITE}/media/courses/x.jpg`, 399]);
  assert.ok(!('educationalLevel' in rated));
  const free = courseJsonLd(SITE, course({ priceMinor: 0, stats: { minutes: 45 } }));
  assert.deepEqual([free.offers.category, free.offers.price, free.hasCourseInstance.courseWorkload], ['Free', 0, 'PT45M']);
  assert.equal(courseJsonLd(SITE, course({ stats: { minutes: 120 } })).hasCourseInstance.courseWorkload, 'PT2H');
  assert.ok(!('courseWorkload' in courseJsonLd(SITE, course({ stats: null })).hasCourseInstance));
});

tc('UT-SEO-03', () => {
  assert.equal(courseDescription(course({ subtitle: ' ', description: 'Two\n\nlines' })), 'Two lines');
  assert.equal(courseDescription(course({ subtitle: null, description: null })), 'A course, an online course on Qademy.');
  const long = courseDescription(course({ subtitle: 'word '.repeat(200) }));
  assert.ok(long.length <= 300 && long.endsWith('word…'), long);
  assert.ok(courseDescription(course({ subtitle: 'x'.repeat(900) })).length <= 300);
  // Words in a course can't close the script element they are in.
  const text = jsonLdText({ name: '</script><script>alert(1)</script>' });
  assert.ok(!text.includes('<'));
  assert.equal(JSON.parse(text).name, '</script><script>alert(1)</script>');
  assert.deepEqual(breadcrumbJsonLd(SITE, [{ name: 'Courses', path: '/courses' }, { name: 'Code', path: '/courses?category=code' }]).itemListElement.map((x) => [x.position, x.name, x.item]), [[1, 'Courses', `${SITE}/courses`], [2, 'Code', `${SITE}/courses?category=code`]]);
  assert.deepEqual(courseListJsonLd(SITE, ['b', 'a']).itemListElement.map((x) => [x.position, x.url]), [[1, `${SITE}/courses/b`], [2, `${SITE}/courses/a`]]);
});
