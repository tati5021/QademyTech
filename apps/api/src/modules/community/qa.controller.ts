import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { parseQaInboxFilter, parseQaSort } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { QaService } from './qa.service';

/**
 * Lecture Q&A (FR-COM-001), for learners enrolled in a course and its instructor (reviewers can read it):
 *
 *   GET    /learning/courses/:slug/questions?page=<page id>&sort=top|new&q=<search>&cursor=<id>   the list
 *   POST   /learning/courses/:slug/questions { pageId, title, body? }                            ask
 *   GET    /learning/courses/:slug/questions/:id                                                  one, with its answers
 *   PATCH  /learning/courses/:slug/questions/:id { title, body? }   DELETE …/:id                  the author's own
 *   POST   /learning/courses/:slug/questions/:id/answers { body }                                 answer
 *   PATCH  /learning/courses/:slug/answers/:id { body }             DELETE …/answers/:id          the author's own
 *   PUT | DELETE  …/questions/:id/vote   and   …/answers/:id/vote                                upvote, or take it back
 *   POST   …/questions/:id/report  and  …/answers/:id/report { reason, details? }                report it (FR-COM-006)
 *   PUT | DELETE  /learning/courses/:slug/answers/:id/accept                                    the instructor marks the
 *                                                                                               accepted answer (FR-INS-013)
 */
@Controller('learning/courses/:slug')
export class QaController {
  constructor(
    private readonly qa: QaService,
    private readonly sessions: SessionService,
  ) {}

  private me(req: HttpRequest) {
    return this.sessions.current(req);
  }

  @Get('questions')
  async list(
    @Param('slug') slug: string,
    @Query() query: Record<string, string | undefined>,
    @Req() req: HttpRequest,
  ) {
    return this.qa.list(await this.me(req), slug, {
      pageId: typeof query.page === 'string' && query.page ? query.page : undefined,
      sort: parseQaSort(query.sort),
      search: typeof query.q === 'string' ? query.q : undefined,
      cursor: typeof query.cursor === 'string' && query.cursor ? query.cursor : undefined,
    });
  }

  @Post('questions')
  async ask(@Param('slug') slug: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.ask(await this.me(req), slug, body);
  }

  /** Report a question or answer as inappropriate (FR-COM-006). */
  @Post('questions/:id/report')
  @HttpCode(HttpStatus.OK)
  async reportQuestion(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.report(await this.me(req), slug, 'question', id, body);
  }

  @Post('answers/:id/report')
  @HttpCode(HttpStatus.OK)
  async reportAnswer(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.report(await this.me(req), slug, 'answer', id, body);
  }

  @Get('questions/:id')
  async get(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.get(await this.me(req), slug, id);
  }

  @Patch('questions/:id')
  async editQuestion(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.editQuestion(await this.me(req), slug, id, body);
  }

  @Delete('questions/:id')
  async deleteQuestion(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.deleteQuestion(await this.me(req), slug, id);
  }

  @Post('questions/:id/answers')
  async reply(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.reply(await this.me(req), slug, id, body);
  }

  @Put('questions/:id/vote')
  async upvoteQuestion(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.voteQuestion(await this.me(req), slug, id, true);
  }

  @Delete('questions/:id/vote')
  async unvoteQuestion(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.voteQuestion(await this.me(req), slug, id, false);
  }

  @Patch('answers/:id')
  async editAnswer(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.qa.editAnswer(await this.me(req), slug, id, body);
  }

  @Delete('answers/:id')
  async deleteAnswer(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.deleteAnswer(await this.me(req), slug, id);
  }

  @Put('answers/:id/accept')
  async accept(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.accept(await this.me(req), slug, id, true);
  }

  @Delete('answers/:id/accept')
  async unaccept(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.accept(await this.me(req), slug, id, false);
  }

  @Put('answers/:id/vote')
  async upvoteAnswer(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.voteAnswer(await this.me(req), slug, id, true);
  }

  @Delete('answers/:id/vote')
  async unvoteAnswer(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.voteAnswer(await this.me(req), slug, id, false);
  }
}

/**
 * Instructor › Q&A (FR-INS-013), for instructors:
 *
 *   GET /studio/questions?filter=open|answered|all&course=<slug>&cursor=<id>   the questions on their courses
 *   GET /studio/questions/:id                                                    one, with its course
 *
 * Answering and accepting use the course's Q&A routes above.
 */
@Controller('studio/questions')
export class QaInboxController {
  constructor(
    private readonly qa: QaService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Query() q: Record<string, string | undefined>, @Req() req: HttpRequest) {
    const user = await requireTeacher(this.sessions, req);
    const course = typeof q.course === 'string' && /^[a-z0-9-]{1,120}$/.test(q.course) ? q.course : undefined;
    return this.qa.inbox(user, { filter: parseQaInboxFilter(q.filter), course, cursor: q.cursor || undefined });
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.qa.inboxQuestion(await requireTeacher(this.sessions, req), id);
  }
}
