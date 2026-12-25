/** Where the web server reaches the API (server side), e.g. http://localhost:4000/api. */
const API = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@qademy/shared'],
  async rewrites() {
    return [
      // The course player is served by the API but shown on the site's own origin, so it can be framed by /learn,
      // talk to it with postMessage, and send the session cookie with its progress reports.
      { source: '/learn-player/:path*', destination: `${API}/learning/player/:path*` },
      // A course builder draft in the same player, for its instructor and its reviewers (never for learners).
      { source: '/course-preview/:id/:path*', destination: `${API}/studio/drafts/:id/preview/:path*` },
      // A certificate's PDF, downloaded from the site's own address (anyone with the code can see it, like the page).
      { source: '/certificate-pdf/:code', destination: `${API}/certificates/:code/pdf` },
      // Social sign-in (FR-ACC-002): providers send people back to the site's own address, where the API takes over.
      { source: '/auth/oauth/:path*', destination: `${API}/auth/oauth/:path*` },
      // Your data as a file (FR-ACC-008), downloaded from the site's own address with the session cookie.
      { source: '/account/download-data', destination: `${API}/account/export` },
      // One-click unsubscribe from a mail app (FR-NOT-007, RFC 8058): its POST goes straight to the API.
      { source: '/unsubscribe/one-click', destination: `${API}/notifications/unsubscribe/one-click` },
      // Uploaded files such as profile photos (FR-ACC-005).
      { source: '/media/:kind/:file', destination: `${API}/media/:kind/:file` },
      // The HLS streams of videos instructors upload (FR-INS-003), at the signed addresses the API gives out (NFR-002).
      { source: '/media/videos/:id/:key/:file', destination: `${API}/media/videos/:id/:key/:file` },
      // The choice of cookies (NFR-005), sent to the site's own address so the cookies are its own.
      { source: '/cookies/choice', destination: `${API}/consent` },
      // Affiliate links (FR-PAY-011): the API counts the click, sets the cookie and sends the visitor to the page.
      { source: '/r/:code', destination: `${API}/affiliate/go/:code` },
      { source: '/r/:code/courses', destination: `${API}/affiliate/go/:code/courses` },
      { source: '/r/:code/courses/:slug', destination: `${API}/affiliate/go/:code/courses/:slug` },
      // Invoice PDFs of paid orders (FR-DSH-003), downloaded from the site's own address with the session cookie.
      // The audit log as CSV (FR-ADM-012), downloaded from the site's own address with the session cookie.
      { source: '/admin/audit/export', destination: `${API}/admin/audit/export` },
      // Admin › Transactions as CSV (FR-ADM-006), the same way.
      { source: '/admin/transactions/export', destination: `${API}/admin/transactions/export` },
      // FR-ADM-009: a PAN card waiting for review, shown to finance and super admins only (the API checks).
      { source: '/verification-document/:userId', destination: `${API}/admin/verifications/:userId/document` },
      // An instructor's monthly statements (FR-INS-019), downloaded the same way.
      { source: '/instructor/statements/:month/:format(pdf|csv)', destination: `${API}/instructor/earnings/statements/:month/:format` },
      { source: '/purchases/:id/invoice', destination: `${API}/payments/orders/:id/invoice` },
      // Files learners hand in for assignments (FR-LRN-008), for them, their graders and the course's instructor.
      { source: '/submission-files/:file', destination: `${API}/learning/submission-files/:file` },
    ];
  },
};

export default nextConfig;
