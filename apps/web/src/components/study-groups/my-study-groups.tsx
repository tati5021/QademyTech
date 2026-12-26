import Link from 'next/link';
import type { MyStudyGroup } from '@qademy/shared';
import { getT } from '@/lib/i18n';

/** In My learning: the learner's study groups, those with new messages first (FR-COM-004). */
export async function MyStudyGroups({ groups }: { groups: MyStudyGroup[] }) {
  const t = await getT();
  if (!groups.length) return null;
  return (
    <section aria-labelledby="my-groups" className="mt-12">
      <h2 id="my-groups" className="font-display text-h3">
        {t('Study groups')}
      </h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <li key={g.id} className="rounded-lg border border-border p-4">
            <Link href={`/study-groups/${g.id}`} className="font-semibold break-words text-primary underline underline-offset-2">
              {g.name}
            </Link>
            <p className="mt-1 text-body-sm text-text-secondary">
              {g.course.title} · {g.members} {g.members === 1 ? t('person') : t('people')}
            </p>
            {g.unread > 0 && (
              <p className="mt-1 text-body-sm font-semibold">
                {t('{unread} new', { unread: g.unread })}{' '}{g.unread === 1 ? t('message') : t('messages')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
