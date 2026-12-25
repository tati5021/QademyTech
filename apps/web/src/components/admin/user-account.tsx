'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatInZone, type AdminUserDetail } from '@qademy/shared';
import { useTimeZone } from '@/components/time-zone';
import { UserActions } from './user-actions';
import { UserEdit } from './user-edit';
import { StatusPill } from './user-status';

const money = (minor: number, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minor / 100);

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-caption uppercase tracking-wide text-text-secondary">{term}</dt>
      <dd className="mt-0.5 text-body-sm">{children}</dd>
    </div>
  );
}

/** One account in Admin › Users: details, learning and purchases, courses taught, actions and history. */
export function UserAccount({ initial }: { initial: AdminUserDetail }) {
  const [u, setU] = useState(initial);
  const timeZone = useTimeZone();
  const when = (iso: string | null) => (iso ? formatInZone(iso, 'dateTime', timeZone) : 'Never');
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-h1">{u.name}</h1>
        <StatusPill status={u.status} />
      </div>
      <p className="mt-1 break-all text-body text-text-secondary">{u.email}</p>
      {u.status === 'suspended' && (
        <p className="mt-4 rounded-md bg-amber-100 px-4 py-3 text-body-sm text-amber-900">
          Suspended {when(u.suspendedAt)}
          {u.suspendReason ? `: ${u.suspendReason}` : '.'}
        </p>
      )}

      <dl className="mt-6 grid gap-x-8 gap-y-4 rounded-lg border border-border p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact term="Account id">
          <code className="text-caption">{u.id}</code>
        </Fact>
        <Fact term="Roles">{u.roles.join(', ') || '—'}</Fact>
        <Fact term="Joined">{when(u.createdAt)}</Fact>
        <Fact term="Email">{u.status === 'deleted' ? '—' : u.emailVerified ? 'Verified' : 'Not verified'}</Fact>
        <Fact term="Signs in with">{u.signIns.join(', ') || '—'}</Fact>
        <Fact term="Two-step sign-in">{u.twoStepOn ? 'On' : 'Off'}</Fact>
        <Fact term="Last log-in">{when(u.lastSignInAt)}</Fact>
        <Fact term="Signed in on">{`${u.activeSessions} device${u.activeSessions === 1 ? '' : 's'}`}</Fact>
        <Fact term="Country">{u.country ?? '—'}</Fact>
        <Fact term="Courses enrolled">{u.enrollments}</Fact>
        <Fact term="Certificates">{u.certificates}</Fact>
        <Fact term="Orders">{`${u.orders} (${u.paidOrders} paid)`}</Fact>
        <Fact term="Paid in all">{u.paid.length ? u.paid.map((p) => money(p.totalMinor, p.currency)).join(', ') : '—'}</Fact>
      </dl>

      {(u.coursesTaught.length > 0 || u.drafts > 0 || u.teaching || u.instructor) && (
        <div className="mt-6 rounded-lg border border-border p-5">
          <h2 className="font-display text-h4">Teaching</h2>
          {u.coursesTaught.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-body-sm">
              {u.coursesTaught.map((c) => (
                <li key={c.slug}>
                  <Link href={`/courses/${c.slug}`} className="text-primary hover:underline">
                    {c.title}
                  </Link>{' '}
                  <span className="text-text-secondary">({c.status.toLowerCase()})</span>
                </li>
              ))}
            </ul>
          )}
          {u.drafts > 0 && <p className="mt-2 text-body-sm text-text-secondary">{`${u.drafts} unpublished draft${u.drafts === 1 ? '' : 's'} in the course builder.`}</p>}
          {u.teaching ? (
            <p className="mt-2 text-body-sm text-text-secondary">
              {u.teaching.termsAcceptedAt ? `Accepted the Instructor Terms${u.teaching.termsVersion ? ` (version ${u.teaching.termsVersion})` : ''} on ${when(u.teaching.termsAcceptedAt)}. ` : 'Has not accepted the Instructor Terms. '}
              {u.teaching.payoutLabel ? `Payouts to ${u.teaching.payoutLabel}, given ${when((u.teaching.payoutUpdatedAt ?? u.teaching.termsAcceptedAt)!)}. ` : 'No payout details yet. '}
              {u.teaching.verifiedAt
                ? `Identity and tax details checked ${when(u.teaching.verifiedAt)} (PAN ${u.teaching.verification?.pan ?? 'not kept'}).`
                : u.teaching.verification?.status === 'IN_REVIEW'
                  ? `Identity and tax details (PAN ${u.teaching.verification.pan}) waiting for a finance admin since ${when(u.teaching.verification.submittedAt)}.`
                  : u.teaching.verification?.status === 'REJECTED'
                    ? `Identity and tax details (PAN ${u.teaching.verification.pan}) sent back; waiting for the instructor.`
                    : 'Identity and tax details not given yet.'}
            </p>
          ) : (
            u.instructor && <p className="mt-2 text-body-sm text-text-secondary">Has not accepted the Instructor Terms or given payout details yet.</p>
          )}
        </div>
      )}

      <UserEdit user={u} onChange={setU} />
      <UserActions user={u} onChange={setU} />

      <div className="mt-6">
        <h2 className="font-display text-h4">History</h2>
        {u.history.length === 0 ? (
          <p className="mt-2 text-body-sm text-text-secondary">No admin actions on this account yet.</p>
        ) : (
          <ol className="mt-2 divide-y divide-border rounded-lg border border-border">
            {u.history.map((h, i) => (
              <li key={i} className="px-4 py-3 text-body-sm">
                <b>{h.label}</b> by {h.by} · <span className="text-text-secondary">{when(h.at)}</span>
                {h.reason && <p className="mt-1 whitespace-pre-wrap text-text-secondary">{h.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
