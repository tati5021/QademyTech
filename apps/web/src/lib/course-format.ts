/** How course details are written on pages. Apart from lib/catalog, which only the server can use, for client components. */

/** "Free", or the price in its currency (prices are stored in minor units). */
export function formatCoursePrice(priceMinor: number, currency: string) {
  if (priceMinor === 0) return 'Free';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(priceMinor / 100);
}

/** Rounded study time: "45 min", "4 hours", "14 hours". */
export function formatHours(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

export { formatDuration } from '@qademy/shared';

export const formatMonth = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(iso)) : null;

export const plural = (n: number, word: string) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;

/** A course language's name in English, such as "English" for "en". */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}
