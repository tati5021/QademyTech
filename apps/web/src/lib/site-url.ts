/**
 * The site's own address (APP_URL), for canonical links, the sitemap and structured data. On a developer's computer it is
 * localhost; a live site without APP_URL gives none, rather than a wrong one.
 */
export const siteUrl: string | null =
  process.env.APP_URL?.trim().replace(/\/+$/, '') || (process.env.NODE_ENV === 'production' ? null : 'http://localhost:3000');

/** Metadata naming a page's one address, so copies of it with filters, coupons or other extras count as the same page. */
export const canonical = (path: string) => (siteUrl ? { alternates: { canonical: `${siteUrl}${path}` } } : {});

/** What a shared link shows (Open Graph). */
export const shareCard = (path: string, title: string, description: string, image?: string | null) => ({
  openGraph: {
    type: 'website' as const,
    siteName: 'Qademy',
    title,
    description,
    ...(siteUrl ? { url: `${siteUrl}${path}` } : {}),
    ...(siteUrl && image ? { images: [{ url: new URL(image, `${siteUrl}/`).href, alt: title }] } : {}),
  },
});
