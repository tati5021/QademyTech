import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { api, assertStackUp, cleanUp, createAccount, makeFree, page, prisma } from './helpers.mjs';

let account; // signed-in visitor for the pages that need a session
const FREE = 'c-essentials-1'; // made free while this file runs
let restorePrices;

before(async () => {
  await assertStackUp();
  account = await createAccount('web');
  restorePrices = await makeFree([FREE]);
});
after(async () => {
  await restorePrices?.();
  await cleanUp();
  await prisma.$disconnect();
});

/** Visible text of the HTML: React's <!-- --> text markers and tags removed, apostrophe and ampersand entities decoded. */
const textOf = (html) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

/** Headings (h1 to h3) in the server-rendered HTML. */
const headings = (html) => [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g)].map((m) => textOf(m[1]).trim());

tc('WEB-01', async () => {
  const { status, html } = await page('/');
  assert.equal(status, 200);
  const hs = headings(html);
  for (const expected of ['Learn skills that move you forward', 'Trending courses', 'Popular skills']) {
    assert.ok(hs.includes(expected), `"${expected}" is rendered on the server (found: ${hs.slice(0, 6).join(' | ')} …)`);
  }
});

tc('WEB-02', async () => {
  const visitor = await page('/');
  assert.match(visitor.html, /href="\/login"/);
  assert.match(visitor.html, /href="\/signup"/);

  const member = await page('/', { session: account.session });
  assert.equal(member.status, 200);
  assert.ok(textOf(member.html).includes(account.user.initials), 'initials in the account menu');
  assert.ok(textOf(member.html).includes(account.user.name), 'name in the account menu');
  assert.doesNotMatch(member.html, /href="\/login"/, 'no Log in link once signed in');
});

tc('WEB-03', async () => {
  const pages = {
    '/signup': 'Create your Qademy account',
    '/login': 'Log in to Qademy',
    '/forgot-password': 'Forgot your password?',
  };
  for (const [path, heading] of Object.entries(pages)) {
    const { status, html } = await page(path);
    assert.equal(status, 200, path);
    assert.ok(headings(html).includes(heading), `${path} has the heading "${heading}"`);
    assert.match(html, /<input[^>]*type="email"/, `${path} has an email field`);
  }
});

tc('WEB-04', async () => {
  const { status, html } = await page('/reset-password?token=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG');
  assert.equal(status, 200);
  assert.match(html, /<meta name="referrer" content="no-referrer"\/?>/);
  assert.ok(headings(html).includes('Choose a new password'));
});

tc('WEB-05', async () => {
  const { status, location } = await page('/my-learning');
  assert.equal(status, 307);
  assert.equal(new URL(location, 'http://x').pathname + new URL(location, 'http://x').search, '/login?next=/my-learning');
});

tc('WEB-06', async () => {
  const first = account.user.name.split(' ')[0];
  // A new account has no courses yet, so it is not welcomed "back".
  const before = await page('/my-learning', { session: account.session });
  assert.equal(before.status, 200);
  assert.ok(textOf(before.html).includes(`Welcome, ${first}.`));
  assert.ok(!textOf(before.html).includes('Welcome back'));
  // Once enrolled, it is (clean-up deletes the enrolment and fixes the course's learner count).
  const enrol = await api('POST', '/learning/enrollments', { session: account.session, body: { slug: FREE } });
  assert.ok([200, 201].includes(enrol.status), `enrol: ${enrol.status}`);
  const after = await page('/my-learning', { session: account.session });
  assert.ok(textOf(after.html).includes(`Welcome back, ${first}.`));
});

tc('WEB-07', async () => {
  for (const path of ['/login', '/signup']) {
    const { status, location } = await page(path, { session: account.session });
    assert.equal(status, 307, path);
    assert.equal(new URL(location, 'http://x').pathname, '/my-learning', path);
  }
});

/** Inputs a person can see, and whether each has a name for screen readers. */
function unlabelledInputs(html) {
  const ids = new Set([...html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]));
  const missing = [];
  let depth = 0; // inside a <label> … </label>
  for (const m of html.matchAll(/<label\b[^>]*>|<\/label>|<input\b[^>]*>/g)) {
    const tag = m[0];
    if (tag.startsWith('<label')) depth += 1;
    else if (tag === '</label>') depth = Math.max(0, depth - 1);
    else {
      if (/\stype="hidden"/.test(tag) || /\shidden(=|\s|\/|>)/.test(tag)) continue;
      const id = /\sid="([^"]+)"/.exec(tag)?.[1];
      const named = depth > 0 || /\saria-label(ledby)?="[^"]+"/.test(tag) || (id && ids.has(id));
      if (!named) missing.push(tag.slice(0, 80));
    }
  }
  return missing;
}

tc('WEB-08', async () => {
  for (const path of ['/', '/login', '/signup', '/forgot-password']) {
    const { html } = await page(path);
    assert.match(html, /<html[^>]*\slang="en"/, `${path} declares lang="en"`);
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim();
    assert.ok(title, `${path} has a title`);
    assert.deepEqual(unlabelledInputs(html), [], `${path}: every visible input has a name`);
  }
});
