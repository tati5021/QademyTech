import Link from 'next/link';
import { priceLabel, versionName, type CourseVersions, type CourseVersionSummary, type OutlineChange, type TextLine, type VersionComparison } from '@qademy/shared';
import { cell, num, Table } from '@/components/analytics/parts';
import { formatDate, input, label, primaryBtn } from '@/components/builder/ui';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

const ITEM = { module: 'Module', lesson: 'Lesson', page: 'Page' } as const;
const WITHIN = { module: 'course', lesson: 'module', page: 'lesson' } as const;
const CHANGE: Record<OutlineChange['change'], { text: string; tone: string }> = {
  added: { text: 'Added', tone: 'bg-success-50 text-success-600' },
  removed: { text: 'Removed', tone: 'bg-danger-50 text-danger-600' },
  renamed: { text: 'Renamed', tone: 'bg-bg-muted text-text' },
  moved: { text: 'Moved', tone: 'bg-bg-muted text-text' },
  edited: { text: 'Changed', tone: 'bg-bg-muted text-text' },
};

function statusOf(v: CourseVersionSummary) {
  if (v.live) return { text: 'Live', tone: 'bg-success-50 text-success-600' };
  if (v.number !== null) return { text: 'Earlier version', tone: 'bg-bg-muted text-text-secondary' };
  // A change not yet approved: its name already says where it is.
  return null;
}

const Badge = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={`inline-block rounded-full px-2 py-0.5 text-caption font-semibold ${tone}`}>{children}</span>
);

/**
 * A course's versions and what changed between two of them (FR-INS-009), for its instructor (/instructor/versions)
 * and for reviewers (/admin/courses/<slug>/versions). `base` is the page's own address; the comparison is chosen with
 * ?from=&to=.
 */
export async function CourseVersionsView({
  data,
  comparison,
  problem,
  base,
  timeZone,
}: {
  data: CourseVersions;
  comparison: VersionComparison | null;
  problem: string | null;
  base: string;
  timeZone: string;
}) {
  const t = await getT();
  const { versions } = data;
  const previousOf = (v: CourseVersionSummary) => versions.find((x) => x.number !== null && x.id !== v.id && (v.number === null || x.number < v.number));
  return (
    <>
      <h2 className="mt-8 font-display text-h3">{t('All versions')}</h2>
      <p className="mt-1 max-w-3xl text-body text-text-secondary">
        {t('Each change approved for learners is kept as a version, newest first. Learners have the live one; a change in progress is at the top until it is approved.')}
      </p>
      <Table
        name="Versions"
        min="44rem"
        heads={[{ text: 'Version' }, { text: 'Published' }, { text: 'Title' }, { text: 'Price', right: true }, { text: 'Pages', right: true }, { text: 'Compare' }]}
      >
        {versions.map((v) => {
          const prev = previousOf(v);
          const s = statusOf(v);
          return (
            <tr key={v.id} className="align-top">
              <td className={cell}>
                <span className="font-semibold">{t(versionName(v))}</span> {s && <Badge tone={s.tone}>{s.text}</Badge>}
                <span className="block text-caption text-text-secondary">{t('by {author}', { author: v.author })}</span>
              </td>
              <td className={cell}>
                {v.publishedAt ? (
                  <>
                    {formatDate(v.publishedAt, timeZone)}
                    {v.reviewer && <span className="block text-caption text-text-secondary">{t('approved by {reviewer}', { reviewer: v.reviewer })}</span>}
                  </>
                ) : (
                  <span className="text-text-secondary">{t('Last saved {updatedAt}', { updatedAt: formatDate(v.updatedAt, timeZone) })}</span>
                )}
              </td>
              <td className={cell}>{v.title}</td>
              <td className={num}>{priceLabel(v.priceMinor, v.currency)}</td>
              <td className={num}>{v.pageCount}</td>
              <td className={cell}>
                {prev ? (
                  <Link href={`${base}?from=${prev.id}&to=${v.id}`} className="text-primary underline underline-offset-2">
                    {rich(t, 'What changed from {prev}{span}', { prev: t(versionName(prev)), span: <span className="sr-only">{' '}{t('to {v}', { v: t(versionName(v)) })}</span> })}
                  </Link>
                ) : (
                  <span className="text-text-secondary">{t('First version')}</span>
                )}
              </td>
            </tr>
          );
        })}
      </Table>

      {versions.length > 1 && (
        <form method="get" action={base} className="mt-6 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-bg-subtle p-4">
          <div className="flex flex-col">
            <label htmlFor="ver-from" className={label}>
              {t('Compare')}
            </label>
            <select id="ver-from" name="from" className={`${input} mt-1.5`} defaultValue={comparison?.from.id ?? versions[1].id}>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {t(versionName(v))}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col">
            <label htmlFor="ver-to" className={label}>
              {t('with')}
            </label>
            <select id="ver-to" name="to" className={`${input} mt-1.5`} defaultValue={comparison?.to.id ?? versions[0].id}>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {t(versionName(v))}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={primaryBtn}>
            {t('Compare')}
          </button>
        </form>
      )}

      {problem && (
        <p role="alert" className="mt-6 text-body text-danger-600">
          {problem}
        </p>
      )}
      {comparison && <Comparison c={comparison} />}
    </>
  );
}

