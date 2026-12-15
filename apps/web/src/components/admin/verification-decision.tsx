'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { approvalProblem, VERIFICATION_LIMITS, type PanCheckResult } from '@qademy/shared';
import { dangerBtn, hint, input, label, primaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

/** Approve an instructor's identity and tax details, or send them back with a reason (FR-ADM-009). */
export function VerificationDecision({ userId, panCheck, self }: { userId: string; panCheck: PanCheckResult; self: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);

  if (self) return <p className="text-body-sm text-text-secondary">These are your own details: another finance admin decides on them.</p>;

  const decide = async (action: 'approve' | 'reject') => {
    const text = note.trim();
    const problem =
      action === 'approve'
        ? approvalProblem(panCheck, text) ?? (text && text.length < VERIFICATION_LIMITS.noteMin ? `A note must be at least ${VERIFICATION_LIMITS.noteMin} characters.` : null)
        : text.length < VERIFICATION_LIMITS.noteMin
          ? `Say what the instructor should correct (at least ${VERIFICATION_LIMITS.noteMin} characters): they are told in an email.`
          : null;
    setError(problem ?? '');
    if (problem) return;
    setBusy(action);
    try {
      await studioRequest('POST', `/admin/verifications/${encodeURIComponent(userId)}/${action}`, { note: text || undefined });
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  const noteNeeded = panCheck === 'MISMATCH' || panCheck === 'UNCHECKED';
  return (
    <div className="space-y-3 rounded-lg border border-border p-4">
      <label htmlFor="decision-note" className={label}>
        Note or reason
      </label>
      <textarea id="decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={VERIFICATION_LIMITS.noteMax} className={input} />
      <p className={hint}>
        To send the details back, say what to correct: the instructor gets it in an email.{' '}
        {panCheck === 'NOT_FOUND'
          ? 'This PAN is not in the register, so it can only be sent back.'
          : noteNeeded
            ? 'To approve, say how you know the details are right.'
            : 'A note is optional when approving.'}
      </p>
      {error && (
        <p role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => decide('approve')} disabled={busy !== null || panCheck === 'NOT_FOUND'} className={primaryBtn}>
          {busy === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button type="button" onClick={() => decide('reject')} disabled={busy !== null} className={dangerBtn}>
          {busy === 'reject' ? 'Sending back…' : 'Send back'}
        </button>
      </div>
    </div>
  );
}
