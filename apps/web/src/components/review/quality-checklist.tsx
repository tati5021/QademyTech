'use client';

import { REVIEW_NOTE_LIMITS, reviewItems, type DraftContent, type ReviewChecklist, type ReviewItemKey, type ReviewItemState } from '@qademy/shared';
import { TextArea } from '@/components/builder/clearable';
import { input } from '@/components/builder/ui';

/** The quality checklist (FR-ADM-004) while reviewing: each point is OK, or needs changes the reviewer describes. */
export function QualityChecklist({ content, value, onChange, disabled }: { content: DraftContent; value: ReviewChecklist; onChange: (next: ReviewChecklist) => void; disabled: boolean }) {
  const items = reviewItems(content);
  const checked = items.filter((i) => value[i.key]?.result).length;
  const set = (key: ReviewItemKey, change: ReviewItemState) => onChange({ ...value, [key]: { ...value[key], ...change } });
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-label">Quality checklist</h3>
        <p role="status" className="text-caption text-text-secondary">
          {checked} of {items.length} checked
        </p>
      </div>
      <ul className="mt-2 flex flex-col divide-y divide-border rounded-md border border-border">
        {items.map((item) => {
          const state = value[item.key] ?? {};
          return (
            <li key={item.key} className="p-3">
              <fieldset disabled={disabled} aria-describedby={`rc-${item.key}-help`}>
                <legend className="text-body-sm font-semibold">{item.title}</legend>
                <p id={`rc-${item.key}-help`} className="text-caption text-text-secondary">
                  {item.help}
                </p>
                {state.last && (
                  <p className="mt-2 rounded-md border border-amber-400/50 bg-amber-50 p-2 text-caption whitespace-pre-line text-amber-900">
                    <b>Asked for last time:</b> {state.last}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-body-sm">
                  {(['ok', 'fix'] as const).map((result) => (
                    <label key={result} className="flex min-h-6 cursor-pointer items-center gap-2">
                      <input type="radio" name={`rc-${item.key}`} className="size-4 accent-primary" checked={state.result === result} onChange={() => set(item.key, { result })} />
                      {result === 'ok' ? 'OK' : 'Needs changes'}
                    </label>
                  ))}
                </div>
                {state.result === 'fix' && (
                  <TextArea
                    aria-label={`What to change: ${item.title}`}
                    className={`${input} mt-2`}
                    rows={2}
                    maxLength={REVIEW_NOTE_LIMITS.max}
                    placeholder="What should the instructor change?"
                    value={state.note ?? ''}
                    onChange={(e) => set(item.key, { note: e.target.value })}
                  />
                )}
              </fieldset>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The checklist of a course that was decided on, as the reviewer left it. */
export function ChecklistResult({ content, value }: { content: DraftContent; value: ReviewChecklist }) {
  const items = reviewItems(content);
  if (!items.some((i) => value[i.key]?.result)) return null; // decided before there was a checklist
  return (
    <section className="rounded-lg border border-border p-4">
      <h2 className="font-display text-h4">Quality checklist</h2>
      <ul className="mt-2 flex flex-col gap-2 text-body-sm">
        {items.map((item) => {
          const state = value[item.key];
          return (
            <li key={item.key}>
              <span className="font-semibold">{item.title}:</span>{' '}
              {state?.result === 'ok' ? <span className="text-success-600">✓ OK</span> : state?.result === 'fix' ? <span className="text-danger-600">Needs changes</span> : <span className="text-text-secondary">Not checked</span>}
              {state?.result === 'fix' && state.note && <p className="whitespace-pre-line text-text-secondary">{state.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
