import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { QueueName, type LiveRecordingJob, type PushJob, type StudyAidsJob, type VideoCaptionsJob, type VideoTranscodeJob } from '@qademy/shared';
import { transcodeVideo } from './jobs/video-transcode';
import { captionVideo } from './jobs/video-captions';
import { offlineVideo } from './jobs/video-offline';
import { writeStudyAids } from './jobs/study-aids';
import { fetchRecording } from './jobs/live-recording';
import { sendPush } from './jobs/push';
import { sendEmail } from './jobs/email';
import { issueCertificate } from './jobs/certificate';
import { indexCourse } from './jobs/search-index';
import { housekeeping } from './jobs/housekeeping';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

const captionsQueue = new Queue<VideoCaptionsJob>(QueueName.VIDEO_CAPTIONS, { connection });
const caption = (job: VideoCaptionsJob) => captionsQueue.add('captions', job, { removeOnComplete: 1000, removeOnFail: 1000 });
const transcodeQueue = new Queue<VideoTranscodeJob>(QueueName.VIDEO_TRANSCODE, { connection });
const transcodeLater = (job: VideoTranscodeJob) => transcodeQueue.add('transcode', job, { jobId: job.videoId, removeOnComplete: 1000, removeOnFail: 1000 });
const studyQueue = new Queue<StudyAidsJob>(QueueName.STUDY_AIDS, { connection });
const pushQueue = new Queue<PushJob>(QueueName.PUSH, { connection });
const pushLater = (job: PushJob, delay: number) => pushQueue.add('receipts', job, { delay, attempts: 3, backoff: { type: 'exponential', delay: 60_000 }, removeOnComplete: true, removeOnFail: 100 });

const workers = [
  new Worker(QueueName.VIDEO_TRANSCODE, (job) => transcodeVideo(job.data, caption), { connection, concurrency: 2 }),
  // One at a time: recognising speech keeps the processor busy.
  new Worker(QueueName.VIDEO_CAPTIONS, (job) => captionVideo(job.data), { connection, concurrency: 1 }),
  new Worker(QueueName.VIDEO_OFFLINE, (job) => offlineVideo(job.data), { connection, concurrency: 2 }),
  new Worker<LiveRecordingJob>(QueueName.LIVE_RECORDING, (job) => fetchRecording(job.data, transcodeLater, job.attemptsMade + 1 >= (job.opts.attempts ?? 1)), { connection, concurrency: 2 }),
  new Worker(QueueName.STUDY_AIDS, (job) => writeStudyAids(job.data, studyQueue), { connection, concurrency: 2 }),
  new Worker(QueueName.PUSH, (job) => sendPush(job.data, pushLater), { connection, concurrency: 5 }),
  new Worker(QueueName.EMAIL, (job) => sendEmail(job.data), { connection, concurrency: 10 }),
  new Worker(QueueName.CERTIFICATE, (job) => issueCertificate(job.data), { connection }),
  new Worker(QueueName.SEARCH_INDEX, (job) => indexCourse(job.data), { connection }),
  new Worker(QueueName.HOUSEKEEPING, () => housekeeping(studyQueue), { connection }),
];

// The daily clean-ups, at 3:30 am India time. A job scheduler, so several workers still run it once a day.
const housekeepingQueue = new Queue(QueueName.HOUSEKEEPING, { connection });
void housekeepingQueue
  .upsertJobScheduler('daily', { pattern: '30 3 * * *', tz: 'Asia/Kolkata' }, { name: 'daily', opts: { removeOnComplete: 30, removeOnFail: 30 } })
  .catch((err: Error) => console.error('[housekeeping] could not be scheduled:', err.message));

for (const w of workers) {
  w.on('failed', (job, err) => console.error(`[${w.name}] job ${job?.id} failed:`, err.message));
}

console.log(`Qademy worker started: ${workers.map((w) => w.name).join(', ')}`);

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  await housekeepingQueue.close();
  await captionsQueue.close();
  await pushQueue.close();
  await studyQueue.close();
  await transcodeQueue.close();
  await connection.quit();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
