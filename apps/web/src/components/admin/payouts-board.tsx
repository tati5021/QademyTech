'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  basisPointsOf,
  DOCUMENT_TIME_ZONE,
  formatInZone,
  holdReasonProblem,
  monthLabel,
  PAYOUT_SKIP_LABEL,
  PAYOUT_STATUS_LABEL,
  payoutRulesProblems,
  tdsRateLabel,
  type AdminPayout,
  type InstructorBalance,
  type PayoutRunSummary,
  type PayoutsBoard,
  type PayoutStatus,
} from '@qademy/shared';
import { dangerBtn, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { messageOf, problemsOf, studioRequest } from '@/lib/studio-client';

const STATUS_CLASS: Record<PayoutStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  ON_HOLD: 'bg-bg-muted text-text',
  PAID: 'bg-success-50 text-success-600',
  FAILED: 'bg-danger-50 text-danger-600',
};
/** Finance sees the provider's view: "Being sent" rather than the instructor's "Being processed". */
const ADMIN_STATUS: Record<PayoutStatus, string> = { PENDING: 'Being sent', ON_HOLD: 'On hold', PAID: 'Paid', FAILED: 'Failed' };
const NEXT_LABEL: Record<InstructorBalance['next'], string> = { pay: 'Paid in the next run', hold: 'Made on hold (payouts held)', ...PAYOUT_SKIP_LABEL };
const cell = 'px-3 py-3 align-top';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;
const date = (iso: string) => formatInZone(iso, 'date', DOCUMENT_TIME_ZONE);
/** "1,000" or "1000.50" typed as rupees, in paise; NaN otherwise. */
const paiseOf = (text: string) => (/^\d{1,8}(\.\d{1,2})?$/.test(text.replace(/,/g, '').trim()) ? Math.round(Number(text.replace(/,/g, '').trim()) * 100) : NaN);

