import Link from 'next/link';

/** What a wrong or old address shows, inside the site's own header and footer, with ways on (NFR-012). */
export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-page px-4 py-16 text-center md:px-6">
      <title>Page not found | Qademy</title>
      <h1 className="font-display text-h1">This page could not be found</h1>
      <p className="mt-3 text-body-lg text-text-secondary">The address may be mistyped, or the page may have been moved or removed.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/courses" className="inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover">
          Browse courses
        </Link>
        <Link href="/" className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 text-button text-text hover:bg-bg-subtle">
          Go to the home page
        </Link>
      </div>
    </section>
  );
}
