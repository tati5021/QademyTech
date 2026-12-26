/**
 * A course's title and description in the other languages of Qademy's pages (FR-ADV-008). The instructor writes them in
 * the course builder, they are reviewed and published with the course, and people reading Qademy in that language see
 * them. The lessons themselves stay in the language the course is taught in.
 */
import { SITE_LANGUAGES, type SiteLanguage } from './site-language';

export interface CourseTranslation {
  title: string;
  /** Empty, here and below: shown as in the course's own language. */
  subtitle: string;
  description: string;
  outcomes: string[];
  requirements: string[];
}
export type CourseTranslations = Partial<Record<SiteLanguage, CourseTranslation>>;

export const COURSE_TRANSLATION_LIMITS = { title: 120, subtitle: 200, description: 4000, listItem: 300, listItems: 20 } as const;

export const emptyTranslation = (): CourseTranslation => ({ title: '', subtitle: '', description: '', outcomes: [], requirements: [] });

/** The languages a course can also be described in: those of Qademy's pages, without the one it is taught in. */
export const translationLanguages = (taughtIn: string) => SITE_LANGUAGES.filter((l) => l.code !== taughtIn);

const isEmpty = (t: CourseTranslation) => !t.title && !t.subtitle && !t.description && !t.outcomes.length && !t.requirements.length;

/** Without blank lines, spaces around the texts, and languages nothing is written in. */
export function cleanTranslations(all: CourseTranslations): CourseTranslations {
  const list = (items: string[]) => items.map((i) => i.trim()).filter(Boolean);
  const out: CourseTranslations = {};
  for (const { code } of SITE_LANGUAGES) {
    const t = all[code];
    if (!t) continue;
    const clean = { title: t.title.trim(), subtitle: t.subtitle.trim(), description: t.description.trim(), outcomes: list(t.outcomes), requirements: list(t.requirements) };
    if (!isEmpty(clean)) out[code] = clean;
  }
  return out;
}

/** Translations from outside or from the database. Throws on anything that isn't one, or is too long. */
export function parseTranslations(raw: unknown): CourseTranslations {
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('the translations are not an object');
  const out: CourseTranslations = {};
  for (const [code, value] of Object.entries(raw)) {
    const language = SITE_LANGUAGES.find((l) => l.code === code);
    if (!language) throw new Error(`Qademy has no pages in “${code.slice(0, 20)}”`);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`the details in ${language.name} are not an object`);
    const v = value as Record<string, unknown>;
    const text = (key: 'title' | 'subtitle' | 'description') => {
      const s = v[key] ?? '';
      if (typeof s !== 'string') throw new Error(`the ${key} in ${language.name} is not text`);
      if (s.length > COURSE_TRANSLATION_LIMITS[key]) throw new Error(`the ${key} in ${language.name} is longer than ${COURSE_TRANSLATION_LIMITS[key]} characters`);
      return s;
    };
    const list = (key: 'outcomes' | 'requirements') => {
      const items = v[key] ?? [];
      if (!Array.isArray(items) || items.some((i) => typeof i !== 'string')) throw new Error(`the ${key} in ${language.name} are not a list of texts`);
      if (items.length > COURSE_TRANSLATION_LIMITS.listItems) throw new Error(`there are more than ${COURSE_TRANSLATION_LIMITS.listItems} ${key} in ${language.name}`);
      if (items.some((i: string) => i.length > COURSE_TRANSLATION_LIMITS.listItem)) throw new Error(`one of the ${key} in ${language.name} is longer than ${COURSE_TRANSLATION_LIMITS.listItem} characters`);
      return items as string[];
    };
    out[language.code] = { title: text('title'), subtitle: text('subtitle'), description: text('description'), outcomes: list('outcomes'), requirements: list('requirements') };
  }
  return cleanTranslations(out);
}

/** What stops a course from being submitted: a translation needs at least the title, which is what cards and lists show. */
export const translationProblems = (all: CourseTranslations | undefined, taughtIn: string): string[] =>
  translationLanguages(taughtIn).flatMap(({ code, name }) => {
    const t = all && cleanTranslations(all)[code];
    return t && !t.title ? [`Details in ${name}: give the title too, or clear the rest.`] : [];
  });

/** A translation as one text, to compare two versions of a course. */
export function translationText(t: CourseTranslation | undefined): string {
  if (!t) return '';
  return [t.title, t.subtitle, t.description, ...t.outcomes, ...t.requirements].filter(Boolean).join('\n');
}

/** A published course with a translation in the reader's language. */
export interface TranslatedCourse {
  title: string;
  translation: CourseTranslation;
}

/**
 * `value` (an answer of the API) with each course in it in the reader's language. A course is an object with its `slug`
 * and its own `title`; the same address with another title is something else, such as a learning path, and stays as it is.
 */
export function inReadersLanguage<T>(value: T, courses: ReadonlyMap<string, TranslatedCourse>): T {
  if (!courses.size || value === null || typeof value !== 'object' || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map((v) => inReadersLanguage(v, courses)) as T;
  // Files, streams and the like are sent as they are.
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  const row = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inReadersLanguage(v, courses)])) as Record<string, unknown>;
  const course = typeof row.slug === 'string' ? courses.get(row.slug) : undefined;
  if (course && row.title === course.title) {
    const t = course.translation;
    row.title = t.title;
    for (const key of ['subtitle', 'description'] as const) if (typeof row[key] === 'string' && t[key]) row[key] = t[key];
    for (const key of ['outcomes', 'requirements'] as const) if (Array.isArray(row[key]) && t[key].length) row[key] = t[key];
  }
  return row as T;
}
