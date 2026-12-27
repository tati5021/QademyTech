import { Prisma, prisma } from '@qademy/db';
import type { InvoiceSnapshot } from '@qademy/shared';
import { leaveCompanies } from '../commerce/team-seats';
import { leaveAllGroups } from '../study-groups/leave';
import { refreshCourseRatings } from '../community/ratings';
import { removeExamPhotos, removeMedia, removeSubmissionFiles, uploadsDir } from '../media/media-store';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Remove an account's personal data (FR-ACC-008, and FR-ADM-001 when an admin deletes it): sessions, linked sign-ins,
 * password history and reset links, learning (enrolments, page progress, quiz attempts, certificates, notes), wishlist, cart,
 * notifications, reviews, answers and Q&A upvotes, study groups and what they wrote in them, assignment work and peer grades, reports, the instructor profile, the affiliate code and its clicks (FR-PAY-011), and identity and tax details (FR-ADM-009, with any PAN card waiting for review); course drafts that were never published
 * when `drafts` is set. The record stays as an anonymous "Deleted user" (deletedAt), because orders must be kept for
 * tax and the audit log keeps who did what. Invoices keep their amounts and numbers but lose the buyer's name and email (a
 * company's keep the company, FR-PAY-012).
 * The caller checks that the account may be deleted (no courses it teaches, not staff) before calling this.
 */
