'use client';

import { useRouter } from 'next/navigation';
import { useT } from '@/components/language';
import { QuestionView } from '../learning/qa-panel';

/** A question in Instructor › Q&A (FR-INS-013): the same view as in the player's Q&A, going back to the list. */
export function InboxQuestion({ slug, id }: { slug: string; id: string }) {
  const router = useRouter();
  const t = useT();
  return (
    <QuestionView
      base={`/learning/courses/${encodeURIComponent(slug)}`}
      id={id}
      takesPart
      backLabel={`← ${t('Q&A')}`}
      onBack={() => {
        router.push('/instructor/questions');
        router.refresh();
      }}
    />
  );
}
