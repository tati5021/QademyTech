import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { InboxQuestion } from '@/components/instructor/inbox-question';
import { getSessionUser } from '@/lib/session';
import { getQaInboxQuestion } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Answer a question') };
}

/** One question on the instructor's courses (FR-INS-013): its answers, answering it, and marking the accepted answer. */
export default async function QuestionPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/instructor/questions/${id}`)}`);
  if (!user.canTeach) redirect('/instructor/apply');
  const found = await getQaInboxQuestion(id);
  if (!found) notFound();
  const { course, question } = found;

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h2">{t('Question on {title}', { title: course.title })}</h1>
      <p className="mt-2 text-body text-text-secondary">
        {rich(t, 'On “{title}” · {link}', { title: question.page.title, link: <Link
          href={`/learn/${course.slug}?page=${encodeURIComponent(question.page.pageId)}&question=${encodeURIComponent(question.id)}`}
          className="text-primary underline underline-offset-2"
        >
          {t('Open the page in the course player')}
        </Link> })}
      </p>
      <div className="mt-6">
        <InboxQuestion slug={course.slug} id={question.id} />
      </div>
    </section>
  );
}
