import { jsonLdText } from '@qademy/shared';
import { siteUrl } from '@/lib/site-url';

/** Structured data for search engines (NFR-011); left out when the site's address isn't known. */
export function JsonLd({ make }: { make: (site: string) => unknown }) {
  if (!siteUrl) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(make(siteUrl)) }} />;
}
