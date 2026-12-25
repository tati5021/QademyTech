'use client';

import { useRef, useState } from 'react';
import { AFFILIATE_LIMITS, affiliateProgramProblems, basisPointsOf, formatInZone, suspendReasonProblem, type AdminAffiliate, type AffiliatesBoard } from '@qademy/shared';
import { Field, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';

const whole = (s: string) => (/^\d{1,3}$/.test(s.trim()) ? Number(s) : NaN);
const cell = 'px-4 py-3 align-top';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;

/** Admin › Affiliates (FR-PAY-011). Every change replies with the whole board, so the screen never drifts. */
export function AffiliatesBoardView({ initial, timeZone, userId }: { initial: AffiliatesBoard; timeZone: string; userId: string }) {
  const [board, setBoard] = useState(initial);
  const asText = (p: AffiliatesBoard['program']) => ({ pct: String(p.commissionPct), days: String(p.windowDays), tds: String(p.tdsBasisPoints / 100) });
  const [rules, setRules] = useState(asText(initial.program));
  const [suspending, setSuspending] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const send = async (path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      const next = await studioRequest<AffiliatesBoard>('PUT', `/admin/affiliates${path}`, body);
      setBoard(next);
      if (path === '/settings') setRules(asText(next.program));
      setSuspending(null);
      setNotice({ text: done });
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { commissionPct: whole(rules.pct), windowDays: whole(rules.days), tdsBasisPoints: basisPointsOf(rules.tds) };
    const [problem] = affiliateProgramProblems(next);
    if (problem) return setNotice({ text: problem, error: true });
    void send('/settings', next, 'Saved. The new rules apply from now on.');
  };

  return (
    <>
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      <dl className="grid gap-4 sm:grid-cols-3">
        {[
          { name: 'Affiliates', value: board.totals.affiliates.toLocaleString('en-IN'), help: 'Joined so far' },
          { name: 'Sold through links', value: money(board.totals.salesMinor, 'INR'), help: `${board.totals.sales.toLocaleString('en-IN')} ${board.totals.sales === 1 ? 'course' : 'courses'}, GST included` },
          { name: 'Commission earned', value: money(board.totals.commissionMinor, 'INR'), help: 'By all affiliates, before TDS' },
        ].map(({ name, value, help }) => (
          <div key={name} className="flex flex-col rounded-lg border border-border p-4">
            <dt className="text-label text-text-secondary">{name}</dt>
            <dd className="mt-1 font-display text-h3 tabular-nums">{value}</dd>
            <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
          </div>
        ))}
      </dl>

      <form onSubmit={save} noValidate className="mt-8 max-w-3xl rounded-lg border border-border p-5">
        <h2 className="font-display text-h3">The program’s rules</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field id="aff-pct" title="Commission (%)" help="Of the price without GST, for sales from now on.">
            <input id="aff-pct" className={input} inputMode="numeric" maxLength={3} value={rules.pct} onChange={(e) => setRules({ ...rules, pct: e.target.value })} />
          </Field>
          <Field id="aff-days" title="A link counts for (days)" help="From when someone follows it.">
            <input id="aff-days" className={input} inputMode="numeric" maxLength={3} value={rules.days} onChange={(e) => setRules({ ...rules, days: e.target.value })} />
          </Field>
          <Field id="aff-tds" title="TDS on commission (%)" help="Course earnings have their own rate, under Payouts.">
            <input id="aff-tds" className={input} inputMode="decimal" maxLength={5} value={rules.tds} onChange={(e) => setRules({ ...rules, tds: e.target.value })} />
          </Field>
        </div>
        <button type="submit" className={`${primaryBtn} mt-4`}>
          Save rules
        </button>
      </form>

      <h2 className="mt-10 font-display text-h3">Who joined</h2>
      {board.affiliates.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">Nobody has joined yet. People join from the Affiliate program link at the bottom of every page.</p>
      ) : (
        <>
          {board.totals.affiliates > board.affiliates.length && <p className="mt-1 text-body-sm text-text-secondary">The newest {AFFILIATE_LIMITS.listed} are listed.</p>}
          <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Affiliates">
            <table className="w-full min-w-[60rem] text-left text-body-sm">
              <thead className="bg-bg-subtle text-label text-text-secondary">
                <tr>
                  {['Affiliate', 'Joined', 'Clicks (30 days)', 'Courses sold', 'Sales', 'Commission', 'Links'].map((h, i) => (
                    <th key={h} scope="col" className={`${cell} ${i > 1 && i < 6 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.affiliates.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className={cell}>
                      <span className="block font-semibold break-words">{a.name}</span>
                      <span className="block text-caption break-all text-text-secondary">{a.email}</span>
                      <span className="block font-mono text-caption text-text-secondary">/r/{a.code}</span>
                    </td>
                    <td className={`${cell} whitespace-nowrap`}>{formatInZone(a.joinedAt, 'date', timeZone)}</td>
                    <td className={num}>{a.clicks.toLocaleString('en-IN')}</td>
                    <td className={num}>{a.sales.toLocaleString('en-IN')}</td>
                    <td className={num}>{money(a.salesMinor, 'INR')}</td>
                    <td className={`${num} font-semibold`}>{money(a.commissionMinor, 'INR')}</td>
                    <td className={`${cell} min-w-64`}>
                      {a.suspended && (
                        <p className="mb-2 break-words">
                          <b className="text-danger-600">Suspended</b> {formatInZone(a.suspended.at, 'date', timeZone)}: {a.suspended.reason}
                        </p>
                      )}
                      {a.id === userId ? (
                        <span className="text-caption text-text-secondary">Another admin decides on yours</span>
                      ) : a.suspended ? (
                        <button type="button" className={smallBtn} aria-label={`Allow again the links of ${a.name}`} onClick={() => void send(`/${a.id}/suspended`, { suspended: false }, `The links of ${a.name} count again. They were told by email.`)}>
                          Allow again
                        </button>
                      ) : suspending === a.id ? (
                        <SuspendForm affiliate={a} onCancel={() => setSuspending(null)} onProblem={(text) => setNotice({ text, error: true })} onSave={(reason) => void send(`/${a.id}/suspended`, { suspended: true, reason }, `The links of ${a.name} are suspended. They were told by email.`)} />
                      ) : (
                        <button type="button" className={smallBtn} aria-label={`Suspend the links of ${a.name}`} onClick={() => (setNotice(null), setSuspending(a.id))}>
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function SuspendForm({ affiliate, onSave, onCancel, onProblem }: { affiliate: AdminAffiliate; onSave: (reason: string) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const problem = suspendReasonProblem(reason);
        if (problem) onProblem(problem);
        else onSave(reason);
      }}
    >
      <label htmlFor="suspend-why" className={label}>
        Why suspend the links of {affiliate.name}?
      </label>
      <textarea id="suspend-why" autoFocus rows={3} maxLength={AFFILIATE_LIMITS.reasonMax} className={`${input} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="mt-1 text-caption text-text-secondary">They are told the reason. What they earned stays theirs.</p>
      <div className="mt-2 flex gap-2">
        <button type="submit" className={primaryBtn}>
          Suspend
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
