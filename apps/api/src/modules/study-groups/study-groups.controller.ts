import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireSignedIn } from '../auth/staff';
import { StudyGroupsService } from './study-groups.service';

/** The study groups of a course (FR-COM-004), for its learners and its instructor; reviewers read them. */
@Controller('learning/courses/:slug/study-groups')
export class CourseStudyGroupsController {
  constructor(
    private readonly groups: StudyGroupsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: HttpRequest, @Param('slug') slug: string) {
    return this.groups.list(await requireSignedIn(this.sessions, req), slug);
  }

  @Post()
  async create(@Req() req: HttpRequest, @Param('slug') slug: string, @Body() body: unknown) {
    return this.groups.create(await requireSignedIn(this.sessions, req), slug, body);
  }
}

/**
 * One study group (FR-COM-004):
 *
 *   GET    /study-groups                        the reader's groups
 *   GET    /study-groups/:id                    a group; members also see its people and messages
 *   PATCH, DELETE /study-groups/:id             its organiser, or the course's instructor
 *   POST   /study-groups/:id/join  …/leave  …/seen
 *   DELETE /study-groups/:id/members/:member    remove someone, who can't join again
 *   GET, POST /study-groups/:id/messages        ?before=<id> for older ones; { body }
 *   DELETE /study-groups/:id/messages/:message  the author's own
 *   POST   /study-groups/:id/report  …/messages/:message/report  { reason, details? } (FR-COM-006)
 */
@Controller('study-groups')
export class StudyGroupsController {
  constructor(
    private readonly groups: StudyGroupsService,
    private readonly sessions: SessionService,
  ) {}

  private me(req: HttpRequest) {
    return requireSignedIn(this.sessions, req);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async mine(@Req() req: HttpRequest) {
    return this.groups.mine(await this.me(req));
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async view(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.groups.view(await this.me(req), id);
  }

  @Patch(':id')
  async update(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.groups.update(await this.me(req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.groups.remove(await this.me(req), id);
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  async join(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.groups.join(await this.me(req), id);
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.OK)
  async leave(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.groups.leave(await this.me(req), id);
  }

  @Post(':id/seen')
  @HttpCode(HttpStatus.OK)
  async seen(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.groups.seen(await this.me(req), id);
  }

  @Delete(':id/members/:member')
  async removeMember(@Req() req: HttpRequest, @Param('id') id: string, @Param('member') member: string) {
    return this.groups.removeMember(await this.me(req), id, member);
  }

  @Get(':id/messages')
  @Header('Cache-Control', 'no-store')
  async messages(@Req() req: HttpRequest, @Param('id') id: string, @Query('before') before?: string) {
    return this.groups.messages(await this.me(req), id, typeof before === 'string' && before ? before : undefined);
  }

  @Post(':id/messages')
  async write(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.groups.write(await this.me(req), id, body);
  }

  @Delete(':id/messages/:message')
  async removeMessage(@Req() req: HttpRequest, @Param('id') id: string, @Param('message') message: string) {
    return this.groups.removeMessage(await this.me(req), id, message);
  }

  @Post(':id/report')
  @HttpCode(HttpStatus.OK)
  async report(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.groups.report(await this.me(req), id, null, body);
  }

  @Post(':id/messages/:message/report')
  @HttpCode(HttpStatus.OK)
  async reportMessage(@Req() req: HttpRequest, @Param('id') id: string, @Param('message') message: string, @Body() body: unknown) {
    return this.groups.report(await this.me(req), id, message, body);
  }
}
