/** How Qademy is doing (NFR-010, NFR-016), suite UT-SYS: what counts as a problem, the logs, and the checker outside. */
import assert from 'node:assert/strict';
import { addTotals, countRequest, logLine, logsAsJson, noRequests, scrubLog, systemProblems, takeOverConsole, timeOf, traffic } from '@qademy/shared';
import { decide, look, REMIND_MS, uptime } from '../../scripts/watch.mjs';
import { tc } from '../scripts/tc.mjs';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const well = () => ({
  checkedAt: new Date(NOW).toISOString(),
  parts: ['database', 'redis', 'search', 'worker'].map((name) => ({ name, state: 'up', ms: 1 })),
  queues: [{ name: 'email', waiting: 0, active: 0, delayed: 0, failed: 3, waitedMs: 0 }],
  lastFive: { requests: 100, faults: 0, half: 25, most: 200 },
  lastHour: { requests: 100, faults: 0, half: 25, most: 200 },
  backup: { watched: true, madeAt: '2027-01-10T00:00:00Z' },
});

tc('UT-SYS-01', () => {
  const keys = (change) => systemProblems({ ...well(), ...change }, NOW).map((p) => p.key);
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ parts: [{ name: 'database', state: 'down', ms: null }, { name: 'search', state: 'off', ms: null }] }), ['down:database']);
  const queue = (name, min) => ({ queues: [{ name, waiting: 4, active: 1, delayed: 0, failed: 0, waitedMs: min * 60_000 }] });
  assert.deepEqual([keys(queue('email', 14)), keys(queue('email', 16)), keys(queue('video-captions', 60)), keys(queue('video-captions', 121))], [[], ['waiting:email'], [], ['waiting:video-captions']]);
  const five = (requests, faults, most = 200) => ({ lastFive: { requests, faults, half: 25, most } });
  assert.deepEqual([keys(five(9, 9)), keys(five(1000, 40)), keys(five(100, 10))], [[], [], ['faults']], 'a few faults, or few among many, are not an alarm');
  assert.deepEqual([keys(five(49, 0, 5000)), keys(five(50, 0, 2000)), keys(five(50, 0, 5000)), keys(five(50, 0, -1)), keys(five(50, 0, null))], [[], [], ['slow'], ['slow'], []]);
  const backup = (madeAt, watched = true) => ({ backup: { watched, madeAt } });
  assert.deepEqual([keys(backup('2027-01-09T07:59:00Z')), keys(backup('2027-01-09T08:01:00Z')), keys(backup(null)), keys(backup(null, false))], [['backup'], [], ['backup'], []]);
});

tc('UT-SYS-02', () => {
  const a = noRequests();
  for (let i = 0; i < 90; i++) countRequest(a, 200, 20);
  const b = noRequests();
  for (let i = 0; i < 10; i++) countRequest(b, 503, 7000);
  countRequest(b, 200, null);
  const all = addTotals([a, b]);
  assert.deepEqual([all.requests, all.faults, timeOf(all, 0.5), timeOf(all, 0.9), timeOf(all, 0.95)], [101, 10, 25, 25, Infinity]);
  assert.deepEqual(traffic(all), { requests: 101, faults: 10, half: 25, most: -1 });
  assert.deepEqual(traffic(noRequests()), { requests: 0, faults: 0, half: null, most: null });
});

