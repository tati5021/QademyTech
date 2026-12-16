import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CategoryManager } from '@/components/admin/category-manager';
import { getSessionUser } from '@/lib/session';
import { getAdminCategories } from '@/lib/studio';

export const metadata = { title: 'Categories' };

/** The catalog's categories and subcategories (FR-ADM-002): add, rename, move and put in order. */
export default async function AdminCategoriesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/categories');
  if (!user.canReview) redirect('/admin');
  const categories = await getAdminCategories();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Categories</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Courses are filed in subcategories. This is the order learners see in the Explore menu and the catalog, which leave out categories without a
        published course. Renaming or moving a category keeps its web address, so links to it and its courses go on working.
      </p>
      {categories === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the categories just now. Please try again in a moment.</p>
      ) : (
        <CategoryManager initial={categories} />
      )}
    </section>
  );
}
