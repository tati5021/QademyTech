/** Enrolment, progress and the course player, shared by the API (learning module) and the web app. */

/** What the signed-in learner (or a guest) can do with one course. GET /api/learning/courses/:slug/state */
export interface CourseLearningState {
  slug: string;
  title: string;
  priceMinor: number;
  /** The price during a sale (FR-ADM-007), or null. */
  salePriceMinor: number | null;
  currency: string;
  /** False for a course taken out of the catalog: only learners already enrolled get here, and they keep learning. */
  published: boolean;
  signedIn: boolean;
  enrolled: boolean;
  /** Free courses can be enrolled in straight away; paid ones need payment, which is not built yet. */
  free: boolean;
  /**
   * Subscriptions (FR-PAY-008, FR-INS-012): whether this learner could open the course with one (theirs, or one on sale),
   * whether their subscription is running, whether they have the course through it, and whether they had it through one
   * that has ended (their progress is kept for when they subscribe again or buy the course).
   */
  subscription: { included: boolean; active: boolean; using: boolean; ended: boolean };
  /** 0–100, from the pages completed. 0 when not enrolled. */
  progressPct: number;
  /** The page to open: the last one viewed, or the first page. */
  resumePageId: string | null;
  completedPageIds: string[];
  /** The learner's best recorded score (0–100) on each quiz or test page they have taken, by page id. */
  quizBest: Record<string, number>;
  /** Seconds into each opened page's video (0: from the start), and when that was last heard of, in ms (FR-LRN-002). */
  videoPositions: Record<string, { seconds: number; at: number }>;
  /** Each page's length in seconds, estimated as on the course page (FR-LRN-004). */
  durations: Record<string, number>;
  /** Pages with a video: they complete at 90% watched, or when the learner says so, not when opened (FR-LRN-003). */
  videoPageIds: string[];
  /** The parts watched so far of the video on each page that is not complete yet. */
  watched: Record<string, WatchedVideo>;
  /** Pages anyone can open without enrolling (FR-DSC-005). */
  previewPageIds: string[];
  /** Assignment pages (FR-LRN-008): complete once the work handed in passes, not when opened. */
  assignmentPageIds: string[];
  completedAt: string | null;
}

/** A course in My learning. GET /api/learning/my-courses */
export interface MyCourse {
  slug: string;
  title: string;
  /** False when the course was taken out of the catalog: the learner keeps it, but it has no catalog page. */
  published: boolean;
  subtitle: string | null;
  thumbnailUrl: string | null;
  category: { slug: string; name: string } | null;
  progressPct: number;
  pagesTotal: number;
  pagesCompleted: number;
  /** Quiz and test pages not passed yet: the course completes (and earns its certificate) only when all are passed. */
  quizzesToPass: number;
  /** Pages with a video that are not complete yet: not watched to 90%, nor marked complete (FR-LRN-003). */
  videosToWatch: number;
  /** Labs with checks that have not all passed yet (FR-LRN-011). */
  labsToSolve: number;
  /** The page Continue opens, and its title. */
  resumePageId: string | null;
  resumePageTitle: string | null;
  enrolledAt: string;
  lastActiveAt: string | null;
  completedAt: string | null;
  /** The certificate of a completed course (its public code, FR-CRT-002); null until the course is completed. */
  certificateCode: string | null;
  /** How they have it (FR-PAY-008): their own, through their subscription, or closed because that ended. */
  access: 'own' | 'subscription' | 'ended';
  /** When the learner archived it (FR-DSH-005): it shows under Archived in My learning; null when it doesn't. */
  archivedAt: string | null;
}

/** POST and DELETE /api/learning/courses/:slug/archive (FR-DSH-005): whether the course is archived now. */
export interface ArchiveState {
  archived: boolean;
  /** How many of the learner's courses are archived now. */
  archivedCount: number;
}

/** Reply to a progress report from the player. POST /api/learning/player/:slug/progress and …/position */
export interface ProgressReply {
  progressPct: number;
  pageCompleted: boolean;
  completedAt: string | null;
}

/** A part of a video that was played, from one second to another. */
export type WatchedPart = [from: number, to: number];

/** What a learner has watched of a page's video; `video` is its address, so a replaced video starts from nothing. */
export interface WatchedVideo {
  video: string;
  parts: WatchedPart[];
}

/** Most separate parts kept for one video; the shortest are dropped beyond it. */
export const WATCHED_PARTS_MAX = 500;

/** The parts in order, with those that overlap or touch (within half a second) joined. */
export function joinWatched(parts: WatchedPart[]): WatchedPart[] {
  const out: WatchedPart[] = [];
  for (const [from, to] of [...parts].filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && from <= last[1] + 0.5) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  if (out.length <= WATCHED_PARTS_MAX) return out;
  const longest = new Set([...out].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, WATCHED_PARTS_MAX));
  return out.filter((p) => longest.has(p));
}

/** How much of a video `duration` seconds long has been watched, 0 to 1. Watching a part twice counts once. */
export function watchedShare(parts: WatchedPart[], duration: number): number {
  if (!(duration > 0)) return 0;
  const seconds = joinWatched(parts).reduce((n, [from, to]) => n + Math.max(0, Math.min(to, duration) - Math.max(from, 0)), 0);
  return Math.min(1, seconds / duration);
}

/** Messages the course player (inside its iframe) sends to the /learn page around it. */
export type PlayerMessage =
  | { type: 'qademy:page'; pageId: string; title: string }
  | { type: 'qademy:progress'; progressPct: number; completedAt: string | null }
  /** The video on the page (FR-LRN-009): where it is, about once a second while it plays and when it stops or jumps. */
  | { type: 'qademy:video'; pageId: string; seconds: number; duration: number; playing: boolean }
  /** The captions files of the video on the page (FR-LRN-010), for its transcript: sent when the video is set up. */
  | { type: 'qademy:captions'; pageId: string; tracks: { lang: string; label: string; url: string }[] };

/** Messages the /learn page sends to the course player in its iframe (FR-LRN-009, the Notes panel). */
export type HostMessage =
  /** Open the page (when another is shown) and put its video at this time. */
  | { type: 'qademy:seek'; pageId: string; seconds: number }
  /** Pause the video on the page, while the learner writes a note. */
  | { type: 'qademy:pause' }
  /** The page is listening (it may start after the player has loaded): the player says again what the page's video has. */
  | { type: 'qademy:hello' };
