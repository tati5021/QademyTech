/**
 * Test bed runner.
 *   node scripts/run.mjs unit            unit tests only (no services needed; this is what CI runs)
 *   node scripts/run.mjs e2e             API and web tests against the running stack (npm run dev + infra)
 *   node scripts/run.mjs all --report    everything, then write docs/testing/results/test-results.json,
 *                                        docs/testing/Test_Report.md and docs/testing/Test_Cases.md
 * Browser journeys (e2e/8-browser-journeys.test.mjs) also leave screenshots in docs/testing/screenshots/ and their steps in
 * docs/testing/results/browser-evidence.json; the report shows the steps, addresses and screenshots of each journey.
 * Test files run one after another, in name order, because the end-to-end files share the seeded test account.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join, relative } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';
import { fileURLToPath } from 'node:url';
import { findings } from '../findings.mjs';
import { suites, testCases } from '../test-cases.mjs';
import { addCoverage, writeMarkdownReports } from './report.mjs';

const TESTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(TESTS_DIR, '..');
const scope = process.argv[2] ?? 'unit';
const writeReport = process.argv.includes('--report');
if (!['unit', 'e2e', 'all'].includes(scope)) {
  console.error('Usage: node scripts/run.mjs unit|e2e|all [--report]');
  process.exit(2);
}

// The documents list test cases by suite, so a suite without a name would be left out of them.
const unnamed = [...new Set(testCases.map((c) => c.id.replace(/-\d+$/, '')))].filter((s) => !suites[s]);
if (unnamed.length) {
  console.error(`Name these suites in tests/test-cases.mjs: ${unnamed.join(', ')}`);
  process.exit(2);
}

const filesIn = (dir) =>
  readdirSync(join(TESTS_DIR, dir))
    .filter((f) => f.endsWith('.test.mjs'))
    .sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b)) // 2-… before 10-…
    .map((f) => join(TESTS_DIR, dir, f));
const files = [...(scope !== 'e2e' ? filesIn('unit') : []), ...(scope !== 'unit' ? filesIn('e2e') : [])];

const ID = /^([A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)?-\d+) /;
// The file that automates each case. Node reports where test() was called, which is always the tc() wrapper, so read
// the test files for their tc('<id>', …) declarations instead.
const fileOf = new Map();
for (const f of files) for (const [, id] of readFileSync(f, 'utf8').matchAll(/\btc\(\s*'([A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)?-\d+)'/g)) fileOf.set(id, relative(TESTS_DIR, f).replaceAll('\\', '/'));
/** @type {Map<string, {id: string, status: 'pass'|'fail'|'skip', durationMs: number, error?: string, file: string}>} */
const results = new Map();
const fileErrors = [];
const started = new Date();

const stream = run({ files, concurrency: 1, timeout: 120_000 });
const record = (status) => (event) => {
  const { name, nesting, details, file, skip, todo } = event;
  const m = ID.exec(name);
  if (nesting === 0 && m) {
    const err = details?.error;
    results.set(m[1], {
      id: m[1],
      status: skip || todo ? 'skip' : status,
      durationMs: Math.round(details?.duration_ms ?? 0),
      error: err ? String(err.cause?.message ?? err.message ?? err).split('\n').slice(0, 6).join('\n') : undefined,
      file: fileOf.get(m[1]) ?? (file ? relative(TESTS_DIR, file).replaceAll('\\', '/') : ''),
    });
  } else if (status === 'fail' && !m && details?.error) {
    // A failure outside a catalogued test: a hook, or a whole file that could not load.
    fileErrors.push({ name, file: file ? relative(TESTS_DIR, file).replaceAll('\\', '/') : '', error: String(details.error.cause?.message ?? details.error.message) });
  }
};
stream.on('test:pass', record('pass'));
stream.on('test:fail', record('fail'));
stream.compose(new spec()).pipe(process.stdout);
await new Promise((resolve) => stream.on('close', resolve).on('end', resolve));
const finished = new Date();

// Catalogued cases in scope that never reported (for example because their file failed to load) count as failures.
const inScope = testCases.filter((c) => scope === 'all' || (scope === 'unit') === (c.level === 'Unit'));
for (const c of inScope) {
  if (!results.has(c.id)) results.set(c.id, { id: c.id, status: 'fail', durationMs: 0, error: 'The test did not run (see file errors).', file: '' });
}

const counts = { total: inScope.length, pass: 0, fail: 0, skip: 0 };
for (const c of inScope) counts[results.get(c.id).status] += 1;
console.log(`\nTest bed: ${counts.pass} passed, ${counts.fail} failed, ${counts.skip} skipped of ${counts.total} test cases.`);
if (counts.fail || fileErrors.length) process.exitCode = 1;

if (writeReport) {
  const git = (...args) => {
    try {
      return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  };
  const { requirements, source, sourceVersion } = JSON.parse(readFileSync(join(TESTS_DIR, 'requirements.json'), 'utf8'));
  // Evidence from the browser journeys of this run (older evidence, from a journey that did not run now, is left out).
  const evidenceFile = join(ROOT, 'docs', 'testing', 'results', 'browser-evidence.json');
  const evidence = existsSync(evidenceFile) ? JSON.parse(readFileSync(evidenceFile, 'utf8')) : {};
  const evidenceFor = (id) => (evidence[id] && new Date(evidence[id].ranAt) >= started ? evidence[id] : undefined);
  const data = {
    run: {
      scope,
      started: started.toISOString(),
      finished: finished.toISOString(),
      durationMs: finished - started,
      node: process.version,
      platform: `${os.type()} ${os.release()} (${process.arch})`,
      commit: git('rev-parse', '--short', 'HEAD'),
      branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
      uncommittedChanges: git('status', '--porcelain') !== '',
      targets: scope === 'unit' ? {} : {
        api: process.env.TEST_API_URL ?? 'http://localhost:4000/api',
        web: process.env.TEST_WEB_URL ?? 'http://localhost:3000',
        mailpit: process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025',
      },
      counts,
    },
    requirementsSource: { file: source, version: sourceVersion },
    suites,
    testCases: inScope.map((c) => ({ ...c, result: results.get(c.id), evidence: evidenceFor(c.id) })),
    fileErrors,
    requirements,
    findings,
  };
  addCoverage(data);
  const outDir = join(ROOT, 'docs', 'testing');
  mkdirSync(join(outDir, 'results'), { recursive: true });
  writeFileSync(join(outDir, 'results', 'test-results.json'), JSON.stringify(data, null, 2) + '\n');
  writeMarkdownReports(data, outDir);
  console.log(`Report written to ${relative(ROOT, outDir).replaceAll('\\', '/')}/ (Test_Report.md, Test_Cases.md, Requirement_Traceability.md, Course_Builder_Traceability.md, results/test-results.json)`);
}
