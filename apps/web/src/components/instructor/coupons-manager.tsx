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
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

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
  const t = useT();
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
      setStatus(t('Coupon {code} is ready: {coupon} “{title}”.', { code: coupon.code, coupon: couponDiscountLabel(coupon), title: course!.title }));
      setCode('');
      setValue('');
    } catch (err) {
      const fields = err instanceof ApiError ? ((err.body as { fields?: Partial<Record<Field, string>> }).fields ?? null) : null;
      if (fields) {
        setErrors(fields);
        const f = (Object.keys(fields) as Field[])[0];
        if (f) firstBad.current[f]?.focus();
      } else setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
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
      setStatus(t('Coupon {couponCode} has ended. It can’t be used from now on.', { couponCode }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function copy(link: string, couponCode: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(couponCode);
      setStatus(t('The link for {couponCode} is copied.', { couponCode }));
    } catch {
      setStatus(t('Copy this link: {link}', { link }));
    }
  }

  const describedBy = (f: Field, hint?: string) => [hint, errors[f] ? `${id}-${f}-error` : ''].filter(Boolean).join(' ') || undefined;
  const fieldError = (f: Field) =>
    errors[f] ? (
      <p id={`${id}-${f}-error`} className="mt-1 text-body-sm text-danger-600">
        {t(errors[f] ?? '')}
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
          {t('New coupon')}
        </h2>
        {data.courses.length === 0 ? (
          <p className="mt-2 text-body text-text-secondary">{t('Coupons are for published paid courses. When one of your paid courses is published, you can make coupons for it here.')}</p>
        ) : (
          <form onSubmit={create} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-course`} className="text-label">
                {t('Course')}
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
                {t('Code')}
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
                {t('{codeMin} to {codeMax} letters, digits and hyphens, such as PYTHON-50. Codes are unique across Qademy.', { codeMin: COUPON_LIMITS.codeMin, codeMax: COUPON_LIMITS.codeMax })}
              </p>
              {fieldError('code')}
            </div>

            <fieldset className="sm:col-span-2">
              <legend className="text-label">{t('Discount')}</legend>
              <div className="mt-1 flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-body">
                  <input type="radio" name={`${id}-kind`} checked={kind === 'percent'} onChange={() => setKind('percent')} className="accent-primary" />
                  {t('Percentage off')}
                </label>
                <label className="flex items-center gap-2 text-body">
                  <input type="radio" name={`${id}-kind`} checked={kind === 'amount'} onChange={() => setKind('amount')} className="accent-primary" />
                  {t('Amount off (₹)')}
                </label>
              </div>
              <label htmlFor={`${id}-value`} className="sr-only">
                {kind === 'percent' ? t('Percentage off') : t('Amount off in rupees')}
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
                {kind === 'percent' ? t('{percentMin}% to {percentMax}%.', { percentMin: COUPON_LIMITS.percentMin, percentMax: COUPON_LIMITS.percentMax }) : t('Whole rupees.')}
                {course && preview > 0 && t(' Learners pay {money} instead of {priceMinor}.', { money: money(course.priceMinor - preview, course.currency), priceMinor: money(course.priceMinor, course.currency) })}
              </p>
              {fieldError('discount')}
            </fieldset>

            <div>
              <label htmlFor={`${id}-last`} className="text-label">
                {t('Last day it can be used')}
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
                {t('It works until midnight at the end of that day, India time; at most {maxDays} days ahead.', { maxDays: COUPON_LIMITS.maxDays })}
              </p>
              {fieldError('lastDay')}
            </div>

            <div>
              <label htmlFor={`${id}-uses`} className="text-label">
                {t('Usage limit')}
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
                {t('How many purchases can use it. Each learner can use it once.')}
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
                {busy === 'create' ? t('Making the coupon…') : t('Make coupon')}
              </button>
            </div>
          </form>
        )}
      </section>

      <h2 className="mt-10 font-display text-h3">{t('Your coupons')}</h2>
      {data.coupons.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">{t('You haven’t made any coupons yet.')}</p>
      ) : (
        <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={t('Your coupons')}>
          <table className="w-full min-w-[48rem] text-left text-body-sm">
            <thead className="bg-bg-subtle text-label text-text-secondary">
              <tr>
                <th scope="col" className={cell}>{t('Code')}</th>
                <th scope="col" className={cell}>{t('Discount')}</th>
                <th scope="col" className={cell}>{t('Last day')}</th>
                <th scope="col" className={`${cell} text-right`}>{t('Used')}</th>
                <th scope="col" className={cell}>{t('Status')}</th>
                <th scope="col" className={cell}>
                  <span className="sr-only">{t('Actions')}</span>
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
                      {t('Pays {money} of {priceMinor}', { money: money(c.course.priceMinor - couponDiscountMinor(c.course.priceMinor, c), c.course.currency), priceMinor: money(c.course.priceMinor, c.course.currency) })}
                    </span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>{c.lastDay ? dated(t, longDate(c.lastDay)) : '—'}</td>
                  <td className={`${cell} text-right tabular-nums whitespace-nowrap`}>
                    {t('{usedCount} of {maxUses}', { usedCount: c.usedCount, maxUses: c.maxUses })}
                  </td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-bold whitespace-nowrap ${STATE_CLASS[c.state]}`}>{t(COUPON_STATE_LABEL[c.state])}</span>
                  </td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {c.state === 'running' && (
                      <span className="flex flex-col items-start gap-1">
                        <button type="button" onClick={() => copy(c.link, c.code)} aria-label={`${copied === c.code ? t('Link copied') : t('Copy link')}: ${c.code}`} className="min-h-6 font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
                          {copied === c.code ? t('Link copied') : t('Copy link')}
                        </button>
                        <button
                          type="button"
                          onClick={() => end(c.id, c.code)}
                          disabled={busy !== null}
                          aria-label={`${busy === c.id ? t('Ending…') : t('End now')}: ${c.code}`}
                          className="min-h-6 font-semibold text-danger-600 underline underline-offset-2 disabled:opacity-60"
                        >
                          {busy === c.id ? t('Ending…') : t('End now')}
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
