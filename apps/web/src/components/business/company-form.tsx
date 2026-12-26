'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { companyDetails, companyProblems, type BusinessView, type CompanyDetails } from '@qademy/shared';
import { hint, input, label, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { ApiError } from '@/lib/api';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { useT } from '@/components/language';

type Problems = Partial<Record<keyof CompanyDetails, string>>;

/** Set up the company, or change what its next invoices say (FR-PAY-012). */
export function CompanyForm({ company, onSaved, onCancel }: { company: CompanyDetails | null; onSaved?: (view: BusinessView) => void; onCancel?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState({ name: company?.name ?? '', gstin: company?.gstin ?? '', address: company?.address ?? '' });
  const [problems, setProblems] = useState<Problems>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const show = (found: Problems) => {
    setProblems(found);
    const [first] = Object.keys(found);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return !!first;
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (show(companyProblems(companyDetails(value)))) return;
    setBusy(true);
    try {
      const view = await studioRequest<BusinessView>('PUT', '/business/company', value);
      if (onSaved) onSaved(view);
      else router.refresh();
    } catch (err) {
      const fields = err instanceof ApiError ? (err.body as { fields?: Problems }).fields : undefined;
      if (!fields || !show(fields)) setError(t(messageOf(err)));
    } finally {
      setBusy(false);
    }
  };
  const field = (key: keyof CompanyDetails, title: string, help: string) => {
    const props = {
      id: `company-${key}`,
      name: key,
      value: value[key],
      className: `${input} mt-1.5`,
      'aria-invalid': !!problems[key],
      'aria-describedby': `company-${key}-help${problems[key] ? ` company-${key}-error` : ''}`,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setValue({ ...value, [key]: e.target.value });
        setProblems({ ...problems, [key]: undefined });
      },
    };
    return (
      <div className="mt-4">
        <label htmlFor={props.id} className={label}>
          {t(title)}
        </label>
        {key === 'address' ? <textarea rows={3} autoComplete="street-address" {...props} /> : <input autoComplete={key === 'name' ? 'organization' : 'off'} {...props} />}
        <p id={`company-${key}-help`} className={hint}>
          {t(help)}
        </p>
        {problems[key] && (
          <p id={`company-${key}-error`} role="alert" className="mt-1 text-body-sm text-danger-600">
            {t(problems[key])}
          </p>
        )}
      </div>
    );
  };
  return (
    <form ref={form} noValidate onSubmit={(e) => void save(e)}>
      {field('name', 'Company name', 'It is on the invoices and in the invitations.')}
      {field('gstin', 'GSTIN (optional)', 'For a tax invoice you can claim GST on.')}
      {field('address', 'Billing address (needed with a GSTIN)', 'As on your GST registration.')}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="submit" className={primaryBtn} disabled={busy}>
          {company ? t('Save the details') : t('Continue')}
        </button>
        {onCancel && (
          <button type="button" className={secondaryBtn} disabled={busy} onClick={onCancel}>
            {t('Cancel')}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </form>
  );
}
