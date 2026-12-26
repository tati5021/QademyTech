import type { Metadata } from 'next';
import './globals.css';
import { LanguageProvider } from '@/components/language';
import { getSiteLanguage, getT, messagesFor } from '@/lib/i18n';
import { THEME_SCRIPT } from '@/lib/theme';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: t('Qademy: online courses to learn skills that move you forward'), template: '%s | Qademy' },
    description: t('Learn new skills with online video courses from expert instructors. Earn a certificate for every course.'),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [language, t] = await Promise.all([getSiteLanguage(), getT()]);
  return (
    // data-theme is set by the script before the first paint (light or dark, FR-LRN-013), so React must not reset it.
    <html lang={language} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-bg font-sans text-text">
        <a href="#main" className="skip-link">
          {t('Skip to main content')}
        </a>
        <LanguageProvider language={language} messages={messagesFor(language)}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
