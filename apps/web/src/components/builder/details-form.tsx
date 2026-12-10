'use client';

import { CODE_LANGUAGES, COURSE_LEVELS, slugify, type CategoryOption, type DraftDetails } from '@qademy/shared';
import { Field, iconBtn, input, smallBtn } from './ui';
import { TextArea, TextField } from './clearable';
import { TrashIcon } from '../icons';

/** Everything about the course apart from its pages: the catalog card, the course page, price and category. */
export function DetailsForm({
  details,
  change,
  categories,
  disabled,
  slugLocked,
}: {
  details: DraftDetails;
  change: (fn: (d: DraftDetails) => void) => void;
  categories: CategoryOption[];
  disabled: boolean;
  slugLocked: boolean;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Field id="d-title" title="Course title">
        <TextField id="d-title" className={input} value={details.title} maxLength={120} disabled={disabled} onChange={(e) => change((d) => void (d.title = e.target.value))} />
      </Field>
      <Field
        id="d-slug"
        title="Web address"
        help={slugLocked ? 'A published course keeps its address, so links and learners’ progress keep working.' : 'Lowercase letters, digits and dashes. It is also the name of the course’s folder.'}
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-body-sm text-text-secondary">/courses/</span>
          <TextField
            wrapperClassName="flex-1"
            id="d-slug"
            className={input}
            value={details.slug}
            maxLength={80}
            disabled={disabled || slugLocked}
            onChange={(e) => change((d) => void (d.slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')))}
            onBlur={(e) => change((d) => void (d.slug = slugify(e.target.value) || d.slug))}
          />
          {!disabled && !slugLocked && (
            <button type="button" className={`${smallBtn} shrink-0`} onClick={() => change((d) => void (d.slug = slugify(d.title) || d.slug))}>
              From title
            </button>
          )}
        </div>
      </Field>
      <Field id="d-sub" title="Subtitle" help="One sentence shown on the course card.">
        <TextField id="d-sub" className={input} value={details.subtitle} maxLength={200} disabled={disabled} onChange={(e) => change((d) => void (d.subtitle = e.target.value))} />
      </Field>
      <Field id="d-desc" title="Description" help="Shown at the top of the course page. At least 50 characters.">
        <TextArea id="d-desc" className={input} rows={5} value={details.description} maxLength={4000} disabled={disabled} onChange={(e) => change((d) => void (d.description = e.target.value))} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="d-cat" title="Category (suggestion)" help="The reviewer confirms it and files the course in that category’s folder. If none fits, leave it empty: the reviewer can add a new category.">
          <select id="d-cat" className={input} value={details.categoryId ?? ''} disabled={disabled} onChange={(e) => change((d) => void (d.categoryId = e.target.value || null))}>
            <option value="">No suggestion: let the reviewer choose</option>
            {categories.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.children.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field id="d-level" title="Level">
          <select id="d-level" className={input} value={details.level} disabled={disabled} onChange={(e) => change((d) => void (d.level = e.target.value as DraftDetails['level']))}>
            {COURSE_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-lang" title="Code language" help="The language learners write on code and lab pages. It decides which player the course gets.">
          <select id="d-lang" className={input} value={details.codeLanguage} disabled={disabled} onChange={(e) => change((d) => void (d.codeLanguage = e.target.value as DraftDetails['codeLanguage']))}>
            {CODE_LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-price" title="Price (₹)" help="0 makes the course free.">
          <input
            id="d-price"
            type="number"
            min={0}
            step={1}
            className={input}
            value={details.priceMinor / 100}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.priceMinor = Math.max(0, Math.round((Number(e.target.value) || 0) * 100))))}
          />
        </Field>
        <Field id="d-prev" title="Free preview pages" help="How many pages at the start anyone can read before enrolling.">
          <input
            id="d-prev"
            type="number"
            min={0}
            max={50}
            className={input}
            value={details.previewPages}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.previewPages = Math.min(50, Math.max(0, Math.round(Number(e.target.value) || 0)))))}
          />
        </Field>
      </div>

      <ListField
        id="d-out"
        title="What learners will be able to do"
        help="At least two. Shown as a checklist on the course page."
        items={details.outcomes}
        disabled={disabled}
        placeholder="Write programs that read and write files"
        change={(fn) => change((d) => fn(d.outcomes))}
      />
      <ListField
        id="d-req"
        title="Before you start (optional)"
        help="What learners need: earlier courses, knowledge or software."
        items={details.requirements}
        disabled={disabled}
        placeholder="Basic Python: variables, loops and functions"
        change={(fn) => change((d) => fn(d.requirements))}
      />
    </div>
  );
}

function ListField({
  id,
  title,
  help,
  items,
  disabled,
  placeholder,
  change,
}: {
  id: string;
  title: string;
  help: string;
  items: string[];
  disabled: boolean;
  placeholder: string;
  change: (fn: (list: string[]) => void) => void;
}) {
  return (
    <fieldset>
      <legend className="text-label text-text">{title}</legend>
      <p className="mt-1 text-caption text-text-secondary">{help}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((item, i) => (
          <li key={i} className="flex items-center gap-2">
            <TextField
              wrapperClassName="flex-1"
              id={i === 0 ? id : undefined}
              aria-label={`${title}: item ${i + 1}`}
              className={input}
              value={item}
              maxLength={300}
              disabled={disabled}
              placeholder={placeholder}
              onChange={(e) => change((l) => void (l[i] = e.target.value))}
            />
            {!disabled && (
              <button type="button" className={`${iconBtn} hover:!text-danger-600`} title="Remove" onClick={() => change((l) => void l.splice(i, 1))}>
                <TrashIcon size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!disabled && items.length < 20 && (
        <button
          type="button"
          className={`${smallBtn} mt-2`}
          onClick={(e) => {
            change((l) => void l.push(''));
            // Put the cursor in the new, empty item.
            const list = e.currentTarget.parentElement;
            requestAnimationFrame(() => list?.querySelector<HTMLInputElement>('li:last-child input')?.focus());
          }}
        >
          + Add
        </button>
      )}
    </fieldset>
  );
}
