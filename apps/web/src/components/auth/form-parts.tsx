/** Pieces shared by the sign-up and log-in forms. */
import { AlertIcon, GitHubMark, GoogleMark } from '../icons';

export const inputBase =
  'h-11 w-full rounded-md border bg-bg px-3 text-body text-text transition-colors placeholder:text-text-secondary hover:border-gray-600 focus:border-focus focus:outline-2 focus:outline-focus';

export const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-6 text-button text-on-primary transition-colors hover:bg-primary-hover';

export const textLink = 'text-primary underline underline-offset-2 hover:text-primary-hover';

export function ErrorText({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-body-sm text-danger-600">
      <AlertIcon size={16} className="mt-0.5 shrink-0" />
      {children}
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
  return (
    <div className="flex items-center gap-3 text-caption font-bold tracking-wider text-text-secondary">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

const providers = [
  { name: 'Google', Mark: GoogleMark },
  { name: 'GitHub', Mark: GitHubMark },
] as const;

/** Google and GitHub buttons side by side. On phones the visible text shortens to the provider name. */
export function SocialButtons({ verb, onChoose }: { verb: 'Sign up with' | 'Continue with'; onChoose: (provider: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {providers.map(({ name, Mark }) => (
        <button
          key={name}
          type="button"
          onClick={() => onChoose(name)}
          aria-label={`${verb} ${name}`}
          className="flex h-12 items-center justify-center gap-2 rounded-md border border-border-strong bg-bg px-3 text-label text-text transition-colors hover:border-primary hover:bg-teal-50"
        >
          <Mark />
          <span aria-hidden="true">
            <span className="hidden sm:inline">{verb} </span>
            {name}
          </span>
        </button>
      ))}
    </div>
  );
}
