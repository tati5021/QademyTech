/** Error reports to GlitchTip (NFR-016), suite UT-ERR: what they may contain, and that each program sends them. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { clientError, clientReporter, errorTracking, parseDsn, problemKey, reportLimiter, scrubEvent, scrubPath, scrubText } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const KEY = 'a'.repeat(32);

/** A stand-in for GlitchTip: keeps the events it is sent. */
async function receiver() {
  const events = [];
  const server = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', () => {
      const raw = Buffer.concat(parts);
      const lines = (req.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw).toString('utf8').trim().split('\n');
      for (let i = 1; i + 1 < lines.length; i += 2) if (JSON.parse(lines[i]).type === 'event') events.push({ path: req.url, auth: req.headers['x-sentry-auth'], event: JSON.parse(lines[i + 1]) });
      res.end('{}');
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { events, dsn: `http://${KEY}@127.0.0.1:${server.address().port}/7`, close: () => new Promise((r) => server.close(r)) };
}

/** Runs a program of ours with reports switched on, and gives its exit code. */
const run = (code, env) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, ['--input-type=commonjs', '-e', code], { cwd: new URL('../..', import.meta.url), env: { ...process.env, NODE_ENV: 'test', ...env }, stdio: 'ignore' });
    child.on('close', resolve);
  });

tc('UT-ERR-01', () => {
  const cases = {
    'No account for asha.rao+x@example.co.in here': 'No account for [email] here',
    'connect postgres://qademy:s3cret@db:5432/q failed': 'connect postgres://[hidden]@db:5432/q failed',
    'GET https://qademy.in/reset?token=abc123#x failed': 'GET https://qademy.in/reset failed',
    'authorization: Bearer abc.def-ghi': 'authorization: [hidden] [hidden]',
    '{"password":"Tb#12 x9","n":1}': '{"password":[hidden],"n":1}',
    'otp=482913 for +91 98765 43210': 'otp=[hidden] for [phone]',
    'PAN ABCDE1234F of 9876543210': 'PAN [pan] of [phone]',
    'from 203.0.113.7 at 1767225600000': 'from [ip] at 1767225600000',
    'Cannot read properties of undefined (reading \'title\')': 'Cannot read properties of undefined (reading \'title\')',
  };
  for (const [text, want] of Object.entries(cases)) if (!text.startsWith('authorization')) assert.equal(scrubText(text), want);
  assert.doesNotMatch(scrubText('authorization: Bearer abc.def-ghi'), /abc|ghi/);
  assert.doesNotMatch(scrubText(`key ${'a1'.repeat(20)} and eyJhbGciOi.eyJzdWIi.sig-na_ture`), /a1a1|eyJ/);
  // Prisma puts the whole query in its message, names and all.
  const prisma = 'Invalid `prisma.user.create()` invocation:\n\n{\n  data: {\n    name: "Asha Rao",\n    bio: "My words"\n  }\n}\n\nArgument `email` is missing.';
  assert.equal(scrubText(prisma), 'Invalid prisma.user.create(): Argument `email` is missing.');
  // While developing it shows our code instead, and a log line may come first.
  assert.equal(
    scrubText('Not sent: \nInvalid `db_1.prisma.course.findMany()` invocation in\nD:\\q\\a.js:229:46\n\n  226 }\n→ 229 let rows = db_1.prisma.course.findMany(\nCan\'t reach database server at 127.0.0.1:5999'),
    'Not sent: \nInvalid db_1.prisma.course.findMany(): Can\'t reach database server at 127.0.0.1:5999',
  );
});

