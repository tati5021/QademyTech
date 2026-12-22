import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { NotesService } from './notes.service';

/**
 * Notes and bookmarks (FR-LRN-009), for a learner enrolled in the course, on their own notes only:
 *
 *   GET    /learning/courses/:slug/notes                                     the learner's notes, in the course's order
 *   POST   /learning/courses/:slug/notes { pageId, kind?, seconds?, body? }  a note (kind NOTE, the default) or a bookmark
 *   PATCH  /learning/courses/:slug/notes/:id { body }                        change its text or label
 *   DELETE /learning/courses/:slug/notes/:id                                 delete it
 */
@Controller('learning/courses/:slug/notes')
export class NotesController {
  constructor(
    private readonly notes: NotesService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.notes.list(await this.sessions.current(req), slug);
  }

  @Post()
  async add(@Param('slug') slug: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.notes.add(await this.sessions.current(req), slug, body);
  }

  @Patch(':id')
  async change(@Param('slug') slug: string, @Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.notes.change(await this.sessions.current(req), slug, id, body);
  }

  @Delete(':id')
  async remove(@Param('slug') slug: string, @Param('id') id: string, @Req() req: HttpRequest) {
    return this.notes.remove(await this.sessions.current(req), slug, id);
  }
}
