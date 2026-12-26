import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res, UnauthorizedException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { EXAM_FILTERS, EXAM_LIMITS, type ExamFilter } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { ExamsService } from './exams.service';

/**
 * Proctored exams (FR-ADV-005), for learners enrolled in the course:
 *
 *   GET  /learning/courses/:slug/exams/:pageId         the exam: its rules and the learner's earlier tries
 *   POST /learning/courses/:slug/exams/:pageId/start   { consent: true }   the questions; carries on with an open one
 *   POST /learning/exams/:id/events  { kind }          the learner left, the camera stopped, …
 *   POST /learning/exams/:id/photos  (multipart, "file")
 *   POST /learning/exams/:id/submit  { answers }
 *   GET  /learning/exam-photos/:file                   a photo, for the learner and the course's instructor
 */
@Controller('learning')
export class ExamsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly sessions: SessionService,
  ) {}

  private async me(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to take this exam.' });
    return user;
  }

  @Get('courses/:slug/exams/:pageId')
  async view(@Param('slug') slug: string, @Param('pageId') pageId: string, @Req() req: HttpRequest) {
    return this.exams.view(await this.me(req), slug, pageId);
  }

  @Post('courses/:slug/exams/:pageId/start')
  @HttpCode(200)
  async start(@Param('slug') slug: string, @Param('pageId') pageId: string, @Body() body: { consent?: unknown }, @Req() req: HttpRequest) {
    return this.exams.start(await this.me(req), slug, pageId, body?.consent);
  }

  @Post('exams/:id/events')
  @HttpCode(200)
  async event(@Param('id') id: string, @Body() body: { kind?: unknown }, @Req() req: HttpRequest) {
    return this.exams.event(await this.me(req), id, body?.kind);
  }

  @Post('exams/:id/photos')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: EXAM_LIMITS.photoBytes, files: 1, fields: 0 } }))
  async photo(@Param('id') id: string, @UploadedFile() file: { buffer: Buffer } | undefined, @Req() req: HttpRequest) {
    return this.exams.photo(await this.me(req), id, file?.buffer);
  }

  @Post('exams/:id/submit')
  @HttpCode(200)
  async submit(@Param('id') id: string, @Body() body: { answers?: unknown }, @Req() req: HttpRequest) {
    return this.exams.submit(await this.me(req), id, body?.answers);
  }

  @Get('exam-photos/:file')
  async file(@Param('file') file: string, @Req() req: HttpRequest, @Res() res: { setHeader(name: string, value: string): void; sendFile(path: string): void }) {
    const path = await this.exams.photoPath(await this.me(req), file);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(path);
  }
}

/**
 * The instructor's review:
 *
 *   GET  /studio/exams?filter=review|accepted|rejected|failed&cursor=<id>
 *   GET  /studio/exams/:id
 *   POST /studio/exams/:id/decision  { accept, note? }
 */
@Controller('studio/exams')
export class ExamReviewsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Query() q: Record<string, string | undefined>, @Req() req: HttpRequest) {
    const filter = EXAM_FILTERS.some((f) => f.key === q.filter) ? (q.filter as ExamFilter) : 'review';
    return this.exams.list(await requireTeacher(this.sessions, req), filter, q.cursor || undefined);
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.exams.detail(await requireTeacher(this.sessions, req), id);
  }

  @Post(':id/decision')
  @HttpCode(200)
  async decide(@Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.exams.decide(await requireTeacher(this.sessions, req), id, body);
  }
}
