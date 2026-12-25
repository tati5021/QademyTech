import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { GIFT_LIMITS, GiftErrorCode, giftProblems, giftTo, type CheckoutReply, type GiftAccepted, type GiftTo, type GiftView, type SentGift, type SessionUser } from '@qademy/shared';
import { CommerceService } from './commerce.service';
import { enrolPaid } from './enrol-paid';
import { GiftMailer, giftTokenHash } from './gift-mailer';

const PAID = { status: { in: ['PAID' as const, 'PARTIALLY_REFUNDED' as const] } };
const notFound = () => new NotFoundException({ code: GiftErrorCode.NOT_FOUND, message: 'This gift link doesn’t work. If the gift was sent again, use the link in the newest email.' });
const course = { items: { take: 1, include: { course: { select: { id: true, slug: true, title: true, subtitle: true } } } } } as const;

/** Buying a course as a gift, the gifts a person bought, and accepting one (FR-PAY-010). Rules: @qademy/shared gifts.ts. */
@Injectable()
export class GiftsService {
  private readonly logger = new Logger(GiftsService.name);

  constructor(
    private readonly commerce: CommerceService,
    private readonly mailer: GiftMailer,
  ) {}

  private check(user: SessionUser, input: Partial<Record<keyof GiftTo, unknown>>): GiftTo {
    const to = giftTo(input);
    const fields = giftProblems(to, user.email);
    const [message] = Object.values(fields);
    if (message) throw new BadRequestException({ code: GiftErrorCode.INVALID, message, fields });
    return to;
  }

  /** Start paying for a course for someone else. `priceMinor` is the price the buyer saw. */
  async checkout(user: SessionUser, slug: string, priceMinor: number, input: Partial<Record<keyof GiftTo, unknown>>, ref?: string): Promise<CheckoutReply> {
    return this.commerce.startGift(user, slug, this.check(user, input), priceMinor, ref);
  }

  async sent(user: SessionUser): Promise<SentGift[]> {
    const rows = await prisma.gift.findMany({ where: { order: { userId: user.id, ...PAID } }, orderBy: { order: { paidAt: 'desc' } }, take: 100, include: { order: { include: course } } });
    return rows.map((g) => {
      const { slug, title } = g.order.items[0].course;
      return {
        id: g.orderId,
        course: { slug, title },
        to: g.recipientEmail ? { email: g.recipientEmail, name: g.recipientName, message: g.message } : null,
        boughtAt: g.order.paidAt!.toISOString(),
        sentAt: g.sentAt?.toISOString() ?? null,
        claimedAt: g.claimedAt?.toISOString() ?? null,
        sendsLeft: g.claimedAt ? 0 : Math.max(0, GIFT_LIMITS.sends - g.sends),
      };
    });
  }

  /** Send a gift nobody has accepted again, to the same address or a corrected one. The link sent before stops working. */
  async resend(user: SessionUser, id: string, input: Partial<Record<keyof GiftTo, unknown>>): Promise<SentGift[]> {
    const gift = await prisma.gift.findFirst({ where: { orderId: id, order: { userId: user.id, ...PAID } } });
    if (!gift) throw new NotFoundException({ code: GiftErrorCode.NOT_FOUND, message: 'You have no such gift.' });
    if (gift.claimedAt) throw new ConflictException({ code: GiftErrorCode.CLAIMED, message: 'This gift has been accepted already.' });
    const to = this.check(user, input);
    if (!(await this.mailer.send(id, to)))
      throw new ConflictException({ code: GiftErrorCode.TOO_MANY, message: `A gift can be sent ${GIFT_LIMITS.sends} times. If it didn’t arrive, contact support.` });
    return this.sent(user);
  }

  private find(token: string) {
    return /^[A-Za-z0-9_-]{43}$/.test(token)
      ? prisma.gift.findFirst({ where: { tokenHash: giftTokenHash(token), order: PAID }, include: { order: { include: { ...course, user: { select: { id: true, name: true, deletedAt: true } } } } } })
      : null;
  }

  async view(token: string, user: SessionUser | null): Promise<GiftView> {
    const gift = await this.find(token);
    if (!gift) throw notFound();
    const { id, ...c } = gift.order.items[0].course;
    const mine = !!user && gift.claimedById === user.id;
    const owned = !!user && !!(await prisma.enrollment.findFirst({ where: { userId: user.id, courseId: id, viaSubscription: false }, select: { id: true } }));
    return { from: gift.order.user.deletedAt ? 'Someone' : gift.order.user.name, message: gift.message, course: c, state: gift.claimedAt ? 'claimed' : 'open', signedIn: !!user, mine, owned };
  }

  /** Accept a gift: the course is this person's for good. Pressing twice is fine; a second person gets nothing. */
  async accept(token: string, user: SessionUser): Promise<GiftAccepted> {
    const gift = await this.find(token);
    if (!gift) throw notFound();
    const { id: courseId, slug, title } = gift.order.items[0].course;
    const accepted = await prisma.$transaction(async (tx) => {
      const { count } = await tx.gift.updateMany({ where: { orderId: gift.orderId, tokenHash: gift.tokenHash, claimedAt: null }, data: { claimedAt: new Date(), claimedById: user.id } });
      if (!count) return false;
      // Theirs already, also if they archived it.
      const owned = await tx.enrollment.findFirst({ where: { userId: user.id, courseId, viaSubscription: false }, select: { id: true } });
      if (owned || !(await enrolPaid(tx, user.id, courseId)))
        // Undone with the transaction, so the buyer can still send it to someone else.
        throw new ConflictException({ code: GiftErrorCode.HAVE_IT, message: `You already have this course, so the gift is still unopened. Tell the person who gave it: they can send it to someone else.` });
      return true;
    });
    if (!accepted) {
      const now = await prisma.gift.findUnique({ where: { orderId: gift.orderId }, select: { claimedAt: true, claimedById: true } });
      if (now?.claimedById === user.id) return { slug };
      if (!now?.claimedAt) throw notFound(); // sent again meanwhile
      throw new ConflictException({ code: GiftErrorCode.CLAIMED, message: 'This gift has been accepted already.' });
    }
    this.logger.log(`Gift ${gift.orderId} accepted by ${user.id}`);
    if (gift.order.user.id !== user.id && !gift.order.user.deletedAt)
      await prisma.notification
        .create({ data: { userId: gift.order.user.id, type: 'gift.accepted', title: `Your gift was accepted: ${title}`, body: gift.recipientEmail ? `The gift you sent to ${gift.recipientEmail} is open.` : null, link: '/gifts' } })
        .catch((e: unknown) => this.logger.warn(`The buyer of gift ${gift.orderId} was not told: ${(e as Error).message}`));
    return { slug };
  }
}
