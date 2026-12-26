'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  formatInZone,
  QA_LIMITS,
  QA_SORTS,
  type QaAnswer,
  type QaAuthor,
  type QaQuestion,
  type QaQuestionList,
  type QaQuestionSummary,
  type QaSort,
} from '@qademy/shared';
import { ReportButton } from '@/components/community/report-button';
import { ApiError, apiSend } from '@/lib/api';
import { primaryButton } from '../auth/form-parts';
import { useTimeZone } from '../time-zone';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { count, dated } from '@/lib/counts';

const quietButton =
  'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const field =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30';
const errorText = (err: unknown) =>
  err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.';

type View = { kind: 'list' } | { kind: 'ask' } | { kind: 'question'; id: string };

/**
 * The Q&A panel beside the course player (FR-COM-001): the questions on the page the learner is on, or on the whole
 * course, most upvoted or newest first, with a search; asking a question about the page; a question with its answers,
 * where enrolled learners and the instructor answer and upvote; and changing or deleting what you wrote. The instructor
 * marks one answer to each question as the accepted one (FR-INS-013), shown first.
 */
export function QaPanel({
  slug,
  pageId,
  pageTitle,
  openQuestion,
  onClose,
}: {
  slug: string;
  /** The page the player shows, or null before it says. */
  pageId: string | null;
  pageTitle: string | null;
  /** A question to open first, from ?question= (the link in an answer notification). */
  openQuestion: string | null;
  onClose: () => void;
}) {
  const t = useT();
  const base = `/learning/courses/${encodeURIComponent(slug)}`;
  const [view, setView] = useState<View>(openQuestion ? { kind: 'question', id: openQuestion } : { kind: 'list' });
  const [scope, setScope] = useState<'page' | 'course'>('page');
  const [sort, setSort] = useState<QaSort>('top');
  const [search, setSearch] = useState('');
  const [typed, setTyped] = useState('');
  const [list, setList] = useState<QaQuestionList | null>(null);
  const [more, setMore] = useState<QaQuestionSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const onPage = scope === 'page' && pageId;
  // The player names the page once it has opened it; until then, the name the list gives.
  const pageName = pageTitle ?? (list?.page?.pageId === pageId ? list.page.title : null);
  const query = useCallback(
    (cursor?: string) => {
      const p = new URLSearchParams({ sort });
      if (onPage) p.set('page', pageId);
      if (search) p.set('q', search);
      if (cursor) p.set('cursor', cursor);
      return `${base}/questions?${p}`;
    },
    [base, onPage, pageId, search, sort],
  );

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setList(await apiSend<QaQuestionList>('GET', query()));
      setMore([]);
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadMore = async () => {
    if (!list?.nextCursor) return;
    setLoading(true);
    try {
      const next = await apiSend<QaQuestionList>('GET', query(list.nextCursor));
      setMore((m) => [...m, ...next.questions]);
      setList((l) => (l ? { ...l, nextCursor: next.nextCursor } : l));
    } catch (err) {
      setError(t(errorText(err)));
    } finally {
      setLoading(false);
    }
  };

  const back = () => {
    setView({ kind: 'list' });
    void reload();
  };
  // Enrolled learners ask; they and the instructor answer and upvote; reviewers only read.
  const takesPart = !!list && (list.canAsk || list.askBlocker === 'own-course');
  const questions = [...(list?.questions ?? []), ...more];

  return (
    <aside
      aria-labelledby="qa-h"
      className="absolute inset-0 z-20 flex flex-col border-l border-border bg-bg md:static md:w-[28rem] md:shrink-0"
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="qa-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          {t('Q&A')}
        </h2>
        <button type="button" onClick={onClose} className={`${quietButton} ml-auto`} aria-label={t('Close Q&A')}>
          {t('Close')}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {view.kind === 'question' ? (
          <QuestionView base={base} id={view.id} takesPart={takesPart} onBack={back} />
        ) : view.kind === 'ask' && pageId ? (
          <AskForm
            base={base}
            pageId={pageId}
            pageTitle={pageName}
            onCancel={() => setView({ kind: 'list' })}
            onAsked={(q) => setView({ kind: 'question', id: q.id })}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label={t('Which questions')} className="flex rounded-md border border-border p-0.5">
                {(
                  [
                    ['page', 'This page'],
                    ['course', 'All pages'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={scope === key}
                    onClick={() => setScope(key)}
                    className={`rounded px-3 py-1 text-body-sm font-semibold ${scope === key ? 'bg-primary text-on-primary' : 'text-text hover:bg-bg-subtle'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="ml-auto flex items-center gap-1 text-body-sm text-text-secondary">
                <span className="sr-only">{t('Sort by')}</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as QaSort)}
                  className="h-9 rounded-md border border-border-strong bg-bg px-2 text-body-sm text-text"
                >
                  {QA_SORTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {t(s.label)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <form
              role="search"
              aria-label={t('Questions')}
              className="mt-3"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(typed.trim());
              }}
            >
              <label htmlFor="qa-search" className="sr-only">
                {t('Search the questions')}
              </label>
              <input
                id="qa-search"
                type="search"
                value={typed}
                maxLength={QA_LIMITS.search}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (!e.target.value) setSearch('');
                }}
                placeholder={t('Search the questions')}
                className={`${field} h-10 py-0`}
              />
            </form>

            {list?.canAsk && (
              <div className="mt-4">
                {pageId ? (
                  <button type="button" className={`${primaryButton} w-full`} onClick={() => setView({ kind: 'ask' })}>
                    {t('Ask a question about this page')}
                  </button>
                ) : (
                  <p className="text-body-sm text-text-secondary">{t('Open a page of the course to ask about it.')}</p>
                )}
              </div>
            )}

            {error && (
              <p role="alert" className="mt-4 text-body-sm text-danger-600">
                {error}
              </p>
            )}
            {list && (
              <p className="mt-4 text-body-sm text-text-secondary" aria-live="polite">
                {list.total === 0
                  ? search
                    ? t('No questions match “{search}”.', { search })
                    : onPage
                      ? `${pageName ? t('No questions on “{page}” yet.', { page: pageName }) : t('No questions on this page yet.')}${list.canAsk ? ` ${t('Be the first to ask.')}` : ''}`
                      : t('No questions on this course yet.')
                  : `${count(t, list.total, '{n} question', '{n} questions')} ${onPage && pageName ? t('on “{page}”', { page: pageName }) : onPage ? t('on this page') : t('on this course')}${search ? ` ${t('matching “{search}”', { search })}` : ''}`}
              </p>
            )}
            {questions.length > 0 && (
              <ul className="mt-2 flex flex-col divide-y divide-border border-y border-border" aria-label={t('Questions')}>
                {questions.map((q) => (
                  <li key={q.id}>
                    <QuestionRow q={q} showPage={!onPage} onOpen={() => setView({ kind: 'question', id: q.id })} />
                  </li>
                ))}
              </ul>
            )}
            {list?.nextCursor && (
              <button type="button" className={`${quietButton} mt-3`} onClick={loadMore} disabled={loading}>
                {loading ? t('Loading…') : t('Show more questions')}
              </button>
            )}
            {!list && loading && <p className="mt-4 text-body-sm text-text-secondary">{t('Loading questions…')}</p>}
          </>
        )}
      </div>
    </aside>
  );
}

function Avatar({ author }: { author: QaAuthor }) {
  return author.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
    <img src={author.avatarUrl} alt="" width={32} height={32} className="size-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-bg-muted text-body-sm font-semibold text-text">
      {author.name.charAt(0)}
    </span>
  );
}

function Byline({ author, createdAt, editedAt }: { author: QaAuthor; createdAt: string; editedAt: string | null }) {
  const t = useT();
  const timeZone = useTimeZone();
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-caption text-text-secondary">
      <span className="font-semibold text-text">{author.name}</span>
      {author.instructor && (
        <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 text-caption font-bold text-primary">{t('Instructor')}</span>
      )}
      <span>{dated(t, formatInZone(createdAt, 'date', timeZone))}</span>
      {editedAt && <span>{t('(edited)')}</span>}
    </p>
  );
}

function QuestionRow({ q, showPage, onOpen }: { q: QaQuestionSummary; showPage: boolean; onOpen: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onOpen} className="flex w-full gap-3 py-3 text-left hover:bg-bg-subtle">
      <Avatar author={q.author} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">{q.title}</span>
        {q.body && <span className="mt-0.5 line-clamp-2 block text-body-sm text-text-secondary">{q.body}</span>}
        <span className="mt-1 block">
          <Byline author={q.author} createdAt={q.createdAt} editedAt={q.editedAt} />
        </span>
        {showPage && <span className="mt-0.5 block truncate text-caption text-text-secondary">{t('On “{title}”', { title: q.page.title })}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 text-caption text-text-secondary">
        <span role="img" aria-label={count(t, q.upvotes, '{n} upvote', '{n} upvotes')}>▲ {q.upvotes}</span>
        <span>
          {q.answerCount} {q.answerCount === 1 ? t('answer') : t('answers')}
        </span>
        {q.hasAccepted ? (
          <span className="font-semibold text-success-600">{t('✓ Accepted answer')}</span>
        ) : (
          q.instructorAnswered && <span className="font-semibold text-primary">{t('Instructor answered')}</span>
        )}
      </span>
    </button>
  );
}

function VoteButton({
  count,
  voted,
  own,
  disabled,
  what,
  onVote,
}: {
  count: number;
  voted: boolean;
  own: boolean;
  disabled: boolean;
  what: 'question' | 'answer';
  onVote: (on: boolean) => Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  // The name includes the count the button shows, so speech input ("click 3") and screen readers agree with the screen.
  const counted = `${count} ${count === 1 ? 'upvote' : 'upvotes'}`;
  const label = own ? t('Your {what}: {votes}', { what: t(what), votes: counted }) : t('Upvote this {what}: {votes}', { what: t(what), votes: counted });
  return (
    <button
      type="button"
      aria-pressed={own ? undefined : voted}
      aria-label={label}
      title={own ? t('You can’t upvote your own {what}', { what: t(what) }) : voted ? t('Take back your upvote') : t('Upvote this {what}', { what: t(what) })}
      disabled={own || disabled || busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onVote(!voted);
        } finally {
          setBusy(false);
        }
      }}
      className={`flex h-9 min-w-12 shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-body-sm font-semibold tabular-nums ${voted ? 'border-primary bg-primary/10 text-primary' : 'border-border text-text-secondary'} enabled:hover:border-primary disabled:cursor-default`}
    >
      <span aria-hidden="true">▲</span>
      <span>{count}</span>
    </button>
  );
}

/** A title and details, for asking a question or changing one. */
function QuestionFields({
  title,
  body,
  setTitle,
  setBody,
}: {
  title: string;
  body: string;
  setTitle: (v: string) => void;
  setBody: (v: string) => void;
}) {
  const t = useT();
  const uid = useId();
  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-title`} className="text-label">
          {t('Your question')}
        </label>
        <input
          id={`${uid}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('Ask in a sentence, such as “Why does the loop stop early?”')}
          className={field}
        />
        <span className={`text-caption ${title.length > QA_LIMITS.title ? 'text-danger-600' : 'text-text-secondary'}`}>
          {title.length} / {QA_LIMITS.title}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-body`} className="text-label">
          {rich(t, 'Details {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
        </label>
        <textarea
          id={`${uid}-body`}
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t('What did you try, and what happened? Paste the code or the error if there is one.')}
          className={field}
        />
        <span className={`text-caption ${body.length > QA_LIMITS.body ? 'text-danger-600' : 'text-text-secondary'}`}>
          {body.length.toLocaleString('en-IN')} / {QA_LIMITS.body.toLocaleString('en-IN')}
        </span>
      </div>
    </>
  );
}

function AskForm({
  base,
  pageId,
  pageTitle,
  onCancel,
  onAsked,
}: {
  base: string;
  pageId: string;
  pageTitle: string | null;
  onCancel: () => void;
  onAsked: (q: QaQuestion) => void;
}) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      aria-labelledby="qa-ask-h"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          onAsked(await apiSend<QaQuestion>('POST', `${base}/questions`, { pageId, title, body }));
        } catch (err) {
          setError(t(errorText(err)));
          setBusy(false);
        }
      }}
    >
      <div>
        <h3 id="qa-ask-h" className="font-display text-card-title">
          {t('Ask a question')}
        </h3>
        <p className="mt-1 text-body-sm text-text-secondary">
          {t('About')}{' '}{pageTitle ? `“${pageTitle}”` : t('this page')}{t('. Learners on this course and the instructor will see it with your first name.')}
        </p>
      </div>
      <QuestionFields title={title} body={body} setTitle={setTitle} setBody={setBody} />
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className={primaryButton} disabled={busy}>
          {busy ? t('Posting…') : t('Post question')}
        </button>
        <button type="button" className={quietButton} onClick={onCancel}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}

/** Delete, after a second click on Yes; no browser dialog. */
function DeleteButton({ what, onDelete }: { what: string; onDelete: () => Promise<void> }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking)
    return (
      <button type="button" className={quietButton} onClick={() => setAsking(true)}>
        {t('Delete')}
      </button>
    );
  return (
    <span className="inline-flex items-center gap-1 text-body-sm">
      <span>{t('Delete this {what}?', { what: t(what) })}</span>
      <button
        type="button"
        className={`${quietButton} !text-danger-600`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onDelete();
          } finally {
            setBusy(false);
            setAsking(false);
          }
        }}
      >
        {t('Yes, delete')}
      </button>
      <button type="button" className={quietButton} onClick={() => setAsking(false)}>
        {t('No')}
      </button>
    </span>
  );
}

