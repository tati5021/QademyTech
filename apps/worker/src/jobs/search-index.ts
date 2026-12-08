import type { SearchIndexJob } from '@qademy/shared';

/** Keep the Meilisearch course index in sync with published courses (FR-DSC-002, FR-DSC-003). */
export async function indexCourse(job: SearchIndexJob): Promise<void> {
  console.log(`TODO: ${job.action} course ${job.courseId} in the search index`);
}
