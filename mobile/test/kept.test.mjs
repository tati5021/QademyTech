import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// The app's own short paths, as in tsconfig.json; Node runs the TypeScript files itself.
registerHooks({
  resolve(name, context, next) {
    const at = name.startsWith('@shared/') ? join(root, '../packages/shared/src', `${name.slice(8)}.ts`) : name.startsWith('@/') ? join(root, 'src', `${name.slice(2)}.ts`) : null;
    return next(at ? pathToFileURL(at).href : name, context);
  },
});
const k = await import('../src/lib/kept.ts');
const { HINDI } = await import('../src/messages/hi.ts');
const { lessonHtml } = await import('../src/lib/lesson-html.ts');
const { sitePath, SITE } = await import('../src/lib/site.ts');

const DAY = 86_400_000;
const page = (id, extra = {}) => ({ id, title: id, lesson: 'L', seconds: 60, video: true, bytes: 1000, completed: false, ...extra });
const course = { slug: 'c', title: 'C' };

test('kept lectures: added, replaced and removed; a course without any goes', () => {
  let kept = k.addPage(k.readKept(null, 'me'), course, page('a'), 5);
  kept = k.addPage(kept, course, page('b'), 6);
  kept = k.addPage(kept, course, page('a', { bytes: 3000 }), 7);
  assert.deepEqual([kept.courses.length, kept.courses[0].pages.map((p) => p.id), kept.courses[0].checkedAt, k.keptBytes(kept)], [1, ['b', 'a'], 7, 4000]);
  kept = k.removePage(k.removePage(kept, 'c', 'a'), 'c', 'b');
  assert.deepEqual(kept.courses, []);
});

test('kept lectures belong to one person, and a damaged list is an empty one', () => {
  const kept = k.addPage(k.readKept(null, 'me'), course, page('a'), 5);
  assert.deepEqual(k.readKept(JSON.stringify(kept), 'me'), kept);
  for (const [text, who] of [[JSON.stringify(kept), 'you'], ['{"userId":"me"', 'me'], ['null', 'me'], ['{"userId":"me"}', 'me']]) assert.deepEqual(k.readKept(text, who), { userId: who, courses: [], finished: [] });
});

test('kept lectures close 30 days after the last check, and when the clock is set back', () => {
  const c = { ...course, checkedAt: 100 * DAY, pages: [] };
  assert.deepEqual([0, 1, 29.5, 30, 45, -0.5, -2].map((d) => k.daysLeft(c, (100 + d) * DAY)), [30, 29, 1, 0, 0, 30, 0]);
});

test('pages finished offline are reported once, and those finished elsewhere show', () => {
  let kept = k.addPage(k.addPage(k.readKept(null, 'me'), course, page('a'), 5), course, page('b'), 5);
  kept = k.finish(kept, 'c', 'a');
  assert.equal(k.finish(kept, 'c', 'a'), kept, 'twice is once');
  assert.equal(k.finish(kept, 'c', 'none'), kept);
  assert.deepEqual(kept.finished, [{ slug: 'c', pageId: 'a' }]);
  assert.deepEqual(k.reported(kept, 'c', 'a').finished, []);
  assert.deepEqual(k.checked(kept, 'c', new Set(['b']), 9).courses[0].pages.map((p) => p.completed), [true, true], 'a is not undone before it is reported');
});

test('sizes and lengths read well', () => {
  assert.deepEqual([10, 5 * 1_048_576, 1.5 * 1024 * 1_048_576].map(k.sizeText), ['1 KB', '5 MB', '1.5 GB']);
  assert.deepEqual([7, 307, 3723].map(k.clock), ['0:07', '5:07', '1:02:03']);
});

test('only the site’s own pages open inside the app', () => {
  assert.deepEqual(['/learn/x', `${SITE}/learn/x`, SITE, `${SITE}.example.com/x`, 'https://example.com', '//example.com', 'javascript:1', null].map(sitePath), ['/learn/x', '/learn/x', '/', null, null, null, null, null]);
});

test('a lesson’s title can’t bring its own markup, and nothing in a lesson runs', () => {
  const html = lessonHtml('<script>x</script>', '<p>ok</p>', {}, false);
  assert.ok(!html.includes('<script>') && html.includes("default-src 'none'") && html.includes('<p>ok</p>'));
});

test('every text of the app has Hindi, with the same {values}', () => {
  const files = readdirSync(join(root, 'src'), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !f.includes('messages') && !/files(\.web)?\.ts$/.test(f));
  const used = new Set();
  for (const f of files) {
    const text = readFileSync(join(root, 'src', f), 'utf8');
    for (const m of text.matchAll(/\b(?:t|translate|setError|new Error)\(\s*'((?:[^'\\]|\\.)+)'/g)) used.add(m[1]);
    for (const m of text.matchAll(/(?:ApiError\([^']*(?:'[A-Z_]+', )?|: )'([A-Z“][^']* [^']*[.!?])'/g)) used.add(m[1]);
    if (f.endsWith('_layout.tsx')) for (const m of text.matchAll(/\['\w+', '([^']+)'/g)) used.add(m[1]);
  }
  assert.ok(used.size > 60, `${used.size} found`);
  assert.deepEqual([...used].filter((u) => !HINDI[u]), []);
  const values = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  assert.deepEqual(Object.entries(HINDI).filter(([en, hi]) => values(en) !== values(hi)).map(([en]) => en), []);
});
