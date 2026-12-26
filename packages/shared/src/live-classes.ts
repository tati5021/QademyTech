/**
 * Live classes and webinars (FR-ADV-004). An instructor schedules one for a published course: a class is for the
 * learners enrolled in it, a webinar for anyone with an account who takes a place. They meet in Zoom, where Qademy makes
 * the meeting and gets its recording, or at a meeting link of the instructor's own. The recording joins the course.
 */
import { isTimeZone } from './preferences';
import { videoEmbedUrl } from './lesson-markdown';
import { uploadedVideoId } from './video';

export const LIVE_LIMITS = {
  titleMin: 5,
  titleMax: 120,
  about: 2000,
  minutesMin: 15,
  minutesMax: 480,
  /** How far ahead one can be scheduled. */
  daysAhead: 365,
  /** Classes still to come in one course. */
  upcoming: 50,
  /** Learners can go in this long before it starts, and until this long after it should end. */
  openBefore: 10,
  openAfter: 30,
  /** A reminder goes out this long before. */
  remindBefore: 60,
} as const;

export type LiveClassKind = 'CLASS' | 'WEBINAR';
export type MeetingProvider = 'ZOOM' | 'LINK';
export type LiveClassState = 'UPCOMING' | 'OPEN' | 'ENDED' | 'CANCELED';

export interface LiveClassInput {
  kind: LiveClassKind;
  title: string;
  about: string;
  startsAt: string;
  minutes: number;
  provider: MeetingProvider;
  meetingUrl: string | null;
}
export type LiveClassField = keyof LiveClassInput;

/** A live class as learners see it; the meeting's address is given only when they go in. */
export interface LiveClassView {
  id: string;
  course: { slug: string; title: string };
  host: string;
  kind: LiveClassKind;
  title: string;
  about: string;
  startsAt: string;
  minutes: number;
  state: LiveClassState;
  /** They have a place: enrolled, or a place taken in a webinar. */
  mine: boolean;
  /** The recording's address, for VideoView; null when there is none, or they may not watch it. */
  recordingUrl: string | null;
}
/** The same for its instructor. */
export interface HostLiveClass extends LiveClassView {
  provider: MeetingProvider;
  meetingUrl: string | null;
  /** Places taken in a webinar, or learners enrolled now. */
  people: number;
  /** Its recording is on its way from Zoom, or is being processed. */
  recordingState: 'NONE' | 'PROCESSING' | 'READY' | 'FAILED';
}
/** GET /studio/live-classes */
export interface HostLiveClasses {
  /** Whether Qademy can make Zoom meetings. */
  zoom: boolean;
  courses: { slug: string; title: string }[];
  classes: HostLiveClass[];
}
/** GET /learning/courses/:slug/live-classes */
export interface CourseLiveClasses {
  course: { slug: string; title: string };
  enrolled: boolean;
  classes: LiveClassView[];
}

/** Bring a Zoom recording into the course. */
export interface LiveRecordingJob {
  liveClassId: string;
  videoId: string;
  downloadUrl: string;
  /** Zoom's key for the download, good for 24 hours. */
  token: string;
  sourcePath: string;
  outputDir: string;
  subtitlesDir: string;
}

const MEETING_HOSTS = /(^|\.)(zoom\.us|zoom\.com|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com)$/;
/** A meeting on a service people know, so a link from Qademy never leads just anywhere. */
export function isMeetingUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.port && MEETING_HOSTS.test(u.hostname) && u.pathname.length > 1;
  } catch {
    return false;
  }
}

/** A recording is a video uploaded to Qademy, or one on YouTube or Vimeo. */
export const isRecordingUrl = (value: unknown): value is string => typeof value === 'string' && value.length <= 500 && (!!uploadedVideoId(value) || !!videoEmbedUrl(value));

const text = (v: unknown) =>
  typeof v === 'string'
    ? v
        .replace(/\r\n?/g, '\n')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
        .trim()
    : '';

export function checkLiveClass(input: unknown, now = new Date()): { ok: true; value: LiveClassInput } | { ok: false; problems: Partial<Record<LiveClassField, string>> } {
  const v = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const L = LIVE_LIMITS;
  const problems: Partial<Record<LiveClassField, string>> = {};
  const title = text(v.title).replace(/\s+/g, ' ');
  const about = text(v.about);
  const at = typeof v.startsAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(v.startsAt) ? new Date(v.startsAt) : new Date(NaN);
  const minutes = typeof v.minutes === 'number' ? v.minutes : NaN;
  const provider: MeetingProvider = v.provider === 'ZOOM' ? 'ZOOM' : 'LINK';
  const meetingUrl = text(v.meetingUrl);
  if (v.kind !== 'CLASS' && v.kind !== 'WEBINAR') problems.kind = 'Choose who it is for.';
  if (title.length < L.titleMin || title.length > L.titleMax) problems.title = `Give it a title of ${L.titleMin} to ${L.titleMax} characters.`;
  if (about.length > L.about) problems.about = `Keep the description to ${L.about} characters.`;
  if (Number.isNaN(at.getTime())) problems.startsAt = 'Choose a date and time.';
  else if (at <= now) problems.startsAt = 'Choose a time that is still to come.';
  else if (at.getTime() > now.getTime() + L.daysAhead * 86_400_000) problems.startsAt = `Choose a date within ${L.daysAhead} days.`;
  if (!Number.isInteger(minutes) || minutes < L.minutesMin || minutes > L.minutesMax) problems.minutes = `It can last ${L.minutesMin} to ${L.minutesMax} minutes.`;
  if (provider === 'LINK' && !isMeetingUrl(meetingUrl)) problems.meetingUrl = 'Paste the full https:// link of a Zoom, Google Meet, Microsoft Teams or Webex meeting.';
  if (Object.keys(problems).length) return { ok: false, problems };
  return { ok: true, value: { kind: v.kind as LiveClassKind, title, about, startsAt: at.toISOString(), minutes, provider, meetingUrl: provider === 'LINK' ? meetingUrl : null } };
}

export function liveClassState(c: { startsAt: Date | string; minutes: number; canceledAt?: Date | string | null }, now = new Date()): LiveClassState {
  if (c.canceledAt) return 'CANCELED';
  const start = new Date(c.startsAt).getTime();
  if (now.getTime() < start - LIVE_LIMITS.openBefore * 60_000) return 'UPCOMING';
  return now.getTime() <= start + (c.minutes + LIVE_LIMITS.openAfter) * 60_000 ? 'OPEN' : 'ENDED';
}

/** What a date and time picker shows ("2027-01-05T18:30") for a moment in a time zone. */
export function pickerTime(at: Date | string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: isTimeZone(timeZone) ? timeZone : 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const p = (type: string) => parts.find((x) => x.type === type)!.value;
  return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}`;
}

/** The moment a picker's time means in a time zone, or null. A time that a clock change skips becomes the one after it. */
export function momentOf(picked: string, timeZone: string): string | null {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(picked)) return null;
  const wanted = Date.parse(`${picked}:00Z`);
  if (Number.isNaN(wanted)) return null;
  let at = wanted;
  for (let i = 0; i < 3; i++) at += wanted - Date.parse(`${pickerTime(new Date(at), timeZone)}:00Z`);
  return new Date(at).toISOString();
}
