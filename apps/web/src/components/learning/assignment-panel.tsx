'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatInZone,
  STATUS_LABELS,
  SUBMISSION_ACCEPT,
  SUBMISSION_LIMITS,
  type AssignmentInfo,
  type AssignmentView,
  type MySubmission,
  type PeerTask,
  type SubmissionFileInfo,
} from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

const quietButton =
  'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const field =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30';
const errorText = (err: unknown) =>
  err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.';
const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * The Assignment panel beside the course player (FR-LRN-008): the assignment on the page shown, the learner's work for
 * it and its grade and feedback; handing work in (text, a link, files, as the assignment allows), changing it before
 * it is graded and handing it in again when sent back; and, for an assignment graded by peers, grading others' work.
 */
export function AssignmentPanel({
  slug,
  pageId,
  pageTitle,
  enrolled,
  onClose,
}: {
  slug: string;
  pageId: string;
  pageTitle: string | null;
  enrolled: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const base = `/learning/courses/${encodeURIComponent(slug)}/assignments/${encodeURIComponent(pageId)}`;
  const [view, setView] = useState<AssignmentView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [grading, setGrading] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setView(await apiSend<AssignmentView>('GET', base));
    } catch (err) {
      setError(t(errorText(err)));
    }
  }, [base]);

  useEffect(() => {
    setView(null);
    setEditing(false);
    setGrading(false);
    void load();
  }, [load]);
  useEffect(() => heading.current?.focus(), []);

  const a = view?.assignment;
  const mine = view?.mine ?? null;
  const showForm = enrolled && !!a && (!mine || editing);

  return (
    <aside aria-labelledby="assignment-h" className="absolute inset-0 z-20 flex flex-col border-l border-border bg-bg md:static md:w-[28rem] md:shrink-0">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="assignment-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          {t('Assignment')}
        </h2>
        <button type="button" onClick={onClose} className={`${quietButton} ml-auto`} aria-label={t('Close the assignment')}>
          {t('Close')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {error && (
          <p role="alert" className="mb-3 rounded-md bg-danger-50 px-3 py-2 text-body-sm text-danger-700">
            {error}
          </p>
        )}
        {!view && !error && <p className="text-body-sm text-text-secondary">{t('Loading…')}</p>}
        {a && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-body-sm font-semibold">{a.title || pageTitle}</p>
              <p className="mt-1 text-caption text-text-secondary">
                {t('{points} points · pass with {pass}% ·', { points: a.points, pass: a.pass })}{' '}{a.reviewer === 'peers' ? `graded by ${a.peerReviews} other ${a.peerReviews === 1 ? 'learner' : 'learners'}` : t('graded by the instructor')}
              </p>
            </div>
            {!enrolled && <p className="text-body-sm text-text-secondary">{t('Learners enrolled in the course hand in their work here.')}</p>}
            {grading && view?.peer ? (
              <PeerGrading base={base} assignment={a} onDone={(v) => (setView(v), setGrading(false))} onBack={() => (setGrading(false), void load())} />
            ) : showForm ? (
              <SubmitForm
                base={base}
                assignment={a}
                mine={mine}
                onCancel={mine ? () => setEditing(false) : undefined}
                onDone={(v) => {
                  setView(v);
                  setEditing(false);
                }}
              />
            ) : (
              mine && <MyWork assignment={a} mine={mine} onEdit={() => setEditing(true)} />
            )}
            {!grading && view?.peer && (
              <section aria-labelledby="peer-h" className="border-t border-border pt-4">
                <h3 id="peer-h" className="text-label">
                  {t('Grade other learners’ work')}
                </h3>
                {view.peer.canReview ? (
                  <>
                    <p className="mt-1 text-body-sm text-text-secondary">
                      {t('You have graded {given}.', { given: view.peer.given })}{' '}{view.peer.waiting ? t('{waiting} waiting for a grade.', { waiting: view.peer.waiting }) : t('Nothing is waiting for a grade from you now.')}
                    </p>
                    {view.peer.waiting > 0 && (
                      <button type="button" className={`${quietButton} mt-2 border border-border`} onClick={() => setGrading(true)}>
                        {t('Grade a piece of work')}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="mt-1 text-body-sm text-text-secondary">{t('Hand in your own work first; then you can grade other learners’.')}</p>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function Files({ files }: { files: SubmissionFileInfo[] }) {
  const t = useT();
  if (!files.length) return null;
  return (
    <ul className="mt-1 flex flex-col gap-1" aria-label={t('Files')}>
      {files.map((f) => (
        <li key={f.id} className="text-body-sm">
          <a href={f.url} className="font-semibold text-primary underline-offset-2 hover:underline">
            {f.name}
          </a>{' '}
          <span className="text-caption text-text-secondary">{size(f.size)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The work as handed in: text, link and files. */
export function WorkShown({ text, link, files }: { text: string | null; link: string | null; files: SubmissionFileInfo[] }) {
  return (
    <div className="flex flex-col gap-2">
      {text && <p className="whitespace-pre-wrap break-words rounded-md bg-bg-subtle px-3 py-2 text-body-sm">{text}</p>}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-body-sm font-semibold text-primary underline-offset-2 hover:underline">
          {link}
        </a>
      )}
      <Files files={files} />
    </div>
  );
}

function MyWork({ assignment, mine, onEdit }: { assignment: AssignmentInfo; mine: MySubmission; onEdit: () => void }) {
  const t = useT();
  const zone = useTimeZone();
  const tone =
    mine.status === 'GRADED' ? (mine.passed ? 'bg-success-50 text-success-700' : 'bg-amber-100 text-amber-900') : mine.status === 'RETURNED' ? 'bg-amber-100 text-amber-900' : 'bg-bg-muted text-text';
  return (
    <section aria-labelledby="mine-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="mine-h" className="text-label">
          {t('Your work')}
        </h3>
        <span className={`rounded-sm px-2 py-0.5 text-caption font-bold ${tone}`}>
          {mine.status === 'GRADED' ? (mine.passed ? t('Passed') : t('Not passed yet')) : t(STATUS_LABELS[mine.status])}
        </span>
      </div>
      <p className="text-caption text-text-secondary">{t('Handed in {submittedAt}', { submittedAt: dated(t, formatInZone(mine.submittedAt, 'dateTime', zone)) })}</p>
      {mine.status === 'GRADED' && mine.score !== null && (
        <p className="text-body">
          {rich(t, '{strong} out of {points}{span}', { strong: <strong className="text-title">{mine.score}</strong>, points: assignment.points, span: <span className="text-body-sm text-text-secondary"> · {mine.gradedBy === 'peers' ? t('the average of other learners’ grades') : t('graded by the instructor')}</span> })}
        </p>
      )}
      {mine.feedback && (
        <div>
          <p className="text-caption font-semibold text-text-secondary">{mine.status === 'RETURNED' ? t('What to change') : t('Feedback from the instructor')}</p>
          <p className="mt-1 whitespace-pre-wrap rounded-md border border-border px-3 py-2 text-body-sm">{mine.feedback}</p>
        </div>
      )}
      {mine.peerGrades.length > 0 && (
        <div>
          <p className="text-caption font-semibold text-text-secondary">{t('Grades from other learners')}</p>
          <ul className="mt-1 flex flex-col gap-2">
            {mine.peerGrades.map((g, i) => (
              <li key={i} className="rounded-md border border-border px-3 py-2 text-body-sm">
                <strong>
                  {g.score} / {assignment.points}
                </strong>
                <p className="mt-1 whitespace-pre-wrap">{g.feedback}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <WorkShown text={mine.text} link={mine.link} files={mine.files} />
      {mine.canEdit && (
        <button type="button" className={`${quietButton} self-start border border-border`} onClick={onEdit}>
          {mine.status === 'RETURNED' ? t('Change and hand in again') : t('Change your work')}
        </button>
      )}
      {mine.status === 'GRADED' && !mine.passed && (
        <p className="text-caption text-text-secondary">{t('Ask in Q&A if you’re unsure how to improve it.')}</p>
      )}
    </section>
  );
}

function SubmitForm({
  base,
  assignment,
  mine,
  onCancel,
  onDone,
}: {
  base: string;
  assignment: AssignmentInfo;
  mine: MySubmission | null;
  onCancel?: () => void;
  onDone: (v: AssignmentView) => void;
}) {
  const t = useT();
  const [text, setText] = useState(mine?.text ?? '');
  const [link, setLink] = useState(mine?.link ?? '');
  const [files, setFiles] = useState<SubmissionFileInfo[]>(mine?.files ?? []);
  const [busy, setBusy] = useState<'upload' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { accepts } = assignment;

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    setBusy('upload');
    try {
      for (const file of Array.from(list)) {
        if (files.length >= SUBMISSION_LIMITS.files) throw new Error(`Hand in at most ${SUBMISSION_LIMITS.files} files.`);
        if (file.size > SUBMISSION_LIMITS.bytes) throw new Error(`“${file.name}” is larger than 20 MB.`);
        const body = new FormData();
        body.append('file', file);
        const saved = await apiSend<SubmissionFileInfo>('POST', `${base}/files`, body);
        setFiles((f) => [...f, saved]);
      }
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setBusy(null);
      if (picker.current) picker.current.value = '';
    }
  };

  const remove = async (f: SubmissionFileInfo) => {
    setFiles((list) => list.filter((x) => x.id !== f.id));
    // A file not yet handed in is deleted now; one already handed in goes when the work is handed in without it.
    if (!mine?.files.some((x) => x.id === f.id)) await apiSend('DELETE', `${base}/files/${encodeURIComponent(f.id)}`).catch(() => undefined);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('submit');
    try {
      onDone(
        await apiSend<AssignmentView>('PUT', `${base}/submission`, {
          ...(accepts.text ? { text } : {}),
          ...(accepts.link ? { link } : {}),
          ...(accepts.files ? { fileIds: files.map((f) => f.id) } : {}),
        }),
      );
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label={t('Hand in your work')}>
      {mine?.status === 'RETURNED' && mine.feedback && (
        <div className="rounded-md bg-amber-100 px-3 py-2 text-body-sm text-amber-900">
          <p className="font-semibold">{t('What to change')}</p>
          <p className="mt-1 whitespace-pre-wrap">{mine.feedback}</p>
        </div>
      )}
      {accepts.text && (
        <label className="flex flex-col gap-1">
          <span className="text-label">{t('Your answer')}</span>
          <textarea className={`${field} min-h-40`} value={text} maxLength={SUBMISSION_LIMITS.text} onChange={(e) => setText(e.target.value)} />
          <span className="text-caption text-text-secondary">
            {text.length.toLocaleString('en-IN')} / {SUBMISSION_LIMITS.text.toLocaleString('en-IN')}
          </span>
        </label>
      )}
      {accepts.link && (
        <label className="flex flex-col gap-1">
          <span className="text-label">{t('Link')}</span>
          <input type="url" inputMode="url" className={field} placeholder="https://" value={link} maxLength={SUBMISSION_LIMITS.link} onChange={(e) => setLink(e.target.value)} />
          <span className="text-caption text-text-secondary">{t('Such as a repository or a shared document: make sure graders can open it.')}</span>
        </label>
      )}
      {accepts.files && (
        <div className="flex flex-col gap-1">
          <span className="text-label" id="files-h">
            {t('Files')}
          </span>
          {files.length > 0 && (
            <ul className="flex flex-col gap-1" aria-labelledby="files-h">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 text-body-sm">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-caption text-text-secondary">{size(f.size)}</span>
                  <button type="button" className="text-caption font-semibold text-danger-600 hover:underline" onClick={() => void remove(f)} aria-label={t('Remove {name}', { name: f.name })}>
                    {t('Remove')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {files.length < SUBMISSION_LIMITS.files && (
            <label className={`${quietButton} cursor-pointer self-start border border-border ${busy === 'upload' ? 'opacity-60' : ''}`}>
              {busy === 'upload' ? t('Uploading…') : t('Add files')}
              <input ref={picker} type="file" multiple accept={SUBMISSION_ACCEPT} className="sr-only" disabled={!!busy} onChange={(e) => void upload(e.target.files)} />
            </label>
          )}
          <span className="text-caption text-text-secondary">{t('Up to {files} files, 20 MB each.', { files: SUBMISSION_LIMITS.files })}</span>
        </div>
      )}
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className={primaryButton} disabled={!!busy}>
          {busy === 'submit' ? t('Handing in…') : mine ? t('Hand in again') : t('Hand in')}
        </button>
        {onCancel && (
          <button type="button" className={quietButton} onClick={onCancel}>
            {t('Cancel')}
          </button>
        )}
      </div>
    </form>
  );
}

function PeerGrading({
  base,
  assignment,
  onDone,
  onBack,
}: {
  base: string;
  assignment: AssignmentInfo;
  onDone: (v: AssignmentView) => void;
  onBack: () => void;
}) {
  const t = useT();
  const [task, setTask] = useState<PeerTask | null | undefined>(undefined);
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiSend<{ task: PeerTask | null }>('GET', `${base}/peer-review`)
      .then((r) => setTask(r.task))
      .catch((err) => (setError(t(errorText(err))), setTask(null)));
  }, [base]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    setError(null);
    setBusy(true);
    try {
      onDone(await apiSend<AssignmentView>('POST', `${base}/peer-review/${encodeURIComponent(task.submissionId)}`, { score: score === '' ? null : Number(score), feedback }));
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="grade-h" className="flex flex-col gap-3">
      <button type="button" className={`${quietButton} -ml-3 self-start`} onClick={onBack}>
        {t('← Back')}
      </button>
      <h3 id="grade-h" className="text-label">
        {t('Grade this work')}
      </h3>
      {task === undefined && <p className="text-body-sm text-text-secondary">{t('Loading…')}</p>}
      {task === null && !error && <p className="text-body-sm text-text-secondary">{t('Nothing is waiting for a grade from you now.')}</p>}
      {task && (
        <>
          <WorkShown text={task.text} link={task.link} files={task.files} />
          {assignment.rubricHtml && (
            <details className="rounded-md border border-border px-3 py-2">
              <summary className="cursor-pointer text-body-sm font-semibold">{t('How to grade it')}</summary>
              <div className="lesson-html mt-2 text-body-sm" dangerouslySetInnerHTML={{ __html: assignment.rubricHtml }} />
            </details>
          )}
          <form onSubmit={submit} className="flex flex-col gap-3" aria-label={t('Your grade')}>
            <label className="flex flex-col gap-1">
              <span className="text-label">{t('Points (0 to {points})', { points: assignment.points })}</span>
              <input type="number" min={0} max={assignment.points} step={1} required className={`${field} max-w-32`} value={score} onChange={(e) => setScore(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label">{t('Feedback')}</span>
              <textarea className={`${field} min-h-28`} required maxLength={SUBMISSION_LIMITS.feedback} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder={t('What works well, and what would make it better')} />
            </label>
            <button type="submit" className={`${primaryButton} self-start`} disabled={busy}>
              {busy ? t('Saving…') : t('Give this grade')}
            </button>
          </form>
        </>
      )}
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </section>
  );
}
