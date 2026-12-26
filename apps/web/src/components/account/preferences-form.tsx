'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import {
  COURSE_LANGUAGES_COOKIE,
  CURRENCY_COOKIE,
  currencyLabel,
  currentZoneName,
  isTimeZone,
  languageList,
  LOCAL_CURRENCIES,
  MAX_COURSE_LANGUAGES,
  SELLING_CURRENCY,
  timeZoneLabel,
  type Preferences,
} from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { inputBase, primaryButton, StatusNote } from '../auth/form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';
import { count } from '@/lib/counts';
import Link from 'next/link';

type Status = { tone: 'success' | 'error'; text: string } | null;

const errorOf = (err: unknown) =>
  err instanceof ApiError || err instanceof Error ? err.message : 'Your choice was not saved. Please try again.';

function Feedback({ status }: { status: Status }) {
  return (
    <div aria-live="polite">
      {status?.tone === 'success' && <StatusNote tone="success">{status.text}</StatusNote>}
      {status?.tone === 'error' && (
        <p role="alert" className="rounded-md border border-danger-600/30 bg-danger-50 px-3 py-2 text-body-sm text-text">
          {status.text}
        </p>
      )}
    </div>
  );
}

const select = `${inputBase} max-w-md border-border-strong`;

/**
 * The time zone dates and times are shown in, on Qademy and in emails (FR-ACC-007). If the device is set to another
 * time zone, it offers that one.
 */
export function TimeZoneSetting({ initial, zones }: { initial: string; zones: { value: string; label: string }[] }) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [chosen, setChosen] = useState(initial);
  const [device, setDevice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    const tz = currentZoneName(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
    if (isTimeZone(tz)) setDevice(tz);
  }, []);

  const save = async (timeZone: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const p = await apiSend<Preferences>('PUT', '/account/preferences', { timeZone });
      setSaved(p.timeZone);
      setChosen(p.timeZone);
      setStatus({ tone: 'success', text: t('Saved. Dates and times now show in {timeZone}.', { timeZone: timeZoneLabel(p.timeZone) }) });
      router.refresh();
    } catch (err) {
      setStatus({ tone: 'error', text: errorOf(err) });
    } finally {
      setBusy(false);
    }
  };


  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save(chosen);
      }}
    >
      <label htmlFor={`${id}-tz`} className="text-body font-semibold">
        {t('Time zone')}
      </label>
      <p id={`${id}-tz-hint`} className="-mt-2 text-body-sm text-text-secondary">
        {t('Dates and times on Qademy and in our emails use it. Tax invoices and certificates always show India time (IST).')}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <select
          id={`${id}-tz`}
          name="timeZone"
          className={select}
          aria-describedby={`${id}-tz-hint`}
          value={chosen}
          onChange={(e) => setChosen(e.target.value)}
        >
          {zones.map((z) => (
            <option key={z.value} value={z.value}>
              {t(z.label)}
            </option>
          ))}
        </select>
        <button type="submit" className={`${primaryButton} w-auto px-5`} disabled={busy || chosen === saved}>
          {busy ? t('Saving…') : t('Save time zone')}
        </button>
      </div>
      {device && device !== saved && (
        <p className="text-body-sm text-text">
          {rich(t, 'This device is set to {device}. {button}', { device: timeZoneLabel(device), button: <button
            type="button"
            className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover disabled:cursor-wait"
            disabled={busy}
            onClick={() => void save(device)}
          >
            {t('Use {replaceAll}', { replaceAll: device.replaceAll('_', ' ') })}
          </button> })}
        </p>
      )}
      <Feedback status={status} />
    </form>
  );
}

/**
 * The languages the person learns in (FR-ACC-007): the catalog and search start filtered to them. Signed-in people's
 * choice is kept with their account; guests' in a cookie on this device. None ticked shows every language.
 */
