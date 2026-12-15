/**
 * Profile editing: photo, name, headline, bio and interests (FR-ACC-005): suite API-PRF, and UI-25.
 *
 * Throwaway accounts are named tb-… and deleted afterwards, with their photo files. The seeded instructor's profile
 * is changed for one check (their photo on a course page) and put back.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before } from 'node:test';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence, settle } from './browser.mjs';
import { API, api, assertStackUp, cleanUp, createAccount, login, page, prisma, WEB } from './helpers.mjs';

/** Where the API keeps photos when UPLOADS_DIR is not set (npm run dev starts it in apps/api). */
const UPLOADS = resolve(process.env.UPLOADS_DIR ?? join(import.meta.dirname, '../../apps/api/uploads'));
const fileOf = (url) => join(UPLOADS, url.replace(/^\/media\//, ''));
const made = new Set();

before(assertStackUp);
after(async () => {
  saveEvidence();
  await closeBrowser();
  // Photo files of throwaway accounts go with them.
  const left = await prisma.user.findMany({ where: { email: { startsWith: 'tb-' }, avatarUrl: { not: null } }, select: { avatarUrl: true } });
  const { rm } = await import('node:fs/promises');
  for (const url of [...made, ...left.map((u) => u.avatarUrl)]) await rm(fileOf(url), { force: true });
  await cleanUp();
  await prisma.$disconnect();
});

/** A real photo: a JPEG with camera and GPS details, wider than tall. */
const photoJpeg = () =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 20, g: 110, b: 100 } } })
    .composite([{ input: Buffer.from('<svg width="300" height="300"><circle cx="150" cy="150" r="140" fill="#f5b731"/></svg>'), left: 300, top: 150 }])
    .withExif({ IFD0: { Make: 'TestCam', Model: 'TB-1' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '17/1 23/1 0/1' } })
    .jpeg()
    .toBuffer();

