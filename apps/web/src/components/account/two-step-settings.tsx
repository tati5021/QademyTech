'use client';

import { useId, useState } from 'react';
import { formatInZone, type BackupCodesIssued, type TwoStepStatus } from '@qademy/shared';
import { ApiError, apiPost } from '@/lib/api';
import { useTimeZone } from '../time-zone';
import { AlertNote, ErrorText, inputBase, primaryButton, StatusNote, textLink } from '../auth/form-parts';

type Action = 'TURN_ON' | 'TURN_OFF' | 'NEW_BACKUP_CODES';
const ACTION: Record<Action, { start: string; confirm: string; path: string }> = {
  TURN_ON: { start: 'Turn on two-step sign-in', confirm: 'Turn on', path: '/account/two-step/on' },
  TURN_OFF: { start: 'Turn off', confirm: 'Turn off two-step sign-in', path: '/account/two-step/off' },
  NEW_BACKUP_CODES: { start: 'Make new backup codes', confirm: 'Make new codes', path: '/account/two-step/backup-codes' },
};

const secondaryButton = 'inline-flex h-11 items-center justify-center rounded-md border border-border px-5 text-button text-text hover:bg-bg-muted';

/**
 * Two-step sign-in in Account › Signing in (FR-ACC-006). Each change first emails a code, which the person enters here.
 * Turning it on shows 10 backup codes once, to copy or download. Staff must have it on, so they can't turn it off.
 */
export function TwoStepSettings({ initial, required }: { initial: TwoStepStatus; required: boolean }) {
  const uid = useId();
  const tz = useTimeZone();
  const [status, setStatus] = useState(initial);
  const [action, setAction] = useState<Action | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const reset = () => {
    setAction(null);
    setSentTo(null);
    setCode('');
    setError(null);
  };

  const sendCode = async (a: Action) => {
    setAction(a);
    setError(null);
    setNote(null);
    setCodes(null);
    setBusy(true);
    try {
      const res = await apiPost<{ email: string }>('/account/two-step/code', { purpose: a });
      setSentTo(res.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!action) return;
    if (!code.trim()) return setError('Enter the 6-digit code from the email.');
    setError(null);
    setBusy(true);
    try {
      if (action === 'TURN_OFF') {
        setStatus(await apiPost<TwoStepStatus>(ACTION.TURN_OFF.path, { code }));
        setNote('Two-step sign-in is off. Your backup codes no longer work.');
      } else {
        const res = await apiPost<BackupCodesIssued>(ACTION[action].path, { code });
        setCodes(res.backupCodes);
        setStatus((s) => ({ ...s, enabled: true, enabledAt: s.enabledAt ?? new Date().toISOString(), backupCodesLeft: res.backupCodes.length }));
        setNote(action === 'TURN_ON' ? 'Two-step sign-in is on. You were signed out on your other devices.' : 'New backup codes are ready. The old ones no longer work.');
      }
      reset();
    } catch (err) {
      setCode('');
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!codes) return;
    const text = `Qademy backup codes\n\nEach code logs you in once when you can't get the emailed code.\nKeep them somewhere safe.\n\n${codes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'qademy-backup-codes.txt' });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="two-step" className="flex max-w-2xl scroll-mt-4 flex-col gap-4 rounded-lg border border-border p-5" data-testid="two-step">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-h4 font-bold">Two-step sign-in</h3>
        <span className={`rounded-full px-3 py-0.5 text-caption font-bold ${status.enabled ? 'bg-success-50 text-success-600' : 'bg-bg-muted text-text-secondary'}`}>
          {status.enabled ? 'On' : 'Off'}
        </span>
      </div>
      <p className="text-body text-text-secondary">
        {status.enabled
          ? `After your password (or Google, LinkedIn or GitHub), we email a 6-digit code to ${status.email}. On since ${formatInZone(status.enabledAt!, 'longDate', tz)}.`
          : 'Each time you log in, we’ll email you a 6-digit code to enter after your password, so your password alone isn’t enough to get in.'}
      </p>
      {required && !status.enabled && <AlertNote>As a member of Qademy staff, you must turn on two-step sign-in before using the admin screens.</AlertNote>}
      {required && status.enabled && <p className="text-body-sm text-text-secondary">Staff accounts must keep two-step sign-in on.</p>}
      {status.enabled && !codes && (
        <p className="text-body-sm">
          Backup codes left: <strong>{status.backupCodesLeft}</strong>
          {status.backupCodesLeft <= 3 && ' — make new ones so you can still get in without your email.'}
        </p>
      )}

      {note && <StatusNote tone="success">{note}</StatusNote>}

      {codes && (
        <div className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-4" data-testid="backup-codes">
          <p className="text-body font-semibold">Save your backup codes now: this is the only time they are shown.</p>
          <p className="text-body-sm text-text-secondary">Each one logs you in once when you can’t get the emailed code.</p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-body sm:w-fit">
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={download} className={secondaryButton}>
              Download
            </button>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(codes.join('\n'))} className={secondaryButton}>
              Copy
            </button>
            <button type="button" onClick={() => setCodes(null)} className={`text-body-sm font-bold ${textLink}`}>
              I’ve saved them
            </button>
          </div>
        </div>
      )}

      {action && sentTo ? (
        <form onSubmit={(e) => void confirm(e)} noValidate className="flex flex-col gap-3">
          <label htmlFor={`${uid}-code`} className="text-label">
            Code sent to {sentTo}
          </label>
          <input
            id={`${uid}-code`}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            aria-invalid={!!error}
            aria-describedby={error ? `${uid}-err` : undefined}
            className={`${inputBase} max-w-[12rem] tracking-[0.3em] ${error ? 'border-danger-600' : 'border-border'}`}
          />
          {error && <ErrorText id={`${uid}-err`}>{error}</ErrorText>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className={`${action === 'TURN_OFF' ? 'inline-flex h-11 items-center rounded-md bg-danger-600 px-5 text-button text-white' : primaryButton} disabled:opacity-60`}>
              {busy ? 'Checking…' : ACTION[action].confirm}
            </button>
            <button type="button" onClick={reset} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          {error && <ErrorText id={`${uid}-err`}>{error}</ErrorText>}
          <div className="flex flex-wrap gap-3">
            {!status.enabled && (
              <button type="button" disabled={busy} onClick={() => void sendCode('TURN_ON')} className={`${primaryButton} disabled:opacity-60`}>
                {ACTION.TURN_ON.start}
              </button>
            )}
            {status.enabled && (
              <button type="button" disabled={busy} onClick={() => void sendCode('NEW_BACKUP_CODES')} className={`${secondaryButton} disabled:opacity-60`}>
                {ACTION.NEW_BACKUP_CODES.start}
              </button>
            )}
            {status.enabled && !required && (
              <button type="button" disabled={busy} onClick={() => void sendCode('TURN_OFF')} className={`${secondaryButton} disabled:opacity-60`}>
                {ACTION.TURN_OFF.start}
              </button>
            )}
          </div>
          {!status.enabled && <p className="text-body-sm text-text-secondary">We’ll email a code to {status.email} to check it reaches you.</p>}
        </>
      )}
    </div>
  );
}
