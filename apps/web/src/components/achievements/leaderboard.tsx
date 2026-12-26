'use client';

import { useEffect, useRef, useState } from 'react';
import type { LeaderboardRow, LeaderboardView } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { useT } from '@/components/language';

/** This week's leaderboard (FR-COM-005): off until someone joins, and only those on it see it. */
export function Leaderboard({ initial }: { initial: LeaderboardView }) {
  const t = useT();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const changed = useRef(false);

  // The button changes places with its opposite: keep the keyboard on it.
  useEffect(() => {
    if (changed.current) button.current?.focus();
  }, [view.joined]);

  const send = async (joined: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const next = await apiSend<LeaderboardView>('PUT', '/learning/leaderboard', { joined });
      changed.current = true;
      setView(next);
      setSaid(joined ? t('You joined the leaderboard.') : t('You left the leaderboard.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const row = (r: LeaderboardRow) => (
    <tr key={`${r.rank}-${r.name}-${r.you}`} className={`border-b border-border last:border-0 ${r.you ? 'bg-bg-subtle font-semibold' : ''}`}>
      <td className="px-4 py-3">{r.rank}</td>
      <th scope="row" className="px-4 py-3 font-[inherit]">
        {r.name}
        {r.you && ' ' + t('(you)')}
      </th>
      <td className="px-4 py-3 text-right">{r.points.toLocaleString('en-IN')}</td>
    </tr>
  );

  return (
    <section aria-labelledby="leaderboard" className="mt-10">
      <h2 id="leaderboard" className="font-display text-h3">
        {t('Weekly leaderboard')}
      </h2>
      <p className="mt-1 text-body text-text-secondary">
        {view.joined
          ? t('Points earned since Monday, by learners who joined. It starts again every Monday.')
          : t('See how your week compares with other learners. If you join, others on the leaderboard see your first name, the first letter of your last name and your points this week. You can leave at any time.')}
      </p>
      {view.joined &&
        (view.rows.length ? (
          <div className="mt-4 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">{t('This week’s leaderboard')}</caption>
              <thead className="border-b border-border bg-bg-subtle">
                <tr>
                  <th scope="col" className="w-20 px-4 py-3 text-label">{t('Place')}</th>
                  <th scope="col" className="px-4 py-3 text-label">{t('Learner')}</th>
                  <th scope="col" className="px-4 py-3 text-right text-label">{t('Points')}</th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map(row)}
                {view.you && row(view.you)}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-body">{t('Nobody has points yet this week. Learn today to be the first.')}</p>
        ))}
      <button
        ref={button}
        type="button"
        disabled={busy}
        onClick={() => void send(!view.joined)}
        className={`mt-4 inline-flex h-11 items-center rounded-md px-5 text-button disabled:cursor-wait disabled:opacity-60 ${view.joined ? 'border border-border-strong text-text hover:bg-bg-subtle' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}
      >
        {view.joined ? t('Leave the leaderboard') : t('Join the leaderboard')}
      </button>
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
