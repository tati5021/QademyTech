/**
 * Instructor verification (FR-ADM-009): before their first payout, an instructor's identity and tax details are
 * checked. The instructor gives the name on their PAN card, the PAN (Permanent Account Number, needed for TDS on
 * payouts), a GSTIN if they have one, and a photo or PDF of the PAN card. The PAN is checked automatically against the
 * PAN register; then a finance or super admin compares the details with the card and approves them, or sends them back
 * with a reason. The card is deleted once they decide; the PAN is kept encrypted and shown masked.
 */
import { isSuperAdmin } from './admin-users';
import type { AdminRole, UserRole } from './roles';

/** Finance admins and super admins (and full admins) verify instructors, and keep the revenue share (FR-PAY-007). */
export const canVerifyInstructors = (roles: readonly UserRole[], adminRole: AdminRole | null) =>
  isSuperAdmin(roles, adminRole) || (roles.includes('ADMIN') && adminRole === 'FINANCE');

export const VERIFICATION_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  /** Why the details are sent back, or the note when approving despite a name mismatch or an unchecked PAN. */
  noteMin: 10,
  noteMax: 1000,
  /** The PAN card: a JPEG, PNG or PDF of at most 5 MB. */
  documentBytes: 5 * 1024 * 1024,
} as const;

/** The PAN card's file types, by their first bytes (the name and the browser's type are not trusted). */
export const VERIFICATION_DOCUMENT_TYPES = {
  'image/jpeg': { ext: 'jpg', magic: [0xff, 0xd8, 0xff] },
  'image/png': { ext: 'png', magic: [0x89, 0x50, 0x4e, 0x47] },
  'application/pdf': { ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
} as const;
export type VerificationDocumentType = keyof typeof VERIFICATION_DOCUMENT_TYPES;
export const VERIFICATION_DOCUMENT_ACCEPT = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf';

/** The file's real type from its first bytes, or null for anything else. */
export function documentTypeOf(bytes: Uint8Array): VerificationDocumentType | null {
  for (const [type, { magic }] of Object.entries(VERIFICATION_DOCUMENT_TYPES)) {
    if (magic.every((b, i) => bytes[i] === b)) return type as VerificationDocumentType;
  }
  return null;
}

/**
 * A PAN: five letters, four digits, a letter. The fourth letter is the holder's type: P person, C company, H Hindu
 * undivided family, F firm, A association of persons, T trust, B body of individuals, L local authority, J artificial
 * juridical person, G government.
 */
export const PAN = /^[A-Z]{3}[PCHFATBLJG][A-Z][0-9]{4}[A-Z]$/;

/** The PAN as typed, upper-cased, without spaces. */
export const normalizePan = (s: unknown) => String(s ?? '').replace(/\s+/g, '').toUpperCase();

/** What the site shows for a PAN: the letters, not the digits (ABCDE••••F). */
export const maskPan = (pan: string) => `${pan.slice(0, 5)}••••${pan.slice(9)}`;

/**
 * A GSTIN masked like the PAN inside it (characters 3 to 12): 29ABCPE••••F1Z5. Shown wherever the PAN is masked, since
 * the full GSTIN would give the PAN away.
 */
export const maskGstin = (gstin: string) => `${gstin.slice(0, 2)}${maskPan(gstin.slice(2, 12))}${gstin.slice(12)}`;

/** A GSTIN: a 2-digit state code, the PAN, the registration number, Z, and a check character. */
export const GSTIN = /^[0-3][0-9][A-Z]{3}[PCHFATBLJG][A-Z][0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The GSTIN's check character, worked out from its first 14 (the GST network's mod-36 rule). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = BASE36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return BASE36[(36 - (sum % 36)) % 36];
}

/** A GSTIN in the right form, with the right check character. */
export const isGstinValid = (g: string) => GSTIN.test(g) && gstinCheckChar(g.slice(0, 14)) === g[14];

/** What the instructor sends (with the PAN card as a file). */
export interface VerificationForm {
  legalName?: string;
  pan?: string;
  gstin?: string;
}

/** The details cleaned up: the name's spaces tidied, the PAN and GSTIN upper-cased; no GSTIN is null. */
export interface VerificationDetails {
  legalName: string;
  pan: string;
  gstin: string | null;
}

