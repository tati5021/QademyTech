'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { STUDY_GROUP_LIMITS, type StudyGroupList, type StudyGroupSummary, type StudyGroupView } from '@qademy/shared';
import { primaryBtn } from '@/components/builder/ui';
import { studioRequest } from '@/lib/studio-client';
import { GroupForm, planText } from './group-form';
import { useT } from '@/components/language';

/** A course's study groups: the reader's own, then the others, and starting a new one. */
export function StudyGroupsList({ initial }: { initial: StudyGroupList }) {
  const t = useT();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const mine = initial.groups.filter((g) => g.joined);
  const others = initial.groups.filter((g) => !g.joined);

  return (
    <div className="mt-6">
      {adding ? (
        <GroupForm
          name="New study group"
          onCancel={() => setAdding(false)}
          onSave={async (g) => {
            const made = await studioRequest<StudyGroupView>('POST', `/learning/courses/${encodeURIComponent(initial.course.slug)}/study-groups`, g);
            router.push(`/study-groups/${made.id}`);
          }}
        />
      ) : initial.canJoin ? (
        <button type="button" className={primaryBtn} onClick={() => setAdding(true)}>
          {t('Start a study group')}
        </button>
      ) : (
        initial.joined >= STUDY_GROUP_LIMITS.perCourse && <p className="text-body-sm text-text-secondary">{t('You are in {joined} study groups here, the most you can be. Leave one to join another.', { joined: initial.joined })}</p>
      )}
      {mine.length > 0 && <Groups title={t('Your groups')} groups={mine} />}
      {others.length > 0 ? <Groups title={mine.length ? t('Other groups') : t('Groups to join')} groups={others} /> : <p className="mt-8 text-body text-text-secondary">{mine.length ? t('There are no other groups yet.') : t('There are no study groups yet. Start the first one.')}</p>}
    </div>
  );
}

function Groups({ title, groups }: { title: string; groups: StudyGroupSummary[] }) {
  const t = useT();
  return (
    <section aria-label={title} className="mt-8">
      <h2 className="font-display text-h3">{title}</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <li key={g.id} className="flex flex-col gap-2 rounded-lg border border-border p-4">
            <h3 className="font-display text-card-title break-words">
              <Link href={`/study-groups/${g.id}`} className="hover:underline hover:underline-offset-3">
                {g.name}
              </Link>
            </h3>
            {g.about && <p className="line-clamp-3 text-body-sm break-words text-text-secondary">{g.about}</p>}
            <p className="mt-auto text-caption text-text-secondary">
              {g.members >= g.size ? t('Full: {members} people', { members: g.members }) : t('{members} of {size} people', { members: g.members, size: g.size })} · {g.byInstructor ? t('Run by the instructor') : t('Run by {organiser}', { organiser: g.organiser })}
              {g.startsOn && g.endsOn && ` · ${planText(g.startsOn, g.endsOn)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
