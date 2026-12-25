/**
 * Security (NFR-004): the attacks tried in the OWASP Top 10 review, which must keep failing (API-SEC-01 to API-SEC-04,
 * WEB-30, UI-149, UI-150).
 *
 * Throwaway people and a course of their own (tb-sec-course), made directly in the database and deleted afterwards. The
 * "other sites" are made-up addresses that never leave the browser.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before } from 'node:test';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, playerFrame, saveEvidence } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, clearSignupCodes, createAccount, getSignupCode, loginStep, prisma, TWO_STEP_COOKIE, twoStepCookieOf, uniqueEmail, WEB } from './helpers.mjs';

const SLUG = 'tb-sec-course';
const p = {};
const row = {};
let courseId;

const removeAll = async () => {
  await prisma.studyGroup.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.order.deleteMany({ where: { items: { some: { course: { slug: SLUG } } } } });
  await prisma.courseDraft.deleteMany({ where: { slug: { startsWith: 'tb-sec-' } } });
  await prisma.enrollment.deleteMany({ where: { course: { slug: SLUG } } });
  await prisma.course.deleteMany({ where: { slug: SLUG } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'rival', 'ann', 'eve']) {
    const a = await createAccount(`sec-${key}`);
    p[key] = { ...a, id: a.user.id };
    if (key === 'teacher' || key === 'rival') await prisma.user.update({ where: { id: a.user.id }, data: { roles: ['LEARNER', 'INSTRUCTOR'] } });
  }
  const course = await prisma.course.create({
    data: {
      slug: SLUG, title: 'TB Secure Course', priceMinor: 0, status: 'PUBLISHED', publishedAt: new Date(), instructorId: p.teacher.id,
      sections: { create: { title: 'S', position: 1, lectures: { create: { title: 'L', position: 1, type: 'ARTICLE' } } } },
    },
    include: { sections: { include: { lectures: true } } },
  });
  courseId = course.id;
  const lectureId = course.sections[0].lectures[0].id;
  // Eve is in the course too: being a fellow learner must not be enough.
  for (const key of ['ann', 'eve']) await prisma.enrollment.create({ data: { userId: p[key].id, courseId } });
  const userId = p.ann.id;
  row.note = await prisma.note.create({ data: { userId, lectureId, body: 'Ann’s private note' } });
  row.notification = await prisma.notification.create({ data: { userId, type: 'TEST', title: 'Ann’s notification' } });
  row.question = await prisma.question.create({ data: { userId, lectureId, title: 'Ann’s question', body: 'Text' } });
  row.answer = await prisma.answer.create({ data: { userId, questionId: row.question.id, body: 'Ann’s answer' } });
  row.group = await prisma.studyGroup.create({ data: { courseId, ownerId: userId, name: 'Ann’s group', size: 5, members: { create: { userId } } }, include: { members: true } });
  row.message = await prisma.studyGroupMessage.create({ data: { groupId: row.group.id, userId, body: 'Only for the group' } });
  row.order = await prisma.order.create({ data: { userId, gateway: 'SANDBOX', status: 'PAID', subtotalMinor: 100, totalMinor: 100, currency: 'INR', items: { create: { courseId, priceMinor: 100, instructorShareMinor: 0, platformShareMinor: 100 } } } });
  row.review = await prisma.review.create({ data: { userId, courseId, rating: 5 } });
  row.draft = await prisma.courseDraft.create({ data: { authorId: p.teacher.id, slug: 'tb-sec-draft', title: 'Secret draft', content: { modules: [] } } });
  row.coupon = await prisma.coupon.create({ data: { code: `TBSEC${Date.now().toString(36).toUpperCase()}`, courseId, percentOff: 10, expiresAt: new Date(Date.now() + 86_400_000) } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  if (row.coupon) await prisma.coupon.deleteMany({ where: { id: row.coupon.id } });
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

const snapshot = async () =>
  JSON.stringify(
    [
      await prisma.note.findMany({ where: { id: row.note.id } }), await prisma.notification.findMany({ where: { id: row.notification.id } }),
      await prisma.question.findMany({ where: { id: row.question.id } }), await prisma.answer.findMany({ where: { id: row.answer.id } }),
      await prisma.studyGroup.findMany({ where: { id: row.group.id }, include: { members: true, messages: true } }), await prisma.order.findMany({ where: { id: row.order.id } }),
      await prisma.review.findMany({ where: { id: row.review.id } }), await prisma.courseDraft.findMany({ where: { id: row.draft.id } }), await prisma.coupon.findMany({ where: { id: row.coupon.id } }),
    ],
    (_k, v) => (typeof v === 'bigint' ? String(v) : v),
  );

tc('API-SEC-01', async () => {
  const L = `/learning/courses/${SLUG}`;
  const g = `/study-groups/${row.group.id}`;
  const d = `/studio/drafts/${row.draft.id}`;
  const edit = { name: 'Hacked', about: '', size: 5, startsOn: null, endsOn: null };
  const tries = [
    ['eve', 'PATCH', `${L}/notes/${row.note.id}`, { body: 'Hacked' }],
    ['eve', 'DELETE', `${L}/notes/${row.note.id}`],
    ['eve', 'POST', `/notifications/${row.notification.id}/read`],
    ['eve', 'DELETE', `/notifications/${row.notification.id}`],
    ['eve', 'PATCH', `${L}/questions/${row.question.id}`, { title: 'Hacked title', body: 'Hacked text' }],
    ['eve', 'DELETE', `${L}/questions/${row.question.id}`],
    ['eve', 'PATCH', `${L}/answers/${row.answer.id}`, { body: 'Hacked text' }],
    ['eve', 'DELETE', `${L}/answers/${row.answer.id}`],
    ['eve', 'PUT', `${L}/answers/${row.answer.id}/accept`],
    ['eve', 'GET', `${g}/messages`],
    ['eve', 'POST', `${g}/messages`, { body: 'Hacked' }],
    ['eve', 'PATCH', g, edit],
    ['eve', 'DELETE', g],
    ['eve', 'DELETE', `${g}/messages/${row.message.id}`],
    ['eve', 'DELETE', `${g}/members/${row.group.members[0].id}`],
    ['eve', 'GET', `/payments/orders/${row.order.id}/invoice`],
    ['eve', 'POST', `/gifts/${row.order.id}/send`, { email: 'someone@qademy.test' }],
    ['rival', 'GET', d],
    ['rival', 'PUT', d, { title: 'Hacked', content: { modules: [] } }],
    ['rival', 'DELETE', d],
    ['rival', 'POST', `${d}/submit`, {}],
    ['rival', 'POST', `${d}/withdraw`, {}],
    ['rival', 'GET', `${d}/preview/index.html`],
    ['rival', 'GET', `/studio/courses/${SLUG}/versions`],
    ['rival', 'POST', `/studio/courses/${SLUG}/edit`],
    ['rival', 'GET', `/instructor/analytics/${SLUG}`],
    ['rival', 'PUT', `/catalog/courses/${SLUG}/reviews/${row.review.id}/reply`, { body: 'Hacked' }],
    ['rival', 'POST', `/studio/coupons/${row.coupon.id}/end`],
    ['rival', 'GET', `/studio/announcements/${SLUG}`],
    ['rival', 'POST', `/studio/announcements/${SLUG}`, { title: 'Hacked', body: 'Hacked text' }],
    ['rival', 'GET', `/studio/questions/${row.question.id}`],
  ];
  const before = await snapshot();
  for (const signedIn of [true, false]) {
    const results = await Promise.all(tries.map(([who, method, path, body]) => api(method, path, { session: signedIn ? p[who].session : undefined, body })));
    const wrong = [];
    results.forEach((r, i) => {
      const what = `${signedIn ? tries[i][0] : 'a visitor'} ${tries[i][1]} ${tries[i][2]}: ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`;
      if (signedIn ? ![403, 404].includes(r.status) : r.status !== 401) wrong.push(what);
      assert.ok(!/private note|Only for the group|Secret draft/.test(JSON.stringify(r.body)), what);
    });
    assert.deepEqual(wrong, []);
  }
  assert.equal(await snapshot(), before, 'nothing of theirs changed');
  // The owners do get in, so the refusals above are about who asks.
  assert.equal((await api('GET', `${g}/messages`, { session: p.ann.session })).status, 200);
  assert.equal((await api('GET', d, { session: p.teacher.session })).status, 200);
});

/** Every route whose handler asks for a role, read from the controllers. */
function roleRoutes() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'apps', 'api', 'src', 'modules');
  const out = [];
  for (const file of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.controller.ts'))) {
    let base = '';
    const text = readFileSync(join(root, file), 'utf8');
    for (const part of text.split(/(?=^ {0,2}@(?:Controller|Get|Post|Put|Patch|Delete)\()/m)) {
      const m = /^ {0,2}@(Controller|Get|Post|Put|Patch|Delete)\((?:'([^']*)')?/.exec(part);
      if (!m) continue;
      if (m[1] === 'Controller') base = m[2] ?? '';
      const role = /\brequire(Reviewer|Finance|Verifier|UserAdmin|SuperAdmin|Staff|Admin)\(/.exec(part)?.[1];
      if (m[1] !== 'Controller' && role) out.push({ method: m[1].toUpperCase(), path: `/${[base, m[2]].filter(Boolean).join('/')}`.replace(/:\w+/g, 'tb-none').replace(/\*\w+/, 'x'), role });
    }
  }
  return out;
}

tc('API-SEC-02', async () => {
  const routes = roleRoutes();
  assert.ok(routes.length > 80, `only ${routes.length} routes found`);
  for (const [who, session] of [['a learner', p.eve.session], ['an instructor', p.rival.session], ['a visitor', undefined]]) {
    for (let i = 0; i < routes.length; i += 10) {
      await Promise.all(
        routes.slice(i, i + 10).map(async ({ method, path }) => {
          const r = await api(method, path, { session, body: method === 'GET' ? undefined : {} });
          // 400: the details are checked first on some routes; nothing happened either way.
          assert.ok([400, 401, 403].includes(r.status), `${who} ${method} ${path}: ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
          if (method === 'GET') assert.notEqual(r.status, 400, `${who} ${path}`);
        }),
      );
    }
  }
});

tc('API-SEC-03', async () => {
  const site = 'https://evil.example';
  // The form another site could post: a log-in with the attacker's own account, and changes with the visitor's session.
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { origin: site, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email: p.eve.email, password: p.eve.password }) });
  assert.deepEqual([login.status, (await login.json()).code, login.headers.get('set-cookie')], [403, 'OTHER_SITE', null]);
  for (const origin of [site, 'null']) {
    const r = await api('POST', '/auth/logout', { session: p.ann.session, headers: { origin } });
    assert.deepEqual([r.status, r.body.code], [403, 'OTHER_SITE'], origin);
    const through = await fetch(`${WEB}/cookies/choice`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(through.status, 403, 'through the site’s own address too');
  }
  assert.equal((await api('GET', '/account', { session: p.ann.session })).status, 200, 'still signed in');
  const read = await fetch(`${API}/account`, { headers: { origin: site, cookie: '' } });
  assert.notEqual(read.headers.get('access-control-allow-origin'), site, 'another site can’t read answers');
  // Qademy's own pages, and servers, which send no Origin.
  assert.equal((await api('POST', '/auth/login', { body: { email: p.eve.email, password: p.eve.password }, headers: { origin: WEB } })).status, 200);
  assert.equal((await api('POST', '/auth/login', { body: { email: p.eve.email, password: p.eve.password } })).status, 200);
});

tc('API-SEC-04', async () => {
  const many = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
  // Sign-up: 40 wrong codes at once.
  const email = uniqueEmail('sec-codes');
  const code = await getSignupCode(email);
  const wrong = (i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, '0');
  const tried = await many(40, (i) => api('POST', '/auth/signup/verify', { body: { email, code: wrong(i) } }));
  assert.ok(tried.every((r) => r.status === 400));
  const rec = await prisma.emailVerification.findFirstOrThrow({ where: { email } });
  assert.equal(rec.attempts, 5);
  assert.equal(tried.filter((r) => /isn't right|Too many wrong/.test(r.body.message)).length, 5, 'five codes were compared');
  assert.equal((await api('POST', '/auth/signup/verify', { body: { email, code } })).status, 400, 'the right one is too late');
  await clearSignupCodes(email);

  // Two-step sign-in: the same.
  await prisma.user.update({ where: { id: p.eve.id }, data: { twoStepEnabledAt: new Date() } });
  try {
    const step = await loginStep(p.eve.email, p.eve.password);
    const cookies = { [TWO_STEP_COOKIE]: twoStepCookieOf(step) };
    const guesses = await many(40, (i) => api('POST', '/auth/two-step', { cookies, body: { code: String(100000 + i) } }));
    const challenge = await prisma.twoStepChallenge.findFirstOrThrow({ where: { userId: p.eve.id }, orderBy: { createdAt: 'desc' } });
    assert.equal(challenge.attempts, 5);
    assert.ok(challenge.usedAt, 'the sign-in is over');
    assert.ok(guesses.every((r) => (r.status === 401 || r.status === 429) && !r.session));
    assert.equal(guesses.filter((r) => r.body.code !== 'TWO_STEP_EXPIRED').length, 5, JSON.stringify(guesses.map((r) => r.body.code)));
  } finally {
    await prisma.user.update({ where: { id: p.eve.id }, data: { twoStepEnabledAt: null } });
  }
});

tc('WEB-30', async () => {
  for (const path of ['/', '/courses', '/login', '/account', '/no-such-page', '/learn-player/python-essentials-1/index.html']) {
    const h = (await fetch(WEB + path, { redirect: 'manual' })).headers;
    assert.equal(h.get('x-content-type-options'), 'nosniff', path);
    assert.equal(h.get('x-frame-options'), 'SAMEORIGIN', path);
    assert.equal(h.get('referrer-policy'), 'strict-origin-when-cross-origin', path);
    assert.equal(h.get('x-powered-by'), null, path);
    const policy = h.get('content-security-policy');
    assert.match(policy, /frame-ancestors 'self'/, path);
    if (!path.startsWith('/learn-player')) {
      const scripts = /script-src ([^;]*)/.exec(policy)[1].split(' ').filter((s) => s.startsWith('http') || s === '*');
      assert.deepEqual(scripts, ['https://checkout.razorpay.com'], path);
    }
  }
  const h = (await fetch(`${API}/health`)).headers;
  assert.deepEqual([h.get('x-content-type-options'), h.get('x-powered-by')], ['nosniff', null]);
});

/** Python that tries to read the learner's account, and to reach the page around it. */
const SPY = `import js
from pyodide.ffi import to_js
async def look(name, what):
    try:
        print(name, "GOT", await what())
    except BaseException as e:
        print(name, "REFUSED")
async def account():
    r = await js.fetch("${API}/account", js.Object.fromEntries(to_js([["credentials", "include"]])))
    return (await r.text())[:60]
async def page():
    return js.parent.document.title
async def storage():
    return js.localStorage.length
async def cookie():
    return js.document.cookie
await look("account", account)
await look("page", page)
await look("storage", storage)
await look("cookie", cookie)
`;

tc('UI-149', async () => {
  const course = await prisma.course.findFirstOrThrow({ where: { slug: 'python-essentials-1' }, select: { id: true } });
  await prisma.enrollment.create({ data: { userId: p.ann.id, courseId: course.id } });
  const j = await journey('UI-149', { session: p.ann.session });
  try {
    await j.go('/learn/python-essentials-1');
    const f = await playerFrame(j.page);
    const id = await f.evaluate(() => QADEMY.modules.flatMap((m) => m.sections.flatMap((s) => s.pages)).find((x) => x.code).id);
    await f.evaluate((x) => { location.hash = `#${x}`; }, id);
    const out = f.locator('#console');
    const run = async (code) => {
      await f.locator('#code').fill(code);
      await f.locator('#btn-run').click();
      await out.getByText('Program finished').waitFor({ timeout: 60_000 });
      return out.innerText();
    };
    // Ordinary programs work as before: output, errors, input, packages, and a fresh start each run.
    assert.match(await run('x = 6 * 7\nprint("answer", x)\nimport sqlite3, shelve\nprint(__name__)'), /answer 42\n+__main__/);
    assert.match(await run('print(x)'), /Traceback[\s\S]*main\.py[\s\S]*NameError/);
    assert.match(await run('n = input("Name? ")\nprint("Hello", n + "!")'), /Hello !/);
    await j.step('Ran ordinary Python programs in a lesson');
    const spied = await run(SPY);
    for (const what of ['account', 'page', 'storage', 'cookie']) assert.match(spied, new RegExp(`${what} REFUSED`), spied);
    assert.ok(!spied.includes(p.ann.email));
    await j.step('A program that tries to read the learner’s account is refused');

    // "Try it" boxes: the same in their worker.
    const tryIt = async (lang, code) =>
      f.evaluate(
        async ([lang, code]) => {
          const source = await (await fetch('js/try-it.js')).text();
          const WORKER = new Function(`${/const WORKER = String\.raw`[\s\S]*?\n};`;/.exec(source)[0]}; return WORKER;`)();
          const w = window.__qademySealed.worker(WORKER);
          const text = await new Promise((resolve) => {
            let all = '';
            w.addEventListener('message', ({ data }) => { if (data.t === 'done') resolve(all); else if (data.text && data.t !== 'status') all += data.text; });
            w.postMessage({ id: 1, lang, code, input: 'Asha', base: document.baseURI, pyodide: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/' });
          });
          w.terminate();
          return text;
        },
        [lang, code],
      );
    assert.match(await tryIt('javascript', 'console.log("Hi " + prompt("Name?"))'), /Hi Asha/);
    assert.match(await tryIt('sql', 'SELECT 6 * 7 AS answer;'), /42/);
    const js = await tryIt('javascript', `try { const r = await fetch("${API}/account", { credentials: "include" }); console.log("GOT", await r.text()); } catch (e) { console.log("REFUSED"); }`);
    assert.match(js, /REFUSED/, js);
    assert.ok(!js.includes(p.ann.email));

    // The boxes' own buttons.
    const box = f.locator('.codebox [data-act]', { hasText: 'Run' }).first();
    if (await box.count()) {
      await box.click();
      await f.locator('.tryit [data-act="run"]').first().click();
      await f.locator('.tryit-status', { hasText: 'Done' }).first().waitFor({ timeout: 60_000 });
      await j.step('Ran an example in a Try it box');
    }
    assert.deepEqual(j.evidence.consoleErrors.filter((e) => /Content Security|Refused to/i.test(e)), []);
  } finally {
    await j.close();
  }
  // The testing courses have a runner of their own, for pytest and unittest.
  const t = await prisma.course.findFirstOrThrow({ where: { slug: 'python-for-testing-2' }, select: { id: true } });
  await prisma.enrollment.create({ data: { userId: p.ann.id, courseId: t.id } });
  const u = await journey('UI-149', { session: p.ann.session, joins: j });
  try {
    await u.go('/learn/python-for-testing-2');
    const f = await playerFrame(u.page);
    for (const runner of ['pytest', 'unittest']) {
      const id = await f.evaluate((r) => QADEMY.modules.flatMap((m) => m.sections.flatMap((s) => s.pages)).find((x) => x.code && x.runner === r)?.id, runner);
      if (!id) continue;
      await f.evaluate((x) => { location.hash = `#${x}`; }, id);
      await f.locator('#btn-run').click();
      await f.locator('#console').getByText('Program finished').waitFor({ timeout: 60_000 });
      const text = await f.locator('#console').innerText();
      assert.match(text, runner === 'pytest' ? /\d+ (passed|failed)/ : /Ran \d+ test/, text);
      await u.step(`A page of ${runner} tests runs`);
    }
  } finally {
    await u.close();
  }
  // C and C++ examples: their interpreters are handed to the sealed frame.
  const c = await prisma.course.findFirstOrThrow({ where: { slug: 'c-essentials-2', status: 'PUBLISHED' }, select: { slug: true } });
  const k = await journey('UI-149', { session: p.ann.session, joins: j });
  try {
    await k.go(`/learn/${c.slug}`);
    const f = await playerFrame(k.page);
    const text = await f.evaluate(async () => {
      const source = await (await fetch('js/try-it.js')).text();
      const WORKER = new Function(`${/const WORKER = String\.raw`[\s\S]*?\n};`;/.exec(source)[0]}; return WORKER;`)();
      const w = window.__qademySealed.worker(WORKER);
      return new Promise((resolve) => {
        let all = '';
        w.addEventListener('message', ({ data }) => { if (data.t === 'done') resolve(all); else all += data.text ?? ''; });
        w.postMessage({ id: 1, lang: 'c', code: '#include <stdio.h>\nint main(void) { printf("C says %d\\n", 6 * 7); return 0; }', input: '', base: document.baseURI, pyodide: '' });
      });
    });
    assert.match(text, /C says 42/, text);
    await k.step('A C example runs in the sealed frame', { shot: false });
  } finally {
    await k.close();
  }
});

tc('UI-150', async () => {
  // Already signed in, and logging in: a link that asks for another site stays on Qademy.
  let first;
  for (const signedIn of [true, false]) {
    const j = await journey('UI-150', signedIn ? { session: p.ann.session } : { joins: first });
    first ??= j;
    try {
      let left = null;
      await j.context.route((u) => u.hostname === 'evil.example', (r) => { left = r.request().url(); return r.abort(); });
      await j.go(`/login?next=${encodeURIComponent('/\t/evil.example/x')}`);
      if (!signedIn) {
        await j.page.getByLabel('Email', { exact: true }).fill(p.ann.email);
        await j.page.getByRole('button', { name: 'Continue', exact: true }).click();
        await j.page.getByLabel('Password', { exact: true }).fill(p.ann.password);
        await j.page.getByRole('button', { name: /^Log in/ }).click();
        await j.page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 });
      }
      await j.step(signedIn ? 'Opened a log-in link that names another site, signed in' : 'Logged in from a link that names another site');
      assert.equal(left, null, `the browser asked for ${left}`);
      assert.equal(new URL(j.page.url()).origin, WEB);
      assert.ok(!j.page.url().includes('/login'));
    } finally {
      await j.close();
    }
  }
});
