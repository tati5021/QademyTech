import { cookies } from 'next/headers';
import { CONSENT_COOKIE, CONSENT_DAYS, OPTIONAL_COOKIE_INFO, readConsent, STORED_ON_DEVICE } from '@qademy/shared';
import { ConsentForm } from '@/components/cookies/consent-form';

export const metadata = { title: 'Cookie settings' };

/** Which optional cookies to allow, and everything Qademy keeps on a device (NFR-005); from the footer and the banner. */
export default async function CookiesPage() {
  const chosen = readConsent((await cookies()).get(CONSENT_COOKIE)?.value);
  const cell = 'px-4 py-3 text-left align-top';
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-10 px-4 py-8 md:px-6 md:py-12">
      <div>
        <h1 className="font-display text-h1">Cookie settings</h1>
        <p className="mt-2 text-body-lg text-text-secondary">
          Cookies are small files a site keeps on your device. Choose which ones Qademy may use besides those it needs. You can change this at any time; we ask again after {CONSENT_DAYS} days.
        </p>
      </div>
      <ConsentForm initial={chosen} />
      <div>
        <h2 className="font-display text-h3">What is kept on your device</h2>
        <p className="mt-2 text-body text-text-secondary">Qademy uses no advertising or analytics cookies.</p>
        <div role="region" aria-label="What is kept on your device" tabIndex={0} className="mt-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] text-body-sm">
            <thead className="bg-bg-subtle">
              <tr>
                {['Name', 'What it’s for', 'How long', 'Kind'].map((h) => (
                  <th key={h} scope="col" className={cell}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {STORED_ON_DEVICE.map((c) => (
                <tr key={c.name}>
                  <th scope="row" className={`${cell} max-w-56 break-words font-semibold`}>
                    {c.name}
                  </th>
                  <td className={cell}>{c.purpose}</td>
                  <td className={cell}>{c.kept}</td>
                  <td className={cell}>{c.kind === 'necessary' ? 'Necessary' : OPTIONAL_COOKIE_INFO[c.kind].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
