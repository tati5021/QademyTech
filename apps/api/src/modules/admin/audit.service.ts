import { Injectable } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { csvCell } from '../../csv';
import { AUDIT_DATE, AUDIT_EXPORT_MAX, AUDIT_PAGE_SIZE, auditActionLabel, type AuditEntry, type AuditPage, type AuditQuery } from '@qademy/shared';

/** The start of a day, or of the next day, in India time (the dates on screen are India time). */
const dayStart = (date: string, plusDays = 0) => {
  const d = new Date(`${date}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d;
};

type Row = Prisma.AuditLogGetPayload<{ include: { actor: { select: { id: true; name: true; email: true } } } }>;

/** The reason, note or message an entry carries, if any. */
const reasonOf = (after: unknown): string | null => {
  const a = (after ?? {}) as Record<string, unknown>;
  for (const k of ['reason', 'note']) if (typeof a[k] === 'string' && a[k]) return a[k] as string;
  return null;
};

/**
 * The audit log (FR-ADM-012): every admin action on courses, categories and accounts, newest first, with who did it, what it was
 * done to, the reason given and the values before and after. Filters: action (or a group), who did it, the target's
 * id, and a date range. Super admins only.
 */
@Injectable()
export class AuditService {
  private where(q: AuditQuery): Prisma.AuditLogWhereInput {
    const and: Prisma.AuditLogWhereInput[] = [];
    const action = (q.action ?? '').trim();
    if (action === 'category') and.push({ action: { startsWith: 'category.' } });
    else if (action === 'course' || action === 'user') and.push(action === 'user' ? { OR: [{ action: { startsWith: 'user.' } }, { action: { startsWith: 'account.' } }, { action: { startsWith: 'instructor.' } }] } : { action: { startsWith: 'course.' } });
    else if (action) and.push({ action });
    const actor = (q.actor ?? '').trim().slice(0, 100);
    if (actor) and.push({ actor: { OR: [{ name: { contains: actor, mode: 'insensitive' } }, { email: { contains: actor, mode: 'insensitive' } }, { id: actor }] } });
    const target = (q.target ?? '').trim().slice(0, 100);
    if (target) and.push({ targetId: target });
    const from = q.from && AUDIT_DATE.test(q.from) ? dayStart(q.from) : null;
    const to = q.to && AUDIT_DATE.test(q.to) ? dayStart(q.to, 1) : null;
    if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } });
    return and.length ? { AND: and } : {};
  }

  async list(q: AuditQuery): Promise<AuditPage> {
    const where = this.where(q);
    const total = await prisma.auditLog.count({ where });
    const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
    const page = Math.min(Math.max(1, Math.floor(q.page ?? 1) || 1), pages);
    const [rows, groups] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * AUDIT_PAGE_SIZE,
        take: AUDIT_PAGE_SIZE,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
      prisma.auditLog.groupBy({ by: ['action'], _count: true, orderBy: { action: 'asc' } }),
    ]);
    return {
      entries: await this.entries(rows),
      total,
      page,
      pageSize: AUDIT_PAGE_SIZE,
      actions: groups.map((g) => ({ action: g.action, label: auditActionLabel(g.action), count: g._count })),
    };
  }

  /** The filtered log as CSV (newest first, at most 5000 rows). */
  async csv(q: AuditQuery): Promise<string> {
    const rows = await prisma.auditLog.findMany({
      where: this.where(q),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: AUDIT_EXPORT_MAX,
      include: { actor: { select: { id: true, name: true, email: true } } },
    });
    const head = ['Time (UTC)', 'Action', 'Action code', 'By', 'By email', 'Target type', 'Target id', 'Target', 'Reason', 'Before', 'After'];
    const lines = (await this.entries(rows)).map((e) =>
      [e.at, e.label, e.action, e.actor.name, e.actor.email, e.target.type, e.target.id, e.target.label, e.reason, e.before, e.after].map(csvCell).join(','),
    );
    return `﻿${[head.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`;
  }

  /** Name each target: accounts by name, courses by title, drafts by title; with a link where there is a page. */
  private async entries(rows: Row[]): Promise<AuditEntry[]> {
    const ids = (type: string) => [...new Set(rows.filter((r) => r.targetType === type).map((r) => r.targetId))];
    const [users, courses, drafts, categories, payouts, banners, pages, paths, tests, tracks, letters] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: ids('user') } }, select: { id: true, name: true, email: true } }),
      prisma.course.findMany({ where: { id: { in: ids('Course') } }, select: { id: true, title: true, slug: true, status: true } }),
      prisma.courseDraft.findMany({ where: { id: { in: ids('CourseDraft') } }, select: { id: true, title: true } }),
      prisma.category.findMany({ where: { id: { in: ids('Category') } }, select: { id: true, name: true } }),
      prisma.payout.findMany({ where: { id: { in: ids('Payout') } }, select: { id: true, amountMinor: true, instructor: { select: { name: true } } } }),
      prisma.homeBanner.findMany({ where: { id: { in: ids('HomeBanner') } }, select: { id: true, title: true } }),
      prisma.landingPage.findMany({ where: { id: { in: ids('LandingPage') } }, select: { id: true, heading: true } }),
      prisma.learningPath.findMany({ where: { id: { in: ids('LearningPath') } }, select: { id: true, title: true } }),
      prisma.skillTest.findMany({ where: { id: { in: ids('SkillTest') } }, select: { id: true, title: true } }),
      prisma.careerTrack.findMany({ where: { id: { in: ids('CareerTrack') } }, select: { id: true, title: true } }),
      prisma.newsletter.findMany({ where: { id: { in: ids('Newsletter') } }, select: { id: true, subject: true } }),
    ]);
    const banner = new Map(banners.map((b) => [b.id, b.title]));
    const page = new Map(pages.map((p) => [p.id, p.heading]));
    const path = new Map(paths.map((p) => [p.id, p.title]));
    const test = new Map(tests.map((t) => [t.id, t.title]));
    const track = new Map(tracks.map((t) => [t.id, t.title]));
    const letter = new Map(letters.map((l) => [l.id, l.subject]));
    const payout = new Map(payouts.map((p) => [p.id, p]));
    const user = new Map(users.map((u) => [u.id, u]));
    const course = new Map(courses.map((c) => [c.id, c]));
    const draft = new Map(drafts.map((d) => [d.id, d]));
    const category = new Map(categories.map((c) => [c.id, c.name]));
    return rows.map((r) => {
      let label = r.targetId;
      let href: string | null = null;
      const before = (r.before ?? {}) as Record<string, unknown>;
      if (r.targetType === 'user') {
        const u = user.get(r.targetId);
        label = u ? `${u.name} (${u.email})` : 'An account no longer here';
        href = u ? `/admin/users/${r.targetId}` : null;
      } else if (r.targetType === 'Course') {
        const c = course.get(r.targetId);
        label = c ? c.title : typeof before.title === 'string' ? `${before.title} (deleted)` : 'A course no longer here';
        href = c?.status === 'PUBLISHED' ? `/courses/${c.slug}` : null;
      } else if (r.targetType === 'CourseDraft') {
        const d = draft.get(r.targetId);
        label = d ? d.title : 'A draft no longer here';
        href = d ? `/admin/review/${r.targetId}` : null;
      } else if (r.targetType === 'Category') {
        label = r.targetId === 'top' ? 'Top-level categories' : (category.get(r.targetId) ?? 'A category no longer here');
        href = '/admin/categories';
      } else if (r.targetType === 'RevenueShare') {
        label = 'Shares for all instructors';
        href = '/admin/revenue-share';
      } else if (r.targetType === 'Payout') {
        const p = payout.get(r.targetId);
        label = p ? `Payout of ₹${(p.amountMinor / 100).toLocaleString('en-IN')} to ${p.instructor.name}` : 'A payout no longer here';
        href = '/admin/payouts';
      } else if (r.targetType === 'PayoutRun') {
        label = `Payout run for ${r.targetId}`;
        href = '/admin/payouts';
      } else if (r.targetType === 'PayoutSettings') {
        label = 'Payout rules';
        href = '/admin/payouts';
      } else if (r.targetType === 'AffiliateSettings') {
        label = 'Affiliate program';
        href = '/admin/affiliates';
      } else if (r.targetType === 'PriceTier') {
        label = `Price tier ₹${(Number(r.targetId) / 100).toLocaleString('en-IN')}`;
        href = '/admin/price-tiers';
      } else if (r.targetType === 'HomeBanner') {
        label = r.targetId === 'all' ? 'Home page banners' : (banner.get(r.targetId) ?? (typeof before.title === 'string' ? `${before.title} (deleted)` : 'A banner no longer here'));
        href = '/admin/site-content';
      } else if (r.targetType === 'FeaturedCourses') {
        label = 'Featured courses on the home page';
        href = '/admin/site-content';
      } else if (r.targetType === 'LandingPage') {
        label = page.get(r.targetId) ?? (typeof before.heading === 'string' ? `${before.heading} (deleted)` : 'A page no longer here');
        href = '/admin/site-content';
      } else if (r.targetType === 'LearningPath') {
        label = path.get(r.targetId) ?? (typeof before.title === 'string' ? `${before.title} (deleted)` : 'A learning path no longer here');
        href = '/admin/learning-paths';
      } else if (r.targetType === 'SkillTest') {
        label = test.get(r.targetId) ?? (typeof before.title === 'string' ? `${before.title} (deleted)` : 'A test no longer here');
        href = '/admin/skill-tests';
      } else if (r.targetType === 'CareerTrack') {
        label = track.get(r.targetId) ?? (typeof before.title === 'string' ? `${before.title} (deleted)` : 'A career track no longer here');
        href = '/admin/career-tracks';
      } else if (r.targetType === 'Newsletter') {
        label = letter.get(r.targetId) ?? (typeof before.subject === 'string' ? `${before.subject} (deleted)` : 'A newsletter no longer here');
        href = '/admin/newsletters';
      }
      return {
        id: r.id,
        at: r.createdAt.toISOString(),
        action: r.action,
        label: auditActionLabel(r.action),
        actor: r.actor,
        target: { type: r.targetType === 'user' ? 'Account' : r.targetType === 'CourseDraft' ? 'Course draft' : r.targetType === 'RevenueShare' ? 'Revenue share' : r.targetType === 'PayoutRun' ? 'Payout run' : r.targetType === 'PayoutSettings' ? 'Payout rules' : r.targetType === 'AffiliateSettings' ? 'Affiliate program' : r.targetType === 'PriceTier' ? 'Price tier' : r.targetType === 'HomeBanner' ? 'Home banner' : r.targetType === 'FeaturedCourses' ? 'Featured courses' : r.targetType === 'LandingPage' ? 'Landing page' : r.targetType === 'LearningPath' ? 'Learning path' : r.targetType === 'SkillTest' ? 'Skill test' : r.targetType === 'CareerTrack' ? 'Career track' : r.targetType, id: r.targetId, label, href },
        reason: reasonOf(r.after),
        before: r.before ?? null,
        after: r.after ?? null,
      };
    });
  }
}
