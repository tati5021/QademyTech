'use client';

import type { CodeLanguage, DraftPage, DraftPageKind, DraftQuestion, DraftQuiz } from '@qademy/shared';
import { MarkdownEditor } from './markdown-editor';
import { Field, iconBtn, input, label, mono, smallBtn } from './ui';
import { TextArea, TextField } from './clearable';
import { TrashIcon } from '../icons';
import { CODE_INDENT, handleTabKey, TEXT_INDENT } from './tab-indent';

export const KINDS: { value: DraftPageKind; label: string; help: string }[] = [
  { value: 'text', label: 'Reading', help: 'Text, with an optional video above it.' },
  { value: 'code', label: 'Code', help: 'Text, with a code editor and console beside it.' },
  { value: 'lab', label: 'Lab', help: 'An exercise: starting code, and a sample solution learners can reveal.' },
  { value: 'quiz', label: 'Quiz or test', help: 'Multiple-choice questions with a time limit and a pass mark.' },
];

const EXT: Record<CodeLanguage, string> = { PYTHON: '.py', C: '.c', CPP: '.cpp', JAVASCRIPT: '.js', NONE: '' };

export const newQuiz = (): DraftQuiz => ({ kind: 'Quiz', minutes: 15, pass: 70, intro: '', questions: [newQuestion()] });
const newQuestion = (): DraftQuestion => ({ q: '', options: ['', ''], answer: [0], explain: '' });

/** What the kept player settings of an imported page do, in words. */
const EXTRA_NAMES: Record<string, string> = {
  hint: 'a hint',
  input: 'keyboard input for the program',
  inputs: 'keyboard input for the program',
  args: 'command-line arguments',
  files: 'several code files',
  showFiles: 'files shown beside the code',
  runner: 'a test runner',
  crashes: 'a program that is meant to crash',
  expectError: 'an expected error',
  codeErr: 'an expected error',
  noCrosscheck: 'no cross-check',
  noOutputCheck: 'no output check',
  starterMayFail: 'starting code that may fail',
  gap: 'a gap to fill',
};

/** A note on settings an imported page keeps that the builder doesn't edit. */
function KeptSettings({ extra }: { extra?: Record<string, unknown> }) {
  const names = [...new Set(Object.keys(extra ?? {}).map((k) => EXTRA_NAMES[k] ?? k))];
  if (!names.length) return null;
  return (
    <p className="rounded-md border border-border bg-bg-subtle px-3 py-2 text-caption text-text-secondary">
      <b className="text-text">Kept from the original course:</b> {names.join(', ')}. These player settings stay as they are; the builder doesn’t change them.
    </p>
  );
}

