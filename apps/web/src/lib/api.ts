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
