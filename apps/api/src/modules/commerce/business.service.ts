import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { prisma, type Company, type Prisma } from '@qademy/db';
import {
  BUSINESS_LIMITS,
  BusinessErrorCode,
  canTakeBack,
  companyDetails,
  companyProblems,
  formatInZone,
  parseInvitees,
  SEAT_STATE_LABEL,
  seatCount,
  seatProblem,
  type BusinessView,
  type CheckoutReply,
  type SeatQuote,
  type SeatRequest,
  type SessionUser,
  type TeamInviteView,
  type TeamMember,
} from '@qademy/shared';
import { csvCell } from '../../csv';
import { NotificationsService } from '../notifications/notifications.service';
import { CommerceService } from './commerce.service';
import { closeSeat, endMembership, lockCompany, openSeat, seatProgress, seatsBought, seatsGiven } from './team-seats';

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const invalid = (message: string, fields?: Record<string, string>) => new BadRequestException({ code: BusinessErrorCode.INVALID, message, ...(fields ? { fields } : {}) });
const courseFields = { select: { slug: true, title: true } } as const;
const noInvite = () => new NotFoundException({ code: BusinessErrorCode.INVITE_NOT_FOUND, message: 'This invitation doesn’t work. If it was sent again, use the link in the newest email.' });

/** Seats a company buys for its employees (FR-PAY-012). Rules: @qademy/shared business.ts; what a seat does: team-seats.ts. */
@Injectable()
export class BusinessService {
  private readonly logger = new Logger(BusinessService.name);

  constructor(
    private readonly commerce: CommerceService,
    private readonly notifications: NotificationsService,
  ) {}

  // -------------------------------------------------------------------------------------------- the company

  async view(user: SessionUser): Promise<BusinessView> {
    const [company, memberships] = await Promise.all([
      prisma.company.findUnique({ where: { ownerId: user.id } }),
      prisma.companyMember.findMany({ where: { userId: user.id }, orderBy: { joinedAt: 'desc' }, include: { company: true, seats: { include: { course: courseFields } } } }),
    ]);
    return {
      company: company && { name: company.name, gstin: company.gstin, address: company.address },
      ...(company ? await this.team(company.id) : { courses: [], members: [] }),
      memberships: memberships.map((m) => ({ id: m.id, company: m.company.name, joinedAt: m.joinedAt!.toISOString(), courses: m.seats.filter((s) => s.had !== 'own').map((s) => s.course) })),
    };
  }

  private async team(companyId: string): Promise<Pick<BusinessView, 'courses' | 'members'>> {
    const [bought, rows] = await Promise.all([
      seatsBought(prisma, companyId),
      prisma.companyMember.findMany({
        where: { companyId },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: { user: { select: { name: true } }, seats: { orderBy: { givenAt: 'asc' }, include: { course: courseFields } } },
      }),
    ]);
    const seats = rows.flatMap((m) => m.seats);
    const progress = await seatProgress(prisma, seats, new Map(rows.map((m) => [m.id, m.userId])));
    const members: TeamMember[] = rows
      .filter((m) => !m.removedAt)
      .map((m) => ({
        id: m.id,
        email: m.email,
        name: m.user?.name ?? m.name,
        sentAt: m.sentAt?.toISOString() ?? null,
        joinedAt: m.joinedAt?.toISOString() ?? null,
        sendsLeft: m.joinedAt ? 0 : Math.max(0, BUSINESS_LIMITS.sends - m.sends),
        seats: m.seats.map((s) => {
          const p = progress.get(`${m.id} ${s.courseId}`)!;
          return { ...s.course, state: p.state, progressPct: p.progressPct, givenAt: s.givenAt.toISOString(), completedAt: p.completedAt?.toISOString() ?? null };
        }),
      }));
    const courses = await prisma.course.findMany({ where: { id: { in: [...bought.keys()] } }, orderBy: { title: 'asc' }, select: { id: true, slug: true, title: true } });
    return {
      members,
      courses: courses.map(({ id, slug, title }) => {
        const states = members.flatMap((m) => m.seats.filter((s) => s.slug === slug).map((s) => s.state));
        const completed = states.filter((s) => s === 'completed').length;
        return { slug, title, bought: bought.get(id)!, left: bought.get(id)! - seats.filter((s) => s.courseId === id).length, started: completed + states.filter((s) => s === 'learning').length, completed };
      }),
    };
  }

  private async companyOf(user: SessionUser): Promise<Company> {
    const company = await prisma.company.findUnique({ where: { ownerId: user.id } });
    if (!company) throw new NotFoundException({ code: BusinessErrorCode.NO_COMPANY, message: 'Set up your company first.' });
    return company;
  }

