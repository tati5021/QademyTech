import type { CertificateJob } from '@qademy/shared';

/**
 * Certificates (FR-CRT-001, FR-CRT-002) are issued by the API the moment a learner completes a course
 * (CertificatesService), which also queues the "certificate issued" email; their PDF is drawn when it is downloaded.
 * So this queue has no work today. It is kept for work that should not hold up a request, such as storing PDFs.
 */
export async function issueCertificate(job: CertificateJob): Promise<void> {
  console.log(`Certificate job for enrolment ${job.enrollmentId}: nothing to do (the API issues certificates)`);
}
