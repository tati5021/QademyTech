import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireReviewer, requireSignedIn } from '../auth/staff';
import { CareerTracksService } from './career-tracks.service';
import { CreateCareerTrackDto, CreateSkillTestDto, UpdateCareerTrackDto, UpdateSkillTestDto } from './careers.dto';
import { SkillTestsService } from './skill-tests.service';

/** Skill and placement tests for everyone (FR-ADV-006); a signed-in person's last result is kept. */
@Controller('skill-tests')
export class SkillTestsController {
  constructor(
    private readonly tests: SkillTestsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: HttpRequest) {
    return this.tests.list(await this.sessions.current(req));
  }

  /** GET /api/skill-tests/mine: the tests the signed-in person has taken, the last first. */
  @Get('mine')
  @Header('Cache-Control', 'no-store')
  async mine(@Req() req: HttpRequest) {
    return this.tests.mine(await requireSignedIn(this.sessions, req));
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async view(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.tests.view(slug, await this.sessions.current(req));
  }

  /** POST /api/skill-tests/:slug/submit { answers }: a list of chosen numbers for each question. */
  @Post(':slug/submit')
  @HttpCode(200)
  async submit(@Param('slug') slug: string, @Body() body: { answers?: unknown }, @Req() req: HttpRequest) {
    return this.tests.submit(slug, body?.answers, await this.sessions.current(req), await this.sessions.priceCountry(req));
  }
}

/** Admin › Skill tests: super admins and content moderators. Every change replies with all of them as they are now. */
@Controller('admin/skill-tests')
export class AdminSkillTestsController {
  constructor(
    private readonly tests: SkillTestsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.tests.board();
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: CreateSkillTestDto) {
    return this.tests.add(await requireReviewer(this.sessions, req), body.slug, body);
  }

  @Get(':slug/preview')
  async preview(@Req() req: HttpRequest, @Param('slug') slug: string) {
    return this.tests.view(slug, await requireReviewer(this.sessions, req), true);
  }

  @Patch(':id')
  async update(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: UpdateSkillTestDto) {
    return this.tests.update(await requireReviewer(this.sessions, req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.tests.remove(await requireReviewer(this.sessions, req), id);
  }
}

/** Career tracks for everyone (FR-ADV-007); signed-in people also see and keep their progress. */
@Controller('career-tracks')
export class CareerTracksController {
  constructor(
    private readonly tracks: CareerTracksService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: HttpRequest) {
    return this.tracks.list(await this.sessions.current(req));
  }

  /** GET /api/career-tracks/mine: the tracks the signed-in person has begun. */
  @Get('mine')
  @Header('Cache-Control', 'no-store')
  async mine(@Req() req: HttpRequest) {
    return this.tracks.mine(await requireSignedIn(this.sessions, req));
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  async view(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.tracks.view(slug, await this.sessions.current(req));
  }

  /** POST /api/career-tracks/:slug/progress { item, done, link? }: tick a project or an interview question, or take the tick away. */
  @Post(':slug/progress')
  @HttpCode(200)
  async progress(@Param('slug') slug: string, @Body() body: { item?: unknown; done?: unknown; link?: unknown }, @Req() req: HttpRequest) {
    return this.tracks.tick(slug, await requireSignedIn(this.sessions, req), body ?? {});
  }
}

/** Admin › Career tracks: super admins and content moderators. */
@Controller('admin/career-tracks')
export class AdminCareerTracksController {
  constructor(
    private readonly tracks: CareerTracksService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireReviewer(this.sessions, req);
    return this.tracks.board();
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: CreateCareerTrackDto) {
    return this.tracks.add(await requireReviewer(this.sessions, req), body.slug, body);
  }

  @Get(':slug/preview')
  async preview(@Req() req: HttpRequest, @Param('slug') slug: string) {
    return this.tracks.view(slug, await requireReviewer(this.sessions, req), true);
  }

  @Patch(':id')
  async update(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: UpdateCareerTrackDto) {
    return this.tracks.update(await requireReviewer(this.sessions, req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.tracks.remove(await requireReviewer(this.sessions, req), id);
  }
}
