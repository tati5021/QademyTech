'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatInZone, INBOX_LIMITS, unreadBadge, type Cart, type CategoryNode, type InAppNotification, type NotificationList, type SessionUser, type UnreadCount } from '@qademy/shared';
import { businessMenu, exploreCategories as staticCategories, exploreGoals, teachCard, withLiveCategories, type MenuNode } from '@/content/navigation';
import { apiPost, apiSend } from '@/lib/api';
import { headerIconItem, headerItem } from './header-styles';
import { BellIcon, CartIcon, ChevronRightIcon } from './icons';
import { useLocale, useT } from './language';
import { LocalPrice } from './local-price';
import { useTimeZone } from './time-zone';
import { dated } from '@/lib/counts';


const CLOSE_DELAY = 150;
const HOVER_INTENT = 120;

/**
 * Open on pointer hover or keyboard focus, close shortly after the pointer leaves (so it can
 * cross the gap to the panel), when focus leaves, or on Escape.
 */
function useHoverMenu() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const show = useCallback(() => {
    cancel();
    setOpen(true);
  }, []);
  const hide = useCallback(() => {
    cancel();
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
  }, []);
  const close = useCallback(() => {
    cancel();
    setOpen(false);
  }, []);

  useEffect(() => cancel, []);

  const rootProps = {
    ref: root,
    onMouseEnter: show,
    onMouseLeave: hide,
    // Open only when focus arrives from outside, so moving focus within the menu (or back to the
    // trigger after Escape) doesn't reopen it.
    onFocus: (e: React.FocusEvent) => {
      if (!root.current?.contains(e.relatedTarget as Node | null)) show();
    },
    onBlur: (e: React.FocusEvent) => {
      if (!root.current?.contains(e.relatedTarget as Node | null)) close();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        close();
        (root.current?.querySelector('[data-menu-trigger]') as HTMLElement | null)?.focus();
      }
    },
  };
  return { open, close, rootProps };
}

