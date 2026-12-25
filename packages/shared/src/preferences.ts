/**
 * Preferences (FR-ACC-007): the time zone dates and times are shown in, and the languages a person learns in.
 * Notification choices are the third preference, kept with notifications (FR-NOT-007, notifications.ts).
 *
 * Qademy's pages are in English; translating them is FR-ADV-008. The language preference is about courses: the
 * catalog and search start filtered to the person's course languages, and they can show every language from there.
 */
import { LANGUAGE_CODE } from './catalog';
import { isDisplayCurrency } from './local-prices';

/** Where dates are shown for guests and for anyone who hasn't chosen: India, where Qademy sells. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/**
 * Tax invoices and certificates always show India time (IST): they are legal documents, and the same document must
 * read the same for everyone.
 */
export const DOCUMENT_TIME_ZONE = 'Asia/Kolkata';

/** Zones found to be real: checking one is slow, and every signed-in request checks the person's (NFR-009). */
const realZones = new Set<string>();

/** A real IANA time zone, such as "Asia/Kolkata" or "Europe/London" (not "IST" or "+05:30"). Old names ("Asia/Calcutta") count. */
export function isTimeZone(tz: unknown): tz is string {
  if (realZones.has(tz as string)) return true;
  // A region and city ("Asia/Kolkata"), or UTC: not abbreviations such as "IST", which some runtimes accept.
  if (typeof tz !== 'string' || tz.length > 64 || !(tz === 'UTC' || /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+$/.test(tz))) return false;
  try {
    new Intl.DateTimeFormat('en-IN', { timeZone: tz });
    if (realZones.size < 1000) realZones.add(tz); // differently cased names are real too, so there is a limit
    return true;
  } catch {
    return false;
  }
}

/** Old names some browsers and runtimes still give, and the names people know now. */
const RENAMED_ZONES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
};

/** A time zone under the name people know now: "Asia/Calcutta" becomes "Asia/Kolkata". */
export const currentZoneName = (tz: string) => RENAMED_ZONES[tz] ?? tz;

/** Every time zone this runtime knows, for the chooser: UTC first, then the rest A–Z, under their current names. */
export function timeZoneList(): string[] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [DEFAULT_TIME_ZONE];
  const named = [...new Set(all.map(currentZoneName))].filter((z) => z !== 'UTC' && isTimeZone(z)).sort();
  return ['UTC', ...named];
}

/** "Asia/Kolkata (GMT+5:30)", for the chooser and the Account page. */
export function timeZoneLabel(tz: string, at: Date = new Date()): string {
  try {
    const offset = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value;
    return `${tz.replaceAll('_', ' ')}${offset ? ` (${offset === 'GMT' ? 'GMT+0' : offset})` : ''}`;
  } catch {
    return tz;
  }
}

/** The ways Qademy shows a moment. */
export type DateStyle =
  /** 15 Dec 2026 */
  | 'date'
  /** 15 December 2026 */
  | 'longDate'
  /** 15 Dec 2026, 6:07 pm */
  | 'dateTime'
  /** 15 December 2026 at 6:07 pm */
  | 'longDateTime'
  /** 15 Dec 2026, 6:07:51 pm */
  | 'dateTimeSeconds'
  /** 6:07:51 pm */
  | 'time'
  /** December 2026 */
  | 'month';

const STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  longDate: { day: 'numeric', month: 'long', year: 'numeric' },
  dateTime: { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' },
  longDateTime: { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' },
  dateTimeSeconds: { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' },
  time: { hour: 'numeric', minute: '2-digit', second: '2-digit' },
  month: { month: 'long', year: 'numeric' },
};

/**
 * A moment as Qademy shows it, in the given time zone (Indian English: "15 Dec 2026, 6:07 pm"). An unknown time zone
 * falls back to India time; no moment gives "".
 */
export function formatInZone(when: string | Date | null | undefined, style: DateStyle, timeZone: string | null | undefined): string {
  if (!when) return '';
  const d = typeof when === 'string' ? new Date(when) : when;
  if (Number.isNaN(d.getTime())) return '';
  const tz = isTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  return new Intl.DateTimeFormat('en-IN', { ...STYLES[style], timeZone: tz }).format(d);
}

/** At most this many course languages. */
export const MAX_COURSE_LANGUAGES = 10;

/**
 * Course languages from a list or a comma-separated string ("en,hi"): codes kept as given (ISO 639-1, such as "en"
 * or "pt-BR"), repeats dropped, at most MAX_COURSE_LANGUAGES. Null when any item is not a language code.
 */
export function parseCourseLanguages(value: unknown): string[] | null {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? (value ? value.split(',') : []) : null;
  if (!items) return null;
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') return null;
    const code = raw.trim();
    if (!LANGUAGE_CODE.test(code)) return null;
    if (!out.includes(code)) out.push(code);
  }
  return out.length > MAX_COURSE_LANGUAGES ? null : out;
}

/** Guests' course languages are kept in this cookie ("en,hi"), as signed-in people's are kept with their account. */
export const COURSE_LANGUAGES_COOKIE = 'qademy_course_languages';

/** GET and PUT /api/account/preferences. */
export interface Preferences {
  timeZone: string;
  courseLanguages: string[];
  /** The currency shown beside rupee prices (FR-PAY-003); null follows the person's country. */
  currency: string | null;
}

/** Everything wrong with a preferences change, each a sentence for the person. */
export function preferenceProblems(p: Partial<Preferences>): string[] {
  const problems: string[] = [];
  if (p.timeZone !== undefined && !isTimeZone(p.timeZone)) problems.push('Choose a time zone from the list, such as Asia/Kolkata.');
  if (p.courseLanguages !== undefined && parseCourseLanguages(p.courseLanguages) === null)
    problems.push(`Choose up to ${MAX_COURSE_LANGUAGES} course languages from the list.`);
  if (p.currency !== undefined && p.currency !== null && !isDisplayCurrency(p.currency)) problems.push('Choose a currency from the list, such as USD.');
  return problems;
}

/**
 * The languages offered in the course-language chooser: English, India's most spoken languages, then widely learned
 * world languages. A language some course is taught in is offered too, even if it isn't listed here.
 */
export const COURSE_LANGUAGE_OPTIONS = [
  'en', 'hi', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'ml', 'pa', 'or', 'as',
  'es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja',
] as const;

/** "Hindi (हिन्दी)": a language's English name, with its own name when that differs. */
export function languageLabel(code: string): string {
  try {
    const english = new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
    const own = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    return own && own.toLowerCase() !== english.toLowerCase() ? `${english} (${own})` : english;
  } catch {
    return code;
  }
}

/** "English and Hindi", "English, Hindi and Tamil": course languages' English names, for sentences. */
export function languageList(codes: string[]): string {
  const names = codes.map((c) => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'language' }).of(c) ?? c;
    } catch {
      return c;
    }
  });
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
