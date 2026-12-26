import type { CourseStudyAids } from '@qademy/shared';
import { notFound, redirect } from 'next/navigation';
import { StudyAidsEditor } from '@/components/builder/study-aids-editor';
import { getT } from '@/lib/i18n';
import { getStudyAids } from '@/lib/studio';
import { getSessionUser } from '@/lib/session';

type Params = Promise<{ slug: string }>;

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Summaries and practice') };
}

/** An instructor's summaries and practice in one course (FR-ADV-002, FR-ADV-003): write, edit, approve, hide. */
export default async function StudyAidsPage({ params }: { params: Params }) {
  const { slug } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/study-aids/${slug}`)}`);
  if (!user.canTeach) redirect('/instructor');
  const value: CourseStudyAids | null = await getStudyAids(slug);
  if (!value) notFound();
  return <StudyAidsEditor initial={value} />;
}
