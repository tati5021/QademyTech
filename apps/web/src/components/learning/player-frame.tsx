'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import logo from '@qademy/brand/logos/qademy-logo.svg';
import logoReversed from '@qademy/brand/logos/qademy-logo-reversed.svg';
import { VIDEO_LIMITS, type CourseLearningState, type CourseStudy, type HostMessage, type PlayerMessage, type TranscriptSource } from '@qademy/shared';
import { BuyButton } from './buy-button';
import { NoRefunds } from './no-refunds';
import { ThemeSwitch } from '../theme-switch';
import { EnrolButton } from './enrol-button';
import { AssignmentPanel } from './assignment-panel';
import { NotesPanel, type VideoPlace } from './notes-panel';
import { QaPanel } from './qa-panel';
import { PracticePanel } from './practice-panel';
import { TutorPanel } from './tutor-panel';
import { TranscriptPanel } from './transcript-panel';
import { useT } from '@/components/language';

const barButton = 'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold transition-colors';

/**
 * The bar above the course player and the player's frame. The player (same origin, under /learn-player) reports the page
 * it shows and the course progress with postMessage; the bar keeps ?page= in the address so a reload or a shared link
 * opens the same page. Enrolled learners keep notes and bookmarks in the Notes panel (FR-LRN-009): the player says where
 * its video is, and the panel asks it to play from a note's time or to pause while a note is written. A page whose video
 * has captions has a Transcript (FR-LRN-010), which follows the video and plays it from a line.
 */
