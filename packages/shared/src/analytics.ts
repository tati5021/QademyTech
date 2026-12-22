/**
 * Learning analytics for instructors (FR-INS-018) and the admin dashboard (FR-ADM-008). Both use the instructor
 * dashboard's periods (resolvePeriod in instructor-dashboard.ts), in the viewer's own time zone.
 *
 * Learning activity is kept per learner, course and day (the LearnerActivity table) from the day it was added; for days
 * before a course or the platform has any, active learners are estimated from the latest progress, quiz tries and
 * work handed in, which undercounts them, and the dashboards say so.
 */
import type { ResolvedPeriod } from './instructor-dashboard';

/** The time zone activity days are kept in. */
export const ACTIVITY_TIME_ZONE = 'Asia/Kolkata';

export const ANALYTICS_LIMITS = {
  /** The admin dashboard's top courses. */
  topCourses: 10,
  /** The questions each quiz lists as the hardest. */
  hardestQuestions: 3,
  /** The pages marked as the biggest drops in a course. */
  biggestDrops: 3,
  /** A question's text, as plain text, is cut to this. */
  questionText: 160,
} as const;

export const AnalyticsErrorCode = {
  BAD_PERIOD: 'ANALYTICS_BAD_PERIOD',
  UNKNOWN_COURSE: 'ANALYTICS_UNKNOWN_COURSE',
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  NOT_STAFF: 'NOT_STAFF',
} as const;

/** A share as a whole percentage, or null when there is nothing to share out. */
export const sharePct = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part * 100) / whole) : null);
/** "45%", or "–" when there is nothing to show. */
export const pctLabel = (pct: number | null) => (pct === null ? '–' : `${pct}%`);

