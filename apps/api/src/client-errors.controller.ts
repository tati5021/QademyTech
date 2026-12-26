import { Body, Controller, Headers, HttpCode, Logger, Post } from '@nestjs/common';
import { clientError } from '@qademy/shared';
import { forwardClientError } from './error-tracking';

/**
 * Errors in people's browsers and in the mobile app (NFR-016). They come here rather than go to GlitchTip, so GlitchTip
 * needn't be reachable from outside and personal data is taken out before anything is kept.
 */
@Controller('client-errors')
export class ClientErrorsController {
  private readonly logger = new Logger('ClientErrors');

  @Post()
  @HttpCode(204)
  report(@Body() body: unknown, @Headers('user-agent') userAgent?: string): void {
    const report = clientError(body);
    // Nobody waits for it, and a page that failed gets no second error.
    if (report) void forwardClientError(report, userAgent).catch((err: Error) => this.logger.warn(`A report of the ${report.app} was not passed on: ${err.message}`));
  }
}
