import { notFound, redirect } from 'next/navigation';
import { CourseBuilder } from '@/components/builder/course-builder';
import { getSessionUser } from '@/lib/session';
import { getCategories, getDraft, getPriceTiers } from '@/lib/studio';
import { getT } from '@/lib/i18n';

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Course builder') };
}

/** The course builder for one course (FR-INS): its instructor's, or a reviewer's direct edit of it (FR-ADM-003). */
export default async function CourseBuilderPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const page = (await searchParams).page;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/courses/${id}`)}`);
  if (!user.canTeach && !user.canReview) redirect('/instructor');
  const [draft, categories, priceTiers] = await Promise.all([getDraft(id), getCategories(), getPriceTiers()]);
  if (!draft || draft.author.email !== user.email) notFound();
  // ?page=: the page to open (set when coming back from the preview).
  return <CourseBuilder initial={draft} categories={categories ?? []} priceTiers={priceTiers ?? []} asStaff={draft.staffEdit && user.canReview} initialPage={typeof page === 'string' ? page : null} />;
}
