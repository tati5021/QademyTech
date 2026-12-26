'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { ACTIVITY_TIME_ZONE, goalMessage, goalProgress, LEARNING_GOAL_RULES, weekDays, type LearningGoalView } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { dated, dayCount } from '@/lib/counts';

const primary = 'inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60';
const secondary = 'inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const dayName = (day: string, weekday: 'short' | 'long') => new Intl.DateTimeFormat('en-IN', { weekday, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const choices = Array.from({ length: LEARNING_GOAL_RULES.maxDays - LEARNING_GOAL_RULES.minDays + 1 }, (_, i) => LEARNING_GOAL_RULES.minDays + i);

/** The learner's weekly goal in My learning (FR-DSH-004): set, change or remove it, and see this week's learning days. */
export function WeeklyGoal({ initial, timeZone }: { initial: LearningGoalView; timeZone: string }) {
  const t = useT();
  const id = useId();
  const [view, setView] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<number>(initial.daysPerWeek ?? LEARNING_GOAL_RULES.suggestedDays);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const select = useRef<HTMLSelectElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // Fresh numbers when the page is read again, after learning in the player, say.
  useEffect(() => setView(initial), [initial]);
  // The keyboard follows the form as it opens and closes.
  useEffect(() => {
    if (editing) select.current?.focus();
    else if (wasEditing.current) opener.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const goal = view.daysPerWeek;
  const progress = goal === null ? null : goalProgress(goal, view.learnedDays, view.today);

  const open = () => {
    setChosen(goal ?? LEARNING_GOAL_RULES.suggestedDays);
    setError(null);
    setSaid('');
    setEditing(true);
  };
  const send = async (method: 'PUT' | 'DELETE') => {
    setBusy(true);
    setError(null);
    try {
      const next = await apiSend<LearningGoalView>(method, '/learning/goal', method === 'PUT' ? { daysPerWeek: chosen } : undefined);
      setView(next);
      setEditing(false);
      setSaid(next.daysPerWeek === null ? t('Weekly goal removed.') : t('Weekly goal saved: {daysPerWeek} a week.', { daysPerWeek: dayCount(t, next.daysPerWeek) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mt-6 rounded-lg border border-border p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id={`${id}-title`} className="font-display text-h4">
            {t('Weekly goal')}
          </h2>
          {progress && goal !== null ? (
            <>
              <p className="mt-1 text-body font-semibold">
                {progress.done > goal ? t('{done} this week, past your goal of {goal}', { done: dayCount(t, progress.done), goal }) : t('{done} of {goal} this week', { done: progress.done, goal: dayCount(t, goal) })}
              </p>
              <p className={`mt-1 text-body-sm ${progress.needed === 0 ? 'font-semibold text-success-600' : 'text-text-secondary'}`}>{t(goalMessage(progress))}</p>
            </>
          ) : (
            <p className="mt-1 text-body-sm text-text-secondary">{t('Choose how many days a week you want to learn. We’ll show how your week is going, and remind you if you’re falling behind.')}</p>
          )}
        </div>
        {goal !== null && (
          <ol aria-label={t('This week')} className="flex gap-1 sm:gap-1.5">
            {weekDays(view.weekStart).map((day) => {
              const learned = view.learnedDays.includes(day);
              const isToday = day === view.today;
              return (
                <li key={day} className="flex w-8 flex-col sm:w-9 items-center gap-1 text-caption" aria-current={isToday ? 'date' : undefined}>
                  <span aria-hidden="true" className={isToday ? 'font-semibold text-text' : 'text-text-secondary'}>
                    {dated(t, dayName(day, 'short'))}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex size-8 items-center justify-center rounded-full border ${learned ? 'border-primary bg-primary text-on-primary' : isToday ? 'border-2 border-primary' : 'border-border-strong'}`}
                  >
                    {learned && (
                      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m3.5 8.5 3 3 6-7" />
                      </svg>
                    )}
                  </span>
                  <span className="sr-only">
                    {dated(t, dayName(day, 'long'))}
                    {isToday ? t(', today') : ''}: {learned ? t('learned') : day > view.today ? t('still to come') : isToday ? t('not learned yet') : t('not learned')}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {editing ? (
        <form
          className="mt-4 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send('PUT');
          }}
        >
          <label htmlFor={`${id}-days`} className="text-label">
            {t('Days a week')}
          </label>
          <div className="mt-1.5 flex flex-wrap gap-3">
            <select
              ref={select}
              id={`${id}-days`}
              value={chosen}
              onChange={(e) => setChosen(Number(e.target.value))}
              aria-describedby={`${id}-hint`}
              className="h-11 rounded-md border border-border-strong bg-bg px-3 text-body"
            >
              {choices.map((n) => (
                <option key={n} value={n}>
                  {n === 7 ? t('Every day') : dayCount(t, n)}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy} className={primary}>
              {t('Save goal')}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={secondary}>
              {t('Cancel')}
            </button>
            {goal !== null && (
              <button type="button" disabled={busy} onClick={() => void send('DELETE')} className="inline-flex h-11 items-center rounded-md px-3 text-button text-danger-600 hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60">
                {t('Remove goal')}
              </button>
            )}
          </div>
          <p id={`${id}-hint`} className="mt-3 text-caption text-text-secondary">
            {t('A day counts when you open or complete a page, play a video, try a quiz or hand in work. Weeks run from Monday to Sunday')}{timeZone === ACTIVITY_TIME_ZONE ? '' : t(', in India time')}{rich(t, '. If you’re falling behind, we remind you at most once a week; turn that off in {link}.', { link: <Link href="/account#notifications" className="font-semibold text-primary underline underline-offset-2">
              {t('your notification settings')}
            </Link> })}
          </p>
        </form>
      ) : (
        <button ref={opener} type="button" onClick={open} className={`mt-4 ${goal === null ? primary : secondary}`}>
          {goal === null ? t('Set a weekly goal') : t('Change goal')}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </section>
  );
}
