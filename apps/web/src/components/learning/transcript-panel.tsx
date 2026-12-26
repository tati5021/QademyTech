'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  activeLine,
  inLanguage,
  parseVtt,
  searchForm,
  searchTranscript,
  timestampLabel,
  TRANSCRIPT_LIMITS,
  type TranscriptLine,
  type TranscriptSource,
} from '@qademy/shared';
import { useT } from '@/components/language';

const quietButton = 'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle';
const field =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30';

/** The subtitles language chosen in the player, which keeps it in this browser (player-video.ts). */
function chosenLanguage(): string | null {
  try {
    return JSON.parse(localStorage.getItem('qademy:video:captions') ?? 'null') as string | null;
  } catch {
    return null;
  }
}

type Loaded = { url: string; lines: TranscriptLine[] } | { url: string; error: string };

/** The text of a line with the words searched for marked. */
function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  // Find each word in the simple form of the text; the simple form keeps the length of plain letters, so marks are
  // placed on the original text only when the lengths agree (otherwise the line is shown unmarked).
  const simple = searchForm(text);
  if (simple.length !== text.replace(/\s+/g, ' ').trim().length) return <>{text}</>;
  const flat = text.replace(/\s+/g, ' ').trim();
  const hit = new Array<boolean>(flat.length).fill(false);
  for (const w of words) {
    let i = simple.indexOf(w);
    while (i >= 0) {
      for (let k = i; k < i + w.length; k++) hit[k] = true;
      i = simple.indexOf(w, i + w.length);
    }
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < flat.length; i++) {
    const last = parts.at(-1);
    if (last && last.hit === hit[i]) last.text += flat[i];
    else parts.push({ text: flat[i], hit: hit[i] });
  }
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-sm bg-amber-100 px-0.5 text-amber-900">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/**
 * The transcript beside the course player (FR-LRN-010): the lines of the page's video, from its captions file, each with
 * its time. The line being spoken is marked and kept in view while “Follow the video” is on; a search shows the lines
 * that have every word typed; a line plays the video from its time.
 */
export function TranscriptPanel({
  pageId,
  pageTitle,
  sources,
  seconds,
  onSeek,
  onClose,
}: {
  pageId: string;
  pageTitle: string | null;
  /** The captions files of the page's video, as the player listed them. */
  sources: TranscriptSource[];
  /** Where the page's video is, as the player last said; null before it says. */
  seconds: number | null;
  onSeek: (seconds: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const id = useId();
  const [lang, setLang] = useState(() => (inLanguage(sources, chosenLanguage()) ?? sources[0])?.lang ?? '');
  const source = sources.find((s) => s.lang === lang) ?? sources[0];
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const list = useRef<HTMLOListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    if (!source) return;
    let gone = false;
    const url = source.url;
    (async () => {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        const text = await res.text();
        if (text.length > TRANSCRIPT_LIMITS.bytes) throw new Error('too big');
        const lines = parseVtt(text);
        if (!gone) setLoaded(lines ? { url, lines } : { url, error: 'This video’s captions file can’t be read, so there is no transcript.' });
      } catch {
        if (!gone) setLoaded({ url, error: 'We couldn’t load the transcript. Check your connection and try again.' });
      }
    })();
    return () => {
      gone = true;
    };
  }, [source]);

  const current = loaded && loaded.url === source?.url ? loaded : null;
  const lines = current && 'lines' in current ? current.lines : [];
  const words = useMemo(() => searchForm(query).split(' ').filter(Boolean), [query]);
  const found = useMemo(() => (words.length ? searchTranscript(lines, query) : null), [lines, query, words.length]);
  const shown = found ?? lines.map((_, i) => i);
  const now = seconds === null ? -1 : activeLine(lines, seconds);

  // Keep the line being spoken in view, inside the list only (the page itself never scrolls).
  useEffect(() => {
    if (!follow || found || now < 0 || !list.current) return;
    const item = list.current.querySelector<HTMLElement>(`[data-line="${now}"]`);
    const box = list.current.parentElement;
    if (!item || !box) return;
    const top = item.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }, [now, follow, found]);

  return (
    <aside aria-labelledby="transcript-h" className="absolute inset-0 z-20 flex flex-col border-l border-border bg-bg md:static md:w-[26rem] md:shrink-0">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="transcript-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          {t('Transcript')}
        </h2>
        <button type="button" onClick={onClose} className={`${quietButton} ml-auto`} aria-label={t('Close transcript')}>
          {t('Close')}
        </button>
      </div>

      <div className="shrink-0 space-y-3 border-b border-border px-4 py-3">
        {pageTitle && <p className="truncate text-caption text-text-secondary">{pageTitle}</p>}
        {sources.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor={`${id}-lang`} className="text-body-sm font-semibold text-text">
              {t('Language')}
            </label>
            <select id={`${id}-lang`} value={source?.lang} onChange={(e) => setLang(e.target.value)} className={`${field} !w-auto !py-1`}>
              {sources.map((s) => (
                <option key={s.url} value={s.lang}>
                  {t(s.label)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor={`${id}-q`} className="sr-only">
            {t('Search the transcript')}
          </label>
          <input id={`${id}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search the transcript')} className={field} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-body-sm text-text">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="h-4 w-4 accent-primary" />
            {t('Follow the video')}
          </label>
          <p role="status" aria-live="polite" className="text-caption text-text-secondary">
            {found ? (found.length === 1 ? t('1 line found') : t('{found} lines found', { found: found.length.toLocaleString('en-IN') })) : ''}
          </p>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {!current && <p className="px-2 py-2 text-body-sm text-text-secondary">{t('Loading the transcript…')}</p>}
        {current && 'error' in current && (
          <p role="alert" className="px-2 py-2 text-body-sm text-danger-600">
            {current.error}
          </p>
        )}
        {current && 'lines' in current && !lines.length && <p className="px-2 py-2 text-body-sm text-text-secondary">{t('This video’s captions have no text.')}</p>}
        {found && !found.length && <p className="px-2 py-2 text-body-sm text-text-secondary">{t('No line has “{query}”.', { query: query.trim() })}</p>}
        <ol ref={list} aria-label={t('Transcript of {n}', { n: pageTitle ?? 'this video' })} data-page={pageId}>
          {shown.map((i) => {
            const l = lines[i];
            const here = i === now;
            return (
              <li key={i} data-line={i}>
                <button
                  type="button"
                  onClick={() => onSeek(l.start)}
                  aria-current={here ? 'true' : undefined}
                  className={`flex w-full gap-3 rounded-md px-2 py-1.5 text-left text-body-sm hover:bg-bg-subtle ${here ? 'bg-primary/10 font-semibold text-text' : 'text-text'}`}
                >
                  <span className="w-12 shrink-0 font-mono text-caption leading-5 text-primary">{timestampLabel(l.start)}</span>
                  <span className="min-w-0 flex-1" lang={source?.lang || undefined} dir="auto">
                    <Marked text={l.text} words={words} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}
