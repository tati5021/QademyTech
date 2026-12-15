/**
 * Instructor verification (FR-ADM-009): suite API-VER, and UI-54 and UI-55.
 *
 * Throwaway instructors (tb-…) give made-up PANs, new each run, with a tiny PNG as their "PAN card"; the PAN check is
 * the local sandbox (its four digits choose the answer: 0000 not found, 9999 another name, others match). Every account
 * made here is removed at the end, with its audit entries and any card still waiting.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { randomInt } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { TEST_FINANCE, TEST_MODERATOR, TEST_SUPER_ADMIN, TEST_SUPPORT } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, login, prisma, removeLearning, waitForMail, WEB } from './helpers.mjs';

const UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || join(import.meta.dirname, '..', '..', 'apps', 'api', 'uploads'));
const CARDS_DIR = join(UPLOADS_DIR, 'verification');
const cards = () => (existsSync(CARDS_DIR) ? readdirSync(CARDS_DIR) : []);

// A 1 x 1 PNG stands in for the PAN card.
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a30000000049454e44ae426082', 'hex');
/** A plain 320 x 200 PNG, a card-coloured block with a darker band, so the reviewer's screenshot shows a picture. */
function cardPng() {
  const [w, h] = [320, 200];
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const band = y > 30 && y < 60;
      rows.set(band ? [13, 107, 99] : [222, 236, 233], y * (w * 3 + 1) + 1 + x * 3);
    }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])));
    return Buffer.concat([len, Buffer.from(type), data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'binary');

const made = new Set();
const s = {};

/** A made-up PAN, new each run, whose four digits pick the sandbox's answer. */
const L = () => String.fromCharCode(65 + randomInt(26));
const newPan = (digits = '1234') => `${L()}${L()}${L()}P${L()}${digits}${L()}`;
const masked = (pan) => `${pan.slice(0, 5)}••••${pan.slice(9)}`;

before(async () => {
  await assertStackUp();
  for (const [key, who] of [['finance', TEST_FINANCE], ['superAdmin', TEST_SUPER_ADMIN], ['moderator', TEST_MODERATOR], ['support', TEST_SUPPORT]]) {
    const res = await login(who.email, who.password);
    assert.equal(res.status, 200, `${who.email} logs in (run npm run seed -w @qademy/db if the account is missing)`);
    s[key] = res.session.value;
    s[`${key}Id`] = res.body.user.id;
  }
});

after(async () => {
  saveEvidence();
  await closeBrowser();
  const ids = [...made];
  if (ids.length) {
    // Cards still waiting for review (a decision or a deleted account removes the others).
    for (const v of await prisma.instructorVerification.findMany({ where: { userId: { in: ids } }, select: { documentFile: true } }))
      if (v.documentFile) rmSync(join(CARDS_DIR, v.documentFile), { force: true });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
    await removeLearning({ id: { in: ids } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await cleanUp();
  await prisma.$disconnect();
});

/** A new learner who has applied to teach (payout details to the sandbox), so an instructor. */
async function instructor(tag) {
  const a = await createAccount(tag);
  made.add(a.user.id);
  const { INSTRUCTOR_TERMS_VERSION } = await import('@qademy/shared');
  const res = await api('POST', '/instructor/apply', { session: a.session, body: { acceptTerms: true, termsVersion: INSTRUCTOR_TERMS_VERSION, method: 'UPI', upiId: 'tb.teacher@okaxis' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return a;
}

/** POST /instructor/verification as a form, with the card as "document". */
async function submit(session, fields, file = { data: PNG, type: 'image/png', name: 'pan.png' }) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (file) form.set('document', new Blob([file.data], { type: file.type }), file.name);
  const res = await fetch(`${API}/instructor/verification`, { method: 'POST', headers: session ? { cookie: `qademy_session=${encodeURIComponent(session)}` } : {}, body: form });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function getCard(session, userId) {
  const res = await fetch(`${API}/admin/verifications/${userId}/document`, { headers: { cookie: `qademy_session=${encodeURIComponent(session)}` } });
  return { status: res.status, headers: res.headers, bytes: Buffer.from(await res.arrayBuffer()) };
}

tc('API-VER-01', async () => {
  const a = await instructor('ver-ok');
  const pan = newPan('1234');
  const { gstinCheckChar } = await import('@qademy/shared');
  const gstin = `29${pan}1Z${gstinCheckChar(`29${pan}1Z`)}`;
  const cardsBefore = cards();

  assert.deepEqual((await api('GET', '/instructor/verification', { session: a.session })).body, { verification: null });
  const res = await submit(a.session, { legalName: ' TB  Asha Rao ', pan: pan.toLowerCase(), gstin });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, 'IN_REVIEW');
  assert.equal(res.body.legalName, 'TB Asha Rao');
  assert.equal(res.body.pan, masked(pan));
  assert.equal(res.body.gstin, `29${masked(pan)}${gstin.slice(12)}`, 'the GSTIN holds the PAN, so it is masked too');
  assert.equal((await api('GET', '/instructor/status', { session: a.session })).body.profile.verification, 'IN_REVIEW');

  // The row keeps the PAN only encrypted; the card under a new random name.
  const row = await prisma.instructorVerification.findUniqueOrThrow({ where: { userId: a.user.id } });
  const { panEncrypted, panHash, gstin: keptGstin, ...rest } = row;
  assert.ok(!JSON.stringify(rest).includes(pan.slice(5, 9)) && !panEncrypted.includes(pan) && !panHash.includes(pan), 'no column holds the PAN in the clear');
  assert.equal(keptGstin, gstin, 'the GSTIN is public business data, kept as given');
  assert.equal(row.panCheck, 'MATCH');
  assert.equal(row.panCheckName, 'TB ASHA RAO');
  assert.match(row.documentFile, /^[a-f0-9]{24}\.png$/);
  assert.deepEqual(cards().filter((f) => !cardsBefore.includes(f)), [row.documentFile]);
  const [sent] = await waitForMail(a.email, { subject: 'We have your identity and tax details' });
  assert.ok(sent.text.includes(masked(pan)) && !sent.text.includes(pan));

  // The finance admin's list, the details (full PAN, audit-logged) and the card.
  const list = await api('GET', '/admin/verifications', { session: s.finance });
  assert.equal(list.status, 200);
  const item = list.body.items.find((i) => i.userId === a.user.id);
  assert.deepEqual({ ...item, submittedAt: undefined }, { userId: a.user.id, name: a.user.name, email: a.email, legalName: 'TB Asha Rao', pan: masked(pan), status: 'IN_REVIEW', panCheck: 'MATCH', panUsedElsewhere: false, submittedAt: undefined, decidedAt: null });
  assert.ok(list.body.waiting >= 1);
  const detail = await api('GET', `/admin/verifications/${a.user.id}`, { session: s.finance });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.panFull, pan);
  assert.equal(detail.body.documentType, 'image/png');
  assert.deepEqual(detail.body.samePan, []);
  assert.ok(await prisma.auditLog.findFirst({ where: { action: 'instructor.verification.view', actorId: s.financeId, targetId: a.user.id } }), 'opening the details is logged');
  const card = await getCard(s.finance, a.user.id);
  assert.equal(card.status, 200);
  assert.equal(card.headers.get('content-type'), 'image/png');
  assert.match(card.headers.get('cache-control'), /no-store/);
  assert.equal(card.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(card.bytes.equals(PNG));

  // Approve: verified, the card deleted, the instructor told.
  const ok = await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: {} });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.status, 'VERIFIED');
  assert.equal(ok.body.documentType, null);
  assert.equal(ok.body.decidedBy, TEST_FINANCE.name);
  assert.ok(!cards().includes(row.documentFile), 'the card file is deleted');
  assert.equal((await getCard(s.finance, a.user.id)).status, 404);
  const status = (await api('GET', '/instructor/status', { session: a.session })).body.profile;
  assert.equal(status.verification, 'VERIFIED');
  assert.ok(status.verifiedAt);
  const note = await prisma.notification.findFirst({ where: { userId: a.user.id, type: 'verification.approved' } });
  assert.equal(note?.link, '/instructor/verification');
  const [done] = await waitForMail(a.email, { subject: 'Your identity and tax details are verified' });
  assert.match(done.text, /copy of your PAN card has been deleted/);

  const audit = await prisma.auditLog.findMany({ where: { targetId: a.user.id, action: { startsWith: 'instructor.verification.' } }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual([...new Set(audit.map((e) => e.action))], ['instructor.verification.submit', 'instructor.verification.view', 'instructor.verification.approve']);
  assert.ok(!JSON.stringify(audit).includes(pan), 'the audit log has only the masked PAN');
  assert.equal(audit.find((e) => e.action === 'instructor.verification.approve').after.documentDeleted, true);

  const again = await submit(a.session, { legalName: 'TB Asha Rao', pan });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'ALREADY_VERIFIED');
});

tc('API-VER-02', async () => {
  const learner = await createAccount('ver-learner');
  made.add(learner.user.id);
  const a = await instructor('ver-bad');
  const pan = newPan();
  const cardsBefore = cards();

  assert.equal((await submit(null, { legalName: 'TB Bad', pan })).status, 401);
  assert.equal((await submit(learner.session, { legalName: 'TB Bad', pan })).status, 403);

  const empty = await submit(a.session, {}, null);
  assert.equal(empty.status, 400);
  assert.equal(empty.body.code, 'BAD_VERIFICATION');
  assert.equal(empty.body.problems.length, 3, 'the name, the PAN and the card');
  const bad = await submit(a.session, { legalName: 'TB Bad', pan: 'ABCDE1234F', gstin: '27ABCPE1234F1Z' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.problems.length, 2, 'a PAN whose fourth letter is no holder type, and a 14-character GSTIN');
  assert.match((await submit(a.session, { legalName: 'TB Bad', pan }, null)).body.message, /Add a photo or PDF of your PAN card/);
  assert.match((await submit(a.session, { legalName: 'TB Bad', pan }, { data: GIF, type: 'image/png', name: 'pan.png' })).body.message, /JPEG or PNG photo, or a PDF/, 'the bytes decide, not the name or type');
  const big = await submit(a.session, { legalName: 'TB Bad', pan }, { data: Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]), type: 'image/png', name: 'big.png' });
  assert.ok([400, 413].includes(big.status), `a 6 MB card is refused (${big.status})`);
  assert.equal(await prisma.instructorVerification.count({ where: { userId: a.user.id } }), 0, 'nothing saved');
  assert.deepEqual(cards().filter((f) => !cardsBefore.includes(f)), [], 'no file left behind');

  // Only finance and super admins reach the review.
  assert.equal((await api('GET', '/admin/verifications')).status, 401);
  for (const session of [learner.session, a.session, s.moderator, s.support]) assert.equal((await api('GET', '/admin/verifications', { session })).status, 403);
  assert.equal((await api('GET', `/admin/verifications/${a.user.id}`, { session: s.support })).status, 403);
  assert.equal((await getCard(s.moderator, a.user.id)).status, 403);
  assert.equal((await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.support, body: {} })).status, 403);
  assert.equal((await api('GET', '/admin/verifications', { session: s.finance })).status, 200);
  assert.equal((await api('GET', '/admin/verifications?status=VERIFIED', { session: s.superAdmin })).status, 200);
  assert.equal((await api('GET', `/admin/verifications/${a.user.id}`, { session: s.finance })).status, 404, 'no details given');
  assert.equal((await api('POST', `/admin/verifications/${s.financeId}/approve`, { session: s.finance, body: {} })).status, 403, 'not on your own details');
  assert.equal((await api('POST', `/admin/verifications/${s.financeId}/reject`, { session: s.finance, body: { note: 'Trying to decide on my own details' } })).status, 403);
});

tc('API-VER-03', async () => {
  const a = await instructor('ver-back');
  const unknown = newPan('0000');
  const first = await submit(a.session, { legalName: 'TB Ravi Kumar', pan: unknown });
  assert.equal(first.status, 200);
  const firstCard = (await prisma.instructorVerification.findUniqueOrThrow({ where: { userId: a.user.id } })).documentFile;
  assert.equal((await api('GET', `/admin/verifications/${a.user.id}`, { session: s.finance })).body.panCheck, 'NOT_FOUND');

  const approve = await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: { note: 'Looks right to me on the card' } });
  assert.equal(approve.status, 400);
  assert.equal(approve.body.code, 'CANNOT_APPROVE');
  assert.equal((await api('POST', `/admin/verifications/${a.user.id}/reject`, { session: s.finance, body: { note: 'Wrong' } })).status, 400, 'a reason of 5 characters');
  const reason = 'This PAN is not in the Income Tax register. Check it against your PAN card.';
  const back = await api('POST', `/admin/verifications/${a.user.id}/reject`, { session: s.finance, body: { note: reason } });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  assert.equal(back.body.status, 'REJECTED');
  assert.ok(!cards().includes(firstCard), 'the card is deleted when sent back');
  const mine = (await api('GET', '/instructor/verification', { session: a.session })).body.verification;
  assert.deepEqual([mine.status, mine.reason], ['REJECTED', reason]);
  assert.equal((await prisma.notification.findFirst({ where: { userId: a.user.id, type: 'verification.rejected' } }))?.body, reason);
  const [mail] = await waitForMail(a.email, { subject: 'Please check your identity and tax details' });
  assert.ok(mail.text.includes(reason));
  assert.equal((await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: {} })).status, 409, 'nothing to decide until sent again');

  // Sent again with a PAN registered to another name: approving needs a note.
  const other = newPan('9999');
  const again = await submit(a.session, { legalName: 'TB Ravi Kumar', pan: other });
  assert.equal(again.body.status, 'IN_REVIEW');
  assert.equal(again.body.reason, null);
  const second = await prisma.instructorVerification.findUniqueOrThrow({ where: { userId: a.user.id } });
  assert.notEqual(second.documentFile, firstCard);
  assert.ok(cards().includes(second.documentFile));
  assert.equal(second.panCheck, 'MISMATCH');
  const noNote = await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: {} });
  assert.equal(noNote.status, 400);
  assert.match(noNote.body.message, /registered to another name/);

  // A second instructor gives the same PAN: both are flagged.
  const b = await instructor('ver-same');
  assert.equal((await submit(b.session, { legalName: 'TB Someone Else', pan: other })).status, 200);
  const list = (await api('GET', '/admin/verifications', { session: s.finance })).body.items;
  assert.equal(list.find((i) => i.userId === a.user.id).panUsedElsewhere, true);
  assert.equal(list.find((i) => i.userId === b.user.id).panUsedElsewhere, true);
  const bDetail = (await api('GET', `/admin/verifications/${b.user.id}`, { session: s.finance })).body;
  assert.deepEqual(bDetail.samePan.map((x) => x.userId), [a.user.id]);

  const note = 'Register name is the instructor’s name before marriage; the card shows both.';
  const ok = await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: { note } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual([ok.body.status, ok.body.decisionNote], ['VERIFIED', note]);
  assert.ok(!cards().includes(second.documentFile));
  assert.equal((await api('POST', `/admin/verifications/${a.user.id}/approve`, { session: s.finance, body: { note } })).status, 409, 'deciding twice');
  assert.equal((await api('POST', `/admin/verifications/${a.user.id}/reject`, { session: s.finance, body: { note } })).status, 409);
});

