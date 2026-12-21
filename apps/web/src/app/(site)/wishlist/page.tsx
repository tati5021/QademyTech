import Link from 'next/link';
import { redirect } from 'next/navigation';
import { WishlistList } from '@/components/catalog/wishlist-list';
import { getWishlist } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Wishlist' };

/** The signed-in person's wishlist (FR-DSC-006): courses they want to remember, to buy or enrol in later. */
export default async function WishlistPage() {
  if (!(await getSessionUser())) redirect('/login?next=/wishlist');
  const wishlist = await getWishlist();
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Wishlist</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Courses you’ve saved with the heart, newest first. A course leaves your wishlist when you enrol in it or buy it.
      </p>
      {wishlist === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your wishlist just now. Please try again in a moment.</p>
      ) : (
        <WishlistList initial={wishlist.courses} />
      )}
      <p className="mt-10 text-body-sm">
        <Link href="/courses" className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
          Browse more courses
        </Link>
      </p>
    </section>
  );
}