/** Check the details: { details } when they are good, otherwise { problems }, each a sentence for the person. */
export function verificationProblems(form: VerificationForm): { details: VerificationDetails; problems?: undefined } | { details?: undefined; problems: string[] } {
  const problems: string[] = [];
  const legalName = String(form.legalName ?? '').replace(/\s+/g, ' ').trim();
  const pan = normalizePan(form.pan);
  const gstin = normalizePan(form.gstin) || null;
  if (legalName.length < VERIFICATION_LIMITS.nameMin || legalName.length > VERIFICATION_LIMITS.nameMax || !/\p{L}/u.test(legalName))
    problems.push(`Give your name exactly as it is on your PAN card (${VERIFICATION_LIMITS.nameMin} to ${VERIFICATION_LIMITS.nameMax} characters).`);
  if (!PAN.test(pan)) problems.push('Give your 10-character PAN, such as ABCPE1234F: five letters, four digits and a letter.');
  if (gstin) {
    if (!GSTIN.test(gstin)) problems.push('A GSTIN has 15 characters, such as 27ABCPE1234F1Z5. Leave it empty if you are not registered for GST.');
    else if (gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) problems.push('This GSTIN’s last character doesn’t match the rest. Check it on your GST registration certificate.');
    else if (PAN.test(pan) && gstin.slice(2, 12) !== pan) problems.push('This GSTIN belongs to another PAN: characters 3 to 12 of a GSTIN are the PAN it is registered to.');
  }
  return problems.length ? { problems } : { details: { legalName, pan, gstin } };
}

export const VERIFICATION_STATUSES = ['IN_REVIEW', 'VERIFIED', 'REJECTED'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export type PanCheckResult = 'MATCH' | 'MISMATCH' | 'NOT_FOUND' | 'UNCHECKED';

export const VERIFICATION_STATUS_LABEL: Record<VerificationStatus, string> = {
  IN_REVIEW: 'Waiting for review',
  VERIFIED: 'Verified',
  REJECTED: 'Sent back',
};

/** What the PAN check found, for the reviewer. */
export const PAN_CHECK_LABEL: Record<PanCheckResult, string> = {
  MATCH: 'PAN registered to this name',
  MISMATCH: 'PAN registered to another name',
  NOT_FOUND: 'PAN not found in the register',
  UNCHECKED: 'PAN not checked (the check was unavailable)',
};

/**
 * May the reviewer approve these details? Never a PAN the register doesn't know; a name mismatch or an unchecked
 * PAN only with a note saying why the details are right.
 */
export function approvalProblem(panCheck: PanCheckResult, note: string | null | undefined): string | null {
  if (panCheck === 'NOT_FOUND') return 'This PAN is not in the PAN register, so it can’t be approved. Send it back to the instructor.';
  const n = (note ?? '').trim();
  if ((panCheck === 'MISMATCH' || panCheck === 'UNCHECKED') && n.length < VERIFICATION_LIMITS.noteMin)
    return panCheck === 'MISMATCH'
      ? 'The PAN is registered to another name. To approve it anyway, write a note saying why the details are right.'
      : 'The PAN could not be checked. To approve it, write a note saying how you checked it.';
  return null;
}

/** The instructor's own verification (GET /api/instructor/verification): null before they give their details. */
export interface MyVerification {
  status: VerificationStatus;
  legalName: string;
  pan: string; // masked
  gstin: string | null; // masked
  submittedAt: string;
  decidedAt: string | null;
  /** Why it was sent back (REJECTED). */
  reason: string | null;
}

/** A row on the reviewer's list (GET /api/admin/verifications). */
export interface VerificationSummary {
  userId: string;
  name: string;
  email: string;
  legalName: string;
  pan: string; // masked
  status: VerificationStatus;
  panCheck: PanCheckResult;
  /** Another account gave the same PAN. */
  panUsedElsewhere: boolean;
  submittedAt: string;
  decidedAt: string | null;
}

/** One instructor's details for the reviewer (GET /api/admin/verifications/:userId), the PAN in full. */
export interface VerificationDetail extends VerificationSummary {
  panFull: string;
  gstin: string | null;
  panCheckName: string | null;
  panCheckedAt: string | null;
  /** The PAN card's type while it is kept (until the decision), otherwise null. */
  documentType: VerificationDocumentType | null;
  decidedBy: string | null;
  decisionNote: string | null;
  /** The other accounts that gave the same PAN. */
  samePan: { userId: string; name: string; email: string }[];
}

export const VerificationErrorCode = {
  INVALID: 'BAD_VERIFICATION',
  NOT_INSTRUCTOR: 'NOT_INSTRUCTOR',
  DOCUMENT: 'BAD_DOCUMENT',
  ALREADY_VERIFIED: 'ALREADY_VERIFIED',
  NOT_FOUND: 'NO_VERIFICATION',
  NOT_WAITING: 'NOT_WAITING',
  CANNOT_APPROVE: 'CANNOT_APPROVE',
  NOTE: 'BAD_NOTE',
} as const;
