import { scrubText } from './error-reports';

/**
 * Logs in one form for every program (NFR-016): a line of JSON each, with the time, level, program and, in the API, the
 * number of the request. Emails, tokens and the like are taken out. While developing they stay as people read them.
 */
export type LogLevel = 'info' | 'warn' | 'error';

export const logsAsJson = (env: Record<string, string | undefined>) => (env.LOG_FORMAT ? env.LOG_FORMAT.trim().toLowerCase() === 'json' : env.NODE_ENV === 'production');

export const logLine = (service: string, level: LogLevel, message: string, more: Record<string, string | number | undefined> = {}, now = new Date()) =>
  JSON.stringify({ time: now.toISOString(), level, service, ...more, message: scrubText(message).slice(0, 8000) });

export const logText = (args: unknown[]) =>
  args
    .map((a) => {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return a.stack ?? a.message;
      try {
        return JSON.stringify(a) ?? String(a);
      } catch {
        return String(a);
      }
    })
    .join(' ');

type Print = (...args: unknown[]) => void;
interface Console {
  log: Print;
  info: Print;
  warn: Print;
  error: Print;
}
/** Makes a program that writes with console.log and the like write such lines, and passes each on to `send`. */
export function takeOverConsole(target: Console, service: string, options: { json: boolean; write: (line: string) => void; send?: (level: LogLevel, message: string) => void }): void {
  for (const [method, level] of [['log', 'info'], ['info', 'info'], ['warn', 'warn'], ['error', 'error']] as const) {
    const before = target[method].bind(target);
    target[method] = (...args: unknown[]) => {
      if (options.json) options.write(`${logLine(service, level, logText(args))}\n`);
      else before(...args);
      try {
        options.send?.(level, logText(args));
      } catch {
        // A log line must never be what breaks a program.
      }
    };
  }
}

const KEPT_WITH_LOGS = ['service', 'request', 'context', 'route', 'status', 'ms'];
/** A log on its way to GlitchTip, with only what is on the list. */
export function scrubLog<T extends { message: unknown; attributes?: Record<string, unknown> }>(log: T): T {
  const kept = Object.entries(log.attributes ?? {}).filter(([k]) => KEPT_WITH_LOGS.includes(k) || /^sentry\.(environment|release|sdk\.)/.test(k));
  return { ...log, message: scrubText(String(log.message)).slice(0, 4000), attributes: Object.fromEntries(kept) };
}
