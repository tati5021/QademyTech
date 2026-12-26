/**
 * Helpers for the end-to-end tests: HTTP calls to the API and web app, the Mailpit inbox, the database (for
 * checks the API does not expose and for moving timestamps instead of waiting), and test data set-up and clean-up.
 *
 * Needs the local stack: npm run infra:up, npm run dev, and DATABASE_URL in .env (the runner loads it).
 * Accounts the tests create use emails starting with "tb-" on qademy.test, and are deleted afterwards.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '@qademy/db';
import { TEST_LEARNER } from '@qademy/db/dist/test-fixtures.js';
import { SESSION_COOKIE } from '@qademy/shared';
import { REVIEW_ITEMS } from '@qademy/shared';

export { prisma, TEST_LEARNER };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const API = (process.env.TEST_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
export const WEB = (process.env.TEST_WEB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
export const MAILPIT = (process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025').replace(/\/$/, '');

/** Prefix of every email address the test bed creates. */
export const TEST_PREFIX = 'tb-';
const runId = Date.now().toString(36);

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
/** A quality checklist with every point OK, as approving a course needs (FR-ADM-004). */
export const ALL_OK = Object.fromEntries(REVIEW_ITEMS.map((i) => [i.key, { result: 'ok' }]));
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A fresh address for one test, e.g. tb-signup-lx3k2a-9f1c@qademy.test. */
export const uniqueEmail = (tag) => `${TEST_PREFIX}${tag}-${runId}-${randomBytes(2).toString('hex')}@qademy.test`;

/** A random password that meets every rule (11 characters), made fresh for each account. */
export const newPassword = () => `Tb#${randomBytes(3).toString('hex')}x9`;

// ------------------------------------------------------------------------------------------- HTTP

function parseSessionCookie(setCookies) {
  const raw = setCookies.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!raw) return undefined;
  const [pair, ...attrs] = raw.split(';').map((s) => s.trim());
  const attributes = Object.fromEntries(
    attrs.map((a) => {
      const eq = a.indexOf('=');
      return eq < 0 ? [a.toLowerCase(), true] : [a.slice(0, eq).toLowerCase(), a.slice(eq + 1)];
    }),
  );
  return { value: decodeURIComponent(pair.slice(SESSION_COOKIE.length + 1)), attributes, raw };
}

/**
 * Call the API. Returns status, parsed body, the session cookie if one was set, and the time taken.
 * @param {string} method
 * @param {string} path  e.g. /auth/login
 * @param {{ body?: unknown, session?: string, cookies?: Record<string, string> }} [options] session: a session token to
 *   send as the cookie; cookies: other cookies to send (such as the two-step sign-in cookie)
 */
