import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  ACTIVITY_TIME_ZONE,
  audienceText,
  cleanAudience,
  cleanNewsletter,
  countryName,
  NEWSLETTER_LIMITS,
  NewsletterErrorCode as Code,
  newsletterProblem,
  todayIn,
  type EmailJob,
  type NewsletterAudience,
  type NewsletterBoard,
  type NewsletterInput,
  type SessionUser,
} from '@qademy/shared';
import { sellerSettings } from '../commerce/invoice';
import { NotificationsService } from '../notifications/notifications.service';

type Tx = Prisma.TransactionClient;
type Row = Prisma.NewsletterGetPayload<object>;

/** How many emails are handed over at a time, and how often the API looks for a newsletter whose sending was cut short. */
const BATCH = 100;
const CHECK_EVERY_MS = 60_000;

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const gone = () => new NotFoundException({ code: Code.NOT_FOUND, message: 'That newsletter is no longer here. Refresh to see the latest.' });
const notDraft = () => new ConflictException({ code: Code.NOT_DRAFT, message: 'That newsletter has been sent already. Refresh to see the latest.' });
const audienceOf = (row: { audience: Prisma.JsonValue }) => row.audience as unknown as NewsletterAudience;

/**
 * Newsletters (FR-NOT-005). Sending one lists its recipients in NewsletterDelivery, one row each, in the same step that
 * takes it out of DRAFT; then the rows are taken in batches, each marked before its email is queued. So a repeated
 * click, a second API or a restart never sends anyone a second copy, and an interrupted sending goes on by itself. Only people
 * who chose "Offers and news" are listed, and that is checked again as each email is queued.
 */
