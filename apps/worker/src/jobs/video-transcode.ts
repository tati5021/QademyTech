import type { VideoTranscodeJob } from '@qademy/shared';

/** Transcode an uploaded video to HLS at 360p, 720p and 1080p (FR-INS-003, NFR-001). */
export async function transcodeVideo(job: VideoTranscodeJob): Promise<void> {
  console.log(`TODO: transcode lecture ${job.lectureId} from ${job.sourceKey}`);
}
