import { randomInt } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { CERTIFICATE_ALPHABET, CERTIFICATE_CODE, linkedInLinks, pathComplete, type CertificateView, type MyCertificate, type SessionUser } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { certificatePdf } from './certificate-pdf';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

/** A new certificate code, e.g. 7K3M-9P2X-WT4R (60 bits of randomness: unguessable and short enough to type). */
export function newCertificateCode(): string {
  const pick = () => Array.from({ length: 4 }, () => CERTIFICATE_ALPHABET[randomInt(CERTIFICATE_ALPHABET.length)]).join('');
  return `${pick()}-${pick()}-${pick()}`;
}

const notFound = () => new NotFoundException({ code: 'CERTIFICATE_NOT_FOUND', message: 'There is no certificate with this code.' });

/**
 * Certificates of completion (FR-CRT-001, FR-CRT-002). A learner gets one when they first complete 100% of a course,
 * with an email; each has a public code that anyone can check at /certificates/<code>. The PDF is drawn when it is
 * downloaded, from the certificate's record, so there are no files to store or keep in step.
 *
 * Completing every course of a published learning path earns one more certificate, for the path (FR-CRT-004). It has a
 * code, page and PDF like the others, and keeps the title and courses it was earned with if the path changes later.
 */
@Injectable()
export class CertificatesService {
  private readonly logger = new Logger(CertificatesService.name);

  constructor(private readonly notifications: NotificationsService) {}

  /**
   * The certificate of a completed enrolment: the existing one, or a new one. With `email`, a new certificate is also
   * sent to the learner (not for certificates issued afterwards for courses completed before certificates existed).
   */
  async issue(enrollmentId: string, { email }: { email: boolean }): Promise<string> {
    const existing = await prisma.certificate.findUnique({ where: { enrollmentId }, select: { verifyCode: true } });
    if (existing) return existing.verifyCode;
    let code = '';
    for (let attempt = 0; ; attempt++) {
      try {
        code = (await prisma.certificate.create({ data: { enrollmentId, verifyCode: newCertificateCode() }, select: { verifyCode: true } })).verifyCode;
        break;
      } catch (err) {
        if ((err as { code?: string }).code !== 'P2002') throw err;
        // Issued at the same moment by another request, or (very rarely) a code that is taken: use it, or try again.
        const raced = await prisma.certificate.findUnique({ where: { enrollmentId }, select: { verifyCode: true } });
        if (raced) return raced.verifyCode;
        if (attempt >= 4) throw err;
      }
    }
    this.logger.log(`Certificate ${code} issued for enrolment ${enrollmentId}`);
    if (email) {
      const e = await prisma.enrollment.findUniqueOrThrow({
        where: { id: enrollmentId },
        select: { user: { select: { name: true, email: true } }, course: { select: { title: true } } },
      });
      await this.notifications
        .sendEmail({
          to: e.user.email,
          template: 'certificate-issued',
          data: { name: e.user.name, courseTitle: e.course.title, code, certificateUrl: `${appUrl()}/certificates/${code}`, learningUrl: `${appUrl()}/my-learning` },
        })
        .catch((err: unknown) => this.logger.warn(`Certificate email for ${code} was not queued: ${(err as Error).message}`));
    }
    return code;
  }

