'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ANNOUNCEMENT_LIMITS,
  checkAnnouncement,
  formatInZone,
  type AnnouncementCourse,
  type AnnouncementField,
  type InstructorAnnouncements,
} from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { useTimeZone } from '../time-zone';

const input = 'mt-1 w-full rounded-md border border-border-strong bg-bg px-3 text-body';
const plural = (n: number, w: string) => `${n.toLocaleString('en-IN')} ${w}${n === 1 ? '' : 's'}`;

/** Instructor › Announcements (FR-INS-015): choose a course, write an announcement and send it; see and delete those sent. */
export function AnnouncementsManager({ courses, initial }: { courses: AnnouncementCourse[]; initial: InstructorAnnouncements | null }) {
  const id = useId();
  const router = useRouter();
  const timeZone = useTimeZone();
  const [data, setData] = useState(initial);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Partial<Record<AnnouncementField, string>>>({});
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const refs = useRef<Partial<Record<AnnouncementField, HTMLElement | null>>>({});

  const course = data?.course ?? null;
  const path = course ? `/studio/announcements/${encodeURIComponent(course.slug)}` : '';
  const when = (iso: string) => formatInZone(iso, 'dateTime', timeZone);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    const checked = checkAnnouncement({ title, body });
    if (!checked.ok) {
      setErrors(checked.problems);
      const first = (['title', 'body'] as AnnouncementField[]).find((f) => checked.problems[f]);
      if (first) refs.current[first]?.focus();
      return;
    }
    setErrors({});
    setError('');
    setStatus('');
    setBusy(true);
    try {
      const next = await apiSend<InstructorAnnouncements>('POST', path, checked.value);
      setData(next);
      setTitle('');
      setBody('');
      setStatus(`Sent to ${plural(next.announcements[0]?.recipients ?? 0, 'learner')} of “${course.title}”.`);
    } catch (err) {
      const fields = err instanceof ApiError ? (err.body as { fields?: Partial<Record<AnnouncementField, string>> }).fields : undefined;
      if (fields) setErrors(fields);
      else setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (annId: string, annTitle: string) => {
    setBusy(true);
    setError('');
    try {
      setData(await apiSend<InstructorAnnouncements>('DELETE', `${path}/${encodeURIComponent(annId)}`));
      setStatus(`“${annTitle}” is deleted: learners no longer see it on the course page.`);
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const err = (f: AnnouncementField) =>
    errors[f] ? (
      <p id={`${id}-${f}-err`} className="mt-1 text-body-sm text-danger-600">
        {errors[f]}
      </p>
    ) : null;

  return (
    <>
      <div className="mt-6 max-w-md">
        <label htmlFor={`${id}-course`} className="text-label">
          Course
        </label>
        <select
          id={`${id}-course`}
          value={course?.slug ?? ''}
          onChange={(e) => router.push(`/instructor/announcements?course=${encodeURIComponent(e.target.value)}`)}
          className={`${input} h-11`}
        >
          {courses.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.title} ({plural(c.learners, 'learner')})
            </option>
          ))}
        </select>
      </div>

      <p role="status" className={status ? 'mt-4 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-4 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      {data === null || course === null ? (
        <p className="mt-6 text-body text-text-secondary">We couldn’t load this course’s announcements just now. Please try again in a moment.</p>
      ) : (
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-2">
          <section aria-labelledby={`${id}-new`} className="rounded-lg border border-border p-5">
            <h2 id={`${id}-new`} className="font-display text-h4">
              New announcement
            </h2>
            <p className="mt-1 text-body-sm text-text-secondary">
              It goes to {plural(course.learners, 'learner')} enrolled in “{course.title}”. {data.sentThisWeek} of {ANNOUNCEMENT_LIMITS.perWindow} sent in the last{' '}
              {ANNOUNCEMENT_LIMITS.windowDays} days.
            </p>
            {data.nextAllowedAt ? (
              <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-body-sm text-amber-900">
                You’ve sent {ANNOUNCEMENT_LIMITS.perWindow} announcements to this course in the last {ANNOUNCEMENT_LIMITS.windowDays} days. You can send the next one from{' '}
                {when(data.nextAllowedAt)}.
              </p>
            ) : (
              <form onSubmit={send} noValidate className="mt-4 flex flex-col gap-4">
                <div>
                  <label htmlFor={`${id}-title`} className="text-label">
                    Title
                  </label>
                  <input
                    id={`${id}-title`}
                    ref={(el) => {
                      refs.current.title = el;
                    }}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={ANNOUNCEMENT_LIMITS.titleMax}
                    aria-invalid={!!errors.title}
                    aria-describedby={errors.title ? `${id}-title-err` : undefined}
                    className={`${input} h-11`}
                  />
                  {err('title')}
                </div>
                <div>
                  <label htmlFor={`${id}-body`} className="text-label">
                    Message
                  </label>
                  <textarea
                    id={`${id}-body`}
                    ref={(el) => {
                      refs.current.body = el;
                    }}
                    rows={8}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    maxLength={ANNOUNCEMENT_LIMITS.bodyMax}
                    aria-invalid={!!errors.body}
                    aria-describedby={[`${id}-body-hint`, errors.body ? `${id}-body-err` : ''].filter(Boolean).join(' ')}
                    className={`${input} py-2`}
                  />
                  <p id={`${id}-body-hint`} className="mt-1 text-caption text-text-secondary">
                    Plain text, up to {ANNOUNCEMENT_LIMITS.bodyMax.toLocaleString('en-IN')} characters. It can’t be changed once sent.
                  </p>
                  {err('body')}
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={busy || course.learners === 0}
                    aria-busy={busy}
                    className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? 'Sending…' : `Send to ${plural(course.learners, 'learner')}`}
                  </button>
                  {course.learners === 0 && <p className="mt-1 text-body-sm text-text-secondary">Nobody is enrolled yet.</p>}
                </div>
              </form>
            )}
          </section>

          <section aria-labelledby={`${id}-sent`}>
            <h2 id={`${id}-sent`} className="font-display text-h4">
              Sent
            </h2>
            {data.announcements.length === 0 ? (
              <p className="mt-2 text-body text-text-secondary">No announcements sent to this course yet.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {data.announcements.map((a) => (
                  <li key={a.id}>
                    <article aria-labelledby={`${id}-a-${a.id}`} className="rounded-lg border border-border p-4">
                      <h3 id={`${id}-a-${a.id}`} className="font-semibold break-words">
                        {a.title}
                      </h3>
                      <p className="text-caption text-text-secondary">
                        {when(a.createdAt)} · sent to {plural(a.recipients, 'learner')}
                      </p>
                      <SentText title={a.title} body={a.body} />
                      <div className="mt-2 -ml-3 flex flex-wrap items-center gap-2">
                        {confirming === a.id ? (
                          <>
                            <span className="pl-3 text-body-sm">Delete it? Emails already sent stay sent.</span>
                            <button type="button" disabled={busy} onClick={() => void remove(a.id, a.title)} className="inline-flex h-11 items-center rounded-md px-3 text-button font-semibold text-danger-600 hover:bg-bg-subtle">
                              Yes, delete it
                            </button>
                            <button type="button" onClick={() => setConfirming(null)} className="inline-flex h-11 items-center rounded-md px-3 text-button text-text-secondary hover:bg-bg-subtle">
                              Keep it
                            </button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setConfirming(a.id)} aria-label={`Delete: ${a.title}`} className="inline-flex h-11 items-center rounded-md px-3 text-button text-danger-600 hover:bg-bg-subtle">
                            Delete
                          </button>
                        )}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/** A sent announcement's text: its first 4 lines, and all of it on request when there is more. */
function SentText({ title, body }: { title: string; body: string }) {
  const id = useId();
  const text = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  // Whether anything is cut off depends on the width, so it is measured again when that changes.
  useEffect(() => {
    const el = text.current;
    if (!el || open) return;
    const watch = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 1));
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, body]);

  return (
    <>
      <p ref={text} id={id} className={`mt-2 text-body-sm break-words whitespace-pre-line ${open ? '' : 'line-clamp-4'}`}>
        {body}
      </p>
      {(long || open) && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${open ? 'Show less' : 'Read all'}: ${title}`}
          className="-ml-3 inline-flex h-11 items-center rounded-md px-3 text-button text-primary hover:bg-bg-subtle"
        >
          {open ? 'Show less' : 'Read all'}
        </button>
      )}
    </>
  );
}
