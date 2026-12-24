/**
 * Courses bought as a gift (FR-PAY-010): the buyer pays for one course and gives an email address; Qademy emails a
 * private link there, and whoever opens it, with any account, gets the course for good. Until then the buyer can change
 * the address or have it sent again.
 */

export const GIFT_LIMITS = {
  name: 80,
  message: 300,
  email: 254,
  /** Emails per gift in all, so a gift can't be used to send mail to many people. */
  sends: 5,
} as const;

export const GiftErrorCode = {
  INVALID: 'GIFT_INVALID',
  /** The link is wrong, or a newer one was sent. */
  NOT_FOUND: 'GIFT_NOT_FOUND',
  CLAIMED: 'GIFT_CLAIMED',
  TOO_MANY: 'GIFT_SENT_TOO_OFTEN',
  /** The person who opened the link already has the course. */
  HAVE_IT: 'GIFT_COURSE_OWNED',
} as const;

/** A full email address, like name@example.com. */
export const isEmailAddress = (s: string) => s.length <= GIFT_LIMITS.email && /^[^\s@<>"',;:]+@[^\s@<>"',;:.]+(\.[^\s@<>"',;:.]+)+$/.test(s);

/** Who a gift is for. */
export interface GiftTo {
  email: string;
  name: string | null;
  message: string | null;
}

/** Tidy what the buyer typed: one-line email and name, and a message without spaces around it. */
export function giftTo(input: { email?: unknown; name?: unknown; message?: unknown }): GiftTo {
  const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const message = typeof input.message === 'string' ? input.message.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
  return { email: line(input.email).toLowerCase(), name: line(input.name) || null, message: message || null };
}

/** What is wrong with who a gift is for, by field; empty when it can be sent. */
export function giftProblems(to: GiftTo, buyerEmail: string): Partial<Record<keyof GiftTo, string>> {
  const problems: Partial<Record<keyof GiftTo, string>> = {};
  if (!to.email) problems.email = 'Enter the email address to send the gift to.';
  else if (!isEmailAddress(to.email)) problems.email = 'Enter a full email address, like name@example.com.';
  else if (to.email === buyerEmail.trim().toLowerCase()) problems.email = 'That is your own address. To take the course yourself, buy it on its page.';
  if (to.name && to.name.length > GIFT_LIMITS.name) problems.name = `Use at most ${GIFT_LIMITS.name} characters for the name.`;
  if (to.message && to.message.length > GIFT_LIMITS.message) problems.message = `Use at most ${GIFT_LIMITS.message} characters for the message.`;
  // The message goes to someone who may not know Qademy, so it can't carry them elsewhere.
  else if (to.message && /https?:|www\./i.test(to.message)) problems.message = 'Leave links out of the message.';
  return problems;
}

/** One gift in GET /api/gifts: those the person bought, newest first. */
export interface SentGift {
  id: string;
  course: { slug: string; title: string };
  /** Null once the person it was for deleted their account. */
  to: GiftTo | null;
  boughtAt: string;
  sentAt: string | null;
  claimedAt: string | null;
  /** How many more times it can be sent; 0 once it was accepted. */
  sendsLeft: number;
}

/** GET /api/gifts/open/:token: what the person with the link sees. */
export interface GiftView {
  from: string;
  message: string | null;
  course: { slug: string; title: string; subtitle: string | null };
  state: 'open' | 'claimed';
  signedIn: boolean;
  /** The signed-in person accepted it, or already had the course. */
  mine: boolean;
  owned: boolean;
}

/** POST /api/gifts/open/:token: accepted. */
export interface GiftAccepted {
  slug: string;
}
