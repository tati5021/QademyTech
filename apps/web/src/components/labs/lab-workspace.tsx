'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { appFiles, filePathProblem, isTestFile, learnerFilesProblem, PROJECT_LIMITS, testFiles, withBug, type LabProject, type ProjectFile, type ProjectMark, type TestResult } from '@qademy/shared';
import { handleTabKey } from '@/components/builder/tab-indent';
import { hint, label, mono, primaryBtn, smallBtn } from '@/components/builder/ui';
import { useT } from '@/components/language';

/** The longest to wait for a run; the runner itself stops after 75 seconds. */
const PATIENCE_MS = 90_000;
const NEW_TEST = `import { test, expect } from '@playwright/test';\n\ntest('…', async ({ page }) => {\n  await page.goto('/');\n});\n`;

/** The sealed page that shows the app and runs tests (public/lab/runner.html). */
function useRunner() {
  const frame = useRef<HTMLIFrameElement>(null);
  const jobs = useRef(new Map<number, (tests: TestResult[]) => void>());
  const last = useRef(0);
  const [ready, setReady] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const post = useCallback((m: unknown) => frame.current?.contentWindow?.postMessage(m, '*'), []); // sealed: it has no origin to name
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow || !e.data) return;
      const m = e.data as { t: string; id: number; tests: TestResult[]; text: string };
      if (m.t === 'ready') setReady(true);
      else if (m.t === 'app-error') setAppError(String(m.text));
      else if (m.t === 'done' && Array.isArray(m.tests)) {
        jobs.current.get(m.id)?.(m.tests.slice(0, PROJECT_LIMITS.results).map((r) => ({ name: String(r.name).slice(0, PROJECT_LIMITS.resultText), ok: r.ok === true, skipped: r.skipped === true, error: r.error ? String(r.error).slice(0, PROJECT_LIMITS.resultText) : null })));
        jobs.current.delete(m.id);
      }
    };
    window.addEventListener('message', listen);
    post({ t: 'hello' }); // it may have loaded before this page listened
    return () => window.removeEventListener('message', listen);
  }, [post]);
  const run = (files: ProjectFile[], specs: ProjectFile[], quick: boolean) =>
    new Promise<TestResult[] | null>((resolve) => {
      const id = ++last.current;
      const late = setTimeout(() => {
        jobs.current.delete(id);
        resolve(null);
      }, PATIENCE_MS);
      jobs.current.set(id, (tests) => {
        clearTimeout(late);
        resolve(tests);
      });
      post({ t: 'run', id, files, specs, quick });
    });
  const open = useCallback(
    (files: ProjectFile[]) => {
      setAppError(null);
      post({ t: 'open', files });
    },
    [post],
  );
  return { frame, ready, appError, run, open };
}

/**
 * The files, the app and the tests of a hands-on lab (FR-ADV-009). A learner changes only the tests. The app and the tests
 * run in a sealed frame; `onRun` marks what came out. Used in the course builder too, to try a lab.
 */
