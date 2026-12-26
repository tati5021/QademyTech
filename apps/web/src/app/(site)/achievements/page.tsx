import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ACTIVITY_TIME_ZONE, BADGES, POINT_RULES, streakMessage } from '@qademy/shared';
import { BadgeIcon } from '@/components/achievements/badge-icon';
import { Leaderboard } from '@/components/achievements/leaderboard';
import { getAchievements, getLeaderboard } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { dayCount } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Achievements') };
}

const count = (n: number) => n.toLocaleString('en-IN');

/** The signed-in person's streak, points and badges, and the weekly leaderboard for those who join it (FR-COM-005). */
export default async function AchievementsPage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/achievements');
  const [data, board] = await Promise.all([getAchievements(), getLeaderboard()]);
  const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: user.timeZone });
  const earned = data?.badges.filter((b) => b.earnedAt).length ?? 0;

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Achievements')}</h1>
      <p className="mt-2 text-body-lg text-text-secondary">{t('Your streak, points and badges from learning on Qademy.')}</p>

      {!data ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your achievements just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-4 md:p-5">
              <dt className="text-label text-text-secondary">{t('Current streak')}</dt>
              <dd className="mt-1 font-display text-h2">{dayCount(t, data.streak.current)}</dd>
              <dd className="mt-1 text-body-sm text-text-secondary">{t(streakMessage(data.streak))}</dd>
            </div>
            <div className="rounded-lg border border-border p-4 md:p-5">
              <dt className="text-label text-text-secondary">{t('Longest streak')}</dt>
              <dd className="mt-1 font-display text-h2">{dayCount(t, data.streak.longest)}</dd>
              <dd className="mt-1 text-body-sm text-text-secondary">{t('Days in a row')}{user.timeZone === ACTIVITY_TIME_ZONE ? '' : t(', in India time')}.</dd>
            </div>
            <div className="rounded-lg border border-border p-4 md:p-5">
              <dt className="text-label text-text-secondary">{t('Points')}</dt>
              <dd className="mt-1 font-display text-h2">{count(data.points)}</dd>
              <dd className="mt-1 text-body-sm text-text-secondary">{t('{weekPoints} this week.', { weekPoints: count(data.weekPoints) })}</dd>
            </div>
          </dl>

          <section aria-labelledby="badges" className="mt-10">
            <h2 id="badges" className="font-display text-h3">
              {t('Badges')}
            </h2>
            <p className="mt-1 text-body text-text-secondary">
              {t('{earned} of {value} earned.', { earned, value: BADGES.length })}
            </p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BADGES.map((badge) => {
                const mine = data.badges.find((b) => b.key === badge.key);
                const have = mine?.have ?? 0;
                return (
                  <li key={badge.key} className={`flex gap-4 rounded-lg border p-4 ${mine?.earnedAt ? 'border-primary' : 'border-border'}`}>
                    <BadgeIcon metric={badge.metric} earned={!!mine?.earnedAt} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-label">{t(badge.name)}</h3>
                      <p className="mt-0.5 text-body-sm text-text-secondary">{t(badge.description)}</p>
                      {mine?.earnedAt ? (
                        <p className="mt-1 text-caption font-semibold text-success-600">{t('Earned {format}', { format: date.format(new Date(mine.earnedAt)) })}</p>
                      ) : (
                        <>
                          {badge.target > 1 && (
                            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-muted">
                              <div className="h-full bg-primary" style={{ width: `${(100 * have) / badge.target}%` }} />
                            </div>
                          )}
                          <p className="mt-1 text-caption text-text-secondary">{badge.target > 1 ? t('{have} of {target}', { have, target: badge.target }) : t('Not earned yet')}</p>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="points" className="mt-10">
            <h2 id="points" className="font-display text-h3">
              {t('How you earn points')}
            </h2>
            <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-body-sm">
                <caption className="sr-only">{t('What earns points, and your points so far')}</caption>
                <thead className="border-b border-border bg-bg-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-label">{t('What counts')}</th>
                    <th scope="col" className="px-4 py-3 text-right text-label">{t('Points each')}</th>
                    <th scope="col" className="px-4 py-3 text-right text-label">{t('Your points')}</th>
                  </tr>
                </thead>
                <tbody>
                  {POINT_RULES.map((r) => (
                    <tr key={r.key} className="border-b border-border last:border-0">
                      <th scope="row" className="px-4 py-3 font-normal">{t(r.rule)}</th>
                      <td className="px-4 py-3 text-right">{r.points}</td>
                      <td className="px-4 py-3 text-right font-semibold">{count(data.sources.find((s) => s.key === r.key)?.points ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {board && <Leaderboard initial={board} />}

      <p className="mt-10 text-body-sm text-text-secondary">
        {rich(t, 'Learning on several days a week? {link}.', { link: <Link href="/my-learning" className="text-primary underline underline-offset-2 hover:text-primary-hover">
          {t('Set a weekly goal in My learning')}
        </Link> })}
      </p>
    </section>
  );
}
