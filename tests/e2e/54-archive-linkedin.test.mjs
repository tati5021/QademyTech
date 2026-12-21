/**
 * Archiving courses in My learning (FR-DSH-005) and sharing a certificate on LinkedIn (FR-CRT-003) (API-ARC-01,
 * API-ARC-02, API-LNK-01, UI-112, UI-113).
 *
 * Free published courses (tb-arc-*) with one page each, an instructor and throwaway learners are made directly in the
 * database, with a completed enrolment and its certificate; everything is deleted afterwards.
 */
import assert from 'node:assert/strict';
import { after, before } from 'node:test';
import { CERTIFICATE_ALPHABET } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { api, assertStackUp, cleanUp, createAccount, prisma } from './helpers.mjs';

const A = 'tb-arc-alpha';
const B = 'tb-arc-beta';
const DONE = 'tb-arc-done';
const s = {};
const people = {};
const ids = {};
let code = '';

const call = (who, method, path, body) => api(method, path, { session: who ? s[who] : undefined, body });
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[1]} ${args[2]}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
};
const mine = async (who, archived = false) => (await ok(who, 'GET', `/learning/my-courses${archived ? '?archived=1' : ''}`)).map((c) => c.slug).filter((x) => x.startsWith('tb-arc-'));
const pick = () => Array.from({ length: 4 }, () => CERTIFICATE_ALPHABET[Math.floor(Math.random() * CERTIFICATE_ALPHABET.length)]).join('');

const removeAll = async () => {
  const courses = await prisma.course.findMany({ where: { slug: { startsWith: 'tb-arc-' } }, select: { id: true } });
  const cid = courses.map((c) => c.id);
  await prisma.enrollment.deleteMany({ where: { courseId: { in: cid } } });
  await prisma.course.deleteMany({ where: { id: { in: cid } } });
};

before(async () => {
  await assertStackUp();
  await removeAll();
  for (const key of ['teacher', 'ann', 'bob']) {
    const a = await createAccount(`arc-${key}`);
    s[key] = a.session;
    people[key] = { id: a.user.id, email: a.email };
  }
  await prisma.user.update({ where: { id: people.teacher.id }, data: { name: 'TB Archive Teacher', roles: ['LEARNER', 'INSTRUCTOR'] } });
  await prisma.user.update({ where: { id: people.ann.id }, data: { name: 'Ann Archer' } });
  for (const [slug, title] of [[A, 'TB Archive Alpha'], [B, 'TB Archive Beta'], [DONE, 'TB Archive Done']]) {
    const c = await prisma.course.create({
      data: {
        slug,
        title,
        priceMinor: 0,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        instructorId: people.teacher.id,
        sections: { create: { title: 'Module 1', position: 0, lectures: { create: { title: 'Page one', type: 'ARTICLE', position: 0, sourceKey: `${slug}/p1` } } } },
      },
      select: { id: true },
    });
    ids[slug] = c.id;
  }
  for (const slug of [A, B]) await ok('ann', 'POST', '/learning/enrollments', { slug });
  // A completed course with its certificate, issued on 31 January at 20:00 UTC (1 February in India).
  const done = await prisma.enrollment.create({ data: { userId: people.ann.id, courseId: ids[DONE], progressPct: 100, completedAt: new Date('2026-01-31T20:00:00Z') } });
  code = `${pick()}-${pick()}-${pick()}`;
  await prisma.certificate.create({ data: { enrollmentId: done.id, verifyCode: code, issuedAt: new Date('2026-01-31T20:00:00Z') } });
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeAll();
  await cleanUp();
  await prisma.$disconnect();
});