tc('UT-ERR-02', () => {
  assert.equal(scrubPath('https://qademy.in/learn/python-basics/12?x=1#y'), '/learn/python-basics/[id]');
  assert.equal(scrubPath('/gifts/Ab3dE9xQ'), '/gifts/[id]');
  assert.equal(scrubPath('/admin/users/cmk3x9abc0001'), '/admin/users/[id]');
  assert.equal(scrubPath('/account/3f2b8c1e-1111-4222-8333-abcdefabcdef'), '/account/[id]');
  assert.equal(scrubPath('/unsubscribe/asha@example.com'), '/unsubscribe/[id]');
  assert.equal(scrubPath('/(site)/courses/[slug]'), '/(site)/courses/[slug]');
  assert.equal(problemKey('Payout cmk3x9abc0001xyz was not sent: 502'), problemKey('Payout cmk9z1abd0044abc was not sent: 503'));

  const out = scrubEvent({
    event_id: 'e', level: 'error', user: { id: '1', email: 'a@b.co' }, request: { url: 'https://q/x?token=1', cookies: { s: '1' }, headers: { cookie: 's' }, data: { password: 'p' } },
    server_name: 'host', extra: { body: 'x' }, breadcrumbs: [{ message: 'x' }], modules: { a: '1' }, tags: { route: 'GET /x', mail: 'a@b.co' }, contexts: { runtime: { name: 'node', version: '24' }, app: { x: 1 } },
    exception: { values: [{ type: 'Error', value: 'for a@b.co', stacktrace: { frames: [{ filename: 'a.js?token=1', lineno: 3, vars: { password: 'p' }, context_line: 'boom()' }] } }] },
  });
  assert.deepEqual(out, {
    event_id: 'e', level: 'error', tags: { route: 'GET /x', mail: '[email]' }, contexts: { runtime: { name: 'node', version: '24' } },
    exception: { values: [{ type: 'Error', value: 'for [email]', stacktrace: { frames: [{ filename: 'a.js', lineno: 3, context_line: 'boom()' }] } }] },
  });
});

tc('UT-ERR-03', () => {
  assert.equal(clientError(null), null);
  assert.equal(clientError({ app: 'other', message: 'x' }), null);
  assert.equal(clientError({ app: 'website' }), null, 'nothing to tell');
  const big = clientError({ app: 'mobile', name: '<b>TypeError</b>', message: 'm'.repeat(9999), stack: ['x'], page: 7, platform: 'android 1.0.0<' });
  assert.deepEqual([big.name, big.message.length, big.stack, big.page, big.platform], ['bTypeErrorb', 1000, '', '', 'android 1.0.0']);

  const report = clientReporter('website');
  assert.equal(report(new TypeError('x of a@b.co'), '/gifts/Ab3dE9xQ').message, 'x of [email]');
  assert.equal(report(new TypeError('x of a@b.co'), '/'), null, 'the same problem once');
  assert.equal(report({ message: 'Script error.' }, '/'), null);
  assert.equal(report({ message: 'y', stack: 'at f (chrome-extension://abc/x.js:1:1)' }, '/'), null);
  assert.equal(report(new DOMException('stopped', 'AbortError'), '/'), null);
  for (const m of ['one', 'two', 'three', 'four']) assert.ok(report(new Error(m), '/'));
  assert.equal(report(new Error('five'), '/'), null, 'five problems a visit');

  const allowed = reportLimiter(2, 3);
  assert.deepEqual(['a', 'a', 'a', 'b', 'c'].map((k) => allowed(k, 1000)), [true, true, false, true, false]);
  assert.equal(allowed('a', 61_000), true, 'a new minute');
});

tc('UT-ERR-04', () => {
  assert.deepEqual(parseDsn(`https://${KEY}@errors.example.com/base/12`), { url: 'https://errors.example.com/base/api/12/envelope/', key: KEY });
  for (const dsn of [undefined, '', 'https://errors.example.com/1', 'javascript:alert(1)', `https://${KEY}@host/x`]) assert.equal(parseDsn(dsn), null);
  assert.equal(errorTracking('', 'api', {}), null, 'off without an address');
  const s = errorTracking(`https://${KEY}@h/1`, 'api', { NODE_ENV: 'production', APP_RELEASE: 'abc' });
  assert.deepEqual([s.environment, s.release, s.maxBreadcrumbs, s.initialScope.tags.service], ['production', 'abc', 0, 'api']);
  assert.equal(s.beforeSend({ message: 'to a@b.co', user: { id: 1 } }).user, undefined);
});

