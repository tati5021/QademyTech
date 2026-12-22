/**
 * Notes and bookmarks (FR-LRN-009): a learner's own notes on the pages of a course they are enrolled in, each at a time
 * in the page's video when the page has one, and bookmarks of a moment (or of the page) with an optional label. Only
 * their author sees them. The API checks what is saved with checkNote; the Notes panel beside the player uses the same
 * rules before sending.
 */

export type NoteKind = 'NOTE' | 'BOOKMARK';

export const NOTE_LIMITS = {
  /** The most a note's text may hold. */
  body: 2000,
  /** The most a bookmark's label may hold. */
  label: 120,
  /** The most notes and bookmarks one learner keeps in one course. */
  perCourse: 1000,
  /** The latest time a note can be at: 24 hours into a video. */
  maxSeconds: 24 * 60 * 60,
} as const;

export const NoteErrorCode = {
  NOT_ENROLLED: 'NOTES_NOT_ENROLLED',
  EMPTY: 'NOTE_EMPTY',
  TOO_LONG: 'NOTE_TOO_LONG',
  BAD_TIME: 'NOTE_BAD_TIME',
  BAD_KIND: 'NOTE_BAD_KIND',
  FULL: 'NOTES_FULL',
  NOT_FOUND: 'NOTE_NOT_FOUND',
} as const;

export interface LectureNote {
  id: string;
  kind: NoteKind;
  /** The page of the course, as the player names it. */
  pageId: string;
  pageTitle: string;
  /** Where in the page's video, in seconds; null on a page without a video. */
  seconds: number | null;
  /** The note's text, or the bookmark's label ("" when it has none). */
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** A learner's notes in one course, in the course's order: page by page, then by time in the video. */
export interface CourseNotes {
  course: { slug: string; title: string };
  notes: LectureNote[];
  /** The course's page ids in order, to put a new note in its place. */
  pageOrder: string[];
}

export interface NoteInput {
  kind: NoteKind;
  seconds: number | null;
  body: string;
}

export type NoteCheck = { ok: true; value: NoteInput } | { ok: false; code: string; message: string };

/**
 * Checks a note or bookmark before it is saved: a note needs text, a bookmark's label is optional and short, and the
 * time is a whole number of seconds within 24 hours (rounded down), or none. Spaces around the text are dropped.
 */
export function checkNote(input: { kind?: unknown; seconds?: unknown; body?: unknown }): NoteCheck {
  const kind = input.kind ?? 'NOTE';
  if (kind !== 'NOTE' && kind !== 'BOOKMARK') return { ok: false, code: NoteErrorCode.BAD_KIND, message: 'Choose a note or a bookmark.' };
  let seconds: number | null = null;
  if (input.seconds !== null && input.seconds !== undefined) {
    if (typeof input.seconds !== 'number' || !Number.isFinite(input.seconds) || input.seconds < 0 || input.seconds > NOTE_LIMITS.maxSeconds)
      return { ok: false, code: NoteErrorCode.BAD_TIME, message: 'That time is not in the video.' };
    seconds = Math.floor(input.seconds);
  }
  if (input.body !== undefined && input.body !== null && typeof input.body !== 'string')
    return { ok: false, code: NoteErrorCode.EMPTY, message: 'Write your note.' };
  const body = (input.body ?? '').trim();
  if (kind === 'NOTE' && !body) return { ok: false, code: NoteErrorCode.EMPTY, message: 'Write your note.' };
  const max = kind === 'NOTE' ? NOTE_LIMITS.body : NOTE_LIMITS.label;
  if (body.length > max)
    return {
      ok: false,
      code: NoteErrorCode.TOO_LONG,
      message: kind === 'NOTE' ? `A note can be up to ${max.toLocaleString('en-IN')} characters.` : `A bookmark's label can be up to ${max} characters.`,
    };
  return { ok: true, value: { kind, seconds, body } };
}

/** A time in a video as the player shows it: 0:05, 3:24, 1:02:03. */
export function timestampLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Notes in the course's order: the pages in the order given, then by time (a page's own notes first), then oldest first. */
export function sortNotes<T extends Pick<LectureNote, 'pageId' | 'seconds' | 'createdAt'>>(notes: T[], pageOrder: string[]): T[] {
  const at = new Map(pageOrder.map((id, i) => [id, i]));
  const place = (n: T) => at.get(n.pageId) ?? Number.MAX_SAFE_INTEGER;
  return [...notes].sort(
    (a, b) => place(a) - place(b) || (a.seconds ?? -1) - (b.seconds ?? -1) || a.createdAt.localeCompare(b.createdAt),
  );
}

/** A learner's notes in a course as Markdown, to download: a heading per page, then each note with its time. */
export function notesMarkdown(courseTitle: string, notes: LectureNote[]): string {
  const lines = [`# Notes: ${courseTitle}`, ''];
  let page: string | null = null;
  for (const n of notes) {
    if (n.pageId !== page) {
      if (page !== null) lines.push('');
      page = n.pageId;
      lines.push(`## ${n.pageTitle}`, '');
    }
    const time = n.seconds === null ? '' : `[${timestampLabel(n.seconds)}] `;
    if (n.kind === 'BOOKMARK') lines.push(`- ${time}Bookmark${n.body ? `: ${n.body}` : ''}`);
    else {
      const [first, ...rest] = n.body.split(/\r?\n/);
      lines.push(`- ${time}${first}`, ...rest.map((l) => (l ? `  ${l}` : '')));
    }
  }
  if (!notes.length) lines.push('No notes yet.');
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}
