/**
 * The language of Qademy's own pages (FR-ADV-008). English is written in the code and is the key of each translation, so a
 * text Hindi doesn't have yet shows in English. Hindi is the only translation: other languages are put off with no date
 * (the owner's decision, 27 December 2026). Not the languages someone learns in, which are preferences.ts.
 */
export const SITE_LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-IN' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN' },
] as const;
export type SiteLanguage = (typeof SITE_LANGUAGES)[number]['code'];
export const DEFAULT_SITE_LANGUAGE: SiteLanguage = 'en';
export const SITE_LANGUAGE_COOKIE = 'qademy_language';

/** English text → the same in one language. */
export type Messages = Readonly<Record<string, string>>;

/** A known language, or English for anything else. */
export function siteLanguage(value: string | null | undefined): SiteLanguage {
  return SITE_LANGUAGES.find((l) => l.code === value)?.code ?? DEFAULT_SITE_LANGUAGE;
}

/** The locale for numbers, prices and dates. Hindi keeps the digits 0 to 9, as Indian sites do. */
export const localeOf = (language: SiteLanguage): string => SITE_LANGUAGES.find((l) => l.code === language)!.locale;

export type Translate = (text: string, values?: Readonly<Record<string, string | number>>) => string;

const patterns = new WeakMap<Messages, { match: RegExp; names: string[]; text: string }[]>();
/** The sentences marked ##said, as patterns that a finished sentence can match. */
function saidIn(messages: Messages) {
  let list = patterns.get(messages);
  if (!list) {
    list = Object.entries(messages)
      .filter(([key]) => key.endsWith('##said'))
      .map(([key, text]) => {
        const parts = key.slice(0, -6).split(/\{(\w+)\}/);
        const match = new RegExp(`^${parts.map((p, i) => (i % 2 ? '(.+?)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`, 's');
        return { match, names: parts.filter((_, i) => i % 2), text };
      });
    patterns.set(messages, list);
  }
  return list;
}

/**
 * t('Hello {name}', { name }): the text in the messages' language, with its {values} filled in.
 * One English word with two meanings gets a mark, which English never shows: t('Paid##price').
 * A sentence that comes finished, such as an API error with a number in it, is found by its pattern: 'Wait {n} minutes.##said'.
 */
export function translator(messages: Messages): Translate {
  const exact = (text: string) => (Object.hasOwn(messages, text) ? messages[text] : null);
  const fill = (text: string, values: Readonly<Record<string, string | number>>) =>
    text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
  const t: Translate = (text, values) => {
    const found = exact(text);
    if (found === null && !values) {
      for (const p of saidIn(messages)) {
        const m = p.match.exec(text);
        if (m) return fill(p.text, Object.fromEntries(p.names.map((name, i) => [name, t(m[i + 1])])));
      }
    }
    const shown = found ?? text.replace(/##\w+$/, '');
    return values ? fill(shown, values) : shown;
  };
  return t;
}
