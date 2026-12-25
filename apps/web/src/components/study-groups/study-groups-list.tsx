'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { STUDY_GROUP_LIMITS, type StudyGroupList, type StudyGroupSummary, type StudyGroupView } from '@qademy/shared';
import { primaryBtn } from '@/components/builder/ui';
import { studioRequest } from '@/lib/studio-client';
import { GroupForm, planText } from './group-form';

/** A course's study groups: the reader's own, then the others, and starting a new one. */
export function StudyGroupsList({ initial }: { initial: StudyGroupList }) {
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
          Start a study group
        </button>
      ) : (
        initial.joined >= STUDY_GROUP_LIMITS.perCourse && <p className="text-body-sm text-text-secondary">You are in {initial.joined} study groups here, the most you can be. Leave one to join another.</p>
      )}
      {mine.length > 0 && <Groups title="Your groups" groups={mine} />}
      {others.length > 0 ? <Groups title={mine.length ? 'Other groups' : 'Groups to join'} groups={others} /> : <p className="mt-8 text-body text-text-secondary">{mine.length ? 'There are no other groups yet.' : 'There are no study groups yet. Start the first one.'}</p>}
    </div>
  );
}

function Groups({ title, groups }: { title: string; groups: StudyGroupSummary[] }) {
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
              {g.members >= g.size ? `Full: ${g.members} people` : `${g.members} of ${g.size} people`} · {g.byInstructor ? 'Run by the instructor' : `Run by ${g.organiser}`}
              {g.startsOn && g.endsOn && ` · ${planText(g.startsOn, g.endsOn)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
