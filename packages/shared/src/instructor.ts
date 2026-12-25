/**
 * Becoming an instructor (FR-INS-001): any learner with a verified email address applies by accepting the Instructor
 * Terms and adding payout details (an Indian bank account or a UPI ID). The bank details go to the payout provider
 * (RazorpayX), which returns a token; Qademy keeps only that token and a masked label, never the account number.
 */

import type { ShareRates } from './revenue-share';

/** The current Instructor Terms. Changing the terms means a new version, which instructors accept again. */
export const INSTRUCTOR_TERMS_VERSION = '2026-12-13';

/** The Instructor Terms, shown at /instructor/terms and summed up on the application form. */
export const INSTRUCTOR_TERMS: { heading: string; text: string }[] = [
  {
    heading: 'Your courses',
    text: 'You build your courses yourself and keep the rights to them. You confirm that you own, or have permission to use, everything in them: text, code, images, videos and data. Courses must be accurate, must not copy other people’s work, and must not include anything illegal, hateful or misleading.',
  },
  {
    heading: 'Review',
    text: 'Every course, and every change to a published course, is reviewed by Qademy before learners see it. Qademy may send a course back with a reason, decline it, or unpublish it later with a reason. Learners already enrolled keep a course that is unpublished.',
  },
  {
    heading: 'Licence to Qademy',
    text: 'You give Qademy a non-exclusive, worldwide licence to host, show, sell and promote your published courses, and to let enrolled learners use them for as long as Qademy runs the course.',
  },
  {
    heading: 'Prices and earnings',
    text: 'You choose a course’s price from Qademy’s price tiers, or make it free. Each sale is shared between you and Qademy by the revenue share in force when the sale is made; prices include GST, which Qademy collects and pays.',
  },
  {
    heading: 'Payouts',
    text: 'Qademy pays your earnings monthly to the bank account or UPI ID you give, once your balance reaches the minimum payout. Before your first payout, Qademy checks your identity and tax details, and may hold payouts while it does. Keep your payout details correct: Qademy is not responsible for payments made to details you gave.',
  },
  {
    heading: 'Conduct',
    text: 'Treat learners with respect, answer them honestly, and do not ask them to pay you outside Qademy. Qademy may suspend teaching, or the account, for a serious or repeated breach of these terms, with a reason.',
  },
  {
    heading: 'Changes',
    text: 'Qademy may change these terms. You will be asked to accept the new version before you change your courses or payout details again.',
  },
];

export const PAYOUT_METHODS = ['BANK', 'UPI'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export const PAYOUT_LIMITS = { holderMin: 2, holderMax: 120, accountMin: 9, accountMax: 18, upiMax: 255 } as const;

/** Indian Financial System Code: 4 letters (the bank), a 0, then 6 letters or digits (the branch). */
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
/** A UPI ID (virtual payment address): name@handle. */
export const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,254}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

/** What the application form sends (also used to change payout details). */
export interface InstructorApplication {
  acceptTerms: boolean;
  termsVersion: string;
  method: PayoutMethod;
  /** BANK: the name on the bank account. */
  holderName?: string;
  accountNumber?: string;
  confirmAccountNumber?: string;
  ifsc?: string;
  /** UPI: the UPI ID. */
  upiId?: string;
}

/** The payout details cleaned up, ready for the payout provider. */
export type PayoutDetails =
  | { method: 'BANK'; holderName: string; accountNumber: string; ifsc: string }
  | { method: 'UPI'; upiId: string };

const digitsOnly = (s: unknown) => String(s ?? '').replace(/[\s-]/g, '');
const tidy = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Check payout details: { details } when they are good, otherwise { problems }, each a sentence for the person.
 * Spaces and dashes in an account number are ignored, and the IFSC is upper-cased.
 */