async function upload(session, data, { name = 'me.jpg', type = 'image/jpeg' } = {}) {
  const form = new FormData();
  form.append('photo', new Blob([data], { type }), name);
  const res = await fetch(`${API}/account/photo`, { method: 'POST', body: form, headers: session ? { cookie: `qademy_session=${encodeURIComponent(session)}` } : {} });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const valid = { name: 'Ada Lovelace', headline: 'Analyst learning machine learning', bio: 'Line one.\n\nLine two.', interests: ['Python', 'Data science'] };

tc('API-PRF-01', async () => {
  assert.equal((await api('PATCH', '/account/profile', { body: valid })).status, 401, 'signed out');
  const acct = await createAccount('prf-edit');
  const s = acct.session;

  // Saved, cleaned: spaces collapsed, blank lines limited, control characters dropped, repeated interests dropped.
  const res = await api('PATCH', '/account/profile', {
    session: s,
    body: { name: '  Ada   Lovelace ', headline: ' Analyst\tlearning  ML ', bio: 'Hello.\r\n\r\n\r\n\r\nI like data.\u0007  ', interests: [' Python', 'python', 'Data science', ''] },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(res.body, { name: 'Ada Lovelace', headline: 'Analyst learning ML', bio: 'Hello.\n\nI like data.', avatarUrl: null, interests: ['Python', 'Data science'] });
  const me = await api('GET', '/auth/me', { session: s });
  assert.equal(me.body.user.name, 'Ada Lovelace');
  assert.equal(me.body.user.initials, 'AL');
  const summary = await api('GET', '/account', { session: s });
  assert.equal(summary.body.profile.headline, 'Analyst learning ML');
  assert.ok(summary.body.interestSuggestions.includes('Python'), 'the catalog subjects are suggested');
  const data = await api('GET', '/account/export', { session: s });
  assert.deepEqual(data.body.account.interests, ['Python', 'Data science'], 'the download has the profile');

  // Rules: a name, at most 60 / 1000 characters, at most 10 interests of 40 characters.
  for (const [field, value, message] of [
    ['name', '   ', 'Enter your name.'],
    ['headline', 'x'.repeat(61), 'Use at most 60 characters.'],
    ['bio', 'x'.repeat(1001), 'Use at most 1000 characters.'],
    ['interests', Array.from({ length: 11 }, (_, i) => `Topic ${i}`), 'Choose at most 10 interests.'],
    ['interests', ['x'.repeat(41)], 'Keep each interest to 40 characters.'],
  ]) {
    const bad = await api('PATCH', '/account/profile', { session: s, body: { ...valid, [field]: value } });
    assert.equal(bad.status, 400, field);
    assert.equal(bad.body.code, 'PROFILE_INVALID', field);
    assert.equal(bad.body.message, message, field);
  }
  assert.equal((await api('PATCH', '/account/profile', { session: s, body: { ...valid, interests: 'Python' } })).status, 400, 'interests must be a list');
  assert.equal((await prisma.user.findUnique({ where: { id: acct.user.id } })).headline, 'Analyst learning ML', 'refused changes save nothing');

  // Empty headline and bio clear them.
  const cleared = await api('PATCH', '/account/profile', { session: s, body: { ...valid, headline: '  ', bio: '', interests: [] } });
  assert.equal(cleared.body.headline, null);
  assert.equal(cleared.body.bio, null);
  assert.deepEqual(cleared.body.interests, []);
});

tc('API-PRF-02', async () => {
  assert.equal((await upload(undefined, await photoJpeg())).status, 401, 'signed out');
  const acct = await createAccount('prf-photo');
  const s = acct.session;

  const original = await photoJpeg();
  assert.ok((await sharp(original).metadata()).exif, 'the test photo has camera and GPS details');
  const first = await upload(s, original);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const url = first.body.avatarUrl;
  assert.match(url, /^\/media\/avatars\/[a-z0-9]+-[a-f0-9]{16}\.webp$/);
  made.add(url);
  assert.equal((await api('GET', '/auth/me', { session: s })).body.user.avatarUrl, url, 'the header gets the photo');

  // Served through the site: a 400 x 400 WebP without camera or GPS details, cached for good.
  const served = await fetch(WEB + url);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/webp');
  assert.match(served.headers.get('cache-control') ?? '', /immutable/);
  const meta = await sharp(Buffer.from(await served.arrayBuffer())).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 400);
  assert.equal(meta.height, 400);
  assert.equal(meta.exif, undefined, 'no camera or GPS details');

  // Not images, other image types and big files are refused, whatever they are called.
  const fake = await upload(s, Buffer.from('<?php echo "hi"; ?>'), { name: 'me.png', type: 'image/png' });
  assert.equal(fake.status, 400);
  assert.equal(fake.body.code, 'PHOTO_NOT_IMAGE');
  const gif = await upload(s, await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).gif().toBuffer(), { name: 'a.gif', type: 'image/gif' });
  assert.equal(gif.body.code, 'PHOTO_NOT_IMAGE', 'GIF is not accepted');
  const big = await upload(s, Buffer.alloc(5 * 1024 * 1024 + 10, 1), { name: 'big.jpg' });
  assert.equal(big.status, 413, 'over 5 MB');
  const missing = await fetch(`${API}/account/photo`, { method: 'POST', body: new FormData(), headers: { cookie: `qademy_session=${encodeURIComponent(s)}` } });
  assert.equal(missing.status, 400);
  assert.equal((await api('GET', '/auth/me', { session: s })).body.user.avatarUrl, url, 'refused uploads keep the photo');

  // A new photo replaces the old one, whose file is removed; removing the photo goes back to initials.
  const png = await sharp({ create: { width: 300, height: 500, channels: 4, background: '#336699' } }).png().toBuffer();
  const second = await upload(s, png, { name: 'me.png', type: 'image/png' });
  assert.equal(second.status, 200);
  made.add(second.body.avatarUrl);
  assert.notEqual(second.body.avatarUrl, url);
  assert.equal((await fetch(WEB + url)).status, 404, 'the old photo is gone');
  assert.ok(!existsSync(fileOf(url)));
  const removed = await api('DELETE', '/account/photo', { session: s });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.avatarUrl, null);
  assert.equal((await fetch(WEB + second.body.avatarUrl)).status, 404);

  // Only names the API writes are served.
  for (const bad of ['../../package.json', 'x.webp', 'abc-0123456789abcdef.png', '%2e%2e%2f.env']) {
    assert.equal((await fetch(`${API}/media/avatars/${bad}`)).status, 404, bad);
  }
  assert.equal((await fetch(`${API}/media/courses/abc-0123456789abcdef.webp`)).status, 404, 'other folders');
});

