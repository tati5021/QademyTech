/**
 * The mobile app (NFR-014): what the API answers it with. It signs in through the site in the phone's browser, so every
 * way to sign in works there; keeps lectures to watch without a connection (FR-LRN-012); and gets push notifications
 * (FR-NOT-006).
 */

/** The address that hands a sign-in back to the app. */
export const APP_SCHEME = 'qademy://';
/** In the User-Agent of the pages the app shows. */
export const APP_USER_AGENT = 'QademyApp/';

export const APP_LIMITS = {
  /** A code the site gives the app works once, for this long. */
  codeSeconds: 120,
  /** How long a page shown inside the app stays signed in, in hours; the app asks again. */
  pageHours: 12,
  /** Downloads open without a connection for this many days after the app last checked the course is still open to the learner. */
  offlineDays: 30,
} as const;

/** A PKCE challenge or verifier: 43 to 128 letters, digits, - and _. */
export const APP_CHALLENGE = /^[\w-]{43,128}$/;
/** Where the site may send a sign-in back to: the app, or while developing the Expo Go app. */
export const isAppReturn = (url: string, development: boolean) => /^qademy:\/\/[\w/-]*$/.test(url) || (development && /^exps?:\/\/[\w.:/-]+$/.test(url));

/** An Expo push token, which stands for one installation of the app. */
export const PUSH_TOKEN = /^Expo(?:nent)?PushToken\[[\w-]{8,100}\]$/;

export type AppPageKind = 'text' | 'lab' | 'quiz' | 'assignment';

export interface AppPage {
  id: string;
  title: string;
  kind: AppPageKind;
  seconds: number;
  completed: boolean;
  /** Its video: kept on the phone with the page ("offline"), or on another site and watched online only; null without one. */
  video: 'offline' | 'online' | null;
  /** Whether the page can be kept for later: reading pages and videos can; quizzes, labs and assignments need a connection. */
  offline: boolean;
}

/** GET /api/app/courses/:slug: a course the learner is enrolled in, for the app's contents list. */
export interface AppCourse {
  slug: string;
  title: string;
  progressPct: number;
  resumePageId: string | null;
  modules: { title: string; lessons: { title: string; pages: AppPage[] }[] }[];
}

/** GET /api/app/courses/:slug/pages/:id: a page to keep on the phone, apart from its video file. */
export interface AppOfflinePage {
  id: string;
  title: string;
  /** Its text as HTML, with the course's own pictures in it. */
  html: string;
  captions: { lang: string; label: string; vtt: string }[];
}

/** GET /api/app/courses/:slug/pages/:id/video: the page's video as one file, made when first asked for. */
export type AppVideoFile = { status: 'preparing' } | { status: 'ready'; url: string; bytes: number; expiresInSeconds: number } | { status: 'failed' };
