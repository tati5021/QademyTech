'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { formatInZone, INBOX_LIMITS, type InAppNotification, type NotificationList, type UnreadCount } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { announceUnread } from '../header-menus';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { count, dated } from '@/lib/counts';

const tab = 'inline-flex h-11 items-center rounded-md px-4 text-button transition-colors';
const action = 'inline-flex h-11 items-center rounded-md px-3 text-button hover:bg-bg-muted';

/**
 * The Notifications page (FR-NOT-003): all of them or the unread ones, newest first, 20 at a time. Opening one marks it
 * read and goes where it leads; each can be marked read or deleted, and all marked read or, after a
 * confirm step, deleted at once.
 */
export function NotificationsList({ initial, unreadOnly }: { initial: NotificationList; unreadOnly: boolean }) {
  const t = useT();
  const router = useRouter();
  const timeZone = useTimeZone();
  const [items, setItems] = useState<InAppNotification[]>(initial.notifications);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [unread, setUnread] = useState(initial.unread);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [confirming, setConfirming] = useState(false);
  const deleteAllButton = useRef<HTMLButtonElement>(null);
  const statusLine = useRef<HTMLParagraphElement>(null);

  const counted = (n: number) => {
    setUnread(n);
    announceUnread(n);
  };
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));

  const more = async () => {
    if (!cursor) return;
    setBusy(true);
    setError('');
    try {
      const next = await apiSend<NotificationList>('GET', `/notifications?cursor=${encodeURIComponent(cursor)}${unreadOnly ? '&unread=1' : ''}`);
      setItems((a) => [...a, ...next.notifications.filter((n) => !a.some((m) => m.id === n.id))]);
      setCursor(next.nextCursor);
      counted(next.unread);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (n: InAppNotification) => {
    const r = await apiSend<UnreadCount>('POST', `/notifications/${encodeURIComponent(n.id)}/read`);
    counted(r.unread);
    setItems((a) => a.map((m) => (m.id === n.id ? { ...m, read: true } : m)));
  };

  const openOne = async (e: React.MouseEvent, n: InAppNotification) => {
    if (!n.link) return;
    e.preventDefault();
    if (!n.read) await markRead(n).catch(() => undefined);
    router.push(n.link);
  };

  const readOne = async (n: InAppNotification) => {
    setError('');
    try {
      await markRead(n);
      setStatus(t('Marked as read: {title}', { title: t(n.title) }));
    } catch (err) {
      fail(err);
    }
  };

  const remove = async (n: InAppNotification) => {
    setError('');
    try {
      counted((await apiSend<UnreadCount>('DELETE', `/notifications/${encodeURIComponent(n.id)}`)).unread);
      setItems((a) => a.filter((m) => m.id !== n.id));
      setStatus(t('Deleted: {title}', { title: t(n.title) }));
    } catch (err) {
      fail(err);
    }
  };

  const readAll = async () => {
    setBusy(true);
    setError('');
    try {
      counted((await apiSend<UnreadCount>('POST', '/notifications/read-all')).unread);
      setItems((a) => a.map((m) => ({ ...m, read: true })));
      setStatus(t('All your notifications are marked as read.'));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const keepAll = () => {
    setConfirming(false);
    // Its button is back after this render.
    setTimeout(() => deleteAllButton.current?.focus());
  };

  const removeAll = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await apiSend<UnreadCount & { deleted: number }>('DELETE', '/notifications');
      counted(r.unread);
      setItems([]);
      setCursor(null);
      setConfirming(false);
      setStatus(count(t, r.deleted, 'Deleted {n} notification.', 'Deleted {n} notifications.'));
      // The focused button is gone: go to what happened.
      statusLine.current?.focus();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={t('Show')} className="flex gap-1">
          <Link href="/notifications" aria-current={unreadOnly ? undefined : 'page'} className={`${tab} ${unreadOnly ? 'text-text hover:bg-bg-muted' : 'bg-bg-muted font-semibold text-text'}`}>
            {t('All')}
          </Link>
          <Link href="/notifications?show=unread" aria-current={unreadOnly ? 'page' : undefined} className={`${tab} ${unreadOnly ? 'bg-bg-muted font-semibold text-text' : 'text-text hover:bg-bg-muted'}`}>
            {t('Unread ({unread})', { unread: unread.toLocaleString('en-IN') })}
          </Link>
        </nav>
        <div className="flex flex-wrap gap-2">
          {unread > 0 && (
            <button type="button" onClick={readAll} disabled={busy} className="inline-flex h-11 items-center rounded-md border border-border-strong px-4 text-button text-text hover:bg-bg-subtle disabled:opacity-60">
              {t('Mark all as read')}
            </button>
          )}
          {items.length > 0 && !confirming && (
            <button
              ref={deleteAllButton}
              type="button"
              onClick={() => {
                setStatus('');
                setConfirming(true);
              }}
              disabled={busy}
              className="inline-flex h-11 items-center rounded-md border border-border-strong px-4 text-button text-danger-600 hover:bg-bg-subtle disabled:opacity-60"
            >
              {t('Delete all')}
            </button>
          )}
        </div>
      </div>

      {confirming && items.length > 0 && (
        <div role="group" aria-labelledby="delete-all-question" className="mt-3 rounded-lg border border-danger-600 p-4">
          <p id="delete-all-question" className="text-body">
            {t('Delete all your notifications, read and unread')}{unread > 0 ? t(' ({unread} unread)', { unread: unread.toLocaleString('en-IN') }) : ''}{t('? You can’t get them back.')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void removeAll()} disabled={busy} className="inline-flex h-11 items-center rounded-md border border-danger-600 px-4 text-button text-danger-600 hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60">
              {busy ? t('Deleting…') : t('Yes, delete all')}
            </button>
            <button type="button" autoFocus onClick={keepAll} disabled={busy} className="inline-flex h-11 items-center rounded-md border border-border-strong px-4 text-button text-text hover:bg-bg-subtle disabled:opacity-60">
              {t('Keep them')}
            </button>
          </div>
        </div>
      )}

      <p ref={statusLine} tabIndex={-1} role="status" className={status ? 'mt-3 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">
          {unreadOnly ? t('You’ve read all your notifications.') : t('No notifications. Answers to your questions, grades and announcements from your courses will show here.')}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {items.map((n) => (
            <li key={n.id}>
              <article aria-labelledby={`n-${n.id}`} className={`rounded-lg border p-4 ${n.read ? 'border-border' : 'border-primary bg-bg-subtle'}`}>
                <h2 id={`n-${n.id}`} className={`text-body break-words ${n.read ? '' : 'font-semibold'}`}>
                  {!n.read && <span className="mr-2 inline-block rounded-full bg-primary px-2 text-caption font-bold text-on-primary">{t('New')}</span>}
                  {n.link ? (
                    <Link href={n.link} onClick={(e) => void openOne(e, n)} className="text-text hover:text-primary hover:underline">
                      {t(n.title)}
                    </Link>
                  ) : (
                    t(n.title)
                  )}
                </h2>
                <p className="text-caption text-text-secondary">{dated(t, formatInZone(n.createdAt, 'dateTime', timeZone))}</p>
                {n.body && <p className="mt-2 line-clamp-4 text-body-sm break-words whitespace-pre-line">{t(n.body)}</p>}
                <div className="mt-2 -ml-3 flex flex-wrap gap-1">
                  {!n.read && (
                    <button type="button" onClick={() => void readOne(n)} aria-label={t('Mark as read: {title}', { title: t(n.title) })} className={`${action} text-primary`}>
                      {t('Mark as read')}
                    </button>
                  )}
                  <button type="button" onClick={() => void remove(n)} aria-label={t('Delete: {title}', { title: t(n.title) })} className={`${action} text-danger-600`}>
                    {t('Delete')}
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {cursor && (
        <button type="button" onClick={more} disabled={busy} className="mt-4 inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60">
          {busy ? t('Loading…') : t('Show older notifications')}
        </button>
      )}
      <p className="mt-6 text-caption text-text-secondary">{t('Read notifications are deleted after {keepReadDays} days.', { keepReadDays: INBOX_LIMITS.keepReadDays })}</p>
    </div>
  );
}