tc('API-PRF-03', async () => {
  // An instructor's photo, headline and bio show on their course page; put back afterwards. The test instructor
  // teaches an imported course for the test (there after every reseed), which goes back to its own instructor after.
  const email = 'instructor@qademy.test';
  const SLUG = 'python-essentials-2';
  const before = await prisma.user.findFirst({ where: { email }, select: { id: true, name: true, headline: true, bio: true, avatarUrl: true, interests: true } });
  const taughtBy = (await prisma.course.findUniqueOrThrow({ where: { slug: SLUG }, select: { instructorId: true } })).instructorId;
  await prisma.course.update({ where: { slug: SLUG }, data: { instructorId: before.id } });
  const s = (await login(email, 'Teach@2026')).session.value;
  try {
    const photo = await upload(s, await photoJpeg());
    assert.equal(photo.status, 200);
    made.add(photo.body.avatarUrl);
    await api('PATCH', '/account/profile', { session: s, body: { name: before.name, headline: 'TB headline for the course page', bio: 'TB first line.\nTB second line.', interests: before.interests } });
    const course = await page(`/courses/${SLUG}`);
    assert.equal(course.status, 200);
    assert.ok(course.main.includes(photo.body.avatarUrl), 'the photo');
    assert.ok(course.main.includes('TB headline for the course page'), 'the headline');
    assert.ok(course.main.includes('TB first line.\nTB second line.'), 'the bio, with its line break');
    await api('DELETE', '/account/photo', { session: s });
  } finally {
    await prisma.course.update({ where: { slug: SLUG }, data: { instructorId: taughtBy } });
    await prisma.user.update({ where: { id: before.id }, data: { name: before.name, headline: before.headline, bio: before.bio, avatarUrl: before.avatarUrl, interests: before.interests } });
    await api('POST', '/auth/logout', { session: s });
  }
});

tc('UI-25', async () => {
  const acct = await createAccount('prf-ui');
  const j = await journey('UI-25');
  const { page: p } = j;
  try {
    await p.context().addCookies([{ name: 'qademy_session', value: encodeURIComponent(acct.session), url: WEB }]);
    await j.go('/account');
    assert.ok(await p.getByRole('button', { name: 'Upload photo' }).isVisible());
    await j.step('Open Account: Profile with initials, name, headline, bio and interests');

    await p.locator('input[type=file]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await photoJpeg() });
    await p.getByRole('img', { name: 'Your profile photo' }).waitFor();
    const src = await p.getByRole('img', { name: 'Your profile photo' }).getAttribute('src');
    made.add(src);
    await p.locator(`header img[src="${src}"]`).first().waitFor();
    await j.step('Upload a photo: cropped square, and the header shows it too');

    await p.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await p.getByText('Choose a JPEG, PNG or WebP image.').waitFor();
    await j.step('Choose a text file instead: refused');

    await p.getByLabel('Name', { exact: true }).fill('Grace Hopper');
    await p.getByLabel(/^Headline/).fill('x'.repeat(61));
    await p.getByRole('button', { name: 'Save profile' }).click();
    await p.getByText('Use at most 60 characters.').waitFor();
    await j.step('Save a 61-character headline: refused, with a counter');

    await p.getByLabel(/^Headline/).fill('Rear admiral and programmer');
    await p.getByLabel(/^Bio/).fill('I wrote one of the first compilers.\nNow learning Python.');
    await p.getByRole('button', { name: '+ Python' }).click();
    await p.getByLabel('Add an interest').fill('Compilers');
    await p.getByLabel('Add an interest').press('Enter');
    await p.getByRole('button', { name: 'Save profile' }).click();
    await p.getByText('Profile saved.').waitFor();
    await j.step('Fill in headline, bio and two interests (one suggested, one typed) and save');

    const saved = await prisma.user.findUnique({ where: { id: acct.user.id } });
    assert.equal(saved.name, 'Grace Hopper');
    assert.equal(saved.headline, 'Rear admiral and programmer');
    assert.equal(saved.bio, 'I wrote one of the first compilers.\nNow learning Python.');
    assert.deepEqual(saved.interests, ['Python', 'Compilers']);

    await p.reload();
    await settle(p);
    assert.equal(await p.getByLabel(/^Headline/).inputValue(), 'Rear admiral and programmer');
    assert.ok(await p.getByRole('list', { name: 'Your interests' }).getByText('Compilers').isVisible());
    await p.getByRole('link', { name: 'Account: Grace Hopper' }).hover();
    await p.getByRole('navigation', { name: 'Account' }).waitFor();
    assert.ok(await p.getByText('Grace Hopper').first().isVisible());
    await j.step('Reload: everything is kept; the account menu shows the new name and photo');

    await j.go('/account');
    await p.getByRole('button', { name: 'Remove photo' }).click();
    await p.getByRole('button', { name: 'Upload photo' }).waitFor();
    assert.ok(await p.getByLabel('No photo yet: your initials are shown').getByText('GH').isVisible());
    await j.step('Remove the photo: the initials come back');
  } finally {
    await j.close();
  }
});
