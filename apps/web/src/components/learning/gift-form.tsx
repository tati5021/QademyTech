'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { GIFT_LIMITS, giftProblems, giftTo, type CheckoutReply, type GiftTo } from '@qademy/shared';
import { input, label, primaryBtn } from '@/components/builder/ui';
import { ApiError, apiPost } from '@/lib/api';
import { money } from '@/lib/money';
import { useCheckout } from './checkout';
import { NoRefunds } from './no-refunds';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

export type GiftFields = { email: string; name: string; message: string };
type Problems = Partial<Record<keyof GiftTo, string>>;

/** The API's own findings by field, when it refused what was typed. */
export const giftFieldProblems = (err: unknown): Problems => (err instanceof ApiError ? ((err.body as { fields?: Problems }).fields ?? {}) : {});

/** Who a gift is for: email, name and message, each with what is wrong under it. */
export function GiftToFields({ id, value, problems, onChange }: { id: string; value: GiftFields; problems: Problems; onChange: (next: GiftFields, changed: keyof GiftFields) => void }) {
  const field = (key: keyof GiftFields, title: string, help: string) => {
    const props = {
      id: `${id}-${key}`,
      name: key,
      value: value[key],
      className: `${input} mt-1.5`,
      'aria-invalid': !!problems[key],
      'aria-describedby': `${id}-${key}-help${problems[key] ? ` ${id}-${key}-error` : ''}`,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [key]: e.target.value }, key),
    };
    return (
      <div className="mt-4">
        <label htmlFor={props.id} className={label}>
          {title}
        </label>
        {key === 'message' ? <textarea rows={4} {...props} /> : <input type={key === 'email' ? 'email' : 'text'} autoComplete="off" {...props} />}
        <p id={`${id}-${key}-help`} className="mt-1 text-caption text-text-secondary">
          {help}
        </p>
        {problems[key] && (
          <p id={`${id}-${key}-error`} role="alert" className="mt-1 text-body-sm text-danger-600">
            {problems[key]}
          </p>
        )}
      </div>
    );
  };
  return (
    <>
      {field('email', 'Their email address', 'We email the gift here. They can open it with any Qademy account, or make one.')}
      {field('name', 'Their name (optional)', 'Used to greet them in the email.')}
      {field('message', 'Your message (optional)', `${value.message.trim().length} of ${GIFT_LIMITS.message} characters. No links.`)}
    </>
  );
}

/** What is wrong, without the field that was just changed. */
export const without = (problems: Problems, key: keyof GiftFields): Problems => ({ ...problems, [key]: undefined });
const anyProblem = (problems: Problems) => Object.values(problems).some(Boolean);

export function GiftForm({ slug, priceMinor, currency, testMode }: { slug: string; priceMinor: number; currency: string; testMode: boolean }) {
  const t = useT();
  const [value, setValue] = useState<GiftFields>({ email: '', name: '', message: '' });
  const [problems, setProblems] = useState<Problems>({});
  /** The API's last answer was about the fields, which show it themselves. */
  const [fieldsRefused, setFieldsRefused] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const show = (found: Problems) => {
    setProblems(found);
    const [first] = Object.keys(found);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return !!first;
  };
  const { pay, busy, error, dialog } = useCheckout({
    onPaid: (r) => setSentTo(r.giftTo ?? value.email),
    onError: (err) => {
      setFieldsRefused(show(giftFieldProblems(err)));
      return false; // so the form can be sent again
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // Their own address is checked by the API, which knows whose account this is.
    if (show(giftProblems(giftTo(value), ''))) return;
    void pay(() => apiPost<CheckoutReply>('/gifts/checkout', { slug, priceMinor, ...value }));
  };

  if (sentTo)
    return (
      <div role="status" className="mt-6 rounded-lg border border-primary bg-bg-subtle p-5">
        <h2 className="font-display text-h4">{t('Thank you. Your gift is on its way')}</h2>
        <p className="mt-2 text-body">
          {rich(t, 'We have emailed it to {b}. We’ll tell you when they accept it.', { b: <b className="break-all">{sentTo}</b> })}
        </p>
        <Link href="/gifts" className={`${primaryBtn} mt-4`}>
          {t('See your gifts')}
        </Link>
      </div>
    );
  return (
    <>
      <form ref={form} onSubmit={submit} noValidate className="mt-2">
        <GiftToFields id="gift" value={value} problems={problems} onChange={(next, key) => { setValue(next); setProblems(without(problems, key)); }} />
        <button type="submit" className={`${primaryBtn} mt-6`} disabled={busy} aria-busy={busy} aria-describedby="gift-refunds">
          {t('Buy the gift for {priceMinor}', { priceMinor: money(priceMinor, currency) })}
        </button>
        <p className="mt-3 text-caption text-text-secondary">
          {testMode ? t('Test mode: no real payment is taken.') + ' ' : t('Pay securely through Razorpay.') + ' '}
          {t('The gift is sent as soon as it is paid, and the course is theirs to keep. If the address is wrong, you can change it until the gift is accepted.')}{' '}
          <NoRefunds id="gift-refunds" />
        </p>
      </form>
      {error && !anyProblem(problems) && !fieldsRefused && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {dialog}
    </>
  );
}