export function LabWorkspace({ project, tests, saved, onChange, onRun }: { project: LabProject; tests: ProjectFile[]; saved?: string | null; onChange?: (files: ProjectFile[]) => void; onRun: (files: ProjectFile[], runs: TestResult[][]) => Promise<ProjectMark> }) {
  const t = useT();
  const id = useId();
  const { frame, ready, appError, run, open } = useRunner();
  const app = appFiles(project);
  const [mine, setMine] = useState(tests);
  const [shown, setShown] = useState(tests[0]?.path ?? 'index.html');
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [mark, setMark] = useState<ProjectMark | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const file = [...mine, ...app].find((f) => f.path === shown) ?? mine[0] ?? app[0];
  const editable = !!file && isTestFile(file.path);
  const started = testFiles(project).find((f) => f.path === file?.path);

  // The app itself, to use by hand; its files don't change while the page is open.
  const first = useRef(app);
  useEffect(() => {
    if (ready) open(first.current);
  }, [ready, open]);

  const change = (files: ProjectFile[]) => {
    setMine(files);
    onChange?.(files);
  };
  const add = () => {
    let n = 1;
    while (filePathProblem(`tests/more-${n}.spec.js`, mine.map((f) => f.path))) n += 1;
    const path = `tests/more-${n}.spec.js`;
    change([...mine, { path, text: NEW_TEST }]);
    setShown(path);
  };
  const runAll = async () => {
    const wrong = learnerFilesProblem(mine);
    if (wrong) return setProblem(t(wrong));
    setProblem(null);
    setMark(null);
    setResults(null);
    setBusy(t('Running your tests…'));
    try {
      const base = await run(app, mine, false);
      if (!base) throw new Error(t('The app stopped answering. Reload the page and try again.'));
      setResults(base);
      const runs = [base];
      const counted = base.filter((r) => !r.skipped);
      if (counted.length && counted.every((r) => r.ok)) {
        for (const [i, bug] of project.bugs.entries()) {
          setBusy(t('Trying your tests on a broken copy, {n} of {total}…', { n: i + 1, total: project.bugs.length }));
          const broken = withBug(app, bug);
          const found = broken && (await run(broken, mine, true));
          if (!found) throw new Error(t('The app stopped answering. Reload the page and try again.'));
          runs.push(found);
        }
      }
      setMark(await onRun(mine, runs));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      open(app);
    }
  };

  const tab = (f: ProjectFile) => (
    <li key={f.path}>
      <button type="button" aria-pressed={f.path === file?.path} onClick={() => setShown(f.path)} className={`w-full rounded-md px-2.5 py-1.5 text-left font-mono text-[13px] break-all ${f.path === file?.path ? 'bg-primary text-on-primary' : 'hover:bg-bg-muted'}`}>
        {f.path}
      </button>
    </li>
  );
  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <section aria-label={t('Files')} className="min-w-0">
        <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
          <div className="text-body-sm">
            <h2 className={label}>{t('Your tests')}</h2>
            <ul className="mt-1.5">{mine.map(tab)}</ul>
            {mine.length < PROJECT_LIMITS.tests && (
              <button type="button" className={`${smallBtn} mt-1.5`} onClick={add} disabled={!!busy}>
                {t('+ Test file')}
              </button>
            )}
            <h2 className={`${label} mt-4`}>{t('The app (to read)')}</h2>
            <ul className="mt-1.5">{app.map(tab)}</ul>
          </div>
          {file && (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`${id}-code`} className={`${label} break-all`}>
                  {file.path}
                </label>
                {editable && (
                  <span className="flex gap-2">
                    {started && started.text !== file.text && (
                      <button type="button" className={smallBtn} disabled={!!busy} onClick={() => change(mine.map((f) => (f.path === file.path ? started : f)))}>
                        {t('Start again')}
                      </button>
                    )}
                    {!started && mine.length > 1 && (
                      <button type="button" className={smallBtn} disabled={!!busy} onClick={() => change(mine.filter((f) => f.path !== file.path))}>
                        {t('Delete this file')}
                      </button>
                    )}
                  </span>
                )}
              </div>
              <textarea
                id={`${id}-code`}
                rows={22}
                spellCheck={false}
                autoCapitalize="off"
                wrap="off"
                className={`${mono} mt-1.5 overflow-auto`}
                value={file.text}
                readOnly={!editable || !!busy}
                aria-describedby={`${id}-help`}
                onKeyDown={(e) => editable && handleTabKey(e, '  ')}
                onChange={(e) => change(mine.map((f) => (f.path === file.path ? { ...f, text: e.target.value } : f)))}
              />
              <p id={`${id}-help`} className={hint}>
                {editable ? t('Tab indents; Esc then Tab moves on.') : t('This file is part of the app, so you can’t change it.')}{' '}
                <span role="status">{saved}</span>
              </p>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={primaryBtn} disabled={!ready || !!busy} onClick={() => void runAll()}>
            {t('Run tests')}
          </button>
          <p role="status" className="text-body-sm">
            {busy}
          </p>
        </div>
        {problem && (
          <p role="alert" className="mt-3 text-body-sm text-danger-600">
            {problem}
          </p>
        )}
        {results && <Results results={results} mark={mark} project={project} />}
        <details className="mt-5 rounded-md border border-border p-3">
          <summary className="cursor-pointer text-body-sm font-semibold">{t('Show sample tests')}</summary>
          <pre tabIndex={0} className="mt-2 overflow-x-auto font-mono text-[13px] leading-5">
            {project.solution}
          </pre>
        </details>
        <details className="mt-3 rounded-md border border-border p-3 text-body-sm">
          <summary className="cursor-pointer font-semibold">{t('What works in this lab')}</summary>
          <p className="mt-2">{t('Tests are written as for Playwright: test, test.describe, test.beforeEach, page.goto, getByRole, getByLabel, getByText, getByTestId, locator with a CSS selector, click, fill, check, selectOption, press, and expect with the usual checks, such as toBeVisible, toHaveText and toHaveCount.')}</p>
          <p className="mt-2">{t('It is a small part of Playwright: there are no screenshots, network calls or other browsers. Each test starts with empty storage, and waits up to 3 seconds for an element.')}</p>
        </details>
      </section>
      <section aria-label={t('The app')} className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className={label}>{t('The app')}</h2>
          <button type="button" className={smallBtn} disabled={!ready || !!busy} onClick={() => open(app)}>
            {t('Start the app again')}
          </button>
        </div>
        <iframe ref={frame} src="/lab/runner.html" sandbox="allow-scripts allow-forms" title={t('The app')} className="mt-1.5 h-[36rem] w-full rounded-md border border-border-strong bg-white" />
        {appError && <p className="mt-2 text-body-sm break-words text-danger-600">{t('An error in the app: {error}', { error: appError })}</p>}
      </section>
    </div>
  );
}

