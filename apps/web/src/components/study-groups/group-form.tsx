'use client';

import { useId, useState } from 'react';
import { cleanStudyGroup, STUDY_GROUP_LIMITS, STUDY_GROUP_SIZES, studyGroupProblem, type StudyGroupInput } from '@qademy/shared';
import { Field, input, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf } from '@/lib/studio-client';
import { useT } from '@/components/language';

const EMPTY: StudyGroupInput = { name: '', about: '', size: 10, startsOn: null, endsOn: null };
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** "1 January 2027 to 31 March 2027" */
export const planText = (from: string, to: string) => `${day(from)} to ${day(to)}`;

/** Start a study group, or change one (FR-COM-004). */
export function GroupForm({ name, initial = EMPTY, members = 0, onSave, onCancel }: { name: string; initial?: StudyGroupInput; members?: number; onSave: (g: StudyGroupInput) => Promise<void>; onCancel: () => void }) {
  const t = useT();
  const id = useId();
  const [g, setG] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<StudyGroupInput>) => setG((was) => ({ ...was, ...change }));

  return (
    <form
      aria-label={name}
      noValidate
      className="mt-4 flex max-w-2xl flex-col gap-4 rounded-lg border border-border p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const clean = cleanStudyGroup(g);
        const problem = studyGroupProblem(clean, members);
        setError(problem ?? '');
        if (problem) return;
        setBusy(true);
        try {
          await onSave(clean);
        } catch (err) {
          setError(messageOf(err));
          setBusy(false);
        }
      }}
    >
      <Field id={`${id}-name`} title={t('Group name')}>
        <input id={`${id}-name`} autoFocus className={input} maxLength={STUDY_GROUP_LIMITS.name} value={g.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field id={`${id}-about`} title={t('Description (optional)')} help={t('Who it is for and how you’ll learn together. Every learner of the course can read it.')}>
        <textarea id={`${id}-about`} rows={3} className={input} maxLength={STUDY_GROUP_LIMITS.about} value={g.about} onChange={(e) => set({ about: e.target.value })} />
      </Field>
      <Field id={`${id}-size`} title={t('Most people')}>
        <select id={`${id}-size`} className={`${input} max-w-32`} value={g.size} onChange={(e) => set({ size: Number(e.target.value) })}>
          {STUDY_GROUP_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="rounded-md border border-border p-4">
        <legend className="px-1 text-label">{t('Plan (optional)')}</legend>
        <p className="text-caption text-text-secondary">{t('Set the days to start and finish the course together, and the group shows where you should be each day.')}</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-from`} title={t('Start day')}>
            <input id={`${id}-from`} type="date" className={input} value={g.startsOn ?? ''} onChange={(e) => set({ startsOn: e.target.value || null })} />
          </Field>
          <Field id={`${id}-to`} title={t('Finish day')}>
            <input id={`${id}-to`} type="date" className={input} value={g.endsOn ?? ''} onChange={(e) => set({ endsOn: e.target.value || null })} />
          </Field>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryBtn} disabled={busy}>
          {t('Save')}
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
