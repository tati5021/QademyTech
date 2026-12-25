'use client';

import { useRef, useState } from 'react';
import { formatInZone, SALE_KIND_LABEL, SALE_KINDS, sharePctProblem, splitSale, type InstructorShare, type RevenueShareSettings, type SaleKind } from '@qademy/shared';
import { input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';

const HELP: Record<SaleKind, string> = {
  STANDARD: 'Every sale that isn’t one of the two below.',
  INSTRUCTOR_COUPON: 'Bought with a coupon the instructor made.',
  AFFILIATE: 'Bought through an affiliate’s link. The affiliate’s commission comes out of Qademy’s part.',
};
/** "50" as 50; anything that is not a whole number as NaN, which sharePctProblem refuses. */
const toPct = (s: string) => (/^\d{1,3}$/.test(s.trim()) ? Number(s) : NaN);

/** The shares for all instructors, the shares agreed with single ones, and how the latest sales were split. */
export function RevenueShareEditor({ initial, timeZone, userId }: { initial: RevenueShareSettings; timeZone: string; userId: string }) {
  const [settings, setSettings] = useState(initial);
  const asText = (s: RevenueShareSettings) => Object.fromEntries(SALE_KINDS.map((k) => [k, String(s.rates[k])])) as Record<SaleKind, string>;
  const [rates, setRates] = useState(asText(initial));
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const send = async (path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      const next = await studioRequest<RevenueShareSettings>('PUT', `/admin/revenue-share${path}`, body);
      setSettings(next);
      if (!path) setRates(asText(next));
      setEditing(null);
      setNotice({ text: done });
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };

  const saveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const next = Object.fromEntries(SALE_KINDS.map((k) => [k, toPct(rates[k])])) as Record<SaleKind, number>;
    const problem = SALE_KINDS.map((k) => sharePctProblem(next[k])).find(Boolean);
    if (problem) return setNotice({ text: problem, error: true });
    void send('', next, 'Saved. The new shares apply to sales from now on.');
  };

  const standard = toPct(rates.STANDARD);
  const example = splitSale(118000, 18000, standard);
  return (
    <>
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      <form onSubmit={saveRates} noValidate className="max-w-3xl rounded-lg border border-border p-5">
        <h2 className="font-display text-h3">Instructors’ share</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {SALE_KINDS.map((k) => (
            <div key={k} className="flex flex-col">
              <label htmlFor={`rate-${k}`} className={label}>
                {SALE_KIND_LABEL[k]} (%)
              </label>
              <input id={`rate-${k}`} className={`${input} mt-1.5`} inputMode="numeric" maxLength={3} value={rates[k]} aria-describedby={`rate-${k}-help`} onChange={(e) => setRates({ ...rates, [k]: e.target.value })} />
              <p id={`rate-${k}-help`} className="mt-1 text-caption text-text-secondary">
                {HELP[k]}
              </p>
            </div>
          ))}
        </div>
        {!sharePctProblem(standard) && (
          <p className="mt-4 text-body-sm text-text-secondary">
            For example, a standard sale at {money(118000, 'INR')} with 18% GST: {money(18000, 'INR')} GST, {money(example.instructorShareMinor, 'INR')} to the instructor and{' '}
            {money(example.platformShareMinor, 'INR')} to Qademy, which pays the payment gateway’s fee out of its part.
          </p>
        )}
        <button type="submit" className={`${primaryBtn} mt-4`}>
          Save shares
        </button>
      </form>

      <h2 className="mt-10 font-display text-h3">Shares agreed with single instructors</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">Replaces the share of standard sales for that instructor, who is told by email.</p>
      {settings.instructors.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">There are no instructors yet.</p>
      ) : (
        <ul className="mt-4 max-w-3xl divide-y divide-border rounded-lg border border-border" aria-label="Instructors">
          {settings.instructors.map((u) => (
            <li key={u.id} className="p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block font-semibold break-words">{u.name}</span>
                  <span className="block text-caption break-all text-text-secondary">{u.email}</span>
                </span>
                <span className="text-body-sm">{u.ownPct === null ? `${settings.rates.STANDARD}% (standard)` : <b>{u.ownPct}% (agreed)</b>}</span>
                {u.id === userId ? (
                  <span className="text-caption text-text-secondary">Another admin sets your share</span>
                ) : u.acceptedTerms ? (
                  editing !== u.id && (
                    <button type="button" className={smallBtn} aria-label={`Change the share of ${u.name}`} onClick={() => (setNotice(null), setEditing(u.id))}>
                      Change
                    </button>
                  )
                ) : (
                  <span className="text-caption text-text-secondary">Instructor Terms not accepted yet</span>
                )}
              </div>
              {editing === u.id && (
                <OwnShare
                  instructor={u}
                  onCancel={() => setEditing(null)}
                  onProblem={(text) => setNotice({ text, error: true })}
                  onSave={(pct) => void send(`/instructors/${u.id}`, { pct }, pct === null ? `${u.name} has the standard share again.` : `${u.name} now gets ${pct}% of standard sales.`)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 font-display text-h3">Latest sales</h2>
      {settings.sales.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">No sales have been split yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Latest sales">
          <table className="w-full min-w-[56rem] text-left text-body-sm">
            <thead className="border-b border-border text-text-secondary">
              <tr>
                {['Paid', 'Course', 'Instructor', 'Share', 'Price', 'GST', 'To instructor', 'To affiliate', 'To Qademy'].map((h, i) => (
                  <th key={h} scope="col" className={`py-2 pr-4 font-semibold ${i > 2 ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {settings.sales.map((s) => (
                <tr key={s.id} className="border-b border-border align-top">
                  <td className="py-3 pr-4 text-text-secondary">
                    {formatInZone(s.paidAt, 'dateTime', timeZone)}
                    <span className="block text-caption">{s.receiptNumber}</span>
                  </td>
                  <td className="py-3 pr-4">{s.course}</td>
                  <td className="py-3 pr-4">{s.instructor ?? 'Qademy’s own course'}</td>
                  <td className="py-3 pr-4 text-right">
                    {s.sharePct}%{s.kind !== 'STANDARD' && <span className="block text-caption text-text-secondary">{SALE_KIND_LABEL[s.kind]}</span>}
                  </td>
                  {[s.priceMinor, s.taxMinor, s.instructorShareMinor, s.commissionMinor, s.platformShareMinor].map((m, i) => (
                    <td key={i} className="py-3 pr-4 text-right tabular-nums">
                      {money(m, s.currency)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** The form to agree a share with one instructor, or go back to the standard one. */
function OwnShare({ instructor, onSave, onCancel, onProblem }: { instructor: InstructorShare; onSave: (pct: number | null) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const [value, setValue] = useState(instructor.ownPct === null ? '' : String(instructor.ownPct));
  return (
    <form
      noValidate
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = sharePctProblem(toPct(value));
        if (problem) onProblem(problem);
        else onSave(toPct(value));
      }}
    >
      <div>
        <label htmlFor="own-share" className={label}>
          Share of {instructor.name} (%)
        </label>
        <input id="own-share" autoFocus className={`${input} mt-1.5 max-w-32`} inputMode="numeric" maxLength={3} value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      <button type="submit" className={primaryBtn}>
        Save
      </button>
      {instructor.ownPct !== null && (
        <button type="button" className={secondaryBtn} onClick={() => onSave(null)}>
          Use the standard share
        </button>
      )}
      <button type="button" className={secondaryBtn} onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
