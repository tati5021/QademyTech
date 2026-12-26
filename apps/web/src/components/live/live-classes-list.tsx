'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatInZone, LIVE_LIMITS, liveClassState, timeZoneLabel, type CourseLiveClasses, type LiveClassView } from '@qademy/shared';
import { useT } from '@/components/language';
import { useTimeZone } from '@/components/time-zone';
import { VideoView } from '@/components/video/video-view';
import { apiSend } from '@/lib/api';
import { dated } from '@/lib/counts';
import { openMeeting } from './open-meeting';

const primary = 'inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:opacity-60';
const secondary = 'inline-flex min-h-11 items-center rounded-md border border-border-strong px-5 text-button hover:bg-bg-muted disabled:opacity-60';

/** The live classes of a course as a learner sees them: go in, take a place in a webinar, watch a recording. */
export function LiveClassesList({ initial, signedIn }: { initial: CourseLiveClasses; signedIn: boolean }) {
  const t = useT();
  const zone = useTimeZone();
  const [data, setData] = useState(initial);
  const [now, setNow] = useState<Date | null>(null);
  // "Go in" appears by itself when the time comes.
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const classes = data.classes.map((c) => (now && c.state !== 'CANCELED' ? { ...c, state: liveClassState(c, now) } : c));
  const ahead = classes.filter((c) => c.state === 'UPCOMING' || c.state === 'OPEN');
  const past = classes.filter((c) => c.state === 'ENDED' || c.state === 'CANCELED');
  return (
    <>
      <p className="mt-2 text-body-sm text-text-secondary">{t('Times are in {zone}.', { zone: timeZoneLabel(zone) })}</p>
      <h2 className="mt-8 font-display text-h3">{t('Coming up')}</h2>
      {ahead.length ? (
        <ul className="mt-4 flex flex-col gap-4">
          {ahead.map((c) => (
            <Item key={c.id} c={c} enrolled={data.enrolled} signedIn={signedIn} onChange={setData} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-body text-text-secondary">{data.enrolled ? t('Nothing is planned now. You get a notification when your instructor schedules a live class.') : t('No webinar is planned now.')}</p>
      )}
      {past.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-h3">{t('Held before')}</h2>
          <ul className="mt-4 flex flex-col gap-4">
            {past.map((c) => (
              <Item key={c.id} c={c} enrolled={data.enrolled} signedIn={signedIn} onChange={setData} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Item({ c, enrolled, signedIn, onChange }: { c: LiveClassView; enrolled: boolean; signedIn: boolean; onChange: (d: CourseLiveClasses) => void }) {
  const t = useT();
  const zone = useTimeZone();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [watching, setWatching] = useState(false);
  const place = async (method: 'PUT' | 'DELETE') => {
    setBusy(true);
    setError('');
    try {
      onChange(await apiSend<CourseLiveClasses>(method, `/learning/live-classes/${c.id}/place`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const goIn = async () => {
    setBusy(true);
    setError(await openMeeting(`/learning/live-classes/${c.id}/join`));
    setBusy(false);
  };
  const about = <span className="sr-only">: {c.title}</span>;
  return (
    <li className="rounded-lg border border-border p-5">
      <p className="text-caption font-semibold text-text-secondary">{c.kind === 'WEBINAR' ? t('Webinar') : t('Live class')}</p>
      <h3 className="mt-1 font-display text-h4 break-words">{c.title}</h3>
      <p className="mt-1 text-body">
        <time dateTime={c.startsAt}>{dated(t, formatInZone(c.startsAt, 'longDateTime', zone))}</time> · {t('{n} min', { n: c.minutes })} · {c.host}
      </p>
      {c.about && <p className="mt-2 max-w-3xl text-body break-words whitespace-pre-line text-text-secondary">{c.about}</p>}
      {c.state === 'CANCELED' && <p className="mt-3 text-body font-semibold text-danger-600">{t('Cancelled')}</p>}
      {c.state === 'ENDED' && !c.recordingUrl && <p className="mt-3 text-body-sm text-text-secondary">{t('There is no recording yet.')}</p>}
      {c.state === 'UPCOMING' && c.mine && <p className="mt-3 text-body-sm text-text-secondary">{t('You can go in from {n} minutes before it starts.', { n: LIVE_LIMITS.openBefore })}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {c.mine && c.state === 'OPEN' && (
          <button type="button" className={primary} disabled={busy} onClick={() => void goIn()}>
            {t('Go in')}
            {about}
          </button>
        )}
        {!c.mine &&
          (signedIn ? (
            <button type="button" className={primary} disabled={busy} onClick={() => void place('PUT')}>
              {t('Take a place')}
              {about}
            </button>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/courses/${c.course.slug}/live`)}`} className={primary}>
              {t('Log in to take a place')}
              {about}
            </Link>
          ))}
        {c.mine && !enrolled && c.kind === 'WEBINAR' && (c.state === 'UPCOMING' || c.state === 'OPEN') && (
          <button type="button" className={secondary} disabled={busy} onClick={() => void place('DELETE')}>
            {t('Give up my place')}
            {about}
          </button>
        )}
        {c.recordingUrl && !watching && (
          <button type="button" className={secondary} onClick={() => setWatching(true)}>
            {t('Watch the recording')}
            {about}
          </button>
        )}
      </div>
      {watching && c.recordingUrl && (
        <div className="mt-4 max-w-3xl overflow-hidden rounded-lg">
          <VideoView url={c.recordingUrl} title={t('Recording: {title}', { title: c.title })} addressPath={`/learning/live-classes/${c.id}/recording`} autoPlay />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {t(error)}
        </p>
      )}
    </li>
  );
}
