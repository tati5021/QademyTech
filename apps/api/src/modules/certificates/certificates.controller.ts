import { Controller, Get, Param, Req, Res, UnauthorizedException } from '@nestjs/common';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { CertificatesService } from './certificates.service';

/** The parts of the HTTP response used to send the PDF. */
interface PdfResponse {
  setHeader(name: string, value: string): unknown;
  end(body: Uint8Array): unknown;
}

/** Certificates (FR-CRT-001, FR-CRT-002): the learner's own, and public verification by code. */
@Controller('certificates')
export class CertificatesController {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly sessions: SessionService,
  ) {}

  /** GET /api/certificates/mine: the signed-in learner's certificates. */
  @Get('mine')
  async mine(@Req() req: HttpRequest) {
    const user = await this.sessions.current(req);
    if (!user) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Log in to see your certificates.' });
    return this.certificates.mine(user);
  }

  /** GET /api/certificates/:code: who completed what, and when (public); its owner also gets the LinkedIn links. */
  @Get(':code')
  async view(@Param('code') code: string, @Req() req: HttpRequest) {
    return this.certificates.view(code, await this.sessions.current(req));
  }

  /** GET /api/certificates/:code/pdf: the certificate as a PDF (public, like the page). */
  @Get(':code/pdf')
  async pdf(@Param('code') code: string, @Res() res: PdfResponse) {
    const { code: canonical, pdf } = await this.certificates.pdf(code);
    res.setHeader('content-type', 'application/pdf');
    res.setHeader('content-disposition', `inline; filename="Qademy-certificate-${canonical}.pdf"`);
    res.setHeader('cache-control', 'public, max-age=300');
    res.setHeader('content-length', String(pdf.length));
    res.end(pdf);
  }
}