tc('UT-ERR-05', async () => {
  const gt = await receiver();
  try {
    // As the API: a fault while answering, one that was logged, answers given on purpose, then a crash.
    const code = `
      const { HttpException } = require('@nestjs/common');
      const { startErrorTracking, ReportingFilter, ReportingLogger } = require('./apps/api/dist/error-tracking.js');
      startErrorTracking();
      const logger = new ReportingLogger();
      require('@nestjs/common').Logger.overrideLogger(logger);
      const http = { isHeadersSent: () => false, reply() {}, end() {} };
      const filter = new ReportingFilter(http);
      const host = { getType: () => 'http', getArgByIndex: () => ({}), switchToHttp: () => ({ getRequest: () => ({ method: 'GET', path: '/api/gifts/Ab3dE9xQ', route: { path: '/api/gifts/:code' }, headers: { cookie: 'qademy=1' } }) }) };
      filter.catch(new TypeError('no gift for asha@example.com'), host);
      for (const status of [400, 404, 429, 503]) filter.catch(new HttpException('told', status), host);
      logger.warn('only a warning');
      logger.error('Payout cmk3x9abc0001xyz was not sent: 500', 'Payouts');
      setTimeout(() => { Promise.reject(new Error('nobody caught this')); }, 300);
      setTimeout(() => process.exit(0), 20000);`;
    const exit = await run(code, { ERROR_DSN_API: gt.dsn });
    assert.equal(exit, 1, 'a crash still stops the API');
    const said = gt.events.map(({ event }) => event.exception?.values.at(-1).value ?? event.message);
    assert.deepEqual([...said].sort(), ['Payout cmk3x9abc0001xyz was not sent: 500', 'no gift for [email]', 'nobody caught this'].sort());
    const fault = gt.events.find(({ event }) => event.tags.route)?.event;
    assert.equal(fault.tags.route, 'GET /api/gifts/:code');
    assert.equal(fault.tags.service, 'api');
    assert.doesNotMatch(JSON.stringify(gt.events), /asha|qademy=1|Ab3dE9xQ/);
    gt.events.length = 0;
    await run(`${code.split('setTimeout')[0]} setTimeout(() => {}, 300)`, { ERROR_DSN_API: '' });
    assert.equal(gt.events.length, 0, 'nothing is sent without an address');
  } finally {
    await gt.close();
  }
});

tc('UT-ERR-06', async () => {
  const gt = await receiver();
  try {
    const worker = `
      const t = require('./apps/worker/dist/error-tracking.js');
      t.startErrorTracking();
      const last = { attemptsMade: 3, opts: { attempts: 3 } };
      if (t.givenUp({ attemptsMade: 1, opts: { attempts: 3 } }, new Error('x')) || !t.givenUp(last, new Error('x')) || !t.givenUp(undefined, new Error('x'))) process.exit(9);
      t.reportError(new Error('mail to asha@example.com failed'), 'email');
      t.flushErrors().then(() => process.exit(0));`;
    assert.equal(await run(worker, { ERROR_DSN_WORKER: gt.dsn }), 0);
    assert.equal(gt.events.length, 1);
    assert.equal(gt.events[0].event.exception.values[0].value, 'mail to [email] failed');
    assert.deepEqual([gt.events[0].event.tags.queue, gt.events[0].event.tags.service], ['email', 'worker']);

    const { forwardClientError, browserName } = await import('../../apps/api/dist/error-tracking.js');
    const report = clientError({ app: 'mobile', name: 'TypeError', message: 'x is not a function', stack: 'TypeError: x is not a function\n    at Lecture (address at index.android.bundle:1:2345)', page: '', platform: 'android 1.0.0' });
    await forwardClientError(report, 'okhttp/4', { ERROR_DSN_MOBILE: gt.dsn });
    const { event, path, auth } = gt.events[1];
    assert.equal(path, '/api/7/envelope/');
    assert.match(auth, new RegExp(`sentry_key=${KEY}`));
    assert.deepEqual([event.tags.service, event.tags.platform], ['mobile', 'android 1.0.0']);
    assert.deepEqual([event.exception.values[0].stacktrace.frames[0].lineno, event.exception.values[0].stacktrace.frames[0].colno], [1, 2345]);
    await forwardClientError(report, '', {}); // no address: nothing happens
    assert.equal(browserName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0'), 'Edge 140');
    assert.equal(browserName('Mozilla/5.0 (iPhone) AppleWebKit/605 (KHTML, like Gecko) Version/18.1 Mobile/15E Safari/604'), 'Safari 18');
    assert.equal(browserName('nobody'), '');
  } finally {
    await gt.close();
  }
});
