import type { Prisma } from '@qademy/db';

/**
 * Give someone a course that was paid for, by them or as a gift to them (FR-PAY-001, FR-PAY-010): enrol them, or make a
 * course they joined through a subscription, or archived, fully theirs, with the progress they made. It leaves their
 * wishlist and cart. False when it was already theirs.
 */
export async function enrolPaid(tx: Prisma.TransactionClient, userId: string, courseId: string): Promise<boolean> {
  await tx.wishlistItem.deleteMany({ where: { userId, courseId } }); // FR-DSC-006
  await tx.cartItem.deleteMany({ where: { userId, courseId } });
  const existing = await tx.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
  if (!existing) {
    await tx.enrollment.create({ data: { userId, courseId } });
    await tx.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
    return true;
  }
  if (!existing.archivedAt && !existing.viaSubscription) return false;
  await tx.enrollment.update({ where: { id: existing.id }, data: { archivedAt: null, viaSubscription: false } });
  return true;
}