/**
 * A question with its answers: upvote, answer, change or delete your own, and, for the course's instructor, mark the
 * accepted answer. Also shown in Instructor › Q&A (FR-INS-013), where `backLabel` names the list it goes back to.
 */
export function QuestionView({
  base,
  id,
  takesPart,
  onBack,
  backLabel = '← All questions',
}: {
  base: string;
  id: string;
  takesPart: boolean;
  onBack: () => void;
  backLabel?: string;
}) {
  const t = useT();
  const [q, setQ] = useState<QaQuestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const answerId = useId();

  useEffect(() => {
    let live = true;
    apiSend<QaQuestion>('GET', `${base}/questions/${encodeURIComponent(id)}`)
      .then((r) => live && setQ(r))
      .catch((err) => live && setError(t(errorText(err))));
    return () => {
      live = false;
    };
  }, [base, id]);

  const act = async (fn: () => Promise<QaQuestion | void>) => {
    setError(null);
    try {
      const next = await fn();
      if (next) setQ(next);
      return true;
    } catch (err) {
      setError(t(errorText(err)));
      return false;
    }
  };
  const qPath = `${base}/questions/${encodeURIComponent(id)}`;

  return (
    <div>
      <button type="button" className={`${quietButton} -ml-3`} onClick={onBack}>
        {backLabel}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {!q ? (
        !error && <p className="mt-4 text-body-sm text-text-secondary">{t('Loading the question…')}</p>
      ) : (
        <>
          <article className="mt-2" aria-labelledby="qa-q-title">
            {editing ? (
              <form
                className="flex flex-col gap-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  if (await act(() => apiSend<QaQuestion>('PATCH', qPath, { title, body }))) setEditing(false);
                  setBusy(false);
                }}
              >
                <QuestionFields title={title} body={body} setTitle={setTitle} setBody={setBody} />
                <div className="flex gap-2">
                  <button type="submit" className={primaryButton} disabled={busy}>
                    {t('Save')}
                  </button>
                  <button type="button" className={quietButton} onClick={() => setEditing(false)}>
                    {t('Cancel')}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex gap-3">
                <VoteButton
                  count={q.upvotes}
                  voted={q.voted}
                  own={q.own}
                  disabled={!takesPart}
                  what="question"
                  onVote={async (on) => {
                    await act(async () => {
                      const r = await apiSend<{ upvotes: number; voted: boolean }>(on ? 'PUT' : 'DELETE', `${qPath}/vote`);
                      setQ((cur) => (cur ? { ...cur, ...r } : cur));
                    });
                  }}
                />
                <div className="min-w-0 flex-1">
                  <h3 id="qa-q-title" className="font-display text-card-title break-words">
                    {q.title}
                  </h3>
                  <p className="mt-0.5 text-caption text-text-secondary">{t('On “{title}”', { title: q.page.title })}</p>
                  {q.body && <p className="mt-2 text-body break-words whitespace-pre-wrap">{q.body}</p>}
                  <div className="mt-2 flex items-center gap-2">
                    <Avatar author={q.author} />
                    <Byline author={q.author} createdAt={q.createdAt} editedAt={q.editedAt} />
                  </div>
                  {takesPart && !q.own && (
                    <div className="mt-1 -ml-3">
                      <ReportButton path={`${qPath}/report`} what="question" />
                    </div>
                  )}
                  {q.own && (
                    <div className="mt-1 -ml-3 flex flex-wrap items-center">
                      <button
                        type="button"
                        className={quietButton}
                        onClick={() => {
                          setTitle(q.title);
                          setBody(q.body);
                          setEditing(true);
                        }}
                      >
                        {t('Edit')}
                      </button>
                      {q.canDelete && (
                        <DeleteButton
                          what="question"
                          onDelete={async () => {
                            if (await act(() => apiSend<void>('DELETE', qPath))) onBack();
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </article>

          <h4 className="mt-6 text-label">
            {q.answers.length === 0 ? t('No answers yet') : count(t, q.answers.length, '{n} answer', '{n} answers')}
          </h4>
          {q.canAccept && q.answers.length > 0 && !q.answers.some((a) => a.accepted) && (
            <p className="mt-1 text-caption text-text-secondary">{t('Mark the answer that settles the question as accepted: it is shown first.')}</p>
          )}
          {q.answers.length > 0 && (
            <ul className="mt-2 flex flex-col divide-y divide-border border-y border-border" aria-label={t('Answers')}>
              {q.answers.map((a) => (
                <li key={a.id} className={`py-3 ${a.accepted ? '-mx-2 rounded-md bg-success-50 px-2' : ''}`}>
                  <AnswerView
                    a={a}
                    base={base}
                    takesPart={takesPart}
                    canAccept={q.canAccept}
                    onChanged={(next) => setQ(next)}
                    onVoted={(r) =>
                      setQ((cur) => (cur ? { ...cur, answers: cur.answers.map((x) => (x.id === a.id ? { ...x, ...r } : x)) } : cur))
                    }
                    onError={setError}
                  />
                </li>
              ))}
            </ul>
          )}

          {takesPart && (
            <form
              className="mt-4 flex flex-col gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                if (await act(() => apiSend<QaQuestion>('POST', `${qPath}/answers`, { body: answer }))) setAnswer('');
                setBusy(false);
              }}
            >
              <label htmlFor={answerId} className="text-label">
                {t('Your answer')}
              </label>
              <textarea
                id={answerId}
                rows={4}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={t('Help by explaining what you know; others can upvote helpful answers.')}
                className={field}
              />
              <div className="flex items-center gap-3">
                <button type="submit" className={primaryButton} disabled={busy || !answer.trim()}>
                  {busy ? t('Posting…') : t('Post answer')}
                </button>
                <span className={`text-caption ${answer.length > QA_LIMITS.body ? 'text-danger-600' : 'text-text-secondary'}`}>
                  {answer.length.toLocaleString('en-IN')} / {QA_LIMITS.body.toLocaleString('en-IN')}
                </span>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}

function AnswerView({
  a,
  base,
  takesPart,
  canAccept,
  onChanged,
  onVoted,
  onError,
}: {
  a: QaAnswer;
  base: string;
  takesPart: boolean;
  /** The reader is the instructor, who marks the accepted answer (FR-INS-013). */
  canAccept: boolean;
  onChanged: (q: QaQuestion) => void;
  onVoted: (r: { upvotes: number; voted: boolean }) => void;
  onError: (message: string | null) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(a.body);
  const [busy, setBusy] = useState(false);
  const uid = useId();
  const path = `${base}/answers/${encodeURIComponent(a.id)}`;
  const run = async (fn: () => Promise<void>) => {
    onError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      onError(t(errorText(err)));
      return false;
    }
  };
  return (
    <article className="flex gap-3" aria-label={t('Answer by {name}', { name: a.author.name })}>
      <VoteButton
        count={a.upvotes}
        voted={a.voted}
        own={a.own}
        disabled={!takesPart}
        what="answer"
        onVote={async (on) => {
          await run(async () => onVoted(await apiSend<{ upvotes: number; voted: boolean }>(on ? 'PUT' : 'DELETE', `${path}/vote`)));
        }}
      />
      <div className="min-w-0 flex-1">
        {a.accepted && (
          <p className="mb-1 text-caption font-bold text-success-600">
            {rich(t, '{span}Accepted answer', { span: <span aria-hidden="true">✓ </span> })}
          </p>
        )}
        <Byline author={a.author} createdAt={a.createdAt} editedAt={a.editedAt} />
        {editing ? (
          <form
            className="mt-2 flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (await run(async () => onChanged(await apiSend<QaQuestion>('PATCH', path, { body })))) setEditing(false);
              setBusy(false);
            }}
          >
            <label htmlFor={uid} className="sr-only">
              {t('Your answer')}
            </label>
            <textarea id={uid} rows={4} value={body} onChange={(e) => setBody(e.target.value)} className={field} />
            <div className="flex gap-2">
              <button type="submit" className={primaryButton} disabled={busy}>
                {t('Save')}
              </button>
              <button type="button" className={quietButton} onClick={() => setEditing(false)}>
                {t('Cancel')}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-1 text-body break-words whitespace-pre-wrap">{a.body}</p>
        )}
        {takesPart && !a.own && !editing && (
          <div className="mt-1 -ml-3">
            <ReportButton path={`${path}/report`} what={t('answer by {name}', { name: a.author.name })} />
          </div>
        )}
        {(a.own || canAccept) && !editing && (
          <div className="mt-1 -ml-3 flex flex-wrap items-center">
            {canAccept && (
              <button
                type="button"
                className={quietButton}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await run(async () => onChanged(await apiSend<QaQuestion>(a.accepted ? 'DELETE' : 'PUT', `${path}/accept`)));
                  setBusy(false);
                }}
              >
                {a.accepted ? t('Remove accepted mark') : t('Accept answer')}
              </button>
            )}
            {a.own && (
              <>
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => {
                    setBody(a.body);
                    setEditing(true);
                  }}
                >
                  {t('Edit')}
                </button>
                <DeleteButton
                  what="answer"
                  onDelete={async () => {
                    await run(async () => onChanged(await apiSend<QaQuestion>('DELETE', path)));
                  }}
                />
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
