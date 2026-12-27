'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BUSINESS_LIMITS, seatCount, seatProblem, type CheckoutReply, type CompanyDetails, type CourseList, type SeatQuote } from '@qademy/shared';
import { input, label, primaryBtn, smallBtn } from '@/components/builder/ui';
import { useCheckout } from '@/components/learning/checkout';
import { NoRefunds } from '@/components/learning/no-refunds';
import { apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

interface Line {
  slug: string;
  title: string;
  seats: string;
}
const wanted = (lines: Line[]) => lines.map((l) => ({ slug: l.slug, seats: /^\d{1,4}$/.test(l.seats.trim()) ? Number(l.seats) : NaN }));

/** Choose courses and how many seats of each, see the total, and pay (FR-PAY-012). */
export function BuySeats({ company, start, testMode }: { company: CompanyDetails; start: string | null; testMode: boolean }) {
  const t = useT();
  const [lines, setLines] = useState<Line[]>(start ? [{ slug: start, title: '', seats: '5' }] : []);
  const [quote, setQuote] = useState<SeatQuote | null>(null);
  const [problem, setProblem] = useState('');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ slug: string; title: string }[] | null>(null);
  const [bought, setBought] = useState<number | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const items = wanted(lines);
  const key = JSON.stringify(items);

  // The price of what is chosen, asked of the API a moment after the last change.
  useEffect(() => {
    const chosen = JSON.parse(key) as { slug: string; seats: number }[];
    if (!chosen.length) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const wrong = seatProblem(chosen.map((c) => ({ ...c, seats: c.seats ?? NaN })));
      if (wrong) return setProblem(wrong);
      try {
        const q = await studioRequest<SeatQuote>('POST', '/business/quote', { items: chosen });
        if (stale) return;
        setQuote(q);
        setProblem('');
        setLines((ls) => ls.map((l) => ({ ...l, title: q.lines.find((x) => x.slug === l.slug)?.title ?? l.title })));
      } catch (err) {
        if (!stale) setProblem(t(messageOf(err)));
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key]);
  // The total is only shown, and can only be paid, for exactly what is chosen now.
  const current = quote && !problem && JSON.stringify(quote.lines.map(({ slug, seats }) => ({ slug, seats }))) === key ? quote : null;

  const { pay, busy, error, dialog } = useCheckout({ onPaid: () => setBought(items.reduce((n, i) => n + i.seats, 0)), onError: () => false });
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      const { courses } = await studioRequest<CourseList>('GET', `/catalog/courses?price=paid&q=${encodeURIComponent(query.trim())}`);
      setFound(courses.filter((c) => c.priceMinor > 0).slice(0, 8));
    } catch (err) {
      setProblem(t(messageOf(err)));
    }
  };

  if (bought !== null)
    return (
      <div role="status" className="mt-6 rounded-lg border border-primary bg-bg-subtle p-5">
        <h2 className="font-display text-h4">{t('Thank you. {bought}', { bought: seatCount(bought) })}{' '}{bought === 1 ? t('is') : t('are')}{' '}{t('yours to give')}</h2>
        <p className="mt-2 text-body">{t('We have emailed you the invoice. Now invite your people and choose their courses.')}</p>
        <Link href="/business" className={`${primaryBtn} mt-4`}>
          {t('Invite your team')}
        </Link>
      </div>
    );
  const tooMuch = !!current && current.totalMinor > BUSINESS_LIMITS.orderMinor;
  return (
    <>
      <p className="mt-2 text-body-lg text-text-secondary">{t('A seat is one course for one person, theirs to keep once they start it.')}</p>
      <ul className="mt-6 divide-y divide-border rounded-lg border border-border empty:hidden" aria-label={t('Courses chosen')}>
        {lines.map((l, i) => {
          const q = current?.lines.find((x) => x.slug === l.slug);
          return (
            <li key={l.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <p className="text-body font-semibold break-words">{l.title || l.slug}</p>
                {q && (
                  <p className="text-body-sm text-text-secondary">
                    {t('{unitMinor} a seat', { unitMinor: money(q.unitMinor, current!.currency) })}{q.sale && t(', instead of {usualMinor} ({sale})', { usualMinor: money(q.usualMinor, current!.currency), sale: q.sale })}
                  </p>
                )}
              </div>
              <label htmlFor={`seats-${l.slug}`} className="text-body-sm">
                {rich(t, 'Seats{span}', { span: <span className="sr-only">{' '}{t('of')}{' '}{l.title || l.slug}</span> })}
              </label>
              <span className="w-20">
                <input id={`seats-${l.slug}`} className={input} inputMode="numeric" maxLength={4} value={l.seats} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, seats: e.target.value } : x)))} />
              </span>
              <span className="w-24 text-right text-body font-semibold tabular-nums">{q ? money(q.totalMinor, current!.currency) : ''}</span>
              <button type="button" className={smallBtn} aria-label={t('Leave out {n}', { n: l.title || l.slug })} onClick={() => { setLines(lines.filter((_, k) => k !== i)); setProblem(''); search.current?.focus(); }}>
                {t('Leave out')}
              </button>
            </li>
          );
        })}
      </ul>

      <form className="mt-6" onSubmit={(e) => void find(e)}>
        <label htmlFor="seat-search" className={label}>
          {lines.length ? t('Add another course') : t('Find a course')}
        </label>
        <div className="mt-1.5 flex max-w-xl gap-2">
          <input ref={search} id="seat-search" type="search" className={input} value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className={`${smallBtn} h-auto shrink-0 px-4`}>
            {t('Search')}
          </button>
        </div>
      </form>
      <div role="status">
        {found && found.length === 0 && <p className="mt-3 text-body-sm">{t('No paid course matches. Try another word.')}</p>}
        {!!found?.length && <p className="sr-only">{found.length === 1 ? t('One course found') : t('{found} courses found', { found: found.length })}</p>}
      </div>
      {!!found?.length && (
        <ul className="mt-3 grid max-w-xl gap-1" aria-label={t('Courses found')}>
          {found.map((c) => {
            const chosen = lines.some((l) => l.slug === c.slug);
            return (
              <li key={c.slug} className="flex items-center justify-between gap-3 rounded-md bg-bg-subtle px-3 py-2 text-body-sm">
                <span className="min-w-0 break-words">{c.title}</span>
                <button type="button" className={smallBtn} disabled={chosen} aria-label={chosen ? t('{title} is added', { title: c.title }) : t('Add {title}', { title: c.title })} onClick={() => setLines([...lines, { slug: c.slug, title: c.title, seats: '5' }])}>
                  {chosen ? t('Added') : t('Add')}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {lines.length > 0 && (
        <div className="mt-8 rounded-lg border border-border p-5">
          <p className="text-body">
            {rich(t, 'For {b}', { b: <b className="break-words">{company.name}</b> })}
            {company.gstin && t(', GSTIN {gstin}', { gstin: company.gstin })}
          </p>
          <p className="mt-2 font-display text-h3" aria-live="polite">
            {current ? t('Total {totalMinor}', { totalMinor: money(current.totalMinor, current.currency) }) : problem ? '' : t('Working out the total…')}
          </p>
          <p className="text-caption text-text-secondary">{t('GST included.')}</p>
          {(problem || tooMuch) && (
            <p role="alert" className="mt-2 text-body-sm text-danger-600">
              {problem || t('One payment can be at most {orderMinor}. Buy the seats in several payments.', { orderMinor: money(BUSINESS_LIMITS.orderMinor, 'INR') })}
            </p>
          )}
          <button type="button" className={`${primaryBtn} mt-4`} disabled={busy || !current || tooMuch} aria-busy={busy} aria-describedby="seats-refunds" onClick={() => current && void pay(() => apiPost<CheckoutReply>('/business/checkout', { items, totalMinor: current.totalMinor }))}>
            {current ? t('Buy {seatCount} for {totalMinor}', { seatCount: seatCount(items.reduce((n, i) => n + i.seats, 0)), totalMinor: money(current.totalMinor, current.currency) }) : t('Buy the seats')}
          </button>
          <p className="mt-3 text-caption text-text-secondary">{testMode ? t('Test mode: no real payment is taken.') : t('Pay securely through Razorpay.')}{' '}{t('Coupons and regional prices don’t apply to seats.')}{' '}<NoRefunds id="seats-refunds" /></p>
          {error && (
            <p role="alert" className="mt-3 text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
      )}
      {dialog}
    </>
  );
}
