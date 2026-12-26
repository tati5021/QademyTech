import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { StudyService } from './study.service';
import { TutorService } from './tutor.service';

/**
 * AI study help (FR-ADV-001 to 003). For learners enrolled in the course:
 *  - GET  /learning/courses/:slug/study                 what there is: the tutor, and pages with practice
 *  - GET  /learning/courses/:slug/practice/:pageId      a page's approved questions and flashcards
 *  - POST /learning/courses/:slug/tutor { question, pageId?, turns? }   the answer as it is written (server-sent events)
 * For the course's instructor:
 *  - GET    /studio/courses/:slug/study-aids            every page with its summary and practice
 *  - POST   /studio/courses/:slug/study-aids/pages/:pageId { what }    write a summary or practice (again)
 *  - PATCH  /studio/courses/:slug/study-aids/:id { status?, data? }    approve, hide or edit one; DELETE discards it
 */
@Controller()
export class StudyController {
  constructor(
    private readonly studyService: StudyService,
    private readonly tutorService: TutorService,
    private readonly sessions: SessionService,
  ) {}

  private async user(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to continue.' });
    return user;
  }

  @Get('learning/courses/:slug/study')
  async study(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.studyService.study(await this.user(req), slug);
  }

  @Get('learning/courses/:slug/practice/:pageId')
  async practice(@Param('slug') slug: string, @Param('pageId') pageId: string, @Req() req: HttpRequest) {
    return this.studyService.practice(await this.user(req), slug, pageId);
  }

  @Post('learning/courses/:slug/tutor')
  async tutor(@Param('slug') slug: string, @Body() body: unknown, @Req() req: HttpRequest, @Res() res: ServerResponse) {
    const stop = new AbortController();
    res.on('close', () => stop.abort()); // the learner stopped it or left: nothing more is written, or paid for
    const events = await this.tutorService.ask(await this.user(req), slug, body, stop.signal);
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'private, no-store', 'x-accel-buffering': 'no' });
    res.flushHeaders();
    for await (const event of events) if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    res.end();
  }

  @Get('studio/courses/:slug/study-aids')
  async list(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.studyService.list(await this.user(req), slug);
  }

  @Post('studio/courses/:slug/study-aids/pages/:pageId')
  @HttpCode(202)
  async make(@Param('slug') slug: string, @Param('pageId') pageId: string, @Body() body: { what?: unknown }, @Req() req: HttpRequest) {
    await this.studyService.make(await this.user(req), slug, pageId, body?.what);
    return { state: 'QUEUED' };
  }

  @Patch('studio/courses/:slug/study-aids/:id')
  async change(@Param('slug') slug: string, @Param('id') id: string, @Body() body: { status?: unknown; data?: unknown }, @Req() req: HttpRequest) {
    return this.studyService.change(await this.user(req), slug, id, body);
  }

  @Delete('studio/courses/:slug/study-aids/:id')
  @HttpCode(204)
  async remove(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    await this.studyService.remove(await this.user(req), slug, id);
  }
}
