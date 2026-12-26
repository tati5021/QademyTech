import { BadRequestException, Injectable, Logger, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { prisma, type Prisma } from '@qademy/db';
import {
  ALWAYS_SENT_NOTIFICATIONS,
  maskEmail,
  NOTIFICATION_TOPICS,
  notificationTopic,
  parseNotificationPrefs,
  QueueName,
  wantsNotification,
  type EmailJob,
  type PushJob,
  type NotificationChannel,
  type NotificationPrefs,
  type NotificationSettings,
  type NotificationTopicKey,
  type SessionUser,
  type UnsubscribeStatus,
} from '@qademy/shared';
import { readToken, signToken } from '../auth/signed-token';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

/** Unsubscribe links keep working for years: people unsubscribe from old emails too. */
const UNSUBSCRIBE_TTL_SECONDS = 10 * 365 * 24 * 3600;
const UNSUBSCRIBE = 'unsubscribe';

/** One notification for one person: what it says, and where it leads (a path on the site). */
export interface NotificationItem {
  userId: string;
  title: string;
  body?: string | null;
  link?: string | null;
  /** The email's button, when not "Open on Qademy". */
  ctaLabel?: string | null;
}

/**
 * Email, in-app and push notifications and preferences.
 * Requirements: FR-NOT-001..007 (see docs/ and the FRD).
 * Emails are queued here and sent by the worker (apps/worker), so requests never wait on SMTP.
 *
 * Optional notifications (FR-NOT-007) all go through notify(), which sends each one only on the channels its person
 * has left on, and gives every optional email a one-click unsubscribe link and the List-Unsubscribe headers.
 */
@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private connection?: IORedis;
  private emailQueue?: Queue<EmailJob>;
  private pushQueue?: Queue<PushJob>;

  private queue(): Queue<EmailJob> {
    if (!this.emailQueue) {
      this.connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
      this.emailQueue = new Queue<EmailJob>(QueueName.EMAIL, { connection: this.connection });
    }
    return this.emailQueue;
  }

  /** `bulk` email, such as a newsletter, waits until no other email is waiting, so it never holds up a password reset. */
  async sendEmail(job: EmailJob, { bulk = false, id }: { bulk?: boolean; id?: string } = {}): Promise<void> {
    await this.queue().add(job.template, job, { ...(bulk ? { priority: 10 } : {}), ...(id ? { jobId: id } : {}), attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 1000 });
    this.logger.log(`Queued "${job.template}" email`);
  }

  async onModuleDestroy() {
    await this.emailQueue?.close();
    await this.pushQueue?.close();
    await this.connection?.quit();
  }

  // ------------------------------------------------------------------------------------------ sending

  /**
   * Send an optional notification of `topic` to each person, on the channels they have left on: an in-app notification
   * of `type` (such as course.approved) and an email with a one-click unsubscribe link. Never throws: a notification
   * that can't be sent is logged, and the action that caused it stands.
   */
  async notify(topic: NotificationTopicKey, type: string, items: NotificationItem[]): Promise<void> {
    if (!items.length) return;
    try {
      const people = await prisma.user.findMany({
        where: { id: { in: [...new Set(items.map((i) => i.userId))] }, deletedAt: null },
        select: { id: true, name: true, email: true, marketingOptIn: true, notificationPrefs: true },
      });
      const byId = new Map(people.map((p) => [p.id, p]));
      const inApp: Prisma.NotificationCreateManyInput[] = [];
      const push: NotificationItem[] = [];
      for (const item of items) {
        const person = byId.get(item.userId);
        if (!person) continue;
        const prefs = parseNotificationPrefs(person.notificationPrefs);
        if (wantsNotification(prefs, person.marketingOptIn, topic, 'inApp')) {
          inApp.push({ userId: person.id, type, title: item.title, body: item.body ?? null, link: item.link ?? null });
        }
        if (wantsNotification(prefs, person.marketingOptIn, topic, 'push')) push.push(item);
        if (wantsNotification(prefs, person.marketingOptIn, topic, 'email')) {
          await this.sendEmail(this.optionalEmail(topic, person, item)).catch((e: unknown) => this.logger.warn(`"${type}" email for ${person.id} was not queued: ${(e as Error).message}`));
        }
      }
      if (inApp.length) await prisma.notification.createMany({ data: inApp });
      if (push.length) await this.push(push);
    } catch (err) {
      this.logger.error(`"${type}" notifications were not sent: ${(err as Error).message}`);
    }
  }

  /** To every phone signed in to the mobile app (FR-NOT-006). */
  private async push(items: NotificationItem[]): Promise<void> {
    const devices = await prisma.pushDevice.findMany({ where: { userId: { in: [...new Set(items.map((i) => i.userId))] }, session: { expiresAt: { gt: new Date() } } }, select: { token: true, userId: true } });
    if (!devices.length) return;
    const messages = items.flatMap((i) => devices.filter((d) => d.userId === i.userId).map((d) => ({ to: d.token, title: i.title, ...(i.body ? { body: i.body.slice(0, 500) } : {}), data: { link: i.link ?? null } })));
    this.queue(); // connects
    this.pushQueue ??= new Queue<PushJob>(QueueName.PUSH, { connection: this.connection! });
    for (let at = 0; at < messages.length; at += 100) {
      await this.pushQueue.add('push', { messages: messages.slice(at, at + 100) }, { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 100, removeOnFail: 100 });
    }
  }

  /** An optional email: the notification, why it was sent, and how to stop it (in the footer and the headers). */
  private optionalEmail(topic: NotificationTopicKey, person: { id: string; name: string; email: string }, item: NotificationItem): EmailJob {
    const { data, headers } = this.unsubscribeParts(topic, person.id);
    return {
      to: person.email,
      template: 'notification',
      data: {
        name: person.name,
        title: item.title,
        body: item.body ?? '',
        url: item.link ? new URL(item.link, `${appUrl()}/`).toString() : null,
        ctaLabel: item.ctaLabel ?? null,
        ...data,
      },
      headers,
    };
  }

  /** What every optional email carries: why it was sent and how to stop it, for its footer, and the unsubscribe headers. */
  unsubscribeParts(topic: NotificationTopicKey, userId: string) {
    const t = notificationTopic(topic)!;
    const token = this.unsubscribeToken(userId, topic);
    // The address mail apps POST "List-Unsubscribe=One-Click" to (RFC 8058); the site passes it to the API.
    const oneClickUrl = `${appUrl()}/unsubscribe/one-click?token=${encodeURIComponent(token)}`;
    return {
      data: {
        topic: t.label,
        reason: t.reason,
        unsubscribeUrl: `${appUrl()}/unsubscribe?token=${encodeURIComponent(token)}`,
        settingsUrl: `${appUrl()}/account#notifications`,
      },
      headers: { 'List-Unsubscribe': `<${oneClickUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    };
  }

  unsubscribeToken(userId: string, topic: NotificationTopicKey): string {
    return signToken(UNSUBSCRIBE, { u: userId, t: topic }, UNSUBSCRIBE_TTL_SECONDS);
  }

  // ------------------------------------------------------------------------------------------ choices

  /** The topics someone may choose: those for everyone, for instructors if they teach, for reviewers if they review. */
  private topicsFor(user: Pick<SessionUser, 'canTeach' | 'canReview'>) {
    return NOTIFICATION_TOPICS.filter((t) => t.audience === 'everyone' || (t.audience === 'teachers' && user.canTeach) || (t.audience === 'reviewers' && user.canReview));
  }

  async settings(user: SessionUser): Promise<NotificationSettings> {
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { marketingOptIn: true, notificationPrefs: true } });
    const prefs = parseNotificationPrefs(row.notificationPrefs);
    return {
      always: ALWAYS_SENT_NOTIFICATIONS,
      topics: this.topicsFor(user).map((t) => ({
        key: t.key,
        label: t.label,
        description: t.description,
        channels: Object.fromEntries((Object.keys(t.defaults) as NotificationChannel[]).map((ch) => [ch, wantsNotification(prefs, row.marketingOptIn, t.key, ch)])),
      })),
    };
  }

  /** Change some choices: { topics: { "<topic>": { email?: boolean, inApp?: boolean } } }. Topics not offered are refused. */
  async update(user: SessionUser, body: unknown): Promise<NotificationSettings> {
    const given = (body as { topics?: unknown } | null)?.topics;
    if (!given || typeof given !== 'object' || Array.isArray(given)) throw new BadRequestException({ code: 'BAD_PREFS', message: 'Send the choices as { topics: { … } }.' });
    const offered = new Set(this.topicsFor(user).map((t) => t.key));
    for (const key of Object.keys(given)) {
      if (!offered.has(key as NotificationTopicKey)) throw new BadRequestException({ code: 'BAD_TOPIC', message: `You can't choose "${key}" notifications.` });
    }
    const changes = parseNotificationPrefs(given);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { notificationPrefs: true } });
    await this.save(user.id, parseNotificationPrefs(row.notificationPrefs), changes);
    return this.settings(user);
  }

  /** Merge changes into someone's choices; marketing email goes to marketingOptIn, the rest to notificationPrefs. */
  private async save(userId: string, prefs: NotificationPrefs, changes: NotificationPrefs) {
    const next: NotificationPrefs = { ...prefs };
    let marketing: boolean | undefined;
    for (const [key, channels] of Object.entries(changes) as [NotificationTopicKey, Partial<Record<NotificationChannel, boolean>>][]) {
      const merged = { ...next[key], ...channels };
      if (key === 'marketing' && typeof merged.email === 'boolean') {
        marketing = merged.email;
        delete merged.email;
      }
      if (Object.keys(merged).length) next[key] = merged;
      else delete next[key];
    }
    await prisma.user.update({
      where: { id: userId },
      data: { notificationPrefs: next as Prisma.InputJsonValue, ...(marketing === undefined ? {} : { marketingOptIn: marketing }) },
    });
  }

  // ------------------------------------------------------------------------------------------ unsubscribing

  private async fromToken(token: string | undefined) {
    const value = readToken<{ u?: unknown; t?: unknown }>(UNSUBSCRIBE, token);
    const topic = typeof value?.t === 'string' ? notificationTopic(value.t) : undefined;
    if (!value || typeof value.u !== 'string' || !topic) {
      throw new NotFoundException({ code: 'BAD_UNSUBSCRIBE_LINK', message: 'This unsubscribe link is not valid. Choose what you get in Account › Notifications.' });
    }
    const user = await prisma.user.findFirst({ where: { id: value.u, deletedAt: null }, select: { id: true, email: true, marketingOptIn: true, notificationPrefs: true } });
    if (!user) throw new NotFoundException({ code: 'BAD_UNSUBSCRIBE_LINK', message: 'This account no longer exists, so it gets no emails.' });
    return { user, topic };
  }

  private status(user: { email: string; marketingOptIn: boolean; notificationPrefs: unknown }, topic: NotificationTopicKey): UnsubscribeStatus {
    return {
      topic,
      label: notificationTopic(topic)!.label,
      email: maskEmail(user.email),
      subscribed: wantsNotification(parseNotificationPrefs(user.notificationPrefs), user.marketingOptIn, topic, 'email'),
    };
  }

  /** What an unsubscribe link is for, without changing anything (link checkers open links too). */
  async unsubscribeStatus(token: string | undefined): Promise<UnsubscribeStatus> {
    const { user, topic } = await this.fromToken(token);
    return this.status(user, topic.key);
  }

  /** Turn one topic's emails off (or back on), from the link in one of its emails; no log-in needed. */
  async setSubscribed(token: string | undefined, subscribed: boolean): Promise<UnsubscribeStatus> {
    const { user, topic } = await this.fromToken(token);
    await this.save(user.id, parseNotificationPrefs(user.notificationPrefs), { [topic.key]: { email: subscribed } });
    this.logger.log(`${user.id} ${subscribed ? 'resubscribed to' : 'unsubscribed from'} "${topic.key}" emails`);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, marketingOptIn: true, notificationPrefs: true } });
    return this.status(after, topic.key);
  }
}
