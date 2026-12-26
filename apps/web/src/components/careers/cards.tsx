import Link from 'next/link';
import { SKILL_TEST_KIND_LABEL, type CareerTrackSummary, type SkillTestSummary } from '@qademy/shared';
import { count } from '@/lib/counts';
import { getT } from '@/lib/i18n';

const card = 'relative flex h-full flex-col gap-2 rounded-lg border border-border bg-bg p-5 text-text transition-shadow hover:shadow-md';
const link =
  'after:absolute after:inset-0 after:rounded-lg hover:underline hover:underline-offset-3 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus';

/** A skill or placement test (FR-ADV-006), with the signed-in person's last result. */
export async function TestCard({ test, heading: Heading = 'h2' }: { test: SkillTestSummary; heading?: 'h2' | 'h3' }) {
  const t = await getT();
  return (
    <article className={card}>
      <p className="text-caption font-bold tracking-wide text-primary uppercase">{t(SKILL_TEST_KIND_LABEL[test.kind])}</p>
      <Heading className="font-display text-h4 break-words">
        <Link href={`/skill-tests/${test.slug}`} className={link}>
          {test.title}
        </Link>
      </Heading>
      <p className="text-body-sm break-words text-text-secondary">{test.summary}</p>
      <p className="mt-auto pt-2 text-caption text-text-secondary">{count(t, test.questions, '{n} question', '{n} questions')}</p>
      {test.last && <p className="text-caption font-semibold text-success-600">{t('Your last result: {level}, {score}%', { level: test.last.level, score: test.last.scorePct })}</p>}
    </article>
  );
}

/** A career track (FR-ADV-007), with the signed-in person's progress. */
export async function TrackCard({ track, heading: Heading = 'h2' }: { track: CareerTrackSummary; heading?: 'h2' | 'h3' }) {
  const t = await getT();
  return (
    <article className={card}>
      <p className="text-caption font-bold tracking-wide text-primary uppercase">{t('Career track')}</p>
      <Heading className="font-display text-h4 break-words">
        <Link href={`/career-tracks/${track.slug}`} className={link}>
          {track.title}
        </Link>
      </Heading>
      <p className="text-body-sm break-words text-text-secondary">{track.summary}</p>
      <p className="mt-auto pt-2 text-caption text-text-secondary">
        {count(t, track.courses, '{n} course', '{n} courses')} · {count(t, track.projects, '{n} project', '{n} projects')} · {count(t, track.interview, '{n} interview question', '{n} interview questions')}
      </p>
      {track.pct !== null && <p className="text-caption font-semibold">{t('{pct}% done', { pct: track.pct })}</p>}
    </article>
  );
}
