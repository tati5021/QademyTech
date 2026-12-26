'use client';

import type { CourseSale } from '@qademy/shared';
import { LocalPrice } from '@/components/local-price';
import { useLocale, useT } from '@/components/language';
import { formatCoursePrice } from '@/lib/course-format';

/** "Ends 31 Dec", in India time like every sale's dates. */
const ends = (iso: string, locale: string) => new Date(new Date(iso).getTime() - 1).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

/**
 * A course's price, or during a sale (FR-ADM-007) the sale price with the full price struck through, the percentage
 * off and when the sale ends. What the learner would pay also shows in their own currency (FR-PAY-003). `size` is the card's or the course page's.
 */
export function CoursePrice({ priceMinor, currency, sale, size = 'card' }: { priceMinor: number; currency: string; sale: CourseSale | null; size?: 'card' | 'page' }) {
  const t = useT();
  const locale = useLocale();
  const price = (minor: number) => (minor === 0 ? t('Free') : formatCoursePrice(minor, currency));
  const big = size === 'page' ? 'text-h2' : 'text-[18px] leading-6';
  if (!sale)
    return (
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={`${big} font-bold`}>{price(priceMinor)}</span>
        <LocalPrice priceMinor={priceMinor} />
      </p>
    );
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={`${big} font-bold`}>
          <span className="sr-only">{t('Sale price')} </span>
          {price(sale.priceMinor)}
        </span>
        <LocalPrice priceMinor={sale.priceMinor} />
        <s className="text-body-sm text-text-secondary">
          <span className="sr-only">{t('Full price')} </span>
          {price(priceMinor)}
        </s>
        <span className="rounded-sm bg-amber-100 px-1.5 py-0.5 text-caption font-bold text-amber-900">{t('{n}% off', { n: sale.percentOff })}</span>
      </p>
      <p className="text-caption text-text-secondary">
        {t('{name}, ends {date}', { name: sale.name, date: ends(sale.endsAt, locale) })}
      </p>
    </div>
  );
}
