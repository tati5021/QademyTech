import { Body, Controller, Delete, Get, Param, Post, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { AnnouncementsService } from './announcements.service';

/**
 * Instructor › Announcements (FR-INS-015), for a course's own instructor:
 *
 *   GET    /studio/announcements                 the instructor's courses, with their learners and announcements sent
 *   GET    /studio/announcements/:slug           one course's announcements, and when the next can be sent
 *   POST   /studio/announcements/:slug { title, body }   send one to every learner enrolled
 *   DELETE /studio/announcements/:slug/:id        take one off the course
 */
@Controller('studio/announcements')
export class StudioAnnouncementsController {
  constructor(
    private readonly announcements: AnnouncementsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async courses(@Req() req: HttpRequest) {
    return this.announcements.courses(await requireTeacher(this.sessions, req));
  }

  @Get(':slug')
  async forCourse(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.announcements.forCourse(await requireTeacher(this.sessions, req), slug);
  }

  @Post(':slug')
  async send(@Param('slug') slug: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.announcements.send(await requireTeacher(this.sessions, req), slug, body);
  }

  @Delete(':slug/:id')
  async remove(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.announcements.remove(await requireTeacher(this.sessions, req), slug, id);
  }
}

/** GET /learning/courses/:slug/announcements?cursor=: what the instructor announced (FR-COM-003), for the course's learners. */
@Controller('learning/courses/:slug/announcements')
export class CourseAnnouncementsController {
  constructor(
    private readonly announcements: AnnouncementsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Param('slug') slug: string, @Query('cursor') cursor: string | undefined, @Req() req: HttpRequest) {
    return this.announcements.list(await this.sessions.current(req), slug, cursor || undefined);
  }
}
