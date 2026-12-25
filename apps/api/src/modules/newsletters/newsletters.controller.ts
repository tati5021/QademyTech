import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireUserAdmin } from '../auth/staff';
import { AudienceDto, NewsletterDto } from './newsletters.dto';
import { NewslettersService } from './newsletters.service';

/** Admin › Newsletters (FR-NOT-005): super admins and support admins. Every change replies with all of them as they are now. */
@Controller('admin/newsletters')
export class NewslettersController {
  constructor(
    private readonly newsletters: NewslettersService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async read(@Req() req: HttpRequest) {
    await requireUserAdmin(this.sessions, req);
    return this.newsletters.board();
  }

  /** POST /api/admin/newsletters/audience: how many people an audience reaches now. */
  @Post('audience')
  @HttpCode(200)
  async audience(@Req() req: HttpRequest, @Body() body: AudienceDto) {
    await requireUserAdmin(this.sessions, req);
    return { people: await this.newsletters.reach(body) };
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: NewsletterDto) {
    return this.newsletters.add(await requireUserAdmin(this.sessions, req), body);
  }

  @Patch(':id')
  async update(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: NewsletterDto) {
    return this.newsletters.update(await requireUserAdmin(this.sessions, req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.newsletters.remove(await requireUserAdmin(this.sessions, req), id);
  }

  /** POST /api/admin/newsletters/:id/test: the email as it would arrive, to the person asking only. */
  @Post(':id/test')
  @HttpCode(200)
  async test(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.newsletters.test(await requireUserAdmin(this.sessions, req), id);
  }

  @Post(':id/send')
  @HttpCode(200)
  async send(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.newsletters.send(await requireUserAdmin(this.sessions, req), id);
  }

  @Post(':id/stop')
  @HttpCode(200)
  async stop(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.newsletters.stop(await requireUserAdmin(this.sessions, req), id);
  }
}
