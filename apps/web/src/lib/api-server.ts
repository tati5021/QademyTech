import { cookies, headers } from 'next/headers';
import { countryHeaders, SITE_LANGUAGE_COOKIE } from '@qademy/shared';

const API_URL = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/**
 * A request from the web server to the API, for the page being rendered; never cached. It passes on where the visitor
 * is, so the API's rate limits (NFR-003) count each visitor and not the web server that asks for all of them, and the country
 * the content network gives, so prices are those of where the visitor is (FR-PAY-013).
 */
export async function apiFetch(path: string, sent: Record<string, string> = {}): Promise<Response> {
  const h = await headers();
  // The language of the page, so courses come with their title in it (FR-ADV-008).
  const language = (await cookies()).get(SITE_LANGUAGE_COOKIE)?.value;
  const cookie = [sent.cookie, language && `${SITE_LANGUAGE_COOKIE}=${encodeURIComponent(language)}`].filter(Boolean).join('; ');
  const passedOn = ['x-forwarded-for', ...countryHeaders()].flatMap((name) => (h.get(name) ? [[name, h.get(name)!] as const] : []));
  return fetch(`${API_URL}${path}`, { headers: { ...sent, ...(cookie ? { cookie } : {}), ...Object.fromEntries(passedOn) }, cache: 'no-store' });
}
