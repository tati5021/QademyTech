import { TrackCard } from '@/components/careers/cards';
import { getCareerTracks } from '@/lib/careers';
import { getT } from '@/lib/i18n';
import { canonical } from '@/lib/site-url';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Career tracks'), description: t('Courses, projects and interview questions for a job role.'), ...canonical('/career-tracks') };
}

/** Every published career track (FR-ADV-007). */
export default async function CareerTracksPage() {
  const t = await getT();
  const tracks = await getCareerTracks();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Career tracks')}</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">{t('Everything for a job role in one place: the learning paths to take, projects to show, and interview questions to practise.')}</p>
      {tracks === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load the career tracks just now. Please try again in a moment.')}</p>
      ) : tracks.length === 0 ? (
        <p className="mt-8 text-body text-text-secondary">{t('Career tracks are coming soon.')}</p>
      ) : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tracks.map((x) => (
            <li key={x.slug}>
              <TrackCard track={x} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
