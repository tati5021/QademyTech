/** Background job queue names shared by the API (producer) and worker (consumer). */
export const QueueName = {
  VIDEO_TRANSCODE: 'video-transcode',
  /** Automatic captions (FR-INS-008). */
  VIDEO_CAPTIONS: 'video-captions',
  /** A video as one file, for the mobile app to keep (FR-LRN-012). */
  VIDEO_OFFLINE: 'video-offline',
  /** Recordings of live classes, brought from Zoom (FR-ADV-004). */
  LIVE_RECORDING: 'live-recording',
  /** Lecture summaries and practice written by AI (FR-ADV-002, FR-ADV-003). */
  STUDY_AIDS: 'study-aids',
  /** Push notifications to the mobile app (FR-NOT-006). */
  PUSH: 'push',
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
  /** Where its automatic captions go (FR-INS-008). */
  subtitlesDir?: string;
}

/** Write down what is said in a transcoded video (FR-INS-008). */
export interface VideoCaptionsJob {
  videoId: string;
  /** The folder of its HLS stream, whose sound is listened to. */
  hlsDir: string;
  /** The folder the subtitles file goes into. */
  subtitlesDir: string;
  /** The language spoken, such as "en" (captionLanguage). */
  language: string;
}

/** Make a transcoded video one file, for the mobile app to keep (FR-LRN-012). */
export interface VideoOfflineJob {
  videoId: string;
  hlsDir: string;
  file: string;
}

/** Write one page's summary or practice; or, without a page, the summaries a course still needs. */
export type StudyAidsJob = { courseId: string; pageId: string; what: 'summary' | 'practice' } | { courseId: string };

/** Push notifications to send (at most 100), or, later, sent ones to look up: which phone each receipt is for. */
export type PushJob = { messages: { to: string; title: string; body?: string; data: { link: string | null } }[] } | { receipts: Record<string, string> };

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
