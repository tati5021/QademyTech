import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveClassesList } from '@/components/live/live-classes-list';
import { getT } from '@/lib/i18n';
import { getCourseLiveClasses } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Live classes'), robots: { index: false } };
}

/** A course's live classes and their recordings (FR-ADV-004); for people not enrolled, its webinars still to come. */
export default async function CourseLivePage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const [user, data] = await Promise.all([getSessionUser(), getCourseLiveClasses(slug)]);
  if (data === 'missing') notFound();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {data !== 'unavailable' && (
        <Link href={`/courses/${data.course.slug}`} className="text-body-sm text-text-secondary hover:text-primary">
          ← {data.course.title}
        </Link>
      )}
      <h1 className="mt-2 font-display text-h1">{t('Live classes')}</h1>
      {data === 'unavailable' ? <p className="mt-3 text-body text-text-secondary">{t('We couldn’t load the live classes just now. Please try again in a moment.')}</p> : <LiveClassesList initial={data} signedIn={!!user} />}
    </section>
  );
}
