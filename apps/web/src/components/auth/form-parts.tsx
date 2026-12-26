'use client';

/** Pieces shared by the sign-up, log-in and password-reset forms. */
import { passwordRules, type OAuthProviderId, type OAuthProviderInfo, type PasswordRuleId } from '@qademy/shared';
import { AlertIcon, CheckIcon, CloseIcon, GitHubMark, GoogleMark, LinkedInMark } from '../icons';
import { useT } from '@/components/language';

export const inputBase =
  'h-11 w-full rounded-md border bg-bg px-3 text-body text-text transition-colors placeholder:text-text-secondary hover:border-text-secondary focus:border-focus focus:outline-2 focus:outline-focus';

export const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-6 text-button text-on-primary transition-colors hover:bg-primary-hover';

export const textLink = 'text-primary underline underline-offset-2 hover:text-primary-hover';

/** What to correct. A message still in English, such as one of the API's, is translated here. */
export function ErrorText({ id, children }: { id: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <p id={id} className="flex items-start gap-1.5 text-body-sm text-danger-600">
      <AlertIcon size={16} className="mt-0.5 shrink-0" />
      {typeof children === 'string' ? t(children) : children}
    </p>
  );
}

export function StatusNote({ tone = 'info', children }: { tone?: 'info' | 'success'; children: React.ReactNode }) {
  const styles = tone === 'success' ? 'border-success-600/30 bg-success-50' : 'border-info-600/30 bg-info-50';
  return (
    <p role="status" className={`rounded-md border px-3 py-2 text-body-sm text-text ${styles}`}>
      {children}
    </p>
  );
}

export function OrDivider({ label = 'OR' }: { label?: string }) {
  const t = useT();
  return (
    <div className="flex items-center gap-3 text-caption font-bold tracking-wider text-text-secondary">
      <span className="h-px flex-1 bg-border" />
      {t(label)}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

const MARKS: Record<OAuthProviderId, (p: { size?: number }) => React.ReactElement> = { google: GoogleMark, linkedin: LinkedInMark, github: GitHubMark };

/** A problem shown at the top of a form (for example a social sign-in that did not work). */
export function AlertNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md border border-danger-600/30 bg-danger-50 px-3 py-2 text-body-sm text-text">
      <AlertIcon size={16} className="mt-0.5 shrink-0 text-danger-600" />
      {children}
    </p>
  );
}

/**
 * Sign in with Google, LinkedIn or GitHub (FR-ACC-002): links to /auth/oauth/<provider>/start, which goes to the
 * provider and back. Only the providers the API offers are shown; on phones the text shortens to the provider name.
 */
export function SocialButtons({
  verb,
  providers,
  next,
  from,
}: {
  verb: 'Sign up with' | 'Continue with';
  providers: OAuthProviderInfo[];
  next: string | null;
  from: 'login' | 'signup';
}) {
  const t = useT();
  if (!providers.length) return null;
  const cols = providers.length === 1 ? 'grid-cols-1' : providers.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
  return (
    <div className={`grid gap-3 ${cols}`}>
      {providers.map(({ id, name }) => {
        const Mark = MARKS[id];
        const q = new URLSearchParams({ from });
        if (next) q.set('next', next);
        const label = t(verb === 'Sign up with' ? 'Sign up with {name}' : 'Continue with {name}', { name });
        return (
          <a
            key={id}
            href={`/auth/oauth/${id}/start?${q}`}
            aria-label={label}
            className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-border-strong bg-bg px-3 py-1 text-label text-text transition-colors hover:border-primary hover:bg-teal-50"
          >
            <Mark />
            <span aria-hidden="true">
              <span className={providers.length > 2 ? 'hidden xl:inline' : 'hidden sm:inline'}>{label}</span>
              <span className={providers.length > 2 ? 'xl:hidden' : 'sm:hidden'}>{name}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

/**
 * The password rules as a checklist: each starts with a red ✗ and turns into a green ✓ once met.
 * Rules only the server can check (password history) stay ✗ with a note; `serverFailed` lists rules the
 * server rejected, which are shown in bold red.
 */
export function PasswordRulesList({
  id,
  password,
  include = passwordRules.map((r) => r.id),
  serverFailed = [],
}: {
  id: string;
  password: string;
  include?: PasswordRuleId[];
  serverFailed?: string[];
}) {
  const t = useT();
  const rules = passwordRules.filter((r) => include.includes(r.id));
  return (
    <ul id={id} aria-label={t('Password rules')} className="flex flex-col gap-1.5">
      {rules.map((rule) => {
        const met = rule.test ? rule.test(password) && !serverFailed.includes(rule.id) : false;
        const rejected = serverFailed.includes(rule.id);
        return (
          <li key={rule.id} className={`flex items-start gap-2 text-body-sm ${met ? 'text-success-600' : rejected ? 'font-bold text-danger-600' : 'text-text-secondary'}`}>
            <span
              aria-hidden="true"
              className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-bg ${met ? 'bg-success-600' : 'bg-danger-600'}`}
            >
              {met ? <CheckIcon size={11} strokeWidth={3} /> : <CloseIcon size={10} strokeWidth={3} />}
            </span>
            <span>
              {t(rule.label)}
              {!rule.test && !rejected && <span className="text-text-secondary">{' '}{t('(checked when you save)')}</span>}
              <span className="sr-only">{met ? ' ' + t('(met)') : ' ' + t('(not met)')}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
