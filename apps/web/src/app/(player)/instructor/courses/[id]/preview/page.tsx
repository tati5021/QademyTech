import { notFound, redirect } from 'next/navigation';
import { BuilderPreview } from '@/components/builder/builder-preview';
import { getSessionUser } from '@/lib/session';
import { getDraft } from '@/lib/studio';
import { getT } from '@/lib/i18n';

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Preview') };
}

const PAGE_ID = /^[a-z0-9]{6,24}$/;

/** The instructor's (or an editing reviewer's) preview of a course draft in the player, with the way back to the course builder (FR-INS). */
export default async function BuilderPreviewPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const asked = (await searchParams).page;
  const page = typeof asked === 'string' && PAGE_ID.test(asked) ? asked : null;
  const here = `/instructor/courses/${id}/preview${page ? `?page=${page}` : ''}`;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  if (!user.canTeach && !user.canReview) redirect('/instructor');
  const draft = await getDraft(id);
  if (!draft || draft.author.email !== user.email) notFound();
  return <BuilderPreview id={draft.id} title={draft.title} status={draft.status} isUpdate={draft.isUpdate} page={page} />;
}