@Injectable()
export class NewslettersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NewslettersService.name);
  private timer?: NodeJS.Timeout;
  private delivering = false;

  constructor(private readonly notifications: NotificationsService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.deliver(), CHECK_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ---------------------------------------------------------------------------------------------- reading

  private async categories() {
    const rows = await prisma.category.findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }], select: { id: true, slug: true, name: true, parentId: true } });
    return rows
      .filter((c) => !c.parentId)
      .flatMap((top) => [{ slug: top.slug, name: top.name }, ...rows.filter((c) => c.parentId === top.id).map((c) => ({ slug: c.slug, name: `${top.name} › ${c.name}` }))]);
  }

  async board(): Promise<NewsletterBoard> {
    const [rows, queued, categories] = await Promise.all([
      prisma.newsletter.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
      prisma.newsletterDelivery.groupBy({ by: ['newsletterId'], where: { newsletter: { status: 'SENDING' }, queuedAt: { not: null } }, _count: { _all: true } }),
      this.categories(),
    ]);
    const done = new Map(queued.map((q) => [q.newsletterId, q._count._all]));
    const names = new Map(categories.map((c) => [c.slug, c.name]));
    return {
      categories,
      newsletters: rows.map((n) => {
        const audience = audienceOf(n);
        return {
          id: n.id,
          subject: n.subject,
          body: n.body,
          buttonLabel: n.buttonLabel,
          link: n.link,
          audience,
          audienceText: audienceText(audience, audience.category ? (names.get(audience.category) ?? null) : null, countryName),
          status: n.status,
          recipients: n.recipients,
          queued: n.status === 'SENDING' ? (done.get(n.id) ?? 0) : n.recipients,
          sentAt: n.sentAt?.toISOString() ?? null,
          updatedAt: n.updatedAt.toISOString(),
        };
      }),
    };
  }

  /** The people an audience reaches: always only those who chose offers and news, with a confirmed address and an account in use. */
  private async where(a: NewsletterAudience, db: Tx | typeof prisma = prisma): Promise<Prisma.UserWhereInput> {
    const now = new Date();
    const since = new Date(now.getTime() - NEWSLETTER_LIMITS.days * 86_400_000);
    const learned: Prisma.LearnerActivityWhereInput = { day: { gt: new Date(`${daysBefore(NEWSLETTER_LIMITS.days, now)}T00:00:00Z`) } };
    const group: Record<NewsletterAudience['group'], Prisma.UserWhereInput> = {
      everyone: {},
      new: { createdAt: { gte: since } },
      active: { activity: { some: learned } },
      away: { enrollments: { some: { createdAt: { lt: since } } }, activity: { none: learned } },
      'not-enrolled': { enrollments: { none: {} } },
      completed: { enrollments: { some: { completedAt: { not: null } } } },
      subscribers: { subscription: { accessUntil: { gt: now } } },
      'not-subscribed': { OR: [{ subscription: null }, { subscription: { accessUntil: { lte: now } } }] },
      instructors: { roles: { has: 'INSTRUCTOR' } },
    };
    const all: Prisma.UserWhereInput[] = [{ marketingOptIn: true, emailVerifiedAt: { not: null }, suspendedAt: null, deletedAt: null }, group[a.group]];
    if (a.category) {
      const category = await db.category.findUnique({ where: { slug: a.category }, select: { id: true, name: true } });
      if (!category) throw new BadRequestException({ code: Code.UNKNOWN_CATEGORY, message: 'The chosen category is no longer here. Choose another.' });
      all.push({ OR: [{ enrollments: { some: { course: { OR: [{ categoryId: category.id }, { category: { parentId: category.id } }] } } } }, { interests: { has: category.name } }] });
    }
    if (a.countries.length) all.push({ country: { in: a.countries } });
    return { AND: all };
  }

  async reach(audience: NewsletterAudience): Promise<number> {
    return prisma.user.count({ where: await this.where(cleanAudience(audience)) });
  }

  // ---------------------------------------------------------------------------------------------- writing

  private async checked(input: NewsletterInput) {
    const n = cleanNewsletter(input);
    const problem = newsletterProblem(n);
    if (problem) throw new BadRequestException({ code: Code.INVALID, message: problem });
    await this.where(n.audience); // refuses a category that isn't there
    return { ...n, audience: n.audience as unknown as Prisma.InputJsonObject };
  }

  private audit(tx: Tx, admin: SessionUser, action: string, targetId: string, before?: Prisma.InputJsonValue, after?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId: admin.id, action, targetType: 'Newsletter', targetId, before, after } });
  }

  private words = (n: Row) => ({ subject: n.subject, body: n.body, buttonLabel: n.buttonLabel, link: n.link, audience: n.audience as Prisma.InputJsonObject });

  /** A draft, locked until the transaction ends, so two people never change or send it at once. */
  private async draft(tx: Tx, id: string): Promise<Row> {
    await tx.$queryRaw`SELECT 1 FROM "Newsletter" WHERE "id" = ${id} FOR UPDATE`;
    const row = await tx.newsletter.findUnique({ where: { id } });
    if (!row) throw gone();
    if (row.status !== 'DRAFT') throw notDraft();
    return row;
  }

  async add(admin: SessionUser, input: NewsletterInput): Promise<NewsletterBoard> {
    const data = await this.checked(input);
    if ((await prisma.newsletter.count()) >= NEWSLETTER_LIMITS.newsletters) {
      throw new ConflictException({ code: Code.LIMIT, message: `There can be at most ${NEWSLETTER_LIMITS.newsletters} newsletters. Delete a draft first.` });
    }
    await prisma.$transaction(async (tx) => {
      const row = await tx.newsletter.create({ data });
      await this.audit(tx, admin, 'newsletter.create', row.id, undefined, data);
    });
    return this.board();
  }

  async update(admin: SessionUser, id: string, input: NewsletterInput): Promise<NewsletterBoard> {
    const data = await this.checked(input);
    await prisma.$transaction(async (tx) => {
      const old = await this.draft(tx, id);
      await tx.newsletter.update({ where: { id }, data });
      await this.audit(tx, admin, 'newsletter.update', id, this.words(old), data);
    });
    return this.board();
  }

  /** Only drafts can be deleted: what was sent stays on record. */
  async remove(admin: SessionUser, id: string): Promise<NewsletterBoard> {
    await prisma.$transaction(async (tx) => {
      const old = await this.draft(tx, id);
      await tx.newsletter.delete({ where: { id } });
      await this.audit(tx, admin, 'newsletter.delete', id, this.words(old));
    });
    return this.board();
  }

  // ---------------------------------------------------------------------------------------------- sending

  private email(n: Row, to: { id: string; name: string; email: string }, test = false): EmailJob {
    const seller = sellerSettings();
    const { data, headers } = this.notifications.unsubscribeParts('marketing', to.id);
    return {
      to: to.email,
      template: 'newsletter',
      data: {
        ...data,
        name: to.name,
        subject: n.subject,
        test,
        body: n.body,
        buttonLabel: n.buttonLabel,
        url: n.link ? `${appUrl()}${n.link}` : null,
        // Laws on marketing email ask for the sender's name and postal address.
        sender: [seller.legalName, ...(seller.address?.split('|') ?? [])].map((s) => s.trim()).filter(Boolean).join(', '),
      },
      headers,
    };
  }

  async test(admin: SessionUser, id: string): Promise<{ sentTo: string }> {
    const row = await prisma.newsletter.findUnique({ where: { id } });
    if (!row) throw gone();
    await this.notifications.sendEmail(this.email(row, admin, true));
    return { sentTo: admin.email };
  }

  async send(admin: SessionUser, id: string): Promise<NewsletterBoard> {
    await prisma.$transaction(
      async (tx) => {
        const row = await this.draft(tx, id);
        const people = await tx.user.findMany({ where: await this.where(audienceOf(row), tx), select: { id: true } });
        if (!people.length) throw new ConflictException({ code: Code.NOBODY, message: 'Nobody in this audience has chosen to get offers and news. Choose a wider one.' });
        for (let i = 0; i < people.length; i += 5000) {
          await tx.newsletterDelivery.createMany({ data: people.slice(i, i + 5000).map((p) => ({ newsletterId: id, userId: p.id })) });
        }
        await tx.newsletter.update({ where: { id }, data: { status: 'SENDING', recipients: people.length, sentAt: new Date() } });
        await this.audit(tx, admin, 'newsletter.send', id, undefined, { subject: row.subject, audience: row.audience as Prisma.InputJsonObject, recipients: people.length });
      },
      { timeout: 60_000 },
    );
    void this.deliver();
    return this.board();
  }

  /** Stop one that is still being sent: nobody else gets it. */
  async stop(admin: SessionUser, id: string): Promise<NewsletterBoard> {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.newsletter.updateMany({ where: { id, status: 'SENDING' }, data: { status: 'STOPPED' } });
      if (!count) throw new ConflictException({ code: Code.NOT_SENDING, message: 'That newsletter isn’t being sent now. Refresh to see the latest.' });
      await tx.newsletterDelivery.deleteMany({ where: { newsletterId: id, queuedAt: null } });
      const recipients = await tx.newsletterDelivery.count({ where: { newsletterId: id } });
      const { subject } = await tx.newsletter.update({ where: { id }, data: { recipients }, select: { subject: true } });
      await this.audit(tx, admin, 'newsletter.stop', id, undefined, { subject, recipients });
    });
    return this.board();
  }

  /** Queue the emails still to go, of every newsletter being sent. Never throws: the next look goes on with the rest. */
  private async deliver(): Promise<void> {
    if (this.delivering) return;
    this.delivering = true;
    try {
      while (await this.deliverBatch());
      // Those with none left are sent. Their count leaves out people who unsubscribed meanwhile.
      const finished = await prisma.newsletter.findMany({ where: { status: 'SENDING', deliveries: { none: { queuedAt: null } } }, select: { id: true, _count: { select: { deliveries: true } } } });
      for (const n of finished) {
        await prisma.newsletter.updateMany({ where: { id: n.id, status: 'SENDING' }, data: { status: 'SENT', recipients: n._count.deliveries } });
        this.logger.log(`Newsletter ${n.id} sent to ${n._count.deliveries} people`);
      }
    } catch (err) {
      this.logger.error(`Newsletters were not all sent, trying again in a minute: ${(err as Error).message}`);
    } finally {
      this.delivering = false;
    }
  }

  /** Returns whether there was anything to do. */
  private async deliverBatch(): Promise<boolean> {
    // Marked before they are queued: a crash in between may lose an email, but never sends one twice.
    const taken = await prisma.$queryRaw<{ newsletterId: string; userId: string }[]>`
      UPDATE "NewsletterDelivery" d SET "queuedAt" = (now() AT TIME ZONE 'UTC')
      FROM (
        SELECT x."newsletterId", x."userId" FROM "NewsletterDelivery" x
        JOIN "Newsletter" n ON n."id" = x."newsletterId"
        WHERE n."status" = 'SENDING' AND x."queuedAt" IS NULL
        LIMIT ${BATCH} FOR UPDATE OF x SKIP LOCKED
      ) t
      WHERE d."newsletterId" = t."newsletterId" AND d."userId" = t."userId"
      RETURNING d."newsletterId", d."userId"`;
    if (!taken.length) return false;
    const [letters, people] = await Promise.all([
      prisma.newsletter.findMany({ where: { id: { in: [...new Set(taken.map((t) => t.newsletterId))] } } }),
      prisma.user.findMany({ where: { id: { in: taken.map((t) => t.userId) }, marketingOptIn: true, suspendedAt: null, deletedAt: null }, select: { id: true, name: true, email: true } }),
    ]);
    const letter = new Map(letters.map((l) => [l.id, l]));
    const person = new Map(people.map((p) => [p.id, p]));
    for (const [i, t] of taken.entries()) {
      const n = letter.get(t.newsletterId);
      const to = person.get(t.userId);
      try {
        // The id keeps the queue from taking the same email twice, should it fail after taking it.
        if (n && to) await this.notifications.sendEmail(this.email(n, to), { bulk: true, id: `newsletter-${n.id}-${to.id}` });
        else await prisma.newsletterDelivery.deleteMany({ where: t }); // unsubscribed, suspended or deleted since
      } catch (err) {
        // The queue is down: the rest of the batch waits for the next look.
        await prisma.newsletterDelivery.updateMany({ where: { OR: taken.slice(i), newsletter: { status: 'SENDING' } }, data: { queuedAt: null } });
        throw err;
      }
    }
    return true;
  }
}

/** The day `n` days before today, in India time like LearnerActivity's days. */
function daysBefore(n: number, now: Date): string {
  const today = todayIn(ACTIVITY_TIME_ZONE, now);
  return new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}