tc('API-ARC-01', async () => {
  assert.equal((await call(null, 'POST', `/learning/courses/${A}/archive`)).status, 401);
  assert.deepEqual((await call('bob', 'POST', `/learning/courses/${A}/archive`)).body.code, 'NOT_ENROLLED');
  assert.deepEqual((await call('ann', 'POST', '/learning/courses/tb-arc-nothing/archive')).body.code, 'NOT_ENROLLED');
  assert.deepEqual((await mine('ann')).sort(), [A, B, DONE].sort());
  assert.deepEqual(await mine('ann', true), []);
  assert.deepEqual(await ok('ann', 'GET', '/learning/my-courses/archived-count'), { archivedCount: 0 });

  // Archived: out of the main list, under Archived, with its progress and certificate; twice keeps the first date.
  assert.deepEqual(await ok('ann', 'POST', `/learning/courses/${DONE}/archive`), { archived: true, archivedCount: 1 });
  const first = (await prisma.enrollment.findFirst({ where: { userId: people.ann.id, courseId: ids[DONE] } })).archivedAt;
  assert.ok(first);
  assert.deepEqual(await ok('ann', 'POST', `/learning/courses/${DONE}/archive`), { archived: true, archivedCount: 1 });
  assert.equal((await prisma.enrollment.findFirst({ where: { userId: people.ann.id, courseId: ids[DONE] } })).archivedAt.getTime(), first.getTime());
  await new Promise((r) => setTimeout(r, 20));
  await ok('ann', 'POST', `/learning/courses/${A}/archive`);
  assert.deepEqual(await mine('ann'), [B]);
  assert.deepEqual(await mine('ann', true), [A, DONE], 'last archived first');
  const done = (await ok('ann', 'GET', '/learning/my-courses?archived=1')).find((c) => c.slug === DONE);
  assert.deepEqual([done.progressPct, done.certificateCode, !!done.archivedAt], [100, code, true]);
  // Still opens: the course page knows they're enrolled, and the certificate stands.
  assert.equal((await ok('ann', 'GET', `/learning/courses/${A}/state`)).enrolled, true);
  assert.equal((await ok(null, 'GET', `/certificates/${code}`)).code, code);
  // Others' lists are their own.
  assert.deepEqual(await mine('bob', true), []);
});

tc('API-ARC-02', async () => {
  // Moved back; moving back again changes nothing; enrolling again also brings one back.
  assert.deepEqual(await ok('ann', 'DELETE', `/learning/courses/${DONE}/archive`), { archived: false, archivedCount: 1 });
  assert.deepEqual(await ok('ann', 'DELETE', `/learning/courses/${DONE}/archive`), { archived: false, archivedCount: 1 });
  await ok('ann', 'POST', '/learning/enrollments', { slug: A });
  assert.deepEqual(await mine('ann', true), []);
  assert.deepEqual((await mine('ann')).sort(), [A, B, DONE].sort());
  // An unpublished course can be archived too; a draft can't be reached.
  await prisma.course.update({ where: { id: ids[B] }, data: { status: 'UNPUBLISHED' } });
  assert.deepEqual(await ok('ann', 'POST', `/learning/courses/${B}/archive`), { archived: true, archivedCount: 1 });
  await prisma.course.update({ where: { id: ids[B] }, data: { status: 'DRAFT' } });
  assert.equal((await call('ann', 'DELETE', `/learning/courses/${B}/archive`)).body.code, 'NOT_ENROLLED');
  assert.deepEqual(await ok('ann', 'GET', '/learning/my-courses/archived-count'), { archivedCount: 0 });
  await prisma.course.update({ where: { id: ids[B] }, data: { status: 'PUBLISHED' } });
  await ok('ann', 'DELETE', `/learning/courses/${B}/archive`);
});

