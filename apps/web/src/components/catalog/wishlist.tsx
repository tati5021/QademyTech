'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { WishlistSlugs } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { useT } from '../language';
import { HeartIcon } from '../icons';

/** Fired on window when the wishlist changes, so other parts of the page (the Wishlist page) can follow. */
export const WISHLIST_EVENT = 'qademy:wishlist';

interface WishlistState {
  signedIn: boolean;
  has: (slug: string) => boolean;
  /** Add or take off a course; resolves to an error message, or null. */
  toggle: (slug: string, title: string) => Promise<string | null>;
  /** What the last change did, for the page's live region. */
  said: string;
}

const Ctx = createContext<WishlistState | null>(null);

/**
 * The signed-in person's wishlist (FR-DSC-006), for every heart on the page: the site layout passes the slugs on it.
 * One live region says what each change did, for screen readers.
 */
export function WishlistProvider({ initial, signedIn, children }: { initial: string[]; signedIn: boolean; children: React.ReactNode }) {
  const t = useT();
  const [slugs, setSlugs] = useState(() => new Set(initial));
  const [said, setSaid] = useState('');
  // The server's list again after a refresh (say, after enrolling, which takes the course off).
  const key = initial.join(' ');
  useEffect(() => setSlugs(new Set(key ? key.split(' ') : [])), [key]);

  const toggle = useCallback(
    async (slug: string, title: string) => {
      const on = slugs.has(slug);
      try {
        const next = await apiSend<WishlistSlugs>(on ? 'DELETE' : 'PUT', `/wishlist/${encodeURIComponent(slug)}`);
        setSlugs(new Set(next.slugs));
        setSaid(t(on ? 'Removed {title} from your wishlist.' : 'Added {title} to your wishlist.', { title }));
        window.dispatchEvent(new CustomEvent(WISHLIST_EVENT, { detail: next.slugs }));
        return null;
      } catch (err) {
        const message = err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.';
        setSaid(message);
        return message;
      }
    },
    [slugs, t],
  );

  const value = useMemo(() => ({ signedIn, has: (s: string) => slugs.has(s), toggle, said }), [signedIn, slugs, toggle, said]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <p role="status" className="sr-only">
        {said}
      </p>
    </Ctx.Provider>
  );
}

export function useWishlist(): WishlistState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWishlist needs a WishlistProvider');
  return ctx;
}

const loginHref = (path: string) => `/login?next=${encodeURIComponent(path)}`;

/** The heart on a course card: adds the course to the wishlist or takes it off; a guest is sent to log in. */
export function WishlistHeart({ slug, title, className = '' }: { slug: string; title: string; className?: string }) {
  const t = useT();
  const { signedIn, has, toggle } = useWishlist();
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const on = has(slug);
  const look = `grid size-11 place-items-center rounded-full bg-bg/95 shadow-sm ring-1 ring-border transition-colors hover:text-primary ${className}`;

  if (!signedIn)
    return (
      <Link href={loginHref(path)} className={`${look} text-text`} aria-label={t('Log in to add {title} to your wishlist', { title })} title={t('Add to wishlist')}>
        <HeartIcon size={20} />
      </Link>
    );
  return (
    <button
      type="button"
      className={`${look} disabled:cursor-wait ${on ? 'text-primary' : 'text-text'}`}
      aria-pressed={on}
      aria-label={t('Wishlist {title}', { title })}
      title={on ? t('Remove from wishlist') : t('Add to wishlist')}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await toggle(slug, title);
        setBusy(false);
      }}
    >
      <HeartIcon size={20} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

/** The course page's wishlist button, under Buy or Enrol. */
export function WishlistButton({ slug, title }: { slug: string; title: string }) {
  const t = useT();
  const { signedIn, has, toggle } = useWishlist();
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = has(slug);
  const look = 'flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border-strong text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';

  if (!signedIn)
    return (
      <Link href={loginHref(path)} className={look}>
        <HeartIcon size={18} /> {t('Add to wishlist')}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        className={look}
        aria-pressed={on}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(await toggle(slug, title));
          setBusy(false);
        }}
      >
        <HeartIcon size={18} fill={on ? 'currentColor' : 'none'} className={on ? 'text-primary' : ''} /> {on ? t('On your wishlist') : t('Add to wishlist')}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </>
  );
}
