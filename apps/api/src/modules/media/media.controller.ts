import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { MEDIA_FILE, MEDIA_KINDS, mediaPath, type MediaKind } from './media-store';

interface FileResponse {
  setHeader(name: string, value: string): void;
  sendFile(path: string): void;
}

/** Serves uploaded files (profile photos and course thumbnails). Names are random and never reused, so they are cached for a year. */
@Controller('media')
export class MediaController {
  @Get(':kind/:file')
  get(@Param('kind') kind: string, @Param('file') file: string, @Res() res: FileResponse) {
    if (!(MEDIA_KINDS as readonly string[]).includes(kind) || !MEDIA_FILE.test(file)) throw new NotFoundException();
    const path = mediaPath(kind as MediaKind, file);
    if (!existsSync(path)) throw new NotFoundException();
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(path);
  }
}
