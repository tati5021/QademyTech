import { cookies } from 'next/headers';
import { CONSENT_COOKIE, readConsent } from '@qademy/shared';
import { BannerPanel } from './banner-panel';

/** Asks about optional cookies until the visitor chooses (NFR-005). Nothing optional is set or loaded before that. */
export async function CookieBanner() {
  return readConsent((await cookies()).get(CONSENT_COOKIE)?.value) ? null : <BannerPanel />;
}
