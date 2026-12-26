import type { Prisma } from '@prisma/client';

/**
 * Keep what was written about a page. A summary shows at once; one the instructor edited or hid is left as it is. New
 * practice replaces only what still waits for approval.
 */
export async function saveStudyAids(
  tx: Prisma.TransactionClient,
  at: { courseId: string; pageId: string; sourceHash: string; model: string },
  written: { kind: 'SUMMARY' | 'QUESTION' | 'CARD'; data: Prisma.InputJsonValue }[],
): Promise<void> {
  const { courseId, pageId } = at;
  if (written[0]?.kind === 'SUMMARY') {
    const old = await tx.studyAid.findFirst({ where: { courseId, pageId, kind: 'SUMMARY' } });
    if (old?.edited) return;
    const data = { ...at, kind: 'SUMMARY' as const, data: written[0].data };
    if (old) await tx.studyAid.update({ where: { id: old.id }, data });
    else await tx.studyAid.create({ data: { ...data, status: 'APPROVED' } });
    return;
  }
  await tx.studyAid.deleteMany({ where: { courseId, pageId, kind: { in: ['QUESTION', 'CARD'] }, status: 'PROPOSED' } });
  await tx.studyAid.createMany({ data: written.map((w, position) => ({ ...at, ...w, position, status: 'PROPOSED' as const })) });
}
