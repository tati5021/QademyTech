/**
 * Sign-up and log-in with Google, LinkedIn or GitHub (FR-ACC-002): suite API-OAU, and UI-23.
 *
 * Without provider keys (development), each provider is the local test sign-in page, which the tests fill in the way a
 * person would sign in at the provider. Throwaway accounts are named tb-… and deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, prisma, uniqueEmail, waitForMail, WEB } from './helpers.mjs';

/** A browser stand-in: follows nothing by itself, keeps cookies across requests. */
function browserJar() {
  const jar = new Map();
  const req = async (url, init = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, { ...init, redirect: 'manual', headers: { ...init.headers, ...(cookie ? { cookie } : {}) } });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const [k, v] = [pair.slice(0, i), pair.slice(i + 1)];
      if (!v || /expires=Thu, 01 Jan 1970/i.test(c) || /max-age=0/i.test(c)) jar.delete(k);
      else jar.set(k, v);
    }
    return res;
  };
  return { jar, req };
}

/**
 * Sign in at a provider's test page, as a person would: start, fill in the page, come back.
 * Returns where the site sends the browser in the end, and the browser (cookies) for further requests.
 */
async function signInWith(provider, { email, firstName = 'Ada', lastName = 'Lovelace', verified = true, action = 'allow', from = 'login', next, browser = browserJar() } = {}) {
  const q = new URLSearchParams({ from });
  if (next) q.set('next', next);
  const start = await browser.req(`${WEB}/auth/oauth/${provider}/start?${q}`);
  assert.equal(start.status, 302, `start ${provider}`);
  const testPage = new URL(start.headers.get('location'));
  assert.equal(testPage.pathname, '/auth/oauth/test/authorize');
  const form = new URLSearchParams({ provider, state: testPage.searchParams.get('state'), email: email ?? '', firstName, lastName, action });
  if (verified) form.set('verified', '1');
  const back = await browser.req(`${WEB}/auth/oauth/test/authorize`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  assert.equal(back.status, 302, 'the test page sends the browser back');
  const callback = back.headers.get('location');
  assert.ok(callback.startsWith(`${WEB}/auth/oauth/${provider}/callback?`), callback);
  const done = await browser.req(callback);
  assert.equal(done.status, 302, 'the callback redirects');
  return { location: new URL(done.headers.get('location')), browser, callback };
}
const me = (browser) => browser.req(`${API}/auth/me`).then((r) => r.json());
const sessionOf = (browser) => browser.jar.get('qademy_session');

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-OAU-01', async () => {
  const providers = await api('GET', '/auth/oauth/providers');
  assert.equal(providers.status, 200);
  assert.deepEqual(
    providers.body.map((p) => [p.id, p.name]),
    [['google', 'Google'], ['linkedin', 'LinkedIn'], ['github', 'GitHub']],
  );
  for (const p of providers.body) assert.equal(p.mode, 'test', `${p.name}: the test page without keys (development)`);

  const b = browserJar();
  const start = await b.req(`${WEB}/auth/oauth/linkedin/start?from=signup&next=${encodeURIComponent('/courses/x')}`);
  assert.equal(start.status, 302);
  assert.ok(b.jar.get('qademy_oauth'), 'the attempt is tied to this browser by a cookie');
  const to = new URL(start.headers.get('location'));
  assert.equal(to.searchParams.get('redirect_uri'), `${WEB}/auth/oauth/linkedin/callback`, 'providers send people back to the site');
  assert.match(to.searchParams.get('state'), /^[A-Za-z0-9_-]{32}$/, 'a random state');
  const testPage = await b.req(to.toString());
  assert.equal(testPage.status, 200);
  const html = await testPage.text();
  assert.match(html, /Test sign-in with LinkedIn/);
  assert.match(html, /LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET are not set/);

  const nope = await b.req(`${WEB}/auth/oauth/twitter/start`);
  assert.equal(nope.status, 302);
  assert.equal(new URL(nope.headers.get('location')).searchParams.get('oauth_error'), 'NOT_AVAILABLE', 'an unknown provider');
});

