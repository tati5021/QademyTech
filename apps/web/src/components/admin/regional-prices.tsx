'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRY_CODES, countryName, lowerBy, regionProblems, SELLING_COUNTRY, tierLabel, type NewPriceRegion, type PriceRegion, type RegionalPricesBoard, type RegionField } from '@qademy/shared';
import { input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { ApiError } from '@/lib/api';
import { messageOf, studioRequest } from '@/lib/studio-client';

type Problems = Partial<Record<RegionField, string>>;
/** A region being written: prices as typed, by the usual price. `id` is null for a new one. */
interface Draft {
  id: string | null;
  name: string;
  countries: string[];
  prices: Record<number, string>;
}

/** "1,500" or "₹1500" as 150000 paise; anything else as NaN, which regionProblems refuses. */
const toMinor = (s: string) => {
  const t = s.replace(/[₹,\s]/g, '');
  return /^\d{1,7}$/.test(t) ? Number(t) * 100 : NaN;
};
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function RegionalPricesEditor({ initial }: { initial: RegionalPricesBoard }) {
  const [board, setBoard] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [percent, setPercent] = useState('50');
  const [problems, setProblems] = useState<Problems>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const countries = useMemo(() => COUNTRY_CODES.filter((c) => c !== SELLING_COUNTRY).map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name)), []);
  const editing = draft ? (draft.id ?? 'new') : null;
  useEffect(() => {
    if (editing) heading.current?.focus();
  }, [editing]);

  const edit = (r: PriceRegion | null) => {
    setDraft({ id: r?.id ?? null, name: r?.name ?? '', countries: r?.countries ?? [], prices: Object.fromEntries((r?.prices ?? []).map((p) => [p.standardMinor, String(p.priceMinor / 100)])) });
    setProblems({});
    setNotice(null);
    setRemoving(null);
  };
  const close = () => {
    setDraft(null);
    setTimeout(() => addButton.current?.focus());
  };
  const change = (field: RegionField, next: Partial<Draft>) => {
    setDraft((d) => d && { ...d, ...next });
    setProblems((p) => ({ ...p, [field]: undefined }));
  };

  const send = async (method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, done: string) => {
    setBusy(true);
    setNotice(null);
    try {
      setBoard(await studioRequest<RegionalPricesBoard>(method, `/admin/regional-prices${path}`, body));
      setNotice({ text: done });
      return true;
    } catch (err) {
      const fields = err instanceof ApiError ? (err.body as { fields?: Problems }).fields : undefined;
      if (fields) setProblems(fields);
      setNotice({ text: messageOf(err), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const region: NewPriceRegion = {
      name: draft.name,
      countries: draft.countries,
      prices: Object.entries(draft.prices).filter(([, v]) => v.trim()).map(([standard, v]) => ({ standardMinor: Number(standard), priceMinor: toMinor(v) })),
    };
    const found = regionProblems(region, board.regions.filter((r) => r.id !== draft.id), board.standard.map((s) => s.amountMinor));
    setProblems(found);
    if (Object.keys(found).length) return setNotice({ text: 'Check the parts marked below.', error: true });
    const done = `${region.name.trim()} is saved. Its prices show at once.`;
    if (await send(draft.id ? 'PUT' : 'POST', draft.id ? `/${draft.id}` : '', region, done)) close();
  };

  const fill = () => {
    const pct = Number(percent);
    if (!draft || !Number.isInteger(pct) || pct < 1 || pct > 90) return setProblems((p) => ({ ...p, prices: 'Lower the prices by 1 to 90%.' }));
    change('prices', { prices: Object.fromEntries(board.standard.map((s) => [s.amountMinor, lowerBy(s.amountMinor, pct)] as const).filter((x): x is [number, number] => x[1] !== null).map(([s, p]) => [s, String(p / 100)])) });
  };
  const problem = (field: RegionField) =>
    problems[field] && (
      <p id={`region-${field}-error`} className="mt-1 text-body-sm text-danger-600">
        {problems[field]}
      </p>
    );

  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      {draft ? (
        <form onSubmit={(e) => void save(e)} noValidate className="max-w-3xl rounded-lg border border-border p-5">
          <h2 ref={heading} tabIndex={-1} className="font-display text-h3 focus:outline-none">
            {draft.id ? `Change ${board.regions.find((r) => r.id === draft.id)?.name ?? 'the region'}` : 'New region'}
          </h2>
          <label htmlFor="region-name" className={`${label} mt-4`}>
            Name
          </label>
          <input id="region-name" className={`${input} mt-1.5 max-w-sm`} placeholder="South Asia" value={draft.name} aria-invalid={!!problems.name} aria-describedby={problems.name ? 'region-name-error' : undefined} onChange={(e) => change('name', { name: e.target.value })} />
          {problem('name')}

          <fieldset className="mt-6" aria-describedby={problems.countries ? 'region-countries-error' : undefined}>
            <legend className={label}>Countries</legend>
            {problem('countries')}
            <div className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 md:grid-cols-3">
              {countries.map((c) => {
                const other = board.regions.find((r) => r.id !== draft.id && r.countries.includes(c.code));
                return (
                  <label key={c.code} className={`flex min-h-8 items-center gap-2 text-body-sm ${other ? 'text-text-secondary' : ''}`}>
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      disabled={!!other}
                      checked={draft.countries.includes(c.code)}
                      onChange={(e) => change('countries', { countries: e.target.checked ? [...draft.countries, c.code] : draft.countries.filter((x) => x !== c.code) })}
                    />
                    <span>
                      {c.name}
                      {other && ` (in ${other.name})`}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="mt-6" aria-describedby={`region-prices-help${problems.prices ? ' region-prices-error' : ''}`}>
            <legend className={label}>Prices</legend>
            <p id="region-prices-help" className="mt-1 text-caption text-text-secondary">
              Whole rupees, GST included. Leave a price empty to keep the usual one.
            </p>
            {problem('prices')}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-body-sm">
              <label htmlFor="region-percent">Lower every price by</label>
              <span className="w-16">
                <input id="region-percent" className={input} inputMode="numeric" maxLength={2} value={percent} onChange={(e) => setPercent(e.target.value)} />
              </span>
              <span>%</span>
              <button type="button" className={smallBtn} onClick={fill}>
                Fill in
              </button>
            </div>
            <ul className="mt-3 divide-y divide-border">
              {board.standard.map((s) => (
                <li key={s.amountMinor} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                  <label htmlFor={`region-price-${s.amountMinor}`} className="min-w-44 text-body-sm">
                    <span className="font-semibold tabular-nums">Instead of {tierLabel(s.amountMinor)}</span>{' '}
                    <span className="block text-caption text-text-secondary">{count(s.courses, 'published course')}</span>
                  </label>
                  <span className="flex w-32 items-center gap-1">
                    <span aria-hidden="true">₹</span>
                    <input
                      id={`region-price-${s.amountMinor}`}
                      className={input}
                      inputMode="numeric"
                      maxLength={9}
                      value={draft.prices[s.amountMinor] ?? ''}
                      onChange={(e) => change('prices', { prices: { ...draft.prices, [s.amountMinor]: e.target.value } })}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </fieldset>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="submit" className={primaryBtn} disabled={busy}>
              Save region
            </button>
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => { setNotice(null); close(); }}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button ref={addButton} type="button" className={primaryBtn} onClick={() => edit(null)}>
          Add a region
        </button>
      )}

      <h2 className="mt-10 font-display text-h3">Regions</h2>
      {board.regions.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">There are none yet, so everyone pays the usual prices.</p>
      ) : (
        <ul className="mt-4 grid max-w-3xl gap-4" aria-label="Regions">
          {board.regions.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-5">
              <h3 className="font-display text-h4 break-words">{r.name}</h3>
              <p className="mt-1 text-body-sm">{r.countries.map(countryName).sort().join(', ')}</p>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-body-sm text-text-secondary" aria-label={`Prices in ${r.name}`}>
                {r.prices.map((p) => (
                  <li key={p.standardMinor} className="tabular-nums">
                    {tierLabel(p.priceMinor)} instead of {tierLabel(p.standardMinor)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-caption text-text-secondary">{count(r.orders, 'paid order')} at regional prices from these countries</p>
              {removing === r.id ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <span className="text-body-sm">Remove {r.name}? Its countries pay the usual prices again at once.</span>
                  <button type="button" className={smallBtn} disabled={busy} onClick={() => void send('DELETE', `/${r.id}`, undefined, `${r.name} is removed. Its countries pay the usual prices.`).then(() => setRemoving(null))}>
                    Yes, remove
                  </button>
                  <button type="button" className={smallBtn} disabled={busy} onClick={() => setRemoving(null)}>
                    Keep it
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex gap-3">
                  <button type="button" className={smallBtn} disabled={busy || !!draft} aria-label={`Change ${r.name}`} onClick={() => edit(r)}>
                    Change
                  </button>
                  <button type="button" className={smallBtn} disabled={busy || !!draft} aria-label={`Remove ${r.name}`} onClick={() => { setNotice(null); setRemoving(r.id); }}>
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
