import * as Sentry from '@sentry/node';
import { errorTracking, logsAsJson, takeOverConsole } from '@qademy/shared';

export function startErrorTracking() {
  const settings = errorTracking(process.env.ERROR_DSN_WEBSITE, 'website', process.env);
  const json = logsAsJson(process.env);
  // Next's own lines while developing are for the one developing.
  if (process.env.NODE_ENV === 'production') takeOverConsole(console, 'website', { json, write: (line) => process.stdout.write(line), send: (level, message) => Sentry.logger[level](message, { service: 'website' }) });
  // Next itself handles errors nothing caught.
  if (settings) Sentry.initWithoutDefaultIntegrations({ ...settings, integrations: [Sentry.linkedErrorsIntegration(), Sentry.contextLinesIntegration()] });
}

/** `route` is the page's file, such as /(site)/courses/[slug]: the address itself may hold a code. */
export async function reportRequestError(err: unknown, method: string, route: string) {
  Sentry.withScope((scope) => {
    scope.setTransactionName(`${method} ${route}`);
    scope.setTag('route', route);
    Sentry.captureException(err);
  });
  await Sentry.flush(2000);
}
