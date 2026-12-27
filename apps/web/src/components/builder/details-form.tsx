'use client';

import { count } from '@/lib/counts';
import { useState } from 'react';
import { CODE_LANGUAGES, COURSE_LANGUAGE_OPTIONS, COURSE_LEVELS, allPages, freePageIds, languageList, PREVIEW_ALL, priceOptions, slugify, type CategoryOption, type DraftContent, type DraftDetails } from '@qademy/shared';
import { Field, iconBtn, input, smallBtn } from './ui';
import { TextArea, TextField } from './clearable';
import { PromoVideoField, ThumbnailField } from './media-fields';
import { TrashIcon } from '../icons';
import { TranslationsField } from './translations-field';
import { useT } from '@/components/language';

/**
 * Free preview pages: the instructor types how many pages at the start anyone can read, or ticks "All pages" to make
 * the whole course free, also as pages are added later. Pages ticked or unticked one by one in the Curriculum
 * (DraftPage.preview) keep their own choice, until they are cleared here or All pages is ticked.
 */
function PreviewField({ value, content, disabled, onChange }: { value: number; content: DraftContent; disabled: boolean; onChange: (n: number, clear: boolean) => void }) {
  const t = useT();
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
      title={t('Free preview pages')}
      help={
        all
          ? t('Anyone can read the whole course before enrolling, including pages you add later.')
          : `${t('How many pages at the start anyone can read before enrolling. The course has {pages} now. To choose any other page, tick “Free preview” on it in the Curriculum.', { pages: count(t, pageCount, '{n} page', '{n} pages') })}${coversAll ? t(' That is every page: tick All pages to keep pages you add later free too.') : ''}`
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
            placeholder={all ? t('All') : undefined}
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
          {t('All pages')}
        </label>
      </div>
      {chosen > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-body-sm" data-testid="preview-choices">
          <span>
            {t(chosen === 1 ? '{n} page was chosen in the Curriculum: {free} of {total} are free.' : '{n} pages were chosen one by one in the Curriculum: {free} of {total} are free.', { n: chosen, free: freePageIds(content, value).length, total: pageCount })}
          </span>
          {!disabled && (
            <button type="button" className={smallBtn} onClick={() => onChange(value, true)}>
              {t('Clear these choices')}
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
  const t = useT();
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
      if (parentName.length < 2) return setNote(t('Give the new top-level category a name of at least 2 characters.'));
      // A top-level category that is already in the list is used instead.
      const top = categories.find((c) => c.name.toLowerCase() === parentName!.toLowerCase() || c.slug === slugify(parentName!));
      if (top) [parentId, parentName] = [top.id, null];
    }
    if (name.length < 2) return setNote(t('Give the subcategory a name of at least 2 characters.'));
    if (parentName && slugify(parentName) === slugify(name)) {
      return setNote(t('Give the subcategory a different name from its top-level category, such as AI › Machine learning.'));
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
    setNote(existing ? t('“{name}” is already in the list, so it is selected.', { name: existing.name }) : null);
    setAdding(null);
  };

  return (
    <Field
      id="d-cat"
      title={asStaff ? t('Category') : t('Category (suggestion)')}
      help={
        asStaff
          ? t('The course is filed in this category’s folder when you publish it.')
          : added
          ? t('“{n}” is your new category. The reviewer sees it and adds it to the catalog when they approve the course.', { n: addedTop ? `${addedTop} › ${added}` : added })
          : t('The reviewer confirms it and files the course in that category’s folder. If the right one isn’t in the list, add it.')
      }
    >
      <select id="d-cat" className={input} value={details.categoryId ?? (added ? NEW : '')} disabled={disabled} onChange={(e) => choose(e.target.value)}>
        <option value="">{asStaff ? t('Choose a category') : t('No suggestion: let the reviewer choose')}</option>
        {categories.map((c) => (
          <optgroup key={c.id} label={c.name}>
            {c.children.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            {added && addedParent?.id === c.id && <option value={NEW}>{t('{added} (new)', { added })}</option>}
          </optgroup>
        ))}
        {addedTop && (
          <optgroup label={`${addedTop} (new)`}>
            <option value={NEW}>{added}{' '}{t('(new)')}</option>
          </optgroup>
        )}
        {added && !addedTop && !addedParent && <option value={NEW}>{t('{added} (new)', { added })}</option>}
        {!asStaff && <option value={ADD}>{t('+ Add a new category…')}</option>}
      </select>
      {note && <p className="mt-1 text-caption text-text-secondary">{note}</p>}
      {adding && !disabled && (
        <div className="mt-2 flex flex-col gap-2 rounded-md bg-bg-subtle p-3">
          <select
            aria-label={t('Where the new category goes')}
            className={input}
            value={adding.parentId}
            onChange={(e) => setAdding({ ...adding, parentId: e.target.value })}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {t('Under {name}', { name: c.name })}
              </option>
            ))}
            <option value={TOP}>{t('Under a new top-level category…')}</option>
          </select>
          {adding.parentId === TOP && (
            <TextField
              aria-label={t('Name of the new top-level category')}
              className={input}
              placeholder={t('New top-level category, e.g. AI')}
              maxLength={60}
              autoFocus
              value={adding.parentName}
              onChange={(e) => setAdding({ ...adding, parentName: e.target.value })}
            />
          )}
          {adding.parentId === TOP && (
            <p className="text-caption text-text-secondary">{t('Courses are filed in a subcategory, so name one for this course too, such as AI › Machine learning.')}</p>
          )}
          <TextField
            aria-label={t('Name of the new category')}
            className={input}
            placeholder={adding.parentId === TOP ? t('Subcategory, e.g. Machine learning') : t('e.g. JSON')}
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
              {t('Add to the list')}
            </button>
            <button type="button" className={smallBtn} onClick={() => setAdding(null)}>
              {t('Cancel')}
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
  const t = useT();
  const language = details.language ?? 'en';
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Field id="d-title" title={t('Course title')}>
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
        title={t('Web address')}
        help={
          slugLocked
            ? t('A published course keeps its address, so links and learners’ progress keep working.')
            : t('Lowercase letters, digits and dashes. It is also the name of the course’s folder.')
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
              {t('From title')}
            </button>
          )}
        </div>
      </Field>
      <Field id="d-sub" title={t('Subtitle')} help={t('One sentence shown on the course card.')}>
        <TextField
          id="d-sub"
          className={input}
          value={details.subtitle}
          maxLength={200}
          disabled={disabled}
          onChange={(e) => change((d) => void (d.subtitle = e.target.value))}
        />
      </Field>
      <Field id="d-desc" title={t('Description')} help={t('Shown at the top of the course page. At least 50 characters.')}>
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
        captions={details.promoCaptions ?? []}
        title={details.title || t('Untitled course')}
        disabled={disabled}
        onChange={(url) =>
          change((d) => {
            d.promoVideoUrl = url;
            if (!url.trim()) d.promoCaptions = [];
          })
        }
        changeCaptions={(fn) =>
          change((d) => {
            const video = { videoUrl: d.promoVideoUrl, captions: d.promoCaptions ?? [] };
            fn(video);
            d.promoCaptions = video.captions;
          })
        }
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <CategoryField details={details} change={change} categories={categories} disabled={disabled} asStaff={asStaff} />
        <Field id="d-level" title={t('Level')}>
          <select
            id="d-level"
            className={input}
            value={details.level}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.level = e.target.value as DraftDetails['level']))}
          >
            {COURSE_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {t(l.label)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-taught" title={t('Course language')} help={t('The language you teach in. Learners can filter the catalog by it.')}>
          <select id="d-taught" className={input} value={language} disabled={disabled} onChange={(e) => change((d) => void (d.language = e.target.value))}>
            {[...new Set<string>([...COURSE_LANGUAGE_OPTIONS, language])].map((code) => (
              <option key={code} value={code}>
                {languageList([code])}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-lang" title={t('Code language')} help={t('The language learners write on code and lab pages. It decides which player the course gets.')}>
          <select
            id="d-lang"
            className={input}
            value={details.codeLanguage}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.codeLanguage = e.target.value as DraftDetails['codeLanguage']))}
          >
            {CODE_LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {t(l.label)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="d-price" title={t('Price')} help={t('Free, or one of Qademy’s price tiers. GST is included in the price.')}>
          <select
            id="d-price"
            className={input}
            value={details.priceMinor}
            disabled={disabled}
            onChange={(e) => change((d) => void (d.priceMinor = Number(e.target.value)))}
          >
            {priceOptions(priceTiers, [...keptPrices, details.priceMinor]).map((o) => (
              <option key={o.value} value={o.value}>
                {t(o.label)}
              </option>
            ))}
          </select>
        </Field>
        <PreviewField value={details.previewPages} content={content} disabled={disabled} onChange={changePreviews} />
      </div>

      <ListField
        id="d-out"
        title={t('What learners will be able to do')}
        help={t('At least one. Shown as a checklist on the course page.')}
        items={details.outcomes}
        disabled={disabled}
        placeholder={t('Write programs that read and write files')}
        change={(fn) => change((d) => fn(d.outcomes))}
      />
      <ListField
        id="d-req"
        title={t('Before you start (optional)')}
        help={t('What learners need: earlier courses, knowledge or software.')}
        items={details.requirements}
        disabled={disabled}
        placeholder={t('Basic Python: variables, loops and functions')}
        change={(fn) => change((d) => fn(d.requirements))}
      />
      <TranslationsField details={details} taughtIn={language} disabled={disabled} change={change} />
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
  const t = useT();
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
              aria-label={t('{title}: item {n}', { title, n: i + 1 })}
              className={input}
              value={item}
              maxLength={300}
              disabled={disabled}
              placeholder={placeholder}
              onChange={(e) => change((l) => void (l[i] = e.target.value))}
            />
            {!disabled && (
              <button type="button" className={`${iconBtn} hover:!text-danger-600`} title={t('Remove')} onClick={() => change((l) => void l.splice(i, 1))}>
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
          {t('+ Add')}
        </button>
      )}
    </fieldset>
  );
}