tc('API-VER-04', async () => {
  const a = await instructor('ver-private');
  const pan = newPan('4321');
  assert.equal((await submit(a.session, { legalName: 'TB Meera Iyer', pan })).status, 200);

  const data = await api('GET', '/account/export', { session: a.session });
  assert.equal(data.status, 200);
  const details = data.body.teaching.identityAndTaxDetails;
  assert.deepEqual({ ...details, givenAt: undefined }, { status: 'IN_REVIEW', nameOnPanCard: 'TB Meera Iyer', pan: masked(pan), gstin: null, panCheck: 'MATCH', givenAt: undefined, decidedAt: null });
  assert.ok(!JSON.stringify(data.body).includes(pan), 'the data download never has the full PAN');

  const account = await api('GET', `/admin/users/${a.user.id}`, { session: s.support });
  assert.equal(account.status, 200);
  assert.deepEqual({ ...account.body.teaching.verification, submittedAt: undefined }, { status: 'IN_REVIEW', pan: masked(pan), submittedAt: undefined });
  assert.ok(!JSON.stringify(account.body).includes(pan), 'support sees it masked');
  const audit = await prisma.auditLog.findMany({ where: { OR: [{ targetId: a.user.id }, { actorId: a.user.id }] } });
  assert.ok(audit.length > 0 && !JSON.stringify(audit).includes(pan));

  // Deleting the account deletes the details and the card waiting for review.
  const card = (await prisma.instructorVerification.findUniqueOrThrow({ where: { userId: a.user.id } })).documentFile;
  assert.ok(cards().includes(card));
  const del = await api('POST', '/account/delete', { session: a.session, body: { password: a.password } });
  assert.equal(del.status, 200, JSON.stringify(del.body));
  assert.equal(await prisma.instructorVerification.count({ where: { userId: a.user.id } }), 0);
  assert.ok(!cards().includes(card), 'the card file is deleted');
});

