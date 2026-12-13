import Link from 'next/link';
import { INSTRUCTOR_TERMS, INSTRUCTOR_TERMS_VERSION } from '@qademy/shared';

export const metadata = { title: 'Instructor Terms' };

/** The Qademy Instructor Terms (FR-INS-001), open to everyone. */
export default function InstructorTermsPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Qademy Instructor Terms</h1>
      <p className="mt-2 text-body text-text-secondary">Version {INSTRUCTOR_TERMS_VERSION}. Instructors accept these terms when they apply to teach on Qademy.</p>
      <ol className="mt-8 space-y-6">
        {INSTRUCTOR_TERMS.map((t, i) => (
          <li key={t.heading}>
            <h2 className="font-display text-h4">{`${i + 1}. ${t.heading}`}</h2>
            <p className="mt-2 text-body">{t.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10">
        <Link href="/instructor/apply" className="text-primary hover:underline">
          Apply to teach on Qademy
        </Link>
      </p>
    </section>
  );
}