  /** Set up the person's company, or change its details. Invoices already issued stay as they are. */
  async saveCompany(user: SessionUser, input: Parameters<typeof companyDetails>[0]): Promise<BusinessView> {
    const details = companyDetails(input);
    const fields = companyProblems(details);
    const [message] = Object.values(fields);
    if (message) throw invalid(message, fields);
    await prisma.company.upsert({ where: { ownerId: user.id }, create: { ownerId: user.id, ...details }, update: details });
    return this.view(user);
  }

  // ------------------------------------------------------------------------------------------------- buying

  private seatRequests(items: SeatRequest[]) {
    const problem = seatProblem(items);
    if (problem) throw invalid(problem);
    return items;
  }

  async quote(user: SessionUser, items: SeatRequest[]): Promise<SeatQuote> {
    const { courses, priced } = await this.commerce.priceSeats(user, this.seatRequests(items));
    return {
      lines: priced.courses.map((c) => {
        const n = c.seats!;
        const totalMinor = c.priceMinor - c.discountMinor;
        return { slug: c.slug, title: c.title, seats: n, usualMinor: c.priceMinor / n, unitMinor: totalMinor / n, sale: c.sale?.name ?? null, totalMinor };
      }),
      totalMinor: priced.totalMinor,
      currency: courses[0].currency,
    };
  }

  /** Start paying for seats. `totalMinor` is the total the buyer saw. */
  async checkout(user: SessionUser, items: SeatRequest[], totalMinor: number, ref?: string): Promise<CheckoutReply> {
    const company = await this.companyOf(user);
    const { courses, priced } = await this.commerce.priceSeats(user, this.seatRequests(items));
    if (priced.totalMinor > BUSINESS_LIMITS.orderMinor)
      throw invalid(`One payment can be at most ₹${(BUSINESS_LIMITS.orderMinor / 100).toLocaleString('en-IN')}. Buy the seats in several payments.`);
    return this.commerce.startSeats(user, company, courses, totalMinor, ref);
  }

  // ------------------------------------------------------------------------------------------------- people