async function Comparison({ c }: { c: VersionComparison }) {
  const t = await getT();
  const { before, after } = c.counts;
  const sizes = (x: typeof before) => `${x.modules} modules, ${x.lessons} lessons, ${x.pages} pages`;
  return (
    <section aria-labelledby="ver-heading" className="mt-8">
      <h2 id="ver-heading" className="font-display text-h3">
        {t(versionName(c.from))} → {t(versionName(c.to))}
      </h2>
      <p className="mt-1 text-body text-text-secondary">
        {c.same
          ? t('These two versions are the same.')
          : t('{count} to the course details, {outline} to the curriculum. Before: {before}; after: {after}.', { count: count(c.details.length + c.lists.length, 'change'), outline: count(c.outline.length, 'change'), before: sizes(before), after: sizes(after) })}
      </p>

      {(c.details.length > 0 || c.lists.length > 0) && (
        <>
          <h3 className="mt-6 font-display text-h4">{t('Course details')}</h3>
          {c.details.length > 0 && (
            <Table name="Course details that changed" min="36rem" heads={[{ text: 'Detail' }, { text: t(versionName(c.from)) }, { text: t(versionName(c.to)) }]}>
              {c.details.map((d) => (
                <tr key={d.field} className="align-top">
                  <th scope="row" className={`${cell} font-semibold`}>
                    {t(d.label)}
                  </th>
                  <td className={`${cell} whitespace-pre-wrap break-words`}>{d.before}</td>
                  <td className={`${cell} whitespace-pre-wrap break-words`}>{d.after}</td>
                </tr>
              ))}
            </Table>
          )}
          {c.lists.map((l) => (
            <div key={l.field} className="mt-4">
              <h4 className="text-label font-semibold">{t(l.label)}</h4>
              <ul className="mt-1 space-y-1 text-body-sm">
                {l.added.map((x) => (
                  <li key={`+${x}`}>
                    <Badge tone={CHANGE.added.tone}>{t('Added')}</Badge> {x}
                  </li>
                ))}
                {l.removed.map((x) => (
                  <li key={`-${x}`}>
                    <Badge tone={CHANGE.removed.tone}>{t('Removed')}</Badge> <span className="line-through">{x}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}

      {c.outline.length > 0 && (
        <>
          <h3 className="mt-6 font-display text-h4">{t('Curriculum')}</h3>
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {c.outline.map((o, i) => (
              <li key={i} className="p-4 text-body-sm">
                <p>
                  <Badge tone={CHANGE[o.change].tone}>{t(CHANGE[o.change].text)}</Badge>{' '}
                  <span className="text-text-secondary">{t(ITEM[o.item])}</span> <span className="font-semibold">{o.title}</span>
                  {o.where && <span className="text-text-secondary">{' '}{t('· in {where}', { where: o.where })}</span>}
                </p>
                {o.change === 'renamed' && <p className="mt-1 text-text-secondary">{t('Was “')}{o.before}”</p>}
                {o.change === 'moved' && <p className="mt-1 text-text-secondary">{o.from ? t('Moved from {from}', { from: o.from }) : t('Moved to a new place in its {n}', { n: t(WITHIN[o.item]) })}</p>}
                {o.parts && <p className="mt-1 text-text-secondary">{t('What changed: {join}', { join: o.parts.join(', ') })}</p>}
                {o.text !== undefined && <TextChanges lines={o.text} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

async function TextChanges({ lines }: { lines: TextLine[] | null }) {
  const t = await getT();
  if (!lines) return <p className="mt-1 text-text-secondary">{t('The text is too long to compare line by line.')}</p>;
  const mark = { added: '+', removed: '−', same: ' ', gap: '' } as const;
  const tone = { added: 'bg-success-50 text-success-600', removed: 'bg-danger-50 text-danger-600', same: 'text-text-secondary', gap: 'text-text-secondary' } as const;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-primary underline underline-offset-2">{t('Show the text changes')}</summary>
      <div className="mt-2 overflow-x-auto rounded-md border border-border" tabIndex={0} role="region" aria-label={t('Text changes')}>
        <pre className="min-w-max p-2 font-mono text-caption leading-5">
          {lines.map((l, i) =>
            l.type === 'gap' ? (
              <div key={i} className={tone.gap}>
                ⋯
              </div>
            ) : (
              <div key={i} className={tone[l.type]}>
                <span aria-hidden="true">{mark[l.type]} </span>
                {l.type !== 'same' && <span className="sr-only">{l.type === 'added' ? t('Added:') + ' ' : t('Removed:') + ' '}</span>}
                {l.text || ' '}
              </div>
            ),
          )}
        </pre>
      </div>
    </details>
  );
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
