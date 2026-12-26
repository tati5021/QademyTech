'use client';

import { COURSE_TRANSLATION_LIMITS as MAX, emptyTranslation, translationLanguages, type CourseTranslation, type DraftDetails } from '@qademy/shared';
import { useT } from '@/components/language';
import { TextArea, TextField } from './clearable';
import { hint, input, label } from './ui';

/** The course's title and description in the other languages of Qademy's pages (FR-ADV-008), each in a section that opens. */
export function TranslationsField({ details, taughtIn, disabled, change }: { details: DraftDetails; taughtIn: string; disabled: boolean; change: (fn: (d: DraftDetails) => void) => void }) {
  const t = useT();
  return (
    <fieldset>
      <legend className="text-label text-text">{t('Title and description in other languages (optional)')}</legend>
      <p className={hint}>{t('People who read Qademy in that language see these on cards, in search and on the course page. The lessons stay in the course language. What you leave empty is shown as above.')}</p>
      {translationLanguages(taughtIn).map(({ code, name }) => {
        const value = details.translations?.[code] ?? emptyTranslation();
        const edit = (to: Partial<CourseTranslation>) => change((d) => void (d.translations = { ...d.translations, [code]: { ...value, ...to } }));
        const id = (key: string) => `d-${code}-${key}`;
        const text = (key: 'title' | 'subtitle', title: string) => (
          <div>
            <label htmlFor={id(key)} className={label}>
              {title}
            </label>
            <TextField id={id(key)} lang={code} className={`${input} mt-1.5`} value={value[key]} maxLength={MAX[key]} disabled={disabled} onChange={(e) => edit({ [key]: e.target.value })} />
          </div>
        );
        const list = (key: 'outcomes' | 'requirements', title: string) => (
          <div>
            <label htmlFor={id(key)} className={label}>
              {title}
            </label>
            <TextArea
              id={id(key)}
              lang={code}
              className={`${input} mt-1.5`}
              rows={4}
              value={value[key].join('\n')}
              disabled={disabled}
              aria-describedby={`${id(key)}-help`}
              onChange={(e) => edit({ [key]: e.target.value ? e.target.value.split('\n').slice(0, MAX.listItems).map((line) => line.slice(0, MAX.listItem)) : [] })}
            />
            <p id={`${id(key)}-help`} className={hint}>
              {t('One on each line.')}
            </p>
          </div>
        );
        return (
          <details key={code} className="mt-3 rounded-md border border-border">
            <summary className="cursor-pointer px-4 py-2.5 text-body-sm font-semibold">
              {t('Details in {language}', { language: name })} <span className="font-normal text-text-secondary">{value.title.trim() || t('Not written yet')}</span>
            </summary>
            <div className="flex flex-col gap-4 px-4 pt-1 pb-4">
              {text('title', t('Course title'))}
              {text('subtitle', t('Subtitle'))}
              <div>
                <label htmlFor={id('description')} className={label}>
                  {t('Description')}
                </label>
                <TextArea id={id('description')} lang={code} className={`${input} mt-1.5`} rows={5} value={value.description} maxLength={MAX.description} disabled={disabled} onChange={(e) => edit({ description: e.target.value })} />
              </div>
              {list('outcomes', t('What learners will be able to do'))}
              {list('requirements', t('Before you start (optional)'))}
            </div>
          </details>
        );
      })}
    </fieldset>
  );
}
