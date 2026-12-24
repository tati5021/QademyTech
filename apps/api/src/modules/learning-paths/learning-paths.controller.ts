import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer, requireSignedIn } from '../auth/staff';
import { CreateLearningPathDto, UpdateLearningPathDto } from './learning-paths.dto';
import { LearningPathsService } from './learning-paths.service';

/** Learning paths for everyone (FR-CRT-004); signed-in people also see their own progress. */
@Controller('learning-paths')
export class LearningPathsController {
  constructor(
    private readonly paths: LearningPathsService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/learning-paths?course=<address>: the published paths, or those a course is part of. */
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: HttpRequest, @Query('course') course?: string) {
    return this.paths.list(await this.sessions.current(req), typeof course === 'string' ? course : undefined);
  }

  /** GET /api/learning-paths/mine: the certificates earned for paths, and the paths begun. */
  @Get('mine')
  @Header('Cache-Control', 'no-store')
  async mine(@Req() req: HttpRequest) {
    return this.paths.mine(await requireSignedIn(this.sessions, req));
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async view(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.paths.view(slug, await this.sessions.current(req), await this.sessions.priceCountry(req));
  }
}

/** Admin › Learning paths (FR-CRT-004): super admins and content moderators. Every change replies with all of them as they are now. */
@Controller('admin/learning-paths')
export class AdminLearningPathsController {
  constructor(
    private readonly paths: LearningPathsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.paths.board();
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: CreateLearningPathDto) {
    return this.paths.add(await requireReviewer(this.sessions, req), body.slug, body);
  }

  /** GET /api/admin/learning-paths/:slug/preview: a path as learners would see it, published or not. */
  @Get(':slug/preview')
  async preview(@Req() req: HttpRequest, @Param('slug') slug: string) {
    return this.paths.view(slug, await requireReviewer(this.sessions, req), null, true);
  }

  @Patch(':id')
  async update(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: UpdateLearningPathDto) {
    return this.paths.update(await requireReviewer(this.sessions, req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.paths.remove(await requireReviewer(this.sessions, req), id);
  }
}
