import Link from 'next/link';
import { BADGES, streakMessage, type AchievementsView } from '@qademy/shared';
import { getT } from '@/lib/i18n';

/** The streak, points and badges in short, in My learning, with the way to all of them (FR-COM-005). */
export async function AchievementsSummary({ data }: { data: AchievementsView }) {
  const t = await getT();
  const { current } = data.streak;
  const earned = data.badges.filter((b) => b.earnedAt).length;
  return (
    <section aria-labelledby="achievements" className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-border p-4 md:p-5">
      <div className="min-w-0">
        <h2 id="achievements" className="font-display text-h4">
          {t('Achievements')}
        </h2>
        <p className="mt-1 text-body font-semibold">
          {current > 0 ? t('{current}-day streak', { current }) : t('No streak yet')}{' '}{t('· {points} points · {earned} of {value} badges', { points: data.points.toLocaleString('en-IN'), earned, value: BADGES.length })}
        </p>
        <p className="mt-1 text-body-sm text-text-secondary">{t(streakMessage(data.streak))}</p>
      </div>
      <Link href="/achievements" className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle">
        {t('See achievements')}
      </Link>
    </section>
  );
}
