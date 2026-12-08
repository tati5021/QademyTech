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
    ];
  },
};

export default nextConfig;
