'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import { STUDY_AID_LIMITS, type CourseStudyAids, type Flashcard, type LectureSummary, type PracticeQuestion, type StudyAidItem, type StudyAidPage, type StudyAidWhat } from '@qademy/shared';
import { useT } from '@/components/language';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { input, primaryBtn, secondaryBtn } from './ui';

const busyRun = (r: { state: string } | null) => r?.state === 'QUEUED' || r?.state === 'RUNNING';
const badge = 'rounded-sm px-2 py-0.5 text-caption font-semibold';

/** Summaries (FR-ADV-002) and practice (FR-ADV-003) of one course. Learners see practice only once it is approved here. */
export function StudyAidsEditor({ initial }: { initial: CourseStudyAids }) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const base = `/studio/courses/${encodeURIComponent(initial.slug)}/study-aids`;
  const reload = useCallback(async () => {
    try {
      setValue(await studioRequest<CourseStudyAids>('GET', base));
    } catch (err) {
      setError(messageOf(err));
    }
  }, [base]);
  const writing = value.pages.some((p) => busyRun(p.runs.summary) || busyRun(p.runs.practice));
  useEffect(() => {
    if (!writing) return;
    const timer = setInterval(() => void reload(), 2500);
    return () => clearInterval(timer);
  }, [writing, reload]);

  /** Do something, then show how things are now. */
  const act = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> => {
    setError('');
    let ok = true;
    try {
      await studioRequest(method, `${base}${path}`, body);
    } catch (err) {
      setError(messageOf(err));
      ok = false;
    }
    await reload();
    return ok;
  };
  const waiting = value.pages.reduce((n, p) => n + p.items.filter((i) => i.status === 'PROPOSED').length, 0);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/instructor" className="text-body-sm text-primary hover:underline">
        {t('My courses')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Summaries and practice')}</h1>
      <p className="mt-1 text-body-lg text-text-secondary">{value.title}</p>
      <p className="mt-4 max-w-3xl text-body text-text-secondary">{t('AI writes a summary under each lecture video, which learners see at once: edit or hide any of them here. It can also write practice questions and flashcards: learners see those only after you approve them.')}</p>
      {!value.ai.on && <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">{t('This isn’t set up on this server yet.')}</p>}
      {value.ai.standIn && <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">{t('This is a test stand-in without AI: it only repeats sentences of the course.')}</p>}
      <p role="status" className="mt-4 text-body font-semibold">
        {waiting === 0 ? t('Nothing waits for your approval.') : waiting === 1 ? t('1 waits for your approval.') : t('{n} wait for your approval.', { n: waiting })}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {t(error)}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-4">
        {value.pages.map((p) => (
          <Page key={p.pageId} page={p} on={value.ai.on} act={act} />
        ))}
      </div>
    </section>
  );
}

type Act = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<boolean>;

function Page({ page, on, act }: { page: StudyAidPage; on: boolean; act: Act }) {
  const t = useT();
  const proposed = page.items.filter((i) => i.status === 'PROPOSED');
  const make = (what: StudyAidWhat) => act('POST', `/pages/${encodeURIComponent(page.pageId)}`, { what });
  const button = (what: StudyAidWhat, first: string, again: string, exists: boolean) => {
    const run = page.runs[what];
    return (
      <span className="flex flex-wrap items-center gap-3">
        <button type="button" className={secondaryBtn} disabled={busyRun(run)} aria-busy={busyRun(run)} onClick={() => void make(what)}>
          {busyRun(run) ? t('Writing…') : t(exists ? again : first)}
          <span className="sr-only">: {page.title}</span>
        </button>
        {run?.state === 'FAILED' && <span className="text-body-sm text-danger-600">{t('That didn’t work. Try again.')}</span>}
      </span>
    );
  };
  return (
    <details className="rounded-lg border border-border" open={proposed.length > 0 || undefined}>
      <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <span className="min-w-0">
          <span className="block text-body font-semibold break-words">{page.title}</span>
          <span className="block text-body-sm text-text-secondary">{page.lesson}</span>
        </span>
        <span className="ml-auto flex flex-wrap gap-2">
          {page.summary && <span className={`${badge} bg-bg-muted`}>{page.summary.status === 'HIDDEN' ? t('Summary hidden') : t('Summary')}</span>}
          {proposed.length > 0 && <span className={`${badge} bg-amber-100 text-amber-900`}>{t('To approve: {n}', { n: proposed.length })}</span>}
          {page.items.length > proposed.length && <span className={`${badge} bg-success-50 text-success-600`}>{t('Practice: {n}', { n: page.items.length - proposed.length })}</span>}
        </span>
      </summary>
      <div className="flex flex-col gap-6 border-t border-border px-4 py-4">
        {!page.canMake ? (
          <p className="text-body-sm text-text-secondary">{t('There is too little text on this page. Add subtitles to its video, or more text.')}</p>
        ) : null}
        {(page.hasVideo || page.summary) && (
          <div>
            <h2 className="font-display text-h4">{t('Summary')}</h2>
            {page.summary && <Item key={`${page.summary.id}-${JSON.stringify(page.summary.data)}`} item={page.summary} act={act} />}
            {page.canMake && on && <div className="mt-3">{button('summary', 'Write a summary', 'Write it again', !!page.summary)}</div>}
          </div>
        )}
        <div>
          <h2 className="font-display text-h4">{t('Practice')}</h2>
          {proposed.length > 1 && (
            <button
              type="button"
              className={`${primaryBtn} mt-3`}
              onClick={() =>
                void (async () => {
                  for (const i of proposed) if (!(await act('PATCH', `/${i.id}`, { status: 'APPROVED' }))) return;
                })()
              }
            >
              {t('Approve all {n}', { n: proposed.length })}
            </button>
          )}
          <ul className="flex flex-col gap-3">
            {page.items.map((i) => (
              <li key={`${i.id}-${JSON.stringify(i.data)}`}>
                <Item item={i} act={act} />
              </li>
            ))}
          </ul>
          {page.canMake && on && <div className="mt-3">{button('practice', 'Write practice', 'Write more practice', page.items.length > 0)}</div>}
        </div>
      </div>
    </details>
  );
}

const names = { SUMMARY: 'Summary', QUESTION: 'Question##card', CARD: 'Flashcard' } as const;

function Item({ item, act }: { item: StudyAidItem; act: Act }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState(item.data);
  const [busy, setBusy] = useState(false);
  const run = async (method: 'PATCH' | 'DELETE', body?: unknown) => {
    setBusy(true);
    const ok = await act(method, `/${item.id}`, body);
    setBusy(false);
    return ok;
  };
  const save = async (approve: boolean) => {
    if (await run('PATCH', { data, ...(approve ? { status: 'APPROVED' } : {}) })) setEditing(false);
  };
  const isSummary = item.kind === 'SUMMARY';
  return (
    <div className="mt-3 rounded-md border border-border bg-bg-subtle p-4">
      <p className="flex flex-wrap items-center gap-2 text-caption font-semibold text-text-secondary">
        {t(names[item.kind])}
        <span className={`${badge} ${item.status === 'APPROVED' ? 'bg-success-50 text-success-600' : item.status === 'PROPOSED' ? 'bg-amber-100 text-amber-900' : 'bg-bg-muted'}`}>{item.status === 'APPROVED' ? t('Learners see this') : item.status === 'PROPOSED' ? t('Waits for your approval') : t('Hidden')}</span>
        {item.edited && <span>{t('Edited by you')}</span>}
        {item.outdated && <span className="text-warning-700">{t('The lecture changed after this was written')}</span>}
      </p>
      {editing ? <Fields kind={item.kind} data={data} onChange={setData} /> : <Shown item={item} />}
      <div className="mt-3 flex flex-wrap gap-2">
        {editing ? (
          <>
            <button type="button" className={primaryBtn} disabled={busy} onClick={() => void save(item.status === 'PROPOSED')}>
              {item.status === 'PROPOSED' ? t('Save and approve') : t('Save')}
            </button>
            <button
              type="button"
              className={secondaryBtn}
              disabled={busy}
              onClick={() => {
                setData(item.data);
                setEditing(false);
              }}
            >
              {t('Cancel')}
            </button>
          </>
        ) : (
          <>
            {item.status !== 'APPROVED' && (
              <button type="button" className={primaryBtn} disabled={busy} onClick={() => void run('PATCH', { status: 'APPROVED' })}>
                {isSummary || item.status === 'HIDDEN' ? t('Show to learners') : t('Approve')}
              </button>
            )}
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => setEditing(true)}>
              {t('Edit')}
            </button>
            {item.status === 'APPROVED' && (
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void run('PATCH', { status: 'HIDDEN' })}>
                {t('Hide')}
              </button>
            )}
            {!isSummary && (
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void run('DELETE')}>
                {t('Delete')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Shown({ item }: { item: StudyAidItem }) {
  const t = useT();
  if (item.kind === 'SUMMARY') {
    const { overview, points } = item.data as LectureSummary;
    return (
      <div className="mt-2 text-body break-words">
        <p>{overview}</p>
        <ul className="mt-2 list-disc pl-5">
          {points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (item.kind === 'CARD') {
    const { front, back } = item.data as Flashcard;
    return (
      <div className="mt-2 text-body break-words">
        <p className="font-semibold">{front}</p>
        <p className="mt-1">{back}</p>
      </div>
    );
  }
  const { q, options, answer, explain } = item.data as PracticeQuestion;
  return (
    <div className="mt-2 text-body break-words">
      <p className="font-semibold">{q}</p>
      <ol className="mt-1 list-[upper-alpha] pl-6">
        {options.map((o, i) => (
          <li key={i} className={i === answer ? 'font-semibold text-success-600' : undefined}>
            {o}
            {i === answer && ` (${t('right answer')})`}
          </li>
        ))}
      </ol>
      <p className="mt-1 text-body-sm text-text-secondary">{explain}</p>
    </div>
  );
}

function Fields({ kind, data, onChange }: { kind: StudyAidItem['kind']; data: StudyAidItem['data']; onChange: (d: StudyAidItem['data']) => void }) {
  const t = useT();
  const id = useId();
  const L = STUDY_AID_LIMITS;
  const area = (key: string, label: string, value: string, max: number, set: (v: string) => void, rows = 2) => (
    <div key={key}>
      <label htmlFor={`${id}-${key}`} className="text-body-sm font-semibold">
        {label}
      </label>
      <textarea id={`${id}-${key}`} rows={rows} maxLength={max} value={value} onChange={(e) => set(e.target.value)} className={`${input} mt-1 h-auto w-full`} />
    </div>
  );
  if (kind === 'SUMMARY') {
    const d = data as LectureSummary;
    return (
      <div className="mt-3 flex flex-col gap-3">
        {area('overview', t('In a sentence or two'), d.overview, L.overview, (overview) => onChange({ ...d, overview }), 3)}
        {area('points', t('Points to remember, one on each line'), d.points.join('\n'), L.points * (L.point + 1), (v) => onChange({ ...d, points: v.split('\n') }), 6)}
      </div>
    );
  }
  if (kind === 'CARD') {
    const d = data as Flashcard;
    return (
      <div className="mt-3 flex flex-col gap-3">
        {area('front', t('Front'), d.front, L.front, (front) => onChange({ ...d, front }))}
        {area('back', t('Back##card'), d.back, L.back, (back) => onChange({ ...d, back }))}
      </div>
    );
  }
  const d = data as PracticeQuestion;
  return (
    <div className="mt-3 flex flex-col gap-3">
      {area('q', t('Question##card'), d.q, L.q, (q) => onChange({ ...d, q }))}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-body-sm font-semibold">{t('Choices, with the right one marked')}</legend>
        {d.options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name={`${id}-answer`} aria-label={t('Choice {n} is right', { n: i + 1 })} checked={d.answer === i} onChange={() => onChange({ ...d, answer: i })} className="h-5 w-5 accent-primary" />
            <input aria-label={t('Choice {n}', { n: i + 1 })} className={`${input} h-10 w-full`} maxLength={L.option} value={o} onChange={(e) => onChange({ ...d, options: d.options.map((k, n) => (n === i ? e.target.value : k)) })} />
          </div>
        ))}
      </fieldset>
      {area('explain', t('Why it is right'), d.explain, L.explain, (explain) => onChange({ ...d, explain }))}
    </div>
  );
}
