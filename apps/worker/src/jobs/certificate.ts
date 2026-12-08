import type { CertificateJob } from '@qademy/shared';

/** Render the certificate PDF and store it (FR-CRT-001, FR-CRT-002). */
export async function issueCertificate(job: CertificateJob): Promise<void> {
  console.log(`TODO: issue certificate for enrollment ${job.enrollmentId}`);
}
