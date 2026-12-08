import type { EmailJob } from '@qademy/shared';

/** Send a templated email (FR-NOT-001, FR-NOT-002, FR-NOT-004). */
export async function sendEmail(job: EmailJob): Promise<void> {
  console.log(`TODO: send "${job.template}" email to ${job.to}`);
}