  /**
   * Certificates for the published learning paths whose every course the learner has completed and that they have no
   * certificate for yet (FR-CRT-004). With `email`, each is sent to them; without, for paths published or changed
   * after they completed the courses. Never fails the request it is part of: the next look at their paths tries again.
   */
  async issuePaths(userId: string, { email }: { email: boolean }): Promise<void> {
    try {
      const done = new Set((await prisma.enrollment.findMany({ where: { userId, completedAt: { not: null } }, select: { courseId: true } })).map((e) => e.courseId));
      if (!done.size) return;
      const paths = await prisma.learningPath.findMany({
        where: { published: true, courses: { some: {}, every: { courseId: { in: [...done] } } }, certificates: { none: { userId } } },
        select: { id: true, title: true, courses: { orderBy: { position: 'asc' }, select: { courseId: true, course: { select: { title: true } } } } },
      });
      for (const p of paths) {
        if (!pathComplete(p.courses.map((c) => c.courseId), done)) continue;
        const code = newCertificateCode();
        // Issued at the same moment by another request: that one stands, and sent the email.
        const { count } = await prisma.pathCertificate.createMany({ data: [{ pathId: p.id, userId, verifyCode: code, title: p.title, courses: p.courses.map((c) => c.course.title) }], skipDuplicates: true });
        if (!count) continue;
        this.logger.log(`Certificate ${code} issued for learning path ${p.id}`);
        if (!email) continue;
        const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } });
        await this.notifications.sendEmail({
          to: user.email,
          template: 'certificate-issued',
          data: { name: user.name, courseTitle: p.title, path: true, code, certificateUrl: `${appUrl()}/certificates/${code}`, learningUrl: `${appUrl()}/my-learning` },
        });
      }
    } catch (err) {
      this.logger.warn(`Learning path certificates for ${userId} were not all issued: ${(err as Error).message}`);
    }
  }

  private async pathView(code: string, viewer: SessionUser | null): Promise<CertificateView> {
    const cert = await prisma.pathCertificate.findUnique({
      where: { verifyCode: code },
      select: { userId: true, title: true, courses: true, issuedAt: true, user: { select: { name: true } }, path: { select: { slug: true, published: true } } },
    });
    if (!cert) throw notFound();
    const mine = viewer?.id === cert.userId;
    return {
      code,
      learnerName: cert.user.name,
      courseTitle: cert.title,
      courseSlug: null,
      instructorName: '',
      path: { slug: cert.path?.published ? cert.path.slug : null, courses: cert.courses },
      issuedAt: cert.issuedAt.toISOString(),
      mine,
      linkedIn: mine ? linkedInLinks({ code, courseTitle: cert.title, issuedAt: cert.issuedAt }, appUrl()) : null,
    };
  }

  /** What anyone can see of a certificate (public verification, FR-CRT-002). */
  /** A certificate as anyone sees it; its owner (`viewer`) also gets the LinkedIn links (FR-CRT-003). */
  async view(rawCode: string, viewer: SessionUser | null = null): Promise<CertificateView> {
    const code = rawCode.trim().toUpperCase();
    if (!CERTIFICATE_CODE.test(code)) throw notFound();
    const cert = await prisma.certificate.findUnique({
      where: { verifyCode: code },
      select: {
        verifyCode: true,
        issuedAt: true,
        enrollment: {
          select: {
            userId: true,
            user: { select: { name: true } },
            course: { select: { title: true, slug: true, status: true, instructor: { select: { name: true } } } },
          },
        },
      },
    });
    if (!cert) return this.pathView(code, viewer);
    const { user, course, userId } = cert.enrollment;
    const mine = !!viewer && viewer.id === userId;
    return {
      code: cert.verifyCode,
      learnerName: user.name,
      courseTitle: course.title,
      courseSlug: course.status === 'PUBLISHED' ? course.slug : null,
      instructorName: course.instructor.name,
      issuedAt: cert.issuedAt.toISOString(),
      mine,
      linkedIn: mine ? linkedInLinks({ code: cert.verifyCode, courseTitle: course.title, issuedAt: cert.issuedAt }, appUrl()) : null,
    };
  }

  /**
   * The learner's certificates, newest first. A course completed before certificates existed gets its certificate
   * here, without an email.
   */
  async mine(user: SessionUser): Promise<MyCertificate[]> {
    await this.issueMissing(user.id);
    await this.issuePaths(user.id, { email: false });
    const paths = await prisma.pathCertificate.findMany({ where: { userId: user.id } });
    const rows = await prisma.certificate.findMany({
      where: { enrollment: { userId: user.id } },
      orderBy: { issuedAt: 'desc' },
      select: { verifyCode: true, issuedAt: true, enrollment: { select: { course: { select: { title: true, slug: true } } } } },
    });
    return [
      ...rows.map((c) => ({ code: c.verifyCode, courseTitle: c.enrollment.course.title, courseSlug: c.enrollment.course.slug, issuedAt: c.issuedAt.toISOString() })),
      ...paths.map((c) => ({ code: c.verifyCode, courseTitle: c.title, courseSlug: null, issuedAt: c.issuedAt.toISOString() })),
    ].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  /** Certificates for a learner's completed courses that don't have one yet (issued quietly). */
  async issueMissing(userId: string): Promise<void> {
    const missing = await prisma.enrollment.findMany({ where: { userId, completedAt: { not: null }, certificate: null }, select: { id: true } });
    for (const e of missing) await this.issue(e.id, { email: false });
  }

  /** The certificate as a PDF (A4 landscape). */
  async pdf(rawCode: string): Promise<{ code: string; pdf: Uint8Array }> {
    const view = await this.view(rawCode);
    return { code: view.code, pdf: await certificatePdf(view, `${appUrl()}/certificates/${view.code}`) };
  }
}
