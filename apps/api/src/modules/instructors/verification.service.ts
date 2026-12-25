import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  approvalProblem,
  documentTypeOf,
  maskGstin,
  maskPan,
  VERIFICATION_DOCUMENT_TYPES,
  VERIFICATION_LIMITS,
  VerificationErrorCode,
  verificationProblems,
  type MyVerification,
  type SessionUser,
  type VerificationDetail,
  type VerificationDocumentType,
  type VerificationForm,
  type VerificationStatus,
  type VerificationSummary,
} from '@qademy/shared';
import { uploadsDir } from '../media/media-store';
import { NotificationsService } from '../notifications/notifications.service';
import { canEncrypt, decrypt, encrypt, lookupHash } from './data-crypto';
import { checkPan } from './pan-check';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

/** PAN cards wait here for review: never under a folder /api/media serves. */
const documentsDir = () => join(uploadsDir(), 'verification');
const DOCUMENT_FILE = /^[a-f0-9]{24}\.(jpg|png|pdf)$/;
const documentPath = (file: string) => join(documentsDir(), file);

async function removeDocument(file: string | null | undefined) {
  if (file && DOCUMENT_FILE.test(file)) await rm(documentPath(file), { force: true }).catch(() => undefined);
}

type Row = Prisma.InstructorVerificationGetPayload<{ include: { user: { select: { name: true; email: true } } } }>;

