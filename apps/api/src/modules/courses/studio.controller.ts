import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, NotFoundException, Param, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RESOURCE_LIMITS, SUBTITLE_LIMITS, THUMBNAIL } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { readerLanguage } from '../catalog/course-language.interceptor';
import { requireBuilder, requireSignedIn, requireTeacher } from '../auth/staff';
import { PlayerService, sendResource, sendSubtitles, type PlayerFile } from '../learning/player.service';
import { CreateDraftDto, SaveDraftDto } from './courses.dto';
import { DraftsService } from './drafts.service';
import { VersionsService } from './versions.service';
import { priceTiers } from '../commerce/price-tiers.service';

/** A file from the multipart upload (multer, kept in memory). */
interface UploadedResource {
  buffer: Buffer;
  size: number;
  originalname: string;
}

interface FileResponse {
  setHeader(name: string, value: string): void;
  send(body: string | Buffer): void;
  sendFile(path: string): void;
}

/**
 * The course builder (FR-INS): an instructor's course drafts.
 * The preview routes are reached through the web app (next.config rewrites /course-preview/* to
 * /api/studio/drafts/*), so the player runs on the site's own origin with the session cookie.
 */
@Controller('studio')
export class StudioController {
  constructor(
    private readonly drafts: DraftsService,
    private readonly versions: VersionsService,
    private readonly player: PlayerService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/studio/categories: categories and their subcategories, to choose from. */
  @Get('categories')
  async categories(@Req() req: HttpRequest) {
    await requireSignedIn(this.sessions, req);
    return this.drafts.categories();
  }

  /** GET /api/studio/price-tiers: the prices a paid course can have (FR-INS-010), in paise, cheapest first. */
  @Get('price-tiers')
  async priceTiers(@Req() req: HttpRequest) {
    await requireSignedIn(this.sessions, req);
    return priceTiers();
  }

  /** GET /api/studio/drafts: the instructor's courses, newest change first. */
  @Get('drafts')
  async list(@Req() req: HttpRequest) {
    return this.drafts.mine(await requireTeacher(this.sessions, req));
  }

  /** POST /api/studio/drafts { title }: start a new course. */
  @Post('drafts')
  async create(@Body() body: CreateDraftDto, @Req() req: HttpRequest) {
    return this.drafts.create(await requireTeacher(this.sessions, req), body.title);
  }

  /** GET /api/studio/drafts/:id: the whole draft (its author, or a reviewer once it is submitted). */
  @Get('drafts/:id')
  async get(@Param('id') id: string, @Req() req: HttpRequest) {
    const user = await requireSignedIn(this.sessions, req);
    const row = await this.drafts.find(user, id);
    const detail = this.drafts.detail(row);
    // A review in progress is the reviewers' own: the author sees the decision.
    return row.status === 'IN_REVIEW' && row.authorId === user.id ? { ...detail, reviewChecklist: {} } : detail;
  }

  /** PUT /api/studio/drafts/:id { details, content }: save the whole draft. */
  @Put('drafts/:id')
  async save(@Param('id') id: string, @Body() body: SaveDraftDto, @Req() req: HttpRequest) {
    return this.drafts.save(await requireBuilder(this.sessions, req), id, body.details, body.content);
  }

  /**
   * POST /api/studio/drafts/:id/resources (multipart, one field "file"): store a file for learners to download from a
   * page (FR-LRN-005). Returns it as a download for the page; the builder adds it to the page and saves the draft.
   */
  @Post('drafts/:id/resources')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RESOURCE_LIMITS.bytes, files: 1, fields: 0 } }))
  async uploadResource(@Param('id') id: string, @UploadedFile() file: UploadedResource | undefined, @Req() req: HttpRequest) {
    const user = await requireBuilder(this.sessions, req);
    if (!file) throw new BadRequestException({ code: 'NO_FILE', message: 'Choose a file to upload.' });
    return this.drafts.addResource(user, id, file);
  }

  /** POST /api/studio/drafts/:id/subtitles (multipart, one field "file"): store a .vtt or .srt file for a lesson video (FR-ADV-008) and return its address. */
  @Post('drafts/:id/subtitles')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: SUBTITLE_LIMITS.bytes, files: 1, fields: 0 } }))
  async uploadSubtitles(@Param('id') id: string, @UploadedFile() file: UploadedResource | undefined, @Req() req: HttpRequest) {
    const user = await requireBuilder(this.sessions, req);
    if (!file) throw new BadRequestException({ code: 'NO_FILE', message: 'Choose a file to upload.' });
    return this.drafts.addSubtitles(user, id, file);
  }

  /**
   * POST /api/studio/drafts/:id/thumbnail (multipart, one field "image"): store a course picture (FR-INS-005) and
   * return its address; the builder puts it in the course details and saves the draft.
   */
  @Post('drafts/:id/thumbnail')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: THUMBNAIL.bytes, files: 1, fields: 0 } }))
  async uploadThumbnail(@Param('id') id: string, @UploadedFile() file: UploadedResource | undefined, @Req() req: HttpRequest) {
    const user = await requireBuilder(this.sessions, req);
    if (!file?.size) throw new BadRequestException({ code: 'NO_FILE', message: 'Choose a picture to upload.' });
    return { url: await this.drafts.addThumbnail(user, id, file.buffer) };
  }

  /** POST /api/studio/drafts/:id/submit: send the course for review (400 with `problems` when it isn't ready). */
  @Post('drafts/:id/submit')
  @HttpCode(HttpStatus.OK)
  async submit(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.drafts.submit(await requireBuilder(this.sessions, req), id);
  }

  /** POST /api/studio/drafts/:id/withdraw: take it out of review to change it. */
  @Post('drafts/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.drafts.withdraw(await requireTeacher(this.sessions, req), id);
  }

  /** DELETE /api/studio/drafts/:id: throw away a draft. */
  @Delete('drafts/:id')
  async remove(@Param('id') id: string, @Req() req: HttpRequest) {
    await this.drafts.remove(await requireBuilder(this.sessions, req), id);
    return { ok: true };
  }

  /** GET /api/studio/courses: published courses this instructor teaches (built here or assigned by an admin). */
  @Get('courses')
  async taught(@Req() req: HttpRequest) {
    return this.drafts.taught(await requireTeacher(this.sessions, req));
  }

  /** GET /api/studio/courses/:slug/versions: the course's versions (FR-INS-009), for its instructor and reviewers. */
  @Get('courses/:slug/versions')
  async versionList(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.versions.list(await requireSignedIn(this.sessions, req), slug);
  }

  /** GET /api/studio/courses/:slug/versions/compare?from=&to=: what changed between two versions (FR-INS-009). */
  @Get('courses/:slug/versions/compare')
  async versionCompare(@Param('slug') slug: string, @Req() req: HttpRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return this.versions.compare(await requireSignedIn(this.sessions, req), slug, from || undefined, to || undefined);
  }

  /** POST /api/studio/courses/:slug/edit: start changing a published course (or reopen the change in progress). */
  @Post('courses/:slug/edit')
  @HttpCode(HttpStatus.OK)
  async edit(@Param('slug') slug: string, @Req() req: HttpRequest) {
    return this.drafts.editPublished(await requireTeacher(this.sessions, req), slug);
  }

  /** GET /api/studio/drafts/:id/videos/:videoId/address: where the draft's uploaded video plays from, for an hour or two (NFR-002). */
  @Get('drafts/:id/videos/:videoId/address')
  @Header('Cache-Control', 'private, no-store')
  async videoAddress(@Param('id') id: string, @Param('videoId') videoId: string, @Req() req: HttpRequest) {
    return this.drafts.videoAddress(await requireSignedIn(this.sessions, req), id, videoId);
  }

  /** GET /api/studio/drafts/:id/preview/<file>: the draft in the course player, every page open, nothing recorded. */
  @Get('drafts/:id/preview/*path')
  async preview(@Param('id') id: string, @Param('path') path: string | string[], @Req() req: HttpRequest, @Res() res: FileResponse) {
    const user = await requireSignedIn(this.sessions, req);
    const file = Array.isArray(path) ? path.join('/') : path;
    // Where an uploaded video plays from, as the player asks (NFR-002).
    if (file.startsWith('videos/')) {
      const address = await this.drafts.videoAddress(user, id, file.slice('videos/'.length));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'private, no-store');
      return res.send(JSON.stringify(address));
    }
    const { dir, row } = await this.drafts.previewDir(user, id);
    // A download from any page of the draft: the preview opens every page.
    if (file.startsWith('resources/')) {
      const found = this.player.resource(dir, file.slice('resources/'.length), null);
      if (!found) throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'There is no such download in this draft.' });
      return sendResource(res, found);
    }
    if (file.startsWith('subtitles/')) {
      const found = this.player.subtitles(dir, file.slice('subtitles/'.length), null) ?? this.drafts.promoSubtitles(row, file.slice('subtitles/'.length));
      if (!found) throw new NotFoundException({ code: 'SUBTITLES_NOT_FOUND', message: 'There are no such subtitles in this draft.' });
      return sendSubtitles(res, found);
    }
    let out: PlayerFile;
    if (file === 'index.html') out = this.player.indexHtml(dir, readerLanguage(req));
    else if (this.player.siteFile(file)) out = this.player.siteFile(file)!;
    else if (file === 'content.js') {
      const access = { enrolled: false, draft: true, free: true, previewPageIds: this.drafts.pageIds(row), completedPageIds: [], resumePageId: null, durations: await this.player.durations(dir) };
      out = this.player.contentJs(dir, row.slug, access, '');
    } else out = this.player.staticFile(dir, file);
    res.setHeader('Content-Type', out.contentType);
    // Drafts change all the time: never cache any of it.
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.send(out.body);
  }
}
