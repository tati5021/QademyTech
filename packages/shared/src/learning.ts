/** Enrolment, progress and the course player, shared by the API (learning module) and the web app. */

/** What the signed-in learner (or a guest) can do with one course. GET /api/learning/courses/:slug/state */
export interface CourseLearningState {
  slug: string;
  title: string;
  priceMinor: number;
  currency: string;
  /** False for a course taken out of the catalog: only learners already enrolled get here, and they keep learning. */
  published: boolean;
  signedIn: boolean;
  enrolled: boolean;
  /** Free courses can be enrolled in straight away; paid ones need payment, which is not built yet. */
  free: boolean;
  /** 0–100, from the pages completed. 0 when not enrolled. */
  progressPct: number;
  /** The page to open: the last one viewed, or the first page. */
  resumePageId: string | null;
  completedPageIds: string[];
  /** The learner's best recorded score (0–100) on each quiz or test page they have taken, by page id. */
  quizBest: Record<string, number>;
  /** Seconds into each opened page's video (0: from the start), and when that was last heard of, in ms (FR-LRN-002). */
  videoPositions: Record<string, { seconds: number; at: number }>;
  /** Pages anyone can open without enrolling (FR-DSC-005). */
  previewPageIds: string[];
  completedAt: string | null;
}

/** A course in My learning. GET /api/learning/my-courses */
export interface MyCourse {
  slug: string;
  title: string;
  /** False when the course was taken out of the catalog: the learner keeps it, but it has no catalog page. */
  published: boolean;
  subtitle: string | null;
  category: { slug: string; name: string } | null;
  progressPct: number;
  pagesTotal: number;
  pagesCompleted: number;
  /** Quiz and test pages not passed yet: the course completes (and earns its certificate) only when all are passed. */
  quizzesToPass: number;
  /** The page Continue opens, and its title. */
  resumePageId: string | null;
  resumePageTitle: string | null;
  enrolledAt: string;
  lastActiveAt: string | null;
  completedAt: string | null;
  /** The certificate of a completed course (its public code, FR-CRT-002); null until the course is completed. */
  certificateCode: string | null;
}

/** Reply to a progress report from the player. POST /api/learning/player/:slug/progress */
export interface ProgressReply {
  progressPct: number;
  pageCompleted: boolean;
  completedAt: string | null;
}

/** Messages the course player (inside its iframe) sends to the /learn page around it. */
export type PlayerMessage =
  | { type: 'qademy:page'; pageId: string; title: string }
  | { type: 'qademy:progress'; progressPct: number; completedAt: string | null };
