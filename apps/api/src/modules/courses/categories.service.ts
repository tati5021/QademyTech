import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { slugify, type AdminCategory, type SessionUser } from '@qademy/shared';

const inOrder = [{ position: 'asc' }, { name: 'asc' }] satisfies Prisma.CategoryOrderByWithRelationInput[];

/**
 * The catalog's categories and subcategories (FR-ADM-002), for admins and content moderators: add, rename, move a
 * subcategory under another category, and put them in order. Two levels only.
 *
 * A category's slug is set when it is added and never changes: it is in catalog links (/courses?category=…) and in the
 * folder names of its courses, so renaming or moving a category breaks neither. Every change is in the audit log.
 */
@Injectable()
export class CategoriesService {
  /** Every category in order, with or without courses. */
  async list(): Promise<AdminCategory[]> {
    const courses = { select: { status: true } };
    const rows = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: inOrder,
      select: { id: true, name: true, slug: true, courses, children: { orderBy: inOrder, select: { id: true, name: true, slug: true, courses } } },
    });
    const count = <T extends { courses: { status: string }[] }>({ courses, ...row }: T) => ({
      ...row,
      courses: courses.length,
      published: courses.filter((c) => c.status === 'PUBLISHED').length,
    });
    return rows.map((r) => ({ ...count(r), children: r.children.map(count) }));
  }

  private clean(name: string): string {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || !slugify(clean)) throw new BadRequestException({ code: 'BAD_NAME', message: 'Give the category a name of at least 2 characters, with letters or digits.' });
    return clean;
  }

  /** Names are unique across both levels: learners search and browse by them. */
  private async nameFree(name: string, exceptId?: string) {
    const all = await prisma.category.findMany({ select: { id: true, name: true } });
    const same = all.find((c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase());
    if (same) throw new ConflictException({ code: 'CATEGORY_EXISTS', message: `There is already a category called “${same.name}”.` });
  }

  /** A category that can have subcategories. */
  private async topLevel(id: string) {
    const parent = await prisma.category.findUnique({ where: { id }, select: { id: true, name: true, parentId: true } });
    if (!parent) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'There is no such category.' });
    if (parent.parentId) throw new BadRequestException({ code: 'TOO_DEEP', message: 'Categories have two levels: a subcategory cannot have its own subcategories.' });
    return parent;
  }

  /** The place after the last one under a category (or at the top level). */
  private async nextPosition(parentId: string | null): Promise<number> {
    const last = await prisma.category.aggregate({ where: { parentId }, _max: { position: true } });
    return (last._max.position ?? -1) + 1;
  }

  /** A new category, or a subcategory of a top-level one, at the end of its list. Its slug is also its folder name. */
  async create(admin: SessionUser, name: string, parentId?: string): Promise<AdminCategory[]> {
    const clean = this.clean(name);
    const parent = parentId ? await this.topLevel(parentId) : null;
    await this.nameFree(clean);
    const slug = slugify(clean);
    const taken = await prisma.category.findUnique({ where: { slug }, select: { name: true } });
    if (taken) throw new ConflictException({ code: 'CATEGORY_EXISTS', message: `“${taken.name}” already has the address “${slug}”. Choose another name.` });
    const position = await this.nextPosition(parent?.id ?? null);
    await prisma.$transaction(async (tx) => {
      const row = await tx.category.create({ data: { name: clean, slug, parentId: parent?.id ?? null, position } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: 'category.create', targetType: 'Category', targetId: row.id, after: { name: clean, slug, parent: parent?.name ?? null } } });
    });
    return this.list();
  }

  /** Rename a category, and, for a subcategory, move it under another category (to the end of its list). */
  async update(admin: SessionUser, id: string, change: { name?: string; parentId?: string }): Promise<AdminCategory[]> {
    const row = await prisma.category.findUnique({ where: { id }, select: { id: true, name: true, parentId: true, parent: { select: { name: true } } } });
    if (!row) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'There is no such category.' });
    const name = change.name === undefined ? row.name : this.clean(change.name);
    const moving = change.parentId !== undefined && change.parentId !== row.parentId;
    if (moving && !row.parentId) throw new BadRequestException({ code: 'TOP_LEVEL', message: 'Only a subcategory can be moved under another category.' });
    const parent = moving ? await this.topLevel(change.parentId!) : null;
    if (name !== row.name) await this.nameFree(name, id);
    if (name === row.name && !parent) return this.list();
    await prisma.$transaction([
      prisma.category.update({ where: { id }, data: { name, ...(parent ? { parentId: parent.id, position: await this.nextPosition(parent.id) } : {}) } }),
      prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: 'category.update',
          targetType: 'Category',
          targetId: id,
          before: { name: row.name, parent: row.parent?.name ?? null },
          after: { name, parent: (parent ?? row.parent)?.name ?? null },
        },
      }),
    ]);
    return this.list();
  }

  /**
   * Put the top-level categories, or one category's subcategories, in this order. The ids must be exactly the ones there
   * now, so an order made from an older list can't hide what someone else added or moved meanwhile (409).
   */
  async reorder(admin: SessionUser, parentId: string | null, ids: string[]): Promise<AdminCategory[]> {
    if (parentId) await this.topLevel(parentId);
    const now = await prisma.category.findMany({ where: { parentId }, orderBy: inOrder, select: { id: true, name: true } });
    const name = new Map(now.map((c) => [c.id, c.name]));
    if (ids.length !== now.length || new Set(ids).size !== ids.length || !ids.every((id) => name.has(id))) {
      throw new ConflictException({ code: 'CATEGORIES_CHANGED', message: 'The categories have changed since you opened this page. Refresh it and try again.' });
    }
    if (ids.every((id, i) => id === now[i].id)) return this.list();
    await prisma.$transaction([
      ...ids.map((id, position) => prisma.category.update({ where: { id }, data: { position } })),
      prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: 'category.reorder',
          targetType: 'Category',
          targetId: parentId ?? 'top',
          before: { order: now.map((c) => c.name) },
          after: { order: ids.map((id) => name.get(id)!) },
        },
      }),
    ]);
    return this.list();
  }
}
