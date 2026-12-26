import { clientReporter } from '@qademy/shared';

const toReport = clientReporter('website');

/** Tells Qademy's own server about an error in this page: what broke and where, never who was looking (NFR-016). */
export function reportError(error: unknown) {
  try {
    const report = toReport(error, window.location.pathname);
    if (report) void fetch('/client-errors', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report), credentials: 'omit', keepalive: true }).catch(() => {});
  } catch {
    // Reporting must never be what breaks a page.
  }
}
