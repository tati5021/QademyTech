'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { smallBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

export function LeaveTeam({ id, company }: { id: string; company: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const leave = async () => {
    setBusy(true);
    try {
      await studioRequest('DELETE', `/business/memberships/${encodeURIComponent(id)}`);
      router.refresh();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <div className="mt-3">
      {asking ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-body-sm">Leave {company}? You keep the courses you have started. The others close, and {company} no longer sees your progress.</span>
          <button type="button" className={smallBtn} disabled={busy} onClick={() => void leave()}>
            Yes, leave
          </button>
          <button type="button" className={smallBtn} disabled={busy} onClick={() => setAsking(false)}>
            Stay
          </button>
        </div>
      ) : (
        <button type="button" className={smallBtn} aria-label={`Leave this team: ${company}`} onClick={() => setAsking(true)}>
          Leave this team
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
