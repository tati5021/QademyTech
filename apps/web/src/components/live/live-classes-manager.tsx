'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  checkLiveClass,
  formatInZone,
  isRecordingUrl,
  LIVE_LIMITS,
  liveClassState,
  momentOf,
  pickerTime,
  timeZoneLabel,
  uploadedVideoId,
  type HostLiveClass,
  type HostLiveClasses,
  type LiveClassField,
  type LiveClassKind,
  type MeetingProvider,
} from '@qademy/shared';
import { VideoUploadField } from '@/components/builder/video-upload-field';
import { dangerBtn, hint, input, label, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { useT } from '@/components/language';
import { useTimeZone } from '@/components/time-zone';
import { ApiError, apiSend } from '@/lib/api';
import { count, dated } from '@/lib/counts';
import { openMeeting } from './open-meeting';

type Problems = Partial<Record<LiveClassField, string>>;
const FIELDS: LiveClassField[] = ['title', 'about', 'startsAt', 'minutes', 'meetingUrl'];

/** Instructor › Live classes: schedule one, change or cancel it, start it, and add its recording. */
export function LiveClassesManager({ initial }: { initial: HostLiveClasses }) {
  const t = useT();
  const [data, setData] = useState(initial);
  const [form, setForm] = useState<'new' | string | null>(null);
  const [status, setStatus] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const processing = data.classes.some((c) => c.recordingState === 'PROCESSING');
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => void apiSend<HostLiveClasses>('GET', '/studio/live-classes').then(setData, () => {}), 5000);
    return () => clearInterval(timer);
  }, [processing]);
  const ahead = data.classes.filter((c) => c.state === 'UPCOMING' || c.state === 'OPEN').reverse();
  const past = data.classes.filter((c) => !ahead.includes(c));
  const done = (d: HostLiveClasses, said: string) => {
    setData(d);
    setForm(null);
    setStatus(said);
  };
  return (
    <>
      <p role="status" className={status ? 'mt-4 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {data.courses.length === 0 ? (
        <p className="mt-6 text-body text-text-secondary">{t('Once one of your courses is published, you can schedule live classes for it here.')}</p>
      ) : form === 'new' ? (
        <ScheduleForm data={data} onDone={(d) => done(d, t('Scheduled. The learners are being told.'))} onCancel={() => setForm(null)} />
      ) : (
        <button ref={opener} type="button" className={`${primaryBtn} mt-6`} onClick={() => setForm('new')}>
          {t('Schedule a live class')}
        </button>
      )}
      <h2 className="mt-10 font-display text-h3">{t('Coming up')}</h2>
      {ahead.length ? (
        <ul className="mt-4 flex flex-col gap-4">
          {ahead.map((c) => (
            <li key={c.id} className="rounded-lg border border-border p-5">
              {form === c.id ? <ScheduleForm data={data} old={c} onDone={(d) => done(d, t('Saved.'))} onCancel={() => setForm(null)} /> : <Item c={c} onEdit={() => setForm(c.id)} onDone={done} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-body text-text-secondary">{t('Nothing is planned now.')}</p>
      )}
      {past.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-h3">{t('Held before')}</h2>
          <ul className="mt-4 flex flex-col gap-4">
            {past.map((c) => (
              <li key={c.id} className="rounded-lg border border-border p-5">
                <Item c={c} onDone={done} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Item({ c, onEdit, onDone }: { c: HostLiveClass; onEdit?: () => void; onDone: (d: HostLiveClasses, said: string) => void }) {
  const t = useT();
  const zone = useTimeZone();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const held = new Date(c.startsAt) <= new Date();
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const cancel = () => run(async () => onDone(await apiSend<HostLiveClasses>('POST', `/studio/live-classes/${c.id}/cancel`), t('Cancelled. The learners are being told.')));
  const about = <span className="sr-only">: {c.title}</span>;
  return (
    <>
      <p className="text-caption font-semibold text-text-secondary">
        {c.kind === 'WEBINAR' ? t('Webinar') : t('Live class')} · {c.course.title}
      </p>
      <h3 className="mt-1 font-display text-h4 break-words">{c.title}</h3>
      <p className="mt-1 text-body">
        {dated(t, formatInZone(c.startsAt, 'longDateTime', zone))} · {t('{n} min', { n: c.minutes })} · {c.provider === 'ZOOM' ? t('Zoom, made by Qademy') : t('Your own meeting link')}
      </p>
      <p className="mt-1 text-body-sm text-text-secondary">{c.kind === 'WEBINAR' ? count(t, c.people, '{n} place taken', '{n} places taken') : count(t, c.people, '{n} learner', '{n} learners')}</p>
      {c.state === 'CANCELED' ? (
        <p className="mt-2 text-body font-semibold text-danger-600">{t('Cancelled')}</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {onEdit && (
            <button type="button" className={primaryBtn} disabled={busy} onClick={() => void run(async () => setError(await openMeeting(`/studio/live-classes/${c.id}/start`)))}>
              {t('Start as the host')}
              {about}
            </button>
          )}
          {onEdit && liveClassState(c) === 'UPCOMING' && (
            <button type="button" className={secondaryBtn} disabled={busy} onClick={onEdit}>
              {t('Change')}
              {about}
            </button>
          )}
          {onEdit &&
            (asking ? (
              <>
                <span className="text-body-sm">{t('Cancel it and tell the learners?')}</span>
                <button type="button" className={dangerBtn} disabled={busy} onClick={() => void cancel()}>
                  {t('Yes, cancel it')}
                </button>
                <button type="button" className={secondaryBtn} onClick={() => setAsking(false)}>
                  {t('Keep it')}
                </button>
              </>
            ) : (
              <button type="button" className={dangerBtn} disabled={busy} onClick={() => setAsking(true)}>
                {t('Cancel it')}
                {about}
              </button>
            ))}
        </div>
      )}
      {held && c.state !== 'CANCELED' && <Recording c={c} onDone={onDone} />}
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {t(error)}
        </p>
      )}
    </>
  );
}

function Recording({ c, onDone }: { c: HostLiveClass; onDone: (d: HostLiveClasses, said: string) => void }) {
  const t = useT();
  const id = useId();
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const save = async (to: string | null) => {
    setError('');
    if (to !== null && !isRecordingUrl(to)) return setError('Upload the recording, or paste its YouTube or Vimeo address.');
    try {
      onDone(await apiSend<HostLiveClasses>('PUT', `/studio/live-classes/${c.id}/recording`, { url: to }), to ? t('The recording is saved. Learners see it once it can be played.') : t('The recording is taken away.'));
      setUrl('');
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <section aria-label={t('Recording: {title}', { title: c.title })} className="mt-4 border-t border-border pt-4">
      <h4 className="text-body font-semibold">{t('Recording')}</h4>
      {c.provider === 'ZOOM' && !c.recordingUrl && c.recordingState === 'NONE' && <p className={hint}>{t('Zoom’s recording comes here by itself some time after the class ends. You can also add one yourself.')}</p>}
      {(c.recordingState === 'NONE' || uploadedVideoId(c.recordingUrl ?? undefined)) && (
        <VideoUploadField draftId="" startPath={`/studio/live-classes/${c.id}/videos`} url={c.recordingUrl ?? undefined} what="recording" disabled={false} onChange={(to) => void save(to ?? null)} />
      )}
      {c.recordingState === 'NONE' && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(url.trim());
          }}
        >
          <div className="min-w-60 flex-1">
            <label htmlFor={`${id}-url`} className={label}>
              {t('Or its YouTube or Vimeo address')}
            </label>
            <input id={`${id}-url`} type="url" className={`${input} mt-1 h-10`} value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <button type="submit" className={secondaryBtn}>
            {t('Add the recording')}
          </button>
        </form>
      )}
      {c.recordingUrl && !uploadedVideoId(c.recordingUrl) && (
        <p className="mt-2 flex flex-wrap items-center gap-3 text-body-sm">
          <span className="break-all">{c.recordingUrl}</span>
          <button type="button" className={secondaryBtn} onClick={() => void save(null)}>
            {t('Take it away')}
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {t(error)}
        </p>
      )}
    </section>
  );
}

function ScheduleForm({ data, old, onDone, onCancel }: { data: HostLiveClasses; old?: HostLiveClass; onDone: (d: HostLiveClasses) => void; onCancel: () => void }) {
  const t = useT();
  const id = useId();
  const zone = useTimeZone();
  const [v, setV] = useState({
    course: old?.course.slug ?? data.courses[0]?.slug ?? '',
    kind: (old?.kind ?? 'CLASS') as LiveClassKind,
    title: old?.title ?? '',
    about: old?.about ?? '',
    at: old ? pickerTime(old.startsAt, zone) : '',
    minutes: String(old?.minutes ?? 60),
    provider: (old?.provider ?? (data.zoom ? 'ZOOM' : 'LINK')) as MeetingProvider,
    meetingUrl: old?.provider === 'LINK' ? (old.meetingUrl ?? '') : '',
  });
  const [problems, setProblems] = useState<Problems>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const show = (p: Problems) => {
    setProblems(p);
    const f = FIELDS.find((k) => p[k]);
    if (f) document.getElementById(`${id}-${f}`)?.focus();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { kind: v.kind, title: v.title, about: v.about, startsAt: momentOf(v.at, zone) ?? '', minutes: Number(v.minutes), provider: v.provider, meetingUrl: v.meetingUrl };
    const checked = checkLiveClass(body);
    if (!checked.ok) return show(checked.problems);
    show({});
    setError('');
    setBusy(true);
    try {
      onDone(await apiSend<HostLiveClasses>(old ? 'PATCH' : 'POST', `/studio/live-classes${old ? `/${old.id}` : ''}`, { ...checked.value, course: v.course }));
    } catch (err) {
      const fields = err instanceof ApiError ? (err.body as { fields?: Problems }).fields : undefined;
      if (fields) show(fields);
      setError((err as Error).message);
      setBusy(false);
    }
  };
  const bad = (f: LiveClassField) => ({ 'aria-invalid': !!problems[f], 'aria-describedby': problems[f] ? `${id}-${f}-err` : undefined });
  const said = (f: LiveClassField) =>
    problems[f] ? (
      <p id={`${id}-${f}-err`} className="mt-1 text-body-sm text-danger-600">
        {t(problems[f]!)}
      </p>
    ) : null;
  const choice = <T extends string>(name: 'kind' | 'provider', value: T, title: string, help: string, disabled = false) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="radio" name={`${id}-${name}`} className="mt-1 h-5 w-5 accent-primary" checked={v[name] === value} disabled={disabled} onChange={() => setV({ ...v, [name]: value })} />
      <span>
        <span className="block text-body font-semibold">{title}</span>
        <span className="block text-body-sm text-text-secondary">{help}</span>
      </span>
    </label>
  );
  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={old ? t('Change: {title}', { title: old.title }) : t('Schedule a live class')} className={`flex max-w-3xl flex-col gap-5 ${old ? '' : 'mt-6 rounded-lg border border-border p-5'}`}>
      {!old && (
        <>
          <div>
            <label htmlFor={`${id}-course`} className={label}>
              {t('Course')}
            </label>
            <select id={`${id}-course`} className={`${input} mt-1 h-11`} value={v.course} onChange={(e) => setV({ ...v, course: e.target.value })}>
              {data.courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className={`${label} mb-2`}>{t('Who it is for')}</legend>
            {choice('kind', 'CLASS', t('Live class'), t('The learners enrolled in this course.'))}
            {choice('kind', 'WEBINAR', t('Webinar'), t('Anyone with a Qademy account who takes a place, and the learners of this course.'))}
          </fieldset>
        </>
      )}
      <div>
        <label htmlFor={`${id}-title`} className={label}>
          {t('Title')}
        </label>
        <input ref={first} id={`${id}-title`} className={`${input} mt-1 h-11`} maxLength={LIVE_LIMITS.titleMax} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} {...bad('title')} />
        {said('title')}
      </div>
      <div>
        <label htmlFor={`${id}-about`} className={label}>
          {t('What it is about (optional)')}
        </label>
        <textarea id={`${id}-about`} rows={3} className={`${input} mt-1`} maxLength={LIVE_LIMITS.about} value={v.about} onChange={(e) => setV({ ...v, about: e.target.value })} {...bad('about')} />
        {said('about')}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-startsAt`} className={label}>
            {t('Starts')}
          </label>
          <input id={`${id}-startsAt`} type="datetime-local" className={`${input} mt-1 h-11`} value={v.at} onChange={(e) => setV({ ...v, at: e.target.value })} {...bad('startsAt')} />
          <p className={hint}>{t('Times are in {zone}.', { zone: timeZoneLabel(zone) })}</p>
          {said('startsAt')}
        </div>
        <div>
          <label htmlFor={`${id}-minutes`} className={label}>
            {t('Minutes')}
          </label>
          <input id={`${id}-minutes`} type="number" min={LIVE_LIMITS.minutesMin} max={LIVE_LIMITS.minutesMax} step={5} className={`${input} mt-1 h-11`} value={v.minutes} onChange={(e) => setV({ ...v, minutes: e.target.value })} {...bad('minutes')} />
          {said('minutes')}
        </div>
      </div>
      {!old && data.zoom && (
        <fieldset className="flex flex-col gap-2">
          <legend className={`${label} mb-2`}>{t('Where you meet')}</legend>
          {choice('provider', 'ZOOM', t('Zoom, made by Qademy'), t('Qademy makes the meeting, and its recording joins the course by itself.'))}
          {choice('provider', 'LINK', t('Your own meeting link'), t('A Zoom, Google Meet, Microsoft Teams or Webex meeting you made. You add the recording yourself.'))}
        </fieldset>
      )}
      {v.provider === 'LINK' && (
        <div>
          <label htmlFor={`${id}-meetingUrl`} className={label}>
            {t('Meeting link')}
          </label>
          <input id={`${id}-meetingUrl`} type="url" className={`${input} mt-1 h-11`} value={v.meetingUrl} onChange={(e) => setV({ ...v, meetingUrl: e.target.value })} {...bad('meetingUrl')} />
          <p className={hint}>{t('Learners get it only when they go in, from {n} minutes before the start.', { n: LIVE_LIMITS.openBefore })}</p>
          {said('meetingUrl')}
        </div>
      )}
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {t(error)}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" className={primaryBtn} disabled={busy} aria-busy={busy}>
          {old ? t('Save') : t('Schedule it')}
        </button>
        <button type="button" className={secondaryBtn} disabled={busy} onClick={onCancel}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
