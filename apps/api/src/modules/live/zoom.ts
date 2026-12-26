import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Zoom (FR-ADV-004): meetings made with a Server-to-Server OAuth app, and its webhook, which says when a recording is
 * ready. Settings: ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, ZOOM_WEBHOOK_SECRET, and ZOOM_HOSTS, the Zoom
 * users (emails) of the account who host, each one meeting at a time.
 */
const env = (name: string) => process.env[name]?.trim() ?? '';
export const zoomReady = () => !!(env('ZOOM_ACCOUNT_ID') && env('ZOOM_CLIENT_ID') && env('ZOOM_CLIENT_SECRET'));
export const zoomHosts = () => {
  const list = env('ZOOM_HOSTS').split(',').map((h) => h.trim()).filter(Boolean);
  return list.length ? list : ['me'];
};

/** Zoom refused; `status` is its answer. */
export class ZoomError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let token: { value: string; until: number } | null = null;
async function accessToken(): Promise<string> {
  if (token && token.until > Date.now()) return token.value;
  const base = env('ZOOM_OAUTH_URL') || 'https://zoom.us';
  const res = await fetch(`${base}/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(env('ZOOM_ACCOUNT_ID'))}`, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${env('ZOOM_CLIENT_ID')}:${env('ZOOM_CLIENT_SECRET')}`).toString('base64')}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; reason?: string };
  if (!res.ok || !body.access_token) throw new ZoomError(res.status, `Zoom sign-in failed: ${body.reason ?? res.status}`);
  token = { value: body.access_token, until: Date.now() + ((body.expires_in ?? 3600) - 120) * 1000 };
  return token.value;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${env('ZOOM_API_URL') || 'https://api.zoom.us/v2'}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) token = null;
  const text = await res.text();
  if (!res.ok) throw new ZoomError(res.status, `Zoom ${method} ${path.replace(/\/users\/[^/]+/, '/users/…')}: ${res.status} ${text.slice(0, 200)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export interface MeetingDetails {
  title: string;
  about: string;
  startsAt: Date;
  minutes: number;
}
const meeting = (d: MeetingDetails) => ({
  topic: d.title,
  type: 2, // at a set time
  start_time: d.startsAt.toISOString().replace(/\.\d+Z$/, 'Z'),
  duration: d.minutes,
  timezone: 'UTC',
  agenda: d.about.slice(0, 2000),
});

export async function createMeeting(host: string, details: MeetingDetails): Promise<{ id: string; joinUrl: string }> {
  const made = await call<{ id?: number | string; join_url?: string }>('POST', `/users/${encodeURIComponent(host)}/meetings`, {
    ...meeting(details),
    settings: { auto_recording: 'cloud', join_before_host: false, waiting_room: false, mute_upon_entry: true, participant_video: false, approval_type: 2 },
  });
  if (!made.id || !made.join_url) throw new ZoomError(502, 'Zoom made no meeting');
  return { id: String(made.id), joinUrl: made.join_url };
}
export const updateMeeting = (id: string, details: MeetingDetails) => call('PATCH', `/meetings/${encodeURIComponent(id)}`, meeting(details));
export const deleteMeeting = (id: string) => call('DELETE', `/meetings/${encodeURIComponent(id)}`);
/** Where the instructor starts it as the host: made fresh each time, as it signs them in to the meeting. */
export async function startAddress(id: string): Promise<string> {
  const { start_url } = await call<{ start_url?: string }>('GET', `/meetings/${encodeURIComponent(id)}`);
  if (!start_url) throw new ZoomError(502, 'Zoom gave no address to start the meeting');
  return start_url;
}

const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

/** x-zm-signature = "v0=" + HMAC-SHA256("v0:<timestamp>:<body>"); a message older than 5 minutes is refused. */
export function isZoomSignature(rawBody: Buffer, timestamp: string | undefined, signature: string | undefined, secret: string, now = Date.now()): boolean {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = Buffer.from(`v0=${hmac(secret, `v0:${timestamp}:${rawBody.toString('utf8')}`)}`);
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
/** Zoom's check that the address is ours. */
export const zoomChallenge = (plainToken: string, secret: string) => ({ plainToken, encryptedToken: hmac(secret, plainToken) });

export interface ZoomRecordingFile {
  file_type?: string;
  recording_type?: string;
  download_url?: string;
  file_size?: number;
  status?: string;
}
const VIEWS = ['shared_screen_with_speaker_view', 'shared_screen_with_gallery_view', 'shared_screen', 'active_speaker', 'speaker_view', 'gallery_view'];
/** The video to keep: the screen with the speaker if there is one; of several parts, the longest. */
export function pickRecording(files: unknown): (ZoomRecordingFile & { download_url: string }) | null {
  const rank = (f: ZoomRecordingFile) => (VIEWS.indexOf(f.recording_type ?? '') + VIEWS.length + 1) % (VIEWS.length + 1);
  const videos = (Array.isArray(files) ? (files as ZoomRecordingFile[]) : []).filter((f): f is ZoomRecordingFile & { download_url: string } => f?.file_type === 'MP4' && typeof f.download_url === 'string' && (!f.status || f.status === 'completed'));
  return videos.sort((a, b) => rank(a) - rank(b) || (b.file_size ?? 0) - (a.file_size ?? 0))[0] ?? null;
}
