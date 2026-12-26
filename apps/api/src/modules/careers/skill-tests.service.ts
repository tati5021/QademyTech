import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  CAREER_LIMITS,
  careerAddressProblem,
  cleanSkillTest,
  levelOf,
  markSkillTest,
  skillTestProblem,
  type SessionUser,
  type SkillTestBoard,
  type SkillTestInput,
  type SkillTestKind,
  type SkillTestResultView,
  type SkillTestSummary,
  type SkillTestView,
  type TestLevel,
  type TestQuestion,
} from '@qademy/shared';
import { bestsellerIds, summarySelect, toSummary } from '../catalog/catalog.service';
import { atRegionalPrice, regionalPrices } from '../commerce/regional-prices';
import { activeSales } from '../commerce/sales';

type Tx = Prisma.TransactionClient;
const invalid = (message: string) => new BadRequestException({ code: 'SKILL_TEST_INVALID', message });
const noTest = () => new NotFoundException({ code: 'SKILL_TEST_NOT_FOUND', message: 'There is no test at this address.' });
const json = (v: unknown) => v as Prisma.InputJsonValue;
const questionsOf = (row: { questions: Prisma.JsonValue }) => row.questions as unknown as TestQuestion[];
const levelsOf = (row: { levels: Prisma.JsonValue }) => row.levels as unknown as TestLevel[];

const resultOf = (userId: string | undefined) => ({ results: { where: { userId: userId ?? '' }, select: { scorePct: true, level: true, takenAt: true } } }) satisfies Prisma.SkillTestInclude;
type Row = Prisma.SkillTestGetPayload<{ include: ReturnType<typeof resultOf> }>;
export const toTestSummary = (r: Row): SkillTestSummary => ({
  slug: r.slug,
  kind: r.kind as SkillTestKind,
  title: r.title,
  summary: r.summary,
  questions: questionsOf(r).length,
  last: r.results[0] ? { scorePct: r.results[0].scorePct, level: r.results[0].level, at: r.results[0].takenAt.toISOString() } : null,
});
export const testInclude = resultOf;

/** Skill and placement tests (FR-ADV-006): taking them, and Admin › Skill tests. Each change is in the audit log. */
@Injectable()
export class SkillTestsService {
  async list(user: SessionUser | null): Promise<SkillTestSummary[]> {
    const rows = await prisma.skillTest.findMany({ where: { published: true }, orderBy: [{ title: 'asc' }, { slug: 'asc' }], include: resultOf(user?.id) });
    return rows.map(toTestSummary);
  }

  async mine(user: SessionUser): Promise<SkillTestSummary[]> {
    const rows = await prisma.skillTest.findMany({ where: { published: true, results: { some: { userId: user.id } } }, include: resultOf(user.id) });
    return rows.map(toTestSummary).sort((a, b) => b.last!.at.localeCompare(a.last!.at));
  }

  async view(slug: string, user: SessionUser | null, any = false): Promise<SkillTestView> {
    const row = await prisma.skillTest.findFirst({ where: { slug, ...(any ? {} : { published: true }) }, include: resultOf(user?.id) });
    if (!row) throw noTest();
    return { ...toTestSummary(row), published: row.published, items: questionsOf(row).map((q) => ({ question: q.question, options: q.options, choose: q.answer.length })) };
  }

  /** Mark a test and say where to start. Staff can also try one that isn't published; that result isn't kept. */
  async submit(slug: string, answers: unknown, user: SessionUser | null, country: string | null): Promise<SkillTestResultView> {
    const row = await prisma.skillTest.findFirst({ where: { slug, ...(user?.canReview ? {} : { published: true }) } });
    if (!row) throw noTest();
    const questions = questionsOf(row);
    const marked = markSkillTest(questions, answers);
    if (!marked) throw new ConflictException({ code: 'SKILL_TEST_CHANGED', message: 'This test has changed since the page was opened. Reload the page and try again.' });
    const level = levelOf(levelsOf(row), marked.pct);
    const saved = !!user && row.published;
    if (saved) {
      const data = { scorePct: marked.pct, level: level.name, topics: json(marked.topics), takenAt: new Date() };
      await prisma.skillTestResult.upsert({ where: { testId_userId: { testId: row.id, userId: user.id } }, update: data, create: { testId: row.id, userId: user.id, ...data } });
    }
    const [rows, sales, best, regional] = await Promise.all([
      prisma.course.findMany({ where: { slug: { in: level.courses }, status: 'PUBLISHED' }, select: summarySelect }),
      activeSales(),
      bestsellerIds(),
      regionalPrices(country),
    ]);
    const bestSet = new Set(best);
    return {
      scorePct: marked.pct,
      right: marked.right,
      total: questions.length,
      level: level.name,
      advice: level.advice,
      topics: marked.topics,
      courses: rows.sort((a, b) => level.courses.indexOf(a.slug) - level.courses.indexOf(b.slug)).map((c) => toSummary(atRegionalPrice(c, regional), sales, bestSet)),
      saved,
    };
  }

