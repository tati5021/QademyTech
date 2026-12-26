import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException, type OnModuleDestroy } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { APP_CHALLENGE, APP_LIMITS, PUSH_TOKEN, QueueName, type AppCourse, type AppOfflinePage, type AppVideoFile, type SessionUser, type VideoOfflineJob } from '@qademy/shared';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { readToken, signToken } from '../auth/signed-token';
import { LearningService } from '../learning/learning.service';
import { PlayerService } from '../learning/player.service';
import { AttemptStore } from '../limits/attempt-store';
import { signedVideo } from '../media/video-address';
import { videoHlsDir, videoOfflineFile } from '../media/videos.service';

const SIGN_IN = 'app-sign-in';
const PAGE = 'app-page';
const badCode = () => new UnauthorizedException({ code: 'APP_CODE', message: 'This sign-in has expired. Sign in again from the app.' });

/** What the mobile app needs beyond the site's own API: see packages/shared/src/app.ts. */
@Injectable()
export class AppService implements OnModuleDestroy {
  private connection?: IORedis;
  private offlineQueue?: Queue<VideoOfflineJob>;

  constructor(
    private readonly learning: LearningService,
    private readonly player: PlayerService,
    private readonly attempts: AttemptStore,
  ) {}

  async onModuleDestroy() {
    await this.offlineQueue?.close();
    await this.connection?.quit();
  }

  // ------------------------------------------------------------------------------------------ signing in

  /**
   * A code for the app, once someone signed in on the site agrees. It is bound to the secret of the app that asked (PKCE):
   * another app that picks the code up can't use it.
   */
  signInCode(user: SessionUser, challenge: unknown): { code: string } {
    if (typeof challenge !== 'string' || !APP_CHALLENGE.test(challenge)) throw new BadRequestException({ code: 'APP_CHALLENGE', message: 'Open this page from the Qademy app.' });
    return { code: signToken(SIGN_IN, { u: user.id, c: challenge, n: randomBytes(12).toString('hex') }, APP_LIMITS.codeSeconds) };
  }

  /** Whose code this is; each works once. */
  async signInWith(code: unknown, verifier: unknown): Promise<string> {
    const value = typeof code === 'string' ? readToken<{ u: string; c: string; n: string }>(SIGN_IN, code) : null;
    if (!value || typeof verifier !== 'string' || !APP_CHALLENGE.test(verifier)) throw badCode();
    const given = Buffer.from(createHash('sha256').update(verifier).digest('base64url'));
    const wanted = Buffer.from(value.c);
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw badCode();
    return this.once(value);
  }

  /** A code that signs the pages shown inside the app in as the same person. */
  pageCode(user: SessionUser): { code: string } {
    return { code: signToken(PAGE, { u: user.id, n: randomBytes(12).toString('hex') }, APP_LIMITS.codeSeconds) };
  }

  async pageUser(code: unknown): Promise<string> {
    const value = typeof code === 'string' ? readToken<{ u: string; n: string }>(PAGE, code) : null;
    if (!value) throw badCode();
    return this.once(value);
  }

  private async once({ u, n }: { u: string; n: string }): Promise<string> {
    if ((await this.attempts.hit(`app-code:${n}`, APP_LIMITS.codeSeconds * 1000)).count !== 1) throw badCode();
    const user = await prisma.user.findFirst({ where: { id: u, deletedAt: null, suspendedAt: null }, select: { id: true } });
    if (!user) throw badCode();
    return u;
  }

  // ------------------------------------------------------------------------------------------ courses

  /** The course's folder, for someone enrolled in it now. */
  private async enrolled(user: SessionUser, slug: string) {
    const course = await this.player.locate(slug, user.id);
    const state = await this.learning.state(user, course.slug);
    if (!state.enrolled) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'You are not enrolled in this course.' });
    return { course, state };
  }

  async course(user: SessionUser, slug: string): Promise<AppCourse> {
    const { course, state } = await this.enrolled(user, slug);
    const done = new Set(state.completedPageIds);
    return {
      slug: course.slug,
      title: course.title,
      progressPct: state.progressPct,
      resumePageId: state.resumePageId,
      modules: this.player.contentsForApp(course.dir).map((m) => ({
        title: m.title,
        lessons: m.lessons.map((l) => ({ title: l.title, pages: l.pages.map((p) => ({ ...p, seconds: state.durations[p.id] ?? 0, completed: done.has(p.id) })) })),
      })),
    };
  }

  async page(user: SessionUser, slug: string, pageId: string): Promise<AppOfflinePage> {
    const { course } = await this.enrolled(user, slug);
    const page = this.player.offlinePage(course.dir, pageId);
    if (!page) throw new NotFoundException({ code: 'PAGE_NOT_OFFLINE', message: 'This page needs a connection.' });
    return page;
  }

  /** The page's video as one file. The worker makes it the first time someone keeps the lecture; the app asks again until then. */
  async video(user: SessionUser, slug: string, pageId: string): Promise<AppVideoFile> {
    const { course } = await this.enrolled(user, slug);
    const id = this.player.uploadedVideoOn(course.dir, pageId);
    if (!id || !existsSync(videoHlsDir(id))) throw new NotFoundException({ code: 'VIDEO_NOT_FOUND', message: 'There is no such video.' });
    const file = videoOfflineFile(id);
    if (existsSync(file)) {
      const { url, expiresInSeconds } = signedVideo(id);
      return { status: 'ready', url: url.replace(/master\.m3u8$/, 'download.mp4'), bytes: statSync(file).size, expiresInSeconds };
    }
    this.connection ??= new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
    this.offlineQueue ??= new Queue<VideoOfflineJob>(QueueName.VIDEO_OFFLINE, { connection: this.connection });
    const job = await this.offlineQueue.getJob(id);
    if (await job?.isFailed()) return { status: 'failed' }; // forgotten after a minute, so a later try starts it again
    // The same id: many people asking at once make it once.
    await this.offlineQueue.add('offline', { videoId: id, hlsDir: videoHlsDir(id), file }, { jobId: id, removeOnComplete: true, removeOnFail: { age: 60 } });
    return { status: 'preparing' };
  }

  // ------------------------------------------------------------------------------------------ push notifications

  async addDevice(user: SessionUser, sessionId: string, token: unknown, platform: unknown): Promise<void> {
    if (typeof token !== 'string' || !PUSH_TOKEN.test(token)) throw new BadRequestException({ code: 'PUSH_TOKEN', message: 'This is not a push token.' });
    if (platform !== 'ios' && platform !== 'android') throw new BadRequestException({ code: 'PUSH_PLATFORM', message: 'The platform is ios or android.' });
    // One person at a time: the phone now belongs to whoever signed in last.
    const data = { userId: user.id, sessionId, platform, seenAt: new Date() };
    await prisma.pushDevice.upsert({ where: { token }, create: { token, ...data }, update: data });
  }

  async removeDevice(user: SessionUser, token: unknown): Promise<void> {
    if (typeof token === 'string') await prisma.pushDevice.deleteMany({ where: { token, userId: user.id } });
  }
}
