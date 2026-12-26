import type { CourseSummary } from './catalog';
import type { CourseLevel } from './course';

/**
 * Course recommendations (FR-DSC-008): courses suggested from a person's interests (Account › Profile) and what they
 * learn. Plain rules, worked out each time from what Qademy already keeps: nothing is stored, nothing leaves Qademy,
 * and each suggestion says why it is there.
 */
export const RECOMMENDATION_LIMITS = {
  /** Courses suggested. */
  max: 10,
  /** Of these, at most this many from one subcategory, while other subcategories have any. */
  perSubcategory: 4,
  /** "Learners of X also take this" needs at least this many learners of both, so it never tells of one person. */
  minTogether: 3,
  /** Of a course's learners, how many are looked at for what they also take: its newest, so big courses cost no more (NFR-009). */
  sample: 2000,
  /** Only the latest this-many courses someone takes are looked at. */
  recentCourses: 10,
  /** A course not opened for this many days counts half. */
  staleDays: 180,
} as const;

/** Why a course is suggested; `name` is the course or interest it comes from. */
export interface RecommendationReason {
  kind: 'next' | 'interest' | 'together' | 'subject' | 'saved' | 'area';
  name: string;
}

/** The reason as its card says it, with the {name} to fill in; translated by the site (FR-ADV-008). */
export const RECOMMENDATION_TEXT: Record<RecommendationReason['kind'], string> = {
  next: 'Next after {name}',
  interest: 'Matches your interest in {name}',
  together: 'Learners of {name} also take this',
  subject: 'Because you’re learning {name}',
  saved: 'Like {name}, which you saved',
  area: 'More in {name}',
};
export const recommendationText = ({ kind, name }: RecommendationReason): string => RECOMMENDATION_TEXT[kind].replace('{name}', () => name);

export interface RecommendedCourse extends CourseSummary {
  reason: RecommendationReason;
}

/** GET /api/catalog/recommendations */
export interface Recommendations {
  courses: RecommendedCourse[];
  /** Whether the person chose any interests; without them the page can ask for some. */
  hasInterests: boolean;
}

/** A published course, as the rules see it. */
export interface RecommendationCandidate {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  level: CourseLevel;
  /** Its subcategory, and the top-level category over it (the same one when it is in a top-level category). */
  subcategory: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  /** Slugs of the courses to take before it. */
  prerequisites: string[];
  enrollmentCount: number;
  ratingAvg: number;
  ratingCount: number;
}

/** A course the person takes or took. */
export interface LearnedCourse {
  id: string;
  slug: string;
  title: string;
  level: CourseLevel;
  subcategoryId: string | null;
  categoryId: string | null;
  progressPct: number;
  completed: boolean;
  /** When they last learned in it, or enrolled. */
  lastAt: Date;
}

export interface RecommendationInput {
  candidates: RecommendationCandidate[];
  interests: string[];
  /** Latest first. */
  learned: LearnedCourse[];
  /** Courses in the wishlist or cart. */
  saved: { title: string; subcategoryId: string | null }[];
  /** For a course they take (`from`) and another (`to`): how many learners take both, of how many in `from`. */
  together: { from: string; to: string; both: number; of: number }[];
  now?: Date;
}

const LEVEL: Record<string, number> = { BEGINNER: 0, INTERMEDIATE: 1, ADVANCED: 2 };

/** Whether the interest is in the text as whole words: "Java" is not in "JavaScript", nor "C" in "C++" or "C#". */
export function hasInterest(text: string, interest: string): boolean {
  const v = interest.trim();
  if (!v) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}+#])`, 'iu').test(text);
}

/**
 * The courses to suggest, best first, each with its strongest reason. Every reason a course has adds to its score:
 * all the courses to take before it are taken (most when completed), an interest names its subject or is in its title,
 * learners of a course they take also take it, and its subject is one they learn or saved. A course below what they
 * completed in its subject, more than a level above it, or whose earlier courses they haven't taken, goes down. Learners and ratings only
 * decide between courses that are otherwise close. The caller leaves out courses the person already has.
 */
