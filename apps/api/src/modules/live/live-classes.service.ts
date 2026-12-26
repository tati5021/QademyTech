import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, type LiveClass, type Prisma } from '@qademy/db';
import {
  checkLiveClass,
  formatInZone,
  isRecordingUrl,
  LIVE_LIMITS,
  liveClassState,
  QueueName,
  uploadedVideoId,
  uploadedVideoUrl,
  type CourseLiveClasses,
  type HostLiveClass,
  type HostLiveClasses,
  type LiveClassInput,
  type LiveClassView,
  type LiveRecordingJob,
  type SessionUser,
  type SignedVideo,
} from '@qademy/shared';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { openEnrolment, openNow } from '../learning/access';
import { subtitlesDir } from '../media/media-store';
import { signedVideo } from '../media/video-address';
import { videoDir, videoHlsDir, VideosService } from '../media/videos.service';
import { NotificationsService } from '../notifications/notifications.service';
import { createMeeting, deleteMeeting, pickRecording, startAddress, updateMeeting, ZoomError, zoomHosts, zoomReady } from './zoom';

const include = { course: { select: { slug: true, title: true, status: true, instructorId: true } }, host: { select: { name: true } } } satisfies Prisma.LiveClassInclude;
type Row = Prisma.LiveClassGetPayload<{ include: typeof include }>;
const notFound = () => new NotFoundException({ code: 'LIVE_NOT_FOUND', message: 'There is no such live class.' });
const endOf = (c: { startsAt: Date; minutes: number }) => c.startsAt.getTime() + c.minutes * 60_000;

