'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EXAM_LIMITS, EXAM_STATUS_LABELS, formatInZone, type ExamEventKind, type ExamPaper, type ExamResult, type ExamView } from '@qademy/shared';
import { useT } from '@/components/language';
import { useTimeZone } from '@/components/time-zone';
import { ApiError, apiSend } from '@/lib/api';
import { dated } from '@/lib/counts';

const primary = 'inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:opacity-60';
const secondary = 'inline-flex min-h-11 items-center rounded-md border border-border-strong px-5 text-button hover:bg-bg-muted disabled:opacity-60';

type Answers = (number[] | string[])[];
const keptAs = (id: string) => `qademy-exam-${id}`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Before the exam: its rules, the camera and the learner's agreement. Then the exam, then its result. */
export function ExamRoom({ exam }: { exam: ExamView }) {
  const t = useT();
  const zone = useTimeZone();
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [result, setResult] = useState<ExamResult | null>(null);

  useEffect(() => {
    // Only this page may use the camera, and a browser keeps the rules of the page it loaded: load this one afresh if
    // the learner came here from another page of the site.
    const loaded = performance.getEntriesByType('navigation')[0]?.name;
    if (loaded && new URL(loaded).pathname !== location.pathname) return location.reload();
    setReady(!!navigator.mediaDevices?.getUserMedia && document.fullscreenEnabled);
  }, []);
  useEffect(() => () => camera?.getTracks().forEach((track) => track.stop()), [camera]);

  const turnOn = useCallback(async () => {
    setError(null);
    try {
      setCamera(await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }));
      return true;
    } catch {
      setError(t('We couldn’t turn on your camera. Allow it for this site in your browser, and close other apps that use it.'));
      return false;
    }
  }, [t]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await root.current?.requestFullscreen();
      setPaper(await apiSend<ExamPaper>('POST', `/learning/courses/${encodeURIComponent(exam.course.slug)}/exams/${encodeURIComponent(exam.pageId)}/start`, { consent: true }));
    } catch (e) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setError(e instanceof ApiError ? t(e.message) : t('The exam couldn’t start. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const finish = (r: ExamResult) => {
    setResult(r);
    setPaper(null);
    setCamera(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    router.refresh();
  };

  return (
    <div ref={root} className="flex-1 overflow-y-auto bg-bg text-text">
      {paper ? (
        <Exam title={exam.title} paper={paper} camera={camera} turnOn={turnOn} fullScreen={() => root.current?.requestFullscreen()} onDone={finish} />
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
          <Link href={`/learn/${exam.course.slug}?page=${encodeURIComponent(exam.pageId)}`} className="text-body-sm text-primary hover:underline">
            ← {exam.course.title}
          </Link>
          <h1 className="mt-2 font-display text-h1">{exam.title}</h1>
          <p className="mt-2 text-body text-text-secondary">
            {t('{questions} questions · {minutes} minutes · pass mark {pass}%', { questions: exam.questions, minutes: exam.minutes, pass: exam.passPct })}
          </p>

          {result && <Result r={result} />}
          {!result && exam.blocked === 'review' && <Note>{t('You passed this exam. The instructor is reviewing it, and you will be told when it is accepted.')}</Note>}
          {!result && exam.blocked === 'accepted' && <Note>{t('You passed this exam and it is accepted. There is nothing more to do here.')}</Note>}
          {!result && exam.blocked === 'limit' && <Note>{t('You can take this exam {n} times in 24 hours. Try again tomorrow.', { n: EXAM_LIMITS.startsPerDay })}</Note>}

          {!result && !exam.blocked && (
            <>
              {exam.introHtml && <div className="lesson-html mt-6 text-body" dangerouslySetInnerHTML={{ __html: exam.introHtml }} />}
              <h2 className="mt-8 font-display text-h3">{t('How this exam works')}</h2>
              <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-body">
                <li>{t('It fills your screen. If you open another window or tab, or close full screen, that is recorded. The third time, the exam is handed in.')}</li>
                <li>{t('Your camera stays on. The site takes a photo every 30 seconds; it records no video and no sound.')}</li>
                <li>{t('Copying, pasting and printing are turned off.')}</li>
                <li>{t('The time keeps running if you close or reload the page. You can come back and go on with your answers.')}</li>
                <li>{t('If you pass, the instructor looks at the photos before the exam counts.')}</li>
                <li>{t('Only you and the instructor can see the photos. They are deleted 30 days after the review, and after 90 days at most.')}</li>
              </ul>

              {ready === false ? (
                <Note>{t('This browser can’t show the exam. Open this page on a computer with a camera, in a recent version of Chrome, Edge, Firefox or Safari.')}</Note>
              ) : (
                <div className="mt-8 flex flex-col gap-4 rounded-lg border border-border p-5">
                  {camera ? <Preview camera={camera} className="w-60 rounded-md bg-bg-muted" /> : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" className={secondary} disabled={!ready || !!camera} onClick={() => void turnOn()}>
                      {camera ? t('The camera is on') : t('Turn on the camera')}
                    </button>
                    {camera && <span className="text-body-sm text-text-secondary">{t('Check that your face is well lit and in the picture.')}</span>}
                  </div>
                  <label className="flex items-start gap-2 text-body-sm">
                    <input type="checkbox" className="mt-0.5 size-5 accent-primary" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                    {t('I agree that Qademy takes photos of me with my camera during this exam, and that the instructor of this course sees them.')}
                  </label>
                  {error && (
                    <p role="alert" className="text-body-sm text-danger-600">
                      {error}
                    </p>
                  )}
                  <div>
                    <button type="button" className={primary} disabled={!camera || !agreed || busy} onClick={() => void start()}>
                      {busy ? t('Starting…') : exam.open ? t('Go on with the exam') : t('Start the exam')}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {exam.tries.length > 0 && (
            <>
              <h2 className="mt-10 font-display text-h3">{t('Your tries')}</h2>
              <ul className="mt-3 flex flex-col gap-3">
                {exam.tries.map((x) => (
                  <li key={x.id} className="rounded-lg border border-border px-4 py-3 text-body-sm">
                    <span className="font-semibold">{t(EXAM_STATUS_LABELS[x.status])}</span> · {dated(t, formatInZone(x.startedAt, 'dateTime', zone))}
                    {x.scorePct !== null && ` · ${x.scorePct}%`}
                    {x.note && <p className="mt-1 whitespace-pre-wrap text-text-secondary">{x.note}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => <p className="mt-6 rounded-md border border-border bg-bg-subtle px-4 py-3 text-body">{children}</p>;

function Result({ r }: { r: ExamResult }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div ref={box} tabIndex={-1} role="status" className="mt-6 rounded-lg border border-border bg-bg-subtle p-5 outline-none">
      <h2 className="font-display text-h3">{r.status === 'REVIEW' ? t('You passed, with {score}%', { score: r.scorePct }) : t('Not passed: {score}%', { score: r.scorePct })}</h2>
      <p className="mt-2 text-body">
        {r.late ? t('Your answers arrived after the time ran out, so this try scores 0%.') : t('{correct} of {total} answers are right. The pass mark is {pass}%.', { correct: r.correct, total: r.total, pass: r.passPct })}
      </p>
      {r.endedBy === 'leaving' && <p className="mt-2 text-body">{t('The exam was handed in because you left it {n} times.', { n: EXAM_LIMITS.leaves })}</p>}
      <p className="mt-2 text-body text-text-secondary">
        {r.status === 'REVIEW' ? t('The instructor now looks at the photos. You will be told when the exam is accepted.') : t('Go over the course again, then try once more.')}
      </p>
    </div>
  );
}

function Preview({ camera, className }: { camera: MediaStream; className: string }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = camera;
  }, [camera]);
  return <video ref={video} autoPlay muted playsInline aria-label={t('Your camera')} className={className} />;
}

/** The exam being taken. */
function Exam({ title, paper, camera, turnOn, fullScreen, onDone }: { title: string; paper: ExamPaper; camera: MediaStream | null; turnOn: () => Promise<boolean>; fullScreen: () => Promise<void> | undefined; onDone: (r: ExamResult) => void }) {
  const t = useT();
  const [answers, setAnswers] = useState<Answers>(() => {
    try {
      const kept = JSON.parse(sessionStorage.getItem(keptAs(paper.id)) ?? 'null') as Answers | null;
      if (Array.isArray(kept) && kept.length === paper.questions.length) return kept;
    } catch {
      // Storage is off or holds something else: start without answers.
    }
    return paper.questions.map(() => []);
  });
  const [left, setLeft] = useState(() => Math.max(0, Math.round((Date.parse(paper.endsAt) - Date.parse(paper.now)) / 1000)));
  const [leavesLeft, setLeavesLeft] = useState(paper.leavesLeft);
  const [away, setAway] = useState(false);
  const [dark, setDark] = useState(false);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(answers);
  latest.current = answers;
  const over = useRef(false);
  const gone = useRef(false);

  const change = (i: number, value: number[] | string[]) => {
    const next = answers.map((a, j) => (j === i ? value : a)) as Answers;
    setAnswers(next);
    try {
      sessionStorage.setItem(keptAs(paper.id), JSON.stringify(next));
    } catch {
      // Without storage a reload loses the answers; nothing else changes.
    }
  };

  const handIn = useCallback(async () => {
    if (over.current) return;
    over.current = true;
    setSending(true);
    setAsking(false);
    // Trying again for the grace the server gives, for a connection that comes and goes.
    for (let tries = 0; ; tries++) {
      try {
        const r = await apiSend<ExamResult>('POST', `/learning/exams/${paper.id}/submit`, { answers: latest.current });
        try {
          sessionStorage.removeItem(keptAs(paper.id));
        } catch {
          // Nothing was kept.
        }
        return onDone(r);
      } catch (e) {
        if (e instanceof ApiError || tries >= 8) {
          setError(e instanceof ApiError ? t(e.message) : t('We couldn’t send your answers. Check your connection, then hand in again.'));
          setSending(false);
          over.current = false;
          return;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }, [onDone, paper.id, t]);

  const report = useCallback(
    async (kind: ExamEventKind) => {
      const res = await apiSend<{ leavesLeft: number }>('POST', `/learning/exams/${paper.id}/events`, { kind }).catch(() => null);
      if (!res) return;
      setLeavesLeft(res.leavesLeft);
      if (kind === 'left' && res.leavesLeft === 0) void handIn();
    },
    [handIn, paper.id],
  );

  // The time, by the server's clock.
  useEffect(() => {
    const end = performance.now() + (Date.parse(paper.endsAt) - Date.parse(paper.now));
    let ended = false;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.round((end - performance.now()) / 1000));
      setLeft(s);
      if (!s && !ended) {
        ended = true;
        void handIn();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [handIn, paper.endsAt, paper.now]);

  // Leaving: another tab, window or app, or full screen closed. One absence counts once, however the browser tells it.
  useEffect(() => {
    const look = () => {
      const here = document.visibilityState === 'visible' && document.hasFocus() && !!document.fullscreenElement;
      if (here || over.current || gone.current) return;
      gone.current = true;
      setAway(true);
      void report('left');
    };
    // Closing one window for another moves the focus for an instant: look again a moment later.
    const soon = () => setTimeout(look, 300);
    const nowIfHidden = () => (document.visibilityState === 'hidden' ? look() : undefined);
    window.addEventListener('blur', soon);
    document.addEventListener('fullscreenchange', soon);
    document.addEventListener('visibilitychange', nowIfHidden);
    return () => {
      window.removeEventListener('blur', soon);
      document.removeEventListener('fullscreenchange', soon);
      document.removeEventListener('visibilitychange', nowIfHidden);
    };
  }, [report]);

  // Copying, pasting, printing and the right-click menu.
  useEffect(() => {
    let last = 0;
    const stop = (e: Event) => {
      e.preventDefault();
      if (e.type === 'contextmenu' || Date.now() - last < 5000) return;
      last = Date.now();
      void report('copy');
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') stop(e);
    };
    const events = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart'];
    for (const name of events) document.addEventListener(name, stop);
    document.addEventListener('keydown', key);
    return () => {
      for (const name of events) document.removeEventListener(name, stop);
      document.removeEventListener('keydown', key);
    };
  }, [report]);

  // The camera: a photo now and every 30 seconds, and word when it stops.
  useEffect(() => {
    if (!camera) return;
    const track = camera.getVideoTracks()[0];
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = camera;
    const canvas = document.createElement('canvas');
    let stopped = false;
    const shoot = () => {
      if (stopped || over.current || !video.videoWidth || track.readyState !== 'live') return;
      canvas.width = 480;
      canvas.height = Math.round((480 * video.videoHeight) / video.videoWidth);
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const form = new FormData();
          form.append('file', blob, 'photo.jpg');
          void apiSend('POST', `/learning/exams/${paper.id}/photos`, form).catch(() => undefined); // a missing photo shows in the review
        },
        'image/jpeg',
        0.6,
      );
    };
    const lost = () => {
      if (stopped || over.current) return;
      stopped = true;
      setDark(true);
      void report('camera-off');
    };
    void video.play().then(shoot, () => undefined);
    const timer = setInterval(shoot, EXAM_LIMITS.photoEvery * 1000);
    track.addEventListener('ended', lost);
    return () => {
      stopped = true;
      clearInterval(timer);
      track.removeEventListener('ended', lost);
      video.srcObject = null;
    };
  }, [camera, paper.id, report]);

  const back = async () => {
    await fullScreen()?.catch(() => undefined);
    if (dark) {
      if (!(await turnOn())) return;
      setDark(false);
      void report('camera-on');
    }
    if (!document.fullscreenElement) return;
    gone.current = false;
    setAway(false);
  };

  const done = answers.filter((a) => a.length && (typeof a[0] !== 'string' || a[0].trim())).length;
  const hidden = (away || dark) && !sending;
  return (
    <div className="exam-paper mx-auto max-w-3xl px-4 pb-12">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border bg-bg py-3">
        <h1 className="mr-auto font-display text-h3">{title}</h1>
        <span className="text-body-sm text-text-secondary">{t('{done} of {total} answered', { done, total: paper.questions.length })}</span>
        <span role="timer" className={`text-body font-semibold tabular-nums ${left < 60 ? 'text-danger-600' : ''}`} aria-label={t('Time left')}>
          {clock(left)}
        </span>
        {camera && !dark && <Preview camera={camera} className="h-14 rounded bg-bg-muted" />}
      </header>
      <p role="status" className="sr-only">
        {left <= 60 ? t('Less than a minute is left.') : left <= 300 ? t('Less than five minutes are left.') : ''}
      </p>
      {hidden ? (
        <div role="alertdialog" aria-labelledby="away-h" className="mt-16 rounded-lg border border-border bg-bg-subtle p-6 text-center">
          <h2 id="away-h" className="font-display text-h2">
            {dark ? t('Your camera stopped') : t('You left the exam')}
          </h2>
          <p className="mt-3 text-body">
            {dark ? t('The exam goes on once your camera is on again. The time keeps running.') : leavesLeft === 1 ? t('This was recorded, and the time keeps running. If you leave once more, the exam is handed in.') : t('This was recorded, and the time keeps running. You can leave {n} more times before the exam is handed in.', { n: leavesLeft })}
          </p>
          <button type="button" autoFocus className={`mt-5 ${primary}`} onClick={() => void back()}>
            {dark ? t('Turn on the camera') : t('Go back to the exam')}
          </button>
        </div>
      ) : (
        <form
          className="mt-6 flex select-none flex-col gap-8"
          onSubmit={(e) => {
            e.preventDefault();
            setAsking(true);
          }}
        >
          {paper.questions.map((q, i) => (
            <fieldset key={i} disabled={sending} className="flex flex-col gap-3">
              <legend className="mb-2 w-full">
                <span className="text-label text-text-secondary">
                  {t('Question {n}', { n: i + 1 })}
                  {q.choose > 1 && ` · ${t('Choose {n} answers', { n: q.choose })}`}
                </span>
                <span className="lesson-html mt-1 block text-body" dangerouslySetInnerHTML={{ __html: q.q }} />
              </legend>
              {q.typed ? (
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={500}
                  aria-label={t('Your answer to question {n}', { n: i + 1 })}
                  className="h-11 max-w-md rounded-md border border-border-strong bg-bg px-3 font-mono text-body"
                  value={(answers[i][0] as string | undefined) ?? ''}
                  onChange={(e) => change(i, e.target.value ? [e.target.value] : [])}
                />
              ) : (
                q.options.map((o, oi) => {
                  const chosen = (answers[i] as number[]).includes(oi);
                  return (
                    <label key={oi} className={`flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3 text-body ${chosen ? 'border-primary bg-bg-subtle' : 'border-border hover:bg-bg-muted'}`}>
                      <input
                        type={q.choose > 1 ? 'checkbox' : 'radio'}
                        name={`q${i}`}
                        className="mt-1 size-4 accent-primary"
                        checked={chosen}
                        onChange={() => change(i, q.choose > 1 ? (chosen ? (answers[i] as number[]).filter((x) => x !== oi) : [...(answers[i] as number[]), oi]) : [oi])}
                      />
                      <span dangerouslySetInnerHTML={{ __html: o }} />
                    </label>
                  );
                })
              )}
            </fieldset>
          ))}
          {error && (
            <p role="alert" className="text-body text-danger-600">
              {error}
            </p>
          )}
          {asking ? (
            <div role="group" aria-label={t('Hand in the exam')} className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-bg-subtle p-4">
              <p className="w-full text-body">
                {done < paper.questions.length ? t('{n} questions have no answer yet. Hand in anyway?', { n: paper.questions.length - done }) : t('Hand in your answers? You can’t change them afterwards.')}
              </p>
              <button type="button" autoFocus className={primary} onClick={() => void handIn()}>
                {t('Yes, hand in')}
              </button>
              <button type="button" className={secondary} onClick={() => setAsking(false)}>
                {t('Keep working')}
              </button>
            </div>
          ) : (
            <div>
              <button type="submit" className={primary} disabled={sending}>
                {sending ? t('Handing in…') : t('Hand in the exam')}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
