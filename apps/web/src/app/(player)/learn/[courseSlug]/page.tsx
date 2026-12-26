import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlayerFrame } from '@/components/learning/player-frame';
import { formatCoursePrice } from '@/lib/catalog';
import { getCourseState, getCourseStudy } from '@/lib/learning';

type Params = Promise<{ courseSlug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

const PAGE_ID = /^[A-Za-z0-9_-]{1,120}$/;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const state = await getCourseState((await params).courseSlug);
  return { title: state ? `Learn: ${state.title}` : 'Learn' };
}

/**
 * The course player (FR-LRN-004, FR-LRN-006, FR-DSC-005): the course package's own player, served by the API through
 * /learn-player, in a frame under a slim bar with the course, progress and the enrol button.
 * ?page=<page id> opens a page; without it the player resumes where the learner left off. The Q&A button opens the
 * questions on the page shown (FR-COM-001); ?question=<id> opens one of them.
 *
 * The course comes from the learner's own state, not the public catalog, so a course taken out of the catalog still
 * opens for those enrolled in it (and is not found for anyone else).
 */
export default async function LearnPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { courseSlug } = await params;
  const state = await getCourseState(courseSlug);
  if (!state) notFound();

  const search = await searchParams;
  const asked = search.page;
  const page = typeof asked === 'string' && PAGE_ID.test(asked) ? asked : null;
  // ?question=<id> opens that question in the Q&A panel (FR-COM-001): the link in an answer notification.
  const question = typeof search.question === 'string' && PAGE_ID.test(search.question) ? search.question : null;
  const src = `/learn-player/${encodeURIComponent(state.slug)}/index.html${page ? `#${page}` : ''}`;

  const study = state.enrolled ? await getCourseStudy(state.slug) : null;
  return <PlayerFrame slug={state.slug} title={state.title} src={src} state={state} priceLabel={formatCoursePrice(state.salePriceMinor ?? state.priceMinor, state.currency)} page={page} question={question} study={study} assignment={search.assignment === '1'} />;
}
