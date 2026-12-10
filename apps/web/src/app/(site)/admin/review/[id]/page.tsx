import { notFound, redirect } from 'next/navigation';
import { ReviewPanel } from '@/components/review/review-panel';
import { getSessionUser } from '@/lib/session';
import { getCategories, getDraft } from '@/lib/studio';

type Params = Promise<{ id: string }>;

export const metadata = { title: 'Review a course' };

export default async function ReviewCoursePage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/admin/review/${id}`)}`);
  if (!user.canReview) redirect('/admin');
  const [draft, categories] = await Promise.all([getDraft(id), getCategories()]);
  if (!draft || draft.status === 'DRAFT') notFound();
  return <ReviewPanel initial={draft} categories={categories ?? []} isOwn={draft.author.email === user.email} />;
}
