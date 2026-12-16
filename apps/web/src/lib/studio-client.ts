'use client';
/** Browser-side requests for the course builder and course review. */
import { ApiError } from './api';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** An API error reply that may list what is missing (submitting an unfinished course). */
export type StudioError = ApiError & { body: { problems?: string[] } };

/** Send JSON and return the parsed reply. Throws ApiError for 4xx/5xx, and a plain Error if the API can't be reached. */
export async function studioRequest<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new Error("We couldn't reach Qademy. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');
export const problemsOf = (err: unknown): string[] => (err instanceof ApiError ? ((err.body as { problems?: string[] }).problems ?? []) : []);
