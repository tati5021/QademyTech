/** Qademy's own pages in Hindi (FR-ADV-008), suite UI-162 to UI-165: choosing it, keeping it, a phone-sized screen, English again, the pages on the way to buying a course, a learner's own pages, and an instructor's with the course builder. */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { assertStackUp, cleanUp, createAccount, prisma, WEB } from './helpers.mjs';

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
  await prisma.$disconnect();
});

tc('UI-162', async () => {
  const j = await journey('UI-162', { consent: null });
  const { page: p } = j;
  const lang = () => p.evaluate(() => document.documentElement.lang);
  const accessible = async (where) => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], `${where}:\n${describeViolations(found)}`);
  };
  try {
    await j.go('/');
    assert.equal(await lang(), 'en');
    const choice = p.getByRole('contentinfo').getByRole('group', { name: 'Site language' });
    assert.equal(await choice.getByRole('button', { name: 'English' }).getAttribute('aria-pressed'), 'true');
    await choice.getByRole('button', { name: 'हिन्दी' }).click();
    await p.getByRole('heading', { name: 'करियर और जीवन के ज़रूरी कौशल सीखें' }).waitFor();
    assert.equal(await lang(), 'hi');
    await p.reload({ waitUntil: 'load' });
    await settle(p);
    assert.equal(await lang(), 'hi', 'kept after a reload');
    assert.match(await p.title(), /ऑनलाइन कोर्स/);
    const header = p.getByRole('banner');
    for (const name of ['एक्सप्लोर', 'लॉग इन', 'साइन अप']) await header.getByRole('link', { name, exact: true }).waitFor();
    await p.getByRole('heading', { name: 'Qademy पर कुकीज़' }).waitFor();
    await j.step('Choose हिन्दी in the footer: the page and the cookie banner are in Hindi, also after a reload', { fullPage: true });
    await accessible('home in Hindi');

    await header.getByRole('link', { name: 'एक्सप्लोर', exact: true }).hover();
    await header.getByRole('link', { name: 'IT और सॉफ़्टवेयर' }).waitFor();
    await j.step('The Explore menu in Hindi');
    await p.mouse.move(5, 700);

    await p.setViewportSize({ width: 320, height: 760 });
    await settle(p);
    const by = await p.evaluate(() => { window.scrollTo(400, 0); const x = window.scrollX; window.scrollTo(0, 0); return x; });
    assert.equal(by, 0, 'nothing scrolls sideways at 320 px');
    await j.step('On a screen 320 px wide');
    await p.setViewportSize({ width: 1366, height: 860 });

    await j.go('/course-languages');
    await p.getByRole('heading', { name: 'भाषाएँ', level: 1 }).waitFor();
    await accessible('Languages in Hindi');
    await p.getByRole('main').getByRole('group', { name: 'साइट की भाषा' }).getByRole('button', { name: 'English' }).click();
    await p.getByRole('heading', { name: 'Languages', level: 1 }).waitFor();
    assert.equal(await lang(), 'en');
    await j.step('Languages, where English is chosen again');
  } finally {
    await j.close();
  }
});

tc('UI-163', async () => {
  const j = await journey('UI-163');
  const { page: p } = j;
  try {
    await j.context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    for (const [path, heading] of [
      ['/courses', 'सभी कोर्स'], ['/courses/c-essentials-1', 'C Essentials 1'], ['/login', 'Qademy में लॉग इन करें'], ['/signup', 'अपना Qademy खाता बनाएँ'],
      ['/cart', 'कार्ट'], ['/subscribe', 'Qademy सदस्यता'], ['/paths', 'लर्निंग पाथ'], ['/cookies', 'कुकी सेटिंग'], ['/forgot-password', 'पासवर्ड भूल गए?'],
    ]) {
      await p.setViewportSize({ width: 1366, height: 860 });
      await j.go(path);
      await p.getByRole('heading', { name: heading, level: 1 }).waitFor();
      assert.equal(await p.evaluate(() => document.documentElement.lang), 'hi', path);
      await j.step(`${path} in Hindi`, { fullPage: true });
      const found = await axeViolations(p);
      assert.deepEqual(found, [], `${path}:\n${describeViolations(found)}`);
      await p.setViewportSize({ width: 320, height: 760 });
      await settle(p);
      assert.equal(await p.evaluate(() => { window.scrollTo(400, 0); return window.scrollX; }), 0, `${path} scrolls sideways at 320 px`);
    }
    await p.setViewportSize({ width: 1366, height: 860 });
    await j.go('/signup');
    await p.getByRole('textbox', { name: 'ईमेल' }).fill('not-an-email');
    await p.getByRole('button', { name: 'इस ईमेल के साथ आगे बढ़ें' }).click();
    await p.getByText('name@example.com जैसा ईमेल पता डालें।').waitFor();
    await j.step('A wrong email on sign-up is explained in Hindi');
  } finally {
    await j.close();
  }
});

