import { reportError } from '@/lib/report-error';

/** Errors in a visitor's browser that no page caught, from before the page is ready (NFR-016). */
window.addEventListener('error', (e) => {
  if (e.error || e.message) reportError(e.error ?? { name: 'Error', message: e.message });
});
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
