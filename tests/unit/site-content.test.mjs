/** Banners and landing pages (FR-ADM-010): suite UT-STC. */
import assert from 'node:assert/strict';
import { bannerProblem, cleanBanner, cleanLandingPage, isSitePath, landingAddress, landingAddressProblem, landingBlocks, landingPageProblem } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const banner = { title: 'Learn', body: 'Some words.', buttonLabel: 'Go', link: '/courses', art: 'learn', visible: true };
const page = { heading: 'Learn Python', seoTitle: 'Python courses', seoDescription: 'Learn Python.', body: '', category: null, courses: [], published: false };

tc('UT-STC-01', () => {
  for (const good of ['/', '/courses', '/courses?category=ai&sort=newest', '/topics/learn-python#start']) assert.ok(isSitePath(good), good);
  for (const bad of ['', 'courses', '//evil.example', '/\\evil.example', '/a\\b', 'https://evil.example', 'javascript:alert(1)', '/a b', '/\t/evil.example', '/a\nb']) assert.ok(!isSitePath(bad), JSON.stringify(bad));
  assert.equal(bannerProblem(banner), null);
  assert.deepEqual(cleanBanner({ ...banner, title: '  Learn \n more ', link: ' /courses ' }), { ...banner, title: 'Learn more' });
  assert.equal(bannerProblem(cleanBanner({ ...banner, title: '   ' })), 'Give the title.');
  assert.equal(bannerProblem({ ...banner, title: 'x'.repeat(80) }), null);
  assert.match(bannerProblem({ ...banner, title: 'x'.repeat(81) }), /at most 80 characters/);
  assert.match(bannerProblem({ ...banner, body: 'x'.repeat(241) }), /at most 240 characters/);
  assert.match(bannerProblem({ ...banner, link: 'https://evil.example' }), /starting with \//);
  assert.match(bannerProblem({ ...banner, art: 'cat' }), /pictures/);
});

tc('UT-STC-02', () => {
  assert.equal(landingAddress('  Learn Python in 2027! '), 'learn-python-in-2027');
  assert.equal(landingAddress('Café & Crème'), 'cafe-creme');
  assert.equal(landingAddress('हिन्दी'), '');
  assert.equal(landingAddressProblem(landingAddress(`${'x'.repeat(79)} y`)), null, 'cut without a hyphen at the end');
  assert.equal(landingAddressProblem('learn-python'), null);
  for (const bad of ['', 'Learn', 'a--b', '-a', 'a-', 'a/b', '../x', 'x'.repeat(81)]) assert.ok(landingAddressProblem(bad), bad);
  // Unpublished with nothing to list is fine; published needs a category or courses.
  assert.equal(landingPageProblem(page), null);
  assert.match(landingPageProblem({ ...page, published: true }), /category or some courses/);
  assert.equal(landingPageProblem({ ...page, published: true, category: 'python' }), null);
  assert.equal(landingPageProblem({ ...page, published: true, courses: ['a'] }), null);
  assert.match(landingPageProblem({ ...page, seoTitle: 'x'.repeat(71) }), /at most 70/);
  assert.match(landingPageProblem({ ...page, seoDescription: '' }), /description for search engines/);
  assert.match(landingPageProblem({ ...page, body: 'x'.repeat(10_001) }), /10,000/);
  assert.match(landingPageProblem({ ...page, courses: Array.from({ length: 25 }, (_, i) => `c${i}`) }), /at most 24/);
  assert.deepEqual(cleanLandingPage({ ...page, category: '', courses: ['a', 'b', 'a'] }).courses, ['a', 'b']);
  assert.equal(cleanLandingPage({ ...page, category: '' }).category, null);
  assert.deepEqual(landingBlocks('One\nline\r\n\r\nTwo <b>x</b>\n## Why\nThree\n\n\n##no'), [
    { kind: 'paragraph', text: 'One line' },
    { kind: 'paragraph', text: 'Two <b>x</b>' },
    { kind: 'heading', text: 'Why' },
    { kind: 'paragraph', text: 'Three' },
    { kind: 'paragraph', text: '##no' },
  ]);
  assert.deepEqual(landingBlocks(' \n '), []);
});
