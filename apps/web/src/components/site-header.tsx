import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/" className="text-xl font-bold text-blue-800">
          Qademy
        </Link>
        <Link href="/courses">Courses</Link>
        <Link href="/my-learning">My learning</Link>
        <Link href="/instructor">Teach</Link>
        <div className="ml-auto flex gap-4">
          <Link href="/cart">Cart</Link>
          <Link href="/login">Log in</Link>
          <Link href="/signup" className="rounded bg-blue-800 px-3 py-1 text-white">
            Sign up
          </Link>
        </div>
      </nav>
    </header>
  );
}
