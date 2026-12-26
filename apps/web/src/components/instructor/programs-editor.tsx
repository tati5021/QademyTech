'use client';

import { count } from '@/lib/counts';
import Link from 'next/link';
import { useRef, useState } from 'react';
import type { InstructorPrograms, ProgramCourse } from '@qademy/shared';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { useT } from '@/components/language';

const box = 'size-5 accent-primary';

/** Each published, paid course with its two choices, saved as they are ticked. */
export function ProgramsEditor({ initial }: { initial: InstructorPrograms }) {
  const t = useT();
  const [courses, setCourses] = useState(initial.courses);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const set = async (c: ProgramCourse, change: Partial<Pick<ProgramCourse, 'inSubscription' | 'inSales'>>) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setNotice(null);
    const next = { inSubscription: c.inSubscription, inSales: c.inSales, ...change };
    try {
      setCourses((await studioRequest<InstructorPrograms>('PUT', `/instructor/programs/${encodeURIComponent(c.slug)}`, next)).courses);
      setNotice({ text: t(
          change.inSubscription !== undefined
            ? change.inSubscription ? '{title} is now in the subscription.' : '{title} is no longer in the subscription.'
            : change.inSales ? '{title} is now in platform-wide sales.' : '{title} is no longer in platform-wide sales.',
          { title: c.title },
        ) });
    } catch (err) {
      setNotice({ text: t(messageOf(err)), error: true });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  if (!courses.length)
    return (
      <p className="mt-8 text-body text-text-secondary">
        {t('You have no published, paid courses yet. When you do, you can put them in here. Free courses are open to everyone already.')}
      </p>
    );
  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`mt-4 min-h-6 text-body-sm ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      <ul className="mt-2 divide-y divide-border rounded-lg border border-border" aria-label={t('Your paid courses')} aria-busy={saving}>
        {courses.map((c) => (
          <li key={c.slug} className="grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <Link href={`/courses/${c.slug}`} className="font-semibold break-words hover:underline">
                {c.title}
              </Link>
              <span className="block text-caption text-text-secondary">
                {money(c.priceMinor, c.currency)}
                {(c.inSubscription || c.subscribers > 0) &&
                  ` · ${count(t, c.subscribers, '{n} subscriber has started it', '{n} subscribers have started it')} · ${count(t, c.daysThisMonth, '{n} learning day this month', '{n} learning days this month')}`}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-body-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" className={box} checked={c.inSubscription} aria-label={t('{title}: in the subscription', { title: c.title })} onChange={(e) => void set(c, { inSubscription: e.target.checked })} />
                {t('In the subscription')}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className={box} checked={c.inSales} aria-label={t('{title}: in platform-wide sales', { title: c.title })} onChange={(e) => void set(c, { inSales: e.target.checked })} />
                {t('In platform-wide sales')}
              </label>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
