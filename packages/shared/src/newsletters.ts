import { isSitePath, SITE_LIMITS } from './site-content';

/**
 * Newsletters (FR-NOT-005): emails with offers and news that super admins and support admins write at Admin ›
 * Newsletters and send to a chosen group of people. They only ever go to people who chose "Offers and news" (at
 * sign-up or in Account › Notifications), with a confirmed address and an account in use, and each has the one-click
 * unsubscribe link (FR-NOT-007). Opens and clicks are not tracked.
 */
export const NEWSLETTER_LIMITS = {
  newsletters: 500,
  subject: 120,
  body: 10_000,
  buttonLabel: SITE_LIMITS.buttonLabel,
  link: SITE_LIMITS.link,
  /** New, active and away are all counted over this many days. */
  days: 30,
} as const;

export const AUDIENCE_GROUPS = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'new', label: 'New: joined in the last 30 days' },
  { key: 'active', label: 'Active: learned in the last 30 days' },
  { key: 'away', label: 'Away: enrolled, but not learned for 30 days' },
  { key: 'not-enrolled', label: 'Not enrolled in any course yet' },
  { key: 'completed', label: 'Completed at least one course' },
  { key: 'subscribers', label: 'Subscribers' },
  { key: 'not-subscribed', label: 'Without a subscription' },
  { key: 'instructors', label: 'Instructors' },
] as const;
export type AudienceGroup = (typeof AUDIENCE_GROUPS)[number]['key'];

/** Who a newsletter is for: people who match all of it. */
export interface NewsletterAudience {
  group: AudienceGroup;
  /** Enrolled in a course of this category, or with it among their interests; null for any. */
  category: string | null;
  /** ISO country codes, of the country on the account; empty for all. */
  countries: string[];
}

export interface NewsletterInput {
  subject: string;
  /** Plain text: a blank line starts a paragraph, "## " a heading. */
  body: string;
  /** A button to a page of the site: both or neither. */
  buttonLabel: string;
  link: string;
  audience: NewsletterAudience;
}

/** STOPPED: stopped while it was being sent; those already sent stay sent. */
export type NewsletterStatus = 'DRAFT' | 'SENDING' | 'SENT' | 'STOPPED';

export interface Newsletter extends NewsletterInput {
  id: string;
  status: NewsletterStatus;
  /** The audience in words. */
  audienceText: string;
  /** How many people it is for, and how many of their emails have been handed over for sending. */
  recipients: number;
  queued: number;
  sentAt: string | null;
  updatedAt: string;
}

/** GET /api/admin/newsletters, and the reply to every change. */
export interface NewsletterBoard {
  newsletters: Newsletter[];
  categories: { slug: string; name: string }[];
}

export const NewsletterErrorCode = {
  INVALID: 'NEWSLETTER_INVALID',
  NOT_FOUND: 'NEWSLETTER_NOT_FOUND',
  LIMIT: 'NEWSLETTER_LIMIT',
  /** Only a draft can be changed, deleted or sent. */
  NOT_DRAFT: 'NEWSLETTER_NOT_DRAFT',
  NOT_SENDING: 'NEWSLETTER_NOT_SENDING',
  NOBODY: 'NEWSLETTER_NOBODY',
  UNKNOWN_CATEGORY: 'NEWSLETTER_UNKNOWN_CATEGORY',
} as const;

const line = (s: string) => s.replace(/\s+/g, ' ').trim();

export const cleanAudience = (a: NewsletterAudience): NewsletterAudience => ({ group: a.group, category: a.category || null, countries: [...new Set(a.countries)].sort() });

/** Spaces tidied, so what is checked is what is kept. */
export const cleanNewsletter = (n: NewsletterInput): NewsletterInput => ({
  subject: line(n.subject),
  body: n.body.replace(/\r\n?/g, '\n').trim(),
  buttonLabel: line(n.buttonLabel),
  link: n.link.trim(),
  audience: cleanAudience(n.audience),
});

/** Why a (cleaned) newsletter can't be saved, or null. */
export function newsletterProblem(n: NewsletterInput): string | null {
  const most = (what: string, max: number) => `The ${what} can have at most ${max.toLocaleString('en-IN')} characters.`;
  if (!n.subject) return 'Give the subject.';
  if (n.subject.length > NEWSLETTER_LIMITS.subject) return most('subject', NEWSLETTER_LIMITS.subject);
  if (!n.body) return 'Write the text.';
  if (n.body.length > NEWSLETTER_LIMITS.body) return most('text', NEWSLETTER_LIMITS.body);
  if (!n.buttonLabel !== !n.link) return 'Give both the button’s words and its link, or neither.';
  if (n.buttonLabel.length > NEWSLETTER_LIMITS.buttonLabel) return most('button’s words', NEWSLETTER_LIMITS.buttonLabel);
  if (n.link.length > NEWSLETTER_LIMITS.link) return most('button’s link', NEWSLETTER_LIMITS.link);
  if (n.link && !isSitePath(n.link)) return 'The link has to be a page on Qademy, starting with /, such as /courses.';
  return null;
}

/** An audience in words, given the names of its category and countries. */
export function audienceText(a: NewsletterAudience, category: string | null, country: (code: string) => string): string {
  const group = AUDIENCE_GROUPS.find((g) => g.key === a.group)?.label ?? a.group;
  return [group, a.category && `learning or interested in ${category ?? 'a category no longer here'}`, a.countries.length > 0 && `in ${a.countries.map(country).join(', ')}`].filter(Boolean).join('; ');
}
