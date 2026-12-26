/**
 * Status, logs, alerts and the second backup (NFR-010, NFR-016) (API-SYS-01 to 03, UI-185).
 *
 * Faults are made in a second API process, on its own port, so the one being tested against stays whole.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEST_MODERATOR, TEST_SUPER_ADMIN } from '@qademy/db/dist/test-fixtures.js';
import { tc } from '../scripts/tc.mjs';
import { axeViolations, describeViolations } from './a11y.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { API, WEB, api, assertStackUp, login, prisma, sleep } from './helpers.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TOKEN = 'tb-status-token';
const folder = mkdtempSync(join(tmpdir(), 'qademy-tb-status-'));
const s = {};
let second;

before(async () => {
  await assertStackUp();
  s.super = (await login(TEST_SUPER_ADMIN.email, TEST_SUPER_ADMIN.password)).session.value;
  s.mod = (await login(TEST_MODERATOR.email, TEST_MODERATOR.password)).session.value;
  // It logs as a live site does, has no search engine to talk to, and sends no reports.
  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: join(ROOT, 'apps', 'api'),
    env: { ...process.env, API_PORT: '4012', LOG_FORMAT: 'json', HEALTH_TOKEN: TOKEN, MEILI_HOST: 'http://127.0.0.1:9', ERROR_DSN_API: '' },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  second = { child, base: 'http://localhost:4012/api', log: '' };
  child.stdout.on('data', (d) => (second.log += d));
  for (const until = Date.now() + 60_000; ; await sleep(300)) {
    if (await fetch(`${second.base}/health`).then((r) => r.ok, () => false)) break;
    if (child.exitCode !== null || Date.now() > until) throw new Error('A second API did not start.');
  }
});
after(async () => {
  second?.child.kill();
  rmSync(folder, { recursive: true, force: true });
  await closeBrowser();
  saveEvidence();
  await prisma.$disconnect();
});

const health = async (url, token) => {
  const res = await fetch(url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return [res.status, await res.json()];
};

tc('API-SYS-01', async () => {
  assert.deepEqual(await health(`${API}/health/full`), [200, { status: 'ok' }], 'start the worker too');
  assert.deepEqual(await health(`${WEB}/health`), [200, { status: 'ok' }]);
  assert.deepEqual(await health(`${second.base}/health/full`), [503, { status: 'problems' }]);
  assert.deepEqual(await health(`${second.base}/health/full`, 'a guess'), [503, { status: 'problems' }]);
  const [status, body] = await health(`${second.base}/health/full`, TOKEN);
  assert.equal(status, 503);
  assert.deepEqual(body.problems, [{ key: 'down:search', text: 'Search doesn’t answer.' }]);
  assert.equal((await health(`${second.base}/health`))[0], 200, 'nothing restarts it because of that');
});

tc('API-SYS-02', async () => {
  const res = await fetch(`${second.base}/catalog/courses/no-such-course?q=asha%40example.com`);
  const number = res.headers.get('x-request-id');
  assert.match(number, /^[0-9a-f-]{36}$/);
  await sleep(300);
  const lines = second.log.trim().split('\n').map((l) => (l.startsWith('{') ? JSON.parse(l) : assert.fail(`not JSON: ${l}`)));
  const line = lines.find((l) => l.request === number && l.context === 'request');
  assert.equal(line.status, res.status);
  assert.match(line.route, /^GET \/api\/catalog\/courses\/:\w+$/);
  assert.ok(line.ms >= 0 && line.service === 'api' && line.level === 'info');
  assert.doesNotMatch(second.log, /asha/);
});

const backup = (env) =>
  new Promise((done) => {
    const child = spawn(process.execPath, ['scripts/backup.mjs'], { cwd: ROOT, env: { ...process.env, COURSES_DIR: '', COURSE_PREVIEWS_DIR: '', COURSE_ARCHIVE_DIR: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => done({ code, out }));
  });

tc('API-SYS-03', async () => {
  const [first, other, uploads] = ['first', 'other', 'uploads'].map((n) => join(folder, n));
  mkdirSync(other);
  mkdirSync(uploads);
  writeFileSync(join(uploads, 'photo.txt'), 'a photo');
  const env = { BACKUP_DIR: first, UPLOADS_DIR: uploads, PG_CONTAINER: process.env.PG_CONTAINER || 'qademy-postgres-1' };
  const made = await backup({ ...env, BACKUP_COPY_TO: other });
  assert.equal(made.code, 0, made.out);
  const [name] = readdirSync(other);
  assert.deepEqual(readdirSync(join(other, name)).sort(), ['database.dump', 'manifest.json', 'uploads.tar.gz']);
  assert.deepEqual(readFileSync(join(other, name, 'database.dump')), readFileSync(join(first, name, 'database.dump')));
  const missing = await backup({ ...env, BACKUP_COPY_TO: join(folder, 'not-there') });
  assert.equal(missing.code, 1);
  assert.match(missing.out, /isn’t there/);
  assert.ok(!existsSync(join(folder, 'not-there')));
  assert.equal(readdirSync(first).length, 2, 'the backup itself is kept');
});

tc('UI-185', async () => {
  assert.equal((await api('GET', '/admin/system', { session: s.mod })).status, 403);
  const j = await journey('UI-185', { session: s.super });
  const p = j.page;
  const main = p.getByRole('main');
  const accessible = async () => {
    const found = await axeViolations(p);
    assert.deepEqual(found, [], describeViolations(found));
  };
  try {
    await j.go('/admin');
    await main.getByRole('link', { name: /^System/ }).click();
    await main.getByRole('heading', { name: 'System', level: 1 }).waitFor();
    await main.getByText('Everything works').waitFor();
    assert.equal(await main.getByText(/^Working/).count(), 4, 'database, Redis, search and worker');
    const jobs = main.getByRole('region', { name: 'Background jobs' });
    await jobs.getByRole('rowheader', { name: 'email', exact: true }).waitFor();
    const hour = main.getByRole('row', { name: /^Last hour/ });
    assert.ok(Number((await hour.getByRole('cell').first().innerText()).replace(/\D/g, '')) > 0, 'requests are counted');
    await accessible();
    await j.step('How Qademy is doing');
    await p.setViewportSize({ width: 320, height: 700 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing scrolls sideways');
    await accessible();
    await j.step('On a phone');
  } catch (err) {
    await j.step('FAILED here').catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
