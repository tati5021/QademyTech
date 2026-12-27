/**
 * "Payments are not refunded" beside every button that takes a payment: UI-196. A throwaway course, its instructor, a
 * learner and a company; nothing is paid. The subscription settings are put back afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, DESKTOP, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

const SLUG = 'tb-nrf-course';
let settingsBefore;
const removeAll = async () => {
  await prisma.enrollment.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.course.deleteMany({ where: { slug: SLUG } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  settingsBefore = await prisma.subscriptionSettings.findUnique({ where: { id: 'subscriptions' } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await prisma.subscriptionSettings.deleteMany();
  if (settingsBefore) await prisma.subscriptionSettings.create({ data: settingsBefore });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('UI-196', async (t) => {
  if (!(await api('GET', '/payments/config')).body.gateway) return t.skip('No payments are set up');
  const [teacher, buyer] = [await createAccount('nrf-teacher'), await createAccount('nrf-buyer')];
  await prisma.course.create({
    data: {
      slug: SLUG, title: 'TB No refunds', priceMinor: 118000, status: 'PUBLISHED', publishedAt: new Date(), instructorId: teacher.user.id, inSubscription: true,
      sections: { create: [{ title: 'Basics', position: 0, lectures: { create: [{ title: 'Page 1', type: 'ARTICLE', position: 0, sourceKey: `${SLUG}/p1`, isFreePreview: true }] } }] },
    },
  });
  const rules = { open: true, monthlyMinor: 59000, annualMinor: 590000, poolPct: 50 };
  await prisma.subscriptionSettings.upsert({ where: { id: 'subscriptions' }, create: { id: 'subscriptions', ...rules }, update: rules });
  assert.ok((await api('PUT', '/business/company', { session: buyer.session, body: { name: 'TB No Refunds Ltd' } })).status < 300);
  // The player needs a course with lessons: a real one, only looked at.
  const real = await prisma.course.findFirstOrThrow({ where: { status: 'PUBLISHED', priceMinor: { gt: 0 }, slug: { not: { startsWith: 'tb-' } }, sections: { some: { lectures: { some: { isFreePreview: true } } } } }, orderBy: { slug: 'asc' } });
  const j = await journey('UI-196', { session: buyer.session });
  const { page: p, context } = j;
  const places = [
    ['the course page', `/courses/${SLUG}`, /^Buy for ₹1,180/],
    ['the player', `/learn/${real.slug}`, /^Buy for/],
    ['the cart', `/cart?add=${SLUG}`, 'Buy 1 course'],
    ['a gift', `/courses/${SLUG}/gift`, /^Buy the gift/],
    ['company seats', `/business/buy?course=${SLUG}`, /^Buy .* seats? for/],
    ['the subscription', '/subscribe', 'Subscribe for a month'],
  ];
  const fits = async (what) => assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `${what} overflows`);
  try {
    for (const [what, path, name] of places) {
      await p.setViewportSize(DESKTOP);
      await j.go(path);
      const button = p.getByRole('button', { name }).first();
      await button.waitFor();
      const note = await button.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.innerText ?? '');
      assert.ok(note.replace(/\s+/g, ' ').includes('Payments are not refunded. See the Terms of Use.'), `${what}: “${note}”`);
      const link = p.getByRole('link', { name: 'Terms of Use', exact: true }).first();
      assert.deepEqual(await link.evaluate((a) => [a.getAttribute('href'), a.target]), ['/terms#refunds', '_blank'], what);
      const found = await axeViolations(p);
      assert.deepEqual(found, [], `${what}: ${describeViolations(found)}`);
      await j.step(`Beside the button in ${what}`);
      await p.setViewportSize({ width: 360, height: 760 });
      await settle(p);
      assert.ok(await link.isVisible(), `${what} on a phone`);
      const box = await button.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 361, `${what}: the button is cut off on a phone`);
      await fits(what);
      await link.scrollIntoViewIfNeeded();
      await j.step(`The same on a phone: ${what}`);
    }
    const [terms] = await Promise.all([context.waitForEvent('page'), p.getByRole('link', { name: 'Terms of Use', exact: true }).first().click()]);
    await terms.getByRole('heading', { name: /No refunds$/ }).waitFor();
    await terms.close();
    await context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    await j.go(`/courses/${SLUG}`);
    await p.getByText('भुगतान वापस नहीं किया जाता।').waitFor();
    assert.deepEqual(j.evidence.consoleErrors, []);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}, { timeout: 180_000 });
