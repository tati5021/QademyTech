import Image from 'next/image';
import mark from '@qademy/brand/logos/qademy-mark.svg';
import { getT } from '@/lib/i18n';

/** Centered single-column layout used by the password pages: brand mark, heading, intro, then the form. */
export async function AuthPanel({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  const t = await getT();
  return (
    <div className="flex flex-1 justify-center bg-bg-subtle px-4 py-10 md:py-16">
      <section className="w-full max-w-[480px]">
        <div className="rounded-xl border border-border bg-bg p-6 shadow-sm md:p-10">
          <Image src={mark} alt="" className="size-11" priority />
          <h1 className="mt-5 font-display text-h2">{title}</h1>
          <div className="mt-2 mb-8 text-body text-text-secondary">{intro}</div>
          {children}
        </div>
        <p className="mt-6 text-center text-caption text-text-secondary">{t('© {getFullYear} Qademy. All rights reserved.', { getFullYear: new Date().getFullYear() })}</p>
      </section>
    </div>
  );
}
