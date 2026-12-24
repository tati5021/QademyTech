import type { CourseSummary } from './catalog';
import { landingAddressProblem, type PickedCourse } from './site-content';

/**
 * Learning paths (FR-CRT-004): courses that admins and content moderators group, in order, at Admin › Learning paths.
 * Anyone who completes every course of a published path earns one combined certificate for it, besides the courses'
 * own. There is nothing to join: the courses are taken like any others, in any order.
 */
export const PATH_LIMITS = {
  paths: 100,
  title: 100,
  summary: 200,
  body: 5000,
  minCourses: 2,
  maxCourses: 20,
  /** Paths someone has begun that My learning shows. */
  begun: 3,
} as const;

export interface LearningPathInput {
  title: string;
  /** One or two sentences, for the card and search engines. */
  summary: string;
  /** Plain text: a blank line starts a paragraph, "## " a heading. */
  body: string;
  /** The courses' addresses, in order. */
  courses: string[];
  published: boolean;
}

export interface AdminLearningPath extends Omit<LearningPathInput, 'courses'> {
  id: string;
  slug: string;
  courses: PickedCourse[];
  /** How many people have its certificate. */
  certificates: number;
}

/** GET /api/admin/learning-paths, and the reply to every change. */
export interface LearningPathBoard {
  paths: AdminLearningPath[];
}

/** A path on a card. */
export interface LearningPathSummary {
  slug: string;
  title: string;
  summary: string;
  courses: number;
  minutes: number;
  /** How many of its courses the signed-in person has completed. */
  completed: number;
  /** The signed-in person's certificate for it. */
  certificateCode: string | null;
}

export interface LearningPathCourse {
  slug: string;
  title: string;
  /** The course's card; null while it is out of the catalog. */
  card: CourseSummary | null;
  /** The signed-in person's progress; null when they aren't enrolled. */
  progressPct: number | null;
  completed: boolean;
}

/** GET /api/learning-paths/:slug. */
export interface LearningPathView {
  slug: string;
  title: string;
  summary: string;
  body: string;
  published: boolean;
  minutes: number;
  courses: LearningPathCourse[];
  completed: number;
  certificateCode: string | null;
}

/** GET /api/learning-paths/mine: the signed-in person's certificates for paths, and the paths they have begun. */
export interface MyLearningPaths {
  certificates: { code: string; title: string; issuedAt: string }[];
  begun: LearningPathSummary[];
}

export const LearningPathErrorCode = {
  INVALID: 'LEARNING_PATH_INVALID',
  NOT_FOUND: 'LEARNING_PATH_NOT_FOUND',
  LIMIT: 'LEARNING_PATH_LIMIT',
  ADDRESS_TAKEN: 'LEARNING_PATH_ADDRESS_TAKEN',
  UNKNOWN_COURSE: 'LEARNING_PATH_UNKNOWN_COURSE',
} as const;

const line = (s: string) => s.replace(/\s+/g, ' ').trim();
const needs = (value: string, name: string, max: number): string | null =>
  !value ? `Give the ${name}.` : value.length > max ? `The ${name} can have at most ${max.toLocaleString('en-IN')} characters.` : null;

/** Spaces tidied and each course once, so what is checked is what is kept. */
export const cleanLearningPath = (p: LearningPathInput): LearningPathInput => ({
  title: line(p.title),
  summary: line(p.summary),
  body: p.body.replace(/\r\n?/g, '\n').trim(),
  courses: [...new Set(p.courses)],
  published: p.published,
});

/** Why a (cleaned) path can't be saved, or null. An unpublished one may still lack courses. */
export function learningPathProblem(p: LearningPathInput): string | null {
  return (
    needs(p.title, 'title', PATH_LIMITS.title) ??
    needs(p.summary, 'summary', PATH_LIMITS.summary) ??
    (p.body.length > PATH_LIMITS.body ? `The text can have at most ${PATH_LIMITS.body.toLocaleString('en-IN')} characters.` : null) ??
    (p.courses.length > PATH_LIMITS.maxCourses ? `Choose at most ${PATH_LIMITS.maxCourses} courses.` : null) ??
    (p.published && p.courses.length < PATH_LIMITS.minCourses ? `Choose at least ${PATH_LIMITS.minCourses} courses before publishing the path.` : null)
  );
}

export const learningPathAddressProblem = (slug: string): string | null =>
  slug === 'mine' ? 'Choose another address.' : (landingAddressProblem(slug)?.replace('the page’s address', 'the path’s address').replace('learn-python', 'python-developer') ?? null);

/** Whether someone who has completed `done` has earned a published path's certificate: every course of it, and enough of them. */
export const pathComplete = (courseIds: readonly string[], done: ReadonlySet<string>): boolean => courseIds.length >= PATH_LIMITS.minCourses && courseIds.every((id) => done.has(id));

/** The paths someone has begun and not finished, nearest to finished first. */
export const begunPaths = <T extends { courses: number; completed: number; certificateCode: string | null; title: string }>(paths: readonly T[]): T[] =>
  paths
    .filter((p) => !p.certificateCode)
    .sort((a, b) => b.completed / b.courses - a.completed / a.courses || a.courses - b.courses || a.title.localeCompare(b.title))
    .slice(0, PATH_LIMITS.begun);
