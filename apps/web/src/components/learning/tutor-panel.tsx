'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { timestampLabel, TUTOR_LIMITS, type TutorEvent, type TutorSource, type TutorTurn } from '@qademy/shared';
import { useT } from '@/components/language';
import { ApiError, apiEvents } from '@/lib/api';

type Part = { text: string } | { source: TutorSource };
interface Exchange {
  id: number;
  question: string;
  parts: Part[];
  state: 'writing' | 'done' | 'stopped' | 'failed';
  problem?: string;
}

const quietButton = 'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle';
const words = (parts: Part[]) => parts.map((p) => ('text' in p ? p.text : '')).join('').trim();

/** An answer: its words, its code between three backticks, and numbered links to where each part comes from. */
function Answer({ parts, onOpen }: { parts: Part[]; onOpen: (s: TutorSource) => void }) {
  const t = useT();
  const place = (s: TutorSource) => (s.seconds === null ? s.title : `${s.title}, ${timestampLabel(s.seconds)}`);
  const sources = [...new Map(parts.flatMap((p) => ('source' in p ? [[p.source.n, p.source] as const] : []))).values()];
  const shown: React.ReactNode[] = [];
  let code = false;
  parts.forEach((p, i) => {
    if ('source' in p) {
      if (!code)
        shown.push(
          <button key={i} type="button" onClick={() => onOpen(p.source)} aria-label={t('Source {n}: {place}', { n: p.source.n, place: place(p.source) })} className="mx-0.5 inline-flex min-h-6 min-w-6 items-center justify-center rounded-sm bg-primary-subtle px-1 text-caption font-semibold text-primary hover:underline">
            {p.source.n}
          </button>,
        );
      return;
    }
    p.text.split('```').forEach((piece, k) => {
      if (k) code = !code;
      if (!piece) return;
      shown.push(
        code ? (
          <pre key={`${i}-${k}`} tabIndex={0} className="my-2 overflow-x-auto rounded-md bg-bg-muted p-3 font-mono text-body-sm">
            {piece.replace(/^\w*\n/, '').trimEnd()}
          </pre>
        ) : (
          <span key={`${i}-${k}`}>{piece}</span>
        ),
      );
    });
  });
  return (
    <>
      <div className="mt-2 text-body break-words whitespace-pre-wrap">{shown}</div>
      {sources.length > 0 && (
        <div className="mt-3">
          <p className="text-caption font-semibold text-text-secondary">{t('From the course')}</p>
          <ol className="mt-1 flex flex-col gap-1">
            {sources.map((s) => (
              <li key={s.n}>
                <button type="button" onClick={() => onOpen(s)} className="min-h-6 text-left text-body-sm text-primary hover:underline">
                  {s.n}. {place(s)}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

/**
 * The AI tutor beside the course player (FR-ADV-001): it answers from the course and names the lecture and the time each
 * part comes from; a source opens there. The conversation is only in this panel: closing the course ends it.
 */
export function TutorPanel({ slug, pageId, pageTitle, standIn, open, onOpenPage, onSeek, onClose }: { slug: string; pageId: string | null; pageTitle: string | null; standIn: boolean; open: boolean; onOpenPage: (pageId: string) => void; onSeek: (pageId: string, seconds: number) => void; onClose: () => void }) {
  const t = useT();
  const [list, setList] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const stop = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const writing = list.at(-1)?.state === 'writing';

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);
  useEffect(() => () => stop.current?.abort(), []);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const asked = question.trim();
    if (!asked || writing) return;
    const id = Date.now();
    const turns: TutorTurn[] = list.filter((x) => words(x.parts)).slice(-TUTOR_LIMITS.turns).map((x) => ({ question: x.question, answer: words(x.parts).slice(0, TUTOR_LIMITS.answer) }));
    const change = (f: (x: Exchange) => Exchange) => setList((l) => l.map((x) => (x.id === id ? f(x) : x)));
    const mine = new AbortController();
    stop.current = mine;
    setList((l) => [...l, { id, question: asked, parts: [], state: 'writing' }]);
    setQuestion('');
    setSaid(t('The tutor is writing.'));
    let ended = false;
    try {
      await apiEvents<TutorEvent>(`/learning/courses/${encodeURIComponent(slug)}/tutor`, { question: asked, pageId, turns }, mine.signal, (event) => {
        if (event.type === 'text')
          change((x) => {
            const last = x.parts.at(-1);
            return { ...x, parts: last && 'text' in last ? [...x.parts.slice(0, -1), { text: last.text + event.text }] : [...x.parts, { text: event.text }] };
          });
        else if (event.type === 'source') change((x) => ({ ...x, parts: [...x.parts, { source: event.source }] }));
        else if (event.type === 'done') {
          ended = true;
          setLeft(event.left);
          change((x) => ({ ...x, state: 'done' }));
        } else {
          ended = true;
          change((x) => ({ ...x, state: 'failed', problem: event.message }));
        }
      });
      if (!ended) throw new Error('We couldn’t get the whole answer. Check your connection and ask again.');
      setSaid(t('The answer is ready.'));
      end.current?.scrollIntoView({ block: 'nearest' });
    } catch (err) {
      const stopped = mine.signal.aborted;
      setSaid(stopped ? t('Stopped.') : '');
      change((x) => ({ ...x, state: stopped ? 'stopped' : 'failed', problem: stopped ? undefined : (err as Error).message }));
      // Nothing was asked: the question goes back in the box.
      if (err instanceof ApiError) setQuestion(asked);
    }
  };
  const openSource = (s: TutorSource) => (s.seconds === null ? onOpenPage(s.pageId) : onSeek(s.pageId, s.seconds));

  return (
    <aside hidden={!open} aria-labelledby="tutor-h" className={`absolute inset-0 z-20 flex-col border-l border-border bg-bg md:static md:w-[26rem] md:shrink-0 ${open ? 'flex' : 'hidden'}`}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="tutor-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          {t('AI tutor')}
        </h2>
        <button type="button" onClick={onClose} className={`${quietButton} ml-auto`} aria-label={t('Close the AI tutor')}>
          {t('Close')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {standIn && <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-body-sm text-amber-900">{t('This is a test stand-in without AI: it only repeats sentences of the course.')}</p>}
        <p className="text-body-sm text-text-secondary">{t('Ask about anything in this course. Answers come from its lectures and say where to find them. AI can make mistakes, so check what matters, and don’t type personal details.')}</p>
        {list.map((x) => (
          <section key={x.id} className="mt-5 border-t border-border pt-4">
            <h3 className="text-body font-semibold break-words whitespace-pre-wrap">{x.question}</h3>
            {x.parts.length > 0 && <Answer parts={x.parts} onOpen={openSource} />}
            {x.state === 'writing' && !x.parts.length && <p className="mt-2 text-body text-text-secondary">{t('Looking in the course…')}</p>}
            {x.state === 'stopped' && <p className="mt-2 text-body-sm text-text-secondary">{t('Stopped.')}</p>}
            {x.problem && (
              <p role="alert" className="mt-2 text-body-sm text-danger-600">
                {t(x.problem)}
              </p>
            )}
          </section>
        ))}
        <div ref={end} />
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
      <form onSubmit={(e) => void ask(e)} className="shrink-0 border-t border-border p-4">
        <label htmlFor="tutor-q" className="text-body-sm font-semibold">
          {t('Your question')}
        </label>
        <textarea
          id="tutor-q"
          rows={3}
          maxLength={TUTOR_LIMITS.question}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className="mt-1 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text focus:border-primary focus:outline-2 focus:outline-primary/30"
        />
        <div className="mt-2 flex items-center gap-3">
          {writing ? (
            <button type="button" onClick={() => stop.current?.abort()} className="inline-flex h-10 items-center rounded-md border border-border-strong px-4 text-button hover:bg-bg-muted">
              {t('Stop')}
            </button>
          ) : (
            <button type="submit" disabled={!question.trim()} className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-button text-on-primary hover:bg-primary-hover disabled:opacity-70">
              {t('Ask')}
            </button>
          )}
          <span className="min-w-0 truncate text-caption text-text-secondary">{left !== null && left <= 10 ? t('{n} questions left today', { n: left }) : pageTitle ? t('On: {title}', { title: pageTitle }) : ''}</span>
        </div>
      </form>
    </aside>
  );
}
