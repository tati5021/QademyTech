import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { SKILL_TEST_KIND_LABEL } from '@qademy/shared';
import { TakeTest } from '@/components/careers/take-test';
import { getSkillTest, getSkillTestPreview } from '@/lib/careers';
import { count } from '@/lib/counts';
import { getT } from '@/lib/i18n';
import { getSessionUser } from '@/lib/session';
import { canonical, shareCard } from '@/lib/site-url';

type Params = Promise<{ slug: string }>;
/** The test, or an unpublished one for the staff who may edit it. */
const load = cache(async (slug: string) => {
  const test = await getSkillTest(slug);
  return test === 'missing' && (await getSessionUser())?.canReview ? ((await getSkillTestPreview(slug)) ?? 'missing') : test;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const test = await load((await params).slug);
  if (typeof test === 'string') return { title: 'Skill test', robots: { index: false } };
  const at = `/skill-tests/${test.slug}`;
  return { title: test.title, description: test.summary, ...canonical(at), ...shareCard(at, test.title, test.summary), ...(test.published ? {} : { robots: { index: false } }) };
}

/** A skill or placement test (FR-ADV-006): its questions, then the level reached and the courses to start with. */
export default async function SkillTestPage({ params }: { params: Params }) {
  const t = await getT();
  const test = await load((await params).slug);
  if (test === 'missing') notFound();
  if (test === 'unavailable') return <p className="mx-auto max-w-page px-4 py-12 text-body text-text-secondary md:px-6">{t('We couldn’t load the tests just now. Please try again in a moment.')}</p>;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      {!test.published && (
        <p role="status" className="mb-6 rounded-md border border-border bg-amber-100 p-3 text-body-sm text-amber-900">
          {t('Not published: only admins and content moderators can see this test. Your result isn’t kept.')}{' '}
          <Link href="/admin/skill-tests" className="font-semibold underline underline-offset-2">
            {t('Edit it')}
          </Link>
        </p>
      )}
      <Link href="/skill-tests" className="text-body-sm text-text-secondary hover:text-primary">
        {t('← Skill tests')}
      </Link>
      <h1 className="mt-2 font-display text-h1 break-words">{test.title}</h1>
      <p className="mt-3 text-body-lg break-words text-text-secondary">{test.summary}</p>
      <p className="mt-3 text-body-sm">
        {t(SKILL_TEST_KIND_LABEL[test.kind])} · {count(t, test.questions, '{n} question', '{n} questions')} · {t('no time limit')}
      </p>
      {test.last && <p className="mt-2 text-body-sm font-semibold">{t('Your last result: {level}, {score}%', { level: test.last.level, score: test.last.scorePct })}</p>}
      <TakeTest test={test} signedIn={!!(await getSessionUser())} />
    </div>
  );
}