export function PlayerFrame({
  slug,
  title,
  src,
  state,
  priceLabel,
  page,
  question,
  assignment,
  study,
}: {
  slug: string;
  title: string;
  src: string;
  state: CourseLearningState;
  priceLabel: string;
  /** The page asked for with ?page=, if any. */
  page: string | null;
  /** A question to open in the Q&A panel, from ?question= (FR-COM-001). */
  question: string | null;
  /** ?assignment=1: open the Assignment panel (the link in a grade notification, FR-LRN-008). */
  assignment?: boolean;
  /** The AI tutor and practice (FR-ADV-001, FR-ADV-003); null for people who aren't enrolled. */
  study: CourseStudy | null;
}) {
  const tx = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [pct, setPct] = useState(state.progressPct);
  const [done, setDone] = useState(!!state.completedAt);
  // The page the player shows, for the Q&A panel; the player says which once it has opened one.
  const [current, setCurrent] = useState<{ pageId: string; title: string | null } | null>(() => {
    const id = page ?? state.resumePageId;
    return id ? { pageId: id, title: null } : null;
  });
  // One panel beside the player at a time: Q&A (FR-COM-001), the page's assignment (FR-LRN-008), notes (FR-LRN-009) or
  // the transcript of its video (FR-LRN-010).
  const [side, setSide] = useState<'qa' | 'assignment' | 'notes' | 'transcript' | 'tutor' | 'practice' | null>(() => (!state.signedIn ? null : question ? 'qa' : assignment ? 'assignment' : null));
  const qaOpen = side === 'qa';
  const onAssignment = !!current && state.assignmentPageIds.includes(current.pageId);
  const assignmentOpen = side === 'assignment' && onAssignment;
  const notesOpen = side === 'notes' && state.enrolled;
  // Where the video on the page is (FR-LRN-009), as the player last said.
  const [video, setVideo] = useState<VideoPlace | null>(null);
  // The captions files of each page's video, as the player lists them when it sets the video up (FR-LRN-010).
  const [captions, setCaptions] = useState<Record<string, TranscriptSource[]>>({});
  const sources = current ? (captions[current.pageId] ?? []) : [];
  const canPractise = !!current && !!study?.practicePageIds.includes(current.pageId);
  const practiceOpen = side === 'practice' && canPractise;
  const tutorOpen = side === 'tutor' && !!study?.tutor.on;
  const transcriptOpen = side === 'transcript' && sources.length > 0;
  const tell = (msg: HostMessage) => frame.current?.contentWindow?.postMessage(msg, window.location.origin);
  const openPage = (pageId: string) => {
    const w = frame.current?.contentWindow;
    if (w) w.location.hash = encodeURIComponent(pageId);
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent<PlayerMessage>) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'qademy:progress') {
        setPct(e.data.progressPct);
        setDone(!!e.data.completedAt);
      } else if (e.data.type === 'qademy:page') {
        const url = new URL(window.location.href);
        url.searchParams.set('page', e.data.pageId);
        url.searchParams.delete('question');
        url.searchParams.delete('assignment');
        window.history.replaceState(window.history.state, '', url);
        setCurrent({ pageId: e.data.pageId, title: e.data.title || null });
        const shown = e.data.pageId;
        setVideo((v) => (v && v.pageId === shown ? v : null));
      } else if (e.data.type === 'qademy:video') {
        const { pageId, seconds, duration, playing } = e.data;
        if (typeof pageId === 'string' && typeof seconds === 'number') setVideo({ pageId, seconds, duration, playing: !!playing });
      } else if (e.data.type === 'qademy:captions') {
        const { pageId, tracks } = e.data;
        if (typeof pageId !== 'string' || !Array.isArray(tracks)) return;
        const files = tracks
          .filter((t) => t && typeof t.url === 'string' && /^https?:\/\//.test(t.url))
          .slice(0, VIDEO_LIMITS.captions)
          .map((t) => ({ lang: String(t.lang ?? ''), label: String(t.label ?? t.lang ?? 'Captions'), url: t.url }));
        setCaptions((c) => ({ ...c, [pageId]: files }));
      }
    };
    window.addEventListener('message', onMessage);
    // The player may have loaded before this page listened: it says again what the page's video has.
    frame.current?.contentWindow?.postMessage({ type: 'qademy:hello' } satisfies HostMessage, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  /** The bar has the Buy button. */
  const canBuy = !state.enrolled && !state.free && !state.subscription.ended && !(state.subscription.included && state.subscription.active) && state.signedIn;
  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-bg px-3 md:px-4">
        <Link href="/" aria-label={tx('Qademy home')} className="shrink-0">
          <Image src={logo} alt={tx('Qademy')} className="h-6 w-auto dark:hidden" priority />
          <Image src={logoReversed} alt={tx('Qademy')} className="hidden h-6 w-auto dark:block" priority />
        </Link>
        <span aria-hidden="true" className="h-6 w-px bg-border" />
        {state.published ? (
          <Link href={`/courses/${slug}`} className="min-w-0 truncate font-display text-card-title hover:underline hover:underline-offset-3" title={tx('Course page')}>
            {title}
          </Link>
        ) : (
          <span className="min-w-0 truncate font-display text-card-title" title={tx('No longer in the catalog')}>
            {title}
          </span>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {/* On a phone the Buy button needs its room; the player's own menu has the theme too. */}
          <span className={canBuy ? 'hidden sm:contents' : 'contents'}>
            <ThemeSwitch />
          </span>
          {state.signedIn && onAssignment && (
            <button
              type="button"
              aria-expanded={assignmentOpen}
              aria-controls="assignment-panel"
              onClick={() => setSide((s) => (s === 'assignment' ? null : 'assignment'))}
              className={`${barButton} ${assignmentOpen ? 'bg-bg-muted text-text' : 'text-primary hover:bg-bg-muted'}`}
            >
              {tx('Assignment')}
            </button>
          )}
          {study?.tutor.on && (
            <button
              type="button"
              aria-expanded={tutorOpen}
              aria-controls="tutor-panel"
              onClick={() => setSide((s) => (s === 'tutor' ? null : 'tutor'))}
              className={`${barButton} ${tutorOpen ? 'bg-bg-muted text-text' : 'text-text hover:bg-bg-muted'}`}
            >
              {tx('AI tutor')}
            </button>
          )}
          {canPractise && (
            <button
              type="button"
              aria-expanded={practiceOpen}
              aria-controls="practice-panel"
              onClick={() => setSide((s) => (s === 'practice' ? null : 'practice'))}
              className={`${barButton} ${practiceOpen ? 'bg-bg-muted text-text' : 'text-text hover:bg-bg-muted'}`}
            >
              {tx('Practice')}
            </button>
          )}
          {sources.length > 0 && (
            <button
              type="button"
              aria-expanded={transcriptOpen}
              aria-controls="transcript-panel"
              onClick={() => setSide((s) => (s === 'transcript' ? null : 'transcript'))}
              className={`${barButton} ${transcriptOpen ? 'bg-bg-muted text-text' : 'text-text hover:bg-bg-muted'}`}
            >
              {tx('Transcript')}
            </button>
          )}
          {state.enrolled && (
            <button
              type="button"
              aria-expanded={notesOpen}
              aria-controls="notes-panel"
              onClick={() => setSide((s) => (s === 'notes' ? null : 'notes'))}
              className={`${barButton} ${notesOpen ? 'bg-bg-muted text-text' : 'text-text hover:bg-bg-muted'}`}
            >
              {tx('Notes')}
            </button>
          )}
          {state.signedIn && (
            <button
              type="button"
              aria-expanded={qaOpen}
              aria-controls="qa-panel"
              onClick={() => setSide((s) => (s === 'qa' ? null : 'qa'))}
              className={`${barButton} ${qaOpen ? 'bg-bg-muted text-text' : 'text-text hover:bg-bg-muted'}`}
            >
              {tx('Q&A')}
            </button>
          )}
          {state.enrolled ? (
            <>
              <div className="hidden items-center gap-2 sm:flex" aria-live="polite">
                <div className="h-2 w-28 overflow-hidden rounded-full bg-bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={tx('Course progress')}>
                  <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-caption text-text-secondary">{done ? tx('Completed') : tx('{pct}% complete', { pct })}</span>
              </div>
              <Link href="/my-learning" className={`${barButton} text-text hover:bg-bg-muted`}>
                {tx('My learning')}
              </Link>
            </>
          ) : (
            <>
              <span className="hidden rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900 sm:inline">{tx('Preview')}</span>
              {state.free && state.signedIn ? (
                <EnrolButton slug={slug} className="!px-3 !py-2 text-body-sm">
                  {tx('Enrol for free')}
                </EnrolButton>
              ) : state.free ? (
                <Link href={`/login?next=${encodeURIComponent(`/courses/${slug}`)}`} className={`${barButton} bg-primary text-on-primary hover:bg-primary-hover`}>
                  {tx('Log in to enrol')}
                </Link>
              ) : state.subscription.included && state.subscription.active ? (
                <EnrolButton slug={slug} className="!px-3 !py-2 text-body-sm">
                  {tx('Start with your subscription')}
                </EnrolButton>
              ) : state.subscription.ended ? (
                <Link href="/subscribe" className={`${barButton} bg-primary text-on-primary hover:bg-primary-hover`}>
                  {tx('Subscribe again')}
                </Link>
              ) : canBuy ? (
                <BuyButton slug={slug} noteId="player-refunds" className="!px-3 !py-2 text-body-sm">
                  {tx('Buy for {priceLabel}', { priceLabel })}
                </BuyButton>
              ) : (
                <Link href={`/login?next=${encodeURIComponent(`/courses/${slug}`)}`} className={`${barButton} bg-primary text-on-primary hover:bg-primary-hover`}>
                  {tx('Log in to buy')}
                </Link>
              )}
            </>
          )}
        </div>
      </header>
      {canBuy && (
        <p className="shrink-0 border-b border-border bg-bg px-3 py-1 text-right text-caption text-text-secondary md:px-4">
          <NoRefunds id="player-refunds" />
        </p>
      )}
      <div className="relative flex min-h-0 flex-1">
        {/* Remounted when enrolment changes, so the player reloads with the full course. */}
        <iframe
          key={state.enrolled ? 'enrolled' : 'preview'}
          ref={frame}
          src={src}
          title={tx('{title}: course player', { title })}
          className="block min-w-0 flex-1 border-0"
          allow="clipboard-write; fullscreen"
          onLoad={() => tell({ type: 'qademy:hello' })}
        />
        {qaOpen && (
          <div id="qa-panel" className="contents">
            <QaPanel
              key={state.enrolled ? 'enrolled' : 'preview'}
              slug={slug}
              pageId={current?.pageId ?? null}
              pageTitle={current?.title ?? null}
              openQuestion={question}
              onClose={() => setSide(null)}
            />
          </div>
        )}
        {transcriptOpen && current && (
          <div id="transcript-panel" className="contents">
            <TranscriptPanel
              key={current.pageId}
              pageId={current.pageId}
              pageTitle={current.title}
              sources={sources}
              seconds={video?.pageId === current.pageId ? video.seconds : null}
              onSeek={(seconds) => tell({ type: 'qademy:seek', pageId: current.pageId, seconds })}
              onClose={() => setSide(null)}
            />
          </div>
        )}
        {notesOpen && (
          <div id="notes-panel" className="contents">
            <NotesPanel
              slug={slug}
              pageId={current?.pageId ?? null}
              pageTitle={current?.title ?? null}
              video={video}
              onSeek={(pageId, seconds) => tell({ type: 'qademy:seek', pageId, seconds })}
              onOpenPage={openPage}
              onPause={() => tell({ type: 'qademy:pause' })}
              onClose={() => setSide(null)}
            />
          </div>
        )}
        {study?.tutor.on && (
          // Stays while another panel is open, so the conversation does.
          <div id="tutor-panel" className="contents">
            <TutorPanel
              slug={slug}
              pageId={current?.pageId ?? null}
              pageTitle={current?.title ?? null}
              standIn={study.tutor.standIn}
              open={tutorOpen}
              onOpenPage={openPage}
              onSeek={(pageId, seconds) => tell({ type: 'qademy:seek', pageId, seconds })}
              onClose={() => setSide(null)}
            />
          </div>
        )}
        {practiceOpen && current && (
          <div id="practice-panel" className="contents">
            <PracticePanel key={current.pageId} slug={slug} pageId={current.pageId} pageTitle={current.title} onClose={() => setSide(null)} />
          </div>
        )}
        {assignmentOpen && current && (
          <div id="assignment-panel" className="contents">
            <AssignmentPanel
              key={`${state.enrolled}-${current.pageId}`}
              slug={slug}
              pageId={current.pageId}
              pageTitle={current.title}
              enrolled={state.enrolled}
              onClose={() => setSide(null)}
            />
          </div>
        )}
      </div>
    </>
  );
}