export function pickRecommendations(input: RecommendationInput): { id: string; reason: RecommendationReason }[] {
  const { interests, saved } = input;
  const now = (input.now ?? new Date()).getTime();
  const learned = input.learned.slice(0, RECOMMENDATION_LIMITS.recentCourses);
  const weightOf = (c: LearnedCourse) =>
    (c.completed || c.progressPct > 0 ? 1 : 0.6) * (now - c.lastAt.getTime() > RECOMMENDATION_LIMITS.staleDays * 86_400_000 ? 0.5 : 1);
  // Any course ever taken meets a prerequisite, however long ago.
  const bySlug = new Map(input.learned.map((c) => [c.slug, c]));
  const together = new Map<string, { from: string; both: number; of: number }[]>();
  for (const t of input.together) if (t.both >= RECOMMENDATION_LIMITS.minTogether) together.set(t.to, [...(together.get(t.to) ?? []), t]);

  const scored = input.candidates.flatMap((c) => {
    const reasons: { value: number; reason: RecommendationReason }[] = [];
    const add = (value: number, kind: RecommendationReason['kind'], name: string) => reasons.push({ value, reason: { kind, name } });

    const before = c.prerequisites.map((slug) => bySlug.get(slug));
    const ready = before.length > 0 && before.every(Boolean);
    if (ready) {
      const stage = (p: LearnedCourse) => (p.completed ? 6 : p.progressPct >= 50 ? 4 : 2);
      add(Math.min(...before.map((p) => stage(p!))), 'next', before.at(-1)!.title);
    }

    const names = [c.subcategory?.name, c.category?.name].map((n) => n?.toLowerCase());
    const byName = interests.find((i) => names.includes(i.trim().toLowerCase()));
    const byText = byName ?? interests.find((i) => hasInterest(`${c.title}\n${c.subtitle ?? ''}`, i));
    if (byText) add(byName ? 4 : 3, 'interest', byText);

    const others = (together.get(c.id) ?? [])
      .map((t) => ({ course: learned.find((l) => l.id === t.from), share: Math.min(1, t.both / Math.max(t.of, t.both)) }))
      .filter((t) => t.course)
      .sort((a, b) => b.share - a.share);
    if (others[0]) add(1 + 3 * others[0].share, 'together', others[0].course!.title);

    const heaviest = (list: LearnedCourse[]) => list.reduce<LearnedCourse | null>((a, b) => (a && weightOf(a) >= weightOf(b) ? a : b), null);
    const same = c.subcategory && heaviest(learned.filter((l) => l.subcategoryId === c.subcategory!.id));
    if (same) add(3 * weightOf(same), 'subject', same.title);
    else {
      const near = c.category && heaviest(learned.filter((l) => l.categoryId === c.category!.id));
      if (near) add(weightOf(near), 'area', c.category!.name);
    }
    const like = c.subcategory && saved.find((s) => s.subcategoryId === c.subcategory!.id);
    if (like) add(2, 'saved', like.title);
    if (reasons.length === 0) return [];

    let score = reasons.reduce((n, r) => n + r.value, 0);
    if (before.length > 0 && !ready) score -= 3;
    const level = LEVEL[c.level];
    const done = Math.max(-1, ...input.learned.filter((l) => l.completed && c.subcategory && l.subcategoryId === c.subcategory.id).map((l) => LEVEL[l.level] ?? -1));
    if (level !== undefined && done >= 0) score += level === done + 1 ? 1 : level < done ? -2 : 0;
    // Too big a step: intermediate without a beginner course completed in the subject, or advanced without an intermediate.
    if (level !== undefined && !before.length && level > done + 1) score -= level - done - 1;
    score += Math.min(0.5, Math.log10(1 + c.enrollmentCount) / 6);
    if (c.ratingCount > 0) score += (c.ratingAvg - 3) / 4;
    const best = reasons.reduce((a, b) => (b.value > a.value ? b : a));
    return score > 0 ? [{ c, score, reason: best.reason }] : [];
  });
  scored.sort((a, b) => b.score - a.score || b.c.enrollmentCount - a.c.enrollmentCount || a.c.title.localeCompare(b.c.title) || (a.c.id < b.c.id ? -1 : 1));

  // A mix: no more than a few of one subcategory, unless there is nothing else to fill the row.
  const perSub = new Map<string, number>();
  const first: typeof scored = [];
  const rest: typeof scored = [];
  for (const s of scored) {
    const key = s.c.subcategory?.id ?? '';
    const n = perSub.get(key) ?? 0;
    perSub.set(key, n + 1);
    (n < RECOMMENDATION_LIMITS.perSubcategory ? first : rest).push(s);
  }
  return [...first, ...rest].slice(0, RECOMMENDATION_LIMITS.max).map(({ c, reason }) => ({ id: c.id, reason }));
}
