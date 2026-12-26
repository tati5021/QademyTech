import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { landingBlocks } from '@qademy/shared';
import { TestCard } from '@/components/careers/cards';
import { TrackChecklist } from '@/components/careers/track-checklist';
import { PathCard } from '@/components/paths/path-card';
import { getCareerTrack, getCareerTrackPreview } from '@/lib/careers';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { canonical, shareCard } from '@/lib/site-url';

type Params = Promise<{ slug: string }>;
/** The track, or an unpublished one for the staff who may edit it. */
const load = cache(async (slug: string) => {
  const track = await getCareerTrack(slug);
  return track === 'missing' && (await getSessionUser())?.canReview ? ((await getCareerTrackPreview(slug)) ?? 'missing') : track;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const track = await load((await params).slug);
  if (typeof track === 'string') return { title: 'Career track', robots: { index: false } };
  const at = `/career-tracks/${track.slug}`;
  return { title: track.title, description: track.summary, ...canonical(at), ...shareCard(at, track.title, track.summary), ...(track.published ? {} : { robots: { index: false } }) };
}

/** A career track (FR-ADV-007): where to start, its learning paths, projects and interview questions. */
export default async function CareerTrackPage({ params }: { params: Params }) {
  const t = await getT();
  const track = await load((await params).slug);
  if (track === 'missing') notFound();
  if (track === 'unavailable') return <p className="mx-auto max-w-page px-4 py-12 text-body text-text-secondary md:px-6">{t('We couldn’t load the career tracks just now. Please try again in a moment.')}</p>;
  const user = await getSessionUser();
  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {!track.published && (
        <p role="status" className="mb-6 rounded-md border border-border bg-amber-100 p-3 text-body-sm text-amber-900">
          {t('Not published: only admins and content moderators can see this track.')}{' '}
          <Link href="/admin/career-tracks" className="font-semibold underline underline-offset-2">
            {t('Edit it')}
          </Link>
        </p>
      )}
      <Link href="/career-tracks" className="text-body-sm text-text-secondary hover:text-primary">
        {t('← Career tracks')}
      </Link>
      <h1 className="mt-2 max-w-3xl font-display text-h1 break-words">{track.title}</h1>
      <p className="mt-3 max-w-3xl text-body-lg break-words text-text-secondary">{track.summary}</p>
      {track.body && (
        <div className="mt-6 flex max-w-3xl flex-col gap-4 text-body break-words">
          {landingBlocks(track.body).map((b, i) =>
            b.kind === 'heading' ? (
              <h2 key={i} className="mt-2 font-display text-h3">
                {b.text}
              </h2>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </div>
      )}
      {track.test && (
        <section aria-labelledby="track-test" className="mt-10">
          <h2 id="track-test" className="font-display text-h2">
            {t('Find out where to start')}
          </h2>
          <div className="mt-4 max-w-md">
            <TestCard test={track.test} heading="h3" />
          </div>
        </section>
      )}
      <section aria-labelledby="track-paths" className="mt-10">
        <h2 id="track-paths" className="font-display text-h2">
          {t('Learning paths')}
        </h2>
        {track.pathCards.length ? (
          <ol className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {track.pathCards.map((p) => (
              <li key={p.slug}>
                <PathCard path={p} heading="h3" />
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-body text-text-secondary">{t('Its learning paths aren’t available just now.')}</p>
        )}
      </section>
      <TrackChecklist initial={track} signedIn={!!user} />
    </div>
  );
}
