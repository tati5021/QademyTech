'use client';

import { CHECK_LIMITS, newCheck, type CodeCheck, type DraftPage } from '@qademy/shared';
import { TrashIcon } from '../icons';
import { TextArea, TextField } from './clearable';
import { Field, input, label, mono, smallBtn } from './ui';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * A lab's automatic checks (FR-LRN-011): the input each gives the learner's program and what it should print. With at
 * least one, the page completes when they all pass instead of when it is opened.
 */
export function ChecksEditor({ page, disabled, change }: { page: DraftPage; disabled: boolean; change: (fn: (p: DraftPage) => void) => void }) {
  const t = useT();
  const checks = page.checks ?? [];
  const edit = (i: number, fn: (c: CodeCheck) => void) =>
    change((p) => {
      if (p.checks?.[i]) fn(p.checks[i]);
    });
  return (
    <fieldset className="rounded-md border border-border p-4">
      <legend className={`${label} px-1`}>
        {rich(t, 'Checks {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
      </legend>
      <p className="text-caption text-text-secondary">
        {checks.length
          ? t('The learner’s program is run once for each check, and the page completes when they all pass. Spaces at the ends of lines don’t count. In Python, C and C++, a question the program prints before reading input is part of its output. To try your checks, open the preview, press Solution, then Check.')
          : t('Without checks, the page completes when a learner opens it. Add checks to run their code and complete the page only when it prints the right output.')}
      </p>
      <ol className="mt-3 flex flex-col gap-4">
        {checks.map((c, i) => {
          const id = `check-${page.id}-${i}`;
          return (
            <li key={i} className="flex flex-col gap-3 border-t border-border pt-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Field id={`${id}-name`} title={t('Check {n}: name', { n: i + 1 })}>
                    <TextField
                      id={`${id}-name`}
                      className={input}
                      value={c.name}
                      disabled={disabled}
                      maxLength={CHECK_LIMITS.name}
                      placeholder={t('e.g. Adds two numbers')}
                      onChange={(e) => edit(i, (x) => void (x.name = e.target.value))}
                    />
                  </Field>
                </div>
                {!disabled && (
                  <button
                    type="button"
                    className={`${smallBtn} mb-1 hover:!text-danger-600`}
                    aria-label={t('Remove check {n}', { n: i + 1 })}
                    onClick={() =>
                      change((p) => {
                        p.checks?.splice(i, 1);
                        if (!p.checks?.length) delete p.checks;
                      })
                    }
                  >
                    <TrashIcon size={15} />{' '}{t('Remove')}
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`${id}-input`} title={t('Input (optional)')} help={t('One line for each input the program reads.')}>
                  <TextArea
                    id={`${id}-input`}
                    className={mono}
                    rows={4}
                    spellCheck={false}
                    value={c.input ?? ''}
                    disabled={disabled}
                    maxLength={CHECK_LIMITS.input}
                    onChange={(e) => edit(i, (x) => void (x.input = e.target.value))}
                  />
                </Field>
                <Field id={`${id}-expected`} title={t('Expected output')}>
                  <TextArea
                    id={`${id}-expected`}
                    className={mono}
                    rows={4}
                    spellCheck={false}
                    value={c.expected}
                    disabled={disabled}
                    maxLength={CHECK_LIMITS.expected}
                    onChange={(e) => edit(i, (x) => void (x.expected = e.target.value))}
                  />
                </Field>
              </div>
              <div className="flex flex-col gap-2 text-body-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={c.match === 'contains'}
                    disabled={disabled}
                    onChange={(e) =>
                      edit(i, (x) => {
                        if (e.target.checked) x.match = 'contains';
                        else delete x.match;
                      })
                    }
                  />
                  {t('The output only has to contain this text')}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={!!c.hidden}
                    disabled={disabled}
                    onChange={(e) =>
                      edit(i, (x) => {
                        if (e.target.checked) x.hidden = true;
                        else delete x.hidden;
                      })
                    }
                  />
                  {t('Hidden: learners see only its name and whether it passed')}
                </label>
              </div>
            </li>
          );
        })}
      </ol>
      {!disabled && checks.length < CHECK_LIMITS.perPage && (
        <button type="button" className={`${smallBtn} mt-3`} onClick={() => change((p) => void (p.checks = [...(p.checks ?? []), newCheck()]))}>
          {t('+ Add a check')}
        </button>
      )}
    </fieldset>
  );
}
