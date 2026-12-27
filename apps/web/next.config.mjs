/** Where the web server reaches the API (server side), e.g. http://localhost:4000/api. */
const API = (process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').replace(/\/$/, '');

const live = process.env.NODE_ENV === 'production';
/** Videos given by address may come from this computer while developing, as videoProblem allows (packages/shared/src/video.ts). */
const LOCAL = live ? '' : ' http://localhost:* http://127.0.0.1:*';
/** The API's address as browsers use it. */
const API_ORIGIN = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api').origin;

/**
 * What Qademy's pages may load (NFR-004): scripts only from the site itself and Razorpay's checkout; frames only from the
 * site (the course player), Razorpay, YouTube and Vimeo. Pictures, videos and subtitles may come from any https address,
 * because instructors link theirs. Only Qademy's own pages may frame them. Next writes small scripts into each page, hence
 * 'unsafe-inline'; its development server also needs eval.
 */
const PAGE_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${live ? '' : " 'unsafe-eval'"} https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `media-src 'self' blob: https:${LOCAL}`,
  `connect-src 'self' https: ${API_ORIGIN}${live ? '' : ' ws:'}${LOCAL}`,
  "worker-src 'self' blob:",
  "frame-src 'self' https://*.razorpay.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "frame-ancestors 'self'",
  "form-action 'self' https://*.razorpay.com",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

/** The page that runs hands-on labs, sealed off from the site and from every other one, also when it is opened by itself. */
const LAB_POLICY = [
  'sandbox allow-scripts allow-forms',
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob:",
  'worker-src blob:',
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  "connect-src 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    const everywhere = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=()' },
      ...(live ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
    ];
    return [
      { source: '/:path*', headers: everywhere },
      // A proctored exam takes photos with the learner's camera (FR-ADV-005): the only page that may use it.
      { source: '/learn/:slug/exam/:page', headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=()' }] },
      // Not what the API serves at the site's address (the player, files): the API sends a policy of its own with those.
      {
        source: '/((?!learn-player/|course-preview/|certificate-pdf/|media/|verification-document/|submission-files/|purchases/.*/invoice).*)',
        headers: [{ key: 'Content-Security-Policy', value: PAGE_POLICY }],
      },
      // Hands-on labs (FR-ADV-009): learners' and instructors' code runs on this page, with an origin of its own and no network.
      { source: '/lab/runner.html', headers: [{ key: 'Content-Security-Policy', value: LAB_POLICY }] },
    ];
  },
  transpilePackages: ['@qademy/shared'],
  // Reads the code around an error from disk, so it is loaded as it is and not bundled.
  serverExternalPackages: ['@sentry/node'],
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
      // Uploaded subtitles of a published course's promo video (FR-ADV-008).
      { source: '/promo-subtitles/:slug/:file', destination: `${API}/catalog/courses/:slug/promo-subtitles/:file` },
      // Uploaded files such as profile photos (FR-ACC-005).
      { source: '/media/:kind/:file', destination: `${API}/media/:kind/:file` },
      // The HLS streams of videos instructors upload (FR-INS-003), at the signed addresses the API gives out (NFR-002).
      { source: '/media/videos/:id/:key/:file', destination: `${API}/media/videos/:id/:key/:file` },
      // Pages shown inside the mobile app, signed in with a code from it (NFR-014).
      { source: '/app/enter', destination: `${API}/app/enter` },
      // Whether all of Qademy works, for the checker on another computer (npm run watch).
      { source: '/health', destination: `${API}/health/full` },
      // Errors in visitors' browsers (NFR-016).
      { source: '/client-errors', destination: `${API}/client-errors` },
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
      { source: '/exam-photos/:file', destination: `${API}/learning/exam-photos/:file` },
      { source: '/submission-files/:file', destination: `${API}/learning/submission-files/:file` },
    ];
  },
};

export default nextConfig;
