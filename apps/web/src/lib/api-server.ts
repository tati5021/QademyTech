import { headers } from 'next/headers';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/**
 * A request from the web server to the API, for the page being rendered; never cached. It passes on where the visitor
 * is, so the API's rate limits (NFR-003) count each visitor and not the web server that asks for all of them.
 */
export async function apiFetch(path: string, sent: Record<string, string> = {}): Promise<Response> {
  const from = (await headers()).get('x-forwarded-for');
  return fetch(`${API_URL}${path}`, { headers: { ...sent, ...(from ? { 'x-forwarded-for': from } : {}) }, cache: 'no-store' });
}
