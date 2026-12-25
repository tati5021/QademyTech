/**
 * How many learners the API carries at once (NFR-009). It plays learners who are studying: each does something, reads or
 * watches for a while (30 seconds on average), then does the next thing. New actions start on time even when answers are
 * slow, as with real people, so a server that can't keep up shows it.
 *
 *   node tests/tools/load.mjs <pages.json> [learners=1000,2500,5000] [seconds=20] [http://localhost:4100,http://localhost:4101] [web]
 *
 * Only for a copy of the database made for it, on this computer: it writes progress as learners load1 to load10000, whose
 * sessions are "load-token-<n>" (docs/README.md, "Load", says how to make one). It refuses any other server. Several addresses
 * are used in turn, as a load balancer would. With "web" the addresses are the website's instead: the course player's requests go
 * through it, as they do in a browser, and learners open its pages.
 */
import { readFileSync } from 'node:fs';
import { Agent, request } from 'node:http';

const [file, steps = '1000,2500,5000', seconds = '20', bases = 'http://localhost:4100', through] = process.argv.slice(2);
const targets = bases.split(',').map((b) => new URL(b));
if (targets.some((t) => !['localhost', '127.0.0.1'].includes(t.hostname) || ['3000', '4000'].includes(t.port))) throw new Error('Only a copy on this computer, never the usual website or API.');
const pages = JSON.parse(readFileSync(file, 'utf8'));
const slugs = Object.keys(pages); // in the database's order, by which the copy's learners were given their courses
const LEARNERS = 10_000;
const THINK_MS = 30_000;

const agent = new Agent({ keepAlive: true, maxSockets: 2000 });
const pick = (list) => list[Math.floor(Math.random() * list.length)];
let turn = 0;
/** One request: its status and the bytes received, or an error after 10 seconds. */
const ask = (method, path, n, body) =>
  new Promise((done) => {
    const { hostname, port } = targets[turn++ % targets.length];
    const data = body && JSON.stringify(body);
    const headers = { 'accept-encoding': 'gzip', ...(n ? { cookie: `qademy_session=load-token-${n}` } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) };
    const req = request({ hostname, port, method, path: through === 'web' ? path : `/api${path}`, agent, headers, timeout: 10_000 }, (res) => {
      let bytes = 0;
      res.on('data', (d) => { bytes += d.length; });
      res.on('end', () => done({ ok: res.statusCode < 400, status: res.statusCode, bytes }));
      res.on('error', () => done({ ok: false, status: 'cut off' }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => done({ ok: false, status: e.message.slice(0, 40) }));
    req.end(data);
  });
/** One of the two courses each learner of the copy has. */
const courseOf = (n) => slugs[(n + (Math.random() < 0.5 ? 0 : 7)) % slugs.length];

/** What learners do, and how often out of 100. */
const ACTIONS = [
  [40, 'open a page', (n) => { const s = courseOf(n); return ask('POST', `/learning/player/${s}/progress`, n, { pageId: pick(pages[s]) }); }],
  [20, 'video position', (n) => { const s = courseOf(n); return ask('POST', `/learning/player/${s}/position`, n, { pageId: pick(pages[s]), seconds: 60 }); }],
  [6, 'open the player', (n) => ask('GET', `/learning/player/${courseOf(n)}/content.js`, n)],
  [4, 'player scripts', (n) => ask('GET', `/learning/player/${courseOf(n)}/js/player.js`, n)],
  [4, 'course state', (n) => ask('GET', `/learning/courses/${courseOf(n)}/state`, n)],
  [4, 'My learning', (n) => ask('GET', '/learning/my-courses', n)],
  [8, 'who am I', (n) => ask('GET', '/auth/me', n)],
  [4, 'unread count', (n) => ask('GET', '/notifications/unread-count', n)],
  [3, 'search', (n) => ask('GET', `/catalog/courses?q=${pick(['python', 'pyhton', 'loops', 'testing', 'c++'])}`, n)],
  [3, 'catalog', (n) => ask('GET', '/catalog/courses', n)],
  [2, 'home', (n) => ask('GET', '/catalog/home', n)],
  [2, 'course page', () => ask('GET', `/catalog/courses/${pick(slugs)}`)],
];
if (through === 'web') {
  const page = (path) => (n) => ask('GET', typeof path === 'function' ? path(n) : path, n);
  const player = (what) => (n) => { const s = courseOf(n); return what === 'content.js' || what === 'js/player.js' ? ask('GET', `/learn-player/${s}/${what}`, n) : ask('POST', `/learn-player/${s}/${what}`, n, { pageId: pick(pages[s]), ...(what === 'position' ? { seconds: 60 } : {}) }); };
  ACTIONS.splice(0, ACTIONS.length, [45, 'open a page', player('progress')], [23, 'video position', player('position')], [6, 'open the player', player('content.js')], [4, 'player scripts', player('js/player.js')],
    [5, 'course around it', page((n) => `/learn/${courseOf(n)}`)], [5, 'My learning', page('/my-learning')], [4, 'catalog', page('/courses')], [3, 'search', page(() => `/courses?q=${pick(['python', 'loops', 'testing'])}`)], [2, 'home', page('/')], [3, 'course page', page(() => `/courses/${pick(slugs)}`)]);
}
const total = ACTIONS.reduce((s, a) => s + a[0], 0);
const choose = () => { let r = Math.random() * total; return ACTIONS.find((a) => (r -= a[0]) < 0) ?? ACTIONS[0]; };
const at = (sorted, p) => Math.round(sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? 0);

for (const learners of steps.split(',').map(Number)) {
  const perSecond = (learners / THINK_MS) * 1000;
  const times = new Map(ACTIONS.map((a) => [a[1], []]));
  const wrong = new Map();
  const waiting = new Set();
  let bytes = 0;
  const started = performance.now();
  const warm = 3000; // connections open and caches fill first; not counted
  const end = started + warm + Number(seconds) * 1000;
  let next = started;
  while (performance.now() < end) {
    while (next <= performance.now()) {
      next += (-Math.log(1 - Math.random()) * 1000) / perSecond;
      const [, name, run] = choose();
      const n = 1 + Math.floor(Math.random() * Math.min(learners, LEARNERS));
      const from = performance.now();
      const p = run(n).then((r) => {
        waiting.delete(p);
        if (from - started < warm) return;
        times.get(name).push(performance.now() - from);
        bytes += r.bytes ?? 0;
        if (!r.ok) wrong.set(`${name}: ${r.status}`, (wrong.get(`${name}: ${r.status}`) ?? 0) + 1);
      });
      waiting.add(p);
    }
    await new Promise((r) => setTimeout(r, 2));
  }
  const behind = waiting.size;
  await Promise.all(waiting);
  const all = [...times.values()].flat().sort((a, b) => a - b);
  const failed = [...wrong.values()].reduce((a, b) => a + b, 0);
  console.log(`\n${learners} learners, ${Math.round(perSecond)} actions a second: half within ${at(all, 0.5)} ms, 95% within ${at(all, 0.95)} ms, 99% within ${at(all, 0.99)} ms; ${failed} of ${all.length} failed; ${behind} unanswered at the end; ${(bytes / 1e6 / Number(seconds)).toFixed(1)} MB/s`);
  for (const [name, t] of times) { t.sort((a, b) => a - b); console.log(`   ${name.padEnd(18)}${String(t.length).padStart(6)}   half ${String(at(t, 0.5)).padStart(5)} ms   95% ${String(at(t, 0.95)).padStart(5)} ms`); }
  for (const [what, n] of wrong) console.log(`   failed: ${what} (${n})`);
}
agent.destroy();
