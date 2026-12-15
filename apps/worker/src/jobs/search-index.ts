import type { SearchIndexJob } from '@qademy/shared';

/**
 * Not used: the API keeps the Meilisearch course index in step with the published catalog itself, rebuilding it when
 * the catalog changes (apps/api/src/modules/catalog/course-search.ts, FR-DSC-002). Kept for indexing that may move here.
 */
export async function indexCourse(job: SearchIndexJob): Promise<void> {
  console.log(`TODO: ${job.action} course ${job.courseId} in the search index`);
}