tc('UT-SYS-03', () => {
  const line = JSON.parse(logLine('api', 'warn', 'No answer for asha@example.com\nsecond line', { request: 'r1', ms: 5 }, new Date(NOW)));
  assert.deepEqual(line, { time: '2027-01-10T10:00:00.000Z', level: 'warn', service: 'api', request: 'r1', ms: 5, message: 'No answer for [email]\nsecond line' });
  assert.deepEqual([logsAsJson({}), logsAsJson({ NODE_ENV: 'production' }), logsAsJson({ LOG_FORMAT: 'JSON' }), logsAsJson({ NODE_ENV: 'production', LOG_FORMAT: 'text' })], [false, true, true, false]);

  const printed = [];
  const lines = [];
  const sent = [];
  const make = () => Object.fromEntries(['log', 'info', 'warn', 'error'].map((m) => [m, (...args) => printed.push(args)]));
  const c = make();
  takeOverConsole(c, 'worker', { json: true, write: (l) => lines.push(l), send: (level, message) => sent.push([level, message]) });
  c.log('Video %s', { id: 1 });
  c.error('Failed:', new Error('for asha@example.com'));
  assert.equal(printed.length, 0);
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => l.endsWith('\n') && l.trim().split('\n').length === 1), 'one line each, stack and all');
  assert.doesNotMatch(lines.join(''), /asha/);
  assert.deepEqual(sent.map(([level]) => level), ['info', 'error']);
  const plain = make();
  takeOverConsole(plain, 'worker', { json: false, write: () => assert.fail('text stays text'), send: () => { throw new Error('no'); } });
  plain.warn('a', 1);
  assert.deepEqual(printed, [['a', 1]]);

  const log = scrubLog({ level: 'info', message: 'to asha@example.com', attributes: { request: 'r1', 'sentry.release': 'x', 'server.address': 'host', 'user.email': 'asha@example.com', body: '{}' } });
  assert.deepEqual(log, { level: 'info', message: 'to [email]', attributes: { request: 'r1', 'sentry.release': 'x' } });
});

tc('UT-SYS-04', async () => {
  // What the checker sees.
  const answers = (page, health) => async (url) => {
    const a = url.endsWith('/health') ? health : page;
    if (!a) throw new Error('refused');
    return { ok: a[0] < 400, status: a[0], text: async () => a[1], json: async () => JSON.parse(a[1]) };
  };
  const seen = async (page, health) => {
    const { problems, up } = await look('https://x', 't', answers(page, health));
    return [problems.map((p) => p.key), up];
  };
  const page = [200, 'Qademy'];
  assert.deepEqual(await seen(page, [200, '{"status":"ok"}']), [[], true]);
  assert.deepEqual(await seen(null, null), [['site'], false]);
  assert.deepEqual(await seen([200, 'parked'], null), [['site'], false], 'another page at the address');
  assert.deepEqual(await seen([500, 'Qademy'], null), [['site'], false]);
  assert.deepEqual(await seen(page, null), [['api'], false]);
  assert.deepEqual(await seen(page, [500, '{}']), [['api'], false]);
  assert.deepEqual(await seen(page, [503, '{"status":"problems","problems":[{"key":"down:search","text":"s"}]}']), [['down:search'], true]);
  assert.deepEqual(await seen(page, [503, '{"status":"problems","problems":[{"key":"down:database","text":"d"}]}']), [['down:database'], false]);
  assert.deepEqual(await seen(page, [503, '{"status":"problems"}']), [['health'], true], 'without the token');

  // What it tells: at the second look, again after six hours, and when it is over.
  const bad = { problems: [{ key: 'site', text: 'The site doesn’t answer.' }], up: false };
  const good = { problems: [], up: true };
  let state = {};
  const at = (view, minutes) => {
    const d = decide(state, view, NOW + minutes * 60_000);
    state = d.state;
    return d.tell;
  };
  assert.deepEqual([at(bad, 0), at(good, 1)], [[], []], 'once is a hiccup');
  assert.deepEqual([at(bad, 2), at(bad, 3), at(bad, 4)], [[], ['The site doesn’t answer.'], []]);
  assert.deepEqual(at(bad, 3 + REMIND_MS / 60_000), ['Still: The site doesn’t answer.']);
  assert.deepEqual(at(good, 4 + REMIND_MS / 60_000), ['Over, after 362 min: The site doesn’t answer.']);
  assert.deepEqual(state.months, { '2027-01': { looks: 7, down: 5 } });
  assert.equal(uptime({ looks: 1000, down: 1 }), 99.9);
});
