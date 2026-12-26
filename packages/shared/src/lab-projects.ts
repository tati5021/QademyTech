/**
 * Hands-on labs (FR-ADV-009): a small web app that the learner writes browser tests for, in the way of Playwright, inside
 * their own browser. The app and the tests run sealed off from the site (apps/web/public/lab/runner.html). The page
 * completes when the learner's tests pass on the app and find every bug the instructor planted in a copy of it.
 *
 * Like the checks of a coding exercise (code-checks.ts), the tests run on the learner's own computer: the result is for
 * learning, and is no proof against cheating.
 */

/** A file of the app or, when its name ends in .spec.js, a file of tests to start from. */
export interface ProjectFile {
  path: string;
  text: string;
}
/** A copy of the app with one thing broken: `find` in `file` becomes `replace`. */
export interface ProjectBug {
  /** What learners see, such as "The total leaves out the last item". */
  name: string;
  file: string;
  find: string;
  replace: string;
}
export interface LabProject {
  files: ProjectFile[];
  bugs: ProjectBug[];
  /** The instructor's own tests, which learners can open. */
  solution: string;
}

export const PROJECT_LIMITS = {
  files: 12,
  path: 60,
  text: 30_000,
  bugs: 8,
  bugName: 120,
  change: 2000,
  /** The learner's own test files, and the characters in all of them together. */
  tests: 4,
  testsText: 60_000,
  /** Tests in one run, and the characters kept of a name and an error. */
  results: 60,
  resultText: 600,
} as const;

/** index.html, css/shop.css, tests/cart.spec.js */
const FILE_PATH = /^(?:[a-z0-9_-]+\/){0,2}[a-z0-9_-]+(?:\.spec)?\.(?:html|css|js|svg)$/i;
export const isTestFile = (path: string) => /\.spec\.js$/i.test(path);
export const appFiles = (p: { files: ProjectFile[] }) => p.files.filter((f) => !isTestFile(f.path));
export const testFiles = (p: { files: ProjectFile[] }) => p.files.filter((f) => isTestFile(f.path));

/** Why a file can't have this name, or null. */
export function filePathProblem(path: string, others: string[] = []): string | null {
  if (path.length > PROJECT_LIMITS.path || !FILE_PATH.test(path)) return 'Name a file with letters, digits, - and _, ending in .html, .css, .js, .svg or .spec.js.';
  return others.some((o) => o.toLowerCase() === path.toLowerCase()) ? `There are two files called ${path}.` : null;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max + 1) : '');

/** A project as the builder sends it, tidied; half-written ones are kept. A problem when it is too large to keep. */
export function readProject(v: unknown): { ok: true; project: LabProject } | { ok: false; message: string } {
  const no = (message: string) => ({ ok: false as const, message });
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? x : []).map((i) => (i && typeof i === 'object' ? i : {}) as Record<string, unknown>);
  const files = list(o.files).map((f) => ({ path: text(f.path, PROJECT_LIMITS.path).trim(), text: text(f.text, PROJECT_LIMITS.text) }));
  const bugs = list(o.bugs).map((b) => ({ name: text(b.name, PROJECT_LIMITS.bugName), file: text(b.file, PROJECT_LIMITS.path), find: text(b.find, PROJECT_LIMITS.change), replace: text(b.replace, PROJECT_LIMITS.change) }));
  const solution = text(o.solution, PROJECT_LIMITS.text);
  if (files.length > PROJECT_LIMITS.files) return no(`a project has at most ${PROJECT_LIMITS.files} files`);
  if (bugs.length > PROJECT_LIMITS.bugs) return no(`a project has at most ${PROJECT_LIMITS.bugs} bugs`);
  if ([...files.map((f) => f.text), solution].some((x) => x.length > PROJECT_LIMITS.text)) return no(`a project file has at most ${PROJECT_LIMITS.text} characters`);
  if (files.some((f) => f.path.length > PROJECT_LIMITS.path)) return no(`a file name has at most ${PROJECT_LIMITS.path} characters`);
  if (bugs.some((b) => b.name.length > PROJECT_LIMITS.bugName || [b.find, b.replace].some((x) => x.length > PROJECT_LIMITS.change))) return no('a bug is too long');
  return { ok: true, project: { files, bugs, solution } };
}

