import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Logger, Param, Patch, Post, Put, Req, ServiceUnavailableException } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn, requireTeacher } from '../auth/staff';
import { LiveClassesService } from './live-classes.service';
import { isZoomSignature, zoomChallenge } from './zoom';

/** Live classes and webinars (FR-ADV-004): what instructors schedule, what learners join, and Zoom's messages. */
@Controller()
export class LiveClassesController {
  private readonly logger = new Logger(LiveClassesController.name);

  constructor(
    private readonly live: LiveClassesService,
    private readonly sessions: SessionService,
  ) {}

  @Get('studio/live-classes')
  async hosted(@Req() req: HttpRequest) {
    return this.live.hosted(await requireTeacher(this.sessions, req));
  }

  @Post('studio/live-classes')
  async create(@Body() body: { course?: unknown }, @Req() req: HttpRequest) {
    return this.live.create(await requireTeacher(this.sessions, req), body);
  }

  @Patch('studio/live-classes/:id')
  async change(@Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.live.change(await requireTeacher(this.sessions, req), id, body);
  }

  @Post('studio/live-classes/:id/cancel')
  @HttpCode(200)
  async cancel(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.cancel(await requireTeacher(this.sessions, req), id);
  }

  /** The host's way in. */
  @Post('studio/live-classes/:id/start')
  @HttpCode(200)
  async start(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.start(await requireTeacher(this.sessions, req), id);
  }

  @Post('studio/live-classes/:id/videos')
  async upload(@Param('id') id: string, @Body() body: { name?: unknown; size?: unknown }, @Req() req: HttpRequest) {
    return this.live.upload(await requireTeacher(this.sessions, req), id, body?.name, body?.size);
  }

  @Put('studio/live-classes/:id/recording')
  async setRecording(@Param('id') id: string, @Body() body: { url?: unknown }, @Req() req: HttpRequest) {
    return this.live.setRecording(await requireTeacher(this.sessions, req), id, body?.url ?? null);
  }

  @Get('learning/courses/:slug/live-classes')
  async ofCourse(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.live.ofCourse(await this.sessions.current(req), slug);
  }

  @Get('learning/live-classes')
  async mine(@Req() req: HttpRequest) {
    return this.live.mine(await requireSignedIn(this.sessions, req));
  }

  @Put('learning/live-classes/:id/place')
  async takePlace(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.takePlace(await requireSignedIn(this.sessions, req), id);
  }

  @Delete('learning/live-classes/:id/place')
  async givePlaceUp(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.givePlaceUp(await requireSignedIn(this.sessions, req), id);
  }

  @Post('learning/live-classes/:id/join')
  @HttpCode(200)
  async join(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.join(await requireSignedIn(this.sessions, req), id);
  }

  @Get('learning/live-classes/:id/recording')
  async recording(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.live.recording(await requireSignedIn(this.sessions, req), id);
  }

  /** POST /api/webhooks/zoom: Zoom's messages, signed with ZOOM_WEBHOOK_SECRET. */
  @Post('webhooks/zoom')
  @HttpCode(200)
  async zoom(@Req() req: HttpRequest & { rawBody?: Buffer }, @Headers('x-zm-request-timestamp') timestamp?: string, @Headers('x-zm-signature') signature?: string) {
    const secret = process.env.ZOOM_WEBHOOK_SECRET?.trim();
    if (!secret) throw new ServiceUnavailableException({ code: 'WEBHOOK_NOT_CONFIGURED', message: 'Webhooks are not configured.' });
    if (!req.rawBody || !isZoomSignature(req.rawBody, timestamp, signature, secret)) throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'The webhook signature is not valid.' });
    const event = JSON.parse(req.rawBody.toString('utf8')) as { event?: string; payload?: { plainToken?: unknown } };
    if (event.event === 'endpoint.url_validation' && typeof event.payload?.plainToken === 'string') return zoomChallenge(event.payload.plainToken, secret);
    if (event.event === 'recording.completed') {
      this.logger.log('Zoom has a recording ready');
      await this.live.recordingReady(event as Parameters<LiveClassesService['recordingReady']>[0]);
    }
    return { ok: true };
  }
}
