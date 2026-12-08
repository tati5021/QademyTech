import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Qademy: online courses to learn skills that move you forward', template: '%s | Qademy' },
  description: 'Learn new skills with online video courses from expert instructors. Earn a certificate for every course.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-bg font-sans text-text">
        {children}
      </body>
    </html>
  );
}
