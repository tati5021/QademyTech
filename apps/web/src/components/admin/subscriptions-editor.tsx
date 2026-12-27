'use client';

import { useRef, useState } from 'react';
import { monthLabel, subscriptionRulesProblems, type HouseCourse, type SubscriptionMonthRow, type SubscriptionRules, type SubscriptionsBoard } from '@qademy/shared';
import { input, label, primaryBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { messageOf, studioRequest } from '@/lib/studio-client';

/** "499" as 499; anything that is not a whole number as NaN, which the rules refuse. */
const whole = (s: string) => (/^\d{1,7}$/.test(s.trim().replace(/,/g, '')) ? Number(s.trim().replace(/,/g, '')) : NaN);
const box = 'size-5 accent-primary';
const cell = 'px-4 py-3 align-top';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;

export function SubscriptionsEditor({ initial }: { initial: SubscriptionsBoard }) {
  const [board, setBoard] = useState(initial);
  const [form, setForm] = useState({ open: initial.rules.open, monthly: String(initial.rules.monthlyMinor / 100), annual: String(initial.rules.annualMinor / 100), poolPct: String(initial.rules.poolPct) });
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const send = async (path: string, body: unknown, done: (board: SubscriptionsBoard) => string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      const next = await studioRequest<SubscriptionsBoard>('PUT', `/admin/subscriptions${path}`, body);
      setBoard(next);
      setNotice({ text: done(next) });
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const next: SubscriptionRules = { open: form.open, monthlyMinor: whole(form.monthly) * 100, annualMinor: whole(form.annual) * 100, poolPct: whole(form.poolPct) };
    const [problem] = subscriptionRulesProblems(next);
    if (problem) return setNotice({ text: problem, error: true });
    // Switched on isn't on sale: there has to be a course to open.
    const state = (b: SubscriptionsBoard) => (!b.rules.open ? 'Subscriptions are not on sale' : b.courses ? 'Subscriptions are on sale' : 'Subscriptions go on sale once a course is in');
    void send('', next, (b) => `Saved. ${state(b)}; the prices and share apply to payments from now on.`);
  };
  const setHouse = (c: HouseCourse, change: Partial<HouseCourse>) =>
    void send(`/courses/${encodeURIComponent(c.slug)}`, { inSubscription: c.inSubscription, inSales: c.inSales, ...change }, () => `Saved for ${c.title}.`);

  const fields = [
    { key: 'monthly', name: 'Monthly price (₹)', help: 'GST included, whole rupees.' },
    { key: 'annual', name: 'Annual price (₹)', help: 'At most twelve monthly payments.' },
    { key: 'poolPct', name: 'Instructors’ share (%)', help: 'Of the income after GST, split by learning.' },
  ] as const;
  const months: SubscriptionMonthRow[] = [board.current, ...board.months];
  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      <form onSubmit={save} noValidate className="max-w-3xl rounded-lg border border-border p-5">
        <h2 className="font-display text-h3">Settings</h2>
        {board.placeholder && (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-body-sm text-amber-900">These are placeholders. Set your own prices and share before you put subscriptions on sale.</p>
        )}
        {board.rules.open && board.courses === 0 && (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
            Learners can’t subscribe yet: no course is in the subscription. Tick “In the subscription” for{' '}
            <a href="#house-courses" className="underline underline-offset-2">
              Qademy’s own courses
            </a>{' '}
            below, or wait for an instructor to put one in.
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {fields.map((f) => (
            <div key={f.key} className="flex flex-col">
              <label htmlFor={`sub-${f.key}`} className={label}>
                {f.name}
              </label>
              <input
                id={`sub-${f.key}`}
                className={`${input} mt-1.5`}
                inputMode="numeric"
                maxLength={9}
                value={form[f.key]}
                aria-describedby={`sub-${f.key}-help`}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
              <p id={`sub-${f.key}-help`} className="mt-1 text-caption text-text-secondary">
                {f.help}
              </p>
            </div>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-2 text-body">
          <input type="checkbox" className={box} checked={form.open} onChange={(e) => setForm({ ...form, open: e.target.checked })} />
          Subscriptions are on sale
        </label>
        <p className="mt-1 text-caption text-text-secondary">
          Learners can subscribe while this is on and at least one course is in the subscription. Turning it off never closes a subscription already paid for, and doesn’t stop automatic renewals. Those also keep the price each learner agreed to.
        </p>
        <button type="submit" className={`${primaryBtn} mt-4`}>
          Save settings
        </button>
      </form>

      <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { name: 'Monthly subscribers', value: board.active.MONTHLY },
          { name: 'Annual subscribers', value: board.active.ANNUAL },
          { name: 'Renewing automatically', value: board.renewing },
          { name: 'Cancelled, still running', value: board.cancelled },
          { name: 'Courses in the subscription', value: board.courses },
        ].map(({ name, value }) => (
          <div key={name} className="flex flex-col rounded-lg border border-border p-5">
            <dt className="text-label text-text-secondary">{name}</dt>
            <dd className="mt-1 font-display text-h2 tabular-nums">{value.toLocaleString('en-IN')}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 font-display text-h3">Income by month</h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">
        A payment counts towards the months it covers. When nobody learned in a month, its instructors’ share is handed on to the next.
      </p>
      <div className="mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Income by month">
        <table className="w-full min-w-[60rem] text-left text-body-sm">
          <thead className="bg-bg-subtle text-label text-text-secondary">
            <tr>
              {['Month', 'Income after GST', 'Instructors’ share', 'From earlier months', 'Learning days', 'To instructors', 'Qademy’s courses', 'Handed on'].map((h, i) => (
                <th key={h} scope="col" className={`px-4 py-3 ${i ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-t border-border">
                <td className={`${cell} whitespace-nowrap`}>
                  {monthLabel(m.month)}
                  {!m.settledAt && <span className="text-text-secondary"> (so far)</span>}
                </td>
                <td className={num}>{money(m.incomeMinor, board.currency)}</td>
                <td className={num}>{money(m.poolMinor, board.currency)}</td>
                <td className={num}>{money(m.carriedInMinor, board.currency)}</td>
                <td className={num}>{m.learningDays.toLocaleString('en-IN')}</td>
                <td className={num}>{money(m.instructorsMinor, board.currency)}</td>
                <td className={num}>{money(m.houseMinor, board.currency)}</td>
                <td className={num}>{money(m.carriedOutMinor, board.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="house-courses" className="mt-10 scroll-mt-32 font-display text-h3">
        Qademy’s own courses
      </h2>
      <p className="mt-1 max-w-3xl text-body-sm text-text-secondary">Instructors choose for their courses; you choose for Qademy’s. Their part of the instructors’ share stays with Qademy.</p>
      {board.house.length === 0 ? (
        <p className="mt-4 text-body text-text-secondary">Qademy has no published, paid courses of its own.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border" aria-label="Qademy’s own courses">
          {board.house.map((c) => (
            <li key={c.slug} className="grid gap-2 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center">
              <span className="min-w-0 break-words">{c.title}</span>
              <span className="flex flex-wrap gap-x-6 gap-y-2 text-body-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" className={box} checked={c.inSubscription} aria-label={`${c.title}: in the subscription`} onChange={(e) => setHouse(c, { inSubscription: e.target.checked })} />
                  In the subscription
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" className={box} checked={c.inSales} aria-label={`${c.title}: in sales`} onChange={(e) => setHouse(c, { inSales: e.target.checked })} />
                  In sales
                </label>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
