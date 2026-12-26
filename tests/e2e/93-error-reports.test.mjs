/**
 * Error reports (NFR-016) (API-ERR-01, UI-183, UI-184).
 *
 * The browser's reports are kept from going out, and read here: nothing reaches GlitchTip, which needn't be running.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { API, WEB, assertStackUp } from './helpers.mjs';

before(assertStackUp);
after(async () => {
  await closeBrowser();
  saveEvidence();
});

const send = (url, body, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

tc('API-ERR-01', async () => {
  // Without a message or a stack there is nothing to pass on, so the test leaves no reports behind.
  for (const body of ['{}', '[]', '{"app":"website"}', '{"app":"elsewhere","message":"x"}']) {
    const res = await send(`${WEB}/client-errors`, body, { origin: WEB });
    assert.deepEqual([res.status, await res.text()], [204, ''], body);
  }
  assert.equal((await send(`${API}/client-errors`, '{"app":"mobile"}')).status, 204, 'the mobile app, which has no origin');
  assert.equal((await send(`${API}/client-errors`, '{"app":"website"}', { origin: 'https://example.com' })).status, 403);
  assert.equal((await send(`${API}/client-errors`, '{not json')).status, 400);
  assert.equal((await fetch(`${API}/client-errors`)).status, 404, 'nothing to read here');
});

/** A journey whose reports are caught, with what is wrong on purpose left out of its console errors. */
const run = async (id, options, fn) => {
  const j = await journey(id, options);
  const reports = [];
  await j.page.route('**/client-errors', async (route) => {
    reports.push({ body: route.request().postDataJSON(), headers: await route.request().allHeaders() });
    await route.fulfill({ status: 204 });
  });
  try {
    await fn(j, j.page, reports);
  } catch (err) {
    await j.step('FAILED here').catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
};
const until = async (what, check) => {
  for (let i = 0; i < 50; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
};

tc('UI-183', () =>
  run('UI-183', {}, async (j, p, reports) => {
    await j.go('/courses?q=python');
    const fail = (text, stack) =>
      p.evaluate(
        ([m, s]) =>
          setTimeout(() => {
            const e = new TypeError(m);
            if (s) e.stack = s;
            throw e;
          }),
        [text, stack],
      );
    await fail('No name for asha@example.com');
    await until('the error is reported', () => reports.length === 1);
    await fail('No name for asha@example.com');
    await fail('Not ours', 'TypeError: Not ours\n    at x (chrome-extension://abcdef/content.js:1:1)');
    await p.evaluate(() => void Promise.reject(new Error('Nobody waited for this')));
    await until('a promise nobody waited for is reported', () => reports.length === 2);
    await p.waitForTimeout(300);
    assert.equal(reports.length, 2, 'each problem once, and none of an extension');
    const [{ body, headers }] = reports;
    assert.deepEqual([body.app, body.name, body.message, body.page], ['website', 'TypeError', 'No name for [email]', '/courses']);
    assert.ok(body.stack.includes('at '), 'where in the code');
    assert.doesNotMatch(JSON.stringify(reports.map((r) => r.body)), /asha|q=python/);
    assert.equal(headers.cookie, undefined, 'no cookies');
    await p.getByRole('heading', { level: 1 }).waitFor();
    await j.step('The page goes on working');
  }),
);

tc('UI-184', () =>
  run('UI-184', {}, async (j, p, reports) => {
    // The page's header fails as soon as it is on the screen, until the switch is turned.
    await p.addInitScript(() => {
      const add = window.addEventListener;
      window.addEventListener = function (type, ...rest) {
        if (type === 'qademy-theme' && !window.repaired) throw new Error('Broken on purpose for asha@example.com');
        return add.call(this, type, ...rest);
      };
    });
    const accessible = async () => {
      const found = await axeViolations(p, { exclude: ['nextjs-portal'] });
      assert.deepEqual(found, [], describeViolations(found));
    };
    await j.go('/courses');
    await p.getByRole('heading', { name: 'Something went wrong', level: 1 }).waitFor();
    await until('the error is reported', () => reports.length > 0);
    assert.equal(reports[0].body.message, 'Broken on purpose for [email]');
    await accessible();
    await j.step('The page says so');
    await p.evaluate(() => (window.repaired = true));
    await p.getByRole('button', { name: 'Try again' }).click();
    await p.getByRole('contentinfo').waitFor();
    await j.step('Trying again brings the page back');

    await p.context().addCookies([{ name: 'qademy_language', value: 'hi', url: WEB }]);
    await p.setViewportSize({ width: 320, height: 700 });
    await j.go('/courses');
    await p.getByRole('heading', { name: 'कुछ गड़बड़ हो गई', level: 1 }).waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing scrolls sideways');
    await accessible();
    await j.step('In Hindi, on a phone');
  }),
);