/** The positioned panel under a trigger. The top padding bridges the gap below the header. */
function Panel({ open, align = 'left', id, children }: { open: boolean; align?: 'left' | 'right'; id: string; children: React.ReactNode }) {
  return (
    <div
      id={id}
      className={`absolute top-full z-50 pt-4 ${align === 'right' ? 'right-0' : 'left-0'} ${
        open ? 'visible opacity-100 transition-opacity duration-150' : 'invisible opacity-0'
      }`}
    >
      <div className="rounded-lg border border-border bg-bg shadow-lg">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- Explore (cascading menu)

function MenuColumn({
  items,
  activeIndex,
  onActivate,
  heading,
  onNavigate,
}: {
  items: MenuNode[];
  activeIndex: number | null;
  onActivate?: (i: number) => void;
  heading?: string;
  onNavigate: () => void;
}) {
  const t = useT();
  // Hover intent: switch the open submenu only after the pointer rests on a row briefly, so a
  // diagonal move toward the submenu doesn't flip it by crossing the rows in between.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  const hoverRow = (i: number) => {
    clear();
    if (onActivate) timer.current = setTimeout(() => onActivate(i), HOVER_INTENT);
  };
  return (
    <ul className="flex flex-col py-2" onMouseLeave={clear}>
      {heading && <li className="px-4 pt-2 pb-1 text-caption font-bold text-text-secondary">{t(heading)}</li>}
      {items.map((item, i) => {
        const active = activeIndex === i;
        return (
          <li key={item.label}>
            <Link
              href={item.href}
              onMouseEnter={() => hoverRow(i)}
              onFocus={() => onActivate?.(i)}
              onClick={onNavigate}
              aria-haspopup={item.children ? 'true' : undefined}
              aria-expanded={item.children ? active : undefined}
              className={`flex items-center justify-between gap-4 px-4 py-2 text-body-sm transition-colors ${
                active ? 'bg-teal-50 text-primary' : 'text-text hover:bg-teal-50 hover:text-primary'
              }`}
            >
              {t(item.label)}
              {item.children && <ChevronRightIcon size={16} className="shrink-0 text-text-secondary" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** `categories`: the live category tree, merged into the menu so newly approved categories appear. */
export function ExploreMenu({ categories = [] }: { categories?: CategoryNode[] }) {
  const t = useT();
  const exploreCategories = useMemo(() => withLiveCategories(staticCategories, categories), [categories]);
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  // Path through the tree: [first-column key, second-column index]
  const [first, setFirst] = useState<{ group: 'goal' | 'cat'; index: number } | null>(null);
  const [second, setSecond] = useState<number | null>(null);

  useEffect(() => {
    if (!open) {
      setFirst(null);
      setSecond(null);
    }
  }, [open]);

  const level1 = first ? (first.group === 'goal' ? exploreGoals : exploreCategories)[first.index] : null;
  const level2 = level1?.children?.[second ?? -1] ?? null;

  const activate = (group: 'goal' | 'cat') => (index: number) => {
    setFirst({ group, index });
    setSecond(null);
  };

  return (
    <div className="relative hidden lg:block" {...rootProps}>
      <Link href="/courses" data-menu-trigger data-open={open} aria-expanded={open} aria-controls={id} className={`${headerItem} flex`}>
        {t('Explore')}
      </Link>
      <Panel open={open} id={id}>
        <nav aria-label={t('Explore courses')} className="flex max-h-[calc(100vh-140px)] divide-x divide-border overflow-hidden">
          <div className="w-64 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <MenuColumn
              heading="Explore by goal"
              items={exploreGoals}
              activeIndex={first?.group === 'goal' ? first.index : null}
              onActivate={activate('goal')}
              onNavigate={close}
            />
            <div className="mx-4 border-t border-border" />
            <MenuColumn
              items={exploreCategories}
              activeIndex={first?.group === 'cat' ? first.index : null}
              onActivate={activate('cat')}
              onNavigate={close}
            />
          </div>
          {level1?.children && (
            <div className="w-64 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <MenuColumn
                items={level1.children}
                activeIndex={second}
                onActivate={(i) => setSecond(i)}
                heading={first?.group === 'cat' ? level1.label : undefined}
                onNavigate={close}
              />
            </div>
          )}
          {level2?.children && (
            <div className="w-64 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <MenuColumn items={level2.children} activeIndex={null} heading="Popular topics" onNavigate={close} />
            </div>
          )}
        </nav>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------- Simple hover cards

export function BusinessMenu() {
  const t = useT();
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  return (
    <div className="relative hidden xl:block" {...rootProps}>
      <Link href="/business" data-menu-trigger data-open={open} aria-expanded={open} aria-controls={id} className={`${headerItem} flex`}>
        {t('Qademy Business')}
      </Link>
      <Panel open={open} id={id}>
        <ul className="w-64 py-2">
          {businessMenu.map((item) => (
            <li key={item.label}>
              <Link href={item.href} onClick={close} className="block px-4 py-2.5 text-body text-text hover:bg-teal-50 hover:text-primary">
                {t(item.label)}
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function TeachMenu() {
  const t = useT();
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  return (
    <div className="relative hidden xl:block" {...rootProps}>
      <Link href="/instructor" data-menu-trigger data-open={open} aria-expanded={open} aria-controls={id} className={`${headerItem} flex`}>
        {t('Teach on Qademy')}
      </Link>
      <Panel open={open} id={id} align="right">
        <div className="w-72 p-5 text-center">
          <p className="font-display text-h4">{t(teachCard.text)}</p>
          <Link
            href={teachCard.cta.href}
            onClick={close}
            className="mt-4 flex h-11 items-center justify-center rounded-md bg-primary text-button text-on-primary transition-colors hover:bg-primary-hover"
          >
            {t(teachCard.cta.label)}
          </Link>
        </div>
      </Panel>
    </div>
  );
}

/** The cart (FR-PAY-001): how many courses are in it, and on hover the latest ones with the total. */
export function CartMenu({ cart }: { cart: Cart | null }) {
  const t = useT();
  const locale = useLocale();
  const inr = (minor: number, currency: string) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
  const count = cart?.count ?? 0;
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  return (
    <div className="relative" {...rootProps}>
      <Link href="/cart" data-menu-trigger data-open={open} aria-expanded={open} aria-controls={id} className={`${headerIconItem} relative`} aria-label={count === 0 ? t('Cart') : count === 1 ? t('Cart, 1 course') : t('Cart, {n} courses', { n: count })}>
        <CartIcon />
        {count > 0 && (
          <span aria-hidden="true" className="absolute top-0 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-caption font-bold text-on-primary">
            {count}
          </span>
        )}
      </Link>
      <Panel open={open} id={id} align="right">
        {cart && count > 0 ? (
          <div className="w-80 p-5">
            <ul className="flex flex-col gap-3">
              {[...cart.items].reverse().slice(0, 3).map((i) => (
                <li key={i.slug} className="flex justify-between gap-3 text-body-sm">
                  <span className="min-w-0 font-semibold">{i.title}</span>
                  <span className="shrink-0">{i.state === 'buy' ? inr(i.priceMinor, i.currency) : i.state === 'free' ? t('Free') : t('Unavailable')}</span>
                </li>
              ))}
            </ul>
            {count > 3 && <p className="mt-3 text-body-sm text-text-secondary">{t('and {n} more', { n: count - 3 })}</p>}
            <p className="mt-4 flex justify-between border-t border-border pt-3 text-label">
              <span>{t('Total')}</span>
              <span className="text-right">
                {inr(cart.totalMinor, cart.currency)} <LocalPrice priceMinor={cart.totalMinor} className="block text-body-sm font-normal text-text-secondary" />
              </span>
            </p>
            <Link href="/cart" onClick={close} className="mt-4 flex h-11 items-center justify-center rounded-md bg-primary text-button text-on-primary transition-colors hover:bg-primary-hover">
              {t('Go to cart')}
            </Link>
          </div>
        ) : (
          <div className="w-72 p-5 text-center">
            <p className="text-body text-text-secondary">{t('Your cart is empty.')}</p>
            <Link href="/courses" onClick={close} className="mt-2 inline-block text-label text-primary hover:text-primary-hover hover:underline">
              {t('Keep shopping')}
            </Link>
          </div>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------- Notifications (FR-NOT-003)

/** The event the Notifications page sends when it changes what is read, so the bell's count follows. */
export const UNREAD_EVENT = 'qademy:unread';
export const announceUnread = (unread: number) => window.dispatchEvent(new CustomEvent<number>(UNREAD_EVENT, { detail: unread }));

/**
 * The bell: how many notifications are unread, asked for once a minute while the tab is visible and when the person
 * comes back to it. Hovering or focusing it shows the latest five; opening one marks it read and goes where it leads.
 */
export function NotificationsMenu({ initialUnread }: { initialUnread: number }) {
  const t = useT();
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  const router = useRouter();
  const timeZone = useTimeZone();
  const [unread, setUnread] = useState(initialUnread);
  const [latest, setLatest] = useState<InAppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => setUnread(initialUnread), [initialUnread]);

  // The count: every minute while the tab is visible, at once when it becomes visible again, and from the page.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await apiSend<UnreadCount>('GET', '/notifications/unread-count');
        if (!stopped) setUnread(r.unread);
      } catch {
        // Signed out or offline: keep the last count.
      }
    };
    const timer = setInterval(check, INBOX_LIMITS.pollMs);
    const onVisible = () => void check();
    const onEvent = (e: Event) => setUnread((e as CustomEvent<number>).detail);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(UNREAD_EVENT, onEvent);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(UNREAD_EVENT, onEvent);
    };
  }, []);

  // The latest few, each time the panel opens.
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    setFailed(false);
    apiSend<NotificationList>('GET', '/notifications')
      .then((r) => {
        if (stopped) return;
        setLatest(r.notifications.slice(0, INBOX_LIMITS.panelSize));
        setUnread(r.unread);
      })
      .catch(() => !stopped && setFailed(true));
    return () => {
      stopped = true;
    };
  }, [open]);

  const openOne = async (e: React.MouseEvent, n: InAppNotification) => {
    e.preventDefault();
    close();
    if (!n.read) {
      try {
        setUnread((await apiSend<UnreadCount>('POST', `/notifications/${encodeURIComponent(n.id)}/read`)).unread);
      } catch {
        // Still go there.
      }
    }
    router.push(n.link ?? '/notifications');
  };

  const readAll = async () => {
    try {
      setUnread((await apiSend<UnreadCount>('POST', '/notifications/read-all')).unread);
      setLatest((l) => l?.map((n) => ({ ...n, read: true })) ?? null);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="relative" {...rootProps}>
      <Link href="/notifications" data-menu-trigger data-open={open} aria-expanded={open} aria-controls={id} className={`${headerIconItem} relative`} aria-label={unread ? t('Notifications, {n} unread', { n: unread }) : t('Notifications')}>
        <BellIcon />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute top-0 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-caption font-bold text-on-primary">
            {unreadBadge(unread)}
          </span>
        )}
      </Link>
      <Panel open={open} id={id} align="right">
        <div className="w-88 max-w-[calc(100vw-2rem)] p-2">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 pt-2 pb-3">
            <p className="font-display text-h4">{t('Notifications')}</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="rounded-md px-2 py-1 text-label text-primary hover:bg-bg-muted hover:underline">
                {t('Mark all as read')}
              </button>
            )}
          </div>
          {failed ? (
            <p className="px-3 py-4 text-body-sm text-text-secondary">{t('We couldn’t load your notifications just now.')}</p>
          ) : latest === null ? (
            <p className="px-3 py-4 text-body-sm text-text-secondary">{t('Loading…')}</p>
          ) : latest.length === 0 ? (
            <p className="px-3 py-4 text-body-sm text-text-secondary">{t('No notifications yet. Answers, grades and announcements will show here.')}</p>
          ) : (
            <ul className="py-1">
              {latest.map((n) => (
                <li key={n.id}>
                  <Link href={n.link ?? '/notifications'} onClick={(e) => void openOne(e, n)} className="flex gap-2 rounded-md px-3 py-2 transition-colors hover:bg-bg-muted">
                    <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? '' : 'bg-primary'}`} />
                    <span className="min-w-0">
                      <span className={`block text-body-sm break-words ${n.read ? 'text-text-secondary' : 'font-semibold text-text'}`}>
                        {!n.read && <span className="sr-only">{t('Unread:')} </span>}
                        {t(n.title)}
                      </span>
                      <span className="block text-caption text-text-secondary">{dated(t, formatInZone(n.createdAt, 'dateTime', timeZone))}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/notifications" onClick={close} className="mt-1 block rounded-md border-t border-border px-3 py-3 text-center text-label text-primary hover:bg-bg-muted hover:underline">
            {t('See all notifications')}
          </Link>
        </div>
      </Panel>
    </div>
  );
}

/** Signed-in account: initials avatar opening a card with the name, email, links and Log out. */
export function AccountMenu({ user }: { user: SessionUser }) {
  const t = useT();
  const { open, close, rootProps } = useHoverMenu();
  const id = useId();
  const [busy, setBusy] = useState(false);

  const logOut = async () => {
    setBusy(true);
    try {
      await apiPost('/auth/logout', {});
    } finally {
      // Full reload so every server-rendered part of the page sees the signed-out state.
      window.location.assign('/');
    }
  };

  const item = 'block rounded-md px-3 py-2 text-body-sm text-text transition-colors hover:bg-bg-muted hover:text-primary';
  return (
    <div className="relative sm:ml-1" {...rootProps}>
      <Link
        href="/my-learning"
        data-menu-trigger
        data-open={open}
        aria-expanded={open}
        aria-controls={id}
        // The name starts with the initials shown, so speech users can say what they see (WCAG 2.5.3).
        aria-label={user.avatarUrl ? t('Account: {name}', { name: user.name }) : t('{initials}: account, {name}', { initials: user.initials, name: user.name })}
        className="grid size-10 place-items-center overflow-hidden rounded-full bg-text font-display text-label text-bg transition-opacity hover:opacity-85"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
          <img src={user.avatarUrl} alt="" width={40} height={40} className="size-full object-cover" />
        ) : (
          user.initials
        )}
      </Link>
      <Panel open={open} id={id} align="right">
        {/* Never taller than the window (the header stays put, so the page can't scroll to the rest): the name and Log out
            stay in view, and a long list of links (staff have many) scrolls inside the box. */}
        <div className="flex max-h-[calc(100dvh-7rem)] w-72 flex-col p-2">
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-3 pt-2 pb-4">
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-text font-display text-h4 text-bg" aria-hidden="true">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
                <img src={user.avatarUrl} alt="" width={48} height={48} className="size-full object-cover" />
              ) : (
                user.initials
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-label text-text">{user.name}</span>
              <span className="block truncate text-body-sm text-text-secondary">{user.email}</span>
            </span>
          </div>
          <nav aria-label={t('Account')} className="menu-scroll -mx-1 flex min-h-0 flex-1 flex-col px-1 py-2">
            <Link href="/my-learning" onClick={close} className={item}>
              {t('My learning')}
            </Link>
            <Link href="/achievements" onClick={close} className={item}>
              {t('Achievements')}
            </Link>
            <Link href="/cart" onClick={close} className={item}>
              {t('My cart')}
            </Link>
            <Link href="/wishlist" onClick={close} className={item}>
              {t('Wishlist')}
            </Link>
            <Link href="/purchases" onClick={close} className={item}>
              {t('Purchases')}
            </Link>
            <Link href="/business" onClick={close} className={item}>
              {t('Qademy Business')}
            </Link>
            <Link href="/subscribe" onClick={close} className={item}>
              {t('Subscription')}
            </Link>
            <Link href="/notifications" onClick={close} className={item}>
              {t('Notifications')}
            </Link>
            <Link href="/account" onClick={close} className={item}>
              {t('Account')}
            </Link>
            {user.canTeach && (
              <Link href="/instructor" onClick={close} className={item}>
                {t('Course builder')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/dashboard" onClick={close} className={item}>
                {t('Dashboard')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/analytics" onClick={close} className={item}>
                {t('Analytics')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/submissions" onClick={close} className={item}>
                {t('Assignments')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/questions" onClick={close} className={item}>
                {t('Q&A')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/reviews" onClick={close} className={item}>
                {t('Reviews')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/announcements" onClick={close} className={item}>
                {t('Announcements')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/coupons" onClick={close} className={item}>
                {t('Coupons')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/programs" onClick={close} className={item}>
                {t('Subscriptions and sales')}
              </Link>
            )}
            {user.canTeach && (
              <Link href="/instructor/earnings" onClick={close} className={item}>
                {t('Earnings')}
              </Link>
            )}
            {(user.canReview || user.canManageUsers || user.canVerifyInstructors || user.canViewAudit) && (
              <Link href="/admin" onClick={close} className={item}>
                {t('Admin')}
              </Link>
            )}
            {user.canReview && (
              <Link href="/admin/review" onClick={close} className={item}>
                {t('Review courses')}
              </Link>
            )}
            {user.canReview && (
              <Link href="/admin/moderation" onClick={close} className={item}>
                {t('Reported content')}
              </Link>
            )}
            {user.canReview && (
              <Link href="/admin/courses" onClick={close} className={item}>
                {t('Courses and instructors')}
              </Link>
            )}
            {user.canReview && (
              <Link href="/admin/categories" onClick={close} className={item}>
                {t('Categories')}
              </Link>
            )}
            {user.canReview && (
              <Link href="/admin/site-content" onClick={close} className={item}>
                {t('Site content')}
              </Link>
            )}
            {user.canManageUsers && (
              <Link href="/admin/users" onClick={close} className={item}>
                {t('Users')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/verifications" onClick={close} className={item}>
                {t('Instructor verification')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/revenue-share" onClick={close} className={item}>
                {t('Revenue share')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/price-tiers" onClick={close} className={item}>
                {t('Price tiers')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/regional-prices" onClick={close} className={item}>
                {t('Regional prices')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/coupons" onClick={close} className={item}>
                {t('Coupons and sales')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/payouts" onClick={close} className={item}>
                {t('Payouts')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/transactions" onClick={close} className={item}>
                {t('Transactions')}
              </Link>
            )}
            {user.canVerifyInstructors && (
              <Link href="/admin/affiliates" onClick={close} className={item}>
                {t('Affiliates')}
              </Link>
            )}
            {user.canViewAudit && (
              <Link href="/admin/audit" onClick={close} className={item}>
                {t('Audit log')}
              </Link>
            )}
          </nav>
          <div className="shrink-0 border-t border-border pt-2">
            <button type="button" onClick={logOut} disabled={busy} className={`${item} w-full text-left disabled:cursor-wait disabled:opacity-60`}>
              {busy ? t('Logging out…') : t('Log out')}
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
