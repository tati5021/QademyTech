import { notFound, redirect } from 'next/navigation';
import { CourseBuilder } from '@/components/builder/course-builder';
import { getSessionUser } from '@/lib/session';
import { getCategories, getDraft } from '@/lib/studio';

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export const metadata = { title: 'Course builder' };

/** The course builder for one course (FR-INS). */
export default async function CourseBuilderPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const page = (await searchParams).page;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/courses/${id}`)}`);
  if (!user.canTeach) redirect('/instructor');
  const [draft, categories] = await Promise.all([getDraft(id), getCategories()]);
  if (!draft || draft.author.email !== user.email) notFound();
  // ?page=: the page to open (set when coming back from the preview).
  return <CourseBuilder initial={draft} categories={categories ?? []} initialPage={typeof page === 'string' ? page : null} />;
}
