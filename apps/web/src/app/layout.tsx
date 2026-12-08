import type { Metadata } from 'next';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Qademy', template: '%s | Qademy' },
  description: 'Learn new skills with online courses from expert instructors.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg font-sans text-text">
        <SiteHeader />
        <main className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">{children}</main>
      </body>
    </html>
  );
}
