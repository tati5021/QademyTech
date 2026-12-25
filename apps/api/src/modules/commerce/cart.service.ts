import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { CART_LIMIT, type Cart, type CartItem, type CheckoutReply, type SessionUser } from '@qademy/shared';
import { CommerceService } from './commerce.service';
import { activeSales, courseSale, topCategoryOf } from './sales';
import { atRegionalPrice, regionalPrices } from './regional-prices';

/**
 * The learner's cart (FR-PAY-001): paid courses to buy together in one payment. Prices are always the courses' current
 * ones; the price when a course was added is kept only to say that it changed. A course leaves the cart when the learner
 * gets it, whichever way (CommerceService.fulfil, LearningService.enroll).
 */
@Injectable()
export class CartService {
  constructor(private readonly commerce: CommerceService) {}

  async read(user: SessionUser): Promise<Cart> {
    const rows = await prisma.cartItem.findMany({
      // A course the learner already has is never offered for sale again.
      where: { userId: user.id, course: { enrollments: { none: { userId: user.id, viaSubscription: false } } } },
      orderBy: { createdAt: 'asc' },
      include: {
        course: {
          select: { slug: true, title: true, status: true, priceMinor: true, currency: true, level: true, thumbnailUrl: true, inSales: true, instructor: { select: { name: true } }, category: { select: { slug: true, id: true, parentId: true } } },
        },
      },
    });
    const [sales, regional] = await Promise.all([activeSales(), regionalPrices(user.priceCountry)]);
    const items: CartItem[] = rows.map(({ course, priceMinor }) => {
      const c = atRegionalPrice(course, regional);
      const state = c.status !== 'PUBLISHED' ? 'unavailable' : c.priceMinor <= 0 ? 'free' : 'buy';
      return {
        slug: c.slug,
        title: c.title,
        instructor: c.instructor.name,
        level: c.level,
        subcategory: c.category?.slug ?? null,
        thumbnailUrl: c.thumbnailUrl,
        state,
        priceMinor: c.priceMinor,
        currency: c.currency,
        previousPriceMinor: state === 'buy' && priceMinor !== c.priceMinor ? priceMinor : null,
        sale: state === 'buy' ? courseSale({ priceMinor: c.priceMinor, topCategoryId: topCategoryOf(c.category), inSales: c.inSales }, sales) : null,
      };
    });
    const buy = items.filter((i) => i.state === 'buy');
    // During a sale (FR-ADM-007) the total is at the sale prices.
    return { items, count: items.length, totalMinor: buy.reduce((sum, i) => sum + (i.sale?.priceMinor ?? i.priceMinor), 0), currency: buy[0]?.currency ?? 'INR' };
  }

  /** Put a paid course in the cart. Adding it again changes nothing. */
  async add(user: SessionUser, slug: string): Promise<Cart> {
    const course = await this.commerce.sellable(user, slug);
    const key = { userId_courseId: { userId: user.id, courseId: course.id } };
    if (!(await prisma.cartItem.findUnique({ where: key }))) {
      if ((await this.read(user)).count >= CART_LIMIT) {
        throw new ConflictException({ code: 'CART_FULL', message: `Your cart is full: it holds up to ${CART_LIMIT} courses. Buy or remove some first.` });
      }
      await prisma.cartItem.upsert({ where: key, create: { userId: user.id, courseId: course.id, priceMinor: course.priceMinor }, update: {} });
    }
    return this.read(user);
  }

  /** Take a course out of the cart (also one that is no longer published). Not in the cart: nothing changes. */
  async remove(user: SessionUser, slug: string): Promise<Cart> {
    await prisma.cartItem.deleteMany({ where: { userId: user.id, course: { slug } } });
    return this.read(user);
  }

  /**
   * Pay for every course in the cart that can be bought, in one payment. The browser says which courses and total the
   * learner saw: when a price or the cart has changed since, nothing is started and they see the new cart first.
   */
  async checkout(user: SessionUser, seen: { slugs: string[]; totalMinor: number; coupon?: string | null }, ref?: string): Promise<CheckoutReply> {
    const cart = await this.read(user);
    const buy = cart.items.filter((i) => i.state === 'buy');
    // With a coupon the learner saw a lower total; start() checks it against the coupon's discount.
    const same = (seen.coupon || seen.totalMinor === cart.totalMinor) && [...seen.slugs].sort().join() === buy.map((i) => i.slug).sort().join();
    if (!same) throw new ConflictException({ code: 'CART_CHANGED', message: 'Your cart has changed. Check the courses and the total, then try again.' });
    if (!buy.length) throw new BadRequestException({ code: 'CART_EMPTY', message: 'There is nothing to buy in your cart.' });
    if (new Set(buy.map((i) => i.currency)).size > 1) {
      throw new BadRequestException({ code: 'CART_CURRENCIES', message: 'These courses are sold in different currencies. Buy them one at a time.' });
    }
    const courses = await Promise.all(buy.map((i) => this.commerce.sellable(user, i.slug)));
    // Read again just above, and with the coupon's discount: a price changed in this very moment must not be charged unseen.
    return this.commerce.start(user, courses, { coupon: seen.coupon, expectTotalMinor: seen.totalMinor, ref });
  }
}
