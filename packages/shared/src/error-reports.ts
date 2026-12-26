import { scrubLog } from './logs';

/**
 * What a report of an error may contain (NFR-016). Reports go to GlitchTip on Qademy's own server, and say what broke
 * and where in the code: never who it happened to, what they typed, or anything that signs somebody in.
 */

const HIDDEN = '[hidden]';

/** Takes personal data and secrets out of a text. */
export function scrubText(text: string): string {
  return (
    withoutQuery(text)
      // The password in an address such as postgres://name:password@host
      .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@"']+@/gi, `$1${HIDDEN}@`)
      // An address of a page: what follows the ? or # can sign somebody in.
      .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s?#"'<>()]+)[?#][^\s"'<>()]*/gi, '$1')
      .replace(/[^\s@"'<>(){}=:,;[\]]+@[^\s@"'<>(){}=:,;[\]]+\.[^\s@"'<>(){}=:,;[\].]+/g, '[email]')
      .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]{6,}/gi, `$1 ${HIDDEN}`)
      .replace(/\beyJ[\w-]+\.[\w-]+(\.[\w-]*)?/g, HIDDEN)
      .replace(/((?:password|passwd|passcode|secret|token|authorization|cookie|session|signature|otp|api[-_ ]?key)\w*["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&)}\]]+)/gi, `$1${HIDDEN}`)
      // Long random values: keys, hashes and tokens.
      .replace(/\b[0-9a-f]{32,}\b/gi, HIDDEN)
      .replace(/(?<![\w-])(?=[\w-]*[a-z])(?=[\w-]*[A-Z])(?=[\w-]*\d)[\w-]{32,}(?![\w-])/g, HIDDEN)
      // PAN cards, then Indian phone numbers
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[pan]')
      .replace(/(?<![\w.-])(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?![\w-])/g, '[phone]')
      // Addresses of visitors; those of our own network help to find what didn't answer.
      .replace(/(?<![\w.])(?!127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/g, '[ip]')
  );
}

/** Prisma writes the whole query, with the values in it, or lines of our code before what went wrong, which is its last line. */
function withoutQuery(text: string): string {
  const m = /Invalid `([^`(]*)[^`]*` invocation/.exec(text);
  if (!m) return text;
  const last = text.slice(m.index + m[0].length).trim().split('\n').at(-1)!.trim();
  return `${text.slice(0, m.index).trimStart()}Invalid ${m[1]}()${/\w \w/.test(last) ? `: ${last}` : ''}`;
}

/** A page's path without what follows it, and with ids, codes and tokens in it left out: /learn/python-basics/[id] */
export function scrubPath(path: string): string {
  return path
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '')
    .split(/[?#]/)[0]
    .split('/')
    .map((part) => (/^\[+\.{0,3}\w+\]+$|^:\w+$|^\([\w-]+\)$/.test(part) ? part : secretLooking(part) ? '[id]' : part))
    .join('/')
    .slice(0, 300);
}
const secretLooking = (part: string) =>
  part.length > 80 || /[^\w.-]/.test(part) || /^\d+$/.test(part) || (part.length >= 6 && (/[A-Z]/.test(part) || (/\d/.test(part) && !part.includes('-')) || /[0-9a-f]{8}-[0-9a-f]{4}-/i.test(part)));

/** The same problem has the same text, whichever course or person it was about. */
export const problemKey = (text: string) =>
  text
    .replace(/\b(?=\w*\d)(?=\w*[a-z])\w{12,}\b/gi, '*')
    .replace(/\d+/g, '*')
    .slice(0, 300);

interface Frame {
  [key: string]: unknown;
}
/** The parts of a Sentry event used here; GlitchTip accepts the same. */
export interface ErrorEvent {
  [key: string]: unknown;
}
const FRAME_FIELDS = ['filename', 'abs_path', 'module', 'function', 'lineno', 'colno', 'in_app', 'platform', 'pre_context', 'context_line', 'post_context'];
const EVENT_FIELDS = ['event_id', 'timestamp', 'platform', 'level', 'logger', 'environment', 'release', 'sdk', 'type'];
const CONTEXTS = ['runtime', 'os', 'browser', 'device'];

const pick = (from: Record<string, unknown>, fields: string[]) => Object.fromEntries(fields.filter((f) => from[f] !== undefined).map((f) => [f, from[f]]));
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v : []);
const cut = (text: unknown, max: number) => scrubText(String(text ?? '').slice(0, max * 2)).slice(0, max);

/** A new event with only what is on the lists above: what a later version of the library adds is left out too. */
export function scrubEvent<T extends object>(event: T): T {
  const e = event as ErrorEvent;
  const out: ErrorEvent = pick(e, EVENT_FIELDS);
  if (typeof e.message === 'string') out.message = cut(e.message, 2000);
  if (typeof e.transaction === 'string') out.transaction = e.transaction.split(' ').map(scrubPath).join(' ');
  const values = list<Record<string, unknown>>((e.exception as { values?: unknown } | undefined)?.values);
  if (values.length) {
    out.exception = {
      values: values.map((v) => ({
        type: cut(v.type, 100),
        value: cut(v.value, 2000),
        ...(v.mechanism ? { mechanism: pick(v.mechanism as Record<string, unknown>, ['type', 'handled']) } : {}),
        ...(v.stacktrace
          ? {
              stacktrace: {
                frames: list<Frame>((v.stacktrace as { frames?: unknown }).frames).map((f) => {
                  const frame = pick(f, FRAME_FIELDS);
                  for (const k of ['filename', 'abs_path']) if (typeof frame[k] === 'string') frame[k] = (frame[k] as string).split(/[?#]/)[0];
                  return frame;
                }),
              },
            }
          : {}),
      })),
    };
  }
  if (e.tags && typeof e.tags === 'object') out.tags = Object.fromEntries(Object.entries(e.tags).map(([k, v]) => [k, cut(v, 200)]));
  if (e.contexts && typeof e.contexts === 'object') {
    out.contexts = Object.fromEntries(Object.entries(pick(e.contexts as Record<string, unknown>, CONTEXTS)).map(([k, v]) => [k, pick((v ?? {}) as Record<string, unknown>, ['name', 'version'])]));
  }
  const fingerprint = list<unknown>(e.fingerprint);
  if (fingerprint.length) out.fingerprint = fingerprint.map((f) => cut(f, 300));
  return out as T;
}

/** At most `each` reports of one problem and `all` in total every minute, so a failure of everything can't flood the server. */
export function reportLimiter(each = 5, all = 60) {
  let minute = 0;
  let total = 0;
  let seen = new Map<string, number>();
  return (key: string, now = Date.now()): boolean => {
    const m = Math.floor(now / 60_000);
    if (m !== minute) {
      minute = m;
      total = 0;
      seen = new Map();
    }
    const n = seen.get(key) ?? 0;
    if (n >= each || total >= all) return false;
    seen.set(key, n + 1);
    total++;
    return true;
  };
}

export const eventKey = (event: object) => {
  const e = event as ErrorEvent;
  const last = list<Record<string, unknown>>((e.exception as { values?: unknown } | undefined)?.values).at(-1);
  return problemKey(last ? `${last.type}: ${last.value}` : String(e.message ?? ''));
};

/** The settings every server reports with. Without an address (a DSN of GlitchTip) nothing is collected or sent. */
export function errorTracking(dsn: string | undefined, service: 'api' | 'worker' | 'website', env: Record<string, string | undefined>) {
  const address = parseDsn(dsn);
  if (!address) return null;
  const allowed = reportLimiter();
  const logAllowed = reportLimiter(100, 600);
  return {
    dsn: dsn!.trim(),
    environment: env.ERROR_ENVIRONMENT || env.NODE_ENV || 'development',
    release: env.APP_RELEASE || undefined,
    initialScope: { tags: { service } },
    maxBreadcrumbs: 0,
    sendClientReports: false,
    enableLogs: true,
    beforeSendLog: <T extends { message: unknown; attributes?: Record<string, unknown> }>(log: T): T | null => (logAllowed(problemKey(String(log.message))) ? scrubLog(log) : null),
    beforeSend: <T extends object>(event: T): T | null => (allowed(eventKey(event)) ? scrubEvent(event) : null),
  };
}

/** Where reports with this DSN go, https://<key>@<host>/<project>; null when it isn't one. */
export function parseDsn(dsn: string | undefined): { url: string; key: string } | null {
  const m = /^(https?):\/\/([0-9a-f-]+)@([^/\s]+)((?:\/[^/\s]+)*)\/(\d+)$/i.exec((dsn ?? '').trim());
  return m && { url: `${m[1]}://${m[3]}${m[4]}/api/${m[5]}/envelope/`, key: m[2] };
}

// ---- What browsers and the mobile app send to the API, which passes it on ----

export interface ClientError {
  app: 'website' | 'mobile';
  name: string;
  message: string;
  stack: string;
  /** The page's path, with ids and codes left out. */
  page: string;
  /** Such as "android 1.0.0"; empty on the website, where the browser says what it is. */
  platform: string;
}
export const CLIENT_ERROR_MAX = { name: 100, message: 1000, stack: 12_000, page: 300, platform: 60 };
/** One page or one run of the app reports this many problems and no more. */
export const CLIENT_ERRORS_PER_VISIT = 5;

/** A report as it may be passed on, or null when it isn't one. */
export function clientError(body: unknown): ClientError | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.app !== 'website' && b.app !== 'mobile') return null;
  const text = (key: keyof typeof CLIENT_ERROR_MAX) => (typeof b[key] === 'string' ? (b[key] as string).slice(0, CLIENT_ERROR_MAX[key]) : '');
  if (!text('message') && !text('stack')) return null;
  return {
    app: b.app,
    name: text('name').replace(/[^\w.$ -]/g, '') || 'Error',
    message: scrubText(text('message')),
    // The first lines of a stack repeat the message.
    stack: scrubText(text('stack')),
    page: scrubPath(text('page')),
    platform: text('platform').replace(/[^\w. -]/g, ''),
  };
}

/** Not problems of Qademy's: browser extensions, what browsers say about other sites' scripts, and requests people cut off. */
export const notOurs = (name: string, message: string, stack: string) =>
  name === 'AbortError' || /^(Uncaught )?(Script error\.?$|ResizeObserver loop)/i.test(message) || /\b(chrome|moz|safari(-web)?|ms-browser)-extension:\/\//i.test(stack);

/** What to send about an error, once for each problem; null when there is nothing (more) to send. */
export function clientReporter(app: ClientError['app'], platform = '') {
  const sent = new Set<string>();
  return (error: unknown, page: string): ClientError | null => {
    const e = (error && typeof error === 'object' ? error : { message: String(error) }) as { name?: unknown; message?: unknown; stack?: unknown };
    const name = String(e.name ?? 'Error');
    const message = String(e.message ?? '');
    const stack = String(e.stack ?? '');
    if (notOurs(name, message, stack)) return null;
    const report = clientError({ app, name, message, stack, page, platform });
    const key = `${name}: ${problemKey(message)}`;
    if (!report || sent.size >= CLIENT_ERRORS_PER_VISIT || sent.has(key)) return null;
    sent.add(key);
    return report;
  };
}
