import { APP_LIMITS } from '@shared/app';

/** The list of lectures kept on the phone (FR-LRN-012), as plain data: how it changes, without the files. */
export interface KeptPage {
  id: string;
  title: string;
  lesson: string;
  seconds: number;
  video: boolean;
  bytes: number;
  completed: boolean;
}
export interface KeptCourse {
  slug: string;
  title: string;
  /** When Qademy last said the course is open to the learner, in ms. */
  checkedAt: number;
  pages: KeptPage[];
}
export interface Kept {
  /** Whose lectures these are: another person signing in never sees them. */
  userId: string | null;
  courses: KeptCourse[];
  /** Pages finished without a connection, to report later. */
  finished: { slug: string; pageId: string }[];
}

export const NOTHING_KEPT: Kept = { userId: null, courses: [], finished: [] };
const DAY = 86_400_000;

/** What was stored, or nothing when it can't be read or belongs to someone else. */
export function readKept(text: string | null, userId: string): Kept {
  try {
    const v = JSON.parse(text ?? '') as Kept;
    if (v.userId === userId && Array.isArray(v.courses) && Array.isArray(v.finished)) return v;
  } catch {
    // nothing kept yet, or a damaged list
  }
  return { ...NOTHING_KEPT, userId };
}

/** Whole days left before the course must be checked again; 0 when it is closed until then. A clock set back closes it too. */
export function daysLeft(course: KeptCourse, now: number): number {
  const age = now - course.checkedAt;
  return age < -DAY ? 0 : Math.max(0, Math.ceil(APP_LIMITS.offlineDays - Math.max(0, age) / DAY));
}

export const keptPage = (kept: Kept, slug: string, pageId: string) => kept.courses.find((c) => c.slug === slug)?.pages.find((p) => p.id === pageId);
export const keptBytes = (kept: Kept) => kept.courses.reduce((sum, c) => sum + c.pages.reduce((s, p) => s + p.bytes, 0), 0);

export function addPage(kept: Kept, course: { slug: string; title: string }, page: KeptPage, now: number): Kept {
  const old = kept.courses.find((c) => c.slug === course.slug);
  const next: KeptCourse = { ...course, checkedAt: now, pages: [...(old?.pages.filter((p) => p.id !== page.id) ?? []), page] };
  return { ...kept, courses: old ? kept.courses.map((c) => (c === old ? next : c)) : [...kept.courses, next] };
}

export function removePage(kept: Kept, slug: string, pageId: string): Kept {
  return { ...kept, courses: kept.courses.map((c) => (c.slug === slug ? { ...c, pages: c.pages.filter((p) => p.id !== pageId) } : c)).filter((c) => c.pages.length) };
}
export const removeCourse = (kept: Kept, slug: string): Kept => ({ ...kept, courses: kept.courses.filter((c) => c.slug !== slug) });

/** After Qademy answered about a course: open for another 30 days, with the pages completed elsewhere. */
export function checked(kept: Kept, slug: string, completed: ReadonlySet<string>, now: number): Kept {
  return { ...kept, courses: kept.courses.map((c) => (c.slug === slug ? { ...c, checkedAt: now, pages: c.pages.map((p) => ({ ...p, completed: p.completed || completed.has(p.id) })) } : c)) };
}

export function finish(kept: Kept, slug: string, pageId: string): Kept {
  if (keptPage(kept, slug, pageId)?.completed !== false) return kept;
  return {
    ...kept,
    courses: kept.courses.map((c) => (c.slug === slug ? { ...c, pages: c.pages.map((p) => (p.id === pageId ? { ...p, completed: true } : p)) } : c)),
    finished: [...kept.finished, { slug, pageId }],
  };
}
export const reported = (kept: Kept, slug: string, pageId: string): Kept => ({ ...kept, finished: kept.finished.filter((f) => f.slug !== slug || f.pageId !== pageId) });

/** "1.2 GB", "45 MB" */
export function sizeText(bytes: number): string {
  const mb = bytes / 1_048_576;
  return mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : mb >= 1 ? `${Math.round(mb)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
/** "5:07", "1:02:03" */
export function clock(seconds: number): string {
  const s = Math.round(seconds);
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