tc('API-LNK-01', async () => {
  // Only the owner gets the LinkedIn links; a guest and another learner don't.
  for (const who of [null, 'bob']) {
    const view = await ok(who, 'GET', `/certificates/${code}`);
    assert.deepEqual([view.mine, view.linkedIn], [false, null]);
  }
  const own = await ok('ann', 'GET', `/certificates/${code.toLowerCase()}`);
  assert.equal(own.mine, true);
  const profile = new URL(own.linkedIn.addToProfile);
  assert.equal(profile.host, 'www.linkedin.com');
  const p = Object.fromEntries(profile.searchParams);
  assert.deepEqual([p.startTask, p.name, p.organizationName, p.issueYear, p.issueMonth, p.certId], ['CERTIFICATION_NAME', 'TB Archive Done', 'Qademy', '2026', '2', code]);
  assert.match(p.certUrl, new RegExp(`^https?://[^/]+/certificates/${code}$`));
  assert.equal(new URL(own.linkedIn.share).searchParams.get('url'), p.certUrl);
});

/** Two journeys of one case, the second joining the first, so both sets of screenshots are kept. */
async function runBoth(id, first, second) {
  const j = await journey(id, first[0]);
  try {
    await first[1](j);
    const k = await journey(id, { ...second[0], joins: j });
    try {
      await second[1](k);
    } finally {
      await k.close();
    }
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

async function run(id, options, fn) {
  const j = await journey(id, options);
  try {
    await fn(j);
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
}

tc('UI-112', async () => {
  await run('UI-112', { session: s.ann }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/my-learning');
    await main.getByRole('button', { name: 'Archive TB Archive Alpha' }).click();
    await main.getByRole('status').filter({ hasText: 'Archived TB Archive Alpha.' }).waitFor();
    await main.getByRole('heading', { name: 'TB Archive Alpha' }).waitFor({ state: 'detached' });
    await main.getByRole('link', { name: 'Archived (1)' }).waitFor();
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('Archive a course: it leaves the list, and Archived (1) appears');

    await main.getByRole('link', { name: 'Archived (1)' }).click();
    await p.waitForURL(/view=archived/);
    await main.getByRole('heading', { name: 'TB Archive Alpha' }).waitFor();
    await settle(p);
    const onArchived = await axeViolations(p);
    assert.deepEqual(onArchived, [], describeViolations(onArchived));
    await j.step('Archived: the course, to move back');

    await main.getByRole('button', { name: 'Move back TB Archive Alpha to My learning' }).click();
    await main.getByText('No archived courses.', { exact: false }).waitFor();
    await settle(p);
    await j.step('Move back: Archived is empty again');
  });
});

tc('UI-113', async () => {
  await runBoth(
    'UI-113',
    [{ session: s.ann }, async (j) => {
    const { page: p } = j;
    const main = p.getByRole('main');
    await j.go('/my-learning');
    await main.getByRole('link', { name: 'Share on LinkedIn' }).click();
    await p.waitForURL(new RegExp(`/certificates/${code}#share$`));
    const share = main.getByRole('region', { name: 'Share it on LinkedIn' });
    const add = share.getByRole('link', { name: 'Add to LinkedIn profile (opens in a new tab)' });
    await add.waitFor();
    assert.match(await add.getAttribute('href'), /^https:\/\/www\.linkedin\.com\/profile\/add\?startTask=CERTIFICATION_NAME&/);
    assert.equal(await add.getAttribute('target'), '_blank');
    assert.match(await share.getByRole('link', { name: 'Share in a post (opens in a new tab)' }).getAttribute('href'), /^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\/\?url=/);
    assert.match(await p.locator('meta[property="og:title"]').getAttribute('content'), /^Ann Archer earned a certificate in TB Archive Done$/);
    await settle(p);
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
    await j.step('The owner’s certificate page: Add to LinkedIn profile and Share in a post');
    }],
    [{}, async (j) => {
    const { page: p } = j;
    await j.go(`/certificates/${code}`);
    await p.getByRole('heading', { name: 'Ann Archer', level: 1 }).waitFor();
    assert.equal(await p.getByRole('region', { name: 'Share it on LinkedIn' }).count(), 0);
    await settle(p);
    await j.step('Anyone else sees the certificate without the LinkedIn buttons');
    }],
  );
});
