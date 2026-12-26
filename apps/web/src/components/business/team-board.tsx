'use client';

import { useState } from 'react';
import { canTakeBack, formatInZone, SEAT_STATE_LABEL, seatCount, type BusinessView, type SeatState, type TeamMember } from '@qademy/shared';
import { hint, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { ApiError } from '@/lib/api';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { CompanyForm } from './company-form';
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');
const TONE: Record<SeatState, string> = {
  waiting: 'bg-amber-100 text-amber-900',
  'not-started': 'bg-bg-muted text-text',
  learning: 'bg-teal-50 text-teal-900',
  completed: 'bg-success-50 text-success-600',
  own: 'bg-bg-muted text-text',
};
type Method = 'POST' | 'DELETE';

/** The manager's team (FR-PAY-012): seats by course, inviting people, giving and taking back seats, and progress. */
export function TeamBoard({ initial, timeZone }: { initial: BusinessView; timeZone: string }) {
  const t = useT();
  const [view, setView] = useState(initial);
  const [people, setPeople] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [problems, setProblems] = useState<{ people?: string; courses?: string }>({});
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ id: string; what: 'give' | 'remove' } | null>(null);
  const [details, setDetails] = useState(false);
  const day = (iso: string) => dated(t, formatInZone(iso, 'longDate', timeZone));
  const { courses, members } = view;
  const free = courses.filter((c) => c.left > 0);

  const send = async (method: Method, path: string, body: unknown, done: string) => {
    setBusy(true);
    setNotice(null);
    setProblems({});
    try {
      setView(await studioRequest<BusinessView>(method, `/business/people${path}`, body));
      setNotice({ text: done });
      setOpen(null);
      return true;
    } catch (err) {
      setProblems((err instanceof ApiError && (err.body as { fields?: typeof problems }).fields) || {});
      setNotice({ text: t(messageOf(err)), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await send('POST', '', { people, slugs: chosen }, t('Invited. Each person gets an email with their own link.'))) {
      setPeople('');
      setChosen([]);
    }
  };
  const who = (m: TeamMember) => m.name ?? m.email ?? 'Someone';

  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm break-words md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>

      {courses.length > 0 && (
        <>
          <h2 className="mt-2 font-display text-h3">{t('Seats')}</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={t('Seats by course')}>
            <table className="w-full min-w-140 text-left text-body-sm">
              <thead className="bg-bg-subtle">
                <tr>
                  {['Course', 'Bought', 'Left to give', 'Started', 'Completed'].map((h, i) => (
                    <th key={h} scope="col" className={`px-4 py-3 ${i ? 'text-right' : ''}`}>
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.slug} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 font-semibold">
                      {c.title}
                    </th>
                    {[c.bought, c.left, c.started, c.completed].map((n, i) => (
                      <td key={i} className="px-4 py-3 text-right tabular-nums">
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mt-10 font-display text-h3">{t('Invite people')}</h2>
          {free.length === 0 ? (
            <p className="mt-2 text-body">{t('All your seats are given. Buy more, or take back ones nobody has used.')}</p>
          ) : (
            <form noValidate onSubmit={(e) => void invite(e)} className="mt-3 max-w-2xl">
              <label htmlFor="team-people" className={label}>
                {t('Their email addresses')}
              </label>
              <textarea id="team-people" rows={4} className={`${input} mt-1.5`} value={people} aria-invalid={!!problems.people} aria-describedby={`team-people-help${problems.people ? ' team-people-error' : ''}`} onChange={(e) => { setPeople(e.target.value); setProblems({ ...problems, people: undefined }); }} />
              <p id="team-people-help" className={hint}>
                {t('One per line, with a name if you like: Asha Rao <asha@example.com>')}
              </p>
              {problems.people && (
                <p id="team-people-error" className="mt-1 text-body-sm break-words text-danger-600">
                  {problems.people}
                </p>
              )}
              <fieldset className="mt-4" aria-describedby={problems.courses ? 'team-courses-error' : undefined}>
                <legend className={label}>{t('Courses for each of them')}</legend>
                {free.map((c) => (
                  <label key={c.slug} className="mt-2 flex items-start gap-2 text-body-sm">
                    <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={chosen.includes(c.slug)} onChange={(e) => setChosen(e.target.checked ? [...chosen, c.slug] : chosen.filter((x) => x !== c.slug))} />
                    <span>
                      {t('{title} ({left} left)', { title: c.title, left: seatCount(c.left) })}
                    </span>
                  </label>
                ))}
                {problems.courses && (
                  <p id="team-courses-error" className="mt-1 text-body-sm text-danger-600">
                    {problems.courses}
                  </p>
                )}
              </fieldset>
              <button type="submit" className={`${primaryBtn} mt-4`} disabled={busy}>
                {t('Send the invitations')}
              </button>
            </form>
          )}
        </>
      )}

      {members.length > 0 && (
        <>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-h3">{t('People ({members})', { members: members.length })}</h2>
            <a href={`${API_URL}/business/report`} className={secondaryBtn}>
              {t('Download progress (CSV)')}
            </a>
          </div>
          <ul className="mt-3 grid gap-4" aria-label={t('People')}>
            {members.map((m) => {
              const more = free.filter((c) => !m.seats.some((s) => s.slug === c.slug));
              return (
                <li key={m.id} className="rounded-lg border border-border p-5">
                  <h3 className="text-body font-semibold break-words">{who(m)}</h3>
                  <p className="text-body-sm break-all text-text-secondary">
                    {m.name && m.email && `${m.email}. `}
                    {m.joinedAt ? t('Joined on {joinedAt}', { joinedAt: day(m.joinedAt) }) : m.sentAt ? t('Invited on {sentAt}', { sentAt: day(m.sentAt) }) : t('The invitation isn’t sent yet')}
                  </p>
                  <ul className="mt-3 divide-y divide-border" aria-label={t('Courses of {m}', { m: who(m) })}>
                    {m.seats.map((s) => (
                      <li key={s.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-body-sm">
                        <span className="min-w-0 flex-1 basis-52 break-words">{s.title}</span>
                        <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${TONE[s.state]}`}>
                          {t(SEAT_STATE_LABEL[s.state])}
                          {s.state === 'learning' && ` ${s.progressPct}%`}
                          {s.completedAt && t(' on {completedAt}', { completedAt: day(s.completedAt) })}
                        </span>
                        {canTakeBack(s.state) && (
                          <button type="button" className={smallBtn} disabled={busy} aria-label={t('Take back {title} from {m}', { title: s.title, m: who(m) })} onClick={() => void send('DELETE', `/${m.id}/courses/${s.slug}`, undefined, `Taken back. The seat in ${s.title} is free again.`)}>
                            {t('Take back')}
                          </button>
                        )}
                      </li>
                    ))}
                    {m.seats.length === 0 && <li className="py-2 text-body-sm">{t('No courses at the moment.')}</li>}
                  </ul>

                  {open?.id === m.id && open.what === 'give' ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={t('Give {m} a course', { m: who(m) })}>
                      {more.map((c) => (
                        <button key={c.slug} type="button" className={smallBtn} disabled={busy} onClick={() => void send('POST', `/${m.id}/courses`, { slugs: [c.slug] }, `${who(m)} has a seat in ${c.title}.`)}>
                          {t('Give {title}', { title: c.title })}
                        </button>
                      ))}
                      <button type="button" className={smallBtn} onClick={() => setOpen(null)}>
                        {t('Cancel')}
                      </button>
                    </div>
                  ) : open?.id === m.id ? (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-body-sm">{t('Remove {m}?', { m: who(m) })}{' '}{m.joinedAt ? t('They keep the courses they have started, and you no longer see their progress. Seats not used are free again.') : t('The invitation stops working, and the seats are free again.')}</span>
                      <button type="button" className={smallBtn} disabled={busy} onClick={() => void send('DELETE', `/${m.id}`, undefined, `${who(m)} is removed.`)}>
                        {t('Yes, remove')}
                      </button>
                      <button type="button" className={smallBtn} disabled={busy} onClick={() => setOpen(null)}>
                        {t('Keep')}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {more.length > 0 && (
                        <button type="button" className={smallBtn} disabled={busy} aria-label={t('Give another course to {m}', { m: who(m) })} onClick={() => setOpen({ id: m.id, what: 'give' })}>
                          {t('Give another course')}
                        </button>
                      )}
                      {m.sendsLeft > 0 && (
                        <button type="button" className={smallBtn} disabled={busy} aria-label={t('Send again to {m}', { m: who(m) })} onClick={() => void send('POST', `/${m.id}/send`, {}, `Sent to ${m.email}. The link sent before no longer works.`)}>
                          {t('Send again')}
                        </button>
                      )}
                      <button type="button" className={smallBtn} disabled={busy} aria-label={t('Remove {m}', { m: who(m) })} onClick={() => setOpen({ id: m.id, what: 'remove' })}>
                        {t('Remove')}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <h2 className="mt-10 font-display text-h3">{t('Company details')}</h2>
      {details ? (
        <div className="max-w-xl">
          <CompanyForm company={view.company} onCancel={() => setDetails(false)} onSaved={(v) => { setView(v); setDetails(false); setNotice({ text: t('Saved. The next invoice uses these details.') }); }} />
        </div>
      ) : (
        <>
          <p className="mt-2 text-body break-words whitespace-pre-line">
            {[view.company!.name, view.company!.address, view.company!.gstin && `GSTIN ${view.company!.gstin}`].filter(Boolean).join('\n')}
          </p>
          <button type="button" className={`${secondaryBtn} mt-3`} onClick={() => setDetails(true)}>
            {t('Change the details')}
          </button>
        </>
      )}
    </>
  );
}
