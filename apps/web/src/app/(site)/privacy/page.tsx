import type { Metadata } from 'next';
import Link from 'next/link';
import { POLICY_BLANK, PRIVACY_POLICY, PRIVACY_POLICY_DRAFT, PRIVACY_POLICY_VERSION, type PolicyBlock } from '@qademy/shared';
import { getT } from '@/lib/i18n';
import { canonical } from '@/lib/site-url';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t('Privacy policy'), ...(PRIVACY_POLICY_DRAFT ? { robots: { index: false } } : canonical('/privacy')) };
}

/** Text with its [blanks] marked, so nobody takes one for the policy's own words. */
function Filled({ text }: { text: string }) {
  const blanks = text.match(POLICY_BLANK) ?? [];
  return text.split(POLICY_BLANK).map((part, i) => (
    <span key={i}>
      {part}
      {blanks[i] && <mark className="rounded-sm bg-warning-50 px-1 text-warning-700">{blanks[i]}</mark>}
    </span>
  ));
}

function Block({ block }: { block: PolicyBlock }) {
  if (typeof block === 'string') {
    return (
      <p className="mt-3 text-body">
        <Filled text={block} />
      </p>
    );
  }
  if ('list' in block) {
    return (
      <ul className="mt-3 list-disc space-y-2 pl-6 text-body">
        {block.list.map((l) => (
          <li key={l}>
            <Filled text={l} />
          </li>
        ))}
      </ul>
    );
  }
  const cell = 'px-4 py-3 text-left align-top';
  return (
    <div role="region" aria-label={block.caption} tabIndex={0} className="mt-5 overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[40rem] text-body-sm">
        <caption className="px-4 py-3 text-left text-label">{block.caption}</caption>
        <thead className="bg-bg-subtle">
          <tr>
            {block.head.map((h) => (
              <th key={h} scope="col" className={cell}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {block.rows.map((row) => (
            <tr key={row[0]}>
              {row.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className={`${cell} font-semibold`}>
                    <Filled text={c} />
                  </th>
                ) : (
                  <td key={i} className={cell}>
                    <Filled text={c} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const link = 'text-primary underline underline-offset-2 hover:text-primary-hover';

/** The privacy policy (NFR-005), open to everyone. Its text is in packages/shared/src/privacy.ts, in English only. */
export default async function PrivacyPage() {
  const t = await getT();
  return (
    <article className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Privacy policy')}</h1>
      <p className="mt-2 text-body text-text-secondary">{t('Version {value}', { value: PRIVACY_POLICY_VERSION })}</p>
      {PRIVACY_POLICY_DRAFT && (
        <p role="note" className="mt-6 rounded-lg bg-warning-50 px-4 py-3 text-body text-warning-700">
          {t('This is a draft. A lawyer has not checked it yet, and the marked parts in square brackets are still to be filled in.')}
        </p>
      )}
      <nav aria-label={t('On this page')} className="mt-8">
        <ol className="list-decimal space-y-1 pl-8 text-body sm:columns-2">
          {PRIVACY_POLICY.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className={link}>
                {s.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {PRIVACY_POLICY.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="mt-10 scroll-mt-24">
          <h2 id={`${s.id}-title`} className="font-display text-h3">{`${i + 1}. ${s.heading}`}</h2>
          {s.blocks.map((b, n) => (
            <Block key={n} block={b} />
          ))}
          {s.id === 'cookies' && (
            <p className="mt-3">
              <Link href="/cookies" className={link}>
                {t('Cookie settings')}
              </Link>
            </p>
          )}
          {s.id === 'your-rights' && (
            <p className="mt-3">
              <Link href="/account" className={link}>
                {t('Account')}
              </Link>
            </p>
          )}
        </section>
      ))}
    </article>
  );
}
