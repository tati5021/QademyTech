import Image from 'next/image';
import Link from 'next/link';
import logo from '@qademy/brand/logos/qademy-logo.svg';

const navLink = 'text-label text-text transition-colors hover:text-primary';
const button = 'h-10 items-center rounded-md px-4 text-button transition-colors';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg">
      <nav className="mx-auto flex h-16 max-w-page items-center gap-4 px-4 md:h-18 md:gap-6 md:px-6">
        <Link href="/" className="shrink-0" aria-label="Qademy home">
          <Image src={logo} alt="Qademy" className="h-7 w-auto md:h-8" priority />
        </Link>
        <div className="hidden items-center gap-6 md:flex">
          <Link href="/courses" className={navLink}>
            Courses
          </Link>
          <Link href="/my-learning" className={navLink}>
            My learning
          </Link>
          <Link href="/instructor" className={navLink}>
            Teach on Qademy
          </Link>
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <Link href="/cart" className={`${navLink} mr-2`}>
            Cart
          </Link>
          <Link href="/login" className={`${button} hidden border border-text text-text hover:bg-bg-muted sm:inline-flex`}>
            Log in
          </Link>
          <Link href="/signup" className={`${button} inline-flex bg-primary text-on-primary hover:bg-primary-hover`}>
            Sign up
          </Link>
        </div>
      </nav>
    </header>
  );
}
