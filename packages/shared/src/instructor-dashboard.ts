/**
 * The instructor dashboard (FR-INS-017): enrolments, revenue and ratings per course and per period. Periods are whole
 * days in the instructor's own time zone (FR-ACC-007); short periods are shown day by day, longer ones month by month.
 */

export const DASHBOARD_PERIODS = ['7d', '30d', '90d', '12m', 'all', 'custom'] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];
export const DASHBOARD_PERIOD_LABEL: Record<DashboardPeriod, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '12m': 'Last 12 months',
  all: 'All time',
  custom: 'Dates you choose',
};
export const DEFAULT_DASHBOARD_PERIOD: DashboardPeriod = '30d';
/** A period this many days or shorter is shown day by day; a longer one month by month. */
export const DAILY_UP_TO_DAYS = 92;
/** The longest period that can be chosen: about 10 years. */
export const MAX_DASHBOARD_DAYS = 3660;

export type BucketUnit = 'day' | 'month';
export interface ResolvedPeriod {
  period: DashboardPeriod;
  /** First and last day, YYYY-MM-DD, in the instructor's time zone; both included. */
  from: string;
  to: string;
  unit: BucketUnit;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(ms(d) + n * 86_400_000);
export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86_400_000) + 1;
export const isDay = (d: unknown): d is string => typeof d === 'string' && DAY.test(d) && iso(ms(d)) === d;

/** Making a formatter is slow and this runs for most of what learners do, so each time zone's is kept (NFR-009). */
const dayFormats = new Map<string, Intl.DateTimeFormat>();

/** Today's date, YYYY-MM-DD, in a time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  let format = dayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    if (dayFormats.size < 1000) dayFormats.set(timeZone, format);
  }
  return format.format(now);
}

/**
 * The days a period covers, or why the dates can't be used. `firstDay` is the instructor's first day with any data,
 * where "All time" starts (today when there is none).
 */
export function resolvePeriod(q: { period?: unknown; from?: unknown; to?: unknown }, today: string, firstDay: string | null): ResolvedPeriod | { problem: string } {
  const period = (DASHBOARD_PERIODS as readonly unknown[]).includes(q.period) ? (q.period as DashboardPeriod) : DEFAULT_DASHBOARD_PERIOD;
  let from: string;
  let to = today;
  if (period === '7d' || period === '30d' || period === '90d') from = addDays(today, 1 - parseInt(period, 10));
  else if (period === '12m') from = `${addMonths(today.slice(0, 7), -11)}-01`;
  else if (period === 'all') from = firstDay && firstDay < today ? firstDay : today;
  else {
    if (!isDay(q.from) || !isDay(q.to)) return { problem: 'Choose both dates.' };
    if (q.from > q.to) return { problem: 'The first date has to be on or before the last.' };
    if (q.from > today) return { problem: 'The first date can’t be in the future.' };
    [from, to] = [q.from, q.to > today ? today : q.to];
    if (daysBetween(from, to) > MAX_DASHBOARD_DAYS) return { problem: 'Choose at most 10 years.' };
  }
  const unit: BucketUnit = period === '12m' || period === 'all' || daysBetween(from, to) > DAILY_UP_TO_DAYS ? 'month' : 'day';
  return { period, from, to, unit };
}

/** "2026-12" plus n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** Each day (YYYY-MM-DD) or month (YYYY-MM) from `from` to `to`, in order. */
export function bucketKeys(from: string, to: string, unit: BucketUnit): string[] {
  const keys: string[] = [];
  if (unit === 'day') for (let d = from; d <= to; d = addDays(d, 1)) keys.push(d);
  else for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonths(m, 1)) keys.push(m);
  return keys;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "20 Dec 2026" for a day, "Dec 2026" for a month. */
export function bucketLabel(key: string): string {
  const [y, m, d] = key.split('-');
  return d ? `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}` : `${MONTHS[Number(m) - 1]} ${y}`;
}

/** Ratings as "4.5", or "–" when there are none. */
export const ratingLabel = (sum: number, count: number) => (count ? (Math.round((sum / count) * 10) / 10).toFixed(1) : '–');

export interface DashboardFigures {
  /** Learners who enrolled (not the instructor). */
  enrolments: number;
  /** Paid sales and what they earned the instructor, after GST and Qademy's share. */
  sales: number;
  earnedMinor: number;
  /** What learners paid, GST included. */
  salesMinor: number;
  /** New reviews and the sum of their stars (average = ratingSum / reviews). */
  reviews: number;
  ratingSum: number;
}
export interface DashboardCourse extends DashboardFigures {
  slug: string;
  title: string;
  status: string;
  /** Over the course's whole life: learners and its rating. */
  totalLearners: number;
  ratingAvg: number;
  ratingCount: number;
}
export interface DashboardBucket extends DashboardFigures {
  /** YYYY-MM-DD or YYYY-MM. */
  key: string;
}
export interface InstructorDashboard extends ResolvedPeriod {
  timeZone: string;
  currency: string;
  /** The course the figures are narrowed to, or null for all. */
  course: string | null;
  totals: DashboardFigures;
  /** Every bucket of the period, with zeros where nothing happened. */
  series: DashboardBucket[];
  /** Each course the instructor teaches or earned from, busiest first. */
  courses: DashboardCourse[];
}

export const emptyFigures = (): DashboardFigures => ({ enrolments: 0, sales: 0, earnedMinor: 0, salesMinor: 0, reviews: 0, ratingSum: 0 });
export function addFigures(into: DashboardFigures, f: Partial<DashboardFigures>): DashboardFigures {
  for (const k of Object.keys(into) as (keyof DashboardFigures)[]) into[k] += f[k] ?? 0;
  return into;
}

export const DashboardErrorCode = { BAD_PERIOD: 'DASHBOARD_BAD_PERIOD', UNKNOWN_COURSE: 'DASHBOARD_UNKNOWN_COURSE' } as const;
