import { sitemapXml } from '@qademy/shared';
import { getSitemap } from '@/lib/catalog';
import { siteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/** GET /sitemap.xml: every page worth finding (NFR-011), straight from the catalog. */
export async function GET() {
  if (!siteUrl) return new Response('APP_URL is not set, so the sitemap has no addresses to give.', { status: 404 });
  try {
    const xml = sitemapXml(siteUrl, await getSitemap());
    return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  } catch {
    // Search engines keep the last one and come back.
    return new Response('The sitemap isn’t available just now.', { status: 503, headers: { 'retry-after': '600' } });
  }
}
