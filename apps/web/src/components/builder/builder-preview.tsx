'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { DraftStatus, PlayerMessage } from '@qademy/shared';
import { StatusBadge } from './ui';
import { RefreshButton } from '@/components/refresh-button';
import { useT } from '@/components/language';

/**
 * An instructor's preview of their course: the draft in the real course player, under a slim bar with the way back
 * to the course builder. The player tells this page which page it shows (postMessage, same origin), so Back to the
 * course builder opens the builder on that page, and a reload keeps it (?page=).
 */
export function BuilderPreview({ id, title, status, isUpdate, page }: { id: string; title: string; status: DraftStatus; isUpdate: boolean; page: string | null }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [current, setCurrent] = useState(page);
  const [src] = useState(`/course-preview/${encodeURIComponent(id)}/index.html${page ? `#${encodeURIComponent(page)}` : ''}`);

  useEffect(() => {
    const onMessage = (e: MessageEvent<PlayerMessage>) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== 'qademy:page') return;
      setCurrent(e.data.pageId);
      const url = new URL(window.location.href);
      url.searchParams.set('page', e.data.pageId);
      window.history.replaceState(window.history.state, '', url);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const back = `/instructor/courses/${encodeURIComponent(id)}${current ? `?page=${encodeURIComponent(current)}` : ''}`;

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-bg px-3 md:px-4">
        <Link href={back} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-body-sm font-semibold text-on-primary hover:bg-primary-hover">
          {t('← Back to course builder')}
        </Link>
        <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
        <span className="min-w-0 truncate font-display text-card-title">{title}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <span className="hidden rounded-sm bg-amber-100 px-2 py-0.5 text-caption font-bold text-amber-900 sm:inline" title={t('Every page is open and nothing is recorded. Learners don\'t see this version until it is published.')}>
            {t('Preview')}
          </span>
          <StatusBadge status={status} isUpdate={isUpdate} />
          <RefreshButton />
        </span>
      </header>
      <iframe ref={frame} src={src} title={t('{title}: preview', { title })} className="block w-full flex-1 border-0" allow="clipboard-write; fullscreen" />
    </>
  );
}
