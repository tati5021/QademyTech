import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import {
  CAREER_LIMITS,
  careerAddressProblem,
  careerTrackProblem,
  cleanCareerTrack,
  projectLink,
  trackPct,
  type CareerTrackBoard,
  type CareerTrackInput,
  type CareerTrackSummary,
  type CareerTrackView,
  type LearningPathSummary,
  type SessionUser,
  type TrackItem,
  type TrackProgress,
} from '@qademy/shared';
import { LearningPathsService } from '../learning-paths/learning-paths.service';
import { testInclude, toTestSummary } from './skill-tests.service';

type Tx = Prisma.TransactionClient;
const invalid = (message: string) => new BadRequestException({ code: 'CAREER_TRACK_INVALID', message });
const noTrack = () => new NotFoundException({ code: 'CAREER_TRACK_NOT_FOUND', message: 'There is no career track at this address.' });
const json = (v: unknown) => v as Prisma.InputJsonValue;
const itemsOf = (v: Prisma.JsonValue) => v as unknown as TrackItem[];
const NOTHING: TrackProgress = { projects: {}, ready: [] };

const include = (userId: string | undefined) =>
  ({
    paths: { orderBy: { position: 'asc' }, select: { path: { select: { slug: true } } } },
    progress: { where: { userId: userId ?? '' }, select: { data: true } },
    test: { include: testInclude(userId) },
  }) satisfies Prisma.CareerTrackInclude;
type Row = Prisma.CareerTrackGetPayload<{ include: ReturnType<typeof include> }>;

/** Career tracks (FR-ADV-007): what learners see and tick off, and Admin › Career tracks. Each change is in the audit log. */
@Injectable()
export class CareerTracksService {
  constructor(private readonly paths: LearningPathsService) {}

  /** `cards`: every published path that can be finished now, for this person. */
  private summary(r: Row, cards: LearningPathSummary[]): CareerTrackSummary & { pathCards: LearningPathSummary[]; progress: TrackProgress } {
    const pathCards = r.paths.flatMap(({ path }) => cards.find((c) => c.slug === path.slug) ?? []);
    const projects = itemsOf(r.projects), interview = itemsOf(r.interview);
    const progress = (r.progress[0]?.data as unknown as TrackProgress | undefined) ?? NOTHING;
    const pct = trackPct({ paths: pathCards, projects, interview }, progress);
    return {
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      paths: pathCards.length,
      courses: pathCards.reduce((n, p) => n + p.courses, 0),
      projects: projects.length,
      interview: interview.length,
      pct: pct || null,
      pathCards,
      progress,
    };
  }

  async list(user: SessionUser | null): Promise<CareerTrackSummary[]> {
    const [rows, cards] = await Promise.all([prisma.careerTrack.findMany({ where: { published: true }, orderBy: [{ title: 'asc' }, { slug: 'asc' }], include: include(user?.id) }), this.paths.list(user)]);
    return rows.map((r) => {
      const { pathCards: _cards, progress: _progress, ...summary } = this.summary(r, cards);
      return summary;
    });
  }

  /** Tracks in which the person ticked something off. Courses alone don't join a track: many tracks share a path. */
  async mine(user: SessionUser): Promise<CareerTrackSummary[]> {
    const begun = new Set((await prisma.careerTrack.findMany({ where: { published: true, progress: { some: { userId: user.id } } }, select: { slug: true } })).map((t) => t.slug));
    return begun.size ? (await this.list(user)).filter((t) => begun.has(t.slug)) : [];
  }

  async view(slug: string, user: SessionUser | null, any = false): Promise<CareerTrackView> {
    const [row, cards] = await Promise.all([prisma.careerTrack.findFirst({ where: { slug, ...(any ? {} : { published: true }) }, include: include(user?.id) }), this.paths.list(user)]);
    if (!row) throw noTrack();
    return { ...this.summary(row, cards), body: row.body, published: row.published, projectItems: itemsOf(row.projects), interviewItems: itemsOf(row.interview), test: row.test?.published ? toTestSummary(row.test) : null };
  }

  async tick(slug: string, user: SessionUser, body: { item?: unknown; done?: unknown; link?: unknown }): Promise<CareerTrackView> {
    const row = await prisma.careerTrack.findFirst({ where: { slug, published: true }, select: { id: true, projects: true, interview: true } });
    if (!row) throw noTrack();
    const item = typeof body.item === 'string' ? body.item : '';
    const projects = itemsOf(row.projects), interview = itemsOf(row.interview);
    const isProject = projects.some((p) => p.id === item);
    if (typeof body.done !== 'boolean' || (!isProject && !interview.some((q) => q.id === item))) {
      throw new BadRequestException({ code: 'NO_SUCH_ITEM', message: 'This track has changed since the page was opened. Reload the page and try again.' });
    }
    const link = isProject ? projectLink(body.link) : null;
    if (link === undefined) throw invalid('The link must be a web address that starts with https://.');
    await prisma.$transaction(async (tx) => {
      const key = { trackId: row.id, userId: user.id };
      // Two ticks at once must both be kept: the row is locked while one is written.
      await tx.careerProgress.createMany({ data: { ...key, data: json(NOTHING) }, skipDuplicates: true });
      await tx.$queryRaw`SELECT 1 FROM "CareerProgress" WHERE "trackId" = ${row.id} AND "userId" = ${user.id} FOR UPDATE`;
      const now = (await tx.careerProgress.findUniqueOrThrow({ where: { trackId_userId: key } })).data as unknown as TrackProgress;
      const next: TrackProgress = { projects: { ...now.projects }, ready: now.ready.filter((id) => id !== item) };
      if (isProject) {
        if (body.done) next.projects[item] = { link, at: now.projects[item]?.at ?? new Date().toISOString() };
        else delete next.projects[item];
      } else if (body.done) next.ready.push(item);
      await tx.careerProgress.update({ where: { trackId_userId: key }, data: { data: json(next) } });
    });
    return this.view(slug, user);
  }

