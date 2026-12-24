import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, prisma } from '@qademy/db';
import {
  CouponErrorCode,
  couponEndsAt,
  couponLastDay,
  couponProblems,
  couponState,
  indiaDayStart,
  normalizeCouponCode,
  saleProblems,
  saleState,
  SaleErrorCode,
  type CouponsAndSales,
  type NewPlatformCoupon,
  type NewSale,
  type SessionUser,
} from '@qademy/shared';

/** Sales that can be set up and not yet over at once. */
const OPEN_SALES_MAX = 50;
/** Platform coupons running at once. */
const RUNNING_COUPONS_MAX = 100;

/**
 * Admin › Coupons and sales (FR-ADM-007): platform-wide coupons and timed sales, kept by finance and super admins.
 * Qademy pays for both: the instructor's share of each sale is worked out on the full price. Neither is deleted, since
 * orders keep them; ending one stops it from then on. Every change is in the audit log.
 */
@Injectable()
export class PromotionsService {
  private readonly logger = new Logger(PromotionsService.name);

  async board(): Promise<CouponsAndSales> {
    const now = new Date();
    const [coupons, sales, categories, sold] = await Promise.all([
      prisma.coupon.findMany({ where: { courseId: null }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { createdBy: { select: { name: true } } } }),
      prisma.sale.findMany({ orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], include: { createdBy: { select: { name: true } } } }),
      prisma.category.findMany({ where: { parentId: null }, orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, slug: true, name: true } }),
      prisma.orderItem.groupBy({ by: ['saleId'], where: { saleId: { not: null }, order: { status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } } }, _count: { _all: true, seats: true }, _sum: { seats: true } }),
    ]);
    const byId = new Map(categories.map((c) => [c.id, c]));
    const soldBy = new Map(sold.map((s) => [s.saleId, s._count._all - s._count.seats + (s._sum.seats ?? 0)]));
    return {
      coupons: coupons.map((c) => ({
        id: c.id,
        code: c.code,
        percentOff: c.percentOff,
        amountOffMinor: c.amountOffMinor,
        lastDay: c.expiresAt ? couponLastDay(c.expiresAt) : '',
        maxUses: c.maxUses ?? 0,
        usedCount: c.usedCount,
        state: couponState({ endedAt: c.endedAt, expiresAt: c.expiresAt, usedCount: c.usedCount, maxUses: c.maxUses }, now),
        createdBy: c.createdBy?.name ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
      sales: sales.map((s) => ({
        id: s.id,
        name: s.name,
        percentOff: s.percentOff,
        firstDay: couponLastDay(new Date(s.startsAt.getTime() + 1)),
        lastDay: couponLastDay(s.endsAt),
        categories: s.categoryIds.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c).map(({ slug, name }) => ({ slug, name })),
        state: saleState(s, now),
        sold: soldBy.get(s.id) ?? 0,
        createdBy: s.createdBy?.name ?? null,
      })),
      categories: categories.map(({ slug, name }) => ({ slug, name })),
    };
  }

  /** A platform-wide coupon: its discount comes off every paid course in an order (FR-ADM-007). */
  async createCoupon(admin: SessionUser, input: NewPlatformCoupon): Promise<CouponsAndSales> {
    // A platform coupon is checked as an instructor's is, without a course: an amount off still leaves ₹1 on any course.
    const problems = couponProblems({ ...input, courseSlug: '' }, null);
    if (Object.keys(problems).length) throw new BadRequestException({ code: CouponErrorCode.INVALID, message: Object.values(problems)[0], fields: problems });
    const code = normalizeCouponCode(input.code);
    const now = new Date();
    try {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('platform-coupons'))`;
        const running = await tx.coupon.count({ where: { courseId: null, endedAt: null, expiresAt: { gt: now } } });
        if (running >= RUNNING_COUPONS_MAX) {
          throw new ConflictException({ code: CouponErrorCode.TOO_MANY, message: `Up to ${RUNNING_COUPONS_MAX} platform coupons can run at once. End some first.` });
        }
        const coupon = await tx.coupon.create({
          data: { code, courseId: null, createdById: admin.id, percentOff: input.percentOff ?? null, amountOffMinor: input.amountOffMinor ?? null, expiresAt: couponEndsAt(input.lastDay), maxUses: input.maxUses },
        });
        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: 'coupon.create',
            targetType: 'Coupon',
            targetId: coupon.id,
            after: { code, percentOff: coupon.percentOff, amountOffMinor: coupon.amountOffMinor, lastDay: input.lastDay, maxUses: input.maxUses },
          },
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const message = `The code ${code} is taken. Choose another.`;
        throw new ConflictException({ code: CouponErrorCode.CODE_TAKEN, message, fields: { code: message } });
      }
      throw err;
    }
    this.logger.log(`${admin.id} made platform coupon ${code}`);
    return this.board();
  }

  async endCoupon(admin: SessionUser, id: string): Promise<CouponsAndSales> {
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon || coupon.courseId) throw new NotFoundException({ code: CouponErrorCode.NOT_FOUND, message: 'There is no such platform coupon.' });
    if (!coupon.endedAt) {
      const endedAt = new Date();
      await prisma.$transaction([
        prisma.coupon.update({ where: { id }, data: { endedAt } }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'coupon.end', targetType: 'Coupon', targetId: id, before: { code: coupon.code, endedAt: null }, after: { endedAt: endedAt.toISOString() } } }),
      ]);
    }
    return this.board();
  }

  /** A timed sale: a percentage off every paid course, or those in some top-level categories (FR-ADM-007). */
  async createSale(admin: SessionUser, input: NewSale): Promise<CouponsAndSales> {
    const categories = await prisma.category.findMany({ where: { parentId: null }, select: { id: true, slug: true } });
    const problems = saleProblems(input, categories.map((c) => c.slug));
    if (Object.keys(problems).length) throw new BadRequestException({ code: SaleErrorCode.INVALID, message: Object.values(problems)[0], fields: problems });
    const now = new Date();
    const name = input.name.trim().replace(/\s+/g, ' ');
    const categoryIds = input.categories.map((slug) => categories.find((c) => c.slug === slug)!.id);
    const sale = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sales'))`;
      const open = await tx.sale.count({ where: { endsAt: { gt: now }, endedAt: null } });
      if (open >= OPEN_SALES_MAX) throw new ConflictException({ code: SaleErrorCode.TOO_MANY, message: `Up to ${OPEN_SALES_MAX} sales can be set up at once. End some first.` });
      const made = await tx.sale.create({
        data: { name, percentOff: input.percentOff, startsAt: indiaDayStart(input.firstDay)!, endsAt: couponEndsAt(input.lastDay)!, categoryIds, createdById: admin.id },
      });
      await tx.auditLog.create({
        data: { actorId: admin.id, action: 'sale.create', targetType: 'Sale', targetId: made.id, after: { name, percentOff: input.percentOff, firstDay: input.firstDay, lastDay: input.lastDay, categories: input.categories } },
      });
      return made;
    });
    this.logger.log(`${admin.id} set up the sale ${sale.id} (${sale.percentOff}% off)`);
    return this.board();
  }

  /** End a sale now (or call off one that hasn't started). Orders already started at its prices can still be paid. */
  async endSale(admin: SessionUser, id: string): Promise<CouponsAndSales> {
    const sale = await prisma.sale.findUnique({ where: { id } });
    if (!sale) throw new NotFoundException({ code: SaleErrorCode.NOT_FOUND, message: 'There is no such sale.' });
    const now = new Date();
    if (!sale.endedAt && sale.endsAt > now) {
      await prisma.$transaction([
        prisma.sale.update({ where: { id }, data: { endedAt: now } }),
        prisma.auditLog.create({ data: { actorId: admin.id, action: 'sale.end', targetType: 'Sale', targetId: id, before: { name: sale.name, endedAt: null }, after: { endedAt: now.toISOString() } } }),
      ]);
    }
    return this.board();
  }
}