export async function api(method, path, { body, session, cookies = {}, headers: sent = {}, base = API } = {}) {
  const headers = { ...sent };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const jar = { ...(session ? { [SESSION_COOKIE]: session } : {}), ...cookies };
  if (Object.keys(jar).length) headers.cookie = Object.entries(jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  let t0;
  let res;
  for (const until = Date.now() + 30_000; ; await sleep(500)) {
    t0 = performance.now();
    try {
      res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      break;
    } catch (err) {
      // On Windows the dev server's file watcher sometimes restarts the API though nothing changed. A refused connection
      // never reached it, so the request is safe to send again. After a crash the API stays down, and this still fails.
      if (err.cause?.code !== 'ECONNREFUSED' || Date.now() > until) throw err;
    }
  }
  const text = await res.text();
  const ms = performance.now() - t0;
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  const setCookies = res.headers.getSetCookie();
  return { status: res.status, body: json, setCookies, session: parseSessionCookie(setCookies), ms };
}

/**
 * Fetch a web page without following redirects. `main` is the page's own content (its <main> element), without the
 * header, whose Explore menu carries every published course's title in the page's data.
 */
export async function page(path, { session } = {}) {
  const res = await fetch(WEB + path, {
    redirect: 'manual',
    headers: session ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(session)}` } : {},
  });
  const html = await res.text();
  const main = /<main[\s>][\s\S]*<\/main>/.exec(html)?.[0] ?? '';
  return { status: res.status, location: res.headers.get('location'), html, main };
}

// ------------------------------------------------------------------------------------------- Mailpit

/** Messages to an address (newest first), optionally only those whose subject contains `subject`. */
export async function inbox(to, subject) {
  const query = encodeURIComponent(`to:"${to}"`);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}&limit=200`);
  if (!res.ok) throw new Error(`Mailpit search failed: ${res.status}`);
  const { messages = [] } = await res.json();
  return messages.filter((m) => m.To.some((t) => t.Address.toLowerCase() === to.toLowerCase()) && (!subject || m.Subject.includes(subject)));
}

/** Wait until at least `count` matching messages have arrived; returns them, newest first, with their text. */
export async function waitForMail(to, { subject, count = 1, timeoutMs = 15_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await inbox(to, subject);
    if (found.length >= count) return Promise.all(found.map((m) => readMail(m.ID)));
    if (Date.now() > deadline) throw new Error(`No email${subject ? ` "${subject}"` : ''} reached ${to} within ${timeoutMs / 1000} s`);
    await sleep(300);
  }
}

export async function readMail(id) {
  const res = await fetch(`${MAILPIT}/api/v1/message/${id}`);
  if (!res.ok) throw new Error(`Mailpit read failed: ${res.status}`);
  const m = await res.json();
  const attachments = (m.Attachments ?? []).map((x) => ({ name: x.FileName, type: x.ContentType, size: x.Size, url: `${MAILPIT}/api/v1/message/${id}/part/${x.PartID}` }));
  return { id, subject: m.Subject, text: m.Text, html: m.HTML, attachments };
}

export const codeFrom = (mail) => /\b(\d{6})\b/.exec(mail.subject)?.[1];
export const resetTokenFrom = (mail) => /reset-password\?token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];

// ------------------------------------------------------------------------------------------- flows

/** Request a sign-up code and return it from the email. */
export async function getSignupCode(email) {
  const before = (await inbox(email, 'verification code')).length;
  const res = await api('POST', '/auth/signup/code', { body: { email } });
  if (res.status !== 202) throw new Error(`signup/code returned ${res.status}: ${JSON.stringify(res.body)}`);
  const [mail] = await waitForMail(email, { subject: 'verification code', count: before + 1 });
  return codeFrom(mail);
}

