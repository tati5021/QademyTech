import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, ForbiddenException, NotFoundException, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { VIDEO_ID } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireBuilder } from '../auth/staff';
import { videoKeySeconds } from './video-address';
import { HLS_FILE, videoHlsDir, videoOfflineFile, VideosService } from './videos.service';

/** The whole video as one file, which the mobile app downloads in ranges, carrying on after a break. */
const DOWNLOAD = 'download.mp4';

interface FileResponse {
  setHeader(name: string, value: string): void;
  sendFile(path: string): void;
}

/** The request body as it arrives: pieces of a video are sent as application/octet-stream, which no parser reads. */
type StreamRequest = HttpRequest & AsyncIterable<Buffer>;

/**
 * Video uploads in the course builder (FR-INS-003), and the HLS streams made from them.
 *  - POST   /api/studio/drafts/:id/videos { name, size }  start an upload (up to 4 GB)
 *  - PUT    /api/studio/videos/:id/content?offset=N        one piece of the file (application/octet-stream)
 *  - GET    /api/studio/videos/:id                         where it is: uploading, processing (with %), ready or failed
 *  - POST   /api/studio/videos/:id/captions { language }  make captions from what is said (FR-INS-008)
 *  - DELETE /api/studio/videos/:id                         cancel an upload, or remove one that failed
 *  - GET    /api/media/videos/:id/:key/:file                the stream, at a signed address (video-address.ts; reached
 *                                                          through the site as /media/videos/…)
 */
@Controller()
export class VideosController {
  constructor(
    private readonly videos: VideosService,
    private readonly sessions: SessionService,
  ) {}

  @Post('studio/drafts/:id/videos')
  async start(@Param('id') id: string, @Body() body: { name?: unknown; size?: unknown }, @Req() req: HttpRequest) {
    return this.videos.start(await requireBuilder(this.sessions, req), id, body?.name, body?.size);
  }

  @Put('studio/videos/:id/content')
  @HttpCode(HttpStatus.OK)
  async receive(@Param('id') id: string, @Query('offset') offset: unknown, @Req() req: StreamRequest) {
    return this.videos.receive(await requireBuilder(this.sessions, req), id, offset, req);
  }

  @Get('studio/videos/:id')
  async get(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.videos.get(await requireBuilder(this.sessions, req), id);
  }

  @Post('studio/videos/:id/captions')
  @HttpCode(HttpStatus.ACCEPTED)
  async makeCaptions(@Param('id') id: string, @Body() body: { language?: unknown }, @Req() req: HttpRequest) {
    return this.videos.makeCaptions(await requireBuilder(this.sessions, req), id, body?.language);
  }

  @Delete('studio/videos/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string, @Req() req: HttpRequest) {
    await this.videos.remove(await requireBuilder(this.sessions, req), id);
  }

  /**
   * A file of a transcoded stream. The stream folder only exists once transcoding has finished, and its files never
   * change, so they may be cached for as long as the address works. The address is what gives access: the course player,
   * the course page (a promo video) and the course builder hand it out to whoever may watch.
   */
  @Get('media/videos/:id/:key/:file')
  stream(@Param('id') id: string, @Param('key') key: string, @Param('file') file: string, @Res() res: FileResponse) {
    if (!VIDEO_ID.test(id) || (!HLS_FILE.test(file) && file !== DOWNLOAD)) throw new NotFoundException();
    const seconds = videoKeySeconds(id, key);
    if (!seconds) throw new ForbiddenException({ code: 'VIDEO_ADDRESS_EXPIRED', message: 'This video address has expired. Open the lesson again to watch the video.' });
    const path = file === DOWNLOAD ? videoOfflineFile(id) : join(videoHlsDir(id), file);
    if (!existsSync(path)) throw new NotFoundException();
    const playlist = file.endsWith('.m3u8');
    res.setHeader('Content-Type', playlist ? 'application/vnd.apple.mpegurl' : file === DOWNLOAD ? 'video/mp4' : 'video/mp2t');
    res.setHeader('Cache-Control', `public, max-age=${seconds}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(path);
  }
}
