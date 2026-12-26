'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import type { CareerTrackView, TrackItem } from '@qademy/shared';
import { useT } from '@/components/language';
import { ApiError, apiSend } from '@/lib/api';
import { InlineCode } from './inline-code';

type Tick = (item: string, done: boolean, link?: string) => Promise<string | null>;

/** A track's projects and interview questions (FR-ADV-007); a signed-in learner ticks off what they did or can answer. */
export function TrackChecklist({ initial, signedIn }: { initial: CareerTrackView; signedIn: boolean }) {
  const t = useT();
  const [track, setTrack] = useState(initial);
  const canTick = signedIn && track.published;
  const tick: Tick = async (item, done, link) => {
    try {
      setTrack(await apiSend<CareerTrackView>('POST', `/career-tracks/${encodeURIComponent(track.slug)}/progress`, { item, done, link }));
      return null;
    } catch (e) {
      return e instanceof ApiError ? t(e.message) : t('Something went wrong. Please try again.');
    }
  };
  const { projects, ready } = track.progress;
  const pct = track.pct ?? 0;
  return (
    <>
      {canTick ? (
        <section aria-label={t('Your progress in this track')} className="mt-10 max-w-3xl rounded-lg border border-border p-5">
          <p className="text-body font-semibold" role="status">
            {t('You have done {pct}% of this track', { pct })}
          </p>
          <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-body-sm text-text-secondary">{t('Courses, projects and interview questions each count for a third.')}</p>
        </section>
      ) : (
        !signedIn && (
          <p className="mt-10 text-body">
            <Link href={`/login?next=${encodeURIComponent(`/career-tracks/${track.slug}`)}`} className="text-primary underline underline-offset-2">
              {t('Log in to keep track of your progress')}
            </Link>
          </p>
        )
      )}
      <section aria-labelledby="track-projects" className="mt-10 max-w-3xl">
        <h2 id="track-projects" className="font-display text-h2">
          {t('Projects')}
        </h2>
        <p className="mt-1 text-body text-text-secondary">{t('Build these to show what you can do. Put them where an employer can see them, such as GitHub.')}</p>
        <ol className="mt-4 flex flex-col gap-4">
          {track.projectItems.map((p) => (
            <Project key={p.id} item={p} done={projects[p.id] ?? null} tick={canTick ? tick : null} />
          ))}
        </ol>
      </section>
      <section aria-labelledby="track-interview" className="mt-10 max-w-3xl">
        <h2 id="track-interview" className="font-display text-h2">
          {t('Interview preparation')}
        </h2>
        <p className="mt-1 text-body text-text-secondary">{t('Answer each question aloud first, then open the answer and compare.')}</p>
        {canTick && <p className="mt-2 text-body-sm font-semibold">{t('{n} of {total} ready', { n: track.interviewItems.filter((q) => ready.includes(q.id)).length, total: track.interviewItems.length })}</p>}
        <ol className="mt-4 flex flex-col gap-3">
          {track.interviewItems.map((q) => (
            <Question key={q.id} item={q} ready={ready.includes(q.id)} tick={canTick ? tick : null} />
          ))}
        </ol>
      </section>
    </>
  );
}

const Text = ({ text }: { text: string }) => (
  <p className="whitespace-pre-wrap break-words text-body">
    <InlineCode text={text} />
  </p>
);

function Project({ item, done, tick }: { item: TrackItem; done: { link: string | null } | null; tick: Tick | null }) {
  const t = useT();
  const id = useId();
  const [link, setLink] = useState(done?.link ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (on: boolean) => {
    if (!tick) return;
    setBusy(true);
    setError(await tick(item.id, on, on ? link.trim() : undefined));
    setBusy(false);
  };
  return (
    <li className="rounded-lg border border-border p-5">
      <h3 className="font-display text-h4 break-words">
        {item.title}
        {done && <span className="ml-2 text-body-sm font-semibold text-success-600">{t('Done')}</span>}
      </h3>
      <div className="mt-2">
        <Text text={item.text} />
      </div>
      {done?.link && (
        <a href={done.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-block text-body-sm break-all text-primary underline underline-offset-2">
          {done.link}
        </a>
      )}
      {tick && (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(true);
          }}
        >
          <div className="min-w-0 flex-1 basis-60">
            <label htmlFor={id} className="text-label">
              {t('Link to your work (optional)')}
            </label>
            <input id={id} type="url" inputMode="url" placeholder="https://" maxLength={300} value={link} onChange={(e) => setLink(e.target.value)} className="mt-1 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body-sm" />
          </div>
          <button type="submit" disabled={busy} className="inline-flex h-11 items-center rounded-md border border-border-strong px-4 text-button hover:bg-bg-muted disabled:opacity-60">
            {done ? t('Save the link') : t('I’ve done this')}
            <span className="sr-only">: {item.title}</span>
          </button>
          {done && (
            <button type="button" disabled={busy} onClick={() => void send(false)} className="inline-flex h-11 items-center rounded-md px-3 text-body-sm text-text-secondary underline underline-offset-2 hover:text-text">
              {t('Not done yet')}
              <span className="sr-only">: {item.title}</span>
            </button>
          )}
          {error && (
            <p role="alert" className="w-full text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </form>
      )}
    </li>
  );
}

function Question({ item, ready, tick }: { item: TrackItem; ready: boolean; tick: Tick | null }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  // The tick shows at once, and goes back if it couldn't be saved.
  const [wanted, setWanted] = useState<boolean | null>(null);
  const change = async (on: boolean) => {
    if (!tick) return;
    setWanted(on);
    setError(await tick(item.id, on));
    setWanted(null);
  };
  return (
    <li className="rounded-lg border border-border">
      <details>
        <summary className="cursor-pointer px-4 py-3 text-body font-semibold break-words">
          <InlineCode text={item.title} />
          {ready && <span className="ml-2 text-body-sm text-success-600">{t('Ready')}</span>}
        </summary>
        <div className="border-t border-border px-4 py-3">
          <Text text={item.text} />
          {tick && (
            <label className="mt-3 flex items-center gap-2 text-body-sm">
              <input type="checkbox" className="size-5 accent-primary" checked={wanted ?? ready} onChange={(e) => void change(e.target.checked)} />
              {t('I can answer this')}
            </label>
          )}
          {error && (
            <p role="alert" className="mt-2 text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}
