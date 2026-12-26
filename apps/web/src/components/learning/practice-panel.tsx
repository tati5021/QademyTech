'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PagePractice } from '@qademy/shared';
import { useT } from '@/components/language';
import { apiSend } from '@/lib/api';

const quietButton = 'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle';
const outline = 'inline-flex min-h-10 items-center rounded-md border border-border-strong px-4 text-button hover:bg-bg-muted disabled:opacity-60';

/** Practice on the page shown (FR-ADV-003): questions and flashcards its instructor approved. Nothing here counts towards the course. */
export function PracticePanel({ slug, pageId, pageTitle, onClose }: { slug: string; pageId: string; pageTitle: string | null; onClose: () => void }) {
  const t = useT();
  const [value, setValue] = useState<PagePractice | null>(null);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const load = useCallback(() => {
    setError('');
    apiSend<PagePractice>('GET', `/learning/courses/${encodeURIComponent(slug)}/practice/${encodeURIComponent(pageId)}`).then(setValue, (err: Error) => setError(err.message));
  }, [slug, pageId]);
  useEffect(load, [load]);

  return (
    <aside aria-labelledby="practice-h" className="absolute inset-0 z-20 flex flex-col border-l border-border bg-bg md:static md:w-[26rem] md:shrink-0">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="practice-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          {t('Practice')}
        </h2>
        <button type="button" onClick={onClose} className={`${quietButton} ml-auto`} aria-label={t('Close practice')}>
          {t('Close')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {pageTitle && <p className="text-body-sm text-text-secondary">{pageTitle}</p>}
        <p className="mt-1 text-body-sm text-text-secondary">{t('Try yourself as often as you like. Nothing here counts towards the course.')}</p>
        {error ? (
          <div role="alert" className="mt-4">
            <p className="text-body-sm text-danger-600">{t(error)}</p>
            <button type="button" onClick={load} className={`${outline} mt-2`}>
              {t('Try again')}
            </button>
          </div>
        ) : !value ? (
          <p className="mt-4 text-body text-text-secondary">{t('Loading…')}</p>
        ) : (
          <>
            {value.questions.length > 0 && <Questions list={value.questions} />}
            {value.cards.length > 0 && <Cards list={value.cards} />}
          </>
        )}
      </div>
    </aside>
  );
}

function Questions({ list }: { list: PagePractice['questions'] }) {
  const t = useT();
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const answered = list.filter((q) => chosen[q.id] !== undefined);
  return (
    <section className="mt-6">
      <h3 className="font-display text-h4">{t('Questions')}</h3>
      <ol className="mt-3 flex flex-col gap-6">
        {list.map((q, i) => {
          const mine = chosen[q.id];
          const right = mine === q.answer;
          return (
            <li key={q.id}>
              <fieldset>
                <legend className="text-body font-semibold break-words">
                  {i + 1}. {q.q}
                </legend>
                <div className="mt-2 flex flex-col gap-2">
                  {q.options.map((o, k) => (
                    <label key={k} className={`flex min-h-10 cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-body ${mine === undefined || (k !== mine && k !== q.answer) ? 'border-border' : k === q.answer ? 'border-success-600 bg-success-50' : 'border-danger-600 bg-danger-50'}`}>
                      <input type="radio" name={q.id} className="mt-1 h-4 w-4 accent-primary" checked={mine === k} disabled={mine !== undefined} onChange={() => setChosen((c) => ({ ...c, [q.id]: k }))} />
                      <span className="min-w-0 break-words">
                        {o}
                        {mine !== undefined && k === q.answer && <span className="ml-2 text-body-sm font-semibold text-success-600">{t('Right answer')}</span>}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div aria-live="polite">
                {mine !== undefined && (
                  <p className="mt-2 text-body-sm">
                    <strong className={right ? 'text-success-600' : 'text-danger-600'}>{right ? t('Right.') : t('Not quite.')}</strong> {q.explain}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {answered.length === list.length && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p role="status" className="text-body font-semibold">
            {t('{n} of {total} right', { n: list.filter((q) => chosen[q.id] === q.answer).length, total: list.length })}
          </p>
          <button type="button" className={outline} onClick={() => setChosen({})}>
            {t('Start again')}
          </button>
        </div>
      )}
    </section>
  );
}

function Cards({ list }: { list: PagePractice['cards'] }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);
  const go = (to: number) => {
    setAt(to);
    setTurned(false);
  };
  const card = list[at];
  return (
    <section className="mt-8">
      <h3 className="font-display text-h4">{t('Flashcards')}</h3>
      <p className="mt-1 text-body-sm text-text-secondary">{t('Card {n} of {total}', { n: at + 1, total: list.length })}</p>
      <div aria-live="polite" className="mt-3 flex min-h-36 flex-col items-center justify-center rounded-lg border border-border bg-bg-subtle p-5 text-center">
        <p className="text-caption font-semibold text-text-secondary">{turned ? t('Answer') : t('Question##card')}</p>
        <p className="mt-2 max-w-full text-body-lg break-words">{turned ? card.back : card.front}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={outline} onClick={() => setTurned(!turned)}>
          {turned ? t('Show the question') : t('Show the answer')}
        </button>
        <button type="button" className={outline} disabled={at === 0} onClick={() => go(at - 1)}>
          {t('Previous')}
        </button>
        <button type="button" className={outline} disabled={at === list.length - 1} onClick={() => go(at + 1)}>
          {t('Next')}
        </button>
      </div>
    </section>
  );
}
