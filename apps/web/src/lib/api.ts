/** Minimal client for the Qademy API (NestJS, /api). */

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** Small fetch wrapper for the Qademy API. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json() as Promise<T>;
}

/** An error reply from the API, with its machine-readable code and (for password errors) the failed rules. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: { code?: string; message?: string | string[]; failed?: string[] } = {},
  ) {
    super(Array.isArray(body.message) ? body.message.join(' ') : (body.message ?? `Request failed (${status})`));
  }
}

/** POST JSON and return the parsed reply. Throws ApiError for 4xx/5xx, and a plain Error if the API can't be reached. */
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new Error("We couldn't reach Qademy. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/**
 * Send JSON or a form (for file uploads) with any method and return the parsed reply. Throws ApiError for 4xx/5xx,
 * and a plain Error if the API can't be reached.
 */
export async function apiSend<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new Error("We couldn't reach Qademy. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/**
 * PUT raw bytes (a piece of a video upload, FR-INS-003) and return the parsed reply. Throws ApiError for 4xx/5xx, and a
 * plain Error if the API can't be reached; `signal` cancels it.
 */
export async function apiPutBytes<T>(path: string, body: Blob, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body, credentials: 'include', signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new Error("We couldn't reach Qademy. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/** POST JSON and hand over each server-sent event as it arrives (the AI tutor's answer, FR-ADV-001); `signal` stops it. */
export async function apiEvents<T>(path: string, body: unknown, signal: AbortSignal, onEvent: (event: T) => void): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'include', signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error("We couldn't reach Qademy. Check your connection and try again.");
  }
  if (!res.ok || !res.body) throw new ApiError(res.status, await res.json().catch(() => ({})));
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const events = (rest + value).split('\n\n');
    rest = events.pop()!;
    for (const e of events) if (e.startsWith('data: ')) onEvent(JSON.parse(e.slice(6)) as T);
  }
}
