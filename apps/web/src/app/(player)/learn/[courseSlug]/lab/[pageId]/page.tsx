import { notFound, redirect } from 'next/navigation';
import { LabRoom } from '@/components/labs/lab-room';
import { getT } from '@/lib/i18n';
import { getLab } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

type Params = Promise<{ courseSlug: string; pageId: string }>;

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Hands-on lab'), robots: { index: false } };
}

/** A hands-on lab (FR-ADV-009): a small app, the learner's tests for it, and both running in their browser. */
export default async function LabPage({ params }: { params: Params }) {
  const t = await getT();
  const { courseSlug, pageId } = await params;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/learn/${courseSlug}/lab/${pageId}`)}`);
  const lab = await getLab(courseSlug, pageId);
  if (lab === 'missing') notFound();
  if (lab === 'unavailable') return <p className="p-8 text-body text-text-secondary">{t('We couldn’t load the lab just now. Please try again in a moment.')}</p>;
  return <LabRoom lab={lab} />;
}
