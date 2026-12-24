import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  begunPaths,
  cleanLearningPath,
  learningPathAddressProblem,
  LearningPathErrorCode as Code,
  learningPathProblem,
  PATH_LIMITS,
  type LearningPathBoard,
  type LearningPathInput,
  type LearningPathSummary,
  type LearningPathView,
  type MyLearningPaths,
  type SessionUser,
} from '@qademy/shared';
import { bestsellerIds, summarySelect, toSummary } from '../catalog/catalog.service';
import { CertificatesService } from '../certificates/certificates.service';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';
import { activeSales } from '../commerce/sales';

type Tx = Prisma.TransactionClient;

const invalid = (message: string, code: string = Code.INVALID) => new BadRequestException({ code, message });
const noPath = () => new NotFoundException({ code: Code.NOT_FOUND, message: 'There is no learning path at this address.' });
const gone = () => new NotFoundException({ code: Code.NOT_FOUND, message: 'That learning path is no longer here. Refresh to see the latest.' });
const minutesOf = (stats: unknown) => (stats as { minutes?: number } | null)?.minutes ?? 0;

/** Learning paths (FR-CRT-004): what learners see, and Admin › Learning paths. Each change is in the audit log with what it was before. */
@Injectable()
export class LearningPathsService {
  constructor(private readonly certificates: CertificatesService) {}

  // ---------------------------------------------------------------------------------------------- learners

