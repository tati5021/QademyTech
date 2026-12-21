'use client';

import { useId, useRef, useState } from 'react';
import {
  COUPON_LIMITS,
  COUPON_STATE_LABEL,
  couponDiscountLabel,
  couponDiscountMinor,
  couponProblems,
  indiaToday,
  normalizeCouponCode,
  type CouponState,
  type InstructorCoupons,
  type NewCoupon,
} from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { money } from '@/lib/money';

type Field = 'courseSlug' | 'code' | 'discount' | 'lastDay' | 'maxUses';

const STATE_CLASS: Record<CouponState, string> = {
  running: 'bg-success-50 text-success-600',
  'used-up': 'bg-bg-muted text-text',
  expired: 'bg-bg-muted text-text',
  ended: 'bg-bg-muted text-text',
};

const input = 'mt-1 h-11 w-full rounded-md border border-border-strong bg-bg px-3 text-body';
const cell = 'px-4 py-3';

const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Make a coupon (FR-INS-011), and see, share and end the ones made. */
export function CouponsManager({ initial }: { initial: InstructorCoupons }) {
  const id = useId();
  const [data, setData] = useState(initial);
  const [courseSlug, setCourseSlug] = useState(initial.courses[0]?.slug ?? '');
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [maxUses, setMaxUses] = useState('100');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const firstBad = useRef<Record<Field, HTMLElement | null>>({ courseSlug: null, code: null, discount: null, lastDay: null, maxUses: null });

  const course = data.courses.find((c) => c.slug === courseSlug);
  const today = indiaToday();
  const n = Number(value);
  const coupon: NewCoupon = {
    courseSlug,
    code: normalizeCouponCode(code),
    percentOff: kind === 'percent' && value !== '' ? n : null,
    amountOffMinor: kind === 'amount' && value !== '' ? Math.round(n * 100) : null,
    lastDay,
    maxUses: maxUses === '' ? NaN : Number(maxUses),
  };
  // What learners would pay, only for a discount that can be saved.
  const preview = course && value !== '' && !couponProblems(coupon, course.priceMinor).discount ? couponDiscountMinor(course.priceMinor, coupon) : 0;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setStatus('');
    const problems = couponProblems(coupon, course?.priceMinor ?? null) as Partial<Record<Field, string>>;
    if (!course) problems.courseSlug = 'Choose a course.';
    setErrors(problems);
    const bad = (['courseSlug', 'code', 'discount', 'lastDay', 'maxUses'] as Field[]).find((f) => problems[f]);
    if (bad) {
      firstBad.current[bad]?.focus();
      return;
    }
    setBusy('create');
    try {
      setData(await apiPost<InstructorCoupons>('/studio/coupons', coupon));
      setStatus(`Coupon ${coupon.code} is ready: ${couponDiscountLabel(coupon)} “${course!.title}”.`);
      setCode('');
      setValue('');
    } catch (err) {
      const fields = err instanceof ApiError ? ((err.body as { fields?: Partial<Record<Field, string>> }).fields ?? null) : null;
      if (fields) {
        setErrors(fields);
        const f = (Object.keys(fields) as Field[])[0];
        if (f) firstBad.current[f]?.focus();
      } else setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function end(couponId: string, couponCode: string) {
    setBusy(couponId);
    setError('');
    setStatus('');
    try {
      setData(await apiPost<InstructorCoupons>(`/studio/coupons/${couponId}/end`, {}));
      setStatus(`Coupon ${couponCode} has ended. It can’t be used from now on.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function copy(link: string, couponCode: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(couponCode);
      setStatus(`The link for ${couponCode} is copied.`);
    } catch {
      setStatus(`Copy this link: ${link}`);
    }
  }

  const describedBy = (f: Field, hint?: string) => [hint, errors[f] ? `${id}-${f}-error` : ''].filter(Boolean).join(' ') || undefined;
  const fieldError = (f: Field) =>
    errors[f] ? (
      <p id={`${id}-${f}-error`} className="mt-1 text-body-sm text-danger-600">
        {errors[f]}
      </p>
    ) : null;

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

      <section aria-labelledby={`${id}-new`} className="mt-6 max-w-3xl rounded-lg border border-border p-5">
        <h2 id={`${id}-new`} className="font-display text-h4">
          New coupon
        </h2>
        {data.courses.length === 0 ? (
          <p className="mt-2 text-body text-text-secondary">Coupons are for published paid courses. When one of your paid courses is published, you can make coupons for it here.</p>
        ) : (
          <form onSubmit={create} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-course`} className="text-label">
                Course
              </label>
              <select
                id={`${id}-course`}
                ref={(el) => {
                  firstBad.current.courseSlug = el;
                }}
                value={courseSlug}
                onChange={(e) => setCourseSlug(e.target.value)}
                aria-invalid={!!errors.courseSlug}
                aria-describedby={describedBy('courseSlug')}
                className={input}
              >
                {data.courses.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.title} ({money(c.priceMinor, c.currency)})
                  </option>
                ))}
              </select>
              {fieldError('courseSlug')}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={`${id}-code`} className="text-label">
                Code
              </label>
              <input
                id={`${id}-code`}
                ref={(el) => {
                  firstBad.current.code = el;
                }}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={COUPON_LIMITS.codeMax}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!errors.code}
                aria-describedby={describedBy('code', `${id}-code-hint`)}
                className={`${input} font-mono uppercase`}
              />
              <p id={`${id}-code-hint`} className="mt-1 text-caption text-text-secondary">
                {COUPON_LIMITS.codeMin} to {COUPON_LIMITS.codeMax} letters, digits and hyphens, such as PYTHON-50. Codes are unique across Qademy.
              </p>
              {fieldError('code')}
            </div>

            <fieldset className="sm:col-span-2">
              <legend className="text-label">Discount</legend>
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
                {kind === 'percent' ? 'Percentage off' : 'Amount off in rupees'}
              </label>
              <input
                id={`${id}-value`}
                ref={(el) => {
                  firstBad.current.discount = el;
                }}
                type="number"
                inputMode="numeric"
                min={kind === 'percent' ? COUPON_LIMITS.percentMin : 1}
                max={kind === 'percent' ? COUPON_LIMITS.percentMax : undefined}
                step={1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                aria-invalid={!!errors.discount}
                aria-describedby={describedBy('discount', `${id}-value-hint`)}
                className={`${input} sm:w-48`}
              />
              <p id={`${id}-value-hint`} className="mt-1 text-caption text-text-secondary">
                {kind === 'percent' ? `${COUPON_LIMITS.percentMin}% to ${COUPON_LIMITS.percentMax}%.` : 'Whole rupees.'}
                {course && preview > 0 && ` Learners pay ${money(course.priceMinor - preview, course.currency)} instead of ${money(course.priceMinor, course.currency)}.`}
              </p>
              {fieldError('discount')}
            </fieldset>

            <div>
              <label htmlFor={`${id}-last`} className="text-label">
                Last day it can be used
              </label>
              <input
                id={`${id}-last`}
                ref={(el) => {
                  firstBad.current.lastDay = el;
                }}
                type="date"
                min={today}
                value={lastDay}
                onChange={(e) => setLastDay(e.target.value)}
                aria-invalid={!!errors.lastDay}
                aria-describedby={describedBy('lastDay', `${id}-last-hint`)}
                className={input}
              />
              <p id={`${id}-last-hint`} className="mt-1 text-caption text-text-secondary">
                It works until midnight at the end of that day, India time; at most {COUPON_LIMITS.maxDays} days ahead.
              </p>
              {fieldError('lastDay')}
            </div>

            <div>
              <label htmlFor={`${id}-uses`} className="text-label">
                Usage limit
              </label>
              <input
                id={`${id}-uses`}
                ref={(el) => {
                  firstBad.current.maxUses = el;
                }}
                type="number"
                inputMode="numeric"
                min={1}
                max={COUPON_LIMITS.maxUses}
                step={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                aria-invalid={!!errors.maxUses}
                aria-describedby={describedBy('maxUses', `${id}-uses-hint`)}
                className={input}
              />
              <p id={`${id}-uses-hint`} className="mt-1 text-caption text-text-secondary">
                How many purchases can use it. Each learner can use it once.
              </p>
              {fieldError('maxUses')}
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy !== null}
                aria-busy={busy === 'create'}
                className="rounded-md bg-primary px-5 py-3 text-button text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70"
              >
                {busy === 'create' ? 'Making the coupon…' : 'Make coupon'}
              </button>
            </div>
          </form>
        )}
      </section>

      <h2 className="mt-10 font-display text-h3">Your coupons</h2>
      {data.coupons.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">You haven’t made any coupons yet.</p>
      ) : (
        <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Your coupons">
          <table className="w-full min-w-[48rem] text-left text-body-sm">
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
                    <span className="block text-caption text-text-secondary">{c.course.title}</span>
                  </td>
                  <td className={cell}>
                    {couponDiscountLabel(c, c.course.currency)}
                    <span className="block text-caption text-text-secondary">
                      Pays {money(c.course.priceMinor - couponDiscountMinor(c.course.priceMinor, c), c.course.currency)} of {money(c.course.priceMinor, c.course.currency)}
                    </span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>{c.lastDay ? longDate(c.lastDay) : '—'}</td>
                  <td className={`${cell} text-right tabular-nums whitespace-nowrap`}>
                    {c.usedCount} of {c.maxUses}
                  </td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-bold whitespace-nowrap ${STATE_CLASS[c.state]}`}>{COUPON_STATE_LABEL[c.state]}</span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {c.state === 'running' && (
                      <span className="flex flex-col items-start gap-1">
                        <button type="button" onClick={() => copy(c.link, c.code)} aria-label={`${copied === c.code ? 'Link copied' : 'Copy link'} for ${c.code}`} className="min-h-6 font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                          {copied === c.code ? 'Link copied' : 'Copy link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => end(c.id, c.code)}
                          disabled={busy !== null}
                          aria-label={`${busy === c.id ? 'Ending' : 'End now'}: ${c.code}`}
                          className="min-h-6 font-semibold text-danger-600 underline underline-offset-2 disabled:opacity-60"
                        >
                          {busy === c.id ? 'Ending…' : 'End now'}
                        </button>
                      </span>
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
