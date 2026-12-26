'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { OPTIONAL_COOKIE_INFO, OPTIONAL_COOKIES, type ConsentChoices } from '@qademy/shared';
import { saveConsent } from '@/lib/consent';
import { primaryButton } from '../auth/form-parts';
import { useT } from '@/components/language';

const box = 'mt-1 size-5 shrink-0 accent-primary';

/** The choice of optional cookies on Cookie settings; both are off until allowed. */
export function ConsentForm({ initial }: { initial: ConsentChoices | null }) {
  const t = useT();
  const router = useRouter();
  const [choices, setChoices] = useState<ConsentChoices>(initial ?? { partners: false, videos: false, statistics: false });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await saveConsent(choices);
      setStatus({ ok: true, text: t('Your cookie choices are saved on this device.') });
      router.refresh();
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-h3">{t('Your choices')}</legend>
        <div className="flex gap-3">
          <input id="consent-necessary" type="checkbox" checked disabled className={box} aria-describedby="consent-necessary-text" />
          <div>
            <label htmlFor="consent-necessary" className="text-body font-semibold">
              {t('Necessary (always on)')}
            </label>
            <p id="consent-necessary-text" className="text-body-sm text-text-secondary">
              {t('Log-in, security and payments, and settings you choose yourself, such as the theme or currency.')}
            </p>
          </div>
        </div>
        {OPTIONAL_COOKIES.map((k) => (
          <div key={k} className="flex gap-3">
            <input
              id={`consent-${k}`}
              type="checkbox"
              className={box}
              checked={choices[k]}
              aria-describedby={`consent-${k}-text`}
              onChange={(e) => {
                setChoices({ ...choices, [k]: e.target.checked });
                setStatus(null);
              }}
            />
            <div>
              <label htmlFor={`consent-${k}`} className="text-body font-semibold">
                {t(OPTIONAL_COOKIE_INFO[k].label)}
              </label>
              <p id={`consent-${k}-text`} className="text-body-sm text-text-secondary">
                {t(OPTIONAL_COOKIE_INFO[k].text)}
              </p>
            </div>
          </div>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={`${primaryButton} disabled:cursor-wait disabled:opacity-60`} disabled={busy}>
          {busy ? t('Saving…') : t('Save choices')}
        </button>
        {status && (
          <p role={status.ok ? 'status' : 'alert'} className={`text-body-sm ${status.ok ? 'text-success-600' : 'text-danger-600'}`}>
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
