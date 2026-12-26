import type { Instrumentation } from 'next';

/** Errors while the web server makes a page go to GlitchTip on our own server (NFR-016), when ERROR_DSN_WEBSITE says where it is. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') (await import('./lib/error-tracking')).startErrorTracking();
}

export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') await (await import('./lib/error-tracking')).reportRequestError(err, request.method, context.routePath);
};