  /** Cards of the paths that match, for this person. Paths that can't be finished now, as a course is out of the catalog, are left out. */
  private async summaries(user: SessionUser | null, where: Prisma.LearningPathWhereInput = {}): Promise<LearningPathSummary[]> {
    const rows = await prisma.learningPath.findMany({
      where: { AND: [{ published: true, courses: { every: { course: { status: 'PUBLISHED' } } } }, where] },
      orderBy: [{ title: 'asc' }, { slug: 'asc' }],
      select: {
        slug: true,
        title: true,
        summary: true,
        courses: { select: { course: { select: { stats: true, enrollments: { where: { userId: user?.id ?? '', completedAt: { not: null } }, select: { id: true } } } } } },
        certificates: { where: { userId: user?.id ?? '' }, select: { verifyCode: true } },
      },
    });
    return rows
      .filter((p) => p.courses.length >= PATH_LIMITS.minCourses)
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        summary: p.summary,
        courses: p.courses.length,
        minutes: p.courses.reduce((n, c) => n + minutesOf(c.course.stats), 0),
        completed: p.courses.filter((c) => c.course.enrollments.length > 0).length,
        certificateCode: p.certificates[0]?.verifyCode ?? null,
      }));
  }

  async list(user: SessionUser | null, course?: string): Promise<LearningPathSummary[]> {
    return this.summaries(user, course ? { courses: { some: { course: { slug: course } } } } : {});
  }

  async mine(user: SessionUser): Promise<MyLearningPaths> {
    await this.certificates.issuePaths(user.id, { email: false });
    const [certificates, paths] = await Promise.all([
      prisma.pathCertificate.findMany({ where: { userId: user.id }, orderBy: [{ issuedAt: 'desc' }, { id: 'asc' }], select: { verifyCode: true, title: true, issuedAt: true } }),
      this.summaries(user, { courses: { some: { course: { enrollments: { some: { userId: user.id } } } } } }),
    ]);
    return { certificates: certificates.map((c) => ({ code: c.verifyCode, title: c.title, issuedAt: c.issuedAt.toISOString() })), begun: begunPaths(paths) };
  }

  /** A path with its courses in order, at the prices of `country`. An unpublished one is found only for the staff preview (`any`). */
  async view(slug: string, user: SessionUser | null, country: string | null, any = false): Promise<LearningPathView> {
    if (user) await this.certificates.issuePaths(user.id, { email: false });
    const row = await prisma.learningPath.findFirst({
      where: { slug, ...(any ? {} : { published: true }) },
      include: {
        courses: {
          orderBy: { position: 'asc' },
          select: { course: { select: { ...summarySelect, status: true, enrollments: { where: { userId: user?.id ?? '' }, select: { progressPct: true, completedAt: true } } } } },
        },
        certificates: { where: { userId: user?.id ?? '' }, select: { verifyCode: true } },
      },
    });
    if (!row || (!any && row.courses.length < PATH_LIMITS.minCourses)) throw noPath();
    const [sales, best, regional] = await Promise.all([activeSales(), bestsellerIds(), regionalPrices(country)]);
    const bestSet = new Set(best);
    const courses = row.courses.map(({ course: { status, enrollments, ...c } }) => ({
      slug: c.slug,
      title: c.title,
      card: status === 'PUBLISHED' ? toSummary(atRegionalPrice(c, regional), sales, bestSet) : null,
      progressPct: enrollments[0] ? Math.round(enrollments[0].progressPct) : null,
      completed: !!enrollments[0]?.completedAt,
    }));
    return {
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      body: row.body,
      published: row.published,
      minutes: row.courses.reduce((n, c) => n + minutesOf(c.course.stats), 0),
      courses,
      completed: courses.filter((c) => c.completed).length,
      certificateCode: row.certificates[0]?.verifyCode ?? null,
    };
  }

  // ---------------------------------------------------------------------------------------------- staff

  async board(): Promise<LearningPathBoard> {
    const rows = await prisma.learningPath.findMany({
      orderBy: [{ title: 'asc' }, { slug: 'asc' }],
      include: {
        courses: { orderBy: { position: 'asc' }, select: { course: { select: { slug: true, title: true, status: true, instructor: { select: { name: true } } } } } },
        _count: { select: { certificates: true } },
      },
    });
    return {
      paths: rows.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        summary: p.summary,
        body: p.body,
        published: p.published,
        courses: p.courses.map(({ course: c }) => ({ slug: c.slug, title: c.title, instructor: c.instructor.name, published: c.status === 'PUBLISHED' })),
        certificates: p._count.certificates,
      })),
    };
  }

  /** One change at a time, so the limits and addresses hold when two people edit together. */
  private async change(fn: (tx: Tx) => Promise<void>): Promise<LearningPathBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-paths'))`;
      await fn(tx);
    });
    return this.board();
  }

  /** The path to save, checked. A new course must be published; one chosen before (`kept`) may have been unpublished since, and keeps its place. */
  private async check(tx: Tx, input: LearningPathInput, kept: ReadonlySet<string> = new Set()) {
    const path = cleanLearningPath(input);
    const problem = learningPathProblem(path);
    if (problem) throw invalid(problem);
    const rows = await tx.course.findMany({ where: { slug: { in: path.courses } }, select: { id: true, slug: true, status: true } });
    const bySlug = new Map(rows.filter((r) => r.status === 'PUBLISHED' || kept.has(r.slug)).map((r) => [r.slug, r.id]));
    const missing = path.courses.filter((s) => !bySlug.has(s));
    if (missing.length) throw invalid(`There is no published course at ${missing.map((s) => `“${s}”`).join(', ')}.`, Code.UNKNOWN_COURSE);
    const { courses, ...data } = path;
    return { path, data: { ...data, courses: { createMany: { data: courses.map((s, position) => ({ courseId: bySlug.get(s)!, position })) } } } };
  }

  private async old(tx: Tx, id: string) {
    const row = await tx.learningPath.findUnique({ where: { id }, include: { courses: { orderBy: { position: 'asc' }, select: { course: { select: { slug: true } } } } } });
    if (!row) throw gone();
    return { slug: row.slug, title: row.title, summary: row.summary, body: row.body, courses: row.courses.map((c) => c.course.slug), published: row.published };
  }

  private audit(tx: Tx, admin: SessionUser, action: string, targetId: string, before?: Prisma.InputJsonValue, after?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId: admin.id, action, targetType: 'LearningPath', targetId, before, after } });
  }

  async add(admin: SessionUser, address: string, input: LearningPathInput): Promise<LearningPathBoard> {
    const slug = address.trim();
    const problem = learningPathAddressProblem(slug);
    if (problem) throw invalid(problem);
    return this.change(async (tx) => {
      if ((await tx.learningPath.count()) >= PATH_LIMITS.paths) throw new ConflictException({ code: Code.LIMIT, message: `There can be at most ${PATH_LIMITS.paths} learning paths. Delete one first.` });
      if (await tx.learningPath.findUnique({ where: { slug }, select: { id: true } })) throw new ConflictException({ code: Code.ADDRESS_TAKEN, message: `There is already a path at /paths/${slug}. Choose another address.` });
      const { path, data } = await this.check(tx, input);
      const row = await tx.learningPath.create({ data: { slug, ...data } });
      await this.audit(tx, admin, 'learning-path.create', row.id, undefined, { slug, ...path });
    });
  }

  /** Everything but the address, which stays. Certificates already earned stay as they are. */
  async update(admin: SessionUser, id: string, input: LearningPathInput): Promise<LearningPathBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      const { path, data } = await this.check(tx, input, new Set(old.courses));
      await tx.learningPathCourse.deleteMany({ where: { pathId: id } });
      await tx.learningPath.update({ where: { id }, data });
      await this.audit(tx, admin, 'learning-path.update', id, old, { slug: old.slug, ...path });
    });
  }

  /** The path goes; the certificates earned for it stay valid. */
  async remove(admin: SessionUser, id: string): Promise<LearningPathBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      await tx.learningPath.delete({ where: { id } });
      await this.audit(tx, admin, 'learning-path.delete', id, old);
    });
  }
}
