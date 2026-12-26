import { redirect } from 'next/navigation';
import { formatInZone, OAUTH_PROVIDER_NAMES } from '@qademy/shared';
import { DeleteAccountForm } from '@/components/account/delete-account-form';
import { NotificationSettings } from '@/components/account/notification-settings';
import { CourseLanguagesSetting, CurrencySetting, TimeZoneSetting } from '@/components/account/preferences-form';
import { ProfileForm } from '@/components/account/profile-form';
import { TwoStepSettings } from '@/components/account/two-step-settings';
import { getAccountSummary, getNotificationSettings } from '@/lib/account';
import { getCurrencyChoice } from '@/lib/currency';
import { getCourseLanguageChoices, getTimeZoneChoices } from '@/lib/preferences';
import { getSessionUser } from '@/lib/session';
import { getTwoStepStatus } from '@/lib/two-step';
import { getT } from '@/lib/i18n';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Account') };
}

/** In the person's time zone (FR-ACC-007). */
const longDate = (iso: string, tz: string) => formatInZone(iso, 'longDate', tz);

/**
 * The signed-in person's account: profile (FR-ACC-005), sign-in details, notification choices (FR-NOT-007), time zone
 * and course languages (FR-ACC-007), currency (FR-PAY-003), a download of their data, and deleting the account (FR-ACC-008).
 */
export default async function AccountPage() {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account');
  const tz = user.timeZone;
  const [account, notifications, languages, twoStep, currency] = await Promise.all([
    getAccountSummary(),
    getNotificationSettings(),
    getCourseLanguageChoices(user.courseLanguages),
    getTwoStepStatus(),
    getCurrencyChoice(),
  ]);
  if (!account) redirect('/login?next=/account');
  const signIn = [account.hasPassword ? t('Email and password') : null, ...account.providers.map((p) => OAUTH_PROVIDER_NAMES[p])].filter(Boolean).join(', ');

  return (
    <section className="mx-auto flex max-w-page flex-col gap-10 px-4 py-8 md:px-6 md:py-12">
      <div>
        <h1 className="font-display text-h1">{t('Account')}</h1>
        <p className="mt-2 text-body-lg text-text-secondary">{t('Your profile, how you sign in, the notifications you get, your data, and closing your account.')}</p>
      </div>

      <div id="profile" className="flex scroll-mt-4 flex-col gap-3">
        <h2 className="font-display text-h3">{t('Profile')}</h2>
        <p className="max-w-2xl text-body text-text-secondary">{t('Your photo and name show in the header. If you teach, learners see your photo, headline and bio on your course pages.')}</p>
        <ProfileForm profile={account.profile} email={account.email} suggestions={account.interestSuggestions} />
      </div>

      <div id="signing-in" className="flex scroll-mt-4 flex-col gap-3">
        <h2 className="font-display text-h3">{t('Signing in')}</h2>
        <dl className="grid max-w-xl grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-body">
          <dt className="text-text-secondary">{t('Email')}</dt>
          <dd className="break-all">{account.email}</dd>
          <dt className="text-text-secondary">{t('Sign in with')}</dt>
          <dd>{signIn}</dd>
          <dt className="text-text-secondary">{t('Member since')}</dt>
          <dd>{dated(t, longDate(account.createdAt, tz))}</dd>
        </dl>
        {twoStep && <TwoStepSettings initial={twoStep} required={twoStep.required} />}
      </div>

      <div id="preferences" className="flex scroll-mt-4 flex-col gap-6">
        <div>
          <h2 className="font-display text-h3">{t('Preferences')}</h2>
          <p className="mt-1 max-w-2xl text-body text-text-secondary">
            {t('Your time zone, the languages you learn in, and the currency you see prices in. What you’re notified about is under Notifications below.')}
          </p>
        </div>
        <TimeZoneSetting initial={user.timeZone} zones={getTimeZoneChoices(user.timeZone)} />
        <CourseLanguagesSetting initial={user.courseLanguages} offered={languages} signedIn />
        <CurrencySetting initial={currency.chosen} automatic={currency.automatic} signedIn />
      </div>

      {notifications && (
        <div id="notifications" className="flex scroll-mt-4 flex-col gap-3">
          <h2 className="font-display text-h3">{t('Notifications')}</h2>
          <p className="max-w-2xl text-body text-text-secondary">
            {t('Choose what you hear about, and where. Each email you can turn off here also has an unsubscribe link at the bottom.')}
          </p>
          <NotificationSettings settings={notifications} />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-h3">{t('Download your data')}</h2>
        <p className="max-w-2xl text-body text-text-secondary">
          {t('A file (JSON) with everything Qademy keeps about you: your details, the devices you are signed in on, your courses, progress, quiz scores and certificates, your purchases, notes, wishlist, cart and notifications, and, if you teach, your courses and drafts.')}
        </p>
        <a
          href="/account/download-data"
          download
          className="inline-flex h-11 w-fit items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover"
        >
          {t('Download my data')}
        </a>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-h3">{t('Delete your account')}</h2>
        <p className="max-w-2xl text-body text-text-secondary">
          {t('Your profile, sign-ins, course progress, quiz scores, certificates, notes and notifications are removed, you lose access to the courses you bought, and you are signed out everywhere. Records of your purchases are kept without your name or email, because the law requires them for tax. You can create a new account with the same email later. Download your data first if you want a copy.')}
        </p>
        <DeleteAccountForm account={account} />
      </div>
    </section>
  );
}
