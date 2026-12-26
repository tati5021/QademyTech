'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { testFiles, type ProjectFile, type ProjectRunReply, type ProjectView } from '@qademy/shared';
import { useT } from '@/components/language';
import { ApiError, apiSend } from '@/lib/api';
import { LabWorkspace } from './lab-workspace';

/** A learner's hands-on lab (FR-ADV-009): the workspace, with their tests kept as they write. */
export function LabRoom({ lab }: { lab: ProjectView }) {
  const t = useT();
  const at = `/learning/courses/${encodeURIComponent(lab.course.slug)}/labs/${encodeURIComponent(lab.pageId)}`;
  const [completed, setCompleted] = useState(lab.completed);
  const [saved, setSaved] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const told = (e: unknown) => (e instanceof ApiError ? t(e.message) : t('Something went wrong. Please try again.'));

  const save = (files: ProjectFile[]) => {
    clearTimeout(timer.current);
    setSaved(t('Saving…'));
    timer.current = setTimeout(async () => {
      try {
        await apiSend('PUT', `${at}/files`, { files });
        setSaved(t('Saved'));
      } catch (e) {
        setSaved(t('Not saved: {why}', { why: told(e) }));
      }
    }, 1200);
  };
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-6 md:px-6">
      <Link href={`/learn/${lab.course.slug}?page=${encodeURIComponent(lab.pageId)}`} className="text-body-sm text-text-secondary hover:text-primary">
        ← {lab.course.title}
      </Link>
      <h1 className="mt-2 font-display text-h2 break-words">{lab.title}</h1>
      <p role="status" className="mt-1 min-h-6 text-body-sm font-semibold text-success-600">
        {completed && t('Lab complete')}
      </p>
      <details open className="mt-3 max-w-4xl rounded-lg border border-border p-4">
        <summary className="cursor-pointer text-body font-semibold">{t('Instructions')}</summary>
        <div className="lesson-html mt-3 text-body" dangerouslySetInnerHTML={{ __html: lab.html }} />
      </details>
      <LabWorkspace
        project={lab.project}
        tests={lab.tests ?? testFiles(lab.project)}
        saved={saved}
        onChange={save}
        onRun={async (files, runs) => {
          clearTimeout(timer.current); // the run keeps the files too
          try {
            const reply = await apiSend<ProjectRunReply>('POST', `${at}/run`, { files, runs });
            setSaved(t('Saved'));
            if (reply.pageCompleted) setCompleted(true);
            return reply;
          } catch (e) {
            throw new Error(told(e));
          }
        }}
      />
    </main>
  );
}