function Table({ name, heads, children, wide = '60rem' }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode; wide?: string }) {
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={name}>
      <table className="w-full text-left text-body-sm" style={{ minWidth: wide }}>
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {h.text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** A reason to hold, asked in place. */
function HoldForm({ what, onHold, onCancel }: { what: string; onHold: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="mt-2 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const p = holdReasonProblem(reason);
        setProblem(p);
        if (!p) onHold(reason.trim());
      }}
    >
      <label htmlFor="hold-reason" className={label}>
        Why hold {what}?
      </label>
      <textarea id="hold-reason" autoFocus rows={2} maxLength={500} className={input} value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby="hold-reason-help" />
      <p id="hold-reason-help" className={`text-caption ${problem ? 'text-danger-600' : 'text-text-secondary'}`}>
        {problem ?? 'For finance and the audit log; the instructor is told only that it is on hold.'}
      </p>
      <div className="flex gap-2">
        <button type="submit" className={dangerBtn}>
          Hold
        </button>
        <button type="button" className={secondaryBtn} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const runLine = (s: PayoutRunSummary | null) =>
  s ? `${s.paid} paid, ${s.sending} being sent, ${s.held} on hold, ${s.failed} failed, ${s.skipped.length} not paid · ${money(s.totalMinor, 'INR')} (TDS ${money(s.tdsMinor, 'INR')})` : 'Still running';

/** Admin › Payouts (FR-INS-020, FR-ADM-006). */
export function PayoutsBoardView({ initial, userId, timeZone }: { initial: PayoutsBoard; userId: string; timeZone: string }) {
  const router = useRouter();
  const [board, setBoard] = useState(initial);
  useEffect(() => setBoard(initial), [initial]);
  const [rules, setRules] = useState({
    minimum: String(initial.rules.minimumMinor / 100),
    tds: String(initial.rules.tdsBasisPoints / 100),
    day: String(initial.rules.payoutDay),
  });
  const [holding, setHolding] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const act = async (method: 'POST' | 'PUT', path: string, body: unknown, done: (b: PayoutsBoard) => string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      const reply = await studioRequest<PayoutsBoard | { board: PayoutsBoard; summary: PayoutRunSummary }>(method, `/admin/payouts${path}`, body);
      const next = 'board' in reply ? reply.board : reply;
      setBoard(next);
      setHolding(null);
      setNotice({ text: 'summary' in reply ? `Run for ${monthLabel(reply.summary.month)} done: ${runLine(reply.summary)}.` : done(next) });
      router.refresh();
    } catch (err) {
      const problems = problemsOf(err);
      setNotice({ text: problems.length ? problems.join(' ') : messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };

  const saveRules = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { minimumMinor: paiseOf(rules.minimum), tdsBasisPoints: basisPointsOf(rules.tds), payoutDay: /^\d{1,2}$/.test(rules.day.trim()) ? Number(rules.day) : NaN };
    const problems = payoutRulesProblems(next);
    if (problems.length) return setNotice({ text: problems.join(' '), error: true });
    void act('PUT', '/settings', next, () => 'Saved. The new rules apply to payouts made from now on.');
  };

  const { nextRun, rules: current } = board;
  const ran = board.runs.some((r) => r.month === nextRun.month);
  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { name: 'Owed to instructors and affiliates', value: board.totals.owedMinor, help: 'Earned and not paid out yet' },
          { name: 'Being sent', value: board.totals.processingMinor, help: 'Sent to the bank, not confirmed yet' },
          { name: 'On hold', value: board.totals.heldMinor, help: 'Waiting for finance to release them' },
          { name: 'Paid out', value: board.totals.paidMinor, help: `Of which TDS withheld: ${money(board.totals.tdsMinor, board.currency)}` },
        ].map(({ name, value, help }) => (
          <div key={name} className="flex flex-col rounded-lg border border-border p-5">
            <dt className="text-label text-text-secondary">{name}</dt>
            <dd className="mt-1 font-display text-h2 tabular-nums">{money(value, board.currency)}</dd>
            <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="next-run" className="rounded-lg border border-primary bg-bg-subtle p-5">
          <h2 id="next-run" className="font-display text-h3">
            Next payout run
          </h2>
          <p className="mt-2 text-body">
            Pays earnings up to <b>{date(new Date(new Date(nextRun.cutoff).getTime() - 1000).toISOString())}</b> ({monthLabel(nextRun.month)}) on <b>{date(`${nextRun.on}T06:00:00Z`)}</b>,{' '}
            {board.automatic ? 'by itself.' : 'when a finance admin starts it: the automatic run is off (PAYOUTS_AUTO_RUN).'}
          </p>
          <p className="mt-1 text-body-sm text-text-secondary">
            Each instructor owed at least {money(current.minimumMinor, board.currency)} with payout details and verified identity and tax details is paid, less {tdsRateLabel(current.tdsBasisPoints)} TDS.
          </p>
          {!board.provider && (
            <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
              No payout provider is set up (PAYOUTS_PROVIDER), so payouts are made but not sent until one is.
            </p>
          )}
          {!ran && (
            <button type="button" className={`${primaryBtn} mt-4`} onClick={() => void act('POST', '/runs', { month: nextRun.month }, () => '')}>
              Run payouts for {monthLabel(nextRun.month)} now
            </button>
          )}
        </section>

        <form onSubmit={saveRules} noValidate className="rounded-lg border border-border p-5" aria-labelledby="payout-rules">
          <h2 id="payout-rules" className="font-display text-h3">
            Payout rules
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {(
              [
                ['minimum', 'Minimum payout (₹)', 'Smaller balances wait for the next month.'],
                ['tds', 'TDS (%)', 'Withheld from each payout against the PAN.'],
                ['day', 'Payout day', 'Day of the month, 1 to 28, India time.'],
              ] as const
            ).map(([k, name, help]) => (
              <div key={k} className="flex flex-col">
                <label htmlFor={`rule-${k}`} className={label}>
                  {name}
                </label>
                <input id={`rule-${k}`} className={`${input} mt-1.5`} inputMode="decimal" value={rules[k]} aria-describedby={`rule-${k}-help`} onChange={(e) => setRules({ ...rules, [k]: e.target.value })} />
                <p id={`rule-${k}-help`} className="mt-1 text-caption text-text-secondary">
                  {help}
                </p>
              </div>
            ))}
          </div>
          <button type="submit" className={`${secondaryBtn} mt-4`}>
            Save rules
          </button>
        </form>
      </div>

      <h2 className="mt-10 font-display text-h3">Instructors</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">Everyone who earned or was paid, affiliates too. Holding an instructor’s payouts holds any not yet sent, and makes the next ones on hold until you release them.</p>
      {board.instructors.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">No instructor has earned anything yet.</p>
      ) : (
        <Table name="Instructors" heads={[{ text: 'Instructor' }, { text: 'Owed now', right: true }, { text: 'Next run pays', right: true }, { text: 'Next run' }, { text: 'Actions' }]}>
          {board.instructors.map((i) => {
            const own = i.id === userId;
            const canPay = !own && i.pendingMinor - i.processingMinor > 0 && !!i.payoutLabel && i.verified && !i.held;
            return (
              <tr key={i.id} className="border-t border-border">
                <td className={cell}>
                  <span className="block font-semibold break-words">{i.name}</span>
                  <span className="block text-caption break-all text-text-secondary">{i.email}</span>
                  <span className="block text-caption text-text-secondary">{i.payoutLabel ?? 'No payout details'}</span>
                </td>
                <td className={num}>
                  {money(i.pendingMinor, board.currency)}
                  {i.processingMinor > 0 && <span className="block text-caption text-text-secondary">{money(i.processingMinor, board.currency)} being sent or on hold</span>}
                </td>
                <td className={num}>{money(Math.max(0, i.payableMinor), board.currency)}</td>
                <td className={cell}>
                  {NEXT_LABEL[i.next]}
                  {i.held && <span className="mt-0.5 block text-caption text-text-secondary">Held since {formatInZone(i.held.at, 'date', timeZone)}: “{i.held.reason}”</span>}
                </td>
                <td className={cell}>
                  {own ? (
                    <span className="text-caption text-text-secondary">Another admin handles your payouts</span>
                  ) : holding === `i:${i.id}` ? (
                    <HoldForm what={`the payouts of ${i.name}`} onCancel={() => setHolding(null)} onHold={(reason) => void act('PUT', `/instructors/${i.id}/hold`, { held: true, reason }, () => `The payouts of ${i.name} are on hold.`)} />
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {i.held ? (
                        <button type="button" className={smallBtn} onClick={() => void act('PUT', `/instructors/${i.id}/hold`, { held: false }, () => `The payouts of ${i.name} are released; any on hold were sent.`)}>
                          Release payouts
                        </button>
                      ) : (
                        <button type="button" className={smallBtn} aria-label={`Hold payouts of ${i.name}`} onClick={() => (setNotice(null), setHolding(`i:${i.id}`))}>
                          Hold payouts
                        </button>
                      )}
                      {canPay && (
                        <button type="button" className={smallBtn} aria-label={`Pay now: ${i.name}`} onClick={() => void act('POST', `/instructors/${i.id}/pay`, {}, () => `${i.name} was paid what they are owed.`)}>
                          Pay now
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}

      <h2 id="payouts" className="mt-10 scroll-mt-24 font-display text-h3">
        Payouts
      </h2>
      <nav aria-label="Show payouts" className="mt-3 flex flex-wrap gap-2 text-body-sm">
        {[null, 'ON_HOLD', 'PENDING', 'FAILED', 'PAID'].map((s) => {
          const on = board.payouts.status === s;
          return (
            <Link key={s ?? 'all'} href={s ? `/admin/payouts?status=${s}#payouts` : '/admin/payouts#payouts'} aria-current={on ? 'page' : undefined} className={`${smallBtn} ${on ? 'border-primary font-semibold text-primary' : ''}`}>
              {s ? ADMIN_STATUS[s as PayoutStatus] : 'All'}
            </Link>
          );
        })}
      </nav>
      {board.payouts.total === 0 ? (
        <p className="mt-4 text-body text-text-secondary">{board.payouts.status ? 'No payouts like that.' : 'No payouts yet.'}</p>
      ) : (
        <>
          <Table
            name="Payouts"
            wide="68rem"
            heads={[{ text: 'Made' }, { text: 'Instructor' }, { text: 'For sales' }, { text: 'Amount', right: true }, { text: 'TDS', right: true }, { text: 'Sent', right: true }, { text: 'Status' }, { text: 'Actions' }]}
          >
            {board.payouts.items.map((p) => (
              <PayoutRow key={p.id} p={p} own={p.instructor.id === userId} holding={holding === `p:${p.id}`} timeZone={timeZone} onHolding={() => (setNotice(null), setHolding(`p:${p.id}`))} onCancel={() => setHolding(null)} act={act} />
            ))}
          </Table>
          {board.payouts.pages > 1 && (
            <nav aria-label="Pages of payouts" className="mt-4 flex items-center gap-4 text-body-sm">
              {board.payouts.page > 1 && (
                <Link href={`/admin/payouts?${new URLSearchParams({ ...(board.payouts.status ? { status: board.payouts.status } : {}), page: String(board.payouts.page - 1) })}#payouts`} className={secondaryBtn}>
                  Newer
                </Link>
              )}
              <span className="text-text-secondary">
                Page {board.payouts.page} of {board.payouts.pages}
              </span>
              {board.payouts.page < board.payouts.pages && (
                <Link href={`/admin/payouts?${new URLSearchParams({ ...(board.payouts.status ? { status: board.payouts.status } : {}), page: String(board.payouts.page + 1) })}#payouts`} className={secondaryBtn}>
                  Older
                </Link>
              )}
            </nav>
          )}
        </>
      )}

      <h2 className="mt-10 font-display text-h3">Payout runs</h2>
      {board.runs.length === 0 ? (
        <p className="mt-2 text-body text-text-secondary">No runs yet.</p>
      ) : (
        <ol className="mt-4 divide-y divide-border rounded-lg border border-border" aria-label="Payout runs">
          {board.runs.map((r) => (
            <li key={r.month}>
              <details>
                <summary className="cursor-pointer px-4 py-3 text-body-sm hover:bg-bg-subtle">
                  <b>{monthLabel(r.month)}</b> · {formatInZone(r.startedAt, 'dateTime', timeZone)} by {r.startedBy ?? 'the schedule'} · {runLine(r.summary)}
                </summary>
                {r.summary && r.summary.skipped.length > 0 && (
                  <ul className="bg-bg-subtle px-4 pb-3 text-caption">
                    {r.summary.skipped.map((s) => (
                      <li key={s.instructorId}>
                        {s.name}: {money(s.payableMinor, 'INR')} not paid, {PAYOUT_SKIP_LABEL[s.why].toLowerCase()}
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function PayoutRow({
  p,
  own,
  holding,
  timeZone,
  onHolding,
  onCancel,
  act,
}: {
  p: AdminPayout;
  own: boolean;
  holding: boolean;
  timeZone: string;
  onHolding: () => void;
  onCancel: () => void;
  act: (method: 'POST' | 'PUT', path: string, body: unknown, done: (b: PayoutsBoard) => string) => Promise<void>;
}) {
  const who = p.instructor.name;
  return (
    <tr className="border-t border-border">
      <td className={`${cell} whitespace-nowrap`}>
        {formatInZone(p.createdAt, 'date', timeZone)}
        <span className="block text-caption text-text-secondary">{p.runMonth ? `Run for ${monthLabel(p.runMonth)}` : 'Paid on its own'}</span>
      </td>
      <td className={cell}>
        <span className="block break-words">{who}</span>
        <span className="block text-caption text-text-secondary">{p.destination ?? '—'}</span>
      </td>
      <td className={`${cell} whitespace-nowrap`}>
        {date(p.periodStart)} to {date(p.periodEnd)}
      </td>
      <td className={num}>
        {money(p.amountMinor, 'INR')}
        {p.commissionMinor > 0 && <span className="block text-caption text-text-secondary">{money(p.commissionMinor, 'INR')} commission</span>}
      </td>
      <td className={num}>{money(p.tdsMinor, 'INR')}</td>
      <td className={`${num} font-semibold`}>{money(p.netMinor, 'INR')}</td>
      <td className={cell}>
        <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${STATUS_CLASS[p.status]}`}>{p.status === 'PENDING' && !p.sentAt ? 'Not sent yet' : ADMIN_STATUS[p.status]}</span>
        {p.paidAt && <span className="mt-1 block text-caption text-text-secondary">{formatInZone(p.paidAt, 'dateTime', timeZone)}</span>}
        {p.failureReason && <span className="mt-1 block text-caption text-danger-600">{p.failureReason}</span>}
        {p.hold && <span className="mt-1 block text-caption text-text-secondary">{p.status === 'ON_HOLD' ? 'Held' : 'Was held'}: “{p.hold.reason}”</span>}
      </td>
      <td className={cell}>
        {own ? (
          <span className="text-caption text-text-secondary">Yours</span>
        ) : holding ? (
          <HoldForm what={`this payout to ${who}`} onCancel={onCancel} onHold={(reason) => void act('POST', `/${p.id}/hold`, { reason }, () => `The payout to ${who} is on hold.`)} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {p.canHold && (
              <button type="button" className={smallBtn} aria-label={`Hold the payout to ${who}`} onClick={onHolding}>
                Hold
              </button>
            )}
            {p.canRelease && (
              <button type="button" className={smallBtn} aria-label={`${p.status === 'ON_HOLD' ? 'Release' : 'Send'} the payout to ${who}`} onClick={() =>
                  void act('POST', `/${p.id}/release`, {}, (b) => {
                    const now = b.payouts.items.find((x) => x.id === p.id);
                    if (now?.status === 'FAILED') return `The payout to ${who} was sent, and the bank refused it: ${now.failureReason ?? ''}`;
                    return now?.status === 'PAID' ? `The payout to ${who} was paid.` : `The payout to ${who} was sent.`;
                  })
                }
              >
                {p.status === 'ON_HOLD' ? 'Release' : 'Send'}
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
