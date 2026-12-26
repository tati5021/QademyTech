'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { COUPON_LIMITS, type CouponCheck } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/** What the coupon itself takes off, without the sales that beat it on some courses (FR-ADM-007). */
const couponSaves = (c: CouponCheck) => c.courses.reduce((n, x) => n + (x.by === 'coupon' ? x.discountMinor : 0), 0);

/**
 * Apply one coupon code to what is being bought (FR-PAY-005). The API says what it takes off, or why it can't be
 * used; `onChange` gets the applied coupon, or null. When the courses change (the cart), an applied coupon is checked
 * again. `initialCode` (from a shared ?coupon= link) is applied straight away.
 */
export function CouponField({
  slugs,
  initialCode = '',
  disabled = false,
  onChange,
  onUnauthorized,
}: {
  slugs: string[];
  initialCode?: string;
  disabled?: boolean;
  onChange: (applied: CouponCheck | null) => void;
  onUnauthorized?: () => void;
}) {
  const t = useT();
  const id = useId();
  const [code, setCode] = useState(initialCode);
  const [applied, setApplied] = useState<CouponCheck | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  async function apply(raw: string, quiet = false) {
    const text = raw.trim();
    if (!text) {
      setError(t('Enter a coupon code.'));
      inputRef.current?.focus();
      return;
    }
    if (!slugs.length) return;
    setBusy(true);
    setError('');
    try {
      const check = await apiPost<CouponCheck>('/payments/coupon', { code: text, slugs });
      setApplied(check);
      setCode(check.code);
      changeRef.current(check);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && onUnauthorized) return onUnauthorized();
      setApplied(null);
      changeRef.current(null);
      setError(err instanceof Error ? t(err.message) : t('The coupon could not be checked. Please try again.'));
      if (!quiet) inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    setApplied(null);
    setError('');
    changeRef.current(null);
    setCode('');
    // The Remove button goes away: keep the focus in the field.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  // Apply a code from a shared link once; check an applied coupon again when the courses change.
  const key = slugs.join(' ');
  const started = useRef(false);
  const lastKey = useRef(key);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      if (initialCode) void apply(initialCode, true);
      return;
    }
    if (lastKey.current === key) return;
    lastKey.current = key;
    if (applied) void apply(applied.code, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div>
      {applied ? (
        <div className="rounded-md border border-success-600/40 bg-success-50 px-3 py-2">
          <p className="text-body-sm text-success-600">
            {rich(t, '{span} applied: {label}, you save {money}.', { span: <span className="font-mono font-bold">{applied.code}</span>, label: t(applied.label), money: money(couponSaves(applied), applied.currency) })}
            {applied.courses.some((c) => c.by === 'sale') && ' ' + t('Courses whose sale price is lower keep it.')}
          </p>
          <button
            type="button"
            onClick={remove}
            disabled={disabled || busy}
            aria-label={t('Remove coupon {code}', { code: applied.code })}
            className="mt-1 min-h-6 text-body-sm font-semibold text-primary underline underline-offset-3 hover:text-primary-hover disabled:opacity-60"
          >
            {t('Remove')}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void apply(code);
          }}
          noValidate
        >
          <label htmlFor={`${id}-code`} className="text-label">
            {t('Coupon code')}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id={`${id}-code`}
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={COUPON_LIMITS.codeMax + 4}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!error}
              aria-describedby={error ? `${id}-error` : undefined}
              disabled={disabled}
              className="h-11 min-w-0 flex-1 rounded-md border border-border-strong bg-bg px-3 font-mono text-body uppercase"
            />
            <button
              type="submit"
              disabled={disabled || busy}
              aria-busy={busy}
              className="h-11 shrink-0 rounded-md border border-border-strong px-4 text-button text-text hover:bg-bg-muted disabled:opacity-60"
            >
              {busy ? t('Checking…') : t('Apply')}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
