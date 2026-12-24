'use client';

import { useId, useRef, useState } from 'react';
import {
  COUPON_LIMITS,
  COUPON_STATE_LABEL,
  couponDiscountLabel,
  couponProblems,
  indiaToday,
  normalizeCouponCode,
  SALE_LIMITS,
  SALE_STATE_LABEL,
  saleProblems,
  type CouponsAndSales,
  type CouponState,
  type NewPlatformCoupon,
  type NewSale,
  type SaleField,
  type SaleState,
} from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';

type CouponField = 'code' | 'discount' | 'lastDay' | 'maxUses';

const COUPON_CLASS: Record<CouponState, string> = {
  running: 'bg-success-50 text-success-600',
  'used-up': 'bg-bg-muted text-text',
  expired: 'bg-bg-muted text-text',
  ended: 'bg-bg-muted text-text',
};
const SALE_CLASS: Record<SaleState, string> = {
  running: 'bg-success-50 text-success-600',
  upcoming: 'bg-amber-100 text-amber-900',
  over: 'bg-bg-muted text-text',
  ended: 'bg-bg-muted text-text',
};

const input = 'mt-1 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body';
const cell = 'px-4 py-3';
const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fieldsOf = (err: unknown) => (err instanceof ApiError ? ((err.body as { fields?: Record<string, string> }).fields ?? null) : null);