/** A quiz question's HTML as short plain text: tags dropped, a gap shown as ___, entities decoded. */
export function questionText(html: unknown, max: number = ANALYTICS_LIMITS.questionText): string {
  if (typeof html !== 'string') return '';
  const text = html
    .replace(/<span class="gap"><\/span>/g, '___')
    .replace(/<(br|\/p|\/li|\/pre|\/h\d)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// ------------------------------------------------------------------------------------------------- FR-INS-018

/** Each course's completion, for the instructor's learners who enrolled in the period. */
export interface AnalyticsCourseRow {
  slug: string;
  title: string;
  status: string;
  /** Learners who enrolled in the period (not the instructor). */
  learners: number;
  /** Of those, how many have completed the course by now, and the share. */
  completed: number;
  completionPct: number | null;
  /** Their average progress, 0–100, or null with no learners. */
  avgProgressPct: number | null;
  /** Learners who learned in the course during the period, whenever they enrolled. */
  activeLearners: number;
  pages: number;
  quizzes: number;
}

/** Instructor › Analytics: GET /api/instructor/analytics?period=…&from=…&to=… */
export interface InstructorAnalytics extends ResolvedPeriod {
  timeZone: string;
  totals: { learners: number; completed: number; completionPct: number | null; activeLearners: number };
  courses: AnalyticsCourseRow[];
  /** Activity before this day (YYYY-MM-DD) is estimated; null when the period is all after it. */
  estimatedBefore: string | null;
}

/** How far the period's learners got: one page of the course, in order. */
export interface PageReach {
  pageId: string;
  /** "1.2", the module and the page's place in it, counted from 1. */
  number: string;
  title: string;
  module: string;
  kind: 'page' | 'quiz' | 'assignment';
  /** Learners who opened the page, and who completed it. */
  reached: number;
  completed: number;
  reachedPct: number | null;
  completedPct: number | null;
  /** Points of reach lost since the page before (the first page: since enrolling); 0 when none. */
  dropPct: number;
  /** One of the biggest drops in the course. */
  biggestDrop: boolean;
}

export interface QuizQuestionResult {
  /** Its place in the quiz, counted from 1. */
  number: number;
  text: string;
  /** Of learners' first tries: how many answered it right, and the share. */
  answered: number;
  rightPct: number | null;
}

export interface QuizResult {
  pageId: string;
  number: string;
  title: string;
  /** The score that passes. */
  passPct: number;
  /** Learners who tried it, and their tries. */
  learners: number;
  attempts: number;
  /** Learners whose best try passed, and the share. */
  passed: number;
  passRatePct: number | null;
  /** The average of each learner's first try, and of their best. */
  avgFirstScorePct: number | null;
  avgBestScorePct: number | null;
  /** The questions fewest learners got right on their first try, hardest first. */
  hardest: QuizQuestionResult[];
}

/** One course's analytics: GET /api/instructor/analytics/:slug?period=… */
export interface CourseAnalytics extends ResolvedPeriod {
  timeZone: string;
  course: { slug: string; title: string; status: string };
  learners: number;
  completed: number;
  completionPct: number | null;
  avgProgressPct: number | null;
  activeLearners: number;
  pages: PageReach[];
  quizzes: QuizResult[];
  estimatedBefore: string | null;
}

/**
 * Each page's drop since the one before, and the biggest drops marked: those losing the most learners, at most
 * `limit`, and only real drops.
 */
export function markDrops<T extends { reachedPct: number | null }>(pages: T[], limit: number = ANALYTICS_LIMITS.biggestDrops): (T & { dropPct: number; biggestDrop: boolean })[] {
  let before = 100;
  const out = pages.map((p) => {
    const now = p.reachedPct ?? 0;
    const dropPct = p.reachedPct === null ? 0 : Math.max(0, before - now);
    if (p.reachedPct !== null) before = now;
    return { ...p, dropPct, biggestDrop: false };
  });
  const order = out
    .map((p, i) => [p.dropPct, i] as const)
    .filter(([d]) => d > 0)
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, limit);
  for (const [, i] of order) out[i].biggestDrop = true;
  return out;
}

/** The questions fewest got right, hardest first (then in quiz order), at most `limit`; unanswered ones are left out. */
export function hardestQuestions(questions: QuizQuestionResult[], limit: number = ANALYTICS_LIMITS.hardestQuestions): QuizQuestionResult[] {
  return questions
    .filter((q) => q.rightPct !== null)
    .sort((a, b) => a.rightPct! - b.rightPct! || a.number - b.number)
    .slice(0, limit);
}

// ------------------------------------------------------------------------------------------------- FR-ADM-008

export interface AdminFigures {
  /** Accounts made (not deleted ones). */
  newUsers: number;
  /** Learners who learned that day or month (each counted once in a bucket, and once over the period). */
  activeLearners: number;
  /** Enrolments, free or paid. */
  enrolments: number;
  /** Reviews written, without those moderators have hidden, and the sum of their stars (average = ratingSum / reviews). */
  reviews: number;
  ratingSum: number;
  /** Paid orders, what learners paid (GST included), the GST, Qademy's share and refunds; null without the money. */
  orders: number | null;
  revenueMinor: number | null;
  taxMinor: number | null;
  platformMinor: number | null;
  refundedMinor: number | null;
}
export interface AdminBucket extends AdminFigures {
  key: string;
}

export interface AdminTopCourse {
  slug: string;
  title: string;
  instructor: string;
  status: string;
  enrolments: number;
  /** Paid sales and what learners paid for them; null without the money. */
  sales: number | null;
  revenueMinor: number | null;
  ratingAvg: number;
  ratingCount: number;
}

/** Admin › Dashboard: GET /api/admin/dashboard?period=…&from=…&to=… */
export interface AdminDashboard extends ResolvedPeriod {
  timeZone: string;
  currency: string;
  /** Finance and super admins see the money; other staff see the counts. */
  money: boolean;
  totals: AdminFigures;
  series: AdminBucket[];
  /** The courses with the most enrolments in the period, then the most revenue. */
  topCourses: AdminTopCourse[];
  estimatedBefore: string | null;
}