function Results({ results, mark, project }: { results: TestResult[]; mark: ProjectMark | null; project: LabProject }) {
  const t = useT();
  const word = (r: TestResult) => (r.skipped ? t('Skipped') : r.ok ? t('Passed') : t('Failed'));
  const tone = (good: boolean) => (good ? 'text-success-600' : 'text-danger-600');
  const passing = mark && mark.total > 0 && mark.passed === mark.total;
  return (
    <div className="mt-5">
      <h2 className="font-display text-h4">{t('Results')}</h2>
      <div role="status" className="mt-1 text-body-sm font-semibold">
        {mark && <p>{t('{n} of {total} tests passed', { n: mark.passed, total: mark.total })}</p>}
        {passing && project.bugs.length > 0 && <p>{t('Your tests found {n} of {total} bugs', { n: mark.caught.filter(Boolean).length, total: project.bugs.length })}</p>}
        {mark?.allPassed && <p className="text-success-600">{t('Well done: this lab is complete.')}</p>}
      </div>
      {results.length === 0 && <p className="mt-2 text-body-sm">{t('There are no tests yet. Write one with test(…).')}</p>}
      <ul aria-label={t('Tests')} className="mt-2 divide-y divide-border rounded-md border border-border">
        {results.map((r, i) => (
          <li key={i} className="px-3 py-2 text-body-sm break-words">
            <span className={`font-semibold ${r.skipped ? 'text-text-secondary' : tone(r.ok)}`}>{word(r)}</span> {r.name}
            {r.error && <span className="mt-1 block font-mono text-[13px] whitespace-pre-wrap">{r.error}</span>}
          </li>
        ))}
      </ul>
      {mark && project.bugs.length > 0 && (
        <>
          <h3 className="mt-4 text-label">{t('Bugs to find')}</h3>
          <p className={hint}>{passing ? t('Each is a copy of the app with one thing broken. A bug is found when one of your tests fails on it.') : t('Your tests are tried on broken copies of the app once they all pass here.')}</p>
          <ul aria-label={t('Bugs to find')} className="mt-2 divide-y divide-border rounded-md border border-border">
            {project.bugs.map((b, i) => (
              <li key={i} className="px-3 py-2 text-body-sm break-words">
                {passing && <span className={`font-semibold ${tone(mark.caught[i])}`}>{mark.caught[i] ? t('Found') : t('Not found yet')}</span>} {b.name}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
