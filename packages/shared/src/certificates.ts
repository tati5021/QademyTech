/** Certificates of completion (FR-CRT-001, FR-CRT-002). */

/** A certificate's public code, e.g. 7K3M-9P2X-WT4R: three groups of four letters and digits, none that look alike. */
export const CERTIFICATE_CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
/** The letters and digits a code is made of (Crockford base 32: no I, L, O or U). */
export const CERTIFICATE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** What anyone can see of a certificate, at /certificates/<code> (GET /api/certificates/:code). */
export interface CertificateView {
  code: string;
  learnerName: string;
  courseTitle: string;
  /** The course's address, or null when it is no longer in the catalog. */
  courseSlug: string | null;
  instructorName: string;
  issuedAt: string;
}

/** The signed-in learner's certificates, newest first (GET /api/certificates/mine). */
export interface MyCertificate {
  code: string;
  courseTitle: string;
  courseSlug: string;
  issuedAt: string;
}
