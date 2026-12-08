import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { QueueName } from '@qademy/shared';
import { transcodeVideo } from './jobs/video-transcode';
import { sendEmail } from './jobs/email';
import { issueCertificate } from './jobs/certificate';
import { indexCourse } from './jobs/search-index';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

const workers = [
  new Worker(QueueName.VIDEO_TRANSCODE, (job) => transcodeVideo(job.data), { connection, concurrency: 2 }),
  new Worker(QueueName.EMAIL, (job) => sendEmail(job.data), { connection, concurrency: 10 }),
  new Worker(QueueName.CERTIFICATE, (job) => issueCertificate(job.data), { connection }),
  new Worker(QueueName.SEARCH_INDEX, (job) => indexCourse(job.data), { connection }),
];

for (const w of workers) {
  w.on('failed', (job, err) => console.error(`[${w.name}] job ${job?.id} failed:`, err.message));
}

console.log(`Qademy worker started: ${workers.map((w) => w.name).join(', ')}`);

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  await connection.quit();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
