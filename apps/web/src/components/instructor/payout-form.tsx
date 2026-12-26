'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { applicationProblems, INSTRUCTOR_TERMS, INSTRUCTOR_TERMS_VERSION, payoutProblems, type InstructorApplication, type InstructorStatus, type PayoutMethod } from '@qademy/shared';
import { hint, input, label, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, problemsOf, studioRequest } from '@/lib/studio-client';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * The application to teach (mode "apply": the Instructor Terms, then payout details) and the change of payout details
 * (mode "change": the terms again only when they have changed). FR-INS-001.
 */
export function PayoutForm({ mode, termsNeeded, onCancel }: { mode: 'apply' | 'change'; termsNeeded: boolean; onCancel?: () => void }) {
  const tx = useT();
  const router = useRouter();
  const [accept, setAccept] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('BANK');
  const [holderName, setHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirm] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const body: InstructorApplication = {
    acceptTerms: accept,
    termsVersion: INSTRUCTOR_TERMS_VERSION,
    method,
    ...(method === 'BANK' ? { holderName, accountNumber, confirmAccountNumber, ifsc } : { upiId }),
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = termsNeeded ? applicationProblems(body) : (payoutProblems(body).problems ?? []);
    setProblems(found);
    if (found.length) return;
    setBusy(true);
    try {
      await studioRequest<InstructorStatus>(mode === 'apply' ? 'POST' : 'PUT', mode === 'apply' ? '/instructor/apply' : '/instructor/payout', body);
      router.push(mode === 'apply' ? '/instructor?welcome=1' : '/instructor/payout?saved=1');
      router.refresh();
    } catch (err) {
      const list = problemsOf(err);
      setProblems(list.length ? list : [tx(messageOf(err))]);
      setBusy(false);
    }
  };

  const radio = (value: PayoutMethod, text: string, help: string) => (
    <label className={`flex flex-1 cursor-pointer gap-3 rounded-lg border p-4 ${method === value ? 'border-primary bg-primary/5' : 'border-border'}`}>
      <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} className="mt-1" />
      <span>
        <span className="block font-semibold">{text}</span>
        <span className="block text-caption text-text-secondary">{help}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      {termsNeeded && (
        <fieldset>
          <legend className="font-display text-h4">{mode === 'apply' ? tx('1. The Instructor Terms') : tx('The updated Instructor Terms')}</legend>
          <ul className="mt-3 space-y-2 rounded-lg border border-border bg-bg-subtle p-5 text-body-sm">
            {INSTRUCTOR_TERMS.map((t) => (
              <li key={t.heading}>
                <b>{tx(t.heading)}.</b> <span className="text-text-secondary">{t.text}</span>
              </li>
            ))}
          </ul>
          <p className={hint}>
            {rich(tx, 'Version {value}. {link}.', { value: INSTRUCTOR_TERMS_VERSION, link: <Link href="/instructor/terms" target="_blank" className="text-primary hover:underline">
              {tx('Open the terms on their own page')}
            </Link> })}
          </p>
          <label className="mt-4 flex items-start gap-3 text-body">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 size-4" />
            <span>{tx('I have read and accept the Qademy Instructor Terms.')}</span>
          </label>
        </fieldset>
      )}

      <fieldset>
        <legend className="font-display text-h4">{mode === 'apply' ? tx('2. How you get paid') : tx('New payout details')}</legend>
        <p className="mt-1 text-body-sm text-text-secondary">
          {tx('Qademy pays your earnings monthly to an Indian bank account or a UPI ID. The details go straight to our payment partner; Qademy keeps only the last digits, to show you where payouts go.')}
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label={tx('Payout method')}>
          {radio('BANK', tx('Bank account'), tx('Paid by bank transfer (NEFT or IMPS)'))}
          {radio('UPI', tx('UPI ID'), tx('Paid to your UPI ID, such as name@okhdfcbank'))}
        </div>

        {method === 'BANK' ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label} htmlFor="holder">
                {tx('Name on the bank account')}
              </label>
              <input id="holder" className={`${input} mt-1`} value={holderName} onChange={(e) => setHolderName(e.target.value)} autoComplete="name" maxLength={120} />
            </div>
            <div>
              <label className={label} htmlFor="account">
                {tx('Account number')}
              </label>
              <input id="account" className={`${input} mt-1`} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={30} />
            </div>
            <div>
              <label className={label} htmlFor="confirm">
                {tx('Account number again')}
              </label>
              <input id="confirm" className={`${input} mt-1`} value={confirmAccountNumber} onChange={(e) => setConfirm(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={30} />
            </div>
            <div>
              <label className={label} htmlFor="ifsc">
                {tx('IFSC')}
              </label>
              <input id="ifsc" className={`${input} mt-1 uppercase`} value={ifsc} onChange={(e) => setIfsc(e.target.value)} autoComplete="off" maxLength={11} placeholder={tx('HDFC0001234')} />
              <p className={hint}>{tx('11 characters, on a cheque or in your bank app.')}</p>
            </div>
          </div>
        ) : (
          <div className="mt-5 max-w-md">
            <label className={label} htmlFor="upi">
              {tx('UPI ID')}
            </label>
            <input id="upi" className={`${input} mt-1`} value={upiId} onChange={(e) => setUpiId(e.target.value)} autoComplete="off" maxLength={255} placeholder={tx('yourname@okhdfcbank')} />
          </div>
        )}
      </fieldset>

      {problems.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger-600/40 bg-danger-50 p-4 text-body-sm text-danger-600">
          <ul className="list-disc space-y-1 pl-5">
            {problems.map((p) => (
              <li key={p}>{tx(p)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryBtn} disabled={busy}>
          {busy ? tx('Saving…') : mode === 'apply' ? tx('Become an instructor') : tx('Save payout details')}
        </button>
        {onCancel && (
          <button type="button" className={secondaryBtn} onClick={onCancel} disabled={busy}>
            {tx('Cancel')}
          </button>
        )}
      </div>
    </form>
  );
}

/** The payout page's current details, with a button that opens the change form. */
export function PayoutPanel({ status }: { status: InstructorStatus }) {
  const tx = useT();
  const [editing, setEditing] = useState(false);
  const p = status.profile;
  const termsNeeded = status.instructor && !p?.termsCurrent;
  if (editing || !p?.payoutLabel) return <PayoutForm mode="change" termsNeeded={termsNeeded} onCancel={p?.payoutLabel ? () => setEditing(false) : undefined} />;
  return (
    <div className="rounded-lg border border-border p-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-caption uppercase tracking-wide text-text-secondary">{tx('Payouts go to')}</dt>
          <dd className="mt-1 font-semibold">{p.payoutLabel}</dd>
          {p.payoutHolder && <dd className="text-body-sm text-text-secondary">{p.payoutHolder}</dd>}
        </div>
        <div>
          <dt className="text-caption uppercase tracking-wide text-text-secondary">{tx('Identity and tax check')}</dt>
          <dd className="mt-1">
            {p.verifiedAt
              ? tx('Done')
              : p.verification === 'IN_REVIEW'
                ? tx('Not done yet: your details are waiting to be checked.')
                : p.verification === 'REJECTED'
                  ? tx('Not done yet: your details were sent back.')
                  : tx('Not done yet: Qademy checks them before your first payout.')}{' '}
            <Link href="/instructor/verification" className="text-primary underline">
              {p.verifiedAt ? tx('See them') : p.verification === 'IN_REVIEW' ? tx('See them') : tx('Give your PAN details')}
            </Link>
          </dd>
        </div>
      </dl>
      {termsNeeded && <p className="mt-4 text-body-sm text-danger-600">{tx('The Instructor Terms have changed. Accept the new version when you next change your payout details.')}</p>}
      <button type="button" className={`${secondaryBtn} mt-5`} onClick={() => setEditing(true)}>
        {tx('Change payout details')}
      </button>
    </div>
  );
}
