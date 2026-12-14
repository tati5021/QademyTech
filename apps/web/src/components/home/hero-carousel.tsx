'use client';

import Link from 'next/link';
import { useState } from 'react';
import { heroSlides } from '@/content/home';
import { ChevronLeftIcon, ChevronRightIcon } from '../icons';
import { HeroArtwork } from './course-thumb';

/** Hero banner with a text card over an illustration; arrows and dots move between slides. */
export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const count = heroSlides.length;
  const go = (i: number) => setIndex((i + count) % count);
  const slide = heroSlides[index];

  return (
    <section aria-roledescription="carousel" aria-label="Highlights" className="mx-auto max-w-page px-4 pt-4 md:px-6 md:pt-6">
      <div className="relative">
        <div
          className="grid overflow-hidden rounded-lg bg-teal-100 md:min-h-[380px] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}`}
        >
          <div className="order-2 flex items-center p-4 md:order-1 md:px-12 md:py-10">
            <div className="max-w-[440px] rounded-lg bg-bg p-6 shadow-lg md:p-8">
              <h1 className="font-display text-h2 md:text-h1">{slide.title}</h1>
              <p className="mt-3 text-body text-text-secondary md:text-body-lg">{slide.body}</p>
              <Link
                href={slide.cta.href}
                className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary transition-colors hover:bg-primary-hover"
              >
                {slide.cta.label}
              </Link>
            </div>
          </div>
          <div className="order-1 h-48 md:order-2 md:h-auto">
            <HeroArtwork art={slide.art} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => go(index - 1)}
          className="absolute top-1/2 -left-2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
          aria-label="Previous slide"
        >
          <ChevronLeftIcon size={24} />
        </button>
        <button
          type="button"
          onClick={() => go(index + 1)}
          className="absolute top-1/2 -right-2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-gray-900 text-white shadow-md transition-colors hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 md:grid"
          aria-label="Next slide"
        >
          <ChevronRightIcon size={24} />
        </button>
      </div>

      <div className="mt-4 flex justify-center gap-2">
        {heroSlides.map((s, i) => (
          <button
            key={s.title}
            type="button"
            onClick={() => go(i)}
            className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-primary' : 'w-2 bg-gray-300 hover:bg-gray-400'}`}
            aria-label={`Show slide ${i + 1}: ${s.title}`}
            aria-current={i === index}
          />
        ))}
      </div>
    </section>
  );
}