tc('API-OAU-02', async () => {
  const email = uniqueEmail('oau-new');
  const first = await signInWith('google', { email, firstName: 'Grace', lastName: 'Hopper', from: 'signup', next: '/courses' });
  assert.equal(first.location.pathname, '/signup/social', 'someone new finishes signing up first');
  assert.equal(await prisma.user.count({ where: { email } }), 0, 'no account yet');
  assert.equal(sessionOf(first.browser), undefined, 'not signed in yet');
  const pending = await first.browser.req(`${API}/auth/oauth/pending`);
  assert.deepEqual(await pending.json(), { provider: 'google', providerName: 'Google', email, firstName: 'Grace', lastName: 'Hopper' });

  const post = (body) => first.browser.req(`${API}/auth/oauth/complete`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const details = { firstName: 'Grace', lastName: 'Hopper', country: 'IN', marketingOptIn: false, termsAccepted: true };
  assert.equal((await post({ ...details, termsAccepted: false })).status, 400, 'the Terms must be accepted');
  assert.equal((await post({ ...details, country: 'India' })).status, 400, 'a country code');
  const created = await post(details);
  assert.equal(created.status, 201);
  const body = await created.json();
  assert.equal(body.next, '/courses', 'back to where they started');
  assert.equal(body.user.email, email);
  assert.equal((await me(first.browser)).user?.email, email, 'signed in');

  const user = await prisma.user.findUnique({ where: { email }, include: { accounts: true } });
  assert.equal(user.name, 'Grace Hopper');
  assert.equal(user.passwordHash, null, 'no password');
  assert.ok(user.emailVerifiedAt && user.termsAcceptedAt, 'email verified by Google; Terms accepted');
  assert.deepEqual(user.accounts.map((a) => a.provider), ['GOOGLE']);
  await waitForMail(email, { subject: 'Welcome to Qademy' });
  assert.equal((await first.browser.req(`${API}/auth/oauth/pending`)).status, 404, 'the finished sign-up is gone');

  // Next time, Google signs straight in.
  const again = await signInWith('google', { email, next: '/courses/python-essentials-1' });
  assert.equal(again.location.toString(), `${WEB}/courses/python-essentials-1`);
  assert.equal((await me(again.browser)).user?.id, user.id);
  // Without a next page: My learning.
  assert.equal((await signInWith('google', { email })).location.pathname, '/my-learning');
});

tc('API-OAU-03', async () => {
  const acct = await createAccount('oau-link');
  // A verified GitHub email that matches: linked, and signed in to the same account.
  const gh = await signInWith('github', { email: acct.email.toUpperCase() });
  assert.equal(gh.location.pathname, '/my-learning');
  assert.equal((await me(gh.browser)).user?.id, acct.user.id, 'the existing account');
  const accounts = await prisma.oAuthAccount.findMany({ where: { userId: acct.user.id } });
  assert.deepEqual(accounts.map((a) => a.provider), ['GITHUB']);
  // The password still works.
  assert.equal((await api('POST', '/auth/login', { body: { email: acct.email, password: acct.password } })).status, 200);

  // An email the provider has not verified is never used to match or create an account.
  const unverified = await signInWith('linkedin', { email: acct.email, verified: false, from: 'signup' });
  assert.equal(unverified.location.pathname, '/signup');
  assert.equal(unverified.location.searchParams.get('oauth_error'), 'NO_VERIFIED_EMAIL');
  assert.equal(sessionOf(unverified.browser), undefined);
  assert.equal(await prisma.oAuthAccount.count({ where: { userId: acct.user.id } }), 1, 'not linked');

  // A suspended account cannot be used.
  await prisma.user.update({ where: { id: acct.user.id }, data: { suspendedAt: new Date() } });
  const suspended = await signInWith('github', { email: acct.email });
  assert.equal(suspended.location.searchParams.get('oauth_error'), 'ACCOUNT_UNAVAILABLE');
  assert.equal(sessionOf(suspended.browser), undefined);
});

tc('API-OAU-04', async () => {
  const email = uniqueEmail('oau-sec');
  // Cancelled at the provider: back to the page it started from.
  const cancelled = await signInWith('google', { email, action: 'cancel', from: 'signup' });
  assert.equal(cancelled.location.pathname, '/signup');
  assert.equal(cancelled.location.searchParams.get('oauth_error'), 'CANCELLED');

  // A callback from another browser (no state cookie) or with a changed state is refused.
  const ok = await signInWith('google', { email });
  const replay = await fetch(ok.callback, { redirect: 'manual' });
  assert.equal(new URL(replay.headers.get('location')).searchParams.get('oauth_error'), 'EXPIRED', 'no cookie');
  const b = browserJar();
  const start = await b.req(`${WEB}/auth/oauth/google/start`);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const changed = await b.req(`${WEB}/auth/oauth/google/callback?state=${state}x&code=abc`);
  assert.equal(new URL(changed.headers.get('location')).searchParams.get('oauth_error'), 'EXPIRED', 'changed state');
  // A made-up code is refused.
  const b2 = browserJar();
  const s2 = new URL((await b2.req(`${WEB}/auth/oauth/google/start`)).headers.get('location')).searchParams.get('state');
  const forged = await b2.req(`${WEB}/auth/oauth/google/callback?state=${s2}&code=${Buffer.from(JSON.stringify({ email: 'x@y.z' })).toString('base64url')}.sig`);
  assert.equal(new URL(forged.headers.get('location')).searchParams.get('oauth_error'), 'FAILED');
  assert.equal(sessionOf(b2), undefined);

  // Only a path on this site is followed afterwards.
  const existing = await createAccount('oau-next');
  const evil = await signInWith('google', { email: existing.email, next: '//evil.example/steal' });
  assert.equal(evil.location.toString(), `${WEB}/my-learning`);

  // Finishing a sign-up needs the signed cookie from the provider step.
  assert.equal((await api('GET', '/auth/oauth/pending')).status, 404);
  const body = { firstName: 'A', lastName: 'B', country: 'IN', marketingOptIn: false, termsAccepted: true };
  const forgedCookie = Buffer.from(JSON.stringify({ provider: 'google', email: 'boss@qademy.test', exp: Date.now() + 1e6 })).toString('base64url') + '.x';
  const res = await fetch(`${API}/auth/oauth/complete`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: `qademy_oauth_signup=${forgedCookie}` }, body: JSON.stringify(body) });
  assert.equal(res.status, 404, 'a made-up sign-up cookie is refused');
  // The test sign-in page sends people back to the site only.
  const sneaky = await fetch(`${WEB}/auth/oauth/test/authorize`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ provider: 'google', state: 's', email, verified: '1', redirect_uri: 'https://evil.example/cb' }),
  });
  assert.ok(sneaky.headers.get('location').startsWith(`${WEB}/auth/oauth/google/callback?`));
});

