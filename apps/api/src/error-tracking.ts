import { ArgumentsHost, Catch, ConsoleLogger, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { defaultStackParser as browserStackParser } from '@sentry/browser';
import * as Sentry from '@sentry/node';
import { errorTracking, logLine, logsAsJson, logText, parseDsn, problemKey, reportLimiter, eventKey, scrubEvent, scrubPath, type ClientError, type LogLevel } from '@qademy/shared';
import { randomUUID } from 'node:crypto';
import { requestNumber, type Answered } from './modules/system/request-log';

/** Reports errors to GlitchTip on our own server (NFR-016), when ERROR_DSN_API says where it is. */
export function startErrorTracking(env: NodeJS.ProcessEnv = process.env) {
  const settings = errorTracking(env.ERROR_DSN_API, 'api', env);
  if (!settings) return;
  Sentry.initWithoutDefaultIntegrations({
    ...settings,
    integrations: [
      Sentry.linkedErrorsIntegration(),
      Sentry.contextLinesIntegration(),
      Sentry.onUncaughtExceptionIntegration(),
      // As Node does by itself: report it, then stop.
      Sentry.onUnhandledRejectionIntegration({ mode: 'strict' }),
    ],
  });
}

const json = logsAsJson(process.env);
/** One line of the log: printed as JSON on a live site, and kept in GlitchTip, where all programs' logs can be searched. */
function writeLog(level: LogLevel, message: string, more: Record<string, string | number | undefined>) {
  const request = requestNumber();
  if (json) process.stdout.write(`${logLine('api', level, message, { ...more, request })}\n`);
  Sentry.logger[level](message, { service: 'api', ...more, ...(request ? { request } : {}) });
}
/** Nest gives the name of the class last. */
const placeOf = (rest: unknown[]) => (typeof rest.at(-1) === 'string' ? (rest.at(-1) as string) : 'API');

/** Requests that failed or took over 2 seconds go to GlitchTip; on a live site every one is printed. */
export function logRequest({ route, status, ms }: Answered, request: string) {
  const level = status >= 500 ? 'error' : ms > 2000 ? 'warn' : 'info';
  if (json) process.stdout.write(`${logLine('api', level, `${route} ${status}`, { context: 'request', route, status, ms, request })}\n`);
  if (level !== 'info') Sentry.logger[level](`${route} ${status} in ${ms} ms`, { service: 'api', context: 'request', route, status, ms, request });
}

/** Everything the API logs as an error is reported too: those are failures somebody has to look at. */
export class ReportingLogger extends ConsoleLogger {
  override log(message: unknown, ...rest: unknown[]) {
    if (!json) super.log(message, ...rest);
    writeLog('info', logText([message]), { context: placeOf(rest) });
  }
  override warn(message: unknown, ...rest: unknown[]) {
    if (!json) super.warn(message, ...rest);
    writeLog('warn', logText([message]), { context: placeOf(rest) });
  }
  override error(message: unknown, ...rest: unknown[]) {
    if (!json) super.error(message, ...rest);
    writeLog('error', logText([message]), { context: placeOf(rest) });
    const place = placeOf(rest);
    if (message instanceof Error) Sentry.captureException(message, { tags: { place, ...tagged() } }); // once: the filter below may have reported it
    else Sentry.captureEvent({ message: String(message), level: 'error', tags: { place, ...tagged() }, fingerprint: ['log', place, problemKey(String(message))] });
  }
}

/** The request's number, to find its log lines by. */
const tagged = () => {
  const request = requestNumber();
  return request ? { request } : {};
};

interface Req {
  method?: string;
  path?: string;
  route?: { path?: unknown };
}
const statusOf = (err: unknown) => {
  if (err instanceof HttpException) return err.getStatus();
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' ? status : 500;
};

/** Reports requests that failed because of a fault, with their route; the answer is Nest's own. */
@Catch()
export class ReportingFilter extends BaseExceptionFilter {
  override catch(err: unknown, host: ArgumentsHost) {
    // 502 and 503 are given on purpose, when a payment provider or Zoom doesn't answer.
    if (host.getType() === 'http' && statusOf(err) === 500) {
      const req = host.switchToHttp().getRequest<Req>();
      const route = typeof req.route?.path === 'string' ? req.route.path : scrubPath(req.path ?? '');
      Sentry.withScope((scope) => {
        scope.setTransactionName(`${req.method} ${route}`);
        scope.setTag('route', `${req.method} ${route}`);
        scope.setTags(tagged());
        Sentry.captureException(err);
      });
    }
    super.catch(err, host);
  }
}

const allowed = reportLimiter(20, 120);

/** Passes on an error of the website in somebody's browser, or of the mobile app. */
export async function forwardClientError(report: ClientError, userAgent = '', env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const to = parseDsn(report.app === 'mobile' ? env.ERROR_DSN_MOBILE : env.ERROR_DSN_WEBSITE);
  if (!to) return;
  const frames = browserStackParser(report.stack);
  const event = scrubEvent({
    event_id: randomUUID().replace(/-/g, ''),
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: env.ERROR_ENVIRONMENT || env.NODE_ENV || 'development',
    release: env.APP_RELEASE || undefined,
    transaction: report.page,
    exception: { values: [{ type: report.name, value: report.message, ...(frames.length ? { stacktrace: { frames } } : {}) }] },
    tags: { service: report.app === 'mobile' ? 'mobile' : 'browser', page: report.page, ...(report.platform ? { platform: report.platform } : {}), ...(browserName(userAgent) ? { browser: browserName(userAgent) } : {}) },
  });
  if (!allowed(eventKey(event))) return;
  const body = [{ event_id: event.event_id, sent_at: new Date().toISOString() }, { type: 'event' }, event].map((part) => JSON.stringify(part)).join('\n');
  const res = await fetch(to.url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-sentry-envelope', 'x-sentry-auth': `Sentry sentry_version=7, sentry_client=qademy/1.0, sentry_key=${to.key}` },
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`GlitchTip answered ${res.status}`);
}

/** "Chrome 140": enough to repeat the problem, and nothing that tells two people apart. */
export function browserName(userAgent: string): string {
  for (const [name, at] of [['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[\d.]* .*Safari\//]] as const) {
    const m = at.exec(userAgent);
    if (m) return `${name} ${m[1]}`;
  }
  return '';
}
