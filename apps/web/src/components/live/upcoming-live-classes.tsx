import Link from 'next/link';
import { formatInZone, type LiveClassView } from '@qademy/shared';
import { dated } from '@/lib/counts';
import { getT } from '@/lib/i18n';

/** Live classes coming up (FR-ADV-004): the learner's in My learning, or a course's on its page. */
export async function UpcomingLiveClasses({ classes, timeZone, showCourse, all, className }: { classes: LiveClassView[]; timeZone: string; showCourse?: boolean; /** The page with all of them. */ all?: string; className: string }) {
  const t = await getT();
  if (!classes.length && !all) return null;
  return (
    <section aria-labelledby="live-h" className={className}>
      <h2 id="live-h" className="font-display text-h3">
        {t('Live classes')}
      </h2>
      {classes.length > 0 && (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {classes.map((c) => (
            <li key={c.id} className="rounded-lg border border-border p-4">
              <Link href={`/courses/${c.course.slug}/live`} className="font-semibold break-words text-primary underline underline-offset-2">
                {c.title}
              </Link>
              <p className="mt-1 text-body-sm">
                {dated(t, formatInZone(c.startsAt, 'dateTime', timeZone))} · {t('{n} min', { n: c.minutes })}
                {c.state === 'OPEN' && <strong className="ml-2 text-success-600">{t('Open now')}</strong>}
              </p>
              {showCourse && <p className="mt-1 text-body-sm text-text-secondary">{c.course.title}</p>}
            </li>
          ))}
        </ul>
      )}
      {all && (
        <p className="mt-3">
          <Link href={all} className="text-body text-primary underline underline-offset-2">
            {t('All live classes and recordings')}
          </Link>
        </p>
      )}
    </section>
  );
}
