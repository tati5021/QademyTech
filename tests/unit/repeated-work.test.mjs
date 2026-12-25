/** Work kept instead of done again for every learner (NFR-009): UT-LOD-01 and UT-LOD-02. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isTimeZone, todayIn } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-LOD-01', async () => {
  const { contentVersion } = await import('@qademy/db');
  const { PlayerService } = await import('../../apps/api/dist/modules/learning/player.service.js');
  const root = mkdtempSync(join(tmpdir(), 'qademy-kept-'));
  const before = process.env.COURSES_DIR;
  process.env.COURSES_DIR = root;
  try {
    const dir = join(root, 'course');
    let clock = 1_700_000_000;
    const write = (file, text) => { writeFileSync(join(dir, file), text); clock += 10; utimesSync(join(dir, file), clock, clock); };
    const course = (html) => `window.QADEMY = { title: 'T', modules: [{ title: 'M', sections: [{ title: 'S', pages: [{ id: 'p1', title: 'P', html: ${JSON.stringify(html)} }] }] }] };`;
    for (const d of ['content', 'js']) mkdirSync(join(dir, d), { recursive: true });
    write('content/a.js', course('<p>Text</p>'));
    write('index.html', '<script src="content/a.js"></script><script src="js/player.js"></script>');
    const player = new PlayerService();
    const first = contentVersion(dir);
    assert.equal(contentVersion(dir), first, 'unchanged');
    assert.equal(player.videoPageIds('course').size, 0);
    assert.equal(player.videoPageIds('course'), player.videoPageIds('course'), 'worked out once');
    // A page's text changes: seen at once.
    write('content/a.js', course('<figure class="qv"><video></video></figure>'));
    assert.ok(contentVersion(dir) > first);
    assert.deepEqual([...player.videoPageIds('course')], ['p1']);
    // index.html names another file: that one counts from then on.
    write('content/b.js', course('<p>Other</p>'));
    const second = contentVersion(dir);
    write('index.html', '<script src="content/b.js"></script><script src="js/player.js"></script>');
    assert.ok(contentVersion(dir) > second);
    assert.equal(player.videoPageIds('course').size, 0);
    rmSync(join(dir, 'content/b.js'));
    assert.doesNotThrow(() => contentVersion(dir), 'a missing file is not a crash');
    // The changed scripts are kept until their file changes.
    write('js/try-it.js', 'workers[key] = new Worker(workerUrl); // one');
    assert.match(player.staticFile(dir, 'js/try-it.js').body, /\/\/ one/);
    write('js/try-it.js', 'workers[key] = new Worker(workerUrl); // two');
    assert.match(player.staticFile(dir, 'js/try-it.js').body, /\/\/ two/);
  } finally {
    if (before === undefined) delete process.env.COURSES_DIR; else process.env.COURSES_DIR = before;
    rmSync(root, { recursive: true, force: true });
  }
});

tc('UT-LOD-02', () => {
  const at = new Date('2026-12-25T20:00:00Z');
  for (let twice = 0; twice < 2; twice++) {
    assert.deepEqual(['Asia/Kolkata', 'Europe/London', 'America/New_York', 'Pacific/Auckland'].map((z) => todayIn(z, at)), ['2026-12-26', '2026-12-25', '2026-12-25', '2026-12-26']);
    for (const good of ['Asia/Kolkata', 'UTC', 'Asia/Calcutta']) assert.equal(isTimeZone(good), true, good);
    for (const bad of ['IST', '+05:30', 'Asia/Nowhere', '', null, undefined, 5, {}, ['Asia/Kolkata']]) assert.equal(isTimeZone(bad), false, String(bad));
  }
  assert.throws(() => todayIn('Asia/Nowhere', at));
});
