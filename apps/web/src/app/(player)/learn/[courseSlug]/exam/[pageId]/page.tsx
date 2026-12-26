import { notFound, redirect } from 'next/navigation';
import { ExamRoom } from '@/components/exams/exam-room';
import { getT } from '@/lib/i18n';
import { getExam } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

type Params = Promise<{ courseSlug: string; pageId: string }>;

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Proctored exam'), robots: { index: false } };
}

/** A proctored exam (FR-ADV-005): its rules and earlier tries, then the exam itself in full screen. */
export default async function ExamPage({ params }: { params: Params }) {
  const t = await getT();
  const { courseSlug, pageId } = await params;
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/learn/${courseSlug}/exam/${pageId}`)}`);
  const exam = await getExam(courseSlug, pageId);
  if (exam === 'missing') notFound();
  if (exam === 'unavailable') return <p className="p-8 text-body text-text-secondary">{t('We couldn’t load the exam just now. Please try again in a moment.')}</p>;
  return <ExamRoom exam={exam} />;
}
