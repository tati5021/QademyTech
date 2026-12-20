'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { priceTierProblem, tierLabel, type PriceTiersBoard } from '@qademy/shared';
import { input, label, primaryBtn, smallBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

/** "1,500" or "₹1500" as 150000 paise; anything else as NaN, which priceTierProblem refuses. */
const toMinor = (s: string) => {
  const t = s.replace(/[₹,\s]/g, '');
  return /^\d{1,7}$/.test(t) ? Number(t) * 100 : NaN;
};
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Admin › Price tiers (FR-INS-010): the prices instructors choose from, and the courses whose price is no longer one. */
export function PriceTiersEditor({ initial }: { initial: PriceTiersBoard }) {
  const [board, setBoard] = useState(initial);
  const [amount, setAmount] = useState('');
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const send = async (method: 'POST' | 'DELETE', path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      setBoard(await studioRequest<PriceTiersBoard>(method, `/admin/price-tiers${path}`, body));
      setNotice({ text: done });
      return true;
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
      return false;
    } finally {
      busy.current = false;
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = toMinor(amount);
    const problem = priceTierProblem(amountMinor, board.tiers.map((t) => t.amountMinor));
    if (problem) return setNotice({ text: problem, error: true });
    if (await send('POST', '', { amountMinor }, `${tierLabel(amountMinor)} is a tier now. Instructors can choose it at once.`)) setAmount('');
  };

  return (
    <>
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      <form onSubmit={add} noValidate className="flex max-w-3xl flex-wrap items-end gap-3 rounded-lg border border-border p-5">
        <div className="flex flex-col">
          <label htmlFor="tier-amount" className={label}>
            New tier (₹)
          </label>
          <input id="tier-amount" className={`${input} mt-1.5 max-w-40`} inputMode="numeric" maxLength={9} placeholder="1500" value={amount} aria-describedby="tier-amount-help" onChange={(e) => setAmount(e.target.value)} />
        </div>
        <button type="submit" className={primaryBtn}>
          Add tier
        </button>
        <p id="tier-amount-help" className="w-full text-caption text-text-secondary">
          Whole rupees from ₹100 to ₹1,00,000, GST included.
        </p>
      </form>

      <h2 className="mt-10 font-display text-h3">Tiers</h2>
      <ul className="mt-4 max-w-3xl divide-y divide-border rounded-lg border border-border" aria-label="Price tiers">
        {board.tiers.map((t) => (
          <li key={t.amountMinor} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <span className="min-w-24 font-semibold tabular-nums">{tierLabel(t.amountMinor)}</span>
            <span className="flex-1 text-body-sm text-text-secondary">
              {count(t.courses, 'published course')}
              {t.drafts > 0 && `, ${count(t.drafts, 'draft')}`}
            </span>
            {board.tiers.length > 1 && (
              <button
                type="button"
                className={smallBtn}
                aria-label={`Remove ${tierLabel(t.amountMinor)}`}
                onClick={() =>
                  void send(
                    'DELETE',
                    `/${t.amountMinor}`,
                    undefined,
                    t.courses || t.drafts ? `${tierLabel(t.amountMinor)} is no longer a tier. Courses at that price keep it until it is next changed.` : `${tierLabel(t.amountMinor)} is no longer a tier.`,
                  )
                }
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-h3">Courses not on a tier</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">They keep their price until their instructor next changes it, which must then be Free or a tier.</p>
      {board.offTier.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">Every paid course costs one of the tiers.</p>
      ) : (
        <ul className="mt-4 max-w-3xl divide-y divide-border rounded-lg border border-border" aria-label="Courses not on a tier">
          {board.offTier.map((c) => (
            <li key={c.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
              <Link href={`/courses/${c.slug}`} className="min-w-0 flex-1 basis-48 font-semibold break-words text-primary underline underline-offset-2">
                {c.title}
              </Link>
              <span className="text-body-sm text-text-secondary">{c.instructor}</span>
              <span className="font-semibold tabular-nums">{tierLabel(c.priceMinor)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
