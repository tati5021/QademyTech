import {
  COURSE_LANGUAGE_OPTIONS,
  languageLabel,
  timeZoneLabel,
  timeZoneList,
} from '@qademy/shared';
import { getCourses } from './catalog';
import { getSessionUser } from './session';

/**
 * The languages a signed-in person learns in (FR-ACC-007), chosen in Account › Preferences. Empty, as for guests, means
 * every language.
 */
export async function getCourseLanguages(): Promise<string[]> {
  return (await getSessionUser())?.courseLanguages ?? [];
}

/**
 * The languages to offer in the chooser, with how many published courses each has: the usual list, any other
 * language a course is taught in, and any the person already chose. Named here, on the server: browsers know other
 * languages' own names than Node does (Odia's, for one), and the page must read the same in both.
 */
export async function getCourseLanguageChoices(chosen: string[]): Promise<CourseLanguageChoice[]> {
  let counts = new Map<string, number>();
  try {
    const { facets } = await getCourses({});
    counts = new Map(facets.language.map((l) => [l.value, l.count]));
  } catch {
    // Without the catalog the list still works, with no counts.
  }
  const codes = [...new Set<string>([...COURSE_LANGUAGE_OPTIONS, ...counts.keys(), ...chosen])];
  return codes.map((code) => ({ code, label: languageLabel(code), courses: counts.get(code) ?? 0 }));
}

/** A language in the chooser: its code, its name ("Hindi (हिन्दी)") and how many published courses it has. */
export interface CourseLanguageChoice {
  code: string;
  label: string;
  courses: number;
}

/** Every time zone for the chooser, labelled "Asia/Kolkata (GMT+5:30)", with the person's own first if it isn't listed. */
export function getTimeZoneChoices(saved: string): { value: string; label: string }[] {
  const now = new Date();
  const list = timeZoneList();
  return (list.includes(saved) ? list : [saved, ...list]).map((value) => ({ value, label: timeZoneLabel(value, now) }));
}
