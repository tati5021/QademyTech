'use client';

import type { DraftStatus } from '@qademy/shared';
import { useT } from '@/components/language';

const STATUS: Record<DraftStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-bg-muted text-text' },
  IN_REVIEW: { label: 'In review', cls: 'bg-amber-100 text-amber-900' },
  APPROVED: { label: 'Published', cls: 'bg-success-50 text-success-600' },
  REJECTED: { label: 'Changes requested', cls: 'bg-danger-50 text-danger-600' },
};

export function StatusBadge({ status, isUpdate }: { status: DraftStatus; isUpdate?: boolean }) {
  const t = useT();
  const s = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-sm px-2 py-0.5 text-caption font-bold ${s.cls}`}>
      {isUpdate && status !== 'APPROVED' ? t('Update · {label}', { label: t(s.label) }) : t(s.label)}
    </span>
  );
}
