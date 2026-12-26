'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { DraftDetail } from '@qademy/shared';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { input, primaryBtn, secondaryBtn } from './ui';
import { TextField } from './clearable';
import { useT } from '@/components/language';

/** Start a new course: a title is enough, everything else is filled in in the builder. */
export function NewCourseForm() {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const draft = await studioRequest<DraftDetail>('POST', '/studio/drafts', { title });
      router.push(`/instructor/courses/${draft.id}`);
    } catch (err) {
      setError(t(messageOf(err)));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={create} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <label className="sr-only" htmlFor="new-course">
        {t('Course title')}
      </label>
      <div className="flex-1">
        <TextField id="new-course" className={`${input} h-10`} placeholder={t('Title of your new course')} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        {error && <p className="mt-1 text-caption text-danger-600">{error}</p>}
      </div>
      <button type="submit" className={primaryBtn} disabled={busy || !title.trim()}>
        {busy ? t('Creating…') : t('New course')}
      </button>
    </form>
  );
}

/** Start changing a published course (or reopen the change already in progress). */
export function EditPublishedButton({ slug }: { slug: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = async () => {
    setBusy(true);
    try {
      const draft = await studioRequest<DraftDetail>('POST', `/studio/courses/${encodeURIComponent(slug)}/edit`);
      router.push(`/instructor/courses/${draft.id}`);
    } catch (err) {
      setError(t(messageOf(err)));
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-end">
      <button type="button" className={`${secondaryBtn} !h-8 !px-3`} onClick={edit} disabled={busy}>
        {busy ? t('Opening…') : t('Edit course')}
      </button>
      {error && <span className="mt-1 text-caption text-danger-600">{error}</span>}
    </span>
  );
}
