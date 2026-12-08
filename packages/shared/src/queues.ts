/** Background job queue names shared by the API (producer) and worker (consumer). */
export const QueueName = {
  VIDEO_TRANSCODE: 'video-transcode',
  EMAIL: 'email',
  CERTIFICATE: 'certificate',
  SEARCH_INDEX: 'search-index',
} as const;
export type QueueName = (typeof QueueName)[keyof typeof QueueName];

export interface VideoTranscodeJob {
  lectureId: string;
  sourceKey: string;
}

export interface EmailJob {
  to: string;
  template: string;
  data: Record<string, unknown>;
}

export interface CertificateJob {
  enrollmentId: string;
}

export interface SearchIndexJob {
  courseId: string;
  action: 'upsert' | 'delete';
}
