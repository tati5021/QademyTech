import { useSyncExternalStore } from 'react';
import { CONSENT_COOKIE, readConsent, type ConsentChoices } from '@qademy/shared';

/** The window gets this after the choices change. */
const CHANGED = 'qademy-consent';

const cookieValue = () => new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`).exec(document.cookie)?.[1] ?? '';
const subscribe = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
};

/** The choices kept on this device, in the browser; null before a choice, and while the page is first rendered. */
export function useConsent(): ConsentChoices | null {
  return readConsent(useSyncExternalStore(subscribe, cookieValue, () => ''));
}

/**
 * The affiliate link the visitor came by, while they haven't chosen yet. It is kept in memory only, and taken out of the
 * address so it isn't shared or bookmarked.
 */
let cameBy: string | undefined;
export function noteAffiliateLink() {
  const url = new URL(window.location.href);
  const ref = url.searchParams.get('ref');
  if (!ref) return;
  cameBy = ref;
  url.searchParams.delete('ref');
  window.history.replaceState(window.history.state, '', url);
}

/** Keep the choices. Throws an Error with words for the person when that fails. */
export async function saveConsent(choices: ConsentChoices) {
  const failed = 'We couldn’t save your choice. Check your connection and try again.';
  const res = await fetch('/cookies/choice', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...choices, ...(choices.partners && cameBy ? { ref: cameBy.slice(0, 40) } : {}) }),
  }).catch(() => null);
  if (!res?.ok) throw new Error(failed);
  cameBy = undefined;
  window.dispatchEvent(new Event(CHANGED));
}
