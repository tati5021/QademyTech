'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AFFILIATE_TERMS, AFFILIATE_TERMS_VERSION, affiliateLink, pastedPath, type AffiliateHome } from '@qademy/shared';
import { Field, input, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

/** Accepting the Affiliate Terms (FR-PAY-011), to join or because they have changed (`again`). */
export function JoinForm({ again }: { again: boolean }) {
  const tx = useT();
  const router = useRouter();
  const [accept, setAccept] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accept) return setProblem(tx('Accept the Affiliate Terms to continue.'));
    setProblem('');
    setBusy(true);
    try {
      await studioRequest<AffiliateHome>('POST', '/affiliate/join', { acceptTerms: true, termsVersion: AFFILIATE_TERMS_VERSION });
      router.refresh();
    } catch (err) {
      setProblem(tx(messageOf(err)));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="mt-8">
      <h2 className="font-display text-h3">{again ? tx('The Affiliate Terms have changed') : tx('Join the affiliate program')}</h2>
      {again && <p className="mt-1 text-body-sm text-text-secondary">{tx('Accept the new version to get your links again. Links you already shared keep working.')}</p>}
      <ul className="mt-3 space-y-2 rounded-lg border border-border bg-bg-subtle p-5 text-body-sm">
        {AFFILIATE_TERMS.map((t) => (
          <li key={t.heading}>
            <b>{tx(t.heading)}.</b> <span className="text-text-secondary">{t.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-caption text-text-secondary">
        {rich(tx, 'Version {value}. {link}', { value: AFFILIATE_TERMS_VERSION, link: <Link href="/affiliate/terms" target="_blank" className="text-primary underline underline-offset-2">
          {tx('Open the terms on their own page')}
        </Link> })}
      </p>
      <label className="mt-4 flex items-start gap-3 text-body">
        <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 size-4" />
        <span>{tx('I have read and accept the Qademy Affiliate Terms.')}</span>
      </label>
      {problem && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {problem}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${primaryBtn} mt-4`}>
        {busy ? tx('Saving…') : again ? tx('Accept the new terms') : tx('Join')}
      </button>
    </form>
  );
}

/** Makes the link for any page a link can open, from the page's address. */
export function LinkBuilder({ site, code }: { site: string; code: string }) {
  const tx = useT();
  const [page, setPage] = useState('');
  const path = page.trim() ? pastedPath(site, page) : '/';
  const url = path && affiliateLink(site, code, path);
  return (
    <section aria-labelledby="your-link" className="mt-10 rounded-lg border border-border p-5">
      <h2 id="your-link" className="font-display text-h3">
        {tx('Your link')}
      </h2>
      <div className="mt-4 max-w-2xl">
        <Field id="link-page" title={tx('Course to share')} help={tx('Paste the address of a course page. Leave it empty for a link to the home page. Course pages also have a button that copies your link.')}>
          <input id="link-page" className={input} value={page} onChange={(e) => setPage(e.target.value)} placeholder={`${site}/courses/…`} autoComplete="off" spellCheck={false} maxLength={500} />
        </Field>
      </div>
      {url ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <code className="rounded-md bg-bg-muted px-3 py-2 text-body-sm break-all">{url}</code>
          <CopyLink url={url} label={tx('Copy the link')} className={primaryBtn} />
        </div>
      ) : (
        <p role="alert" className="mt-4 text-body-sm text-danger-600">
          {tx('That isn’t the address of a course on Qademy.')}
        </p>
      )}
    </section>
  );
}

/** Copies a link, and says so. */
export function CopyLink({ url, label, className = secondaryBtn }: { url: string; label: string; className?: string }) {
  const tx = useT();
  const [done, setDone] = useState<{ url: string; text: string } | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setDone({ url, text: tx('Copied.') });
    } catch {
      setDone({ url, text: tx('Copy this link: {url}', { url }) });
    }
  };
  return (
    <>
      <button type="button" className={className} onClick={() => void copy()}>
        {label}
      </button>
      <span role="status" className="text-body-sm break-all text-success-600">
        {done?.url === url ? done.text : ''}
      </span>
    </>
  );
}
