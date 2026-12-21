import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, prisma } from '@qademy/db';
import {
  COUPON_LIMITS,
  CouponErrorCode,
  couponEndsAt,
  couponLastDay,
  couponProblems,
  couponState,
  normalizeCouponCode,
  type InstructorCoupon,
  type InstructorCoupons,
  type NewCoupon,
  type SessionUser,
} from '@qademy/shared';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

/**
 * Instructor › Coupons (FR-INS-011): an instructor's coupon codes for their own published paid courses. A coupon is
 * never deleted, since orders keep it; ending it stops it being used from then on.
 */
@Injectable()
export class CouponsService {
  private readonly logger = new Logger(CouponsService.name);

  async list(user: SessionUser): Promise<InstructorCoupons> {
    const now = new Date();
    const [rows, courses] = await Promise.all([
      prisma.coupon.findMany({
        // Coupons on the instructor's courses: also those of a course handed to them, made by whoever taught it before.
        where: { OR: [{ createdById: user.id }, { course: { instructorId: user.id } }] },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { course: { select: { slug: true, title: true, priceMinor: true, currency: true, instructorId: true } } },
      }),
      this.sellableCourses(user),
    ]);
    const coupons: InstructorCoupon[] = rows
      .filter((c) => c.course && c.course.instructorId === user.id)
      .map((c) => ({
        id: c.id,
        code: c.code,
        course: { slug: c.course!.slug, title: c.course!.title, priceMinor: c.course!.priceMinor, currency: c.course!.currency },
        percentOff: c.percentOff,
        amountOffMinor: c.amountOffMinor,
        lastDay: c.expiresAt ? couponLastDay(c.expiresAt) : '',
        maxUses: c.maxUses ?? 0,
        usedCount: c.usedCount,
        state: couponState({ endedAt: c.endedAt, expiresAt: c.expiresAt, usedCount: c.usedCount, maxUses: c.maxUses }, now),
        createdAt: c.createdAt.toISOString(),
        link: `${appUrl()}/courses/${c.course!.slug}?coupon=${encodeURIComponent(c.code)}`,
      }));
    // Running coupons first, then the rest; newest first within each.
    coupons.sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running'));
    return { coupons, courses };
  }

  /** Make a coupon for one of the instructor's published paid courses. */
  async create(user: SessionUser, input: NewCoupon): Promise<InstructorCoupons> {
    const course = typeof input.courseSlug === 'string' ? await prisma.course.findUnique({ where: { slug: input.courseSlug }, select: { id: true, instructorId: true, status: true, priceMinor: true } }) : null;
    if (!course || course.instructorId !== user.id) {
      throw new NotFoundException({ code: CouponErrorCode.COURSE_NOT_YOURS, message: 'Choose one of your published courses.' });
    }
    if (course.status !== 'PUBLISHED' || course.priceMinor <= 0) {
      throw new BadRequestException({ code: CouponErrorCode.INVALID, message: 'Coupons are for published paid courses.', fields: { courseSlug: 'Coupons are for published paid courses.' } });
    }
    const problems = couponProblems(input, course.priceMinor);
    if (Object.keys(problems).length) {
      throw new BadRequestException({ code: CouponErrorCode.INVALID, message: Object.values(problems)[0], fields: problems });
    }
    const code = normalizeCouponCode(input.code);
    const now = new Date();
    try {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`coupons:${user.id}`}))`;
        const running = await tx.coupon.count({
          where: { course: { instructorId: user.id }, endedAt: null, expiresAt: { gt: now } },
        });
        if (running >= COUPON_LIMITS.runningPerInstructor) {
          throw new ConflictException({ code: CouponErrorCode.TOO_MANY, message: `You can have up to ${COUPON_LIMITS.runningPerInstructor} coupons running. End some first.` });
        }
        await tx.coupon.create({
          data: {
            code,
            courseId: course.id,
            createdById: user.id,
            percentOff: input.percentOff ?? null,
            amountOffMinor: input.amountOffMinor ?? null,
            expiresAt: couponEndsAt(input.lastDay),
            maxUses: input.maxUses,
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
    this.logger.log(`${user.id} made coupon ${code} for course ${course.id}`);
    return this.list(user);
  }

  /** End a coupon now: it can't be used from then on. Checkouts already started with it can still be paid. */
  async end(user: SessionUser, id: string): Promise<InstructorCoupons> {
    const coupon = await prisma.coupon.findUnique({ where: { id }, select: { endedAt: true, course: { select: { instructorId: true } } } });
    if (!coupon || coupon.course?.instructorId !== user.id) throw new NotFoundException({ code: CouponErrorCode.NOT_FOUND, message: 'There is no such coupon.' });
    if (!coupon.endedAt) await prisma.coupon.update({ where: { id }, data: { endedAt: new Date() } });
    return this.list(user);
  }

  /** The instructor's published paid courses: the ones that can have coupons. */
  private async sellableCourses(user: SessionUser) {
    return prisma.course.findMany({
      where: { instructorId: user.id, status: 'PUBLISHED', priceMinor: { gt: 0 } },
      orderBy: { title: 'asc' },
      select: { slug: true, title: true, priceMinor: true, currency: true },
    });
  }
}