/** Admin › Coupons and sales (FR-ADM-007): make and end platform coupons and sales. */
export function CouponsAndSalesEditor({ initial }: { initial: CouponsAndSales }) {
  const id = useId();
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const today = indiaToday();

  // A platform coupon.
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const [couponLast, setCouponLast] = useState('');
  const [maxUses, setMaxUses] = useState('1000');
  const [couponErrors, setCouponErrors] = useState<Partial<Record<CouponField, string>>>({});
  const couponRefs = useRef<Partial<Record<CouponField, HTMLElement | null>>>({});
  const coupon: NewPlatformCoupon = {
    code: normalizeCouponCode(code),
    percentOff: kind === 'percent' && value !== '' ? Number(value) : null,
    amountOffMinor: kind === 'amount' && value !== '' ? Math.round(Number(value) * 100) : null,
    lastDay: couponLast,
    maxUses: maxUses === '' ? NaN : Number(maxUses),
  };

  // A sale.
  const [name, setName] = useState('');
  const [pct, setPct] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [everything, setEverything] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [saleErrors, setSaleErrors] = useState<Partial<Record<SaleField, string>>>({});
  const saleRefs = useRef<Partial<Record<SaleField, HTMLElement | null>>>({});
  const sale: NewSale = { name, percentOff: pct === '' ? NaN : Number(pct), firstDay: first, lastDay: last, categories: everything ? [] : chosen };

  async function send(key: string, path: string, body: unknown, done: string, onFields?: (f: Record<string, string>) => void) {
    setBusy(key);
    setError('');
    setStatus('');
    try {
      setData(await apiPost<CouponsAndSales>(path, body));
      setStatus(done);
      return true;
    } catch (err) {
      const fields = fieldsOf(err);
      if (fields && onFields) onFields(fields);
      else setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function makeCoupon(e: React.FormEvent) {
    e.preventDefault();
    const problems = couponProblems({ ...coupon, courseSlug: '' }, null) as Partial<Record<CouponField, string>>;
    setCouponErrors(problems);
    const bad = (['code', 'discount', 'lastDay', 'maxUses'] as CouponField[]).find((f) => problems[f]);
    if (bad) return couponRefs.current[bad]?.focus();
    const ok = await send('coupon', '/admin/coupons', coupon, `Coupon ${coupon.code} is ready: ${couponDiscountLabel(coupon)} every paid course.`, (f) => {
      setCouponErrors(f);
      couponRefs.current[Object.keys(f)[0] as CouponField]?.focus();
    });
    if (ok) {
      setCode('');
      setValue('');
    }
  }

  async function makeSale(e: React.FormEvent) {
    e.preventDefault();
    if (!everything && chosen.length === 0) {
      setSaleErrors({ categories: 'Choose at least one category, or all courses.' });
      return saleRefs.current.categories?.focus();
    }
    const problems = saleProblems(sale, data.categories.map((c) => c.slug));
    setSaleErrors(problems);
    const bad = (['name', 'percentOff', 'firstDay', 'lastDay', 'categories'] as SaleField[]).find((f) => problems[f]);
    if (bad) return saleRefs.current[bad]?.focus();
    const ok = await send('sale', '/admin/sales', sale, `The ${sale.name.trim()} is set up: ${sale.percentOff}% off from ${longDate(first)} to ${longDate(last)}.`, (f) => {
      setSaleErrors(f);
      saleRefs.current[Object.keys(f)[0] as SaleField]?.focus();
    });
    if (ok) {
      setName('');
      setPct('');
    }
  }

  const err = <F extends string>(errors: Partial<Record<F, string>>, f: F) =>
    errors[f] ? (
      <p id={`${id}-${f}-error`} className="mt-1 text-body-sm text-danger-600">
        {errors[f]}
      </p>
    ) : null;
  const described = <F extends string>(errors: Partial<Record<F, string>>, f: F, hint?: string) => [hint, errors[f] ? `${id}-${f}-error` : ''].filter(Boolean).join(' ') || undefined;
  const ref =
    <F extends string>(refs: React.RefObject<Partial<Record<F, HTMLElement | null>>>, f: F) =>
    (el: HTMLElement | null) => {
      refs.current[f] = el;
    };

  return (
    <>
      <p role="status" className={status ? 'mt-6 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-6 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby={`${id}-sale`} className="rounded-lg border border-border p-5">
          <h2 id={`${id}-sale`} className="font-display text-h4">
            New sale
          </h2>
          <form onSubmit={makeSale} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-name`} className="text-label">
                Name
              </label>
              <input id={`${id}-name`} ref={ref(saleRefs, 'name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={SALE_LIMITS.nameMax} aria-invalid={!!saleErrors.name} aria-describedby={described(saleErrors, 'name', `${id}-name-hint`)} className={input} />
              <p id={`${id}-name-hint`} className="mt-1 text-caption text-text-secondary">
                Learners see it by the price, such as “Diwali sale”.
              </p>
              {err(saleErrors, 'name')}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-pct`} className="text-label">
                Percentage off
              </label>
              <input id={`${id}-pct`} ref={ref(saleRefs, 'percentOff')} type="number" inputMode="numeric" min={SALE_LIMITS.percentMin} max={SALE_LIMITS.percentMax} step={1} value={pct} onChange={(e) => setPct(e.target.value)} aria-invalid={!!saleErrors.percentOff} aria-describedby={described(saleErrors, 'percentOff', `${id}-pct-hint`)} className={`${input} block sm:w-48`} />
              <p id={`${id}-pct-hint`} className="mt-1 text-caption text-text-secondary">
                {SALE_LIMITS.percentMin}% to {SALE_LIMITS.percentMax}%, in whole rupees off each price.
              </p>
              {err(saleErrors, 'percentOff')}
            </div>
            <div>
              <label htmlFor={`${id}-first`} className="text-label">
                First day
              </label>
              <input id={`${id}-first`} ref={ref(saleRefs, 'firstDay')} type="date" min={today} value={first} onChange={(e) => setFirst(e.target.value)} aria-invalid={!!saleErrors.firstDay} aria-describedby={described(saleErrors, 'firstDay')} className={input} />
              {err(saleErrors, 'firstDay')}
            </div>
            <div>
              <label htmlFor={`${id}-last`} className="text-label">
                Last day
              </label>
              <input id={`${id}-last`} ref={ref(saleRefs, 'lastDay')} type="date" min={first || today} value={last} onChange={(e) => setLast(e.target.value)} aria-invalid={!!saleErrors.lastDay} aria-describedby={described(saleErrors, 'lastDay', `${id}-last-hint`)} className={input} />
              <p id={`${id}-last-hint`} className="mt-1 text-caption text-text-secondary">
                From midnight to midnight, India time; at most {SALE_LIMITS.maxDays} days.
              </p>
              {err(saleErrors, 'lastDay')}
            </div>
            <fieldset className="sm:col-span-2" aria-describedby={described(saleErrors, 'categories')}>
              <legend className="text-label">Courses</legend>
              <label className="mt-1 flex items-center gap-2 text-body">
                <input type="radio" name={`${id}-scope`} checked={everything} onChange={() => setEverything(true)} className="accent-primary" ref={everything ? ref(saleRefs, 'categories') : undefined} />
                All courses in sales
              </label>
              <label className="mt-1 flex items-center gap-2 text-body">
                <input type="radio" name={`${id}-scope`} checked={!everything} onChange={() => setEverything(false)} className="accent-primary" ref={!everything ? ref(saleRefs, 'categories') : undefined} />
                Courses in sales in these categories:
              </label>
              {!everything && (
                <div className="mt-2 grid gap-1 pl-6 sm:grid-cols-2">
                  {data.categories.map((c) => (
                    <label key={c.slug} className="flex items-center gap-2 text-body-sm">
                      <input
                        type="checkbox"
                        checked={chosen.includes(c.slug)}
                        onChange={(e) => setChosen(e.target.checked ? [...chosen, c.slug] : chosen.filter((x) => x !== c.slug))}
                        className="accent-primary"
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              )}
              {err(saleErrors, 'categories')}
            </fieldset>
            <div className="sm:col-span-2">
              <button type="submit" disabled={busy !== null} aria-busy={busy === 'sale'} className="rounded-md bg-primary px-5 py-3 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70">
                {busy === 'sale' ? 'Setting it up…' : 'Set up sale'}
              </button>
            </div>
          </form>
        </section>

        <section aria-labelledby={`${id}-coupon`} className="rounded-lg border border-border p-5">
          <h2 id={`${id}-coupon`} className="font-display text-h4">
            New platform coupon
          </h2>
          <form onSubmit={makeCoupon} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-code`} className="text-label">
                Code
              </label>
              <input id={`${id}-code`} ref={ref(couponRefs, 'code')} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={COUPON_LIMITS.codeMax} autoComplete="off" spellCheck={false} aria-invalid={!!couponErrors.code} aria-describedby={described(couponErrors, 'code', `${id}-code-hint`)} className={`${input} font-mono uppercase`} />
              <p id={`${id}-code-hint`} className="mt-1 text-caption text-text-secondary">
                {COUPON_LIMITS.codeMin} to {COUPON_LIMITS.codeMax} letters, digits and hyphens, such as WELCOME-10.
              </p>
              {err(couponErrors, 'code')}
            </div>
            <fieldset className="sm:col-span-2">
              <legend className="text-label">Discount on each paid course</legend>
              <div className="mt-1 flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-body">
                  <input type="radio" name={`${id}-kind`} checked={kind === 'percent'} onChange={() => setKind('percent')} className="accent-primary" />
                  Percentage off
                </label>
                <label className="flex items-center gap-2 text-body">
                  <input type="radio" name={`${id}-kind`} checked={kind === 'amount'} onChange={() => setKind('amount')} className="accent-primary" />
                  Amount off (₹)
                </label>
              </div>
              <label htmlFor={`${id}-value`} className="sr-only">
                {kind === 'percent' ? 'Percentage off each course' : 'Amount off each course, in rupees'}
              </label>
              <input id={`${id}-value`} ref={ref(couponRefs, 'discount')} type="number" inputMode="numeric" min={1} step={1} value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!couponErrors.discount} aria-describedby={described(couponErrors, 'discount', `${id}-value-hint`)} className={`${input} block sm:w-48`} />
              <p id={`${id}-value-hint`} className="mt-1 text-caption text-text-secondary">
                {kind === 'percent' ? `${COUPON_LIMITS.percentMin}% to ${COUPON_LIMITS.percentMax}%.` : 'Whole rupees; at least ₹1 of each course is still paid.'}
              </p>
              {err(couponErrors, 'discount')}
            </fieldset>
            <div>
              <label htmlFor={`${id}-clast`} className="text-label">
                Last day it can be used
              </label>
              <input id={`${id}-clast`} ref={ref(couponRefs, 'lastDay')} type="date" min={today} value={couponLast} onChange={(e) => setCouponLast(e.target.value)} aria-invalid={!!couponErrors.lastDay} aria-describedby={described(couponErrors, 'lastDay')} className={input} />
              {err(couponErrors, 'lastDay')}
            </div>
            <div>
              <label htmlFor={`${id}-uses`} className="text-label">
                Usage limit
              </label>
              <input id={`${id}-uses`} ref={ref(couponRefs, 'maxUses')} type="number" inputMode="numeric" min={1} max={COUPON_LIMITS.maxUses} step={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} aria-invalid={!!couponErrors.maxUses} aria-describedby={described(couponErrors, 'maxUses', `${id}-uses-hint`)} className={input} />
              <p id={`${id}-uses-hint`} className="mt-1 text-caption text-text-secondary">
                Orders that can use it; each learner once.
              </p>
              {err(couponErrors, 'maxUses')}
            </div>
            <div className="sm:col-span-2">
              <button type="submit" disabled={busy !== null} aria-busy={busy === 'coupon'} className="rounded-md bg-primary px-5 py-3 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70">
                {busy === 'coupon' ? 'Making the coupon…' : 'Make coupon'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <h2 className="mt-10 font-display text-h3">Sales</h2>
      {data.sales.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">No sales yet.</p>
      ) : (
        <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Sales">
          <table className="w-full min-w-[48rem] text-left text-body-sm">
            <thead className="bg-bg-subtle text-label text-text-secondary">
              <tr>
                <th scope="col" className={cell}>Sale</th>
                <th scope="col" className={cell}>Days</th>
                <th scope="col" className={cell}>Courses</th>
                <th scope="col" className={`${cell} text-right`}>Sold</th>
                <th scope="col" className={cell}>Status</th>
                <th scope="col" className={cell}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.sales.map((s) => (
                <tr key={s.id} className="border-t border-border align-top">
                  <td className={cell}>
                    <span className="font-semibold">{s.name}</span>
                    <span className="block text-caption text-text-secondary">
                      {s.percentOff}% off{s.createdBy ? ` · by ${s.createdBy}` : ''}
                    </span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {longDate(s.firstDay)} to {longDate(s.lastDay)}
                  </td>
                  <td className={cell}>{s.categories.length ? s.categories.map((c) => c.name).join(', ') : 'All courses in sales'}</td>
                  <td className={`${cell} text-right tabular-nums`}>{s.sold}</td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-bold whitespace-nowrap ${SALE_CLASS[s.state]}`}>{SALE_STATE_LABEL[s.state]}</span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {(s.state === 'running' || s.state === 'upcoming') && (
                      <button
                        type="button"
                        onClick={() => send(s.id, `/admin/sales/${s.id}/end`, {}, `The ${s.name} has ended. Courses are back at their full prices.`)}
                        disabled={busy !== null}
                        aria-label={`${s.state === 'upcoming' ? 'Call off' : 'End now'}: ${s.name}`}
                        className="min-h-6 font-semibold text-danger-600 underline underline-offset-2 disabled:opacity-60"
                      >
                        {s.state === 'upcoming' ? 'Call off' : 'End now'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-10 font-display text-h3">Platform coupons</h2>
      {data.coupons.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">No platform coupons yet.</p>
      ) : (
        <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Platform coupons">
          <table className="w-full min-w-[44rem] text-left text-body-sm">
            <thead className="bg-bg-subtle text-label text-text-secondary">
              <tr>
                <th scope="col" className={cell}>Code</th>
                <th scope="col" className={cell}>Discount</th>
                <th scope="col" className={cell}>Last day</th>
                <th scope="col" className={`${cell} text-right`}>Used</th>
                <th scope="col" className={cell}>Status</th>
                <th scope="col" className={cell}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.coupons.map((c) => (
                <tr key={c.id} className="border-t border-border align-top">
                  <td className={cell}>
                    <span className="font-mono font-semibold">{c.code}</span>
                    {c.createdBy && <span className="block text-caption text-text-secondary">by {c.createdBy}</span>}
                  </td>
                  <td className={cell}>{couponDiscountLabel(c)} each course</td>
                  <td className={`${cell} whitespace-nowrap`}>{c.lastDay ? longDate(c.lastDay) : '—'}</td>
                  <td className={`${cell} text-right tabular-nums whitespace-nowrap`}>
                    {c.usedCount} of {c.maxUses}
                  </td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-bold whitespace-nowrap ${COUPON_CLASS[c.state]}`}>{COUPON_STATE_LABEL[c.state]}</span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {c.state === 'running' && (
                      <button
                        type="button"
                        onClick={() => send(c.id, `/admin/coupons/${c.id}/end`, {}, `Coupon ${c.code} has ended. It can’t be used from now on.`)}
                        disabled={busy !== null}
                        aria-label={`End now: ${c.code}`}
                        className="min-h-6 font-semibold text-danger-600 underline underline-offset-2 disabled:opacity-60"
                      >
                        End now
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
