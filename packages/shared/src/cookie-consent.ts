/**
 * Cookie consent (NFR-005). Cookies Qademy needs, or that keep something the person asked for, are always on. The kinds
 * below stay off until the person allows them, and can be turned off again at any time under Cookie settings.
 */

/** Change it when a new kind is added or one changes its purpose: everyone is asked again. */
export const CONSENT_VERSION = 2;
/** Keeps the choice itself, as "v2" and the kinds allowed, such as "v2.partners.videos". Page scripts read it too. */
export const CONSENT_COOKIE = 'qademy_consent';
export const CONSENT_DAYS = 180;

export const OPTIONAL_COOKIES = ['partners', 'videos', 'statistics'] as const;
export type OptionalCookies = (typeof OPTIONAL_COOKIES)[number];
export type ConsentChoices = Record<OptionalCookies, boolean>;

export const OPTIONAL_COOKIE_INFO: Record<OptionalCookies, { label: string; text: string }> = {
  partners: {
    label: 'Partner links',
    text: 'When you come to Qademy from a partner’s link, remember it, so the partner earns a commission if you buy a course. It costs you nothing, and partners never see who you are.',
  },
  videos: {
    label: 'Videos from YouTube and Vimeo',
    text: 'Show these videos straight away. They come from YouTube or Vimeo, which then see your IP address and can keep information on your device. While this is off, you’re asked before each one loads.',
  },
  statistics: {
    label: 'Statistics',
    text: 'Count what you do on Qademy, such as signing up, enrolling, finishing a lecture and buying a course, so we can see what works and what doesn’t. It is counted under a code, without your name or email address.',
  },
};

/** The choices in the cookie; null when there are none yet, or they were made for another version. */
export function readConsent(value: string | null | undefined): ConsentChoices | null {
  const [version, ...allowed] = (value ?? '').split('.');
  if (version !== `v${CONSENT_VERSION}` || allowed.some((k) => !(OPTIONAL_COOKIES as readonly string[]).includes(k))) return null;
  return { partners: allowed.includes('partners'), videos: allowed.includes('videos'), statistics: allowed.includes('statistics') };
}

export const writeConsent = (c: ConsentChoices): string => [`v${CONSENT_VERSION}`, ...OPTIONAL_COOKIES.filter((k) => c[k])].join('.');

/** What Qademy keeps on a device, for the Cookie settings page. Add a row here with every new cookie. */
export const STORED_ON_DEVICE: { name: string; kind: 'necessary' | OptionalCookies; purpose: string; kept: string }[] = [
  { name: 'qademy_session', kind: 'necessary', purpose: 'Keeps you logged in.', kept: '30 days, or until you log out' },
  { name: 'qademy_two_step', kind: 'necessary', purpose: 'Carries a log-in from your password to the emailed code.', kept: '15 minutes' },
  { name: 'qademy_oauth, qademy_oauth_signup', kind: 'necessary', purpose: 'Protect signing in with Google, LinkedIn or GitHub.', kept: 'Under an hour' },
  { name: CONSENT_COOKIE, kind: 'necessary', purpose: 'Remembers what you chose on this page.', kept: `${CONSENT_DAYS} days` },
  { name: 'qademy-theme, qademy_currency, qademy_language, qademy_course_languages', kind: 'necessary', purpose: 'Keep the theme, currency, site language and course languages, when you choose them.', kept: 'A year' },
  { name: 'Browser storage (qademy:…)', kind: 'necessary', purpose: 'Keeps your place and settings in the course player, and your email address if you tick Remember me.', kept: 'Until you clear it' },
  { name: 'Razorpay', kind: 'necessary', purpose: 'Our payment partner can set its own cookies while you pay, to take the payment and prevent fraud.', kept: 'Set by Razorpay' },
  { name: 'qademy_ref', kind: 'partners', purpose: 'Remembers which partner’s link you followed last.', kept: 'Up to 90 days' },
  { name: 'YouTube, Vimeo', kind: 'videos', purpose: 'Can keep information to play their videos.', kept: 'Set by YouTube or Vimeo' },
  { name: '(nothing on your device)', kind: 'statistics', purpose: 'Qademy’s server sends what you do, under a code, to the statistics service we use.', kept: '—' },
];