/**
 * Instructor verification (FR-ADM-009). An instructor gives the name on their PAN card, their PAN, a GSTIN if they have
 * one and a copy of the PAN card; the PAN is checked against the register at once, then a finance or super admin
 * approves the details or sends them back with a reason. Payouts wait until an instructor is verified.
 *
 * Kept: the name, the PAN (encrypted, needed for TDS; shown masked), the GSTIN, the check's result and the decision.
 * The PAN card is deleted when the decision is made, and when details are sent again.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(private readonly notifications: NotificationsService) {}

  // ---------------------------------------------------------------------------------------------- the instructor

  /** GET /api/instructor/verification: the instructor's own details (masked), or null before they give them. */
  async mine(me: SessionUser): Promise<MyVerification | null> {
    const v = await prisma.instructorVerification.findUnique({ where: { userId: me.id } });
    if (!v) return null;
    return {
      status: v.status,
      legalName: v.legalName,
      pan: v.panMasked,
      gstin: v.gstin && maskGstin(v.gstin),
      submittedAt: v.submittedAt.toISOString(),
      decidedAt: iso(v.decidedAt),
      reason: v.status === 'REJECTED' ? v.decisionNote : null,
    };
  }

  /**
   * POST /api/instructor/verification (multipart: legalName, pan, gstin, document): give the details, or give them
   * again after they were sent back (or while they wait, to correct them). Not once verified: support changes those.
   */
  async submit(me: SessionUser, form: VerificationForm, file: { buffer: Buffer; size: number } | undefined): Promise<MyVerification> {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { id: true, name: true, email: true, roles: true, verification: true, affiliate: { select: { userId: true } } } });
    if (!u.roles.includes('INSTRUCTOR') && !u.affiliate)
      throw new ForbiddenException({ code: VerificationErrorCode.NOT_INSTRUCTOR, message: 'Only instructors are verified. Apply to teach first.' });
    const before = u.verification;
    if (before?.status === 'VERIFIED')
      throw new ConflictException({ code: VerificationErrorCode.ALREADY_VERIFIED, message: 'Your details are already verified. To change them, contact Qademy support.' });

    const checked = verificationProblems(form);
    const problems = checked.problems ? [...checked.problems] : [];
    const type = file?.size ? documentTypeOf(file.buffer) : null;
    if (!file?.size) problems.push('Add a photo or PDF of your PAN card.');
    else if (file.size > VERIFICATION_LIMITS.documentBytes) problems.push('The copy of your PAN card must be at most 5 MB.');
    else if (!type) problems.push('The copy of your PAN card must be a JPEG or PNG photo, or a PDF.');
    if (problems.length) throw new BadRequestException({ code: VerificationErrorCode.INVALID, message: problems[0], problems });
    const details = checked.details!;
    if (!canEncrypt())
      throw new ServiceUnavailableException({ code: VerificationErrorCode.INVALID, message: 'Identity details can’t be taken just now. Please try again later.' });

    const check = await checkPan(details.pan, details.legalName);
    const fileName = `${randomBytes(12).toString('hex')}.${VERIFICATION_DOCUMENT_TYPES[type!].ext}`;
    await mkdir(documentsDir(), { recursive: true });
    await writeFile(documentPath(fileName), file!.buffer);

    const now = new Date();
    const fields = {
      status: 'IN_REVIEW' as const,
      legalName: details.legalName,
      panEncrypted: encrypt(details.pan),
      panMasked: maskPan(details.pan),
      panHash: lookupHash(details.pan),
      gstin: details.gstin,
      panCheck: check.result,
      panCheckName: check.registeredName,
      panCheckProvider: check.provider,
      panCheckedAt: check.checkedAt,
      documentFile: fileName,
      documentType: type,
      submittedAt: now,
      decidedAt: null,
      decidedById: null,
      decisionNote: null,
    };
    try {
      await prisma.$transaction([
        prisma.instructorVerification.upsert({ where: { userId: u.id }, create: { userId: u.id, ...fields }, update: fields }),
        prisma.auditLog.create({
          data: {
            actorId: u.id,
            action: 'instructor.verification.submit',
            targetType: 'user',
            targetId: u.id,
            before: before ? { status: before.status, pan: before.panMasked } : undefined,
            after: { status: 'IN_REVIEW', pan: fields.panMasked, gstin: fields.gstin && maskGstin(fields.gstin), panCheck: check.result },
          },
        }),
      ]);
    } catch (err) {
      await removeDocument(fileName);
      throw err;
    }
    await removeDocument(before?.documentFile);
    this.logger.log(`${u.id} gave their identity and tax details (PAN check: ${check.result})`);
    await this.mail(u, 'submitted', fields.panMasked);
    return (await this.mine(me))!;
  }

  // ---------------------------------------------------------------------------------------------- the reviewer

  /** GET /api/admin/verifications?status=: waiting first (oldest first), or every one of a status (newest first). */
  async list(status: VerificationStatus = 'IN_REVIEW'): Promise<VerificationSummary[]> {
    const rows = await prisma.instructorVerification.findMany({
      where: { status },
      include: { user: { select: { name: true, email: true } } },
      orderBy: status === 'IN_REVIEW' ? { submittedAt: 'asc' } : { decidedAt: 'desc' },
      take: 200,
    });
    const shared = await this.sharedPans(rows.map((r) => r.panHash));
    return rows.map((r) => this.summary(r, (shared.get(r.panHash) ?? 0) > 1));
  }

  /** How many are waiting (for the admin home page). */
  waiting(): Promise<number> {
    return prisma.instructorVerification.count({ where: { status: 'IN_REVIEW' } });
  }

  /** GET /api/admin/verifications/:userId: one instructor's details, the PAN in full. Audit-logged: it shows a PAN. */
  async detail(reviewer: SessionUser, userId: string): Promise<VerificationDetail> {
    const v = await this.find(userId);
    const samePan = await prisma.instructorVerification.findMany({
      where: { panHash: v.panHash, userId: { not: userId } },
      select: { userId: true, user: { select: { name: true, email: true } } },
    });
    const decider = v.decidedById ? await prisma.user.findUnique({ where: { id: v.decidedById }, select: { name: true } }) : null;
    await prisma.auditLog.create({ data: { actorId: reviewer.id, action: 'instructor.verification.view', targetType: 'user', targetId: userId } });
    return {
      ...this.summary(v, samePan.length > 0),
      panFull: decrypt(v.panEncrypted) ?? v.panMasked,
      gstin: v.gstin,
      panCheckName: v.panCheckName,
      panCheckedAt: iso(v.panCheckedAt),
      documentType: v.documentFile ? (v.documentType as VerificationDocumentType) : null,
      decidedBy: decider?.name ?? null,
      decisionNote: v.decisionNote,
      samePan: samePan.map((s) => ({ userId: s.userId, name: s.user.name, email: s.user.email })),
    };
  }

  /** GET /api/admin/verifications/:userId/document: the PAN card, while it is kept. */
  async document(userId: string): Promise<{ data: Buffer; type: VerificationDocumentType }> {
    const v = await this.find(userId);
    if (!v.documentFile || !DOCUMENT_FILE.test(v.documentFile))
      throw new NotFoundException({ code: VerificationErrorCode.NOT_FOUND, message: 'The copy of the PAN card was deleted when the decision was made.' });
    const data = await readFile(documentPath(v.documentFile)).catch(() => null);
    if (!data) throw new NotFoundException({ code: VerificationErrorCode.NOT_FOUND, message: 'The copy of the PAN card could not be found.' });
    return { data, type: v.documentType as VerificationDocumentType };
  }

  /** POST /api/admin/verifications/:userId/approve { note? }. */
  async approve(reviewer: SessionUser, userId: string, note?: string): Promise<VerificationDetail> {
    const v = await this.waitingOne(reviewer, userId);
    const n = this.note(note, false);
    const problem = approvalProblem(v.panCheck, n);
    if (problem) throw new BadRequestException({ code: VerificationErrorCode.CANNOT_APPROVE, message: problem });
    return this.decide(reviewer, v, 'VERIFIED', n);
  }

  /** POST /api/admin/verifications/:userId/reject { reason }: sent back; the instructor corrects and sends them again. */
  async reject(reviewer: SessionUser, userId: string, reason?: string): Promise<VerificationDetail> {
    const v = await this.waitingOne(reviewer, userId);
    return this.decide(reviewer, v, 'REJECTED', this.note(reason, true));
  }

  private async decide(reviewer: SessionUser, v: Row, status: 'VERIFIED' | 'REJECTED', note: string | null): Promise<VerificationDetail> {
    const now = new Date();
    const verified = status === 'VERIFIED';
    await prisma.$transaction([
      prisma.instructorVerification.update({
        where: { id: v.id },
        data: { status, decidedAt: now, decidedById: reviewer.id, decisionNote: note, documentFile: null, documentType: null },
      }),
      prisma.instructorProfile.updateMany({ where: { userId: v.userId }, data: { verifiedAt: verified ? now : null } }),
      prisma.auditLog.create({
        data: {
          actorId: reviewer.id,
          action: verified ? 'instructor.verification.approve' : 'instructor.verification.reject',
          targetType: 'user',
          targetId: v.userId,
          before: { status: v.status },
          after: { status, pan: v.panMasked, panCheck: v.panCheck, documentDeleted: Boolean(v.documentFile), ...(note ? { reason: note } : {}) },
        },
      }),
      prisma.notification.create({
        data: {
          userId: v.userId,
          type: verified ? 'verification.approved' : 'verification.rejected',
          title: verified ? 'Your identity and tax details are verified' : 'Please check your identity and tax details',
          body: verified ? 'Your earnings can now be paid out.' : note,
          link: '/instructor/verification',
        },
      }),
    ]);
    await removeDocument(v.documentFile);
    this.logger.log(`${reviewer.id} ${verified ? 'verified' : 'sent back'} the details of ${v.userId}`);
    await this.mail({ id: v.userId, ...v.user }, verified ? 'verified' : 'rejected', v.panMasked, note);
    return this.detail(reviewer, v.userId);
  }

  private async waitingOne(reviewer: SessionUser, userId: string): Promise<Row> {
    if (userId === reviewer.id) throw new ForbiddenException({ code: VerificationErrorCode.NOT_WAITING, message: 'You can’t decide on your own details. Ask another finance admin.' });
    const v = await this.find(userId);
    if (v.status !== 'IN_REVIEW')
      throw new ConflictException({ code: VerificationErrorCode.NOT_WAITING, message: v.status === 'VERIFIED' ? 'These details are already verified.' : 'These details were sent back; the instructor hasn’t sent them again yet.' });
    return v;
  }

  private note(text: string | undefined, required: boolean): string | null {
    const n = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!n && !required) return null;
    if (n.length < VERIFICATION_LIMITS.noteMin || n.length > VERIFICATION_LIMITS.noteMax)
      throw new BadRequestException({
        code: VerificationErrorCode.NOTE,
        message: required
          ? `Say what the instructor should correct (${VERIFICATION_LIMITS.noteMin} to ${VERIFICATION_LIMITS.noteMax} characters): they are told in an email.`
          : `A note must be ${VERIFICATION_LIMITS.noteMin} to ${VERIFICATION_LIMITS.noteMax} characters.`,
      });
    return n;
  }

  private async find(userId: string): Promise<Row> {
    const v = await prisma.instructorVerification.findUnique({ where: { userId }, include: { user: { select: { name: true, email: true } } } });
    if (!v) throw new NotFoundException({ code: VerificationErrorCode.NOT_FOUND, message: 'This instructor hasn’t given identity and tax details.' });
    return v;
  }

  /** How many accounts gave each PAN. */
  private async sharedPans(hashes: string[]): Promise<Map<string, number>> {
    const groups = await prisma.instructorVerification.groupBy({ by: ['panHash'], where: { panHash: { in: [...new Set(hashes)] } }, _count: { _all: true } });
    return new Map(groups.map((g) => [g.panHash, g._count._all]));
  }

  private summary(v: Row, panUsedElsewhere: boolean): VerificationSummary {
    return {
      userId: v.userId,
      name: v.user.name,
      email: v.user.email,
      legalName: v.legalName,
      pan: v.panMasked,
      status: v.status,
      panCheck: v.panCheck,
      panUsedElsewhere,
      submittedAt: v.submittedAt.toISOString(),
      decidedAt: iso(v.decidedAt),
    };
  }

  private async mail(u: { id: string; name: string; email: string }, outcome: 'submitted' | 'verified' | 'rejected', pan: string, reason?: string | null) {
    await this.notifications
      .sendEmail({ to: u.email, template: 'instructor-verification', data: { name: u.name, outcome, pan, reason, url: `${appUrl()}/instructor/verification` } })
      .catch((e: unknown) => this.logger.warn(`Verification email for ${u.id} was not queued: ${(e as Error).message}`));
  }
}
