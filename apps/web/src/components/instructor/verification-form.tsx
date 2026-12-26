'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { VERIFICATION_DOCUMENT_ACCEPT, VERIFICATION_LIMITS, verificationProblems, type MyVerification } from '@qademy/shared';
import { hint, input, label, primaryBtn } from '@/components/builder/ui';
import { apiSend } from '@/lib/api';
import { messageOf, problemsOf } from '@/lib/studio-client';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/**
 * The instructor's identity and tax details (FR-ADM-009): the name on the PAN card, the PAN, a GSTIN if they have one,
 * and a photo or PDF of the PAN card. Sent as a form, because of the file.
 */
export function VerificationForm({ before }: { before: MyVerification | null }) {
  const t = useT();
  const router = useRouter();
  const [legalName, setLegalName] = useState(before?.legalName ?? '');
  const [pan, setPan] = useState('');
  const [gstin, setGstin] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = [...(verificationProblems({ legalName, pan, gstin }).problems ?? [])];
    if (!file) found.push(t('Add a photo or PDF of your PAN card.'));
    else if (file.size > VERIFICATION_LIMITS.documentBytes) found.push(t('The copy of your PAN card must be at most 5 MB.'));
    setProblems(found);
    if (found.length) return;
    setBusy(true);
    try {
      const body = new FormData();
      body.set('legalName', legalName);
      body.set('pan', pan);
      body.set('gstin', gstin);
      body.set('document', file!);
      await apiSend('POST', '/instructor/verification', body);
      router.push('/instructor/verification?sent=1');
      router.refresh();
    } catch (err) {
      const list = problemsOf(err);
      setProblems(list.length ? list : [t(messageOf(err))]);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-label={t('Identity and tax details')}>
      {problems.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger-600/30 bg-danger-50 px-4 py-3 text-body-sm text-danger-600">
          <ul className="list-disc space-y-1 pl-5">
            {problems.map((p) => (
              <li key={p}>{t(p)}</li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <label htmlFor="legalName" className={label}>
          {t('Name as on your PAN card')}
        </label>
        <input id="legalName" value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={VERIFICATION_LIMITS.nameMax} autoComplete="name" className={`${input} mt-1`} />
      </div>
      <div>
        <label htmlFor="pan" className={label}>
          {t('PAN')}
        </label>
        <input
          id="pan"
          value={pan}
          onChange={(e) => setPan(e.target.value.toUpperCase())}
          maxLength={12}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('ABCPE1234F')}
          className={`${input} mt-1 font-mono uppercase sm:w-56`}
        />
        <p className={hint}>{before ? t('You gave {pan} before. Type the full PAN again.', { pan: before.pan }) : t('Ten characters: five letters, four digits and a letter.')}</p>
      </div>
      <div>
        <label htmlFor="gstin" className={label}>
          {rich(t, 'GSTIN {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
        </label>
        <input
          id="gstin"
          value={gstin}
          onChange={(e) => setGstin(e.target.value.toUpperCase())}
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('27ABCPE1234F1Z5')}
          className={`${input} mt-1 font-mono uppercase sm:w-72`}
        />
        <p className={hint}>{before?.gstin ? t('You gave {gstin} before. Type it again in full, or leave it empty if you are not registered for GST.', { gstin: before.gstin }) : t('Only if you are registered for GST. Leave it empty otherwise.')}</p>
      </div>
      <div>
        <label htmlFor="document" className={label}>
          {t('Your PAN card')}
        </label>
        <input
          id="document"
          type="file"
          accept={VERIFICATION_DOCUMENT_ACCEPT}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full min-w-0 text-body-sm file:mr-3 file:rounded-md file:border file:border-border-strong file:bg-bg file:px-3 file:py-1.5 file:text-body-sm file:font-semibold"
        />
        <p className={hint}>{t('A clear photo (JPEG or PNG) or a PDF, up to 5 MB. Only the person who checks it sees it, and it is deleted once they decide.')}</p>
      </div>
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? t('Sending…') : before ? t('Send the details again') : t('Send for verification')}
      </button>
    </form>
  );
}
