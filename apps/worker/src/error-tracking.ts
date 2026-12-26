import * as Sentry from '@sentry/node';
import { errorTracking, logsAsJson, takeOverConsole } from '@qademy/shared';

/** Reports failed jobs to GlitchTip on our own server (NFR-016), when ERROR_DSN_WORKER says where it is. */
export function startErrorTracking(env: NodeJS.ProcessEnv = process.env) {
  const settings = errorTracking(env.ERROR_DSN_WORKER, 'worker', env);
  takeOverConsole(console, 'worker', { json: logsAsJson(env), write: (line) => process.stdout.write(line), send: (level, message) => Sentry.logger[level](message, { service: 'worker' }) });
  if (!settings) return;
  Sentry.initWithoutDefaultIntegrations({
    ...settings,
    integrations: [Sentry.linkedErrorsIntegration(), Sentry.contextLinesIntegration(), Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration({ mode: 'strict' })],
  });
}

/** A failure somebody has to look at, in one kind of job. */
export function reportError(err: unknown, queue: string) {
  Sentry.withScope((scope) => {
    scope.setTransactionName(queue);
    scope.setTag('queue', queue);
    Sentry.captureException(err);
  });
}

/** Whether a failed job won't be tried again; only then is it reported. */
export const givenUp = (job: { attemptsMade: number; opts: { attempts?: number } } | undefined, err: Error) =>
  !job || err.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? 1);

export const flushErrors = () => Sentry.close(2000);
