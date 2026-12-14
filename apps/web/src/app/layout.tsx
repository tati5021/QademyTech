import type { Metadata } from 'next';
import './globals.css';
import { THEME_SCRIPT } from '@/lib/theme';

export const metadata: Metadata = {
  title: { default: 'Qademy: online courses to learn skills that move you forward', template: '%s | Qademy' },
  description: 'Learn new skills with online video courses from expert instructors. Earn a certificate for every course.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set by the script before the first paint (light or dark, FR-LRN-013), so React must not reset it.
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-bg font-sans text-text">
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
