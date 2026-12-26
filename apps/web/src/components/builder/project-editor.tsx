'use client';

import { useState } from 'react';
import { appFiles, EXAMPLE_PROJECT, markProject, PROJECT_LIMITS, projectProblems, type LabProject } from '@qademy/shared';
import { LabWorkspace } from '@/components/labs/lab-workspace';
import { useT } from '@/components/language';
import { Field, hint, input, label, mono, secondaryBtn, smallBtn } from './ui';
import { handleTabKey } from './tab-indent';

export const newProject = (): LabProject => ({ files: [], bugs: [], solution: '' });

/** The app, the planted bugs and the sample tests of a hands-on lab (FR-ADV-009), and a way to try it. */
export function ProjectEditor({ project, pageId, disabled, change }: { project: LabProject; pageId: string; disabled: boolean; change: (fn: (p: LabProject) => void) => void }) {
  const tx = useT();
  const [trying, setTrying] = useState(false);
  const problems = projectProblems(project);
  const id = (s: string) => `${s}-${pageId}`;
  if (!project.files.length && !disabled) {
    return (
      <div className="rounded-md border border-border p-4">
        <p className="text-body-sm">{tx('Start with a small finished lab, a shopping list with three bugs to find, and change it; or start with empty files.')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={secondaryBtn} onClick={() => change((p) => void Object.assign(p, structuredClone(EXAMPLE_PROJECT)))}>
            {tx('Start with the example')}
          </button>
          <button
            type="button"
            className={secondaryBtn}
            onClick={() =>
              change((p) => {
                p.files = [
                  { path: 'index.html', text: '' },
                  { path: 'tests/app.spec.js', text: '' },
                ];
              })
            }
          >
            {tx('Start with empty files')}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby={id('files-h')}>
        <h3 id={id('files-h')} className={label}>
          {tx('Files')}
        </h3>
        <p className={hint}>{tx('The app opens at index.html; its pages are linked with <a href>. Files ending in .spec.js are the tests learners start from; they can read the other files.')}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {project.files.map((f, i) => (
            <li key={i} className="rounded-md border border-border p-3">
              <details>
                <summary className="cursor-pointer font-mono text-[13px] break-all">{f.path || tx('File {n}', { n: i + 1 })}</summary>
                <div className="mt-3 flex flex-col gap-3">
                  <Field id={id(`path-${i}`)} title={tx('File name')}>
                    <input id={id(`path-${i}`)} className={input} spellCheck={false} disabled={disabled} maxLength={PROJECT_LIMITS.path} value={f.path} onChange={(e) => change((p) => void (p.files[i].path = e.target.value.trim()))} />
                  </Field>
                  <Field id={id(`text-${i}`)} title={tx('Content')} help={tx('Tab indents; Esc then Tab moves on.')}>
                    <textarea id={id(`text-${i}`)} className={mono} rows={14} spellCheck={false} disabled={disabled} maxLength={PROJECT_LIMITS.text} value={f.text} onKeyDown={(e) => handleTabKey(e, '  ')} onChange={(e) => change((p) => void (p.files[i].text = e.target.value))} />
                  </Field>
                  {!disabled && (
                    <div>
                      <button type="button" className={smallBtn} aria-label={tx('Remove {name}', { name: f.path || tx('File {n}', { n: i + 1 }) })} onClick={() => change((p) => void p.files.splice(i, 1))}>
                        {tx('Remove')}
                      </button>
                    </div>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
        {!disabled && project.files.length < PROJECT_LIMITS.files && (
          <button type="button" className={`${smallBtn} mt-2`} onClick={() => change((p) => void p.files.push({ path: '', text: '' }))}>
            {tx('+ File')}
          </button>
        )}
      </section>
      <section aria-labelledby={id('bugs-h')}>
        <h3 id={id('bugs-h')} className={label}>
          {tx('Bugs to find')}
        </h3>
        <p className={hint}>{tx('Each bug is a copy of the app with one text changed. The lab is complete when the learner’s tests pass on the app and one of them fails for every bug. Learners see the names.')}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {project.bugs.map((b, i) => (
            <li key={i}>
              <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
                <legend className="px-1 text-body-sm font-semibold">{tx('Bug {n}', { n: i + 1 })}</legend>
                <Field id={id(`bug-${i}`)} title={tx('What is wrong')}>
                  <input id={id(`bug-${i}`)} className={input} disabled={disabled} maxLength={PROJECT_LIMITS.bugName} value={b.name} onChange={(e) => change((p) => void (p.bugs[i].name = e.target.value))} />
                </Field>
                <Field id={id(`bugfile-${i}`)} title={tx('In the file')}>
                  <select id={id(`bugfile-${i}`)} className={input} disabled={disabled} value={b.file} onChange={(e) => change((p) => void (p.bugs[i].file = e.target.value))}>
                    <option value="">{tx('Choose a file')}</option>
                    {appFiles(project).map((f) => (
                      <option key={f.path}>{f.path}</option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id={id(`find-${i}`)} title={tx('This text')} help={tx('It must be in the file exactly once.')}>
                    <textarea id={id(`find-${i}`)} className={mono} rows={3} spellCheck={false} disabled={disabled} maxLength={PROJECT_LIMITS.change} value={b.find} onChange={(e) => change((p) => void (p.bugs[i].find = e.target.value))} />
                  </Field>
                  <Field id={id(`replace-${i}`)} title={tx('Becomes')} help={tx('Leave it empty to take the text out.')}>
                    <textarea id={id(`replace-${i}`)} className={mono} rows={3} spellCheck={false} disabled={disabled} maxLength={PROJECT_LIMITS.change} value={b.replace} onChange={(e) => change((p) => void (p.bugs[i].replace = e.target.value))} />
                  </Field>
                </div>
                {!disabled && (
                  <div>
                    <button type="button" className={smallBtn} aria-label={tx('Remove {name}', { name: tx('Bug {n}', { n: i + 1 }) })} onClick={() => change((p) => void p.bugs.splice(i, 1))}>
                      {tx('Remove')}
                    </button>
                  </div>
                )}
              </fieldset>
            </li>
          ))}
        </ul>
        {!disabled && project.bugs.length < PROJECT_LIMITS.bugs && (
          <button type="button" className={`${smallBtn} mt-2`} onClick={() => change((p) => void p.bugs.push({ name: '', file: '', find: '', replace: '' }))}>
            {tx('+ Bug')}
          </button>
        )}
      </section>
      <Field id={id('project-solution')} title={tx('Sample tests')} help={tx('Your own tests, in one file. They should find every bug: try them below. Learners can open them.')}>
        <textarea id={id('project-solution')} className={mono} rows={14} spellCheck={false} disabled={disabled} maxLength={PROJECT_LIMITS.text} value={project.solution} onKeyDown={(e) => handleTabKey(e, '  ')} onChange={(e) => change((p) => void (p.solution = e.target.value))} />
      </Field>
      <section aria-labelledby={id('try-h')}>
        <h3 id={id('try-h')} className={label}>
          {tx('Try the lab')}
        </h3>
        {problems.length > 0 ? (
          <>
            <p className={hint}>{tx('Before you can try it:')}</p>
            <ul className="mt-1 list-disc pl-5 text-body-sm">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className={hint}>{tx('It opens with your sample tests, as the lab is now. Open it again after a change.')}</p>
            <button type="button" className={`${secondaryBtn} mt-2`} aria-expanded={trying} onClick={() => setTrying(!trying)}>
              {trying ? tx('Close the lab') : tx('Try the lab')}
            </button>
            {trying && <Trial project={project} />}
          </>
        )}
      </section>
    </div>
  );
}

/** The lab as it was when it was opened, with the sample tests in place of a learner's. */
function Trial({ project }: { project: LabProject }) {
  const [now] = useState(() => structuredClone(project));
  return <LabWorkspace project={now} tests={[{ path: 'tests/sample.spec.js', text: now.solution }]} onRun={async (_files, runs) => markProject(runs, now.bugs.length)} />;
}
