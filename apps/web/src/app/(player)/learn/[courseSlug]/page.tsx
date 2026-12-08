import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlayerFrame } from '@/components/learning/player-frame';
import { CatalogUnavailable, formatCoursePrice, getCourse } from '@/lib/catalog';
import { getCourseState } from '@/lib/learning';

type Params = Promise<{ courseSlug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

const PAGE_ID = /^[A-Za-z0-9_-]{1,120}$/;

async function loadCourse(slug: string) {
  try {
    return await getCourse(slug);
  } catch (err) {
    if (err instanceof CatalogUnavailable) return null;
    throw err;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const course = await loadCourse((await params).courseSlug);
  return { title: course ? `Learn: ${course.title}` : 'Learn' };
}

/**
 * The course player (FR-LRN-004, FR-LRN-006, FR-DSC-005): the course package's own player, served by the API through
 * /learn-player, in a frame under a slim bar with the course, progress and the enrol button.
 * ?page=<page id> opens a page; without it the player resumes where the learner left off.
 */
export default async function LearnPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { courseSlug } = await params;
  const [course, state] = await Promise.all([loadCourse(courseSlug), getCourseState(courseSlug)]);
  if (!course || !state) notFound();

  const asked = (await searchParams).page;
  const page = typeof asked === 'string' && PAGE_ID.test(asked) ? asked : null;
  const src = `/learn-player/${encodeURIComponent(course.slug)}/index.html${page ? `#${page}` : ''}`;

  return (
    <PlayerFrame
      slug={course.slug}
      title={course.title}
      src={src}
      state={state}
      priceLabel={formatCoursePrice(course.priceMinor, course.currency)}
    />
  );
}
