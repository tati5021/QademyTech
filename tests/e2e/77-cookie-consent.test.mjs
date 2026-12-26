/**
 * Cookie consent (NFR-005): API-CKC-01, API-CKC-02, UI-146. UI-147 (videos in the course player) is in 18-video-player.
 * The course tb-ckc-course and everyone here are made for the tests and removed afterwards. YouTube is never contacted.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { AFFILIATE_TERMS_VERSION } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const SLUG = 'tb-ckc-course';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0';
let affiliate;
let code;

const send = (path, { method = 'GET', cookie = '', body, type = 'application/json' } = {}) =>
  fetch(WEB + path, { method, redirect: 'manual', headers: { 'user-agent': BROWSER, cookie, ...(body ? { 'content-type': type } : {}) }, body: body && JSON.stringify(body) });
const setCookies = (res) => Object.fromEntries(res.headers.getSetCookie().map((c) => [c.slice(0, c.indexOf('=')), c]));
const choose = (body, cookie) => send('/cookies/choice', { method: 'PUT', body, cookie });
const removeAll = async () => {
  await prisma.course.deleteMany({ where: { slug: SLUG } });
  await prisma.auditLog.deleteMany({ where: { actor: { email: { startsWith: 'tb-ckc-' } } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  affiliate = await createAccount('ckc-partner');
  const res = await api('POST', '/affiliate/join', { session: affiliate.session, body: { acceptTerms: true, termsVersion: AFFILIATE_TERMS_VERSION } });
  assert.equal(res.status, 200);
  code = res.body.affiliate.code;
  await prisma.course.create({
    data: { slug: SLUG, title: 'TB Cookie Course', priceMinor: 50000, status: 'PUBLISHED', publishedAt: new Date(), instructorId: affiliate.user.id, promoVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-CKC-01', async () => {
  // Nothing is set by looking around.
  for (const path of ['/', '/courses', `/courses/${SLUG}`, '/login', '/cookies']) {
    const res = await send(path);
    assert.deepEqual([res.status, res.headers.getSetCookie()], [200, []], path);
    assert.equal((await res.text()).includes('Only necessary'), path !== '/cookies', `the banner on ${path}`);
  }
  for (const [choice, value] of [[{ partners: true, videos: true, statistics: true }, 'v2.partners.videos.statistics'], [{ partners: false, videos: false, statistics: false }, 'v2']]) {
    const res = await choose(choice);
    assert.deepEqual([res.status, await res.json()], [200, choice]);
    const c = setCookies(res);
    assert.match(c.qademy_consent, new RegExp(`^qademy_consent=${value.replaceAll('.', '\\.')}; Max-Age=${180 * 86400};.*SameSite=Lax`));
    assert.ok(!/HttpOnly/i.test(c.qademy_consent), 'the course player reads it');
    assert.ok(!(await (await send('/', { cookie: `qademy_consent=${value}` })).text()).includes('Only necessary'), 'nobody is asked twice');
  }
  assert.ok((await (await send('/', { cookie: 'qademy_consent=v0.partners.videos' })).text()).includes('Only necessary'), 'an older version is asked again');
  for (const bad of [{}, { partners: true }, { partners: true, videos: false }, { partners: 'yes', videos: false, statistics: false }]) assert.equal((await choose(bad)).status, 400);
  // What a page on another site could send without the browser asking Qademy first.
  assert.equal((await send('/cookies/choice', { method: 'PUT', type: 'text/plain', body: { partners: true, videos: true, statistics: true } })).status, 400);
});

tc('API-CKC-02', async () => {
  const follow = (cookie) => send(`/r/${code}/courses/${SLUG}`, { cookie });
  const page = `${WEB}/courses/${SLUG}`;
  // Not chosen yet: no cookie; the click goes with the address and counts once they accept.
  const first = await follow('');
  assert.deepEqual([first.status, first.headers.getSetCookie()], [302, []]);
  const at = new URL(first.headers.get('location'));
  assert.equal(at.origin + at.pathname, page);
  const ref = at.searchParams.get('ref');
  assert.ok(await prisma.affiliateClick.findUnique({ where: { id: ref } }));
  const accepted = setCookies(await choose({ partners: true, videos: false, statistics: false, ref })).qademy_ref;
  assert.match(accepted, new RegExp(`^qademy_ref=${ref};.*HttpOnly`));
  const left = Number(/Max-Age=(\d+)/.exec(accepted)[1]);
  assert.ok(left > 30 * 86400 - 120 && left <= 30 * 86400, 'from when the link was followed');
  assert.equal((await fetch(at)).status, 200);
  // Refused: neither.
  const refused = await follow('qademy_consent=v2.videos');
  assert.deepEqual([refused.headers.get('location'), refused.headers.getSetCookie()], [page, []]);
  assert.match(setCookies(await choose({ partners: false, videos: true, statistics: false, ref }, `qademy_ref=${ref}`)).qademy_ref, /^qademy_ref=;.*Expires=Thu, 01 Jan 1970/, 'and an earlier one is forgotten');
  // Allowed: the cookie at once.
  const allowed = await follow('qademy_consent=v2.partners');
  assert.deepEqual([allowed.headers.get('location'), !!setCookies(allowed).qademy_ref], [page, true]);
  // Made up, too old, or a suspended affiliate's.
  assert.equal(setCookies(await choose({ partners: true, videos: false, statistics: false, ref: 'madeupmadeup' })).qademy_ref, undefined);
  await prisma.affiliateClick.update({ where: { id: ref }, data: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });
  assert.equal(setCookies(await choose({ partners: true, videos: false, statistics: false, ref })).qademy_ref, undefined);
  const fresh = new URL((await follow('')).headers.get('location')).searchParams.get('ref');
  await prisma.affiliate.update({ where: { userId: affiliate.user.id }, data: { suspendedAt: new Date() } });
  assert.equal(setCookies(await choose({ partners: true, videos: false, statistics: false, ref: fresh })).qademy_ref, undefined);
  await prisma.affiliate.update({ where: { userId: affiliate.user.id }, data: { suspendedAt: null } });
});

tc('UI-146', async () => {
  const j = await journey('UI-146', { consent: null });
  const { page, context } = j;
  const outside = [];
  await context.route(/youtube|vimeo/, (r) => (outside.push(r.request().url()), r.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Video</title><p>A video</p></html>' })));
  const cookie = async (name) => (await context.cookies()).find((c) => c.name === name)?.value;
  const accessible = async () => {
    await settle(page);
    const found = await axeViolations(page);
    assert.deepEqual(found, [], describeViolations(found));
  };
  const banner = page.getByRole('region', { name: 'Cookies on Qademy' });
  const main = page.getByRole('main');
  try {
    // By a partner's link, before choosing.
    await j.go(`/r/${code}/courses/${SLUG}`);
    await banner.waitFor();
    await page.waitForFunction(() => location.search === '');
    assert.deepEqual(await context.cookies(), [], 'nothing is kept yet');
    await accessible();
    await j.step('A first visit: the banner asks, and nothing optional is kept');
    // The keyboard meets it straight after the skip link.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Choose cookies');
    await page.setViewportSize({ width: 320, height: 720 });
    await accessible();
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
    assert.ok((await banner.boundingBox()).height < 360, 'it leaves half of a small phone free');
    await j.step('The banner on a small phone');
    await page.setViewportSize({ width: 1280, height: 800 });
    // It takes its own room, so the end of the page can be reached.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const [foot, bar] = [await page.getByRole('contentinfo').boundingBox(), await banner.boundingBox()];
    assert.ok(foot.y + foot.height <= bar.y + 1, 'the footer isn’t covered');
    // Going to another page first doesn't lose the link they came by.
    await banner.getByRole('link', { name: 'Choose cookies' }).click();
    await main.getByRole('heading', { name: 'Cookie settings', level: 1 }).waitFor();
    assert.equal(await banner.count(), 0);
    const partners = main.getByRole('checkbox', { name: 'Partner links' });
    const videos = main.getByRole('checkbox', { name: 'Videos from YouTube and Vimeo' });
    assert.deepEqual([await partners.isChecked(), await videos.isChecked()], [false, false], 'off until allowed');
    assert.ok(await main.getByRole('checkbox', { name: 'Necessary (always on)' }).isDisabled());
    await page.waitForFunction(() => document.title.startsWith('Cookie settings'));
    await accessible();
    await j.step('Cookie settings: the choices, and everything kept on the device', { fullPage: true });
    await partners.check();
    await main.getByRole('button', { name: 'Save choices' }).click();
    await main.getByRole('status').filter({ hasText: 'Your cookie choices are saved on this device.' }).waitFor();
    assert.equal(await cookie('qademy_consent'), 'v2.partners');
    assert.ok(await prisma.affiliateClick.findUnique({ where: { id: (await cookie('qademy_ref')) ?? '' } }), 'the partner’s link counts now');

    // Videos are still off: the promo video asks first.
    await j.go(`/courses/${SLUG}`);
    assert.equal(await banner.count(), 0);
    await main.getByRole('button', { name: 'Watch the promo video of TB Cookie Course' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('This video is on YouTube.', { exact: false }).waitFor();
    assert.deepEqual(outside, []);
    await accessible();
    await j.step('A promo video on YouTube asks before it loads');
    await dialog.getByRole('button', { name: 'Show the video' }).click();
    await dialog.locator('iframe').waitFor();
    await settle(page);
    assert.ok(outside.some((u) => u.startsWith('https://www.youtube-nocookie.com/embed/')));

    // Withdrawing is as easy: from the footer of every page.
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('contentinfo').getByRole('link', { name: 'Cookie settings' }).click();
    await partners.uncheck();
    await main.getByRole('button', { name: 'Save choices' }).click();
    await main.getByRole('status').filter({ hasText: 'saved' }).waitFor();
    assert.deepEqual([await cookie('qademy_consent'), await cookie('qademy_ref')], ['v2', undefined]);
    await j.step('Turned off again from the footer: the partner’s link is forgotten');

    // One click each way in the banner, also on the log-in page.
    for (const [path, name, value] of [['/login', 'Only necessary', 'v2'], ['/', 'Accept all', 'v2.partners.videos.statistics']]) {
      await context.clearCookies();
      await j.go(path);
      await banner.getByRole('button', { name }).click();
      await banner.waitFor({ state: 'detached' });
      assert.equal(await cookie('qademy_consent'), value);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      await j.go(path);
      assert.equal(await banner.count(), 0);
    }
    outside.length = 0;
    await j.go(`/courses/${SLUG}`);
    await main.getByRole('button', { name: 'Watch the promo video of TB Cookie Course' }).click();
    await dialog.locator('iframe').waitFor();
    await j.step('With everything accepted, the promo video starts straight away');
    // A failure says so and keeps asking.
    await context.clearCookies();
    await j.go('/');
    await context.route('**/cookies/choice', (r) => r.abort());
    await banner.getByRole('button', { name: 'Accept all' }).click();
    await banner.getByRole('alert').filter({ hasText: 'We couldn’t save your choice.' }).waitFor();
    assert.deepEqual(j.evidence.consoleErrors, []);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