tc('UI-54', async () => {
  const a = await instructor('ver-ui');
  s.ui = { ...a, pan: newPan('2468') };
  const { gstinCheckChar } = await import('@qademy/shared');
  const first14 = `27${s.ui.pan}1Z`;
  const right = gstinCheckChar(first14);
  const j = await journey('UI-54', { session: a.session });
  try {
    const { page } = j;
    await j.go('/instructor');
    await page.getByText('Before your first payout, Qademy checks your identity and tax details.').waitFor();
    await j.step('My courses asks for the identity and tax details');
    await page.getByRole('link', { name: 'Give your PAN details' }).click();
    await page.waitForURL('**/instructor/verification');
    await page.getByRole('heading', { name: 'Identity and tax details', level: 1 }).waitFor();

    await page.getByRole('button', { name: 'Send for verification' }).click();
    const alert = page.getByRole('form', { name: 'Identity and tax details' }).getByRole('alert');
    await alert.waitFor();
    const listed = await alert.getByRole('listitem').allTextContents();
    assert.equal(listed.length, 3, listed.join(' | '));
    assert.match(listed.join(' '), /name exactly as it is on your PAN card.*10-character PAN.*photo or PDF of your PAN card/);
    await j.step('The empty form lists the name, the PAN and the card');

    await page.getByLabel('Name as on your PAN card').fill('TB Asha Rao');
    await page.getByLabel('PAN', { exact: true }).fill(s.ui.pan.toLowerCase());
    await page.getByLabel(/GSTIN/).fill(first14 + (right === 'A' ? 'B' : 'A'));
    await page.getByLabel('Your PAN card', { exact: true }).setInputFiles({ name: 'pan-card.png', mimeType: 'image/png', buffer: cardPng() });
    await page.getByRole('button', { name: 'Send for verification' }).click();
    await page.getByText('This GSTIN’s last character doesn’t match the rest.').waitFor();
    assert.equal(await page.getByLabel('PAN', { exact: true }).inputValue(), s.ui.pan, 'the PAN is shown in capitals');
    await j.step('A GSTIN with a wrong last character is refused');

    await page.getByLabel(/GSTIN/).fill(first14 + right);
    await page.getByRole('button', { name: 'Send for verification' }).click();
    await page.waitForURL('**/instructor/verification?sent=1');
    await page.getByText('Thank you: your details were sent.').waitFor();
    const box = page.getByLabel('Your details');
    await box.getByText('Waiting for review').waitFor();
    assert.ok(await box.getByText(masked(s.ui.pan), { exact: true }).isVisible());
    assert.ok(await box.getByText(`27${masked(s.ui.pan)}1Z${right}`).isVisible(), 'the GSTIN masked like the PAN');
    assert.equal(await page.getByLabel(/GSTIN/).inputValue(), '', 'the form to send again starts empty, not with the masked GSTIN');
    assert.ok(!(await page.content()).includes(s.ui.pan), 'the full PAN is not on the page');
    await j.step('Sent: waiting for review, the PAN masked', { fullPage: true });

    await j.go('/instructor');
    await page.getByRole('heading', { name: 'My courses' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Give your PAN details' }).count(), 0, 'no longer asked');
    await j.step('My courses no longer asks');
  } finally {
    await j.close();
  }
});

tc('UI-55', async () => {
  assert.ok(s.ui, 'UI-54 ran first');
  const j = await journey('UI-55', { session: s.finance });
  try {
    const { page } = j;
    await j.go('/admin');
    const card = page.getByRole('link', { name: /Instructor verification/ });
    await card.waitFor();
    assert.match(await card.innerText(), /\d+ instructors? waiting/);
    assert.equal(await page.getByRole('link', { name: /Course review|Users|Audit log/ }).count(), 0, 'finance sees only its own card');
    await j.step('Admin, as a finance admin: the Instructor verification card');
    await card.click();
    await page.waitForURL('**/admin/verifications');
    const row = page.getByRole('row').filter({ hasText: s.ui.email });
    await row.waitFor();
    assert.ok(await row.getByText(masked(s.ui.pan)).isVisible());
    assert.ok(await row.getByText('PAN registered to this name').isVisible());
    await j.step('The list: the instructor, the PAN masked and the check’s result');

    await row.getByRole('link').first().click();
    await page.waitForURL(`**/admin/verifications/${s.ui.user.id}`);
    await page.getByText(s.ui.pan, { exact: true }).waitFor();
    const img = page.getByRole('img', { name: /PAN card given by/ });
    await img.waitFor();
    assert.equal(await img.evaluate((el) => el.complete && el.naturalWidth), 320, 'the card is shown');
    await j.step('The details: the full PAN beside the PAN card', { fullPage: true });

    await page.getByRole('button', { name: 'Approve' }).click();
    await page.getByText(/^Verified by Test Finance/).waitFor();
    await page.getByText('The copy of the PAN card was deleted when the decision was made.').waitFor();
    await j.step('Approved: verified, and the card deleted');

    await j.context.clearCookies();
    await j.context.addCookies([{ name: 'qademy_session', value: s.ui.session, url: WEB }]);
    await j.go('/instructor/verification');
    await page.getByLabel('Your details').getByText('Verified', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Send/ }).count(), 0, 'no form once verified');
    await j.step('The instructor sees Verified');
  } finally {
    await j.close();
  }
});
