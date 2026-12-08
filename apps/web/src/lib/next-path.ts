/** `?next=` handling for log-in and sign-up: only a path on this site is followed, never another site. */

/** The value if it is a path on this site (starts with one slash), otherwise null. */
export function safeNextPath(value: string | string[] | undefined | null): string | null {
  const next = Array.isArray(value) ? value[0] : value;
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : null;
}

/** Where to go after logging in or signing up (browser only): `?next=` if safe, otherwise My learning. */
export function afterAuthDestination(): string {
  return safeNextPath(new URLSearchParams(window.location.search).get('next')) ?? '/my-learning';
}

/** "?next=…" to carry the destination over to the other auth page, or "". */
export const nextQuery = (next: string | null) => (next ? `?next=${encodeURIComponent(next)}` : '');
