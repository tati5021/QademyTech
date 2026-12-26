import type { CareerTrackSummary, SkillTestSummary } from '@qademy/shared';
import { getT } from '@/lib/i18n';
import { TestCard, TrackCard } from './cards';

/** In My learning: the career tracks the learner has begun and the tests they took (FR-ADV-006, FR-ADV-007). */
export async function MyCareer({ tracks, tests }: { tracks: CareerTrackSummary[]; tests: SkillTestSummary[] }) {
  if (!tracks.length && !tests.length) return null;
  const t = await getT();
  return (
    <section aria-labelledby="my-career" className="mt-12">
      <h2 id="my-career" className="font-display text-h3">
        {t('Career tracks and skill tests')}
      </h2>
      <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tracks.map((x) => (
          <li key={`track-${x.slug}`}>
            <TrackCard track={x} heading="h3" />
          </li>
        ))}
        {tests.slice(0, 6).map((x) => (
          <li key={`test-${x.slug}`}>
            <TestCard test={x} heading="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
}
