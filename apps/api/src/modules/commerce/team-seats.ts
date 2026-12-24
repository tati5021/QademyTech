import type { Prisma } from '@qademy/db';
import type { SeatState } from '@qademy/shared';
import { enrolPaid } from './enrol-paid';

type Tx = Prisma.TransactionClient;

/** What someone had of a course before a seat opened it for them (CompanySeat.had). */
type Had = 'none' | 'subscription' | 'own';

/** Changes to a company's seats and people run one at a time, so no seat is given twice. */
export const lockCompany = (tx: Tx, companyId: string) => tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`;

/** Seats bought, by course: those of paid orders. */
export async function seatsBought(tx: Tx, companyId: string): Promise<Map<string, number>> {
  const rows = await tx.orderItem.groupBy({ by: ['courseId'], where: { seats: { not: null }, order: { companyId, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } } }, _sum: { seats: true } });
  return new Map(rows.map((r) => [r.courseId, r._sum.seats ?? 0]));
}

/** Seats given, by course, with those of people who have left after starting. */
export async function seatsGiven(tx: Tx, companyId: string): Promise<Map<string, number>> {
  const rows = await tx.companySeat.groupBy({ by: ['courseId'], where: { member: { companyId } }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.courseId, r._count._all]));
}

export interface SeatRow {
  memberId: string;
  courseId: string;
  had: string | null;
}
export interface SeatProgress {
  state: SeatState;
  progressPct: number | null;
  completedAt: Date | null;
}

/** How far each seat has got. `people`: the account each member joined with. */
export async function seatProgress(tx: Tx, seats: SeatRow[], people: Map<string, string | null>): Promise<Map<string, SeatProgress>> {
  const open = seats.flatMap((s) => (s.had && s.had !== 'own' && people.get(s.memberId) ? [{ ...s, userId: people.get(s.memberId)! }] : []));
  const where = { userId: { in: [...new Set(open.map((s) => s.userId))] }, courseId: { in: [...new Set(open.map((s) => s.courseId))] } };
  const enrolled = open.length ? await tx.enrollment.findMany({ where, select: { userId: true, courseId: true, progressPct: true, completedAt: true, lastLectureId: true } }) : [];
  // A page can be open without having counted towards the progress.
  const opened = open.length
    ? await tx.lectureProgress.findMany({ where: { userId: where.userId, lecture: { section: { courseId: where.courseId } } }, distinct: ['userId', 'lectureId'], select: { userId: true, lecture: { select: { section: { select: { courseId: true } } } } } })
    : [];
  const started = new Set(opened.map((o) => `${o.userId} ${o.lecture.section.courseId}`));
  const of = new Map(enrolled.map((e) => [`${e.userId} ${e.courseId}`, e]));
  return new Map(
    seats.map((s) => {
      const userId = people.get(s.memberId);
      const e = userId ? of.get(`${userId} ${s.courseId}`) : undefined;
      const state: SeatState = !s.had
        ? 'waiting'
        : s.had === 'own'
          ? 'own'
          : e?.completedAt
            ? 'completed'
            : e && (e.progressPct > 0 || e.lastLectureId || started.has(`${userId} ${s.courseId}`))
              ? 'learning'
              : 'not-started';
      const shown = state === 'waiting' || state === 'own' ? null : (e?.progressPct ?? 0);
      return [`${s.memberId} ${s.courseId}`, { state, progressPct: shown === null ? null : Math.round(shown), completedAt: state === 'completed' ? e!.completedAt : null }];
    }),
  );
}

/** Open a seat's course for the person who has it. */
export async function openSeat(tx: Tx, seat: { memberId: string; courseId: string }, userId: string): Promise<Had> {
  const before = await tx.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: seat.courseId } }, select: { viaSubscription: true } });
  const had: Had = !before ? 'none' : before.viaSubscription ? 'subscription' : 'own';
  if (had !== 'own') await enrolPaid(tx, userId, seat.courseId);
  await tx.companySeat.update({ where: { memberId_courseId: seat }, data: { had } });
  return had;
}

/** Take back a seat whose course wasn't started: the person has of the course what they had before. */
export async function closeSeat(tx: Tx, seat: SeatRow, userId: string | null): Promise<void> {
  await tx.companySeat.delete({ where: { memberId_courseId: { memberId: seat.memberId, courseId: seat.courseId } } });
  if (!userId) return;
  const where = { userId, courseId: seat.courseId };
  if (seat.had === 'subscription') await tx.enrollment.updateMany({ where, data: { viaSubscription: true } });
  if (seat.had === 'none') {
    const { count } = await tx.enrollment.deleteMany({ where });
    if (count) await tx.course.update({ where: { id: seat.courseId }, data: { enrollmentCount: { decrement: 1 } } });
  }
}

/**
 * Someone leaves a company, is removed, or deletes their account. Courses they started stay theirs and use up their seats;
 * the other seats go back. Nothing is kept of who they were. Call with the company locked.
 */
export async function endMembership(tx: Tx, member: { id: string; userId: string | null }): Promise<void> {
  const seats = await tx.companySeat.findMany({ where: { memberId: member.id } });
  const progress = await seatProgress(tx, seats, new Map([[member.id, member.userId]]));
  for (const seat of seats) {
    const { state } = progress.get(`${member.id} ${seat.courseId}`)!;
    if (state !== 'learning' && state !== 'completed') await closeSeat(tx, seat, member.userId);
  }
  await tx.companyMember.update({ where: { id: member.id }, data: { userId: null, email: null, name: null, tokenHash: null, removedAt: new Date() } });
}

/**
 * Before an account is erased (FR-ACC-008): they leave the companies whose courses they have. A company they manage stays
 * without a manager; its people keep their courses, and invitations sent still work, but nobody sees their progress.
 */
export async function leaveCompanies(tx: Tx, userId: string): Promise<void> {
  for (const m of await tx.companyMember.findMany({ where: { userId } })) {
    await lockCompany(tx, m.companyId);
    await endMembership(tx, m);
  }
  await tx.companyMember.updateMany({ where: { company: { ownerId: userId } }, data: { email: null, name: null } });
  await tx.company.updateMany({ where: { ownerId: userId }, data: { ownerId: null } });
}
