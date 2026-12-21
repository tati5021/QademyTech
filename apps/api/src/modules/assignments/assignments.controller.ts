import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { extensionOf, RESOURCE_TYPES, SUBMISSION_FILTERS, SUBMISSION_LIMITS, type SubmissionFilter } from '@qademy/shared';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireTeacher } from '../auth/staff';
import { sendResource } from '../learning/player.service';
import { AssignmentsService, type UploadedSubmissionFile } from './assignments.service';

/**
 * Handing in work for assignments (FR-LRN-008), for learners enrolled in the course:
 *
 *   GET    /learning/courses/:slug/assignments/:pageId                      the assignment and the learner's work
 *   POST   /learning/courses/:slug/assignments/:pageId/files  (multipart)   upload a file to hand in
 *   DELETE /learning/courses/:slug/assignments/:pageId/files/:fileId        remove an upload not yet handed in
 *   PUT    /learning/courses/:slug/assignments/:pageId/submission { text?, link?, fileIds? }   hand it in
 *   GET    /learning/courses/:slug/assignments/:pageId/peer-review          the next piece of work to grade (peers)
 *   POST   /learning/courses/:slug/assignments/:pageId/peer-review/:submissionId { score, feedback }
 *   GET    /learning/submission-files/:file                                 a handed-in file
 */
@Controller('learning')
export class AssignmentsController {
  constructor(
    private readonly assignments: AssignmentsService,
    private readonly sessions: SessionService,
  ) {}

  private me(req: HttpRequest) {
    return this.sessions.current(req);
  }

  @Get('courses/:slug/assignments/:pageId')
  async view(@Param('slug') slug: string, @Param('pageId') pageId: string, @Req() req: HttpRequest) {
    return this.assignments.view(await this.me(req), slug, pageId);
  }

  @Post('courses/:slug/assignments/:pageId/files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: SUBMISSION_LIMITS.bytes, files: 1, fields: 0 } }))
  async upload(
    @Param('slug') slug: string,
    @Param('pageId') pageId: string,
    @UploadedFile() file: UploadedSubmissionFile | undefined,
    @Req() req: HttpRequest,
  ) {
    return this.assignments.upload(await this.me(req), slug, pageId, file);
  }

  @Delete('courses/:slug/assignments/:pageId/files/:fileId')
  async removeUpload(@Param('slug') slug: string, @Param('pageId') pageId: string, @Param('fileId') fileId: string, @Req() req: HttpRequest) {
    return this.assignments.removeUpload(await this.me(req), slug, pageId, fileId);
  }

  @Put('courses/:slug/assignments/:pageId/submission')
  async submit(@Param('slug') slug: string, @Param('pageId') pageId: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.assignments.submit(await this.me(req), slug, pageId, body);
  }

  @Get('courses/:slug/assignments/:pageId/peer-review')
  async nextPeerTask(@Param('slug') slug: string, @Param('pageId') pageId: string, @Req() req: HttpRequest) {
    return this.assignments.nextPeerTask(await this.me(req), slug, pageId);
  }

  @Post('courses/:slug/assignments/:pageId/peer-review/:submissionId')
  async gradeAsPeer(
    @Param('slug') slug: string,
    @Param('pageId') pageId: string,
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
    @Req() req: HttpRequest,
  ) {
    return this.assignments.gradeAsPeer(await this.me(req), slug, pageId, submissionId, body);
  }

  @Get('submission-files/:file')
  async file(
    @Param('file') file: string,
    @Req() req: HttpRequest,
    @Res() res: { setHeader(name: string, value: string): void; sendFile(path: string): void },
  ) {
    const found = await this.assignments.file(await this.me(req), file);
    return sendResource(res, { ...found, contentType: RESOURCE_TYPES[extensionOf(file)] ?? 'application/octet-stream' });
  }
}

/**
 * Grading (FR-INS-016), for the instructor of the course:
 *
 *   GET  /studio/submissions?filter=to-grade|returned|graded|all&course=<slug>&cursor=<id>
 *   GET  /studio/submissions/:id
 *   POST /studio/submissions/:id/grade  { score, feedback? }
 *   POST /studio/submissions/:id/return { feedback }
 */
@Controller('studio/submissions')
export class GradingController {
  constructor(
    private readonly assignments: AssignmentsService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async list(@Query() q: Record<string, string | undefined>, @Req() req: HttpRequest) {
    const user = await requireTeacher(this.sessions, req);
    const filter = SUBMISSION_FILTERS.some((f) => f.key === q.filter) ? (q.filter as SubmissionFilter) : 'to-grade';
    return this.assignments.list(user, { filter, course: q.course || undefined, cursor: q.cursor || undefined });
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: HttpRequest) {
    return this.assignments.detail(await requireTeacher(this.sessions, req), id);
  }

  @Post(':id/grade')
  async grade(@Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.assignments.grade(await requireTeacher(this.sessions, req), id, body);
  }

  @Post(':id/return')
  async sendBack(@Param('id') id: string, @Body() body: unknown, @Req() req: HttpRequest) {
    return this.assignments.sendBack(await requireTeacher(this.sessions, req), id, body);
  }
}
