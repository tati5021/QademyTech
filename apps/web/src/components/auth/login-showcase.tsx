'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRightIcon, SearchIcon } from '../icons';
import { useT } from '@/components/language';

// SAMPLE: suggestions and promo copy; confirm before launch.
const suggestions = [
  'Quantum computing fundamentals',
  'Python for complete beginners',
  'Prepare for a cloud certification',
  'Machine learning, explained simply',
];

const promo = {
  title: 'New: Learn Quantum Computing',
  body: 'Start with the fundamentals, then write real quantum programs with Qiskit.',
  cta: { label: 'Explore quantum courses', href: '/courses?goal=learn-quantum-computing' },
};

/**
 * Decorative card beside the log-in form: brand shapes on a dotted grid, a search card that cycles
 * through course suggestions, with a button to pause it (it starts paused for reduced motion), and a promo link.
 */
export function LoginShowcase() {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % suggestions.length), 3500);
    return () => clearInterval(timer);
  }, [playing]);

  const current = suggestions[index];
  const upcoming = [1, 2].map((n) => suggestions[(index + n) % suggestions.length]);

  return (
    <div className="relative flex h-full min-h-[560px] flex-col overflow-hidden rounded-xl bg-bg-muted bg-[radial-gradient(var(--gray-300)_1.2px,transparent_1.2px)] [background-size:18px_18px]">
      {/* brand shapes */}
      <div aria-hidden="true">
        <span className="absolute -top-10 left-16 size-36 rounded-full bg-amber-400" />
        <span className="absolute top-10 left-8 size-32 rounded-full bg-teal-600" />
        <span className="absolute top-32 -left-14 size-28 rounded-full bg-gray-900" />
        <span className="absolute top-20 -right-6 flex h-20 w-44 items-center justify-center gap-3 rounded-l-full rounded-br-full bg-teal-700">
          <span className="size-3 rounded-full bg-white" />
          <span className="size-3 rounded-full bg-white" />
          <span className="size-3 rounded-full bg-white" />
        </span>
        <span className="absolute -right-16 -bottom-16 size-64 rounded-full border-[28px] border-white" />
        <span className="absolute right-6 bottom-10 size-16 rounded-full bg-amber-400" />
      </div>

      {/* cycling search suggestions */}
      <div className="relative mx-auto mt-48 w-full max-w-[420px] px-6">
        <Link
          href={`/courses?q=${encodeURIComponent(current)}`}
          className="flex items-center justify-between gap-3 rounded-lg bg-bg px-5 py-4 shadow-md transition-shadow hover:shadow-lg"
        >
          <span key={current} className="min-w-0 text-body text-text motion-safe:animate-[fadein_400ms_ease-out]">
            {t(current)}
          </span>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 text-primary">
            <SearchIcon size={18} />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setPlaying((on) => !on)}
          className="mt-3 ml-5 rounded-md bg-bg px-3 py-1.5 text-caption font-semibold text-text shadow-sm hover:bg-bg-subtle"
        >
          {playing ? t('Pause suggestions') : t('Play suggestions')}
        </button>
        <ul className="mt-4 flex flex-col gap-4 px-5" aria-hidden="true">
          {upcoming.map((s, i) => (
            <li key={s} className={`truncate text-body ${i === 0 ? 'text-text-secondary' : 'text-text-secondary'}`}>
              {t(s)}
            </li>
          ))}
        </ul>
      </div>

      {/* promo */}
      <div className="relative mt-auto px-10 pb-10">
        <p className="font-display text-h3">{t(promo.title)}</p>
        <p className="mt-1 max-w-[380px] text-body text-text-secondary">{t(promo.body)}</p>
        <Link href={promo.cta.href} className="mt-3 inline-flex items-center gap-1 text-label text-primary hover:text-primary-hover hover:underline">
          {t(promo.cta.label)}
          <ArrowRightIcon size={16} />
        </Link>
      </div>
    </div>
  );
}
