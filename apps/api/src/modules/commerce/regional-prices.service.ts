import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { REGION_LIMITS, RegionalPriceErrorCode, regionProblems, type NewPriceRegion, type RegionalPricesBoard, type SessionUser } from '@qademy/shared';
import { priceTiers } from './price-tiers.service';

const include = { prices: { orderBy: { standardMinor: 'asc' }, select: { standardMinor: true, priceMinor: true } } } satisfies Prisma.PriceRegionInclude;
const notFound = () => new NotFoundException({ code: RegionalPriceErrorCode.NOT_FOUND, message: 'That region is no longer there. Reload the page.' });

/** Admin › Regional prices (FR-PAY-013). Every change replies with the page as it is now, and is in the audit log. */
@Injectable()
export class RegionalPricesService {
  private readonly logger = new Logger(RegionalPricesService.name);

  /** The prices that can be lowered: the tiers, and those of published courses not on one. `kept`: those a region has already. */
  private async standard(db: Prisma.TransactionClient, kept: number[] = []): Promise<{ amountMinor: number; courses: number }[]> {
    const [tiers, courses] = await Promise.all([priceTiers(db), db.course.groupBy({ by: ['priceMinor'], where: { status: 'PUBLISHED', priceMinor: { gt: 0 } }, _count: { _all: true } })]);
    const at = new Map(courses.map((c) => [c.priceMinor, c._count._all]));
    return [...new Set([...tiers, ...at.keys(), ...kept])].sort((a, b) => a - b).map((amountMinor) => ({ amountMinor, courses: at.get(amountMinor) ?? 0 }));
  }

  async board(): Promise<RegionalPricesBoard> {
    const [regions, orders] = await Promise.all([
      prisma.priceRegion.findMany({ orderBy: { name: 'asc' }, include }),
      prisma.order.groupBy({ by: ['priceCountry'], where: { priceCountry: { not: null }, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } }, _count: { _all: true } }),
    ]);
    const sold = new Map(orders.map((o) => [o.priceCountry, o._count._all]));
    return {
      regions: regions.map(({ id, name, countries, prices }) => ({ id, name, countries, prices, orders: countries.reduce((n, c) => n + (sold.get(c) ?? 0), 0) })),
      standard: await this.standard(prisma, regions.flatMap((r) => r.prices.map((p) => p.standardMinor))),
    };
  }

  /** Add a region, or change the one with this id. */
  async save(admin: SessionUser, id: string | null, input: NewPriceRegion): Promise<RegionalPricesBoard> {
    const region: NewPriceRegion = { name: input.name.replace(/\s+/g, ' ').trim(), countries: [...input.countries].sort(), prices: input.prices.map(({ standardMinor, priceMinor }) => ({ standardMinor, priceMinor })) };
    await prisma.$transaction(async (tx) => {
      // One change at a time, so a country can't end up in two regions.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('price-regions'))`;
      const all = await tx.priceRegion.findMany({ include });
      const before = all.find((r) => r.id === id);
      if (id && !before) throw notFound();
      if (!id && all.length >= REGION_LIMITS.regions) throw new BadRequestException({ code: RegionalPriceErrorCode.INVALID, message: `There can be at most ${REGION_LIMITS.regions} regions. Remove one first.` });
      const standard = await this.standard(tx, before?.prices.map((p) => p.standardMinor));
      const fields = regionProblems(region, all.filter((r) => r.id !== id), standard.map((s) => s.amountMinor));
      const [message] = Object.values(fields);
      if (message) throw new BadRequestException({ code: RegionalPriceErrorCode.INVALID, message, fields });
      const data = { name: region.name, countries: region.countries };
      const saved = before
        ? await tx.priceRegion.update({ where: { id: before.id }, data: { ...data, prices: { deleteMany: {}, create: region.prices } } })
        : await tx.priceRegion.create({ data: { ...data, prices: { create: region.prices } } });
      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: before ? 'price-region.update' : 'price-region.create',
          targetType: 'PriceRegion',
          targetId: saved.id,
          ...(before ? { before: { name: before.name, countries: before.countries, prices: before.prices } } : {}),
          after: { ...region } as unknown as Prisma.InputJsonValue,
        },
      });
    });
    this.logger.log(`${admin.id} saved the price region ${region.name}`);
    return this.board();
  }

  /** Its countries pay the usual prices again, at once. What was sold keeps its price. */
  async remove(admin: SessionUser, id: string): Promise<RegionalPricesBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('price-regions'))`;
      const before = await tx.priceRegion.findUnique({ where: { id }, include });
      if (!before) throw notFound();
      await tx.priceRegion.delete({ where: { id } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: 'price-region.delete', targetType: 'PriceRegion', targetId: id, before: { name: before.name, countries: before.countries, prices: before.prices } } });
    });
    return this.board();
  }
}
