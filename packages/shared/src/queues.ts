/** Background job queue names shared by the API (producer) and worker (consumer). */
export const QueueName = {
  VIDEO_TRANSCODE: 'video-transcode',
  EMAIL: 'email',
  CERTIFICATE: 'certificate',
  SEARCH_INDEX: 'search-index',
  /** Daily clean-ups the worker schedules itself, such as deleting old read notifications (FR-NOT-003). */
  HOUSEKEEPING: 'housekeeping',
} as const;
export type QueueName = (typeof QueueName)[keyof typeof QueueName];

/** Transcode an uploaded video (FR-INS-003). Paths are absolute, as the API wrote them, so the worker needs no setting. */
export interface VideoTranscodeJob {
  /** The VideoAsset row to report progress and the result on. */
  videoId: string;
  /** The uploaded file. */
  sourcePath: string;
  /** The folder to write the HLS stream into (master.m3u8, one playlist per quality, and their segments). */
  outputDir: string;
}

/** A file attached to an email, as base64. */
export interface EmailAttachment {
  filename: string;
  contentType: string;
  contentBase64: string;
}

export interface EmailJob {
  to: string;
  /** Extra mail headers, such as List-Unsubscribe and List-Unsubscribe-Post on optional emails (FR-NOT-007). */
  headers?: Record<string, string>;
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
