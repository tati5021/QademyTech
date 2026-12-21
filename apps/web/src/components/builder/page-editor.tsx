'use client';

import { useMemo, useRef, useState } from 'react';
import {
  QUESTION_TYPES,
  ASSIGNMENT_LIMITS,
  newAssignment,
  TRUE_FALSE_OPTIONS,
  type DraftAssignment,
  captionProblems,
  isVideoAddress,
  questionType,
  VIDEO_LIMITS,
  VIDEO_ADDRESS_HELP, VIDEO_URL,
  videoFileKind,
  uploadedVideoId,
  renderLessonMarkdown,
  type CodeLanguage,
  type DraftPage,
  type DraftPageKind,
  type DraftQuestion,
  type DraftQuiz,
  type QuestionType,
} from '@qademy/shared';
import { CodeInsert, MarkdownEditor } from './markdown-editor';
import { ResourcesField } from './resources-field';
import { VideoUploadField } from './video-upload-field';
import { Field, iconBtn, input, label, mono, smallBtn } from './ui';
import { TextArea, TextField } from './clearable';
import { MinusIcon, PlusIcon, TrashIcon } from '../icons';
import { CODE_INDENT, handleTabKey, TEXT_INDENT } from './tab-indent';

export const KINDS: { value: DraftPageKind; label: string; help: string }[] = [
  { value: 'text', label: 'Reading', help: 'Text, with an optional video above it.' },
  { value: 'code', label: 'Code', help: 'Text, with a code editor and console beside it.' },
  {
    value: 'lab',
    label: 'Lab',
    help: 'An exercise: starting code, and a sample solution learners can reveal.',
  },
  {
    value: 'quiz',
    label: 'Quiz or test',
    help: 'Multiple-choice questions with a time limit and a pass mark.',
  },
  {
    value: 'assignment',
    label: 'Assignment',
    help: 'Work learners hand in (text, a link or files), graded by you or by other learners, with feedback. A pass completes the page.',
  },
];

const EXT: Record<CodeLanguage, string> = {
  PYTHON: '.py',
  C: '.c',
  CPP: '.cpp',
  JAVASCRIPT: '.js',
  NONE: '',
};

export const newQuiz = (): DraftQuiz => ({
  kind: 'Quiz',
  minutes: 15,
  pass: 70,
  intro: '',
  questions: [newQuestion()],
});
const newQuestion = (): DraftQuestion => ({ q: '', options: ['', ''], answer: [0], explain: '' });

/** Change a question's kind, keeping what still fits: the text, the explanation, and the choices between the two choice kinds. */
function setQuestionType(q: DraftQuestion, type: QuestionType) {
  if (q.extra) {
    delete q.extra.gap;
    if (!Object.keys(q.extra).length) delete q.extra;
  }
  if (type === 'blank-typed') {
    q.type = type;
    q.accept = q.accept?.length ? q.accept : [''];
    q.options = [];
    q.answer = [];
    return;
  }
  delete q.accept;
  delete q.matchCase;
  if (type === 'true-false') {
    q.type = type;
    q.options = [...TRUE_FALSE_OPTIONS];
    q.answer = [q.answer[0] === 1 ? 1 : 0];
    return;
  }
  // From true or false: its two choices become the first two, to be rewritten.
  if (q.type === 'true-false') q.options = ['', ''];
  if (type === 'choice') delete q.type;
  else q.type = type;
  if (q.options.length < 2) {
    q.options = ['', ''];
    q.answer = [0];
  }
  if (type === 'blank-choice') q.answer = q.answer.length ? [q.answer[0]] : [0];
}

/**
 * The question's text, with a small toolbar: Code ▾ puts a code block in any language at the cursor (a program to
 * read, or the code around a blank), Insert a blank puts ___ for fill-in-the-blank questions, and Preview shows the
 * question as learners see it. The preview opens by itself when the question has code.
 */
