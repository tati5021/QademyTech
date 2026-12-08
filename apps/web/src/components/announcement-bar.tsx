'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { announcement } from '@/content/home';
import { CloseIcon } from './icons';

const STORAGE_KEY = 'qademy:announcement-dismissed';

/** The thin promo row above the header. Dismissal is remembered in this browser for this message. */
export function AnnouncementBar() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === announcement.text) setHidden(true);
  }, []);

  if (hidden) return null;

  return (
    <div className="relative bg-teal-50 text-teal-800">
      <p className="mx-auto max-w-page px-12 py-2.5 text-center text-body-sm">
        <span className="font-semibold">{announcement.text}</span>{' '}
        <Link href={announcement.href} className="font-bold underline underline-offset-2 hover:text-primary-hover">
          {announcement.linkLabel}
        </Link>
      </p>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(STORAGE_KEY, announcement.text);
          setHidden(true);
        }}
        className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-teal-800 hover:bg-teal-100"
        aria-label="Dismiss announcement"
      >
        <CloseIcon size={18} />
      </button>
    </div>
  );
}