/** A package page's project, or null (the package may have been edited by hand). */
export function projectOf(page: { project?: unknown }): LabProject | null {
  if (!page.project || typeof page.project !== 'object') return null;
  const read = readProject(page.project);
  return read.ok && !projectProblems(read.project).length ? read.project : null;
}

/** The app's files with one bug in them; null when the text to change isn't there exactly once. */
export function withBug(files: ProjectFile[], bug: ProjectBug): ProjectFile[] | null {
  const at = files.findIndex((f) => f.path === bug.file && !isTestFile(f.path));
  if (at < 0 || !bug.find || files[at].text.split(bug.find).length !== 2) return null;
  return files.map((f, i) => (i === at ? { ...f, text: f.text.split(bug.find).join(bug.replace) } : f));
}

/** What a project still needs before it can go to review. */
export function projectProblems(p: LabProject): string[] {
  const out: string[] = [];
  p.files.forEach((f, i) => {
    const problem = filePathProblem(f.path, p.files.slice(0, i).map((x) => x.path));
    if (problem) out.push(`${f.path || `file ${i + 1}`}: ${problem}`);
  });
  if (!p.files.some((f) => f.path === 'index.html')) out.push('the app needs a file called index.html.');
  const tests = testFiles(p);
  if (!tests.length) out.push('add a file for the learner’s tests, such as tests/app.spec.js.');
  if (tests.length > PROJECT_LIMITS.tests) out.push(`there can be at most ${PROJECT_LIMITS.tests} files of tests.`);
  p.bugs.forEach((b, i) => {
    if (!b.name.trim()) out.push(`bug ${i + 1}: say what is wrong.`);
    if (!withBug(p.files, b)) out.push(`bug ${i + 1}: the text to change must be in ${b.file || 'one of the app’s files'} exactly once.`);
    else if (b.find === b.replace) out.push(`bug ${i + 1}: the new text is the same as the old.`);
  });
  if (!p.solution.trim()) out.push('add sample tests.');
  return out;
}

/** Why a learner's test files can't be kept, or null. */
export function learnerFilesProblem(v: unknown): string | null {
  if (!Array.isArray(v) || !v.length) return 'Send your test files.';
  if (v.length > PROJECT_LIMITS.tests) return `You can have at most ${PROJECT_LIMITS.tests} files of tests.`;
  let size = 0;
  for (const [i, f] of (v as ProjectFile[]).entries()) {
    if (!f || typeof f !== 'object' || typeof f.path !== 'string' || typeof f.text !== 'string') return 'Send your test files.';
    if (!isTestFile(f.path)) return 'The name of a test file ends in .spec.js.';
    const problem = filePathProblem(f.path, (v as ProjectFile[]).slice(0, i).map((x) => x.path));
    if (problem) return problem;
    size += f.text.length;
  }
  return size > PROJECT_LIMITS.testsText ? `Your tests can have at most ${PROJECT_LIMITS.testsText.toLocaleString('en-IN')} characters together.` : null;
}

/** How one test ended. */
export interface TestResult {
  name: string;
  ok: boolean;
  skipped?: boolean;
  error?: string | null;
}

/** Why the results sent can't be marked, or null: one list for the app, then one for each bug (or none of those yet). */
export function projectRunsProblem(runs: unknown, bugs: number): string | null {
  if (!Array.isArray(runs) || (runs.length !== 1 && runs.length !== bugs + 1)) return 'This lab has changed since the page was opened. Reload the page and try again.';
  for (const run of runs as unknown[]) {
    if (!Array.isArray(run) || run.length > PROJECT_LIMITS.results) return `A run can have at most ${PROJECT_LIMITS.results} tests.`;
    for (const r of run as TestResult[]) {
      if (!r || typeof r !== 'object' || typeof r.ok !== 'boolean' || typeof r.name !== 'string' || r.name.length > PROJECT_LIMITS.resultText) return 'A result is not complete.';
    }
  }
  return null;
}

export interface ProjectMark {
  passed: number;
  total: number;
  /** For each bug, whether a test that passes on the good app fails on the broken one. */
  caught: boolean[];
  allPassed: boolean;
}