/** Get a proof for an email (code requested, read from the inbox and confirmed). */
export async function getProof(email) {
  const code = await getSignupCode(email);
  const res = await api('POST', '/auth/signup/verify', { body: { email, code } });
  if (res.status !== 200) throw new Error(`signup/verify returned ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body.proof;
}

export const signupDetails = (proof, overrides = {}) => ({
  proof,
  password: newPassword(),
  firstName: 'Testbed',
  lastName: 'Learner',
  country: 'IN',
  marketingOptIn: false,
  termsAccepted: true,
  ...overrides,
});

/** Create a throwaway account through the real sign-up flow; returns its email, password and session token. */
export async function createAccount(tag = 'acct') {
  const email = uniqueEmail(tag);
  const details = signupDetails(await getProof(email));
  const res = await api('POST', '/auth/signup', { body: details });
  if (res.status !== 201) throw new Error(`signup returned ${res.status}: ${JSON.stringify(res.body)}`);
  return { email, password: details.password, session: res.session.value, user: res.body.user };
}

/**
 * Log in through the API. With two-step sign-in on (FR-ACC-006; the seeded staff accounts have it), the code is read
 * from Mailpit and sent, so callers get a session either way; `loginStep` stops after the password.
 */
export async function login(email, password) {
  await forgetSignInCodes(email);
  const res = await loginStep(email, password);
  if (res.status !== 200 || !res.body?.twoStep) return res;
  // An email from an earlier, abandoned sign-in can still arrive late: try the newest code, and again if a newer comes.
  const cookies = { [TWO_STEP_COOKIE]: twoStepCookieOf(res) };
  const tried = new Set();
  const until = Date.now() + 20_000;
  let last;
  while (Date.now() < until) {
    const [mail] = await waitForMail(email, { subject: 'sign-in code' });
    const code = codeFrom(mail);
    if (!tried.has(code)) {
      tried.add(code);
      last = await api('POST', '/auth/two-step', { body: { code }, cookies });
      if (last.status === 200) return last;
    }
    await sleep(300);
  }
  throw new Error(`two-step sign-in for ${email} failed: ${JSON.stringify(last?.body)}`);
}

/** The password step alone: with two-step sign-in on, the answer is { twoStep, email } and the two-step cookie. */
export async function loginStep(email, password) {
  return api('POST', '/auth/login', { body: { email, password } });
}

export const TWO_STEP_COOKIE = 'qademy_two_step';
/** The two-step sign-in cookie a response set, or undefined. */
export const twoStepCookieOf = (res) => {
  const raw = res.setCookies.find((c) => c.startsWith(`${TWO_STEP_COOKIE}=`) && !/^[^=]+=;/.test(c));
  return raw ? decodeURIComponent(raw.slice(TWO_STEP_COOKIE.length + 1).split(';')[0]) : undefined;
};

/** Delete the sign-in and security code emails sent to an address, so the next one is the only one. */
export async function forgetSignInCodes(email) {
  for (const subject of ['sign-in code', 'security code']) {
    await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}" subject:"${subject}"`)}`, { method: 'DELETE' }).catch(() => undefined);
  }
}

// ------------------------------------------------------------------------------------------- set-up and clean-up

/**
 * Reset the seeded test account (password history, no reset links) by running the seed script.
 * On Windows, running a script from packages/db/dist can make the API's file watcher (npm run dev) restart the API
 * although nothing changed, so wait until the API answers steadily before the tests go on.
 */
export async function reseed() {
  execFileSync(process.execPath, [join(ROOT, 'packages', 'db', 'dist', 'seed.js')], { env: process.env, stdio: 'pipe' });
  await waitForSteadyApi();
}

/** Wait until the API has answered its health check three times in a row, half a second apart (at most 90 seconds). */
export async function waitForSteadyApi() {
  const until = Date.now() + 90_000;
  let ok = 0;
  await sleep(1_000); // a watcher restart starts within this time
  while (ok < 3) {
    if (Date.now() > until) throw new Error(`The API did not come back at ${API}/health.`);
    const up = await fetch(`${API}/health`).then((r) => r.ok, () => false);
    ok = up ? ok + 1 : 0;
    await sleep(500);
  }
}

/** Forget sign-up codes sent to an address, so the 60-second and hourly limits start afresh. */
export const clearSignupCodes = (email) => prisma.emailVerification.deleteMany({ where: { email: email.toLowerCase() } });

/** Delete every account, sign-up code and email the test bed created, and the seeded test account's emails. */
export async function cleanUp() {
  const testUsers = { email: { startsWith: TEST_PREFIX, endsWith: '@qademy.test' } };
  await removeLearning(testUsers);
  await prisma.user.deleteMany({ where: testUsers });
  await prisma.emailVerification.deleteMany({ where: { email: { startsWith: TEST_PREFIX, endsWith: '@qademy.test' } } });
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${TEST_PREFIX}`)}`, { method: 'DELETE' }).catch(() => undefined);
  // The seeded account's inbox would otherwise grow with every run until searches no longer see new mail.
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${TEST_LEARNER.email}"`)}`, { method: 'DELETE' }).catch(() => undefined);
}

/**
 * Delete the orders, enrolments, page progress, quiz attempts, assignment work, course reviews and Q&A posts of the users matching `where`, and put
 * the affected courses' learner counts and ratings back to what the remaining enrolments and reviews give.
 */
export async function removeLearning(where) {
  const ids = (await prisma.user.findMany({ where, select: { id: true } })).map((u) => u.id);
  if (!ids.length) return;
  const courseIds = [...new Set((await prisma.enrollment.findMany({ where: { userId: { in: ids } }, select: { courseId: true } })).map((e) => e.courseId))];
  await prisma.studyGroup.deleteMany({ where: { ownerId: { in: ids } } }); // FR-COM-004; their messages in others' go with the user
  await prisma.order.deleteMany({ where: { userId: { in: ids } } }); // order items go with their order
  // Lecture Q&A (FR-COM-001): their answers, and their questions with everyone's answers to them; votes go with the user.
  await prisma.answer.deleteMany({ where: { userId: { in: ids } } });
  await prisma.question.deleteMany({ where: { userId: { in: ids } } });
  // Assignments (FR-LRN-008): their work (its files' rows go with it) and the grades they gave.
  await prisma.peerGrade.deleteMany({ where: { reviewerId: { in: ids } } });
  await prisma.submissionFile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.submission.deleteMany({ where: { userId: { in: ids } } });
  await prisma.quizAttempt.deleteMany({ where: { userId: { in: ids } } });
  await prisma.quizStart.deleteMany({ where: { userId: { in: ids } } });
  await prisma.lectureProgress.deleteMany({ where: { userId: { in: ids } } });
  await prisma.enrollment.deleteMany({ where: { userId: { in: ids } } });
  for (const id of courseIds) {
    await prisma.course.update({ where: { id }, data: { enrollmentCount: await prisma.enrollment.count({ where: { courseId: id } }) } });
  }
  const reviewed = [...new Set((await prisma.review.findMany({ where: { userId: { in: ids } }, select: { courseId: true } })).map((r) => r.courseId))];
  await prisma.review.deleteMany({ where: { userId: { in: ids } } });
  for (const id of reviewed) {
    const agg = await prisma.review.aggregate({ where: { courseId: id, hiddenAt: null }, _avg: { rating: true }, _count: { _all: true } });
    await prisma.course.update({ where: { id }, data: { ratingAvg: Math.round((agg._avg.rating ?? 0) * 100) / 100, ratingCount: agg._count._all } });
  }
}

/**
 * Make catalog courses free while one test file runs (every imported course has a price, but free enrolment still has
 * to be tested). Returns a function that puts their real prices back; call it in the file's `after`. If a run is cut
 * short before that, `npm run import:courses -w @qademy/db` restores the prices from the catalog file.
 */
export async function makeFree(slugs) {
  const courses = await prisma.course.findMany({ where: { slug: { in: slugs } }, select: { slug: true, priceMinor: true } });
  if (courses.length !== slugs.length) throw new Error(`Not in the catalog: ${slugs.join(', ')}. Run npm run import:courses -w @qademy/db first.`);
  await prisma.course.updateMany({ where: { slug: { in: slugs } }, data: { priceMinor: 0 } });
  return () => Promise.all(courses.map((c) => prisma.course.update({ where: { slug: c.slug }, data: { priceMinor: c.priceMinor } })));
}

/**
 * Fail with a clear message when the stack is not running. A dev server that is restarting (its file watcher sees a
 * change) is back within seconds, so each check is retried for up to 30 seconds before the file fails.
 */
export async function assertStackUp() {
  const checks = [
    ['API', `${API}/health`],
    ['web app', WEB],
    ['Mailpit', `${MAILPIT}/api/v1/info`],
  ];
  for (const [name, url] of checks) {
    let ok = false;
    for (const end = Date.now() + 30_000; !ok && Date.now() < end; ) {
      ok = await fetch(url, { redirect: 'manual' }).then((r) => r.status < 500, () => false);
      if (!ok) await new Promise((r) => setTimeout(r, 1000));
    }
    if (!ok) throw new Error(`The ${name} is not reachable at ${url}. Start the stack first: npm run infra:up, then npm run dev.`);
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Add it to .env (see .env.example).');
}

const apis = [];
/** Another API process, on its own port with its own settings; stopApis ends them all. */
export async function startApi(port, env = {}) {
  const cwd = fileURLToPath(new URL('../../apps/api/', import.meta.url));
  const child = spawn(process.execPath, ['dist/main.js'], { cwd, env: { ...process.env, ...env, API_PORT: String(port) }, stdio: 'ignore' });
  apis.push(child);
  const base = `http://localhost:${port}/api`;
  for (const until = Date.now() + 60_000; ; await sleep(300)) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return base;
    if (child.exitCode !== null || Date.now() > until) throw new Error(`A second API did not start on port ${port}.`);
  }
}
export const stopApis = () =>
  Promise.all(
    apis.splice(0).map(
      (child) =>
        new Promise((done) => {
          if (child.exitCode !== null || child.signalCode) return done();
          child.once('exit', done);
          child.kill();
        }),
    ),
  );
