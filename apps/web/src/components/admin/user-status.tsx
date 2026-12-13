import type { AdminUserStatus } from '@qademy/shared';

/** Active (green), Suspended (amber) or Deleted (grey). */
export function StatusPill({ status }: { status: AdminUserStatus }) {
  const cls = status === 'active' ? 'bg-success-50 text-success-600' : status === 'suspended' ? 'bg-amber-100 text-amber-900' : 'bg-bg-muted text-text-secondary';
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-caption font-semibold ${cls}`}>
      {status === 'active' ? 'Active' : status === 'suspended' ? 'Suspended' : 'Deleted'}
    </span>
  );
}