/** Edits one page. `change` receives a function that mutates a copy of the page. */
export function PageEditor({
  page,
  language,
  disabled,
  change,
}: {
  page: DraftPage;
  language: CodeLanguage;
  disabled: boolean;
  change: (fn: (p: DraftPage) => void) => void;
}) {
  const setKind = (kind: DraftPageKind) =>
    change((p) => {
      p.kind = kind;
      if (kind === 'quiz' && !p.quiz) p.quiz = newQuiz();
      if ((kind === 'code' || kind === 'lab') && p.code === undefined) p.code = '';
      if (kind === 'lab' && p.solution === undefined) p.solution = '';
    });
  const codeKinds = KINDS.filter((k) => language !== 'NONE' || (k.value !== 'code' && k.value !== 'lab'));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field id={`title-${page.id}`} title="Page title">
          <TextField id={`title-${page.id}`} className={input} value={page.title} disabled={disabled} maxLength={120} onChange={(e) => change((p) => void (p.title = e.target.value))} />
        </Field>
        <Field id={`kind-${page.id}`} title="Kind of page">
          <select id={`kind-${page.id}`} className={input} value={page.kind} disabled={disabled} onChange={(e) => setKind(e.target.value as DraftPageKind)}>
            {codeKinds.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <p className="-mt-3 text-caption text-text-secondary">{KINDS.find((k) => k.value === page.kind)?.help}</p>
      <KeptSettings extra={page.extra} />

      {page.kind === 'quiz' ? (
        <QuizEditor quiz={page.quiz ?? newQuiz()} disabled={disabled} change={(fn) => change((p) => fn((p.quiz ??= newQuiz())))} pageId={page.id} />
      ) : (
        <>
          {page.kind === 'text' && (
            <Field id={`video-${page.id}`} title="Video (optional)" help="A YouTube or Vimeo address. The video is shown above the text.">
              <TextField
                id={`video-${page.id}`}
                className={input}
                value={page.videoUrl ?? ''}
                disabled={disabled}
                placeholder="https://www.youtube.com/watch?v=…"
                onChange={(e) => change((p) => void (p.videoUrl = e.target.value || undefined))}
              />
            </Field>
          )}
          <div>
            <span className={label}>
              {page.kind === 'lab' ? 'Instructions' : 'Text'}
              {page.format === 'html' && <span className="ml-2 font-normal text-text-secondary">HTML, as written in the original course</span>}
            </span>
            <div className="mt-1.5">
              <MarkdownEditor
                id={`md-${page.id}`}
                format={page.format}
                language={language}
                value={page.markdown}
                title={page.title}
                videoUrl={page.videoUrl}
                disabled={disabled}
                onChange={(v) => change((p) => void (p.markdown = v))}
              />
            </div>
          </div>
          {(page.kind === 'code' || page.kind === 'lab') && (
            <div className="grid gap-4">
              <Field id={`file-${page.id}`} title="File name" help={`Shown above the editor and used when a learner downloads the code (${page.file || 'main'}${EXT[language]}).`}>
                <TextField
                  id={`file-${page.id}`}
                  wrapperClassName="max-w-xs"
                  className={input}
                  value={page.file ?? ''}
                  disabled={disabled}
                  placeholder="main"
                  maxLength={40}
                  onChange={(e) => change((p) => void (p.file = e.target.value.replace(/[^A-Za-z0-9_-]/g, '') || undefined))}
                />
              </Field>
              <Field
                id={`code-${page.id}`}
                title="Starting code"
                help={
                  page.extra?.files !== undefined && !page.code
                    ? 'This page’s code comes as several files, kept from the original course. Leave this empty to keep them.'
                    : 'What the editor shows when the page opens. Learners can run it, change it and reset it. Tab indents (Shift+Tab undoes it); Esc then Tab moves on.'
                }
              >
                <TextArea onKeyDown={(e) => handleTabKey(e, CODE_INDENT)} id={`code-${page.id}`} className={mono} rows={10} spellCheck={false} value={page.code ?? ''} disabled={disabled} onChange={(e) => change((p) => void (p.code = e.target.value))} />
              </Field>
              {(page.kind === 'lab' || page.solution) && (
                <Field id={`sol-${page.id}`} title="Sample solution" help="Learners can show it with the Solution button. Only enrolled learners receive it.">
                  <TextArea onKeyDown={(e) => handleTabKey(e, CODE_INDENT)} id={`sol-${page.id}`} className={mono} rows={10} spellCheck={false} value={page.solution ?? ''} disabled={disabled} onChange={(e) => change((p) => void (p.solution = e.target.value))} />
                </Field>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function QuizEditor({ quiz, disabled, change, pageId }: { quiz: DraftQuiz; disabled: boolean; change: (fn: (q: DraftQuiz) => void) => void; pageId: string }) {
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`qk-${pageId}`} title="Kind">
          <select id={`qk-${pageId}`} className={input} value={quiz.kind} disabled={disabled} onChange={(e) => change((q) => void (q.kind = e.target.value as 'Quiz' | 'Test'))}>
            <option value="Quiz">Quiz</option>
            <option value="Test">Test</option>
          </select>
        </Field>
        <Field id={`qm-${pageId}`} title="Time limit (minutes)">
          <input id={`qm-${pageId}`} type="number" min={1} max={240} className={input} value={quiz.minutes} disabled={disabled} onChange={(e) => change((q) => void (q.minutes = num(e.target.value, 1, 240)))} />
        </Field>
        <Field id={`qp-${pageId}`} title="Pass mark (%)">
          <input id={`qp-${pageId}`} type="number" min={1} max={100} className={input} value={quiz.pass} disabled={disabled} onChange={(e) => change((q) => void (q.pass = num(e.target.value, 1, 100)))} />
        </Field>
      </div>
      {quiz.format === 'html' && (
        <p className="rounded-md border border-border bg-bg-subtle px-3 py-2 text-caption text-text-secondary">
          This quiz comes from the original course: its questions, choices and explanations are written in HTML (for example{' '}
          <code className="font-mono">&lt;code&gt;print()&lt;/code&gt;</code>).
        </p>
      )}
      <Field id={`qi-${pageId}`} title="Introduction (optional)" help="One or two sentences shown before the learner starts.">
        <TextField id={`qi-${pageId}`} className={input} value={quiz.intro ?? ''} disabled={disabled} maxLength={2000} onChange={(e) => change((q) => void (q.intro = e.target.value))} />
      </Field>

      <ol className="flex flex-col gap-4">
        {quiz.questions.map((question, qi) => {
          const multi = question.answer.length > 1;
          return (
            <li key={qi} className="rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <span className="text-label">Question {qi + 1}</span>
                <span className="text-caption text-text-secondary">{multi ? `${question.answer.length} right answers` : 'One right answer'}</span>
                {!disabled && (
                  <span className="ml-auto flex gap-1">
                    <button type="button" className={iconBtn} title="Move up" disabled={qi === 0} onClick={() => change((q) => void q.questions.splice(qi - 1, 0, ...q.questions.splice(qi, 1)))}>
                      ↑
                    </button>
                    <button type="button" className={iconBtn} title="Move down" disabled={qi === quiz.questions.length - 1} onClick={() => change((q) => void q.questions.splice(qi + 1, 0, ...q.questions.splice(qi, 1)))}>
                      ↓
                    </button>
                    <button type="button" className={`${iconBtn} hover:!text-danger-600`} title="Delete question" disabled={quiz.questions.length === 1} onClick={() => change((q) => void q.questions.splice(qi, 1))}>
                      <TrashIcon size={15} />
                    </button>
                  </span>
                )}
              </div>
              <TextArea
                onKeyDown={(e) => handleTabKey(e, TEXT_INDENT)}
                aria-label={`Question ${qi + 1}`}
                wrapperClassName="mt-2"
                className={`${input} font-mono text-[13px]`}
                rows={3}
                value={question.q}
                disabled={disabled}
                placeholder={quiz.format === 'html' ? 'The question, in HTML: <p>…</p>' : 'The question. Markdown works here, including ```code blocks```.'}
                onChange={(e) => change((q) => void (q.questions[qi].q = e.target.value))}
              />
              {question.extra && <KeptSettings extra={question.extra} />}
              <fieldset className="mt-3">
                <legend className="text-caption text-text-secondary">Choices: tick every right answer</legend>
                <ul className="mt-1.5 flex flex-col gap-2">
                  {question.options.map((option, oi) => (
                    <li key={oi} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Choice ${oi + 1} is right`}
                        className="size-4 accent-[var(--primary)]"
                        checked={question.answer.includes(oi)}
                        disabled={disabled}
                        onChange={(e) =>
                          change((q) => {
                            const a = new Set(q.questions[qi].answer);
                            if (e.target.checked) a.add(oi);
                            else a.delete(oi);
                            q.questions[qi].answer = [...a].sort((x, y) => x - y);
                          })
                        }
                      />
                      <TextField
                        wrapperClassName="flex-1"
                        aria-label={`Choice ${oi + 1}`}
                        className={input}
                        value={option}
                        disabled={disabled}
                        maxLength={1000}
                        onChange={(e) => change((q) => void (q.questions[qi].options[oi] = e.target.value))}
                      />
                      {!disabled && (
                        <button
                          type="button"
                          className={`${iconBtn} hover:!text-danger-600`}
                          title="Remove choice"
                          disabled={question.options.length <= 2}
                          onClick={() =>
                            change((q) => {
                              const qq = q.questions[qi];
                              qq.options.splice(oi, 1);
                              qq.answer = qq.answer.filter((a) => a !== oi).map((a) => (a > oi ? a - 1 : a));
                            })
                          }
                        >
                          <TrashIcon size={15} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {!disabled && question.options.length < 8 && (
                  <button type="button" className={`${smallBtn} mt-2`} onClick={() => change((q) => void q.questions[qi].options.push(''))}>
                    + Add a choice
                  </button>
                )}
              </fieldset>
              <label className="mt-3 block text-caption text-text-secondary">
                Explanation (shown after the quiz, optional)
                <TextField wrapperClassName="mt-1" className={input} value={question.explain ?? ''} disabled={disabled} onChange={(e) => change((q) => void (q.questions[qi].explain = e.target.value))} />
              </label>
            </li>
          );
        })}
      </ol>
      {!disabled && (
        <button type="button" className={`${smallBtn} self-start`} onClick={() => change((q) => void q.questions.push(newQuestion()))}>
          + Add a question
        </button>
      )}
    </div>
  );
}