  // ---------------------------------------------------------------------------------------------- staff

  async board(): Promise<CareerTrackBoard> {
    const [rows, paths, tests] = await Promise.all([
      prisma.careerTrack.findMany({
        orderBy: [{ title: 'asc' }, { slug: 'asc' }],
        include: { paths: { orderBy: { position: 'asc' }, select: { path: { select: { slug: true } } } }, test: { select: { slug: true } }, _count: { select: { progress: true } } },
      }),
      prisma.learningPath.findMany({ orderBy: { title: 'asc' }, select: { slug: true, title: true, published: true } }),
      prisma.skillTest.findMany({ orderBy: { title: 'asc' }, select: { slug: true, title: true, published: true } }),
    ]);
    return {
      tracks: rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, summary: r.summary, body: r.body, paths: r.paths.map((p) => p.path.slug), projects: itemsOf(r.projects), interview: itemsOf(r.interview), test: r.test?.slug ?? null, published: r.published, learners: r._count.progress })),
      paths,
      tests,
    };
  }

  private async change(fn: (tx: Tx) => Promise<void>): Promise<CareerTrackBoard> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('career-tracks'))`;
      await fn(tx);
    });
    return this.board();
  }

  private async check(tx: Tx, input: CareerTrackInput) {
    const track = cleanCareerTrack(input);
    const problem = careerTrackProblem(track);
    if (problem) throw invalid(problem);
    const paths = new Map((await tx.learningPath.findMany({ where: { slug: { in: track.paths } }, select: { id: true, slug: true } })).map((p) => [p.slug, p.id]));
    const missing = track.paths.filter((s) => !paths.has(s));
    if (missing.length) throw invalid(`There is no learning path at ${missing.map((s) => `“${s}”`).join(', ')}.`);
    const test = track.test ? await tx.skillTest.findUnique({ where: { slug: track.test }, select: { id: true } }) : null;
    if (track.test && !test) throw invalid(`There is no test at “${track.test}”.`);
    const { paths: _paths, test: _test, ...rest } = track;
    return {
      track,
      data: { ...rest, projects: json(track.projects), interview: json(track.interview), testId: test?.id ?? null, paths: { createMany: { data: track.paths.map((s, position) => ({ pathId: paths.get(s)!, position })) } } },
    };
  }

  private async old(tx: Tx, id: string) {
    const r = await tx.careerTrack.findUnique({ where: { id }, include: { paths: { orderBy: { position: 'asc' }, select: { path: { select: { slug: true } } } }, test: { select: { slug: true } } } });
    if (!r) throw new NotFoundException({ code: 'CAREER_TRACK_NOT_FOUND', message: 'That career track is no longer here. Refresh to see the latest.' });
    return { slug: r.slug, title: r.title, summary: r.summary, body: r.body, paths: r.paths.map((p) => p.path.slug), projects: r.projects as Prisma.InputJsonValue, interview: r.interview as Prisma.InputJsonValue, test: r.test?.slug ?? null, published: r.published };
  }

  private audit(tx: Tx, admin: SessionUser, action: string, targetId: string, before?: Prisma.InputJsonValue, after?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId: admin.id, action, targetType: 'CareerTrack', targetId, before, after } });
  }

  async add(admin: SessionUser, address: string, input: CareerTrackInput): Promise<CareerTrackBoard> {
    const slug = address.trim();
    const problem = careerAddressProblem(slug);
    if (problem) throw invalid(problem);
    return this.change(async (tx) => {
      if ((await tx.careerTrack.count()) >= CAREER_LIMITS.tracks) throw new ConflictException({ code: 'CAREER_TRACK_LIMIT', message: `There can be at most ${CAREER_LIMITS.tracks} career tracks. Delete one first.` });
      if (await tx.careerTrack.findUnique({ where: { slug }, select: { id: true } })) throw new ConflictException({ code: 'CAREER_TRACK_ADDRESS_TAKEN', message: `There is already a career track at /career-tracks/${slug}. Choose another address.` });
      const { track, data } = await this.check(tx, input);
      const row = await tx.careerTrack.create({ data: { slug, ...data } });
      await this.audit(tx, admin, 'career-track.create', row.id, undefined, json({ slug, ...track }));
    });
  }

  async update(admin: SessionUser, id: string, input: CareerTrackInput): Promise<CareerTrackBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      const { track, data } = await this.check(tx, input);
      await tx.careerTrackPath.deleteMany({ where: { trackId: id } });
      await tx.careerTrack.update({ where: { id }, data });
      await this.audit(tx, admin, 'career-track.update', id, old, json({ slug: old.slug, ...track }));
    });
  }

  async remove(admin: SessionUser, id: string): Promise<CareerTrackBoard> {
    return this.change(async (tx) => {
      const old = await this.old(tx, id);
      await tx.careerTrack.delete({ where: { id } });
      await this.audit(tx, admin, 'career-track.delete', id, old);
    });
  }
}