@Injectable()
export class LiveClassesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveClassesService.name);
  private timer?: NodeJS.Timeout;
  private connection?: IORedis;
  private queue?: Queue<LiveRecordingJob>;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly videos: VideosService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.everyMinute().catch((e: Error) => this.logger.error(`Live class reminders: ${e.message}`)), Number(process.env.LIVE_CHECK_EVERY_MS) || 60_000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.queue?.close();
    await this.connection?.quit();
  }

  // ------------------------------------------------------------------------------------------ showing them

  /** Which of these recordings can be watched, by class id. */
  private async recordings(rows: LiveClass[]): Promise<Map<string, HostLiveClass['recordingState']>> {
    const ids = rows.flatMap((r) => uploadedVideoId(r.recordingUrl) ?? []);
    const videos = new Map((ids.length ? await prisma.videoAsset.findMany({ where: { id: { in: ids } }, select: { id: true, status: true } }) : []).map((v) => [v.id, v.status]));
    return new Map(
      rows.map((r) => {
        const id = uploadedVideoId(r.recordingUrl);
        const status = id ? videos.get(id) : null;
        return [r.id, !r.recordingUrl ? 'NONE' : !id || status === 'READY' ? 'READY' : status === 'PROCESSING' || status === 'UPLOADING' ? 'PROCESSING' : 'FAILED'];
      }),
    );
  }

  private view(r: Row, mine: boolean, recording: HostLiveClass['recordingState'] | undefined): LiveClassView {
    return {
      id: r.id,
      course: { slug: r.course.slug, title: r.course.title },
      host: r.host.name,
      kind: r.kind,
      title: r.title,
      about: r.about,
      startsAt: r.startsAt.toISOString(),
      minutes: r.minutes,
      state: liveClassState(r),
      mine,
      recordingUrl: mine && recording === 'READY' ? r.recordingUrl : null,
    };
  }

  // ------------------------------------------------------------------------------------------ the instructor

  async hosted(user: SessionUser): Promise<HostLiveClasses> {
    const [courses, rows] = await Promise.all([
      prisma.course.findMany({ where: { instructorId: user.id, status: 'PUBLISHED' }, select: { id: true, slug: true, title: true }, orderBy: { title: 'asc' } }),
      prisma.liveClass.findMany({ where: { course: { instructorId: user.id } }, include: { ...include, _count: { select: { places: true } } }, orderBy: { startsAt: 'desc' }, take: 200 }),
    ]);
    const recordings = await this.recordings(rows);
    const enrolled = new Map((await prisma.enrollment.groupBy({ by: ['courseId'], where: { courseId: { in: rows.map((r) => r.courseId) }, ...openNow() }, _count: true })).map((g) => [g.courseId, g._count]));
    return {
      zoom: zoomReady(),
      courses: courses.map(({ slug, title }) => ({ slug, title })),
      classes: rows.map((r) => ({
        ...this.view(r, true, recordings.get(r.id)),
        provider: r.provider,
        meetingUrl: r.meetingUrl,
        people: r.kind === 'WEBINAR' ? r._count.places : (enrolled.get(r.courseId) ?? 0),
        recordingState: recordings.get(r.id)!,
      })),
    };
  }

  private check(body: unknown): LiveClassInput {
    const checked = checkLiveClass(body);
    if (!checked.ok) throw new BadRequestException({ code: 'LIVE_INVALID', message: Object.values(checked.problems)[0], fields: checked.problems });
    if (checked.value.provider === 'ZOOM' && !zoomReady()) throw new BadRequestException({ code: 'NO_ZOOM', message: 'Zoom isn’t set up on Qademy yet. Paste a meeting link of your own.', fields: { provider: 'Zoom isn’t set up on Qademy yet. Paste a meeting link of your own.' } });
    return checked.value;
  }

  private async own(user: SessionUser, id: string): Promise<Row> {
    const row = await prisma.liveClass.findFirst({ where: { id, course: { instructorId: user.id } }, include });
    if (!row) throw notFound();
    return row;
  }

  /** A Zoom user of ours who hosts nothing else then. Called with the hosts locked. */
  private async freeHost(tx: Prisma.TransactionClient, value: LiveClassInput, except?: string): Promise<string> {
    const start = new Date(value.startsAt);
    const end = start.getTime() + value.minutes * 60_000;
    const near = await tx.liveClass.findMany({
      where: { provider: 'ZOOM', canceledAt: null, id: except ? { not: except } : undefined, startsAt: { lt: new Date(end), gt: new Date(start.getTime() - LIVE_LIMITS.minutesMax * 60_000) } },
      select: { meetingHost: true, startsAt: true, minutes: true },
    });
    const busy = new Set(near.filter((c) => endOf(c) > start.getTime()).map((c) => c.meetingHost));
    const host = zoomHosts().find((h) => !busy.has(h));
    if (!host) throw new ConflictException({ code: 'ZOOM_BUSY', message: 'Qademy’s Zoom rooms are all taken then. Choose another time, or paste a meeting link of your own.', fields: { startsAt: 'Qademy’s Zoom rooms are all taken then. Choose another time, or paste a meeting link of your own.' } });
    return host;
  }
  private lockHosts = (tx: Prisma.TransactionClient) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('live-classes:zoom'))`;

  private zoomFailed(err: unknown): HttpException {
    this.logger.error((err as Error).message);
    return new HttpException({ code: 'ZOOM_FAILED', message: 'Zoom didn’t answer as it should. Try again in a minute, or paste a meeting link of your own.' }, HttpStatus.BAD_GATEWAY);
  }

  async create(user: SessionUser, body: { course?: unknown }): Promise<HostLiveClasses> {
    const value = this.check(body);
    const course = await prisma.course.findFirst({ where: { slug: String(body?.course ?? ''), instructorId: user.id, status: 'PUBLISHED' }, select: { id: true } });
    if (!course) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no such published course of yours.' });
    const { provider, meetingUrl, ...details } = value;
    const row = await prisma.$transaction(async (tx) => {
      await this.lockHosts(tx);
      if ((await tx.liveClass.count({ where: { courseId: course.id, canceledAt: null, startsAt: { gt: new Date() } } })) >= LIVE_LIMITS.upcoming) {
        throw new ConflictException({ code: 'LIVE_TOO_MANY', message: `A course can have ${LIVE_LIMITS.upcoming} live classes still to come.` });
      }
      const meetingHost = provider === 'ZOOM' ? await this.freeHost(tx, value) : null;
      return tx.liveClass.create({ data: { ...details, startsAt: new Date(value.startsAt), courseId: course.id, hostId: user.id, provider, meetingUrl, meetingHost }, include });
    });
    if (provider === 'ZOOM') {
      try {
        const made = await createMeeting(row.meetingHost!, row);
        await prisma.liveClass.update({ where: { id: row.id }, data: { meetingId: made.id, meetingUrl: made.joinUrl } });
      } catch (err) {
        await prisma.liveClass.delete({ where: { id: row.id } });
        throw this.zoomFailed(err);
      }
    }
    await this.tell(row, 'live.scheduled', row.kind === 'WEBINAR' ? 'New webinar' : 'New live class', (when) => `${row.course.title}: ${when}, ${row.minutes} minutes.`, true);
    return this.hosted(user);
  }

  async change(user: SessionUser, id: string, body: unknown): Promise<HostLiveClasses> {
    const old = await this.own(user, id);
    if (liveClassState(old) !== 'UPCOMING') throw new ConflictException({ code: 'LIVE_STARTED', message: 'Only a live class that is still to come can be changed.' });
    const value = this.check({ ...(body as object), provider: old.provider, kind: old.kind });
    const startsAt = new Date(value.startsAt);
    const moved = startsAt.getTime() !== old.startsAt.getTime();
    const data = { title: value.title, about: value.about, startsAt, minutes: value.minutes, ...(old.provider === 'LINK' ? { meetingUrl: value.meetingUrl } : {}), ...(moved ? { remindedAt: null } : {}) };
    const undo = { title: old.title, about: old.about, startsAt: old.startsAt, minutes: old.minutes, remindedAt: old.remindedAt };
    const row = await prisma.$transaction(async (tx) => {
      await this.lockHosts(tx);
      if (old.provider === 'ZOOM') {
        // The meeting stays with its Zoom host, who must be free at the new time.
        const start = startsAt.getTime();
        const others = await tx.liveClass.findMany({ where: { id: { not: id }, meetingHost: old.meetingHost, canceledAt: null, startsAt: { lt: new Date(start + value.minutes * 60_000), gt: new Date(start - LIVE_LIMITS.minutesMax * 60_000) } }, select: { startsAt: true, minutes: true } });
        if (others.some((c) => endOf(c) > start)) throw new ConflictException({ code: 'ZOOM_BUSY', message: 'Its Zoom room is taken then. Choose another time.', fields: { startsAt: 'Its Zoom room is taken then. Choose another time.' } });
      }
      return tx.liveClass.update({ where: { id }, data, include });
    });
    if (old.provider === 'ZOOM' && old.meetingId) {
      try {
        await updateMeeting(old.meetingId, row);
      } catch (err) {
        await prisma.liveClass.update({ where: { id }, data: undo });
        throw this.zoomFailed(err);
      }
    }
    if (moved) await this.tell(row, 'live.changed', 'New time', (when) => `${row.course.title}: it is now ${when}, ${row.minutes} minutes.`);
    return this.hosted(user);
  }

  async cancel(user: SessionUser, id: string): Promise<HostLiveClasses> {
    const row = await this.own(user, id);
    if (liveClassState(row) === 'ENDED') throw new ConflictException({ code: 'LIVE_ENDED', message: 'It has already taken place.' });
    const { count } = await prisma.liveClass.updateMany({ where: { id, canceledAt: null }, data: { canceledAt: new Date() } });
    if (count) {
      // Learners are told whatever Zoom answers: they can't go in from Qademy any more.
      if (row.meetingId) await deleteMeeting(row.meetingId).catch((e: Error) => this.logger.warn(e.message));
      await this.tell(row, 'live.canceled', 'Cancelled', (when) => `${row.course.title}: the one planned for ${when} won’t take place.`);
    }
    return this.hosted(user);
  }

  async start(user: SessionUser, id: string): Promise<{ url: string }> {
    const row = await this.own(user, id);
    if (row.canceledAt) throw new ConflictException({ code: 'LIVE_CANCELED', message: 'This live class was cancelled.' });
    if (row.provider === 'LINK') return { url: row.meetingUrl! };
    try {
      return { url: await startAddress(row.meetingId!) };
    } catch (err) {
      throw this.zoomFailed(err);
    }
  }

  async upload(user: SessionUser, id: string, name: unknown, size: unknown) {
    await this.own(user, id);
    return this.videos.create(user, null, name, size);
  }

  /** The recording, given by the instructor: their upload, or a YouTube or Vimeo address; null takes it away. */
  async setRecording(user: SessionUser, id: string, url: unknown): Promise<HostLiveClasses> {
    const row = await this.own(user, id);
    if (url !== null && !isRecordingUrl(url)) throw new BadRequestException({ code: 'RECORDING_URL', message: 'Upload the recording, or paste its YouTube or Vimeo address.' });
    if (url && (row.canceledAt || row.startsAt > new Date())) throw new ConflictException({ code: 'LIVE_NOT_HELD', message: 'Add the recording once it has taken place.' });
    const video = uploadedVideoId(url);
    if (video && url !== row.recordingUrl && !(await prisma.videoAsset.findFirst({ where: { id: video, ownerId: user.id } }))) throw new BadRequestException({ code: 'RECORDING_URL', message: 'This uploaded video was not found. Upload it again.' });
    await prisma.liveClass.update({ where: { id }, data: { recordingUrl: url } });
    await this.tellRecordings([id]);
    return this.hosted(user);
  }

  // ------------------------------------------------------------------------------------------ Zoom's recording

  /** Zoom says a recording is ready: fetch it into Qademy, unless the class has one already. */
  async recordingReady(event: { download_token?: unknown; payload?: { object?: { id?: unknown; recording_files?: unknown } } }): Promise<void> {
    const object = event.payload?.object;
    const row = object?.id ? await prisma.liveClass.findUnique({ where: { meetingId: String(object.id) }, include }) : null;
    const file = pickRecording(object?.recording_files);
    if (!row || !file || typeof event.download_token !== 'string') return;
    if (row.recordingUrl && (await this.recordings([row])).get(row.id) !== 'FAILED') return;
    const videoId = randomBytes(12).toString('hex');
    const size = BigInt(Math.max(0, Math.floor(Number(file.file_size) || 0)));
    await prisma.videoAsset.create({ data: { id: videoId, ownerId: row.hostId, originalName: `${row.title.slice(0, 100)}.mp4`, sizeBytes: size, receivedBytes: size, status: 'PROCESSING', renditions: [] } });
    // Only one message moves the class on from the recording it had.
    const { count } = await prisma.liveClass.updateMany({ where: { id: row.id, recordingUrl: row.recordingUrl }, data: { recordingUrl: uploadedVideoUrl(videoId) } });
    if (!count) {
      await prisma.videoAsset.delete({ where: { id: videoId } });
      return;
    }
    await mkdir(videoDir(videoId), { recursive: true });
    this.connection ??= new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
    this.queue ??= new Queue<LiveRecordingJob>(QueueName.LIVE_RECORDING, { connection: this.connection });
    await this.queue.add(
      'fetch',
      { liveClassId: row.id, videoId, downloadUrl: file.download_url, token: event.download_token, sourcePath: join(videoDir(videoId), 'source.mp4'), outputDir: videoHlsDir(videoId), subtitlesDir: subtitlesDir() },
      { jobId: videoId, attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true, removeOnFail: true },
    );
  }

  // ------------------------------------------------------------------------------------------ learners

  private async access(user: SessionUser, row: Row): Promise<boolean> {
    if (row.course.instructorId === user.id || (await openEnrolment(user.id, row.courseId))) return true;
    return row.kind === 'WEBINAR' && !!(await prisma.liveClassPlace.findUnique({ where: { liveClassId_userId: { liveClassId: row.id, userId: user.id } } }));
  }

  private async published(id: string): Promise<Row> {
    const row = await prisma.liveClass.findUnique({ where: { id }, include });
    if (!row || (row.course.status !== 'PUBLISHED' && row.course.status !== 'UNPUBLISHED')) throw notFound();
    return row;
  }

  /** A course's classes: all of them for people in the course, its webinars still to come for everyone else. */
  async ofCourse(user: SessionUser | null, slug: string): Promise<CourseLiveClasses> {
    const course = await prisma.course.findFirst({ where: { slug, status: { in: ['PUBLISHED', 'UNPUBLISHED'] } }, select: { id: true, slug: true, title: true, status: true, instructorId: true } });
    const enrolled = !!user && !!course && (course.instructorId === user.id || !!(await openEnrolment(user.id, course.id)));
    if (!course || (course.status !== 'PUBLISHED' && !enrolled)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no course at this address.' });
    const rows = await prisma.liveClass.findMany({
      where: { courseId: course.id, ...(enrolled ? {} : { kind: 'WEBINAR', OR: [{ canceledAt: null }, { places: { some: { userId: user?.id ?? '' } } }] }) },
      include: { ...include, places: { where: { userId: user?.id ?? '' } } },
      orderBy: { startsAt: 'desc' },
      take: 200,
    });
    const recordings = await this.recordings(rows);
    const classes = rows.map((r) => this.view(r, enrolled || r.places.length > 0, recordings.get(r.id))).filter((c) => c.mine || c.state === 'UPCOMING' || c.state === 'OPEN');
    // Soonest first for what is to come, then the latest of those held.
    const ahead = classes.filter((c) => c.state === 'UPCOMING' || c.state === 'OPEN').reverse();
    return { course: { slug: course.slug, title: course.title }, enrolled, classes: [...ahead, ...classes.filter((c) => !ahead.includes(c))] };
  }

  /** What is coming up for this learner, in all their courses and webinars. */
  async mine(user: SessionUser): Promise<LiveClassView[]> {
    const rows = await prisma.liveClass.findMany({
      where: {
        canceledAt: null,
        startsAt: { gt: new Date(Date.now() - (LIVE_LIMITS.minutesMax + LIVE_LIMITS.openAfter) * 60_000) },
        OR: [{ places: { some: { userId: user.id } } }, { course: { enrollments: { some: { userId: user.id, archivedAt: null, ...openNow() } } } }],
      },
      include,
      orderBy: { startsAt: 'asc' },
      take: 50,
    });
    return rows.map((r) => this.view(r, true, 'NONE')).filter((c) => c.state !== 'ENDED').slice(0, 6);
  }

  async takePlace(user: SessionUser, id: string): Promise<CourseLiveClasses> {
    const row = await this.published(id);
    if (row.kind !== 'WEBINAR') throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'This live class is for people enrolled in the course.' });
    const state = liveClassState(row);
    if (state !== 'UPCOMING' && state !== 'OPEN') throw new ConflictException({ code: 'LIVE_ENDED', message: 'This webinar is over or was cancelled.' });
    await prisma.liveClassPlace.createMany({ data: [{ liveClassId: id, userId: user.id }], skipDuplicates: true });
    return this.ofCourse(user, row.course.slug);
  }

  async givePlaceUp(user: SessionUser, id: string): Promise<CourseLiveClasses> {
    const row = await this.published(id);
    await prisma.liveClassPlace.deleteMany({ where: { liveClassId: id, userId: user.id } });
    return this.ofCourse(user, row.course.slug);
  }

  async join(user: SessionUser, id: string): Promise<{ url: string }> {
    const row = await this.published(id);
    if (!(await this.access(user, row))) throw new ForbiddenException({ code: 'NOT_ENROLLED', message: row.kind === 'WEBINAR' ? 'Take a place in this webinar first.' : 'This live class is for people enrolled in the course.' });
    const state = liveClassState(row);
    if (state === 'CANCELED') throw new ConflictException({ code: 'LIVE_CANCELED', message: 'This live class was cancelled.' });
    if (state === 'UPCOMING') throw new ConflictException({ code: 'LIVE_EARLY', message: `You can go in from ${LIVE_LIMITS.openBefore} minutes before it starts.` });
    if (state === 'ENDED') throw new ConflictException({ code: 'LIVE_ENDED', message: 'This live class is over.' });
    if (!row.meetingUrl) throw new ServiceUnavailableException({ code: 'LIVE_NOT_READY', message: 'The meeting isn’t ready yet. Try again in a minute.' });
    return { url: row.meetingUrl };
  }

  async recording(user: SessionUser, id: string): Promise<SignedVideo> {
    const row = await this.published(id);
    const video = uploadedVideoId(row.recordingUrl);
    if (!video || !(await this.access(user, row)) || (await this.recordings([row])).get(id) !== 'READY') throw new NotFoundException({ code: 'VIDEO_NOT_FOUND', message: 'There is no such video.' });
    return signedVideo(video);
  }

  // ------------------------------------------------------------------------------------------ telling people

  /** Everyone with a place: the learners enrolled now, and for a webinar those who took one. */
  private async people(row: Row): Promise<{ id: string; timeZone: string }[]> {
    return prisma.user.findMany({
      where: { deletedAt: null, id: { not: row.hostId }, OR: [{ enrollments: { some: { courseId: row.courseId, ...openNow() } } }, { livePlaces: { some: { liveClassId: row.id } } }] },
      select: { id: true, timeZone: true },
    });
  }

  private async tell(row: Row, type: string, what: string, body: (when: string) => string, about = false): Promise<void> {
    const people = await this.people(row);
    await this.notifications.notify(
      'live-classes',
      type,
      people.map((p) => ({ userId: p.id, title: `${what}: ${row.title}`, body: [body(formatInZone(row.startsAt, 'longDateTime', p.timeZone)), about ? row.about : ''].filter(Boolean).join('\n\n'), link: `/courses/${row.course.slug}/live` })),
    );
  }

  /** Learners hear once that a recording can be watched. */
  private async tellRecordings(ids?: string[]): Promise<void> {
    const rows = await prisma.liveClass.findMany({ where: { id: ids ? { in: ids } : undefined, recordingUrl: { not: null }, recordingToldAt: null }, include, take: 50 });
    const states = await this.recordings(rows);
    for (const row of rows) {
      if (states.get(row.id) !== 'READY') continue;
      const { count } = await prisma.liveClass.updateMany({ where: { id: row.id, recordingToldAt: null }, data: { recordingToldAt: new Date() } });
      if (count) await this.tell(row, 'live.recording', 'Recording', () => `The recording is in ${row.course.title} now.`);
    }
  }

  /** Reminders an hour ahead, and news of recordings that became ready. Each is marked first, so two servers send one. */
  async everyMinute(now = new Date()): Promise<void> {
    const due = { canceledAt: null, remindedAt: null, startsAt: { gt: now, lte: new Date(now.getTime() + LIVE_LIMITS.remindBefore * 60_000) } };
    for (const row of await prisma.liveClass.findMany({ where: due, include })) {
      const { count } = await prisma.liveClass.updateMany({ where: { id: row.id, ...due }, data: { remindedAt: now } });
      // One scheduled within the hour was just announced: no reminder on top of it.
      if (count && row.startsAt.getTime() - row.createdAt.getTime() > LIVE_LIMITS.remindBefore * 60_000) await this.tell(row, 'live.reminder', 'Starting soon', (when) => `${row.course.title}: ${when}. You can go in from ${LIVE_LIMITS.openBefore} minutes before.`);
    }
    await this.tellRecordings();
  }
}