tc('UI-23', async () => {
  const email = uniqueEmail('oau-ui');
  const j = await journey('UI-23');
  const { page } = j;
  try {
    await j.go('/signup');
    for (const name of ['Google', 'LinkedIn', 'GitHub']) assert.ok(await page.getByRole('link', { name: `Sign up with ${name}` }).isVisible(), name);
    await j.step('Open Sign up: Google, LinkedIn and GitHub buttons below the email form');
    await page.getByRole('link', { name: 'Sign up with LinkedIn' }).click();
    await page.waitForURL('**/auth/oauth/test/authorize**');
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Last name').fill('Lovelace');
    await j.step('Choose LinkedIn: the test sign-in page stands in for LinkedIn (no keys in development)');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL('**/signup/social');
    await settle(page);
    assert.ok(await page.getByText(email).isVisible(), 'the email from LinkedIn');
    assert.equal(await page.getByLabel('First name').inputValue(), 'Ada');
    assert.deepEqual(await page.getByRole('link', { name: 'Privacy Policy', exact: true }).evaluate((a) => [a.getAttribute('href'), a.target]), ['/privacy', '_blank'], 'read without losing the form');
    assert.deepEqual(await page.getByRole('link', { name: 'Terms of Use', exact: true }).evaluate((a) => [a.getAttribute('href'), a.target]), ['/terms', '_blank'], 'read without losing the form');
    await page.getByRole('button', { name: 'Create account' }).click();
    assert.ok(await page.getByText('Agree to the Terms of Use to create your account.').isVisible());
    await j.step('Finish creating the account: name filled in from LinkedIn; the Terms must be accepted');
    await page.getByRole('checkbox', { name: /I agree to the Qademy/ }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('**/my-learning');
    await settle(page);
    await j.step('Create the account: signed in, on My learning');
    await page.context().clearCookies();
    await j.go('/login?oauth_error=CANCELLED');
    assert.ok(await page.getByText('Sign-in was cancelled.').isVisible());
    await page.getByRole('link', { name: 'Continue with LinkedIn' }).click();
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL('**/my-learning');
    await j.step('Log in again with LinkedIn: straight to My learning');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