export function payoutProblems(a: Partial<InstructorApplication>): { details: PayoutDetails; problems?: undefined } | { details?: undefined; problems: string[] } {
  const problems: string[] = [];
  if (a.method === 'BANK') {
    const holderName = tidy(a.holderName);
    const accountNumber = digitsOnly(a.accountNumber);
    const confirm = digitsOnly(a.confirmAccountNumber);
    const ifsc = tidy(a.ifsc).toUpperCase();
    if (holderName.length < PAYOUT_LIMITS.holderMin || holderName.length > PAYOUT_LIMITS.holderMax)
      problems.push(`Give the name on the bank account (${PAYOUT_LIMITS.holderMin} to ${PAYOUT_LIMITS.holderMax} characters).`);
    if (!/^\d+$/.test(accountNumber) || accountNumber.length < PAYOUT_LIMITS.accountMin || accountNumber.length > PAYOUT_LIMITS.accountMax)
      problems.push(`Give the bank account number: ${PAYOUT_LIMITS.accountMin} to ${PAYOUT_LIMITS.accountMax} digits.`);
    else if (confirm !== accountNumber) problems.push('The two account numbers don’t match. Type the account number again.');
    if (!IFSC.test(ifsc)) problems.push('Give the branch’s 11-character IFSC, such as HDFC0001234 (on a cheque or in your bank app).');
    return problems.length ? { problems } : { details: { method: 'BANK', holderName, accountNumber, ifsc } };
  }
  if (a.method === 'UPI') {
    const upiId = tidy(a.upiId);
    if (upiId.length > PAYOUT_LIMITS.upiMax || !UPI_ID.test(upiId)) problems.push('Give a UPI ID such as yourname@okhdfcbank.');
    return problems.length ? { problems } : { details: { method: 'UPI', upiId: upiId.toLowerCase() } };
  }
  return { problems: ['Choose how you want to be paid: a bank account or a UPI ID.'] };
}

/** Everything wrong with an application: the terms, then the payout details. */
export function applicationProblems(a: Partial<InstructorApplication>): string[] {
  const problems: string[] = [];
  if (a.acceptTerms !== true) problems.push('Accept the Instructor Terms to continue.');
  else if (a.termsVersion !== INSTRUCTOR_TERMS_VERSION) problems.push('The Instructor Terms have changed. Read the new version and accept it.');
  const payout = payoutProblems(a);
  if (payout.problems) problems.push(...payout.problems);
  return problems;
}

/** What the site shows for payout details, without the full number: "Bank account ••••6789 (HDFC0001234)", "UPI ID as•••@okhdfcbank". */
export function payoutLabel(d: PayoutDetails): string {
  if (d.method === 'BANK') return `Bank account ••••${d.accountNumber.slice(-4)} (${d.ifsc})`;
  const [name, handle] = d.upiId.split('@');
  return `UPI ID ${name.slice(0, 2)}•••@${handle}`;
}

/** The signed-in person's standing as an instructor (GET /api/instructor/status). */
export interface InstructorStatus {
  /** Has the instructor role (applied, or made an instructor by an admin). */
  instructor: boolean;
  /** In the affiliate program (FR-PAY-011), so they have payout details even if they don't teach. */
  affiliate: boolean;
  /** Can apply: a learner with a verified email address and no instructor role yet. */
  canApply: boolean;
  /** Why they can't apply, when they can't and aren't an instructor. */
  why: string | null;
  emailVerified: boolean;
  /** FR-PAY-007: their percentage of each kind of sale now; null for learners. */
  revenueShare: ShareRates | null;
  /** Their payout details; `termsAcceptedAt` is null for an affiliate who hasn't accepted the Instructor Terms. */
  profile: null | {
    termsVersion: string | null;
    termsAcceptedAt: string | null;
    /** Accepted the current version. */
    termsCurrent: boolean;
    payoutMethod: PayoutMethod | null;
    payoutLabel: string | null;
    payoutHolder: string | null;
    payoutUpdatedAt: string | null;
    verifiedAt: string | null;
    /** FR-ADM-009: where the identity and tax details stand; null before they are given. */
    verification: 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | null;
  };
}

export const InstructorErrorCode = {
  INVALID: 'INSTRUCTOR_INVALID',
  UNVERIFIED: 'INSTRUCTOR_EMAIL_UNVERIFIED',
  ALREADY: 'INSTRUCTOR_ALREADY',
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  PAYOUT_PROVIDER: 'PAYOUT_PROVIDER_ERROR',
} as const;