/** Mark a run: every test passes on the app (a skipped one doesn't count), and every bug makes one of them fail. */
export function markProject(runs: TestResult[][], bugs: number): ProjectMark {
  const base = runs[0].filter((r) => !r.skipped);
  const good = new Set(base.filter((r) => r.ok).map((r) => r.name));
  const passes = base.length > 0 && base.every((r) => r.ok);
  const caught = Array.from({ length: bugs }, (_, i) => passes && (runs[i + 1] ?? []).some((r) => !r.ok && !r.skipped && good.has(r.name)));
  return { passed: base.filter((r) => r.ok).length, total: base.length, caught, allPassed: passes && caught.every(Boolean) };
}

/** A hands-on lab's page for an enrolled learner. */
export interface ProjectView {
  course: { slug: string; title: string };
  pageId: string;
  title: string;
  /** The instructions, as safe HTML. */
  html: string;
  project: LabProject;
  /** The learner's own test files, once they changed them. */
  tests: ProjectFile[] | null;
  completed: boolean;
}
export interface ProjectRunReply extends ProjectMark {
  pageCompleted: boolean;
  progressPct: number;
}

/** A small finished lab an instructor can start from. */
export const EXAMPLE_PROJECT: LabProject = {
  files: [
    {
      path: 'index.html',
      text: `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Shopping list</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <h1>Shopping list</h1>
    <form id="add">
      <label for="item">Item</label>
      <input id="item" autocomplete="off">
      <button>Add</button>
    </form>
    <p id="problem" role="alert"></p>
    <ul id="items"></ul>
    <p id="left">0 items left</p>
    <a href="about.html">About</a>
  </main>
  <script src="app.js"></script>
</body>
</html>
`,
    },
    {
      path: 'about.html',
      text: `<!DOCTYPE html>
<html lang="en">
<head>
  <title>About</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <h1>About this app</h1>
    <p>It keeps your shopping list in the browser.</p>
    <a href="index.html">Back to the list</a>
  </main>
</body>
</html>
`,
    },
    {
      path: 'style.css',
      text: `body { font-family: system-ui, sans-serif; margin: 2rem; color: #1b2430; background: #fff; }
input, button { font: inherit; padding: 0.4rem 0.6rem; }
[role="alert"] { color: #b3261e; }
.done { text-decoration: line-through; }
`,
    },
    {
      path: 'app.js',
      text: `const items = JSON.parse(localStorage.getItem('items') || '[]');
const byId = (id) => document.getElementById(id);

function show() {
  byId('items').replaceChildren(...items.map((item) => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = item.done;
    box.addEventListener('change', () => { item.done = box.checked; save(); });
    label.append(box, ' ' + item.name);
    label.className = item.done ? 'done' : '';
    row.append(label);
    return row;
  }));
  const left = items.filter((item) => !item.done).length;
  byId('left').textContent = left + (left === 1 ? ' item left' : ' items left');
}

function save() {
  localStorage.setItem('items', JSON.stringify(items));
  show();
}

byId('add').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = byId('item').value.trim();
  byId('problem').textContent = name ? '' : 'Write an item first.';
  if (!name) return;
  items.push({ name, done: false });
  byId('item').value = '';
  save();
});

show();
`,
    },
    {
      path: 'tests/list.spec.js',
      text: `import { test, expect } from '@playwright/test';

test('shows the page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Shopping list');
});

// Add your own tests here.
`,
    },
  ],
  bugs: [
    { name: 'An empty item can be added', file: 'app.js', find: 'if (!name) return;', replace: '' },
    { name: 'Ticked items still count as left', file: 'app.js', find: 'items.filter((item) => !item.done).length', replace: 'items.length' },
    { name: 'The list is gone after another page was opened', file: 'app.js', find: "localStorage.setItem('items', JSON.stringify(items));", replace: '' },
  ],
  solution: `import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

async function add(page, name) {
  await page.getByLabel('Item').fill(name);
  await page.getByRole('button', { name: 'Add' }).click();
}

test('an empty item is refused', async ({ page }) => {
  await add(page, '');
  await expect(page.getByRole('alert')).toHaveText('Write an item first.');
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('a ticked item no longer counts', async ({ page }) => {
  await add(page, 'Milk');
  await add(page, 'Bread');
  await expect(page.getByText('2 items left')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Milk' }).check();
  await expect(page.getByText('1 item left')).toBeVisible();
});

test('the list is kept', async ({ page }) => {
  await add(page, 'Milk');
  await page.getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('heading', { name: 'About this app' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the list' }).click();
  await expect(page.getByRole('listitem')).toHaveText(['Milk']);
});
`,
};
