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

/** A file attached to an email, as base64. */
export interface EmailAttachment {
  filename: string;
  contentType: string;
  contentBase64: string;
}

export interface EmailJob {
  to: string;
  /** Files to attach, such as the invoice PDF (keep them small: they travel through the queue). */
  attachments?: EmailAttachment[];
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
