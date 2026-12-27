import Link from 'next/link';
import { POLICY_BLANK, type PolicyBlock, type PolicySection } from '@qademy/shared';
import { getT } from '@/lib/i18n';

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

/** The privacy policy and the Terms of Use: numbered parts, in English only. `links` go under a part, by its id. */
export async function LegalPage({ title, version, draft, sections, links = {} }: { title: string; version: string; draft: boolean; sections: PolicySection[]; links?: Record<string, { href: string; label: string }[]> }) {
  const t = await getT();
  return (
    <article className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{title}</h1>
      <p className="mt-2 text-body text-text-secondary">{t('Version {value}', { value: version })}</p>
      {draft && (
        <p role="note" className="mt-6 rounded-lg bg-warning-50 px-4 py-3 text-body text-warning-700">
          {t('This is a draft. A lawyer has not checked it yet, and the marked parts in square brackets are still to be filled in.')}
        </p>
      )}
      <nav aria-label={t('On this page')} className="mt-8">
        <ol className="list-decimal space-y-1 pl-8 text-body sm:columns-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className={link}>
                {s.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map((s, i) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="mt-10 scroll-mt-24">
          <h2 id={`${s.id}-title`} className="font-display text-h3">{`${i + 1}. ${s.heading}`}</h2>
          {s.blocks.map((b, n) => (
            <Block key={n} block={b} />
          ))}
          {links[s.id] && (
            <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              {links[s.id].map((l) => (
                <Link key={l.href} href={l.href} className={link}>
                  {l.label}
                </Link>
              ))}
            </p>
          )}
        </section>
      ))}
    </article>
  );
}
