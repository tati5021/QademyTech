import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import sharp from 'sharp';
import { Prisma, prisma, verifyPassword, type AdminRole, type UserRole } from '@qademy/db';
import {
  AccountErrorCode,
  BADGES,
  cleanLine,
  cleanText,
  normalizeInterests,
  PROFILE_LIMITS,
  profileErrors,
  type AccountSummary,
  type InvoiceSnapshot,
  type OAuthProviderId,
  type Profile,
  type ProfileUpdate,
  type SessionUser,
  maskGstin,
  type TrackItem,
  type TrackProgress,
} from '@qademy/shared';
import { currentZoneName, parseCourseLanguages, preferenceProblems, type Preferences } from '@qademy/shared';
import { removeMedia, saveMedia } from '../media/media-store';
import { RenewalsService } from '../commerce/renewals.service';
import { eraseAccount } from './erase-account';
import { NotificationsService } from '../notifications/notifications.service';

const appUrl = () => (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

/**
 * Profile (FR-ACC-005), your data and deleting your account (FR-ACC-008).
 *
 * Export: everything Qademy keeps about the person, as JSON. Never password hashes, token hashes or 2FA secrets.
 *
 * Delete: after the person confirms (password, or their email if they have no password), their personal data is
 * removed: sessions, linked sign-ins, password history and reset links, learning (enrolments, page progress, quiz
 * attempts, certificates, notes), wishlist, cart, notifications, reviews and answers, reports, and their instructor profile.
 * The account record stays as an anonymous "Deleted user" (with deletedAt), because orders must be kept for tax
 * records and the audit log keeps who did what; it can no longer sign in, and the email is free to sign up again.
 * Questions they asked stay, anonymised, because other people's answers belong to them.
 * Instructors with courses or drafts, and staff, cannot delete their account here.
 */
const profileOf = (u: { name: string; headline: string | null; bio: string | null; avatarUrl: string | null; interests: string[] }): Profile => ({
  name: u.name,
  headline: u.headline,
  bio: u.bio,
  avatarUrl: u.avatarUrl,
  interests: u.interests,
});

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly renewals: RenewalsService,
  ) {}

  async summary(me: SessionUser): Promise<AccountSummary> {
    const user = await this.load(me.id);
    return {
      name: user.name,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      hasPassword: !!user.passwordHash,
      providers: user.accounts.map((a) => a.provider.toLowerCase() as OAuthProviderId),
      deleteBlockedReason: await this.blockedReason(user),
      profile: profileOf(user),
      interestSuggestions: (await prisma.category.findMany({ orderBy: { name: 'asc' }, select: { name: true } })).map((c) => c.name),
    };
  }

  /** The time zone dates are shown in, and the languages the person learns in (FR-ACC-007). */
  async preferences(me: SessionUser): Promise<Preferences> {
    const u = await this.load(me.id);
    return { timeZone: u.timeZone, courseLanguages: u.courseLanguages, currency: u.currency };
  }

  /** Change the time zone, the course languages or the currency; 400 listing every problem. An empty list shows every language. */
  async updatePreferences(me: SessionUser, update: Partial<Preferences>): Promise<Preferences> {
    await this.load(me.id);
    const problems = preferenceProblems(update);
    if (problems.length) throw new BadRequestException({ code: 'PREFERENCES_INVALID', message: problems[0], problems });
    const u = await prisma.user.update({
      where: { id: me.id },
      data: {
        ...(update.timeZone !== undefined ? { timeZone: currentZoneName(update.timeZone) } : {}),
        ...(update.courseLanguages !== undefined ? { courseLanguages: parseCourseLanguages(update.courseLanguages)! } : {}),
        ...(update.currency !== undefined ? { currency: update.currency } : {}),
      },
    });
    return { timeZone: u.timeZone, courseLanguages: u.courseLanguages, currency: u.currency };
  }

  /** Save name, headline, bio and interests (FR-ACC-005). Empty headline or bio clears it. */
  async updateProfile(me: SessionUser, update: ProfileUpdate): Promise<Profile> {
    await this.load(me.id);
    const errors = profileErrors(update);
    if (Object.keys(errors).length) {
      throw new BadRequestException({ code: 'PROFILE_INVALID', message: Object.values(errors)[0], fields: errors });
    }
    const user = await prisma.user.update({
      where: { id: me.id },
      data: {
        name: cleanLine(update.name),
        headline: cleanLine(update.headline) || null,
        bio: cleanText(update.bio) || null,
        interests: normalizeInterests(update.interests),
      },
    });
    return profileOf(user);
  }

  /**
   * Set the profile photo (FR-ACC-005). The file must really be a JPEG, PNG or WebP image (its contents are read, not
   * its name or type). It is turned upright, cropped square around what matters, resized to 400 px and saved as WebP,
   * which also drops its metadata (camera, place). The old photo is removed.
   */
  async setPhoto(me: SessionUser, file: { buffer: Buffer; size: number } | undefined): Promise<Profile> {
    const user = await this.load(me.id);
    if (!file?.size) throw new BadRequestException({ code: 'PHOTO_MISSING', message: 'Choose a photo to upload.' });
    if (file.size > PROFILE_LIMITS.photoBytes) throw new BadRequestException({ code: 'PHOTO_TOO_LARGE', message: 'Choose a photo of at most 5 MB.' });
    const notImage = new BadRequestException({ code: 'PHOTO_NOT_IMAGE', message: 'Choose a JPEG, PNG or WebP image.' });
    let webp: Buffer;
    try {
      const meta = await sharp(file.buffer, { limitInputPixels: 50_000_000 }).metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw notImage;
      const side = PROFILE_LIMITS.photoPixels;
      webp = await sharp(file.buffer, { limitInputPixels: 50_000_000 }).rotate().resize(side, side, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toBuffer();
    } catch (e) {
      if (e === notImage) throw e;
      throw notImage;
    }
    const avatarUrl = await saveMedia('avatars', user.id, webp);
    const updated = await prisma.user.update({ where: { id: user.id }, data: { avatarUrl } });
    await removeMedia(user.avatarUrl).catch(() => undefined);
    return profileOf(updated);
  }

  async removePhoto(me: SessionUser): Promise<Profile> {
    const user = await this.load(me.id);
    const updated = await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: null } });
    await removeMedia(user.avatarUrl).catch(() => undefined);
    return profileOf(updated);
  }

  /** Everything Qademy keeps about the person (FR-ACC-008). */
  async export(me: SessionUser) {
    const id = me.id;
    const [user, sessions, enrollments, progress, skillTests, tracks, labs, exams, attempts, orders, notes, wishlist, cart, notifications, reviews, questions, answers, drafts, taught, profile, verification, backupCodes, earned, payouts] =
      await Promise.all([
        this.load(id),
        prisma.session.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, expiresAt: true, userAgent: true, ipAddress: true } }),
        prisma.enrollment.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true, progressPct: true, completedAt: true, archivedAt: true, viaSubscription: true, course: { select: { slug: true, title: true } }, certificate: { select: { verifyCode: true, issuedAt: true } } },
        }),
        prisma.lectureProgress.findMany({
          where: { userId: id },
          orderBy: { updatedAt: 'asc' },
          select: { completedAt: true, positionSeconds: true, watched: true, updatedAt: true, lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } } },
        }),
        prisma.skillTestResult.findMany({ where: { userId: id }, select: { scorePct: true, level: true, topics: true, takenAt: true, test: { select: { title: true } } } }),
        prisma.careerProgress.findMany({ where: { userId: id }, select: { data: true, updatedAt: true, track: { select: { title: true, projects: true, interview: true } } } }),
        prisma.labWork.findMany({ where: { userId: id }, select: { files: true, updatedAt: true, lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } } } }),
        // Proctored exams (FR-ADV-005), with the address of each photo until it is deleted.
        prisma.examSitting.findMany({
          where: { userId: id },
          orderBy: { startedAt: 'asc' },
          select: {
            status: true, startedAt: true, submittedAt: true, scorePct: true, note: true,
            events: { select: { kind: true, at: true }, orderBy: { at: 'asc' } },
            photos: { select: { file: true, at: true }, orderBy: { at: 'asc' } },
            lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } },
          },
        }),
        prisma.quizAttempt.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'asc' },
          select: { scorePct: true, createdAt: true, quiz: { select: { lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } } } } },
        }),
        prisma.order.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'asc' },
          select: {
            invoiceNumber: true,
            status: true,
            createdAt: true,
            paidAt: true,
            totalMinor: true,
            taxMinor: true,
            currency: true,
            paymentDetail: true,
            invoice: true,
            discountMinor: true,
            coupon: { select: { code: true } },
            subscriptionPeriod: { select: { plan: true, startsAt: true, endsAt: true } },
            gift: true,
            company: { select: { name: true } },
            items: { select: { seats: true, priceMinor: true, discountMinor: true, course: { select: { slug: true, title: true } } } },
          },
        }),
        prisma.note.findMany({ where: { userId: id }, select: { kind: true, body: true, timestampSeconds: true, createdAt: true, updatedAt: true, lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } } } }),
        prisma.wishlistItem.findMany({ where: { userId: id }, select: { createdAt: true, course: { select: { slug: true, title: true } } } }),
        prisma.cartItem.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' }, select: { createdAt: true, course: { select: { slug: true, title: true } } } }),
        prisma.notification.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' }, select: { type: true, title: true, body: true, link: true, readAt: true, createdAt: true } }),
        prisma.review.findMany({ where: { userId: id }, select: { rating: true, body: true, createdAt: true, course: { select: { slug: true } } } }),
        prisma.question.findMany({ where: { userId: id }, select: { title: true, body: true, createdAt: true } }),
        prisma.answer.findMany({ where: { userId: id }, select: { body: true, isAccepted: true, createdAt: true } }),
        prisma.courseDraft.findMany({ where: { authorId: id }, select: { title: true, slug: true, status: true, createdAt: true, updatedAt: true } }),
        prisma.course.findMany({ where: { instructorId: id }, select: { title: true, slug: true, status: true, publishedAt: true } }),
        prisma.instructorProfile.findUnique({ where: { userId: id }, select: { termsVersion: true, termsAcceptedAt: true, payoutMethod: true, payoutLabel: true, payoutHolder: true, payoutUpdatedAt: true, revenueSharePct: true } }),
        prisma.instructorVerification.findUnique({ where: { userId: id }, select: { status: true, legalName: true, panMasked: true, gstin: true, panCheck: true, submittedAt: true, decidedAt: true, decisionNote: true } }),
        prisma.twoStepBackupCode.count({ where: { userId: id, usedAt: null } }),
        prisma.orderItem.findMany({
          where: { instructorId: id, sharePct: { not: null } },
          orderBy: { order: { paidAt: 'asc' } },
          select: { priceMinor: true, taxMinor: true, sharePct: true, instructorShareMinor: true, course: { select: { slug: true } }, order: { select: { paidAt: true, currency: true } } },
        }),
        prisma.payout.findMany({ where: { instructorId: id }, orderBy: { createdAt: 'asc' } }),
      ]);
    // Assignments (FR-LRN-008): the work they handed in, with its grade, and the grades they gave other learners' work.
    // Replies they wrote to reviews of their courses (FR-INS-014).
    const replies = await prisma.review.findMany({
      where: { replyAuthorId: id, instructorReply: { not: null } },
      select: { instructorReply: true, repliedAt: true, replyEditedAt: true, course: { select: { slug: true } } },
    });
    const [submissions, peerGradesGiven] = await Promise.all([
      prisma.submission.findMany({
        where: { userId: id },
        select: { text: true, link: true, status: true, submittedAt: true, score: true, feedback: true, gradedAt: true, files: { select: { name: true, size: true } }, assignment: { select: { points: true, lecture: { select: { title: true, section: { select: { course: { select: { slug: true } } } } } } } } },
      }),
      prisma.peerGrade.findMany({ where: { reviewerId: id }, select: { score: true, feedback: true, createdAt: true } }),
    ]);
    const courseOf = (l: { section: { course: { slug: string } } }) => l.section.course.slug;
    return {
      about:
        'All the personal data Qademy keeps about you, as of exportedAt. Passwords are stored only as one-way hashes and are not included; neither are sign-in tokens, sign-in codes or backup codes.',
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        name: user.name,
        headline: user.headline,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        interests: user.interests,
        country: user.country,
        locale: user.locale,
        timeZone: user.timeZone,
        courseLanguages: user.courseLanguages,
        currency: user.currency,
        roles: user.roles,
        marketingEmails: user.marketingOptIn,
        notificationChoices: user.notificationPrefs,
        emailVerifiedAt: iso(user.emailVerifiedAt),
        termsAcceptedAt: iso(user.termsAcceptedAt),
        createdAt: iso(user.createdAt),
        signIn: {
          password: !!user.passwordHash,
          providers: user.accounts.map((a) => a.provider.toLowerCase()),
          // FR-ACC-006: whether two-step sign-in is on, never the codes.
          twoStep: { enabledAt: iso(user.twoStepEnabledAt), backupCodesLeft: user.twoStepEnabledAt ? backupCodes : 0 },
        },
      },
      sessions: sessions.map((s) => ({ startedAt: iso(s.createdAt), expiresAt: iso(s.expiresAt), browser: s.userAgent, ipAddress: s.ipAddress })),
      learning: {
        courses: enrollments.map((e) => ({
          course: e.course.slug,
          title: e.course.title,
          enrolledAt: iso(e.createdAt),
          progressPct: Math.round(e.progressPct),
          completedAt: iso(e.completedAt),
          archivedAt: iso(e.archivedAt),
          throughSubscription: e.viaSubscription,
          certificate: e.certificate ? { code: e.certificate.verifyCode, issuedAt: iso(e.certificate.issuedAt), url: `${appUrl()}/certificates/${e.certificate.verifyCode}` } : null,
        })),
        pages: progress.map((p) => ({ course: courseOf(p.lecture), page: p.lecture.title, completedAt: iso(p.completedAt), lastOpenedAt: iso(p.updatedAt), videoAtSecond: p.positionSeconds, videoWatched: p.watched })),
        skillTests: skillTests.map((r) => ({ test: r.test.title, scorePct: r.scorePct, level: r.level, topics: r.topics, takenAt: iso(r.takenAt) })),
        careerTracks: tracks.map(({ data, updatedAt, track }) => {
          const done = data as unknown as TrackProgress;
          const items = (v: unknown) => v as TrackItem[];
          return {
            track: track.title,
            projects: items(track.projects).filter((p) => done.projects[p.id]).map((p) => ({ project: p.title, ...done.projects[p.id] })),
            interviewQuestionsReady: items(track.interview).filter((q) => done.ready.includes(q.id)).map((q) => q.title),
            updatedAt: iso(updatedAt),
          };
        }),
        labs: labs.map((l) => ({ course: courseOf(l.lecture), lab: l.lecture.title, files: l.files, updatedAt: iso(l.updatedAt) })),
        exams: exams.map((x) => ({ course: courseOf(x.lecture), exam: x.lecture.title, status: x.status, startedAt: iso(x.startedAt), handedInAt: iso(x.submittedAt), scorePct: x.scorePct, note: x.note, events: x.events.map((e) => ({ what: e.kind, at: iso(e.at) })), photos: x.photos.map((f) => ({ at: iso(f.at), url: `${appUrl()}/exam-photos/${f.file}` })) })),
        quizAttempts: attempts.map((a) => ({ course: courseOf(a.quiz.lecture), quiz: a.quiz.lecture.title, scorePct: a.scorePct, at: iso(a.createdAt) })),
        notes: notes.map((n) => ({ course: courseOf(n.lecture), page: n.lecture.title, kind: n.kind === 'BOOKMARK' ? 'bookmark' : 'note', atSecond: n.timestampSeconds, note: n.body, createdAt: iso(n.createdAt), updatedAt: iso(n.updatedAt) })),
      },
      purchases: orders.map((o) => ({
        receipt: o.invoiceNumber,
        status: o.status,
        createdAt: iso(o.createdAt),
        paidAt: iso(o.paidAt),
        total: o.totalMinor / 100,
        tax: o.taxMinor / 100,
        currency: o.currency,
        paidWith: o.paymentDetail,
        invoice: o.invoice ? { kind: (o.invoice as unknown as InvoiceSnapshot).kind, number: (o.invoice as unknown as InvoiceSnapshot).number } : null,
        coupon: o.coupon ? { code: o.coupon.code, discount: o.discountMinor / 100 } : null,
        ...(o.subscriptionPeriod ? { subscription: { plan: o.subscriptionPeriod.plan, from: iso(o.subscriptionPeriod.startsAt), until: iso(o.subscriptionPeriod.endsAt) } } : {}),
        ...(o.gift ? { gift: { to: o.gift.recipientEmail, name: o.gift.recipientName, message: o.gift.message, sentAt: iso(o.gift.sentAt), acceptedAt: iso(o.gift.claimedAt) } } : {}),
        ...(o.company ? { company: o.company.name } : {}),
        courses: o.items.map((i) => ({ course: i.course.slug, title: i.course.title, price: i.priceMinor / 100, ...(i.seats ? { seats: i.seats } : {}), ...(i.discountMinor ? { couponDiscount: i.discountMinor / 100 } : {}) })),
      })),
      // FR-PAY-010
      giftsReceived: (await prisma.gift.findMany({ where: { claimedById: id }, orderBy: { claimedAt: 'asc' }, select: { claimedAt: true, message: true, order: { select: { user: { select: { name: true } }, items: { select: { course: { select: { slug: true } } } } } } } })).map((g) => ({ course: g.order.items[0]?.course.slug, from: g.order.user.name, message: g.message, acceptedAt: iso(g.claimedAt) })),
      // FR-PAY-012: the company they manage, and the teams they are in
      company: await prisma.company.findUnique({ where: { ownerId: id }, select: { name: true, gstin: true, address: true, members: { where: { removedAt: null }, select: { email: true, name: true } } } }),
      teams: (await prisma.companyMember.findMany({ where: { userId: id }, select: { email: true, joinedAt: true, company: { select: { name: true } }, seats: { select: { course: { select: { slug: true } } } } } })).map((m) => ({ company: m.company.name, invitedAs: m.email, joinedAt: iso(m.joinedAt), courses: m.seats.map((s) => s.course.slug) })),
      // FR-PAY-011, without who bought
      affiliate: await prisma.affiliate.findUnique({ where: { userId: id }, include: { clicks: { orderBy: { createdAt: 'asc' }, select: { path: true, createdAt: true } } } }).then((a) => (a ? { code: a.code, joinedAt: iso(a.joinedAt), termsVersion: a.termsVersion, suspendedAt: iso(a.suspendedAt), suspendedReason: a.suspendedReason, clicksOnYourLinks: a.clicks.map((c) => ({ page: c.path, at: iso(c.createdAt) })) } : null)),
      affiliateCommissions: (await prisma.orderItem.findMany({ where: { affiliateId: id, commissionPct: { not: null } }, orderBy: { order: { paidAt: 'asc' } }, select: { priceMinor: true, taxMinor: true, commissionPct: true, commissionMinor: true, course: { select: { slug: true } }, order: { select: { paidAt: true } } } })).map((i) => ({ course: i.course.slug, soldAt: iso(i.order.paidAt), price: i.priceMinor / 100, tax: i.taxMinor / 100, commissionPct: i.commissionPct, earned: i.commissionMinor / 100 })),
      // FR-PAY-008, FR-PAY-009
      subscription: await prisma.subscription.findUnique({ where: { userId: id } }).then((s) => (s ? { plan: s.plan, startedAt: iso(s.startedAt), paidUntil: iso(s.accessUntil), cancelledAt: iso(s.cancelledAt) } : null)),
      automaticRenewals: (await prisma.subscriptionMandate.findMany({ where: { userId: id, status: { not: 'PENDING' } }, orderBy: { createdAt: 'asc' } })).map((m) => ({ plan: m.plan, priceMinor: m.priceMinor, status: m.status, from: iso(m.activatedAt), until: iso(m.endedAt) })),
      wishlist: wishlist.map((w) => ({ course: w.course.slug, title: w.course.title, addedAt: iso(w.createdAt) })),
      // The days they learned in each course (FR-ADM-008), India time.
      learningDays: (await prisma.learnerActivity.findMany({ where: { userId: id }, orderBy: [{ day: 'asc' }], select: { day: true, course: { select: { slug: true } } } })).map((a) => ({ course: a.course.slug, day: a.day.toISOString().slice(0, 10) })),
      // Their weekly learning goal (FR-DSH-004), and the week they were last reminded of it.
      learningGoal: await prisma.learningGoal.findUnique({ where: { userId: id } }).then((g) => (g ? { daysPerWeek: g.daysPerWeek, setAt: iso(g.setAt), lastRemindedWeekOf: g.remindedWeek?.toISOString().slice(0, 10) ?? null } : null)),
      // Their certificates for whole learning paths (FR-CRT-004).
      learningPathCertificates: (await prisma.pathCertificate.findMany({ where: { userId: id }, orderBy: { issuedAt: 'asc' } })).map((c) => ({ path: c.title, courses: c.courses, code: c.verifyCode, issuedAt: iso(c.issuedAt), url: `${appUrl()}/certificates/${c.verifyCode}` })),
      // Their badges, and whether they are on the weekly leaderboard (FR-COM-005). Points and streaks come from the learning above.
      badges: (await prisma.learnerBadge.findMany({ where: { userId: id }, orderBy: [{ earnedAt: 'asc' }, { key: 'asc' }], select: { key: true, earnedAt: true } })).map((b) => ({ badge: BADGES.find((x) => x.key === b.key)?.name ?? b.key, earnedAt: iso(b.earnedAt) })),
      leaderboardJoinedAt: iso(user.leaderboardJoinedAt),
      // Newsletters emailed to them (FR-NOT-005).
      newsletters: (await prisma.newsletterDelivery.findMany({ where: { userId: id, queuedAt: { not: null } }, orderBy: { queuedAt: 'asc' }, select: { queuedAt: true, newsletter: { select: { subject: true } } } })).map((n) => ({ subject: n.newsletter.subject, sentAt: iso(n.queuedAt) })),
      // Learning reminders emailed to them (FR-NOT-004).
      learningReminders: (await prisma.learningReminder.findMany({ where: { userId: id }, orderBy: [{ sentAt: 'asc' }], select: { kind: true, lastActiveDay: true, sentAt: true } })).map((r) => ({ kind: r.kind, lastLearnedOn: r.lastActiveDay.toISOString().slice(0, 10), sentAt: iso(r.sentAt) })),
      cart: cart.map((c) => ({ course: c.course.slug, title: c.course.title, addedAt: iso(c.createdAt) })),
      notifications: notifications.map((n) => ({ type: n.type, title: n.title, body: n.body, link: n.link, readAt: iso(n.readAt), createdAt: iso(n.createdAt) })),
      community: {
        reviews: reviews.map((r) => ({ course: r.course.slug, rating: r.rating, review: r.body, createdAt: iso(r.createdAt) })),
        questions: questions.map((q) => ({ title: q.title, question: q.body, createdAt: iso(q.createdAt) })),
        answers: answers.map((a) => ({ answer: a.body, accepted: a.isAccepted, createdAt: iso(a.createdAt) })),
        // Study groups they are in, and what they wrote in any (FR-COM-004).
        studyGroups: (await prisma.studyGroupMember.findMany({ where: { userId: id, removedAt: null }, orderBy: { joinedAt: 'asc' }, select: { joinedAt: true, group: { select: { name: true, ownerId: true, course: { select: { slug: true } } } } } })).map((m) => ({ group: m.group.name, course: m.group.course.slug, organiser: m.group.ownerId === id, joinedAt: iso(m.joinedAt) })),
        studyGroupMessages: (await prisma.studyGroupMessage.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' }, select: { body: true, createdAt: true, group: { select: { name: true } } } })).map((m) => ({ group: m.group.name, message: m.body, createdAt: iso(m.createdAt) })),
        repliesToReviews: replies.map((r) => ({ course: r.course.slug, reply: r.instructorReply, createdAt: iso(r.repliedAt), editedAt: iso(r.replyEditedAt) })),
      },
      assignments: {
        handedIn: submissions.map((s) => ({
          course: s.assignment.lecture.section.course.slug,
          assignment: s.assignment.lecture.title,
          text: s.text,
          link: s.link,
          files: s.files.map((f) => ({ name: f.name, size: f.size })),
          status: s.status,
          handedInAt: iso(s.submittedAt),
          score: s.score,
          outOf: s.assignment.points,
          feedback: s.feedback,
          gradedAt: iso(s.gradedAt),
        })),
        gradesGivenToOthers: peerGradesGiven.map((g) => ({ score: g.score, feedback: g.feedback, createdAt: iso(g.createdAt) })),
      },
      teaching: {
        courses: taught.map((c) => ({ course: c.slug, title: c.title, status: c.status, publishedAt: iso(c.publishedAt) })),
        drafts: drafts.map((d) => ({ title: d.title, address: d.slug, status: d.status, createdAt: iso(d.createdAt), updatedAt: iso(d.updatedAt) })),
        // FR-INS-001: Qademy keeps only a masked label; the full details are held by the payout provider.
        instructorTerms: profile?.termsAcceptedAt ? { version: profile.termsVersion, acceptedAt: iso(profile.termsAcceptedAt) } : null,
        payoutDetails: profile?.payoutLabel ? { method: profile.payoutMethod, shownAs: profile.payoutLabel, nameOnAccount: profile.payoutHolder, givenAt: iso(profile.payoutUpdatedAt) } : null,
        // FR-PAY-007: only a share agreed with them; null is the standard one.
        agreedRevenueSharePct: profile?.revenueSharePct ?? null,
        // FR-INS-019: without who bought the courses.
        earnings: earned.map((s) => ({ course: s.course.slug, soldAt: iso(s.order.paidAt), price: s.priceMinor / 100, tax: s.taxMinor / 100, sharePct: s.sharePct, earned: s.instructorShareMinor / 100, currency: s.order.currency })),
        // FR-PAY-008: from subscribers' learning, without who learned.
        subscriptionEarnings: (await prisma.subscriptionEarning.findMany({ where: { instructorId: id }, orderBy: [{ month: 'asc' }], select: { month: true, learningDays: true, amountMinor: true, course: { select: { slug: true } } } })).map((s) => ({ course: s.course.slug, month: s.month, learningDays: s.learningDays, earned: s.amountMinor / 100 })),
        payouts: payouts.map((p) => ({ amount: p.amountMinor / 100, tdsWithheld: p.tdsMinor / 100, sent: (p.amountMinor - p.tdsMinor) / 100, currency: p.currency, status: p.status, sentTo: p.destination, createdAt: iso(p.createdAt), paidAt: iso(p.paidAt) })),
        // FR-ADM-009: the PAN is kept encrypted and shown masked here, as everywhere; the PAN card is deleted once checked.
        identityAndTaxDetails: verification
          ? {
              status: verification.status,
              nameOnPanCard: verification.legalName,
              pan: verification.panMasked,
              gstin: verification.gstin && maskGstin(verification.gstin),
              panCheck: verification.panCheck,
              givenAt: iso(verification.submittedAt),
              decidedAt: iso(verification.decidedAt),
              ...(verification.status === 'REJECTED' ? { reason: verification.decisionNote } : {}),
            }
          : null,
      },
    };
  }

  /** Delete the account (FR-ACC-008), then email the address it had. */
  async delete(me: SessionUser, confirm: { password?: string; confirmEmail?: string }): Promise<void> {
    const user = await this.load(me.id);
    const blocked = await this.blockedReason(user);
    if (blocked) throw new ConflictException({ code: AccountErrorCode.DELETE_BLOCKED, message: blocked });
    if (user.passwordHash) {
      if (!confirm.password) throw new BadRequestException({ code: AccountErrorCode.PASSWORD_INCORRECT, message: 'Enter your password to delete your account.' });
      if (!(await verifyPassword(confirm.password, user.passwordHash))) {
        throw new UnauthorizedException({ code: AccountErrorCode.PASSWORD_INCORRECT, message: 'That password is not right.' });
      }
    } else if ((confirm.confirmEmail ?? '').trim().toLowerCase() !== user.email.toLowerCase()) {
      throw new BadRequestException({ code: AccountErrorCode.EMAIL_MISMATCH, message: 'Type your email address exactly as shown to confirm.' });
    }

    const id = user.id;
    await this.renewals.stopFor(id); // or nothing is deleted: a deleted account must not be charged (FR-PAY-008)
    await eraseAccount(user, { actorId: id, action: 'account.delete' });
    this.logger.log(`Account ${id} deleted by its owner`);
    // Sent to the address the account had, as a record for the person. A failure to queue it is logged, not shown.
    await this.notifications
      .sendEmail({ to: user.email, template: 'account-deleted', data: { name: user.name, signupUrl: `${appUrl()}/signup` } })
      .catch((e: unknown) => this.logger.warn(`Deletion email for ${id} was not queued: ${(e as Error).message}`));
  }

  private async load(id: string) {
    const user = await prisma.user.findFirst({ where: { id, deletedAt: null }, include: { accounts: { select: { provider: true } } } });
    if (!user) throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'This account no longer exists.' });
    return user;
  }

  /** Staff (any admin role), and instructors with courses or drafts, cannot delete their own account here. */
  private async blockedReason(user: { id: string; roles: UserRole[]; adminRole: AdminRole | null }) {
    if (user.roles.includes('ADMIN') || user.adminRole) {
      return 'Staff accounts are closed by an administrator. Ask a super admin to close yours.';
    }
    const [courses, drafts] = await Promise.all([prisma.course.count({ where: { instructorId: user.id } }), prisma.courseDraft.count({ where: { authorId: user.id } })]);
    if (courses || drafts) {
      return 'You have courses in the course builder or on Qademy. Contact support to hand them over or remove them before deleting your account.';
    }
    return null;
  }
}