export async function eraseAccount(
  user: { id: string; email: string; avatarUrl: string | null },
  audit: { actorId: string; action: string; reason?: string; drafts?: boolean },
): Promise<{ ordersKept: number; coursesLeft: number }> {
  const id = user.id;
  await prisma.$transaction((tx) => leaveCompanies(tx, id)); // first, as it takes back courses they hadn't started (FR-PAY-012)
  await prisma.$transaction((tx) => leaveAllGroups(tx, id)); // and passes on the groups they ran (FR-COM-004)
  const enrolled = await prisma.enrollment.findMany({ where: { userId: id }, select: { courseId: true } });
  const reviewed = await prisma.review.findMany({ where: { userId: id }, select: { courseId: true } });
  const handedIn = await prisma.submissionFile.findMany({ where: { userId: id }, select: { file: true } });
  const examPhotos = await prisma.examPhoto.findMany({ where: { sitting: { userId: id } }, select: { file: true } });
  const votes = await prisma.qaVote.findMany({ where: { userId: id }, select: { questionId: true, answerId: true } });
  const orders = await prisma.order.count({ where: { userId: id } });
  const invoiced = await prisma.order.findMany({ where: { userId: id, invoice: { not: Prisma.AnyNull } }, select: { id: true, invoice: true, companyId: true } });
  const verification = await prisma.instructorVerification.findUnique({ where: { userId: id }, select: { documentFile: true } });
  const now = new Date();
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId: id } }),
    prisma.oAuthAccount.deleteMany({ where: { userId: id } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: id } }),
    prisma.passwordHistory.deleteMany({ where: { userId: id } }),
    prisma.emailVerification.deleteMany({ where: { email: user.email.toLowerCase() } }),
    prisma.note.deleteMany({ where: { userId: id } }),
    prisma.liveClassPlace.deleteMany({ where: { userId: id } }), // places in webinars (FR-ADV-004)
    prisma.wishlistItem.deleteMany({ where: { userId: id } }),
    prisma.learnerActivity.deleteMany({ where: { userId: id } }),
    prisma.learningReminder.deleteMany({ where: { userId: id } }),
    prisma.learningGoal.deleteMany({ where: { userId: id } }),
    prisma.learnerBadge.deleteMany({ where: { userId: id } }),
    prisma.skillTestResult.deleteMany({ where: { userId: id } }),
    prisma.careerProgress.deleteMany({ where: { userId: id } }), // projects and interview questions ticked in career tracks (FR-ADV-007)
    prisma.pathCertificate.deleteMany({ where: { userId: id } }),
    prisma.newsletterDelivery.deleteMany({ where: { userId: id } }),
    // One that Razorpay couldn't be told to end yet stays until the hourly check has done so.
    prisma.subscriptionMandate.deleteMany({ where: { userId: id, status: { not: 'ACTIVE' } } }),
    prisma.subscription.deleteMany({ where: { userId: id } }), // what was paid for it stays with its orders (FR-PAY-008)
    // Gifts (FR-PAY-010): who they were for. One not accepted yet can still be, with the link that was sent.
    prisma.gift.updateMany({ where: { OR: [{ order: { userId: id } }, { claimedById: id }] }, data: { recipientEmail: null, recipientName: null, message: null } }),
    prisma.cartItem.deleteMany({ where: { userId: id } }),
    prisma.notification.deleteMany({ where: { userId: id } }),
    prisma.quizAttempt.deleteMany({ where: { userId: id } }),
    prisma.quizStart.deleteMany({ where: { userId: id } }),
    prisma.labWork.deleteMany({ where: { userId: id } }), // tests written in hands-on labs (FR-ADV-009)
    prisma.examSitting.deleteMany({ where: { userId: id } }), // proctored exams, with their events and photos (FR-ADV-005)
    prisma.lectureProgress.deleteMany({ where: { userId: id } }),
    prisma.enrollment.deleteMany({ where: { userId: id } }), // and their certificates (cascade)
    ...enrolled.map((e) => prisma.course.update({ where: { id: e.courseId }, data: { enrollmentCount: { decrement: 1 } } })),
    // Their Q&A upvotes go, and the counts with them (FR-COM-001).
    ...votes.flatMap((v) =>
      v.questionId
        ? [prisma.question.updateMany({ where: { id: v.questionId }, data: { upvotes: { decrement: 1 } } })]
        : v.answerId
          ? [prisma.answer.updateMany({ where: { id: v.answerId }, data: { upvotes: { decrement: 1 } } })]
          : [],
    ),
    prisma.qaVote.deleteMany({ where: { userId: id } }),
    prisma.answer.deleteMany({ where: { userId: id } }),
    prisma.review.deleteMany({ where: { userId: id } }),
    // Assignments (FR-LRN-008): their work and its files, and the grades they gave others' work.
    prisma.submissionFile.deleteMany({ where: { userId: id } }),
    prisma.submission.deleteMany({ where: { userId: id } }),
    prisma.peerGrade.deleteMany({ where: { reviewerId: id } }),
    prisma.report.deleteMany({ where: { reporterId: id } }),
    prisma.instructorProfile.deleteMany({ where: { userId: id } }),
    prisma.affiliate.deleteMany({ where: { userId: id } }), // and the clicks (cascade); commissions stay with their sales
    prisma.instructorVerification.deleteMany({ where: { userId: id } }),
    prisma.twoStepChallenge.deleteMany({ where: { userId: id } }),
    prisma.twoStepBackupCode.deleteMany({ where: { userId: id } }),
    // Drafts of published versions stay as the record of what was published (and by whom).
    ...(audit.drafts ? [prisma.courseDraft.deleteMany({ where: { authorId: id, status: { not: 'APPROVED' } } })] : []),
    ...invoiced.map((o) =>
      prisma.order.update({
        where: { id: o.id },
        data: { invoice: { ...(o.invoice as unknown as InvoiceSnapshot), buyer: o.companyId ? { ...(o.invoice as unknown as InvoiceSnapshot).buyer, email: null } : { name: 'Deleted user', email: null } } as unknown as Prisma.InputJsonValue },
      }),
    ),
    prisma.user.update({
      where: { id },
      data: {
        email: `deleted-${id}@deleted.qademy.invalid`,
        name: 'Deleted user',
        passwordHash: null,
        headline: null,
        bio: null,
        avatarUrl: null,
        interests: [],
        country: null,
        currency: null,
        marketingOptIn: false,
        leaderboardJoinedAt: null,
        notificationPrefs: {},
        twoStepEnabledAt: null,
        emailVerifiedAt: null,
        suspendedAt: null,
        deletedAt: now,
      },
    }),
    prisma.auditLog.create({
      data: {
        actorId: audit.actorId,
        action: audit.action,
        targetType: 'user',
        targetId: id,
        after: { deletedAt: now.toISOString(), ordersKept: orders, coursesLeft: enrolled.length, ...(audit.reason ? { reason: audit.reason } : {}) },
      },
    }),
  ]);
  // The courses they reviewed no longer count their ratings (FR-COM-002, FR-DSC-004).
  await refreshCourseRatings(reviewed.map((r) => r.courseId));
  await removeMedia(user.avatarUrl).catch(() => undefined);
  await removeSubmissionFiles(handedIn.map((f) => f.file)).catch(() => undefined);
  await removeExamPhotos(examPhotos.map((f) => f.file)).catch(() => undefined);
  if (verification?.documentFile && /^[a-f0-9]{24}\.(jpg|png|pdf)$/.test(verification.documentFile))
    await rm(join(uploadsDir(), 'verification', verification.documentFile), { force: true }).catch(() => undefined);
  return { ordersKept: orders, coursesLeft: enrolled.length };
}
