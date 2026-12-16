'use client';

import { useState } from 'react';
import { ADMIN_USER_LIMITS, reasonProblem, type AdminUserDetail } from '@qademy/shared';
import { dangerBtn, hint, input, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

type Mode = null | 'suspend' | 'delete' | 'two-step';

/**
 * Suspend, reactivate or delete one account (FR-ADM-001). Suspending and deleting ask for a reason (the person is
 * emailed it); deleting also asks the admin to type DELETE, because it can't be undone.
 */
export function UserActions({ user, onChange }: { user: AdminUserDetail; onChange: (u: AdminUserDetail) => void }) {
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const open = (m: Mode) => {
    setMode(m);
    setReason('');
    setConfirm('');
    setError(null);
    setNotice(null);
    setTried(false);
  };

  const run = async (method: 'POST' | 'DELETE', path: string, body: unknown, done: string) => {
    setBusy(true);
    setError(null);
    try {
      const next = await studioRequest<AdminUserDetail>(method, `/admin/users/${encodeURIComponent(user.id)}${path}`, body);
      onChange(next);
      setMode(null);
      setNotice(done);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const problem = reasonProblem(reason);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problem) return;
    if (mode === 'suspend') void run('POST', '/suspend', { reason: reason.trim() }, `${user.name}’s account is suspended, and they have been emailed.`);
    if (mode === 'two-step') void run('POST', '/two-step-off', { reason: reason.trim() }, `Two-step sign-in is off for ${user.name}, and they have been emailed.`);
    if (mode === 'delete') {
      if (confirm !== 'DELETE') return setError('Type DELETE in capitals to confirm.');
      void run('DELETE', '', { reason: reason.trim() }, 'The account is deleted, and an email went to its old address.');
    }
  };

  if (user.status === 'deleted') {
    return notice ? (
      <p role="status" className="mt-4 rounded-md bg-success-50 px-4 py-3 text-body-sm text-success-600">
        {notice}
      </p>
    ) : null;
  }

  return (
    <div className="mt-6 rounded-lg border border-border p-5">
      <h2 className="font-display text-h4">Account actions</h2>
      {user.can.why ? (
        <p className="mt-2 text-body-sm text-text-secondary">{user.can.why}</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-3">
            {user.can.suspend && (
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => open('suspend')}>
                Suspend account
              </button>
            )}
            {user.can.reactivate && (
              <button type="button" className={primaryBtn} disabled={busy} onClick={() => run('POST', '/reactivate', undefined, `${user.name} can log in again, and has been emailed.`)}>
                {busy ? 'Reactivating…' : 'Reactivate account'}
              </button>
            )}
            {user.can.turnOffTwoStep && (
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => open('two-step')}>
                Turn off two-step sign-in
              </button>
            )}
            <button
              type="button"
              className={dangerBtn}
              disabled={busy || !user.can.delete}
              title={user.can.deleteBlocked ?? 'Delete this account and its personal data'}
              onClick={() => open('delete')}
            >
              Delete account
            </button>
          </div>
          {user.can.deleteBlocked && <p className={hint}>{user.can.deleteBlocked}</p>}
        </>
      )}

      {mode && (
        <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-4 border-t border-border pt-5">
          <p className="text-body-sm">
            {mode === 'suspend'
              ? `${user.name} will be signed out everywhere and can’t log in until the account is reactivated. Their courses, progress and purchases are kept.`
              : mode === 'two-step'
                ? `Only for someone who can reach neither their email nor a backup code, once you have checked it’s really them. ${user.name} will log in with their password alone, and their backup codes stop working.`
                : `This removes ${user.name}’s profile, sign-ins, course progress, certificates, notes, reviews and unpublished drafts for good. Their orders are kept without their name, for tax. This can’t be undone.`}
          </p>
          <label>
            <span className="block text-label text-text">Reason (sent to {user.name} by email)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={ADMIN_USER_LIMITS.reasonMax}
              aria-invalid={tried && !!problem}
              aria-describedby="reason-hint"
              className={`${input} mt-1`}
            />
            <span id="reason-hint" className={tried && problem ? 'mt-1 block text-caption text-danger-600' : hint}>
              {tried && problem ? problem : `At least ${ADMIN_USER_LIMITS.reasonMin} characters. It is also kept in the account’s history.`}
            </span>
          </label>
          {mode === 'delete' && (
            <label>
              <span className="block text-label text-text">Type DELETE to confirm</span>
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" className={`${input} mt-1 max-w-48`} />
            </label>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={mode === 'delete' ? dangerBtn : primaryBtn} disabled={busy}>
              {busy ? 'Working…' : mode === 'suspend' ? 'Suspend account' : mode === 'two-step' ? 'Turn off two-step sign-in' : 'Delete account for good'}
            </button>
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => open(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-4 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-md bg-success-50 px-4 py-3 text-body-sm text-success-600">
          {notice}
        </p>
      )}
    </div>
  );
}