function QuestionBox({
  id,
  number,
  value,
  blank,
  format,
  language,
  disabled,
  onInsertBlank,
  onChange,
}: {
  id: string;
  number: number;
  value: string;
  blank: boolean;
  format?: 'html';
  language: CodeLanguage;
  disabled: boolean;
  onInsertBlank: () => void;
  onChange: (v: string) => void;
}) {
  const isHtml = format === 'html';
  const [codeMenu, setCodeMenu] = useState(false);
  const hasCode = isHtml ? /<pre[\s>]/i.test(value) : /^ {0,3}(`{3,}|~{3,})/m.test(value);
  const [preview, setPreview] = useState<boolean | null>(null);
  const showPreview = !isHtml && (preview ?? hasCode);
  const area = { get current() { return document.getElementById(id) as HTMLTextAreaElement | null; } };
  const html = useMemo(() => {
    if (!showPreview || !value.trim()) return '';
    const gap = 'QADEMYBLANKGAP7F3';
    const text = blank ? value.replace(/_{3,}/, gap) : value;
    return renderLessonMarkdown(text).replace(gap, '<span class="inline-block min-w-14 border-b-2 border-dashed border-primary align-baseline">&nbsp;</span>');
  }, [showPreview, value, blank]);
  return (
    <div className="mt-2 rounded-md border border-border">
      {!disabled && (
        <div className="flex flex-wrap items-center gap-1 border-b border-border bg-bg-subtle p-1.5">
          <CodeInsert
            area={area}
            value={value}
            isHtml={isHtml}
            language={language}
            open={codeMenu}
            onOpenChange={setCodeMenu}
            onInsert={(text, at) => {
              onChange(text);
              requestAnimationFrame(() => {
                const el = area.current;
                if (!el) return;
                el.focus({ preventScroll: true });
                el.setSelectionRange(at, at);
              });
            }}
          />
          {blank && (
            <button type="button" className={`${smallBtn} !h-7 !px-2 text-caption`} onClick={onInsertBlank}>
              Insert a blank
            </button>
          )}
          {!isHtml && (
            <button type="button" className={`${smallBtn} !h-7 !px-2 text-caption ml-auto`} aria-pressed={showPreview} onClick={() => setPreview(!showPreview)}>
              {showPreview ? 'Hide preview' : 'Preview'}
            </button>
          )}
        </div>
      )}
      <TextArea
        id={id}
        onKeyDown={(e) => handleTabKey(e, TEXT_INDENT)}
        aria-label={`Question ${number}`}
        className={`${input} rounded-none border-0 font-mono text-[13px]`}
        rows={Math.min(14, Math.max(3, value.split('\n').length + 1))}
        value={value}
        disabled={disabled}
        placeholder={
          blank
            ? 'The sentence with ___ where the blank goes, e.g. Use ___ to show text on the screen. Code ▾ adds code, which can hold the blank too.'
            : isHtml
              ? 'The question, in HTML: <p>…</p>'
              : 'The question. Use Code ▾ to add code in any language for learners to read.'
        }
        onChange={(e) => onChange(e.target.value)}
      />
      {blank && <p className="border-t border-border px-3 py-1.5 text-caption text-text-secondary">Write ___ (three underscores) where the blank goes; learners see an empty box there.</p>}
      {showPreview && (
        <div className="border-t border-border p-3">
          <p className="mb-1 text-caption text-text-secondary">What learners see</p>
          {html ? <div className="lesson-html" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="text-body-sm text-text-secondary">The preview appears here as you write.</p>}
        </div>
      )}
    </div>
  );
}

/**
 * A question's explanation: what learners see when they review their answers after submitting the quiz. It opens into
 * the lesson editor (toolbar and preview), so it can teach with examples: code, program output, tip boxes, lists.
 * Closed, it shows the start of the text, so a long quiz stays easy to scan.
 */
function ExplanationField({
  id,
  number,
  value,
  format,
  language,
  disabled,
  onChange,
}: {
  id: string;
  number: number;
  value: string;
  format?: 'html';
  language: CodeLanguage;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const start = value
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>:~^|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (
    <div className="mt-3 rounded-md border border-border">
      <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-bg-subtle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded border border-border-strong" aria-hidden>
          {open ? <MinusIcon size={14} /> : <PlusIcon size={14} />}
        </span>
        <span className="text-label">Explanation</span>
        <span className="min-w-0 flex-1 truncate text-caption text-text-secondary">
          {start ? start : 'Optional: explain the answer with examples. Learners see it when they review their answers.'}
        </span>
      </button>
      {open && (
        <div id={id} className="border-t border-border p-3">
          <p className="mb-2 text-caption text-text-secondary">
            Shown to learners under “Why:” when they review their answers after submitting. Use examples: code, program output, tip boxes and lists.
            Learners get a ▶ Run button under each code example (✓ Check for JSON) and can change it and run it again: Python, JavaScript, SQL, JSON and
            HTML in every course, C and C++ in C and C++ courses. Pick the language with the Code button. Code examples in lesson pages get the same button.
          </p>
          <MarkdownEditor id={`${id}-md`} title={`Question ${number}: explanation`} value={value} format={format} language={language} disabled={disabled} rows={10} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

/** The answers that count as right for a "type the answer" blank, and whether letter case must match. */
function AcceptedAnswers({
  question,
  qi,
  disabled,
  change,
}: {
  question: DraftQuestion;
  qi: number;
  disabled: boolean;
  change: (fn: (q: DraftQuiz) => void) => void;
}) {
  const accept = question.accept?.length ? question.accept : [''];
  return (
    <fieldset className="mt-3">
      <legend className="text-caption text-text-secondary">
        Accepted answers: what learners can type. Spaces at the ends don’t count
        {question.matchCase ? '' : ', and neither does letter case'}.
      </legend>
      <ul className="mt-1.5 flex flex-col gap-2">
        {accept.map((a, ai) => (
          <li key={ai} className="flex items-center gap-2">
            <TextField
              wrapperClassName="flex-1"
              aria-label={`Accepted answer ${ai + 1}`}
              className={`${input} font-mono`}
              value={a}
              disabled={disabled}
              maxLength={200}
              placeholder={ai === 0 ? 'e.g. print' : 'Another answer that also counts'}
              onChange={(e) =>
                change((q) => {
                  const list = q.questions[qi].accept?.length ? q.questions[qi].accept! : [''];
                  list[ai] = e.target.value;
                  q.questions[qi].accept = list;
                })
              }
            />
            {!disabled && (
              <button
                type="button"
                className={`${iconBtn} hover:!text-danger-600`}
                title="Remove answer"
                disabled={accept.length <= 1}
                onClick={() => change((q) => void q.questions[qi].accept?.splice(ai, 1))}
              >
                <TrashIcon size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!disabled && accept.length < 8 && (
        <button type="button" className={`${smallBtn} mt-2`} onClick={() => change((q) => void (q.questions[qi].accept = [...accept, '']))}>
          + Add another accepted answer
        </button>
      )}
      <label className="mt-2 flex items-center gap-2 text-body-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={!!question.matchCase}
          disabled={disabled}
          onChange={(e) =>
            change((q) => {
              if (e.target.checked) q.questions[qi].matchCase = true;
              else delete q.questions[qi].matchCase;
            })
          }
        />
        Letter case must match (for code, such as <code className="font-mono">print</code> but not <code className="font-mono">Print</code>)
      </label>
    </fieldset>
  );
}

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
  draftId,
  page,
  language,
  disabled,
  free,
  setFree,
  change,
}: {
  draftId: string;
  page: DraftPage;
  language: CodeLanguage;
  disabled: boolean;
  /** Whether the page is a free preview (FR-INS-004). */
  free: boolean;
  setFree: (free: boolean) => void;
  change: (fn: (p: DraftPage) => void) => void;
}) {
  const setKind = (kind: DraftPageKind) =>
    change((p) => {
      p.kind = kind;
      if (kind === 'quiz' && !p.quiz) p.quiz = newQuiz();
      if (kind === 'assignment' && !p.assignment) p.assignment = newAssignment();
      if ((kind === 'code' || kind === 'lab') && p.code === undefined) p.code = '';
      if (kind === 'lab' && p.solution === undefined) p.solution = '';
    });
  const codeKinds = KINDS.filter((k) => language !== 'NONE' || (k.value !== 'code' && k.value !== 'lab'));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field id={`title-${page.id}`} title="Page title">
          <TextField
            id={`title-${page.id}`}
            className={input}
            value={page.title}
            disabled={disabled}
            maxLength={120}
            onChange={(e) => change((p) => void (p.title = e.target.value))}
          />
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
      <div>
        <label className="inline-flex items-center gap-2 text-body-sm font-semibold">
          <input type="checkbox" className="size-4 accent-primary" checked={free} disabled={disabled} aria-describedby={`free-${page.id}`} onChange={(e) => setFree(e.target.checked)} />
          Free preview
        </label>
        <p id={`free-${page.id}`} className="mt-1 text-caption text-text-secondary">
          {free ? 'Anyone can open this page, with its video and downloads, without enrolling.' : 'Only enrolled learners can open this page.'}
        </p>
      </div>
      <KeptSettings extra={page.extra} />

      {page.kind === 'quiz' ? (
        <QuizEditor quiz={page.quiz ?? newQuiz()} disabled={disabled} change={(fn) => change((p) => fn((p.quiz ??= newQuiz())))} pageId={page.id} language={language} />
      ) : (
        <>
          {page.kind === 'text' && (
            <Field
              id={`video-${page.id}`}
              title="Video (optional)"
              help="Upload a video file, or give a YouTube or Vimeo address, or the https address of a video you host: an HLS stream (.m3u8, with several qualities) or an .mp4 or .webm file. Uploaded and hosted videos play in Qademy's player, with speed, quality, captions and full screen. The video is shown above the text."
            >
              {/* An uploaded video's address is Qademy's own: it is shown by the upload's status, not typed. */}
              {!uploadedVideoId(page.videoUrl?.trim()) && (
                <TextField
                  id={`video-${page.id}`}
                  className={input}
                  value={page.videoUrl ?? ''}
                  disabled={disabled}
                  placeholder="https://www.youtube.com/watch?v=… or https://…/video.m3u8"
                  aria-invalid={!!page.videoUrl && !isVideoAddress(page.videoUrl.trim())}
                  onChange={(e) => change((p) => void (p.videoUrl = e.target.value || undefined))}
                />
              )}
              {page.videoUrl && !isVideoAddress(page.videoUrl.trim()) && (
                <p className="mt-1 text-caption text-danger-600">{VIDEO_ADDRESS_HELP}</p>
              )}
              <VideoUploadField draftId={draftId} url={page.videoUrl} disabled={disabled} onChange={(u) => change((p) => void (p.videoUrl = u))} />
            </Field>
          )}
          {page.kind === 'text' && page.videoUrl && videoFileKind(page.videoUrl.trim()) && !VIDEO_URL.test(page.videoUrl) && (
            <CaptionsField page={page} disabled={disabled} change={change} />
          )}
          <div>
            <span className={label}>
              {page.kind === 'lab' ? 'Instructions' : page.kind === 'assignment' ? 'Brief: what learners should do and hand in' : 'Text'}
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
              <Field
                id={`file-${page.id}`}
                title="File name"
                help={`Shown above the editor and used when a learner downloads the code (${page.file || 'main'}${EXT[language]}).`}
              >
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
                <TextArea
                  onKeyDown={(e) => handleTabKey(e, CODE_INDENT)}
                  id={`code-${page.id}`}
                  className={mono}
                  rows={10}
                  spellCheck={false}
                  value={page.code ?? ''}
                  disabled={disabled}
                  onChange={(e) => change((p) => void (p.code = e.target.value))}
                />
              </Field>
              {(page.kind === 'lab' || page.solution) && (
                <Field id={`sol-${page.id}`} title="Sample solution" help="Learners can show it with the Solution button. Only enrolled learners receive it.">
                  <TextArea
                    onKeyDown={(e) => handleTabKey(e, CODE_INDENT)}
                    id={`sol-${page.id}`}
                    className={mono}
                    rows={10}
                    spellCheck={false}
                    value={page.solution ?? ''}
                    disabled={disabled}
                    onChange={(e) => change((p) => void (p.solution = e.target.value))}
                  />
                </Field>
              )}
            </div>
          )}
          {page.kind === 'assignment' && (
            <AssignmentEditor
              assignment={page.assignment ?? newAssignment()}
              pageId={page.id}
              language={language}
              disabled={disabled}
              change={(fn) => change((p) => fn((p.assignment ??= newAssignment())))}
            />
          )}
          <ResourcesField draftId={draftId} page={page} disabled={disabled} change={change} />
        </>
      )}
    </div>
  );
}

function QuizEditor({
  quiz,
  disabled,
  change,
  pageId,
  language,
}: {
  quiz: DraftQuiz;
  disabled: boolean;
  change: (fn: (q: DraftQuiz) => void) => void;
  pageId: string;
  language: CodeLanguage;
}) {
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));
  // The time limit to go back to when "No limit" is unticked.
  const lastMinutes = useRef(quiz.minutes > 0 ? quiz.minutes : 15);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`qk-${pageId}`} title="Kind">
          <select
            id={`qk-${pageId}`}
            className={input}
            value={quiz.kind}
            disabled={disabled}
            onChange={(e) => change((q) => void (q.kind = e.target.value as 'Quiz' | 'Test'))}
          >
            <option value="Quiz">Quiz</option>
            <option value="Test">Test</option>
          </select>
        </Field>
        <Field id={`qm-${pageId}`} title="Time limit (minutes)">
          <input
            id={`qm-${pageId}`}
            type="number"
            min={1}
            max={240}
            className={input}
            value={quiz.minutes > 0 ? quiz.minutes : ''}
            placeholder={quiz.minutes > 0 ? undefined : 'No limit'}
            disabled={disabled || quiz.minutes === 0}
            onChange={(e) => change((q) => void (q.minutes = num(e.target.value, 1, 240)))}
          />
          {/* No limit (0): learners take as long as they need; unticking brings back the last limit (15 by default). */}
          <label className="mt-2 flex items-center gap-2 whitespace-nowrap text-body-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={quiz.minutes === 0}
              disabled={disabled}
              onChange={(e) =>
                change((q) => {
                  if (e.target.checked) {
                    lastMinutes.current = q.minutes || lastMinutes.current;
                    q.minutes = 0;
                  } else q.minutes = lastMinutes.current;
                })
              }
            />
            No limit
          </label>
        </Field>
        <Field id={`qp-${pageId}`} title="Pass mark (%)">
          <input
            id={`qp-${pageId}`}
            type="number"
            min={1}
            max={100}
            className={input}
            value={quiz.pass}
            disabled={disabled}
            onChange={(e) => change((q) => void (q.pass = num(e.target.value, 1, 100)))}
          />
        </Field>
      </div>
      {quiz.format === 'html' && (
        <p className="rounded-md border border-border bg-bg-subtle px-3 py-2 text-caption text-text-secondary">
          This quiz comes from the original course: its questions, choices and explanations are written in HTML (for example{' '}
          <code className="font-mono">&lt;code&gt;print()&lt;/code&gt;</code>).
        </p>
      )}
      <Field id={`qi-${pageId}`} title="Introduction (optional)" help="One or two sentences shown before the learner starts.">
        <TextField
          id={`qi-${pageId}`}
          className={input}
          value={quiz.intro ?? ''}
          disabled={disabled}
          maxLength={2000}
          onChange={(e) => change((q) => void (q.intro = e.target.value))}
        />
      </Field>

      <ol className="flex flex-col gap-4">
        {quiz.questions.map((question, qi) => {
          const multi = question.answer.length > 1;
          const type = questionType(question);
          const blank = type === 'blank-choice' || type === 'blank-typed';
          const textId = `qq-${pageId}-${qi}`;
          // Put ___ where the cursor is in the question (at the end when it isn't in the question box).
          const insertBlank = () => {
            const box = document.getElementById(textId) as HTMLTextAreaElement | null;
            const at = box && document.activeElement === box ? box.selectionStart : question.q.length;
            change((q) => {
              const s = q.questions[qi].q;
              q.questions[qi].q = `${s.slice(0, at)}${at > 0 && !/\s$/.test(s.slice(0, at)) ? ' ' : ''}___${s.slice(at)}`;
            });
          };
          return (
            <li key={qi} className="rounded-lg border border-border p-4">
              <div className="flex items-center gap-2">
                <span className="text-label">Question {qi + 1}</span>
                <span className="text-caption text-text-secondary">
                  {type === 'blank-typed'
                    ? 'Typed answer'
                    : type === 'blank-choice'
                      ? 'Pick the word for the blank'
                      : multi
                        ? `${question.answer.length} right answers`
                        : 'One right answer'}
                </span>
                {!disabled && (
                  <span className="ml-auto flex gap-1">
                    <button
                      type="button"
                      className={iconBtn}
                      title="Move up"
                      disabled={qi === 0}
                      onClick={() => change((q) => void q.questions.splice(qi - 1, 0, ...q.questions.splice(qi, 1)))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={iconBtn}
                      title="Move down"
                      disabled={qi === quiz.questions.length - 1}
                      onClick={() => change((q) => void q.questions.splice(qi + 1, 0, ...q.questions.splice(qi, 1)))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`${iconBtn} hover:!text-danger-600`}
                      title="Delete question"
                      disabled={quiz.questions.length === 1}
                      onClick={() => change((q) => void q.questions.splice(qi, 1))}
                    >
                      <TrashIcon size={15} />
                    </button>
                  </span>
                )}
              </div>
              <select
                aria-label={`Question ${qi + 1}: kind of question`}
                className={`${input} mt-2 sm:w-auto`}
                value={type}
                disabled={disabled}
                onChange={(e) => change((q) => setQuestionType(q.questions[qi], e.target.value as QuestionType))}
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <QuestionBox
                id={textId}
                number={qi + 1}
                value={question.q}
                blank={blank}
                format={quiz.format}
                language={language}
                disabled={disabled}
                onInsertBlank={insertBlank}
                onChange={(v) => change((q) => void (q.questions[qi].q = v))}
              />
              {question.extra && <KeptSettings extra={question.extra} />}
              {type === 'blank-typed' ? (
                <AcceptedAnswers question={question} qi={qi} disabled={disabled} change={change} />
              ) : type === 'true-false' ? (
                <fieldset className="mt-3">
                  <legend className="text-caption text-text-secondary">Write a statement above; is it true or false?</legend>
                  <div className="mt-1.5 flex gap-5">
                    {TRUE_FALSE_OPTIONS.map((option, oi) => (
                      <label key={option} className="inline-flex items-center gap-2 text-body-sm font-semibold">
                        <input
                          type="radio"
                          name={`tf-${pageId}-${qi}`}
                          className="size-4 accent-[var(--primary)]"
                          checked={question.answer[0] === oi}
                          disabled={disabled}
                          onChange={() => change((q) => void (q.questions[qi].answer = [oi]))}
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <fieldset className="mt-3">
                  <legend className="text-caption text-text-secondary">
                    {blank ? 'Choices: select the one that fills the blank' : 'Choices: tick every right answer'}
                  </legend>
                  <ul className="mt-1.5 flex flex-col gap-2">
                    {question.options.map((option, oi) => (
                      <li key={oi} className="flex items-center gap-2">
                        <input
                          type={blank ? 'radio' : 'checkbox'}
                          name={blank ? `qa-${pageId}-${qi}` : undefined}
                          aria-label={`Choice ${oi + 1} is right`}
                          className="size-4 accent-[var(--primary)]"
                          checked={question.answer.includes(oi)}
                          disabled={disabled}
                          onChange={(e) =>
                            change((q) => {
                              if (blank) return void (q.questions[qi].answer = [oi]);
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
              )}
              <ExplanationField
                id={`qx-${pageId}-${qi}`}
                number={qi + 1}
                value={question.explain ?? ''}
                format={quiz.format}
                language={language}
                disabled={disabled}
                onChange={(v) => change((q) => void (q.questions[qi].explain = v))}
              />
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

/**
 * An assignment's settings (FR-INS-007): what it is worth and the pass mark, what learners hand in, who grades it,
 * and the grading guide shown to learners and graders. The brief is the page's text above.
 */
function AssignmentEditor({
  assignment,
  pageId,
  language,
  disabled,
  change,
}: {
  assignment: DraftAssignment;
  pageId: string;
  language: CodeLanguage;
  disabled: boolean;
  change: (fn: (a: DraftAssignment) => void) => void;
}) {
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));
  const forms = [
    ['text', 'Written answer', 'Typed in, up to 20,000 characters'],
    ['link', 'A link', 'Such as a repository, a notebook or a shared document'],
    ['files', 'Files', 'Up to 5, 20 MB each: documents, code, data, a ZIP or images'],
  ] as const;
  const none = !assignment.accepts.text && !assignment.accepts.link && !assignment.accepts.files;
  const passPoints = Math.ceil((assignment.pass * assignment.points) / 100);
  return (
    <div className="flex flex-col gap-5 rounded-md border border-border p-4">
      <h3 className="text-label">Assignment settings</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`ap-${pageId}`} title="Points" help={`What the work can get at most (1 to ${ASSIGNMENT_LIMITS.points}).`}>
          <input
            id={`ap-${pageId}`}
            type="number"
            min={1}
            max={ASSIGNMENT_LIMITS.points}
            className={input}
            value={assignment.points}
            disabled={disabled}
            onChange={(e) => change((a) => void (a.points = num(e.target.value, 1, ASSIGNMENT_LIMITS.points)))}
          />
        </Field>
        <Field id={`apass-${pageId}`} title="Pass mark (%)" help={`${passPoints} of ${assignment.points} points passes and completes the page.`}>
          <input
            id={`apass-${pageId}`}
            type="number"
            min={1}
            max={100}
            className={input}
            value={assignment.pass}
            disabled={disabled}
            onChange={(e) => change((a) => void (a.pass = num(e.target.value, 1, 100)))}
          />
        </Field>
      </div>
      <fieldset>
        <legend className={label}>What learners hand in</legend>
        <div className="mt-1.5 flex flex-col gap-2">
          {forms.map(([key, title, help]) => (
            <label key={key} className="flex items-start gap-2 text-body-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={assignment.accepts[key]}
                disabled={disabled}
                onChange={(e) => change((a) => void (a.accepts[key] = e.target.checked))}
              />
              <span>
                <span className="font-semibold">{title}</span>
                <span className="block text-caption text-text-secondary">{help}</span>
              </span>
            </label>
          ))}
        </div>
        {none && <p className="mt-1 text-caption text-danger-600">Choose at least one.</p>}
      </fieldset>
      <fieldset>
        <legend className={label}>Who grades it</legend>
        <div className="mt-1.5 flex flex-col gap-2 text-body-sm">
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`ar-${pageId}`}
              className="mt-0.5 size-4 accent-primary"
              checked={assignment.reviewer === 'instructor'}
              disabled={disabled}
              onChange={() => change((a) => void (a.reviewer = 'instructor'))}
            />
            <span>
              <span className="font-semibold">You</span>
              <span className="block text-caption text-text-secondary">Work handed in waits for you in Instructor › Assignments, where you grade it or send it back for changes.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`ar-${pageId}`}
              className="mt-0.5 size-4 accent-primary"
              checked={assignment.reviewer === 'peers'}
              disabled={disabled}
              onChange={() => change((a) => void (a.reviewer = 'peers'))}
            />
            <span>
              <span className="font-semibold">Other learners</span>
              <span className="block text-caption text-text-secondary">Learners who have handed in their own work grade others’, without names; the grade is their average. You can still grade any of it yourself.</span>
            </span>
          </label>
        </div>
      </fieldset>
      {assignment.reviewer === 'peers' && (
        <Field id={`apr-${pageId}`} title="Grades for each piece of work" help={`How many learners grade each piece of work (1 to ${ASSIGNMENT_LIMITS.peerReviews}).`}>
          <input
            id={`apr-${pageId}`}
            type="number"
            min={1}
            max={ASSIGNMENT_LIMITS.peerReviews}
            className={`${input} max-w-32`}
            value={assignment.peerReviews}
            disabled={disabled}
            onChange={(e) => change((a) => void (a.peerReviews = num(e.target.value, 1, ASSIGNMENT_LIMITS.peerReviews)))}
          />
        </Field>
      )}
      <div>
        <span className={label}>
          Grading guide <span className="font-normal text-text-secondary">(optional)</span>
        </span>
        <p className="mt-0.5 text-caption text-text-secondary">How the points are given. Learners see it under the brief, and graders beside the work.</p>
        <div className="mt-1.5">
          <MarkdownEditor
            id={`rubric-${pageId}`}
            language={language}
            value={assignment.rubric ?? ''}
            title="Grading guide"
            disabled={disabled}
            onChange={(v) => change((a) => void (a.rubric = v))}
          />
        </div>
      </div>
    </div>
  );
}

/** Captions for a hosted video: one WebVTT file per language (FR-LRN-001). */
function CaptionsField({ page, disabled, change }: { page: DraftPage; disabled: boolean; change: (fn: (p: DraftPage) => void) => void }) {
  const list = page.captions ?? [];
  const problems = list.length ? captionProblems(list, 'Captions') : [];
  const edit = (i: number, key: 'lang' | 'label' | 'url', value: string) =>
    change((p) => {
      const c = (p.captions ??= []);
      c[i] = { ...c[i], [key]: value };
    });
  return (
    <fieldset className="rounded-md border border-border p-3">
      <legend className={`${label} px-1`}>Captions (optional)</legend>
      <p className="mb-2 text-caption text-text-secondary">One WebVTT file (.vtt) per language, at an https address. Learners choose the language in the player.</p>
      <ul className="flex flex-col gap-2">
        {list.map((c, i) => (
          <li key={i} className="grid gap-2 sm:grid-cols-[7rem_10rem_1fr_auto] sm:items-center">
            <TextField aria-label={`Captions ${i + 1}: language code`} className={input} value={c.lang} maxLength={12} disabled={disabled} placeholder="en" onChange={(e) => edit(i, 'lang', e.target.value.trim())} />
            <TextField aria-label={`Captions ${i + 1}: language name`} className={input} value={c.label} maxLength={VIDEO_LIMITS.captionLabel} disabled={disabled} placeholder="English" onChange={(e) => edit(i, 'label', e.target.value)} />
            <TextField aria-label={`Captions ${i + 1}: file address`} className={input} value={c.url} maxLength={VIDEO_LIMITS.url} disabled={disabled} placeholder="https://…/captions.en.vtt" onChange={(e) => edit(i, 'url', e.target.value.trim())} />
            {!disabled && (
              <button type="button" className={`${iconBtn} hover:!text-danger-600`} title="Remove these captions" aria-label={`Remove captions ${i + 1}`} onClick={() => change((p) => void (p.captions = (p.captions ?? []).filter((_, j) => j !== i)))}>
                <TrashIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
      {problems.length > 0 && <p className="mt-2 text-caption text-danger-600">{problems[0].replace(/^Captions, captions /, 'Captions ')}</p>}
      {!disabled && list.length < VIDEO_LIMITS.captions && (
        <button type="button" className={`${smallBtn} mt-2`} onClick={() => change((p) => void (p.captions = [...(p.captions ?? []), { lang: '', label: '', url: '' }]))}>
          + Add captions
        </button>
      )}
    </fieldset>
  );
}
