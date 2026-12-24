/**
 * Streaks, badges and points, with an optional weekly leaderboard (FR-COM-005).
 *
 * Points and streaks are worked out from what Qademy already records about learning, so earlier learning counts too.
 * Only the badges are kept, with the day each was earned: once earned, a badge stays. Days are in India time and
 * weeks run from Monday to Sunday, as for weekly goals.
 */

export type PointSource = 'days' | 'pages' | 'tests' | 'courses' | 'answers';

export const POINT_RULES: { key: PointSource; points: number; label: string; rule: string }[] = [
  { key: 'days', points: 10, label: 'Days learned', rule: 'Each day you learn' },
  { key: 'pages', points: 5, label: 'Pages and videos', rule: 'Each page or video you complete, up to 20 a day' },
  { key: 'tests', points: 15, label: 'Quizzes and assignments', rule: 'Each quiz, test or assignment you pass' },
  { key: 'courses', points: 100, label: 'Courses', rule: 'Each course you complete' },
  { key: 'answers', points: 20, label: 'Accepted answers', rule: 'Each answer of yours an instructor accepts' },
];

/** Opening a page completes it, so only this many pages a day earn points. */
export const PAGES_WITH_POINTS_A_DAY = 20;

export const pointsFor = (source: PointSource, count: number): number => count * (POINT_RULES.find((r) => r.key === source)?.points ?? 0);

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export interface Streak {
  /** Days in a row up to today, or up to yesterday while today can still continue it. */
  current: number;
  longest: number;
  learnedToday: boolean;
}

/** The streak from the days someone learned on (YYYY-MM-DD, in any order). */
export function streakOf(learnedDays: Iterable<string>, today: string): Streak {
  const days = [...new Set(learnedDays)].filter((d) => d <= today).sort();
  let longest = 0;
  let run = 0;
  let last = '';
  for (const day of days) {
    run = last && dayBefore(day) === last ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = day;
  }
  return { current: last === today || last === dayBefore(today) ? run : 0, longest, learnedToday: last === today };
}

export function streakMessage(s: Streak): string {
  if (s.current === 0) return s.longest > 0 ? 'Learn today to start a new streak.' : 'Learn today to start your first streak.';
  if (s.learnedToday) return 'Today counts. Come back tomorrow to keep it going.';
  return 'Learn today to keep it going.';
}

/** What badges are measured by. */
export type BadgeMetric = 'pages' | 'longestStreak' | 'tests' | 'perfect' | 'courses' | 'answers';
export type BadgeCounts = Record<BadgeMetric, number>;

export interface Badge {
  key: string;
  name: string;
  description: string;
  metric: BadgeMetric;
  target: number;
}

/** Every badge, in the order they are shown. Keys are stored: never change or reuse one. */
export const BADGES: readonly Badge[] = [
  { key: 'first-page', name: 'First steps', description: 'Complete your first page', metric: 'pages', target: 1 },
  { key: 'pages-100', name: 'Page turner', description: 'Complete 100 pages', metric: 'pages', target: 100 },
  { key: 'streak-3', name: 'Warming up', description: 'Learn 3 days in a row', metric: 'longestStreak', target: 3 },
  { key: 'streak-7', name: 'Full week', description: 'Learn 7 days in a row', metric: 'longestStreak', target: 7 },
  { key: 'streak-30', name: 'Unstoppable', description: 'Learn 30 days in a row', metric: 'longestStreak', target: 30 },
  { key: 'tests-10', name: 'Well tested', description: 'Pass 10 quizzes or assignments', metric: 'tests', target: 10 },
  { key: 'full-marks', name: 'Full marks', description: 'Score 100% in a quiz', metric: 'perfect', target: 1 },
  { key: 'course-1', name: 'Finisher', description: 'Complete a course', metric: 'courses', target: 1 },
  { key: 'course-5', name: 'High five', description: 'Complete 5 courses', metric: 'courses', target: 5 },
  { key: 'course-10', name: 'Scholar', description: 'Complete 10 courses', metric: 'courses', target: 10 },
  { key: 'answer-1', name: 'Helping hand', description: 'Have an answer accepted by an instructor', metric: 'answers', target: 1 },
  { key: 'answer-10', name: 'Mentor', description: 'Have 10 answers accepted by instructors', metric: 'answers', target: 10 },
];

export const badgesReached = (counts: BadgeCounts): Badge[] => BADGES.filter((b) => counts[b.metric] >= b.target);

/** The notification for badges just earned: one, however many there are. */
export function badgeText(earned: readonly Badge[]): { title: string; body: string } {
  if (earned.length === 1) return { title: `You earned a badge: ${earned[0]!.name}`, body: `${earned[0]!.description}: done. Well done!` };
  return { title: `You earned ${earned.length} badges`, body: `${earned.map((b) => b.name).join(', ')}. Well done!` };
}

export interface BadgeProgress {
  key: string;
  /** How far along they are, never more than the target. */
  have: number;
  earnedAt: string | null;
}

/** GET /api/learning/achievements */
export interface AchievementsView {
  points: number;
  weekPoints: number;
  sources: { key: PointSource; count: number; points: number }[];
  streak: Streak;
  /** In the order of BADGES. */
  badges: BadgeProgress[];
  onLeaderboard: boolean;
}

export const LEADERBOARD_SIZE = 20;

export interface LeaderboardRow {
  rank: number;
  /** First name and last initial. */
  name: string;
  points: number;
  you: boolean;
}

/** GET and PUT /api/learning/leaderboard: this week's points. Only those who joined are on it, and only they see it. */
export interface LeaderboardView {
  joined: boolean;
  weekStart: string;
  rows: LeaderboardRow[];
  /** The person's own place when it is below the rows shown. */
  you: LeaderboardRow | null;
}

/** Rank people by points, the same points sharing a place; those without points are left out. */
export function rankLeaderboard(people: readonly { id: string; name: string; points: number }[], me: string, size: number = LEADERBOARD_SIZE): Pick<LeaderboardView, 'rows' | 'you'> {
  const sorted = people.filter((p) => p.points > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  const all = sorted.map((p, i): LeaderboardRow => {
    if (i === 0 || p.points !== sorted[i - 1]!.points) rank = i + 1;
    return { rank, name: p.name, points: p.points, you: p.id === me };
  });
  const rows = all.slice(0, size);
  return { rows, you: rows.some((r) => r.you) ? null : (all.find((r) => r.you) ?? null) };
}
