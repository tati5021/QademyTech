'use client';

import { useState } from 'react';
import { CODE_LANGUAGES, COURSE_LANGUAGE_OPTIONS, COURSE_LEVELS, allPages, freePageIds, languageList, PREVIEW_ALL, priceOptions, slugify, type CategoryOption, type DraftContent, type DraftDetails } from '@qademy/shared';
import { Field, iconBtn, input, smallBtn } from './ui';
import { TextArea, TextField } from './clearable';
import { PromoVideoField, ThumbnailField } from './media-fields';
import { TrashIcon } from '../icons';

/**
 * Free preview pages: the instructor types how many pages at the start anyone can read, or ticks "All pages" to make
 * the whole course free, also as pages are added later. Pages ticked or unticked one by one in the Curriculum
 * (DraftPage.preview) keep their own choice, until they are cleared here or All pages is ticked.
 */
function PreviewField({ value, content, disabled, onChange }: { value: number; content: DraftContent; disabled: boolean; onChange: (n: number, clear: boolean) => void }) {
  const pages = allPages(content);
  const pageCount = pages.length;
  const chosen = pages.filter((p) => p.preview !== undefined).length;
  const all = value >= PREVIEW_ALL;
  // The number to go back to when "All pages" is unticked.
  const [lastNumber, setLastNumber] = useState(all ? Math.min(5, pageCount) : value);
  const coversAll = !all && pageCount > 0 && value >= pageCount;
  return (
    <Field
      id="d-prev"
      title="Free preview pages"
      help={
        all
          ? 'Anyone can read the whole course before enrolling, including pages you add later.'
          : `How many pages at the start anyone can read before enrolling. The course has ${pageCount} page${pageCount === 1 ? '' : 's'} now. To choose any other page, tick Free preview on it in the Curriculum.${
              coversAll ? ' That is every page: tick All pages to keep pages you add later free too.' : ''
            }`
      }
    >
      <div className="flex items-center gap-4">
        <div className="w-28 shrink-0">
          <input
            id="d-prev"
            type="number"
            min={0}
            max={PREVIEW_ALL - 1}
            step={1}
            inputMode="numeric"
            className={input}
            value={all ? '' : value}
            placeholder={all ? 'All' : undefined}
            disabled={disabled || all}
            onChange={(e) => {
              const n = Math.min(PREVIEW_ALL - 1, Math.max(0, Math.round(Number(e.target.value) || 0)));
              setLastNumber(n);
              onChange(n, false);
            }}
          />
        </div>
        <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-body-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={all}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked ? PREVIEW_ALL : lastNumber, e.target.checked)}
          />
          All pages
        </label>
      </div>
      {chosen > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-body-sm" data-testid="preview-choices">
          <span>
            {chosen} page{chosen === 1 ? ' was' : 's were'} chosen one by one in the Curriculum: {freePageIds(content, value).length} of {pageCount} are free.
          </span>
          {!disabled && (
            <button type="button" className={smallBtn} onClick={() => onChange(value, true)}>
              Clear these choices
            </button>
          )}
        </p>
      )}
    </Field>
  );
}

/** Choices in the category list that aren't existing subcategories: the instructor's own new one, and "add one". */
const NEW = '__new__';
const ADD = '__add__';
/** In "where the new category goes": a new top-level category, named by the instructor. */
const TOP = '__top__';

/**
 * The suggested category. When none fits, the instructor adds their own item to the list ("+ Add a new category…").
 * It belongs to this course until a reviewer approves the course: approving creates it for everyone. A reviewer editing
 * a course directly (asStaff) chooses from the list, since nobody reviews that edit.
 */
