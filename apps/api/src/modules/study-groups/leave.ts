import type { Prisma } from '@qademy/db';

/** Wait for anyone else changing this group's members, so its size and its organiser stay right. */
export const lockGroup = (tx: Prisma.TransactionClient, groupId: string) => tx.$queryRaw`SELECT "id" FROM "StudyGroup" WHERE "id" = ${groupId} FOR UPDATE`;

/**
 * Take someone out of a study group (FR-COM-004). The last one out deletes it; when its organiser leaves, whoever has
 * been in it longest takes over, and their id is returned.
 */
export async function leaveGroup(tx: Prisma.TransactionClient, groupId: string, userId: string): Promise<{ newOwnerId: string | null }> {
  await lockGroup(tx, groupId);
  const group = await tx.studyGroup.findUnique({ where: { id: groupId }, select: { ownerId: true } });
  if (!group) return { newOwnerId: null };
  await tx.studyGroupMember.deleteMany({ where: { groupId, userId, removedAt: null } });
  const next = await tx.studyGroupMember.findFirst({ where: { groupId, removedAt: null }, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }], select: { userId: true } });
  if (!next) {
    await tx.studyGroup.delete({ where: { id: groupId } });
    return { newOwnerId: null };
  }
  if (group.ownerId !== userId) return { newOwnerId: null };
  await tx.studyGroup.update({ where: { id: groupId }, data: { ownerId: next.userId } });
  return { newOwnerId: next.userId };
}

/** Leave every group, when an account is deleted, with what they wrote in any group, left ones included. */
export async function leaveAllGroups(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const mine = await tx.studyGroupMember.findMany({ where: { userId, removedAt: null }, select: { groupId: true }, orderBy: { groupId: 'asc' } });
  for (const { groupId } of mine) await leaveGroup(tx, groupId, userId);
  await tx.studyGroupMember.deleteMany({ where: { userId } });
  await tx.studyGroupMessage.deleteMany({ where: { userId } });
}
