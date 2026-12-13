import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CERTIFICATE_CODE } from '@qademy/shared';
import { getCertificate } from '@/lib/catalog';

type Params = Promise<{ code: string }>;

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export async function generateMetadata({ params }: { params: Params }) {
  const cert = await getCertificate((await params).code.toUpperCase());
  return { title: cert ? `Certificate: ${cert.courseTitle}` : 'Certificate not found', robots: { index: false } };
}

/**
 * A certificate's public page (FR-CRT-002): anyone with the link (an employer, say) can see that it is genuine, who
 * earned it for which course and when, and download it as a PDF.
 */
export default async function CertificatePage({ params }: { params: Params }) {
  const code = (await params).code.toUpperCase();
  if (!CERTIFICATE_CODE.test(code)) notFound();
  const cert = await getCertificate(code);
  if (!cert) notFound();

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <p role="status" className="inline-flex items-center gap-2 rounded-full bg-success-50 px-3 py-1 text-label font-semibold text-success-600">
        ✓ Valid certificate, issued by Qademy
      </p>

      <article className="mt-5 overflow-hidden rounded-xl border-2 border-primary">
        <div className="bg-primary px-6 py-4 font-display text-h4 text-on-primary">qademy</div>
        <div className="px-6 py-8 text-center md:px-10">
          <p className="text-label font-bold uppercase tracking-wider text-primary">Certificate of completion</p>
          <p className="mt-5 text-body text-text-secondary">This certifies that</p>
          <h1 className="mt-1 font-display text-h1">{cert.learnerName}</h1>
          <p className="mt-3 text-body text-text-secondary">has successfully completed the course</p>
          <p className="mt-1 font-display text-h3">
            {cert.courseSlug ? (
              <Link href={`/courses/${cert.courseSlug}`} className="hover:underline">
                {cert.courseTitle}
              </Link>
            ) : (
              cert.courseTitle
            )}
          </p>
          <p className="mt-3 text-body-sm text-text-secondary">
            Instructor: {cert.instructorName} · Completed on {longDate(cert.issuedAt)}
          </p>
        </div>
        <dl className="flex flex-wrap justify-between gap-3 border-t border-border bg-bg-subtle px-6 py-4 text-body-sm">
          <div>
            <dt className="text-caption text-text-secondary">Certificate ID</dt>
            <dd className="font-mono font-semibold">{cert.code}</dd>
          </div>
          <div className="text-right">
            <dt className="text-caption text-text-secondary">Issued</dt>
            <dd className="font-semibold">{longDate(cert.issuedAt)}</dd>
          </div>
        </dl>
      </article>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href={`/certificate-pdf/${cert.code}`}
          download={`Qademy-certificate-${cert.code}.pdf`}
          className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover"
        >
          Download PDF
        </a>
        <p className="text-body-sm text-text-secondary">Share this page’s address to let others check the certificate.</p>
      </div>
    </section>
  );
}
