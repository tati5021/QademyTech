import Image from 'next/image';
import Link from 'next/link';
import logo from '@qademy/brand/logos/qademy-logo.svg';

const barLink = 'rounded-md px-3 py-2 text-body-sm text-text transition-colors hover:bg-teal-100 hover:text-teal-800';

/** Focused layout for sign-up and log-in: a slim top bar instead of the full site header and footer. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-border bg-bg">
        <div className="flex h-14 items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/" aria-label="Qademy home" className="shrink-0">
            <Image src={logo} alt="Qademy" className="h-6 w-auto" priority />
          </Link>
          <nav aria-label="Quick links" className="flex items-center gap-1">
            <Link href="/courses" className={barLink}>
              Explore courses
            </Link>
            <Link href="/instructor" className={`${barLink} hidden sm:block`}>
              Teach on Qademy
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  );
}
