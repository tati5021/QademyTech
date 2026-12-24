import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { prisma } from '@qademy/db';
import { GIFT_LIMITS, type GiftTo } from '@qademy/shared';
import { NotificationsService } from '../notifications/notifications.service';

/** Only the hash of a gift's link is kept, like a password reset link's. */
export const giftTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

/** Emails a paid gift to the person it is for (FR-PAY-010), each time with a new link. */
@Injectable()
export class GiftMailer {
  private readonly logger = new Logger(GiftMailer.name);

  constructor(private readonly notifications: NotificationsService) {}

  /** False when the gift was accepted meanwhile or has been sent as often as it can be. `to` replaces who it is for. */
  async send(orderId: string, to?: GiftTo): Promise<boolean> {
    const token = randomBytes(32).toString('base64url');
    const { count } = await prisma.gift.updateMany({
      where: { orderId, claimedAt: null, sends: { lt: GIFT_LIMITS.sends } },
      data: { tokenHash: giftTokenHash(token), sentAt: new Date(), sends: { increment: 1 }, ...(to ? { recipientEmail: to.email, recipientName: to.name, message: to.message } : {}) },
    });
    if (!count) return false;
    const gift = await prisma.gift.findUniqueOrThrow({ where: { orderId }, include: { order: { include: { user: { select: { name: true } }, items: { take: 1, include: { course: { select: { title: true } } } } } } } });
    if (!gift.recipientEmail) return false;
    await this.notifications.sendEmail({
      to: gift.recipientEmail,
      template: 'gift',
      data: { name: gift.recipientName, from: gift.order.user.name, course: gift.order.items[0].course.title, message: gift.message, url: `${appUrl()}/gifts/${token}` },
    });
    this.logger.log(`Gift ${orderId} sent (${gift.sends} of ${GIFT_LIMITS.sends})`);
    return true;
  }
}
