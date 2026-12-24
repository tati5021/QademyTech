import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { openEnrolment } from '../learning/access';
import { WISHLIST_LIMITS, WishlistErrorCode, type SessionUser, type Wishlist, type WishlistSlugs } from '@qademy/shared';
import { bestsellerIds, summarySelect, toSummary } from '../catalog/catalog.service';
import { activeSales } from './sales';
import { atRegionalPrice, regionalPrices } from './regional-prices';

/**
 * A learner's wishlist (FR-DSC-006): published courses they aren't enrolled in, newest first. A course leaves it when
 * they enrol or buy it (LearningService.enroll, CommerceService); one that is unpublished stays, unseen, until it is back.
 */
@Injectable()
export class WishlistService {
  /** GET /api/wishlist: the courses, with their cards, newest first. */
  async list(user: SessionUser): Promise<Wishlist> {
    const [items, cart, sales, best, regional] = await Promise.all([
      prisma.wishlistItem.findMany({
        where: { userId: user.id, course: { status: 'PUBLISHED' } },
        orderBy: [{ createdAt: 'desc' }, { courseId: 'asc' }],
        select: { createdAt: true, course: { select: summarySelect } },
      }),
      prisma.cartItem.findMany({ where: { userId: user.id }, select: { courseId: true } }),
      activeSales(),
      bestsellerIds(),
      regionalPrices(user.priceCountry),
    ]);
    const inCart = new Set(cart.map((c) => c.courseId));
    const bestSet = new Set(best);
    return {
      courses: items.map((i) => ({ ...toSummary(atRegionalPrice(i.course, regional), sales, bestSet), addedAt: i.createdAt.toISOString(), inCart: inCart.has(i.course.id) })),
    };
  }

  /** GET /api/wishlist/slugs: which published courses are on it, for the hearts on course cards. */
  async slugs(user: SessionUser): Promise<WishlistSlugs> {
    const items = await prisma.wishlistItem.findMany({
      where: { userId: user.id, course: { status: 'PUBLISHED' } },
      orderBy: [{ createdAt: 'desc' }, { courseId: 'asc' }],
      select: { course: { select: { slug: true } } },
    });
    return { slugs: items.map((i) => i.course.slug) };
  }

  /** PUT /api/wishlist/:slug: add a published course they aren't enrolled in. Adding it again changes nothing. */
  async add(user: SessionUser, slug: string): Promise<WishlistSlugs> {
    const course = await prisma.course.findFirst({ where: { slug, status: 'PUBLISHED' }, select: { id: true } });
    if (!course) throw new NotFoundException({ code: WishlistErrorCode.NOT_FOUND, message: 'There is no published course at this address.' });
    const [enrolled, there, count] = await Promise.all([
      openEnrolment(user.id, course.id),
      prisma.wishlistItem.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { userId: true } }),
      prisma.wishlistItem.count({ where: { userId: user.id } }),
    ]);
    if (enrolled) throw new ConflictException({ code: WishlistErrorCode.ENROLLED, message: 'You’re enrolled in this course already: it’s in My learning.' });
    if (!there) {
      if (count >= WISHLIST_LIMITS.max)
        throw new ConflictException({ code: WishlistErrorCode.FULL, message: `Your wishlist has ${WISHLIST_LIMITS.max} courses, the most it can hold. Remove one to add another.` });
      await prisma.wishlistItem.createMany({ data: [{ userId: user.id, courseId: course.id }], skipDuplicates: true });
    }
    return this.slugs(user);
  }

  /** DELETE /api/wishlist/:slug: take a course off. Taking off one that isn't there changes nothing. */
  async remove(user: SessionUser, slug: string): Promise<WishlistSlugs> {
    await prisma.wishlistItem.deleteMany({ where: { userId: user.id, course: { slug } } });
    return this.slugs(user);
  }
}