  /** The courses asked for, each with at least `each` seats left. Call with the company locked. */
  private async freeSeats(tx: Prisma.TransactionClient, companyId: string, slugs: string[], each: number) {
    const courses = await tx.course.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, title: true } });
    if (courses.length !== new Set(slugs).size) throw invalid('Choose from the courses you have seats for.');
    const [bought, given] = [await seatsBought(tx, companyId), await seatsGiven(tx, companyId)];
    for (const c of courses) {
      const left = (bought.get(c.id) ?? 0) - (given.get(c.id) ?? 0);
      if (left < each) throw new ConflictException({ code: BusinessErrorCode.NO_SEATS, message: `${c.title} has ${left <= 0 ? 'no seats' : `only ${seatCount(left)}`} left, and this needs ${each}. Buy more seats, or take back ones not used.` });
    }
    return courses;
  }

  /** Invite people, each with a seat in every course chosen: all of them, or nobody. */
  async invite(user: SessionUser, text: string, slugs: string[]): Promise<BusinessView> {
    const company = await this.companyOf(user);
    const { people, wrong } = parseInvitees(text);
    if (wrong.length) throw invalid(`Not a full email address: ${wrong.slice(0, 3).join(', ').slice(0, 200)}.`, { people: `Correct ${wrong.length === 1 ? 'this address' : 'these addresses'}: ${wrong.slice(0, 5).join(', ').slice(0, 300)}` });
    if (!people.length) throw invalid('Enter at least one email address.', { people: 'Enter at least one email address.' });
    if (people.length > BUSINESS_LIMITS.invitesAtOnce) throw invalid(`Invite at most ${BUSINESS_LIMITS.invitesAtOnce} people at a time.`, { people: `Invite at most ${BUSINESS_LIMITS.invitesAtOnce} people at a time.` });
    if (!slugs.length) throw invalid('Choose at least one course.', { courses: 'Choose at least one course.' });

    const ids = await prisma.$transaction(async (tx) => {
      await lockCompany(tx, company.id);
      const known = await tx.companyMember.findMany({ where: { companyId: company.id, email: { in: people.map((p) => p.email) } }, select: { email: true } });
      if (known.length) {
        const message = `Invited already: ${known.slice(0, 5).map((k) => k.email).join(', ')}. Give them courses in the list of people.`;
        throw invalid(message, { people: message });
      }
      const today = await tx.companyMember.count({ where: { companyId: company.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
      if (today + people.length > BUSINESS_LIMITS.invitesPerDay) throw new ConflictException({ code: BusinessErrorCode.TOO_MANY, message: `A company can invite ${BUSINESS_LIMITS.invitesPerDay} people in 24 hours. Try again tomorrow.` });
      const courses = await this.freeSeats(tx, company.id, slugs, people.length);
      const made: string[] = [];
      for (const p of people) {
        const { id } = await tx.companyMember.create({ data: { companyId: company.id, ...p, seats: { create: courses.map((c) => ({ courseId: c.id })) } } });
        made.push(id);
      }
      return made;
    });
    // One that fails shows as not sent yet, and can be sent from the list.
    for (const id of ids) await this.sendInvite(id, user).catch((e: unknown) => this.logger.error(`Invitation ${id} not sent: ${(e as Error).message}`));
    return this.view(user);
  }

  /** Email an invitation with a new link; the one sent before stops working. False when it was sent as often as it can be. */
  private async sendInvite(memberId: string, from: SessionUser): Promise<boolean> {
    const token = randomBytes(32).toString('base64url');
    const { count } = await prisma.companyMember.updateMany({
      where: { id: memberId, joinedAt: null, removedAt: null, sends: { lt: BUSINESS_LIMITS.sends } },
      data: { tokenHash: tokenHash(token), sentAt: new Date(), sends: { increment: 1 } },
    });
    if (!count) return false;
    const m = await prisma.companyMember.findUniqueOrThrow({ where: { id: memberId }, include: { company: true, seats: { include: { course: courseFields } } } });
    if (!m.email) return false;
    await this.notifications.sendEmail({
      to: m.email,
      template: 'team-invite',
      data: { name: m.name, from: from.name, company: m.company.name, courses: m.seats.map((s) => s.course.title), url: `${appUrl()}/business/join/${token}` },
    });
    return true;
  }

  private async member(user: SessionUser, id: string) {
    const company = await this.companyOf(user);
    const member = await prisma.companyMember.findFirst({ where: { id, companyId: company.id, removedAt: null } });
    if (!member) throw new NotFoundException({ code: BusinessErrorCode.MEMBER_NOT_FOUND, message: 'This person isn’t in your team any more. Reload the page.' });
    return member;
  }

  async resend(user: SessionUser, id: string): Promise<BusinessView> {
    const member = await this.member(user, id);
    if (member.joinedAt) throw new ConflictException({ code: BusinessErrorCode.INVITE_USED, message: 'They have joined already.' });
    if (!(await this.sendInvite(id, user))) throw new ConflictException({ code: BusinessErrorCode.TOO_MANY, message: `An invitation can be sent ${BUSINESS_LIMITS.sends} times. Check the address: remove this person and invite them again if it is wrong.` });
    return this.view(user);
  }

  /** Give someone seats in more courses. Once they have joined, the courses open at once, and Qademy tells them. */
  async give(user: SessionUser, id: string, slugs: string[]): Promise<BusinessView> {
    const { companyId } = await this.member(user, id);
    if (!slugs.length) throw invalid('Choose at least one course.');
    const told = await prisma.$transaction(async (tx) => {
      await lockCompany(tx, companyId);
      const member = await tx.companyMember.findFirst({ where: { id, removedAt: null }, include: { seats: { include: { course: courseFields } }, company: true } });
      if (!member) throw new NotFoundException({ code: BusinessErrorCode.MEMBER_NOT_FOUND, message: 'This person isn’t in your team any more. Reload the page.' });
      const wanted = slugs.filter((s) => !member.seats.some((x) => x.course.slug === s));
      if (!wanted.length) return null; // pressed twice
      const courses = await this.freeSeats(tx, companyId, wanted, 1);
      const opened: string[] = [];
      for (const c of courses) {
        await tx.companySeat.create({ data: { memberId: id, courseId: c.id } });
        if (member.userId && (await openSeat(tx, { memberId: id, courseId: c.id }, member.userId)) !== 'own') opened.push(c.title);
      }
      return member.userId && opened.length ? { userId: member.userId, company: member.company.name, opened } : null;
    });
    if (told)
      await prisma.notification
        .create({ data: { userId: told.userId, type: 'team.course', title: `${told.company} gave you ${told.opened.length === 1 ? `a course: ${told.opened[0]}` : `${told.opened.length} courses`}`, body: told.opened.length > 1 ? told.opened.join(', ').slice(0, 500) : null, link: '/my-learning' } })
        .catch((e: unknown) => this.logger.warn(`Member ${id} was not told of new courses: ${(e as Error).message}`));
    return this.view(user);
  }

  /** Take back a seat whose course wasn't started. */
  async takeBack(user: SessionUser, id: string, slug: string): Promise<BusinessView> {
    const { companyId } = await this.member(user, id);
    await prisma.$transaction(async (tx) => {
      await lockCompany(tx, companyId);
      const seat = await tx.companySeat.findFirst({ where: { memberId: id, course: { slug }, member: { removedAt: null } }, include: { member: true, course: courseFields } });
      if (!seat) return; // pressed twice
      const progress = await seatProgress(tx, [seat], new Map([[id, seat.member.userId]]));
      if (!canTakeBack(progress.get(`${id} ${seat.courseId}`)!.state)) throw new ConflictException({ code: BusinessErrorCode.SEAT_USED, message: `They have started ${seat.course.title}, so this seat is used.` });
      await closeSeat(tx, seat, seat.member.userId);
    });
    return this.view(user);
  }

  async remove(user: SessionUser, id: string): Promise<BusinessView> {
    await this.end((await this.member(user, id)).companyId, id);
    return this.view(user);
  }

  /** An employee leaves: courses they started stay theirs. */
  async leave(user: SessionUser, id: string): Promise<BusinessView> {
    const member = await prisma.companyMember.findFirst({ where: { id, userId: user.id } });
    if (!member) throw new NotFoundException({ code: BusinessErrorCode.MEMBER_NOT_FOUND, message: 'You are not in this team.' });
    await this.end(member.companyId, id);
    return this.view(user);
  }

  private end(companyId: string, memberId: string) {
    return prisma.$transaction(async (tx) => {
      await lockCompany(tx, companyId);
      const member = await tx.companyMember.findFirst({ where: { id: memberId, removedAt: null } });
      if (member) await endMembership(tx, member);
    });
  }

  /** The team's progress, one row for each seat given, as CSV. */
  async report(user: SessionUser): Promise<string> {
    const company = await this.companyOf(user);
    const { members } = await this.team(company.id);
    const day = (iso: string | null) => (iso ? formatInZone(iso, 'date', user.timeZone) : '');
    const head = ['Name', 'Email', 'Course', 'Given', 'Joined', 'State', 'Progress %', 'Completed'];
    const lines = members.flatMap((m) =>
      m.seats.map((s) => [m.name, m.email, s.title, day(s.givenAt), day(m.joinedAt), SEAT_STATE_LABEL[s.state], s.progressPct ?? '', day(s.completedAt)].map(csvCell).join(',')),
    );
    return `\uFEFF${[head.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`;
  }

  // ------------------------------------------------------------------------------------------------ joining

  private find(token: string) {
    return /^[A-Za-z0-9_-]{43}$/.test(token)
      ? prisma.companyMember.findUnique({ where: { tokenHash: tokenHash(token) }, include: { company: { include: { owner: { select: { name: true } } } }, seats: { orderBy: { givenAt: 'asc' }, include: { course: courseFields } } } })
      : null;
  }

  async invitation(token: string, user: SessionUser | null): Promise<TeamInviteView> {
    const m = await this.find(token);
    if (!m) throw noInvite();
    return { company: m.company.name, from: m.company.owner?.name ?? m.company.name, courses: m.seats.map((s) => s.course), state: m.joinedAt ? 'joined' : 'open', signedIn: !!user, mine: !!user && m.userId === user.id };
  }

  /** Join with an invitation, as whoever is logged in: their courses open. Pressing twice is fine. */
  async join(token: string, user: SessionUser): Promise<{ company: string }> {
    const m = await this.find(token);
    if (!m) throw noInvite();
    await prisma.$transaction(async (tx) => {
      await lockCompany(tx, m.companyId);
      const now = await tx.companyMember.findUnique({ where: { id: m.id }, include: { seats: true } });
      if (now?.userId === user.id) return;
      if (!now || now.removedAt || now.tokenHash !== m.tokenHash) throw noInvite();
      if (now.joinedAt) throw new ConflictException({ code: BusinessErrorCode.INVITE_USED, message: 'This invitation has been used already.' });
      if (await tx.companyMember.findFirst({ where: { companyId: m.companyId, userId: user.id } }))
        throw new ConflictException({ code: BusinessErrorCode.ALREADY_IN, message: `You are in ${m.company.name}’s team with another invitation. Log in with a different account, or tell the person who invited you.` });
      await tx.companyMember.update({ where: { id: m.id }, data: { userId: user.id, joinedAt: new Date() } });
      for (const seat of now.seats) await openSeat(tx, { memberId: m.id, courseId: seat.courseId }, user.id);
    });
    this.logger.log(`Member ${m.id} joined company ${m.companyId}`);
    return { company: m.company.name };
  }
}
