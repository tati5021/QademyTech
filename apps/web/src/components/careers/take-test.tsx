'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { COURSE_LEVEL_LABEL, type SkillTestResultView, type SkillTestView } from '@qademy/shared';
import { useT } from '@/components/language';
import { ApiError, apiSend } from '@/lib/api';
import { InlineCode } from './inline-code';

const primary = 'inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:opacity-60';
const secondary = 'inline-flex min-h-11 items-center rounded-md border border-border-strong px-5 text-button hover:bg-bg-muted';

/** The questions of a test, and its result in their place once they are sent (FR-ADV-006). */
export function TakeTest({ test, signedIn }: { test: SkillTestView; signedIn: boolean }) {
  const t = useT();
  const none = () => test.items.map(() => [] as number[]);
  const [answers, setAnswers] = useState(none);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SkillTestResultView | null>(null);
  const open = answers.filter((a) => !a.length).length;

  const send = async () => {
    if (open && !asked) return setAsked(true); // once more, with the number of open questions shown
    setBusy(true);
    setError(null);
    try {
      setResult(await apiSend<SkillTestResultView>('POST', `/skill-tests/${encodeURIComponent(test.slug)}/submit`, { answers }));
    } catch (e) {
      setError(e instanceof ApiError ? t(e.message) : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  if (result) {
    return (
      <Result
        r={result}
        slug={test.slug}
        signedIn={signedIn}
        onAgain={() => {
          setAnswers(none());
          setAsked(false);
          setResult(null);
        }}
      />
    );
  }
  return (
    <form
      className="mt-8 flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {test.items.map((q, i) => (
        <fieldset key={i} className="flex flex-col gap-3">
          <legend className="mb-2">
            <span className="text-label text-text-secondary">
              {t('Question {n}', { n: i + 1 })}
              {q.choose > 1 && ` · ${t('Choose {n} answers', { n: q.choose })}`}
            </span>
            <span className="mt-1 block text-body font-semibold break-words">
              <InlineCode text={q.question} />
            </span>
          </legend>
          {q.options.map((o, oi) => {
            const chosen = answers[i].includes(oi);
            return (
              <label key={oi} className={`flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3 text-body ${chosen ? 'border-primary bg-bg-subtle' : 'border-border hover:bg-bg-muted'}`}>
                <input
                  type={q.choose > 1 ? 'checkbox' : 'radio'}
                  name={`q${i}`}
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={chosen}
                  onChange={() => setAnswers(answers.map((a, j) => (j !== i ? a : q.choose > 1 ? (chosen ? a.filter((x) => x !== oi) : [...a, oi]) : [oi])))}
                />
                <span className="min-w-0 break-words">
                  <InlineCode text={o} />
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
      <div>
        <p role="status" className="mb-3 text-body-sm">
          {asked && open > 0 && t('{n} questions have no answer yet; they count as wrong. Press the button again to see your result anyway.', { n: open })}
        </p>
        {error && (
          <p role="alert" className="mb-3 text-body-sm text-danger-600">
            {error}
          </p>
        )}
        <button type="submit" className={primary} disabled={busy}>
          {busy ? t('Checking…') : t('See my result')}
        </button>
      </div>
    </form>
  );
}

function Result({ r, slug, signedIn, onAgain }: { r: SkillTestResultView; slug: string; signedIn: boolean; onAgain: () => void }) {
  const t = useT();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  return (
    <section aria-labelledby="result-h" className="mt-8">
      <div className="rounded-lg border border-border bg-bg-subtle p-6">
        <h2 id="result-h" ref={head} tabIndex={-1} className="font-display text-h2 outline-none">
          {t('Your level: {level}', { level: r.level })}
        </h2>
        <p className="mt-1 text-body-sm text-text-secondary">{t('{right} of {total} right, {score}%', { right: r.right, total: r.total, score: r.scorePct })}</p>
        <p className="mt-3 text-body break-words">{r.advice}</p>
      </div>
      {r.courses.length > 0 && (
        <>
          <h3 className="mt-8 font-display text-h3">{t('Start with')}</h3>
          <ol className="mt-3 flex flex-col gap-3">
            {r.courses.map((c) => (
              <li key={c.slug} className="rounded-lg border border-border p-4">
                <Link href={`/courses/${c.slug}`} className="text-body font-semibold text-primary underline underline-offset-2">
                  {c.title}
                </Link>
                <p className="mt-1 text-body-sm text-text-secondary">
                  {c.instructor} · {t(COURSE_LEVEL_LABEL[c.level])}
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
      {r.topics.length > 0 && (
        <>
          <h3 className="mt-8 font-display text-h3">{t('By topic, the weakest first')}</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {r.topics.map((x) => (
              <li key={x.topic}>
                <span className="flex justify-between gap-4 text-body-sm">
                  <span className="break-words">{x.topic}</span>
                  <span className="shrink-0 tabular-nums">{t('{right} of {total}', { right: x.right, total: x.total })}</span>
                </span>
                <span aria-hidden="true" className="mt-1 block h-2 overflow-hidden rounded-full bg-bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * x.right) / x.total}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-8 text-body-sm text-text-secondary">
        {r.saved ? (
          t('We keep this result in My learning.')
        ) : signedIn ? null : (
          <Link href={`/signup?next=${encodeURIComponent(`/skill-tests/${slug}`)}`} className="text-primary underline underline-offset-2">
            {t('Sign up to keep your results')}
          </Link>
        )}
      </p>
      <button type="button" className={`mt-4 ${secondary}`} onClick={onAgain}>
        {t('Take the test again')}
      </button>
    </section>
  );
}
