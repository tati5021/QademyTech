import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { PriceTierErrorCode, priceTierProblem, tierLabel, type PriceTiersBoard, type SessionUser } from '@qademy/shared';

/** The price tiers in force, cheapest first (FR-INS-010). */
export async function priceTiers(db: Prisma.TransactionClient = prisma): Promise<number[]> {
  return (await db.priceTier.findMany({ orderBy: { amountMinor: 'asc' }, select: { amountMinor: true } })).map((t) => t.amountMinor);
}

/** Admin › Price tiers (FR-INS-010): finance and super admins add and remove the prices courses choose from. */
@Injectable()
export class PriceTiersService {
  private readonly logger = new Logger(PriceTiersService.name);

  async board(): Promise<PriceTiersBoard> {
    const [tiers, courses, drafts] = await Promise.all([
      priceTiers(),
      prisma.course.findMany({
        where: { status: 'PUBLISHED', priceMinor: { gt: 0 } },
        orderBy: [{ priceMinor: 'asc' }, { title: 'asc' }],
        select: { slug: true, title: true, priceMinor: true, instructor: { select: { name: true } } },
      }),
      prisma.courseDraft.groupBy({ by: ['priceMinor'], where: { status: { not: 'APPROVED' }, priceMinor: { gt: 0 } }, _count: { _all: true } }),
    ]);
    const draftsAt = new Map(drafts.map((d) => [d.priceMinor, d._count._all]));
    return {
      tiers: tiers.map((amountMinor) => ({ amountMinor, courses: courses.filter((c) => c.priceMinor === amountMinor).length, drafts: draftsAt.get(amountMinor) ?? 0 })),
      offTier: courses.filter((c) => !tiers.includes(c.priceMinor)).map((c) => ({ slug: c.slug, title: c.title, priceMinor: c.priceMinor, instructor: c.instructor.name })),
    };
  }

  async add(admin: SessionUser, amountMinor: number): Promise<PriceTiersBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('price-tiers'))`;
      const tiers = await priceTiers(tx);
      const problem = priceTierProblem(amountMinor, tiers);
      if (problem && tiers.includes(amountMinor)) throw new ConflictException({ code: PriceTierErrorCode.EXISTS, message: problem });
      if (problem) throw new BadRequestException({ code: PriceTierErrorCode.INVALID, message: problem });
      await tx.priceTier.create({ data: { amountMinor, createdById: admin.id } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: 'price-tier.add', targetType: 'PriceTier', targetId: String(amountMinor), after: { amountMinor } } });
    });
    this.logger.log(`${admin.id} added the price tier ${tierLabel(amountMinor)}`);
    return this.board();
  }

  /** Courses and drafts at this price keep it until it is next changed. The last tier stays, so paid courses remain possible. */
  async remove(admin: SessionUser, amountMinor: number): Promise<PriceTiersBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('price-tiers'))`;
      const tiers = await priceTiers(tx);
      if (!tiers.includes(amountMinor)) throw new NotFoundException({ code: PriceTierErrorCode.NOT_FOUND, message: `${tierLabel(amountMinor)} isn’t a tier.` });
      if (tiers.length === 1) throw new ConflictException({ code: PriceTierErrorCode.LAST, message: 'This is the only tier. Add another before removing it, or no course could be paid.' });
      await tx.priceTier.delete({ where: { amountMinor } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: 'price-tier.remove', targetType: 'PriceTier', targetId: String(amountMinor), before: { amountMinor } } });
    });
    this.logger.log(`${admin.id} removed the price tier ${tierLabel(amountMinor)}`);
    return this.board();
  }
}