  // ---------------------------------------------------------------------------------------------- staff

  async board(): Promise<SkillTestBoard> {
    const rows = await prisma.skillTest.findMany({ orderBy: [{ title: 'asc' }, { slug: 'asc' }], include: { _count: { select: { results: true } } } });
    const slugs = [...new Set(rows.flatMap((r) => levelsOf(r).flatMap((l) => l.courses)))];
    const courses = await prisma.course.findMany({ where: { slug: { in: slugs } }, select: { slug: true, title: true, status: true, instructor: { select: { name: true } } } });
    const bySlug = new Map(courses.map((c) => [c.slug, { slug: c.slug, title: c.title, instructor: c.instructor.name, published: c.status === 'PUBLISHED' }]));
    return {
      tests: rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        kind: r.kind as SkillTestKind,
        title: r.title,
        summary: r.summary,
        questions: questionsOf(r),
        levels: levelsOf(r).map((l) => ({ ...l, courses: l.courses.map((s) => bySlug.get(s) ?? { slug: s, title: s, instructor: 'Deleted course', published: false }) })),
        published: r.published,
        taken: r._count.results,
      })),
    };
  }

  /** One change at a time, so the limits and addresses hold when two people edit together. */
  private async change(fn: (tx: Tx) => Promise<void>): Promise<SkillTestBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('skill-tests'))`;
      await fn(tx);
    });
    return this.board();
  }

  /** A new course must be published; one chosen before may have been unpublished since, and keeps its place. */
  private async check(tx: Tx, input: SkillTestInput, kept: ReadonlySet<string> = new Set()) {
    const test = cleanSkillTest(input);
    const problem = skillTestProblem(test);
    if (problem) throw invalid(problem);
    const wanted = [...new Set(test.levels.flatMap((l) => l.courses))].filter((s) => !kept.has(s));
    const found = new Set((await tx.course.findMany({ where: { slug: { in: wanted }, status: 'PUBLISHED' }, select: { slug: true } })).map((c) => c.slug));
    const missing = wanted.filter((s) => !found.has(s));
    if (missing.length) throw invalid(`There is no published course at ${missing.map((s) => `“${s}”`).join(', ')}.`);
    return { ...test, questions: json(test.questions), levels: json(test.levels) };
  }

  private async old(tx: Tx, id: string) {
    const row = await tx.skillTest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException({ code: 'SKILL_TEST_NOT_FOUND', message: 'That test is no longer here. Refresh to see the latest.' });
    return { slug: row.slug, kind: row.kind, title: row.title, summary: row.summary, questions: row.questions as Prisma.InputJsonValue, levels: row.levels as Prisma.InputJsonValue, published: row.published };
  }

  private audit(tx: Tx, admin: SessionUser, action: string, targetId: string, before?: Prisma.InputJsonValue, after?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId: admin.id, action, targetType: 'SkillTest', targetId, before, after } });
  }

  async add(admin: SessionUser, address: string, input: SkillTestInput): Promise<SkillTestBoard> {
    const slug = address.trim();
    const problem = careerAddressProblem(slug);
    if (problem) throw invalid(problem);
    return this.change(async (tx) => {
      if ((await tx.skillTest.count()) >= CAREER_LIMITS.tests) throw new ConflictException({ code: 'SKILL_TEST_LIMIT', message: `There can be at most ${CAREER_LIMITS.tests} tests. Delete one first.` });
      if (await tx.skillTest.findUnique({ where: { slug }, select: { id: true } })) throw new ConflictException({ code: 'SKILL_TEST_ADDRESS_TAKEN', message: `There is already a test at /skill-tests/${slug}. Choose another address.` });
      const data = await this.check(tx, input);
      const row = await tx.skillTest.create({ data: { slug, ...data } });
      await this.audit(tx, admin, 'skill-test.create', row.id, undefined, { slug, ...data });
    });
  }

  async update(admin: SessionUser, id: string, input: SkillTestInput): Promise<SkillTestBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      const data = await this.check(tx, input, new Set((old.levels as unknown as TestLevel[]).flatMap((l) => l.courses)));
      await tx.skillTest.update({ where: { id }, data });
      await this.audit(tx, admin, 'skill-test.update', id, old, { slug: old.slug, ...data });
    });
  }

  async remove(admin: SessionUser, id: string): Promise<SkillTestBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      await tx.skillTest.delete({ where: { id } });
      await this.audit(tx, admin, 'skill-test.delete', id, old);
    });
  }
}
