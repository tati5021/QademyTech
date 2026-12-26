'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatInZone, giftProblems, giftTo, type GiftTo, type SentGift } from '@qademy/shared';
import { primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { giftFieldProblems, GiftToFields, without, type GiftFields } from './gift-form';
import { useT } from '@/components/language';
import { dated } from '@/lib/counts';

/** Gifts bought, whether each was accepted, and sending one again (FR-PAY-010). */
export function SentGifts({ initial, timeZone }: { initial: SentGift[]; timeZone: string }) {
  const t = useT();
  const [gifts, setGifts] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState<GiftFields>({ email: '', name: '', message: '' });
  const [problems, setProblems] = useState<Partial<Record<keyof GiftTo, string>>>({});
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const day = (iso: string) => dated(t, formatInZone(iso, 'longDate', timeZone));

  const edit = (g: SentGift) => {
    setEditing(g.id);
    setValue({ email: g.to?.email ?? '', name: g.to?.name ?? '', message: g.to?.message ?? '' });
    setProblems({});
    setNotice(null);
  };
  const send = async (e: React.FormEvent, g: SentGift) => {
    e.preventDefault();
    const found = giftProblems(giftTo(value), '');
    setProblems(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setNotice(null);
    try {
      setGifts(await studioRequest<SentGift[]>('POST', `/gifts/${encodeURIComponent(g.id)}/send`, value));
      setNotice({ text: t('Sent to {email}. The link sent before no longer works.', { email: giftTo(value).email }) });
      setEditing(null);
    } catch (err) {
      const fields = giftFieldProblems(err);
      setProblems(fields);
      if (!Object.keys(fields).length) setNotice({ text: t(messageOf(err)), error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p role={notice?.error ? 'alert' : 'status'} className={`mt-4 min-h-6 text-body-sm break-words ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      <ul className="mt-2 grid max-w-3xl gap-4" aria-label={t('Gifts you bought')}>
        {gifts.map((g) => (
          <li key={g.id} className="rounded-lg border border-border p-5">
            <Link href={`/courses/${g.course.slug}`} className="text-body font-semibold hover:underline">
              {g.course.title}
            </Link>
            <p className="mt-1 text-body-sm break-words text-text-secondary">
              {g.to ? t('For {n}. ', { n: g.to.name ? `${g.to.name} (${g.to.email})` : g.to.email }) : ''}{t('Bought on {boughtAt}', { boughtAt: day(g.boughtAt) })}
              {g.sentAt && !g.claimedAt && t(', last sent on {sentAt}', { sentAt: day(g.sentAt) })}.
            </p>
            <p className="mt-2">
              <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${g.claimedAt ? 'bg-success-50 text-success-600' : 'bg-amber-100 text-amber-900'}`}>
                {g.claimedAt ? t('Accepted on {claimedAt}', { claimedAt: day(g.claimedAt) }) : g.sentAt ? t('Waiting to be accepted') : t('Not sent yet')}
              </span>
            </p>
            {!g.claimedAt &&
              (g.sendsLeft === 0 ? (
                <p className="mt-3 text-body-sm">
                  {t('It can’t be sent again. If it didn’t arrive, contact support.')}
                </p>
              ) : editing === g.id ? (
                <form noValidate onSubmit={(e) => void send(e, g)}>
                  <GiftToFields id={`gift-${g.id}`} value={value} problems={problems} onChange={(next, key) => { setValue(next); setProblems(without(problems, key)); }} />
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button type="submit" className={primaryBtn} disabled={busy}>
                      {t('Send the gift')}
                    </button>
                    <button type="button" className={secondaryBtn} disabled={busy} onClick={() => setEditing(null)}>
                      {t('Cancel')}
                    </button>
                    <span className="text-caption text-text-secondary">{g.sendsLeft === 1 ? t('You can send it once more.') : t('You can send it {sendsLeft} more times.', { sendsLeft: g.sendsLeft })}</span>
                  </div>
                </form>
              ) : (
                <button type="button" className={`${secondaryBtn} mt-3`} onClick={() => edit(g)} aria-label={t('Send again or change the address: {title}', { title: g.course.title })}>
                  {t('Send again or change the address')}
                </button>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}
