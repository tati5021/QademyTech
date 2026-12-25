'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import {
  MODERATION_LIMITS,
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  REPORT_TARGET_LABEL,
  type ModerationAction,
  type ModerationItem,
  type ModerationQueue,
  type ReportReason,
} from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';

const button = 'inline-flex h-11 items-center rounded-md border border-border-strong px-4 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const danger = 'inline-flex h-11 items-center rounded-md border border-danger-600 px-4 text-button font-semibold text-danger-600 hover:bg-danger-50 disabled:cursor-wait disabled:opacity-60';
const primary = 'inline-flex h-11 items-center rounded-md bg-primary px-4 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60';
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Admin › Reported content (FR-ADM-005): open reports and hidden posts, with what a moderator can do to each. */
export function ModerationBoard({ initial }: { initial: ModerationQueue }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<'open' | 'hidden'>('open');
  const [status, setStatus] = useState('');
  const items = tab === 'open' ? data.open : data.hidden;

  return (
    <>
      <div role="tablist" aria-label="Which posts" className="mt-6 flex gap-1 border-b border-border">
        {(['open', 'hidden'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            aria-controls="moderation-list"
            onClick={() => setTab(t)}
            className={`-mb-px h-11 border-b-2 px-4 text-button ${tab === t ? 'border-primary text-text' : 'border-transparent text-text-secondary hover:text-text'}`}
          >
            {t === 'open' ? `Open reports (${data.counts.open})` : `Hidden (${data.counts.hidden})`}
          </button>
        ))}
      </div>
      <p role="status" className={status ? 'mt-4 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      <div id="moderation-list" role="tabpanel" aria-label={tab === 'open' ? 'Open reports' : 'Hidden posts'}>
        {items.length === 0 ? (
          <p className="mt-6 text-body text-text-secondary">{tab === 'open' ? 'Nothing is waiting: no reported posts.' : 'No posts are hidden.'}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {items.map((item) => (
              <li key={`${item.type}:${item.id}`}>
                <ItemCard
                  item={item}
                  onDone={(next, message) => {
                    setData(next);
                    setStatus(message);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

const DONE: Record<ModerationAction, string> = {
  hide: 'is hidden. Its author has been told why.',
  remove: 'is removed for good. Its author has been told why.',
  dismiss: 'stays up: its reports are dismissed.',
  restore: 'is visible again. Its author has been told.',
};

function ItemCard({ item, onDone }: { item: ModerationItem; onDone: (q: ModerationQueue, message: string) => void }) {
  const id = useId();
  const [acting, setActing] = useState<'hide' | 'remove' | null>(null);
  const [reason, setReason] = useState<ReportReason | ''>(item.reports.byReason[0]?.reason ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = `${REPORT_TARGET_LABEL[item.type].toLowerCase()} by ${item.author?.name ?? 'a deleted user'}`;

  const send = async (action: ModerationAction) => {
    if ((action === 'hide' || action === 'remove') && !reason) return setError('Choose the reason the author will be told.');
    setBusy(true);
    setError('');
    try {
      const next = await apiPost<ModerationQueue>(`/admin/moderation/${item.type}/${encodeURIComponent(item.id)}`, { action, reason: reason || null, note: note.trim() || null });
      const name = `The ${label}`;
      onDone(next, `${name.charAt(0).toUpperCase()}${name.slice(1)} ${DONE[action]}`);
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <article aria-labelledby={`${id}-h`} className="rounded-lg border border-border p-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-h`} className="text-body font-semibold">
          {REPORT_TARGET_LABEL[item.type]} by {item.author?.name ?? 'a deleted user'}
          <span className="font-normal text-text-secondary"> in </span>
          <Link href={item.link} className="text-primary underline underline-offset-2">
            {item.course.title}
          </Link>
        </h2>
        <span className="text-caption text-text-secondary">Written {when(item.createdAt)}</span>
      </header>

      <blockquote className="mt-3 border-l-4 border-border-strong pl-4">
        {item.type === 'answer' && item.title && <p className="text-caption text-text-secondary">On the question “{item.title}”</p>}
        {item.type === 'reply' && item.title && <p className="text-caption text-text-secondary">{item.title}</p>}
        {item.type === 'message' && item.title && <p className="text-caption text-text-secondary">In the study group “{item.title}”</p>}
        {(item.type === 'question' || item.type === 'group') && item.title && <p className="font-semibold break-words">{item.title}</p>}
        {item.rating !== null && <p className="text-body-sm text-text-secondary">{plural(item.rating, 'star')} out of 5</p>}
        {item.body ? <p className="mt-1 text-body break-words whitespace-pre-wrap">{item.body}</p> : item.type === 'review' ? <p className="text-body-sm text-text-secondary">(Stars only, no written review.)</p> : null}
      </blockquote>

      {item.hiddenAt && (
        <p className="mt-3 text-body-sm text-text-secondary">
          Hidden {when(item.hiddenAt)}
          {item.hiddenReason ? `: ${REPORT_REASON_LABEL[item.hiddenReason].toLowerCase()}` : ''}.
        </p>
      )}
      {item.reports.total > 0 && (
        <div className="mt-3">
          <p className="text-body-sm font-semibold">
            {plural(item.reports.total, 'report')}: {item.reports.byReason.map((r) => `${REPORT_REASON_LABEL[r.reason]}${r.count > 1 ? ` (${r.count})` : ''}`).join(', ')}
          </p>
          {item.reports.latest.some((r) => r.details) && (
            <ul className="mt-1 flex flex-col gap-1 text-body-sm text-text-secondary">
              {item.reports.latest
                .filter((r) => r.details)
                .map((r, i) => (
                  <li key={i} className="break-words">
                    “{r.details}” <span className="text-caption">({REPORT_REASON_LABEL[r.reason].toLowerCase()}, {when(r.at)})</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {acting ? (
        <form
          className="mt-4 flex max-w-xl flex-col gap-3 rounded-md bg-bg-subtle p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(acting);
          }}
          noValidate
        >
          <div>
            <label htmlFor={`${id}-reason`} className="text-label">
              Reason the author is told
            </label>
            <select id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} className="mt-1 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body">
              <option value="">Choose a reason</option>
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {REPORT_REASON_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-note`} className="text-label">
              Note to the author <span className="font-normal text-text-secondary">(optional)</span>
            </label>
            <textarea id={`${id}-note`} rows={2} maxLength={MODERATION_LIMITS.noteMax} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body-sm" />
          </div>
          {acting === 'remove' && (
            <p className="text-body-sm text-danger-600">
              Removing deletes it for good{item.type === 'question' ? ', with all its answers' : item.type === 'group' ? ', with all its messages' : ''}; only the audit log keeps what it said.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} aria-busy={busy} className={acting === 'remove' ? danger : primary}>
              {acting === 'remove' ? `Remove ${item.type}` : `Hide ${item.type}`}
            </button>
            <button type="button" className={button} onClick={() => setActing(null)} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {item.hiddenAt ? (
            <button type="button" className={button} disabled={busy} onClick={() => void send('restore')} aria-label={`Restore the ${label}`}>
              Restore
            </button>
          ) : (
            <>
              <button type="button" className={button} disabled={busy} onClick={() => setActing('hide')} aria-label={`Hide the ${label}`}>
                Hide
              </button>
              <button type="button" className={button} disabled={busy} onClick={() => void send('dismiss')} aria-label={`Keep it: dismiss the reports on the ${label}`}>
                Keep it
              </button>
            </>
          )}
          <button type="button" className={`${button} text-danger-600`} disabled={busy} onClick={() => setActing('remove')} aria-label={`Remove the ${label}`}>
            Remove
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </article>
  );
}
