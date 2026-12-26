import type { Translate } from '@qademy/shared';

/** "1 page" or "12 pages" in the page's language (FR-ADV-008): count(t, 12, '{n} page', '{n} pages'). */
export const count = (t: Translate, n: number, one: string, many: string): string => t(n === 1 ? one : many, { n: n.toLocaleString('en-IN') });

/** Rounded study time: "45 min", "4 hours". */
export const hours = (t: Translate, minutes: number): string => (minutes < 60 ? t('{n} min', { n: minutes }) : count(t, Math.round(minutes / 60), '{n} hour', '{n} hours'));

/** "1 h 20 min", "45 min". */
export function duration(t: Translate, seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('{n} min', { n: m });
  return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
}

/** A date made for en-IN ("5 December 2026") with its month and day names in the page's language. */
export const dated = <T extends string | null>(t: Translate, text: T): T => (text && text.replace(/[A-Z][a-z]+/g, (name) => t(name))) as T;

/** "1 day", "5 days". */
export const dayCount = (t: Translate, n: number): string => count(t, n, '{n} day', '{n} days');