function CategoryField({
  details,
  change,
  categories,
  disabled,
  asStaff,
}: {
  details: DraftDetails;
  change: (fn: (d: DraftDetails) => void) => void;
  categories: CategoryOption[];
  disabled: boolean;
  asStaff: boolean;
}) {
  const [adding, setAdding] = useState<{ name: string; parentId: string; parentName: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const added = details.categoryId === null && details.newCategoryName?.trim() ? details.newCategoryName.trim() : null;
  // The new top-level category the proposed subcategory goes under, when the instructor named one.
  const addedTop = added && !details.newCategoryParentId && details.newCategoryParentName?.trim() ? details.newCategoryParentName.trim() : null;
  const addedParent = addedTop
    ? undefined
    : (categories.find((c) => c.id === details.newCategoryParentId) ?? (categories.length === 1 ? categories[0] : undefined));

  const choose = (v: string) => {
    setNote(null);
    if (v === ADD) {
      return setAdding({ name: added ?? '', parentId: addedTop ? TOP : (addedParent?.id ?? categories[0]?.id ?? TOP), parentName: addedTop ?? '' });
    }
    if (v === NEW) return;
    change((d) => {
      d.categoryId = v || null;
      d.newCategoryName = null;
      d.newCategoryParentId = null;
      d.newCategoryParentName = null;
    });
  };

  const add = () => {
    if (!adding) return;
    const name = adding.name.trim().replace(/\s+/g, ' ');
    let parentId = adding.parentId === TOP ? '' : adding.parentId;
    let parentName: string | null = null;
    if (adding.parentId === TOP) {
      parentName = adding.parentName.trim().replace(/\s+/g, ' ');
      if (parentName.length < 2) return setNote('Give the new top-level category a name of at least 2 characters.');
      // A top-level category that is already in the list is used instead.
      const top = categories.find((c) => c.name.toLowerCase() === parentName!.toLowerCase() || c.slug === slugify(parentName!));
      if (top) [parentId, parentName] = [top.id, null];
    }
    if (name.length < 2) return setNote('Give the subcategory a name of at least 2 characters.');
    if (parentName && slugify(parentName) === slugify(name)) {
      return setNote('Give the subcategory a different name from its top-level category, such as AI › Machine learning.');
    }
    // A name that is already in the list just selects that item.
    const parent = parentName ? undefined : categories.find((c) => c.id === parentId);
    const existing = (parent ? [parent] : categories)
      .flatMap((c) => c.children)
      .find((s) => s.name.toLowerCase() === name.toLowerCase() || s.slug === slugify(name));
    change((d) => {
      d.categoryId = existing?.id ?? null;
      d.newCategoryName = existing ? null : name;
      d.newCategoryParentId = existing ? null : parentId || null;
      d.newCategoryParentName = existing ? null : parentName;
    });
    setNote(existing ? `“${existing.name}” is already in the list, so it is selected.` : null);
    setAdding(null);
  };

  return (
    <Field
      id="d-cat"
      title={asStaff ? 'Category' : 'Category (suggestion)'}
      help={
        asStaff
          ? 'The course is filed in this category’s folder when you publish it.'
          : added
          ? `“${addedTop ? `${addedTop} › ${added}` : added}” is your new category. The reviewer sees it and adds it to the catalog when they approve the course.`
          : 'The reviewer confirms it and files the course in that category’s folder. If the right one isn’t in the list, add it.'
      }
    >
      <select id="d-cat" className={input} value={details.categoryId ?? (added ? NEW : '')} disabled={disabled} onChange={(e) => choose(e.target.value)}>
        <option value="">{asStaff ? 'Choose a category' : 'No suggestion: let the reviewer choose'}</option>
        {categories.map((c) => (
          <optgroup key={c.id} label={c.name}>
            {c.children.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            {added && addedParent?.id === c.id && <option value={NEW}>{added} (new)</option>}
          </optgroup>
        ))}
        {addedTop && (
          <optgroup label={`${addedTop} (new)`}>
            <option value={NEW}>{added} (new)</option>
          </optgroup>
        )}
        {added && !addedTop && !addedParent && <option value={NEW}>{added} (new)</option>}
        {!asStaff && <option value={ADD}>+ Add a new category…</option>}
      </select>
      {note && <p className="mt-1 text-caption text-text-secondary">{note}</p>}
      {adding && !disabled && (
        <div className="mt-2 flex flex-col gap-2 rounded-md bg-bg-subtle p-3">
          <select
            aria-label="Where the new category goes"
            className={input}
            value={adding.parentId}
            onChange={(e) => setAdding({ ...adding, parentId: e.target.value })}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                Under {c.name}
              </option>
            ))}
            <option value={TOP}>Under a new top-level category…</option>
          </select>
          {adding.parentId === TOP && (
            <TextField
              aria-label="Name of the new top-level category"
              className={input}
              placeholder="New top-level category, e.g. AI"
              maxLength={60}
              autoFocus
              value={adding.parentName}
              onChange={(e) => setAdding({ ...adding, parentName: e.target.value })}
            />
          )}
          {adding.parentId === TOP && (
            <p className="text-caption text-text-secondary">Courses are filed in a subcategory, so name one for this course too, such as AI › Machine learning.</p>
          )}
          <TextField
            aria-label="Name of the new category"
            className={input}
            placeholder={adding.parentId === TOP ? 'Subcategory, e.g. Machine learning' : 'e.g. JSON'}
            maxLength={60}
            autoFocus={adding.parentId !== TOP}
            value={adding.name}
            onChange={(e) => setAdding({ ...adding, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              className={smallBtn}
              onClick={add}
              disabled={adding.name.trim().length < 2 || (adding.parentId === TOP && adding.parentName.trim().length < 2)}
            >
              Add to the list
            </button>
            <button type="button" className={smallBtn} onClick={() => setAdding(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Field>
  );
}

/** Everything about the course apart from its pages: the catalog card, the course page, price and category. */
export function DetailsForm({
  draftId,
  details,
  change,
  categories,
  disabled,
  asStaff,
  slugLocked,
  content,
  changePreviews,
  priceTiers,
  keptPrices,
}: {
  draftId: string;
  details: DraftDetails;
  change: (fn: (d: DraftDetails) => void) => void;
  categories: CategoryOption[];
  disabled: boolean;
  /** A reviewer editing the course directly (FR-ADM-003). */
  asStaff: boolean;
  slugLocked: boolean;
  /** The curriculum, for the free previews. */
  content: DraftContent;
  changePreviews: (previewPages: number, clear: boolean) => void;
  /** The prices a paid course can have (FR-INS-010). */
  priceTiers: number[];
  /** Prices the course already has, which it may keep although they are no longer tiers. */
  keptPrices: (number | null)[];
}) {
  const language = details.language ?? 'en';
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Field id="d-title" title="Course title">
        <TextField
          id="d-title"
          className={input}
          value={details.title}
          maxLength={120}
          disabled={disabled}
          onChange={(e) => change((d) => void (d.title = e.target.value))}
        />
      </Field>
      <Field
        id="d-slug"
        title="Web address"
        help={
          slugLocked
            ? 'A published course keeps its address, so links and learners’ progress keep working.'
            : 'Lowercase letters, digits and dashes. It is also the name of the course’s folder.'
        }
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
        <TextField
          id="d-sub"
          className={input}
          value={details.subtitle}
          maxLength={200}
          disabled={disabled}
          onChange={(e) => change((d) => void (d.subtitle = e.target.value))}
        />
      </Field>
      <Field id="d-desc" title="Description" help="Shown at the top of the course page. At least 50 characters.">
        <TextArea
          id="d-desc"
          className={input}
          rows={5}
          value={details.description}
          maxLength={4000}
          disabled={disabled}
          onChange={(e) => change((d) => void (d.description = e.target.value))}
        />
      </Field>

      <ThumbnailField
        draftId={draftId}
        value={details.thumbnailUrl ?? null}
        subcategory={categories.flatMap((c) => c.children).find((s) => s.id === details.categoryId)?.slug}
        disabled={disabled}
        onChange={(url) => change((d) => void (d.thumbnailUrl = url))}
      />
      <PromoVideoField
        draftId={draftId}
        value={details.promoVideoUrl ?? ''}
        title={details.title || 'Untitled course'}
        disabled={disabled}
        onChange={(url) => change((d) => void (d.promoVideoUrl = url))}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <CategoryField details={details} change={change} categories={categories} disabled={disabled} asStaff={asStaff} />
        <Field id="d-level" title="Level">
          <select
            id="d-level"
            className={input}
            value={details.level}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.level = e.target.value as DraftDetails['level']))}
          >
            {COURSE_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-taught" title="Course language" help="The language you teach in. Learners can filter the catalog by it.">
          <select id="d-taught" className={input} value={language} disabled={disabled} onChange={(e) => change((d) => void (d.language = e.target.value))}>
            {[...new Set<string>([...COURSE_LANGUAGE_OPTIONS, language])].map((code) => (
              <option key={code} value={code}>
                {languageList([code])}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-lang" title="Code language" help="The language learners write on code and lab pages. It decides which player the course gets.">
          <select
            id="d-lang"
            className={input}
            value={details.codeLanguage}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.codeLanguage = e.target.value as DraftDetails['codeLanguage']))}
          >
            {CODE_LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-price" title="Price" help="Free, or one of Qademy’s price tiers. GST is included in the price.">
          <select
            id="d-price"
            className={input}
            value={details.priceMinor}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.priceMinor = Number(e.target.value)))}
          >
            {priceOptions(priceTiers, [...keptPrices, details.priceMinor]).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <PreviewField value={details.previewPages} content={content} disabled={disabled} onChange={changePreviews} />
      </div>

      <ListField
        id="d-out"
        title="What learners will be able to do"
        help="At least one. Shown as a checklist on the course page."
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
