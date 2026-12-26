/** How Qademy is doing (NFR-016): what is measured, and what somebody has to be told about. */

/** Upper edges, in ms, of the groups that answer times are counted in; one more group holds everything slower. */
export const TIME_BOUNDS = [25, 50, 100, 200, 300, 500, 1000, 2000, 5000];
export interface RequestTotals {
  requests: number;
  /** Answered with a 5xx. */
  faults: number;
  /** How many took up to each of TIME_BOUNDS, and longer. */
  times: number[];
}
export const noRequests = (): RequestTotals => ({ requests: 0, faults: 0, times: Array<number>(TIME_BOUNDS.length + 1).fill(0) });

/** `ms` is null for an answer whose time says nothing, such as a video or a tutor's answer as it is written. */
export function countRequest(t: RequestTotals, status: number, ms: number | null): void {
  t.requests++;
  if (status >= 500) t.faults++;
  if (ms !== null) t.times[timeGroup(ms)]++;
}
export const timeGroup = (ms: number) => {
  const i = TIME_BOUNDS.findIndex((b) => ms <= b);
  return i < 0 ? TIME_BOUNDS.length : i;
};
export function addTotals(all: RequestTotals[]): RequestTotals {
  const sum = noRequests();
  for (const t of all) {
    sum.requests += t.requests;
    sum.faults += t.faults;
    t.times.forEach((n, i) => (sum.times[i] += n));
  }
  return sum;
}
/** `share` (0.95) of the answers took no longer than this many ms; Infinity: than the last bound; null: none were timed. */
export function timeOf(t: RequestTotals, share: number): number | null {
  const all = t.times.reduce((a, b) => a + b, 0);
  if (!all) return null;
  let n = 0;
  for (let i = 0; i < t.times.length; i++) if ((n += t.times[i]) >= all * share) return TIME_BOUNDS[i] ?? Infinity;
  return Infinity;
}

export type PartName = 'database' | 'redis' | 'search' | 'worker';
export const PART_LABELS: Record<PartName, string> = { database: 'Database', redis: 'Redis', search: 'Search', worker: 'Background worker' };
/** off: not set up here. */
export type PartState = 'up' | 'down' | 'off';
export interface QueueState {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  /** How long the job that has waited longest has done so. */
  waitedMs: number;
}
export interface Traffic {
  requests: number;
  faults: number;
  /** Half, and 95%, of the answers took no longer than this many ms; null when none were timed, -1 for over 5 seconds. */
  half: number | null;
  most: number | null;
}
export interface Problem {
  /** Stays the same while the problem lasts. */
  key: string;
  text: string;
}
export interface SystemStatus {
  checkedAt: string;
  parts: { name: PartName; state: PartState; ms: number | null }[];
  queues: QueueState[];
  lastFive: Traffic;
  lastHour: Traffic;
  backup: { watched: boolean; madeAt: string | null };
  problems: Problem[];
}
/** What anyone may see: whether all is well. The rest needs HEALTH_TOKEN, or a super admin. */
export interface PublicHealth {
  status: 'ok' | 'problems';
  problems?: Problem[];
}

export const traffic = (t: RequestTotals): Traffic => {
  const ms = (share: number) => {
    const v = timeOf(t, share);
    return v === Infinity ? -1 : v;
  };
  return { requests: t.requests, faults: t.faults, half: ms(0.5), most: ms(0.95) };
};

export const HEALTH_LIMITS = {
  /** Jobs should start within this time; making videos and captions takes long, so theirs may wait longer. */
  waitMs: 15 * 60_000,
  slowWaitMs: 2 * 60 * 60_000,
  /** In five minutes: at least this many faults, and more than this share of the requests. */
  faults: 10,
  faultShare: 0.05,
  /** 95% of answers within this, once enough were timed to say so. */
  slowMs: 2000,
  slowRequests: 50,
  /** A backup is made once a day. */
  backupMs: 26 * 60 * 60_000,
};
const SLOW_QUEUES = ['video-transcode', 'video-captions', 'video-offline', 'live-recording', 'study-aids'];
const minutes = (ms: number) => (ms >= 7_200_000 ? `${Math.floor(ms / 3_600_000)} hours` : `${Math.floor(ms / 60_000)} minutes`);

/** What somebody has to look at. */
export function systemProblems(s: Omit<SystemStatus, 'problems'>, now = Date.now()): Problem[] {
  const problems: Problem[] = s.parts.filter((p) => p.state === 'down').map((p) => ({ key: `down:${p.name}`, text: `${PART_LABELS[p.name]} doesn’t answer.` }));
  for (const q of s.queues) {
    if (q.waitedMs > (SLOW_QUEUES.includes(q.name) ? HEALTH_LIMITS.slowWaitMs : HEALTH_LIMITS.waitMs)) problems.push({ key: `waiting:${q.name}`, text: `Jobs in “${q.name}” have waited ${minutes(q.waitedMs)}; ${q.waiting} are waiting.` });
  }
  const { requests, faults, most } = s.lastFive;
  if (faults >= HEALTH_LIMITS.faults && faults / requests > HEALTH_LIMITS.faultShare) problems.push({ key: 'faults', text: `${faults} of ${requests} requests failed in the last five minutes.` });
  if (requests >= HEALTH_LIMITS.slowRequests && most !== null && (most < 0 || most > HEALTH_LIMITS.slowMs)) problems.push({ key: 'slow', text: `The API is slow: one request in 20 takes over ${HEALTH_LIMITS.slowMs / 1000} seconds.` });
  if (s.backup.watched && !(s.backup.madeAt && now - Date.parse(s.backup.madeAt) < HEALTH_LIMITS.backupMs)) {
    problems.push({ key: 'backup', text: s.backup.madeAt ? `The newest backup is ${minutes(now - Date.parse(s.backup.madeAt))} old.` : 'There is no backup.' });
  }
  return problems;
}

/** Redis keys shared by the API and the worker. */
export const WORKER_SEEN_KEY = 'qademy:worker:seen';
export const WORKER_SEEN_MS = 30_000;
