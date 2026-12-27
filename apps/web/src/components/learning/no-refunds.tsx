'use client';

import Link from 'next/link';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const link = 'text-primary underline underline-offset-2 hover:text-primary-hover';

/**
 * Said beside every button that takes a payment, so buyers know before they pay (part 6 of the Terms of Use). The terms
 * open in a new tab: a half-filled form stays.
 */
export function NoRefunds({ id }: { id?: string }) {
  const t = useT();
  return (
    <span id={id}>
      {rich(t, 'Payments are not refunded. See the {link}.', {
        link: (
          <Link href="/terms#refunds" target="_blank" className={link}>
            {t('Terms of Use')}
          </Link>
        ),
      })}
    </span>
  );
}
