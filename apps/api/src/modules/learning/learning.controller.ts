import { Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { SessionUser } from '@qademy/shared';
import { signedVideo } from '../media/video-address';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { readerLanguage } from '../catalog/course-language.interceptor';
import { ChecksDto, EnrollDto, isCourseSlug, PositionDto, ProgressDto, QuizStartDto, QuizSubmitDto } from './learning.dto';
import { LearningService } from './learning.service';
import { PlayerService, PRIVATE, sendResource, sendSubtitles, type PlayerFile } from './player.service';

/** The parts of an Express response the player routes use. */
interface FileResponse {
  setHeader(name: string, value: string): void;
  send(body: string | Buffer): void;
  sendFile(path: string): void;
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

/**
 * Enrolment, progress, My learning and the course player.
 * The player routes are reached through the web app (next.config rewrites /learn-player/* to /api/learning/player/*),
 * so the player, its bridge and the session cookie are all on the site's own origin.
 */
@Controller('learning')
export class LearningController {
  constructor(
    private readonly learning: LearningService,
    private readonly player: PlayerService,
    private readonly sessions: SessionService,
  ) {}

  @Get('status')
  status() {
    return { module: 'learning', ready: true };
  }

  private async requireUser(req: HttpRequest): Promise<SessionUser> {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  private slug(slug: string) {
    if (!isCourseSlug(slug)) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'There is no published course at this address.' });
    return slug;
  }

  /**
   * GET /api/learning/my-courses?archived=1: the learner's enrolled courses with progress (FR-DSH-001, FR-DSH-002);
   * with archived=1, the ones they archived (FR-DSH-005).
   */
  @Get('my-courses')
  async myCourses(@Query('archived') archived: string | undefined, @Req() req: HttpRequest) {
    return this.learning.myCourses(await this.requireUser(req), archived === '1');
  }

  /** GET /api/learning/my-courses/archived-count: how many courses the learner archived (FR-DSH-005). */
  @Get('my-courses/archived-count')
  async archivedCount(@Req() req: HttpRequest) {
    return { archivedCount: await this.learning.archivedCount(await this.requireUser(req)) };
  }

  /** POST /api/learning/courses/:slug/archive: take a course out of My learning's main list (FR-DSH-005). */
  @Post('courses/:slug/archive')
  @HttpCode(HttpStatus.OK)
  async archive(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.learning.archive(await this.requireUser(req), this.slug(slug), true);
  }

  /** DELETE /api/learning/courses/:slug/archive: move an archived course back to My learning. */
  @Delete('courses/:slug/archive')
  async unarchive(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.learning.archive(await this.requireUser(req), this.slug(slug), false);
  }

  /** GET /api/learning/courses/:slug/state: enrolment, progress and preview pages; guests get the preview view. */
  @Get('courses/:slug/state')
  async state(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.learning.state(await this.sessions.current(req), this.slug(slug), await this.sessions.priceCountry(req));
  }

  /** POST /api/learning/enrollments { slug }: enrol in a free course (402 for a paid one). */
  @Post('enrollments')
  @HttpCode(HttpStatus.OK)
  async enroll(@Body() body: EnrollDto, @Req() req: HttpRequest) {
    return this.learning.enroll(await this.requireUser(req), body.slug);
  }

  /** POST /api/learning/player/:slug/progress { pageId, scorePct?, complete? }: sent by the player for enrolled learners. */
  @Post('player/:slug/progress')
  @HttpCode(HttpStatus.OK)
  async progress(@Param('slug') slug: string, @Body() body: ProgressDto, @Req() req: HttpRequest) {
    return this.learning.recordProgress(await this.requireUser(req), this.slug(slug), body.pageId, { scorePct: body.scorePct, complete: body.complete });
  }

  /** POST /api/learning/player/:slug/quiz/start { pageId }: a try at a quiz starts; its time limit counts from now (FR-LRN-007). */
  @Post('player/:slug/quiz/start')
  @HttpCode(HttpStatus.OK)
  async startQuiz(@Param('slug') slug: string, @Body() body: QuizStartDto, @Req() req: HttpRequest) {
    return this.learning.startQuiz(await this.requireUser(req), this.slug(slug), body.pageId);
  }

  /** POST /api/learning/player/:slug/quiz/submit { pageId, answers }: mark a try at a quiz and record its score (FR-LRN-007). */
  @Post('player/:slug/quiz/submit')
  @HttpCode(HttpStatus.OK)
  async submitQuiz(@Param('slug') slug: string, @Body() body: QuizSubmitDto, @Req() req: HttpRequest) {
    return this.learning.submitQuiz(await this.requireUser(req), this.slug(slug), body.pageId, body.answers);
  }

  /** POST /api/learning/player/:slug/checks { pageId, runs }: compare what a learner's program printed with a lab's checks (FR-LRN-011). */
  @Post('player/:slug/checks')
  @HttpCode(HttpStatus.OK)
  async submitChecks(@Param('slug') slug: string, @Body() body: ChecksDto, @Req() req: HttpRequest) {
    return this.learning.submitChecks(await this.requireUser(req), this.slug(slug), body.pageId, body.runs);
  }

  /**
   * POST /api/learning/player/:slug/position { pageId, seconds, watched? }: where an enrolled learner is in a page's
   * video (FR-LRN-002) and the parts they have played; the page completes at 90% watched (FR-LRN-003).
   */
  @Post('player/:slug/position')
  @HttpCode(HttpStatus.OK)
  async position(@Param('slug') slug: string, @Body() body: PositionDto, @Req() req: HttpRequest) {
    return this.learning.recordPosition(await this.requireUser(req), this.slug(slug), body.pageId, body.seconds, body.watched);
  }

  /** GET /api/learning/player/:slug/<file>: the course player (index.html, content.js, qademy-site.js, css/, img/, js/). */
  @Get('player/:slug/*path')
  async playerFile(@Param('slug') slug: string, @Param('path') path: string | string[], @Req() req: HttpRequest, @Res() res: FileResponse) {
    const user = await this.sessions.current(req);
    const course = await this.player.locate(this.slug(slug), user?.id ?? null);
    const file = Array.isArray(path) ? path.join('/') : path;
    // A download from a page (FR-LRN-005): for enrolled learners, or anyone when it is on a free preview page.
    if (file.startsWith('resources/')) {
      const state = await this.learning.state(user, course.slug);
      const found = this.player.resource(course.dir, file.slice('resources/'.length), state.enrolled ? null : new Set(state.previewPageIds));
      if (!found) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'There is no such download, or it is part of the full course.' });
      return sendResource(res, found);
    }
    // Uploaded subtitles (FR-ADV-008), for whoever may open a page they are on.
    if (file.startsWith('subtitles/')) {
      const state = await this.learning.state(user, course.slug);
      const found = this.player.subtitles(course.dir, file.slice('subtitles/'.length), state.enrolled ? null : new Set(state.previewPageIds));
      if (!found) throw new NotFoundException({ code: 'SUBTITLES_NOT_FOUND', message: 'There are no such subtitles, or they are part of the full course.' });
      return sendSubtitles(res, found);
    }
    // Where an uploaded video plays from (NFR-002): signed for an hour or two, for whoever may open a page it is on.
    if (file.startsWith('videos/')) {
      const id = file.slice('videos/'.length);
      const state = await this.learning.state(user, course.slug);
      if (!this.player.hasVideo(course.dir, id, state.enrolled ? null : new Set(state.previewPageIds))) {
        throw new NotFoundException({ code: 'VIDEO_NOT_FOUND', message: 'There is no such video, or it is part of the full course.' });
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', PRIVATE);
      return res.send(JSON.stringify(signedVideo(id)));
    }
    let out: PlayerFile;
    if (file === 'index.html') out = this.player.indexHtml(course.dir, readerLanguage(req));
    else if (this.player.siteFile(file)) out = this.player.siteFile(file)!;
    else if (file === 'content.js') {
      const state = await this.learning.state(user, course.slug, await this.sessions.priceCountry(req));
      out = this.player.contentJs(course.dir, course.slug, {
        enrolled: state.enrolled,
        free: state.free,
        previewPageIds: state.previewPageIds,
        completedPageIds: state.completedPageIds,
        quizBest: state.quizBest,
        learnerId: user?.id ?? null,
        videoPositions: state.videoPositions,
        durations: state.durations,
        videoPageIds: state.videoPageIds,
        watched: state.watched,
        summaries: await this.learning.summaries(course.courseId),
        resumePageId: state.resumePageId,
        // Quizzes are marked on the server for an enrolled learner (FR-LRN-007): their questions come without answers.
        markOnServer: state.enrolled,
      }, inr.format(state.priceMinor / 100));
    } else out = this.player.staticFile(course.dir, file);

    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Cache-Control', out.cacheControl);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (file === 'index.html') {
      // Only the site itself may show the player in a frame.
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
    }
    res.send(out.body);
  }
}
