/** Certificates of completion, for a course (FR-CRT-001, FR-CRT-002) or a whole learning path (FR-CRT-004). */

/** A certificate's public code, e.g. 7K3M-9P2X-WT4R: three groups of four letters and digits, none that look alike. */
export const CERTIFICATE_CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
/** The letters and digits a code is made of (Crockford base 32: no I, L, O or U). */
export const CERTIFICATE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** What anyone can see of a certificate, at /certificates/<code> (GET /api/certificates/:code). */
export interface CertificateView {
  code: string;
  learnerName: string;
  /** The course's title, or the learning path's. */
  courseTitle: string;
  /** The course's address, or null when it is no longer in the catalog. */
  courseSlug: string | null;
  /** Empty for a learning path, whose courses may have several. */
  instructorName: string;
  /** Only on a learning path's certificate: its address, or null when it is no longer there, and its courses when it was earned. */
  path?: { slug: string | null; courses: string[] };
  issuedAt: string;
  /** True when the signed-in person earned it: only they get the LinkedIn buttons (FR-CRT-003). */
  mine: boolean;
  /** The LinkedIn links for its owner, or null for anyone else. */
  linkedIn: LinkedInLinks | null;
}

/** Sharing a certificate on LinkedIn (FR-CRT-003): no LinkedIn keys are needed, only these public links. */
export interface LinkedInLinks {
  /** Opens LinkedIn's "Add license or certification" form, filled in. */
  addToProfile: string;
  /** Opens LinkedIn's share box with the certificate's public page. */
  share: string;
}

/** The certificate's public page, from the site's address, such as https://qademy.tech. */
export const certificateUrl = (siteUrl: string, code: string) => `${siteUrl.replace(/\/$/, '')}/certificates/${encodeURIComponent(code)}`;

/**
 * The LinkedIn links for a certificate (FR-CRT-003). The profile form gets the course as the certification's name,
 * Qademy as the issuer, the month and year it was issued in India time, its ID and its public page; the share box gets
 * the public page, which LinkedIn previews from the page's Open Graph tags.
 */
export function linkedInLinks(cert: { code: string; courseTitle: string; issuedAt: string | Date }, siteUrl: string): LinkedInLinks {
  const url = certificateUrl(siteUrl, cert.code);
  const parts = new Intl.DateTimeFormat('en-IN', { year: 'numeric', month: 'numeric', timeZone: 'Asia/Kolkata' }).formatToParts(new Date(cert.issuedAt));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const profile = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: cert.courseTitle,
    organizationName: 'Qademy',
    issueYear: part('year'),
    issueMonth: String(Number(part('month'))),
    certUrl: url,
    certId: cert.code,
  });
  return {
    addToProfile: `https://www.linkedin.com/profile/add?${profile.toString()}`,
    share: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url }).toString()}`,
  };
}

/** The signed-in learner's certificates, newest first (GET /api/certificates/mine). */
export interface MyCertificate {
  code: string;
  courseTitle: string;
  /** Null for a learning path's certificate. */
  courseSlug: string | null;
  issuedAt: string;
}
