'use client';

import { useState } from 'react';
import { formatInZone, type CourseAnnouncement, type CourseAnnouncements } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

/**
 * Announcements on a course page (FR-COM-003), for learners enrolled in it: what its instructor announced, newest first.
 * The notification and email of each one link here (#announcements).
 */
export function CourseAnnouncementsList({ slug, initial }: { slug: string; initial: CourseAnnouncements }) {
  const t = useT();
  const timeZone = useTimeZone();
  const [items, setItems] = useState<CourseAnnouncement[]>(initial.announcements);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const more = async () => {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    try {
      const next = await apiSend<CourseAnnouncements>('GET', `/learning/courses/${encodeURIComponent(slug)}/announcements?cursor=${encodeURIComponent(cursor)}`);
      setItems((a) => [...a, ...next.announcements]);
      setCursor(next.nextCursor);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t('Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="announcements" aria-labelledby="announcements-h" className="mb-10 scroll-mt-4">
      <h2 id="announcements-h" className="font-display text-h3">
        {t('Announcements')}
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">{t('The instructor hasn’t posted any announcements yet. You’ll be told when they do.')}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {items.map((a) => (
            <li key={a.id}>
              <article aria-labelledby={`ann-${a.id}`} className="rounded-lg border border-border p-4">
                <h3 id={`ann-${a.id}`} className="font-display text-card-title break-words">
                  {a.title}
                </h3>
                <p className="text-caption text-text-secondary">
                  {a.author ? `${a.author.name} · ` : ''}
                  {dated(t, formatInZone(a.createdAt, 'longDate', timeZone))}
                </p>
                <p className="mt-2 max-w-3xl text-body break-words whitespace-pre-line">{a.body}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <div className="mt-4">
          <button
            type="button"
            onClick={more}
            disabled={loading}
            className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? t('Loading…') : t('Show older announcements')}
          </button>
          {error && (
            <p role="alert" className="mt-2 text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
