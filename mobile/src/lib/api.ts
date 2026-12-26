import { API } from './site';

/** An answer that is not what was asked for. `status` 0: no connection. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
  ) {
    super(message);
  }
}
export const noConnection = (err: unknown) => err instanceof ApiError && err.status === 0;

/** A request to Qademy's API as the person signed in. */
export async function request<T>(token: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      signal: stop.signal,
      credentials: 'omit', // the token says who it is, never a cookie left by a page
      headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    text = await res.text();
  } catch {
    throw new ApiError(0, null, 'Qademy can’t be reached. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  let value: { code?: string; message?: string } | null = null;
  try {
    value = text ? JSON.parse(text) : null;
  } catch {
    if (res.ok) throw new ApiError(res.status, null, 'Something went wrong. Please try again.');
  }
  if (!res.ok) throw new ApiError(res.status, value?.code ?? null, res.status < 500 && typeof value?.message === 'string' ? value.message : 'Something went wrong. Please try again.');
  return value as T;
}