export function CourseLanguagesSetting({
  initial,
  offered,
  signedIn,
  afterSave,
}: {
  initial: string[];
  /** Each language to offer, named, with how many published courses are taught in it (lib/preferences). */
  offered: { code: string; label: string; courses: number }[];
  signedIn: boolean;
  /** Where to go once saved (the catalog, from the language chooser); stays on the page when absent. */
  afterSave?: string;
}) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [chosen, setChosen] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const same = chosen.length === saved.length && chosen.every((c) => saved.includes(c));
  const tooMany = chosen.length > MAX_COURSE_LANGUAGES;

  const toggle = (code: string, on: boolean) =>
    setChosen((cs) => (on ? (cs.includes(code) ? cs : [...cs, code]) : cs.filter((c) => c !== code)));

  const save = async () => {
    setBusy(true);
    setStatus(null);
    // Kept in the order they are listed, not the order they were ticked.
    const ordered = offered.map((o) => o.code).filter((c) => chosen.includes(c));
    try {
      if (signedIn) {
        const p = await apiSend<Preferences>('PUT', '/account/preferences', { courseLanguages: ordered });
        setSaved(p.courseLanguages);
        setChosen(p.courseLanguages);
      } else {
        document.cookie = ordered.length
          ? `${COURSE_LANGUAGES_COOKIE}=${ordered.join(',')}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
          : `${COURSE_LANGUAGES_COOKIE}=; path=/; max-age=0; samesite=lax`;
        setSaved(ordered);
      }
      if (afterSave) {
        router.push(afterSave);
        router.refresh();
        return;
      }
      setStatus({
        tone: 'success',
        text: ordered.length
          ? t('Saved. Courses and search start with courses in {ordered}.', { ordered: languageList(ordered) })
          : t('Saved. Courses and search show every language.'),
      });
      router.refresh();
    } catch (err) {
      setStatus({ tone: 'error', text: errorOf(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset aria-describedby={`${id}-hint`}>
        <legend className="text-body font-semibold">{t('Course languages')}</legend>
        <p id={`${id}-hint`} className="mt-1 text-body-sm text-text-secondary">
          {rich(t, 'Courses and search start with courses taught in these languages; you can always show every language there. Tick none to see every language. The language of Qademy’s own pages is a separate choice, under {link}.', { link: <Link href="/course-languages" className="text-primary underline underline-offset-2 hover:text-primary-hover">{t('Languages')}</Link> })}
        </p>
        <ul className="mt-3 grid max-w-4xl gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          {offered.map((o) => (
            <li key={o.code}>
              <label className="flex cursor-pointer items-start gap-3 text-body">
                <input
                  type="checkbox"
                  name="courseLanguage"
                  value={o.code}
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary"
                  checked={chosen.includes(o.code)}
                  onChange={(e) => toggle(o.code, e.target.checked)}
                />
                <span>
                  <span className="block">{t(o.label)}</span>{' '}
                  <span className="block text-body-sm text-text-secondary">
                    {o.courses === 0 ? t('No courses yet') : count(t, o.courses, '{n} course', '{n} courses')}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {tooMany && (
        <p role="alert" className="text-body-sm text-danger-600">
          {t('Choose up to {value} languages.', { value: MAX_COURSE_LANGUAGES })}
        </p>
      )}
      <div>
        <button type="submit" className={`${primaryButton} w-auto px-5`} disabled={busy || tooMany || (same && !afterSave)}>
          {busy ? t('Saving…') : afterSave ? t('Save and show courses') : t('Save course languages')}
        </button>
      </div>
      <Feedback status={status} />
    </form>
  );
}

/** The rupee first, then the rest A–Z by name. */
const CURRENCIES = [SELLING_CURRENCY, ...Object.keys(LOCAL_CURRENCIES).sort((a, b) => (LOCAL_CURRENCIES[a].name < LOCAL_CURRENCIES[b].name ? -1 : 1))];

/**
 * The currency shown beside rupee prices (FR-PAY-003). Signed-in people's choice is kept with their account; guests' in
 * a cookie on this device. "Automatic" follows the person's country.
 */
export function CurrencySetting({ initial, automatic, signedIn }: { initial: string | null; automatic: string; signedIn: boolean }) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [chosen, setChosen] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (signedIn) await apiSend<Preferences>('PUT', '/account/preferences', { currency: chosen });
      // The account's choice takes over from one made on this device before logging in.
      document.cookie =
        chosen && !signedIn ? `${CURRENCY_COOKIE}=${chosen}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax` : `${CURRENCY_COOKIE}=; path=/; max-age=0; samesite=lax`;
      setSaved(chosen);
      const shown = chosen ?? automatic;
      setStatus({
        tone: 'success',
        text: shown === SELLING_CURRENCY ? t('Saved. Prices show in rupees only.') : t('Saved. Prices also show in {shown}.', { shown: currencyLabel(shown) }),
      });
      router.refresh();
    } catch (err) {
      setStatus({ tone: 'error', text: errorOf(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label htmlFor={`${id}-currency`} className="text-body font-semibold">
        {t('Currency')}
      </label>
      <p id={`${id}-currency-hint`} className="-mt-2 max-w-2xl text-body-sm text-text-secondary">
        {t('Course prices also show about how much they are in this currency. You always pay in Indian rupees (₹), and your bank sets its own exchange rate.')}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <select
          id={`${id}-currency`}
          name="currency"
          className={select}
          aria-describedby={`${id}-currency-hint`}
          value={chosen ?? ''}
          onChange={(e) => setChosen(e.target.value || null)}
        >
          <option value="">{t('Automatic, by country: {automatic}', { automatic: currencyLabel(automatic) })}</option>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {currencyLabel(c)}
            </option>
          ))}
        </select>
        <button type="submit" className={`${primaryButton} w-auto px-5`} disabled={busy || chosen === saved}>
          {busy ? t('Saving…') : t('Save currency')}
        </button>
      </div>
      <Feedback status={status} />
    </form>
  );
}
