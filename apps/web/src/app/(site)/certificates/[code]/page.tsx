import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CERTIFICATE_CODE } from '@qademy/shared';
import { LinkedInMark } from '@/components/icons';
import { getCertificate } from '@/lib/catalog';
import { getCertificateForViewer } from '@/lib/learning';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { dated } from '@/lib/counts';

type Params = Promise<{ code: string }>;

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export async function generateMetadata({ params }: { params: Params }) {
  const cert = await getCertificate((await params).code.toUpperCase());
  if (!cert) return { title: 'Certificate not found', robots: { index: false } };
  // What LinkedIn and others show when the page is shared (FR-CRT-003).
  const description = `${cert.learnerName} completed ${cert.path ? `the learning path ${cert.courseTitle} (${cert.path.courses.length} courses)` : cert.courseTitle} on Qademy${cert.path ? '. Awarded' : `, taught by ${cert.instructorName},`} on ${longDate(cert.issuedAt)}. Certificate ID ${cert.code}.`;
  return {
    title: `Certificate: ${cert.courseTitle}`,
    description,
    robots: { index: false },
    openGraph: { type: 'website', siteName: 'Qademy', title: `${cert.learnerName} earned a certificate in ${cert.courseTitle}`, description },
  };
}

/**
 * A certificate's public page (FR-CRT-002): anyone with the link (an employer, say) can see that it is genuine, who
 * earned it for which course or learning path (FR-CRT-004) and when, and download it as a PDF.
 */
export default async function CertificatePage({ params }: { params: Params }) {
  const t = await getT();
  const code = (await params).code.toUpperCase();
  if (!CERTIFICATE_CODE.test(code)) notFound();
  // As the signed-in person sees it: its owner also gets the LinkedIn buttons (FR-CRT-003).
  const cert = await getCertificateForViewer(code);
  if (!cert) notFound();

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <p role="status" className="inline-flex items-center gap-2 rounded-full bg-success-50 px-3 py-1 text-label font-semibold text-success-600">
        {t('✓ Valid certificate, issued by Qademy')}
      </p>

      <article className="mt-5 overflow-hidden rounded-xl border-2 border-primary">
        <div className="bg-primary px-6 py-4 font-display text-h4 text-on-primary">{t('qademy')}</div>
        <div className="px-6 py-8 text-center md:px-10">
          <p className="text-label font-bold uppercase tracking-wider text-primary">{t('Certificate of completion')}</p>
          <p className="mt-5 text-body text-text-secondary">{t('This certifies that')}</p>
          <h1 className="mt-1 font-display text-h1">{cert.learnerName}</h1>
          <p className="mt-3 text-body text-text-secondary">{t('has successfully completed the')}{' '}{cert.path ? t('learning path') : t('course')}</p>
          <p className="mt-1 font-display text-h3">
            {cert.path?.slug ? (
              <Link href={`/paths/${cert.path.slug}`} className="hover:underline">
                {cert.courseTitle}
              </Link>
            ) : cert.courseSlug ? (
              <Link href={`/courses/${cert.courseSlug}`} className="hover:underline">
                {cert.courseTitle}
              </Link>
            ) : (
              cert.courseTitle
            )}
          </p>
          <p className="mt-3 text-body-sm text-text-secondary">
            {cert.path ? t('Awarded on') : t('Instructor: {instructorName} · Completed on', { instructorName: cert.instructorName })} {dated(t, longDate(cert.issuedAt))}
          </p>
          {cert.path && (
            <div className="mx-auto mt-5 max-w-md text-left">
              <h2 className="text-label">{t('The {courses} courses completed', { courses: cert.path.courses.length })}</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-body-sm">
                {cert.path.courses.map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
        <dl className="flex flex-wrap justify-between gap-3 border-t border-border bg-bg-subtle px-6 py-4 text-body-sm">
          <div>
            <dt className="text-caption text-text-secondary">{t('Certificate ID')}</dt>
            <dd className="font-mono font-semibold">{cert.code}</dd>
          </div>
          <div className="text-right">
            <dt className="text-caption text-text-secondary">{t('Issued')}</dt>
            <dd className="font-semibold">{dated(t, longDate(cert.issuedAt))}</dd>
          </div>
        </dl>
      </article>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href={`/certificate-pdf/${cert.code}`}
          download={`Qademy-certificate-${cert.code}.pdf`}
          className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover"
        >
          {t('Download PDF')}
        </a>
        <p className="text-body-sm text-text-secondary">{t('Share this page’s address to let others check the certificate.')}</p>
      </div>

      {cert.mine && cert.linkedIn && (
        <section id="share" aria-labelledby="share-h" className="mt-8 scroll-mt-24 rounded-lg border border-border p-5">
          <h2 id="share-h" className="font-display text-h4">
            {t('Share it on LinkedIn')}
          </h2>
          <p className="mt-1 text-body-sm text-text-secondary">
            {t('Add it to your profile’s Licenses & certifications, filled in with the')}{' '}{cert.path ? t('learning path') : t('course')}{t(', Qademy, the date, the ID and this page, or share it in a post. Only you see these buttons. LinkedIn opens in a new tab.')}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={cert.linkedIn.addToProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover"
            >
              <LinkedInMark size={18} />{' '}{rich(t, 'Add to LinkedIn profile{span}', { span: <span className="sr-only">{' '}{t('(opens in a new tab)')}</span> })}
            </a>
            <a
              href={cert.linkedIn.share}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle"
            >
              {rich(t, 'Share in a post{span}', { span: <span className="sr-only">{' '}{t('(opens in a new tab)')}</span> })}
            </a>
          </div>
        </section>
      )}
    </section>
  );
}
