const trimmed = (url: string | undefined, fallback: string) => (url || fallback).replace(/\/+$/, '');

export const SITE = trimmed(process.env.EXPO_PUBLIC_SITE_URL, 'http://localhost:3000');
export const API = trimmed(process.env.EXPO_PUBLIC_API_URL, 'http://localhost:4000/api');

/** A page of the site: '/learn/x' for its whole address or its path; null for anything else. */
export function sitePath(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^\/(?![/\\])/.test(url)) return url;
  return url === SITE ? '/' : url.startsWith(`${SITE}/`) ? url.slice(SITE.length) : null;
}
