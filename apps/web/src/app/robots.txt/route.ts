import { robotsText } from '@qademy/shared';
import { siteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/** GET /robots.txt: what search engines needn't ask for, and where the sitemap is (NFR-011). */
export function GET() {
  return new Response(robotsText(siteUrl), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
