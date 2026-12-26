import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req, UnauthorizedException } from '@nestjs/common';
import { IsArray } from 'class-validator';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { LabsService } from './labs.service';

class LabFilesDto {
  /** Looked at by the service (learnerFilesProblem). */
  @IsArray() files!: unknown[];
}
class LabRunDto extends LabFilesDto {
  @IsArray() runs!: unknown[];
}

/** /api/learning/courses/:slug/labs/:pageId: hands-on labs (FR-ADV-009), for enrolled learners. */
@Controller('learning/courses/:slug/labs/:pageId')
export class LabsController {
  constructor(
    private readonly labs: LabsService,
    private readonly sessions: SessionService,
  ) {}

  private async me(req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to open this lab.' });
    return user;
  }

  @Get()
  async view(@Param('slug') slug: string, @Param('pageId') pageId: string, @Req() req: HttpRequest) {
    return this.labs.view(await this.me(req), slug, pageId);
  }

  /** Keep the learner's test files. */
  @Put('files')
  async save(@Param('slug') slug: string, @Param('pageId') pageId: string, @Body() body: LabFilesDto, @Req() req: HttpRequest) {
    return this.labs.save(await this.me(req), slug, pageId, body.files);
  }

  /** How the tests ended on the app and on each broken copy. */
  @Post('run')
  @HttpCode(HttpStatus.OK)
  async run(@Param('slug') slug: string, @Param('pageId') pageId: string, @Body() body: LabRunDto, @Req() req: HttpRequest) {
    return this.labs.submit(await this.me(req), slug, pageId, body.files, body.runs);
  }
}