tc('UI-164', async () => {
  const me = await createAccount('hindi');
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: 'c-essentials-1' }, select: { id: true } });
  await prisma.enrollment.create({ data: { userId: me.user.id, courseId: course.id } });
  const j = await journey('UI-164', { session: me.session });
  const { page: p } = j;
  p.setDefaultTimeout(8000);
  try {
    await j.context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    for (const [path, heading] of [
      ['/my-learning', 'मेरी पढ़ाई'], ['/account', 'खाता'], ['/notifications', 'सूचनाएँ'], ['/achievements', 'उपलब्धियाँ'], ['/purchases', 'खरीदारी'], ['/courses/c-essentials-1/study-groups', 'अध्ययन समूह'],
    ]) {
      await p.setViewportSize({ width: 1366, height: 860 });
      await j.go(path);
      await p.getByRole('heading', { name: heading, level: 1 }).waitFor();
      if (path === '/achievements') await p.getByRole('heading', { name: 'पहले कदम' }).waitFor();
      await j.step(`${path} in Hindi`, { fullPage: true });
      const found = await axeViolations(p);
      assert.deepEqual(found, [], `${path}:\n${describeViolations(found)}`);
      await p.setViewportSize({ width: 320, height: 760 });
      await settle(p);
      assert.equal(await p.evaluate(() => { window.scrollTo(400, 0); return window.scrollX; }), 0, `${path} scrolls sideways at 320 px`);
    }
    await p.setViewportSize({ width: 1366, height: 860 });
    // The notification choices: nothing in English, and each channel named for what it is.
    await j.go('/account');
    const choices = p.locator('tr[data-topic]');
    for (const text of await choices.locator('th span').allTextContents()) assert.match(text, /[\u0900-\u097F]/, text);
    await choices.first().getByRole('checkbox').last().click();
    await p.getByText(/^सहेजा गया। .* अब फ़ोन ऐप पर नहीं आएगा।$/).waitFor();
    await j.go('/learn/c-essentials-1');
    await p.getByRole('button', { name: 'नोट्स' }).click();
    await p.getByText('इस पेज पर अभी कोई नोट नहीं।').waitFor();
    await j.step('The course player with its notes in Hindi');
    await j.context.clearCookies({ name: 'qademy_session' });
    await j.go('/login');
    await p.getByRole('textbox', { name: 'ईमेल' }).fill(me.email);
    await p.getByRole('button', { name: 'जारी रखें', exact: true }).click();
    await p.getByLabel('पासवर्ड', { exact: true }).fill('Wrong@pass1');
    await p.getByRole('button', { name: 'लॉग इन', exact: true }).click();
    await p.getByText('ईमेल या पासवर्ड गलत है।').waitFor();
    await j.step('The server’s error on a wrong password is in Hindi');
  } finally {
    await j.close();
  }
});

tc('UI-165', async () => {
  const me = await createAccount('hinditeacher');
  await prisma.user.update({ where: { id: me.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  const j = await journey('UI-165', { session: me.session });
  const { page: p } = j;
  p.setDefaultTimeout(8000);
  const check = async (where) => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], `${where}:\n${describeViolations(found)}`);
    await p.setViewportSize({ width: 320, height: 760 });
    await settle(p);
    assert.equal(await p.evaluate(() => { window.scrollTo(400, 0); return window.scrollX; }), 0, `${where} scrolls sideways at 320 px`);
    await p.setViewportSize({ width: 1366, height: 860 });
  };
  try {
    await j.context.addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    for (const [path, heading] of [
      ['/instructor/dashboard', 'डैशबोर्ड'], ['/instructor/analytics', 'एनालिटिक्स'], ['/instructor/earnings', 'कमाई'], ['/instructor/payout', 'भुगतान जानकारी'], ['/instructor/verification', 'पहचान और टैक्स जानकारी'],
      ['/instructor/questions', 'सवाल-जवाब'], ['/instructor/submissions', 'असाइनमेंट'], ['/instructor/reviews', 'समीक्षाएँ'], ['/instructor/coupons', 'कूपन'], ['/instructor/announcements', 'घोषणाएँ'],
      ['/business/buy', 'अपनी टीम के लिए सीटें खरीदें'], ['/affiliate', 'एफ़िलिएट प्रोग्राम'], ['/instructor', 'मेरे कोर्स'],
    ]) {
      await j.go(path);
      await p.getByRole('heading', { name: heading, level: 1 }).waitFor();
      await j.step(`${path} in Hindi`, { fullPage: true });
      await check(path);
    }
    await p.getByLabel('कोर्स का शीर्षक').fill('Hindi builder test');
    await p.getByRole('button', { name: 'नया कोर्स' }).click();
    await p.waitForURL(/\/instructor\/courses\//);
    await settle(p);
    await p.getByText(/^भेजने से पहले: \d+ काम बाकी$/).click();
    await p.getByText('उपशीर्षक जोड़ें: कोर्स कार्ड पर दिखने वाला एक वाक्य।').waitFor();
    await j.step('The course builder in Hindi, with what is left to finish', { fullPage: true });
    await check('the course builder');
  } finally {
    await j.close();
    await prisma.courseDraft.deleteMany({ where: { title: 'Hindi builder test' } });
  }
});
