'use client';

import { useEffect, useRef, useState } from 'react';
import type { DraftCaption } from '@qademy/shared';
import { VideoView } from '../video/video-view';
import { useT } from '@/components/language';

/**
 * The course picture with a play button that opens the promo video in a dialog (FR-INS-005). Nothing is loaded from
 * YouTube or Vimeo before the button is pressed; closing the dialog (×, Esc or a click beside it) stops the video.
 */
export function PromoVideo({ slug, url, captions, title, children }: { slug: string; url: string; captions: DraftCaption[]; title: string; children: React.ReactNode }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group relative block size-full cursor-pointer" aria-label={t('Watch the promo video of {title}', { title })}>
        {children}
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/25 transition-colors group-hover:bg-black/40">
          <span className="grid size-14 place-items-center rounded-full bg-white text-gray-900 shadow-lg">
            <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
        </span>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-black/60 py-1.5 text-center text-body-sm font-semibold text-white">
          {t('Watch the promo video')}
        </span>
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-label={t('Promo video: {title}', { title })}
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
          className="m-auto w-[min(56rem,calc(100vw-2rem))] overflow-hidden rounded-lg bg-gray-900 p-0 text-white backdrop:bg-black/70"
        >
          <div className="flex items-center gap-3 px-4 py-2">
            <p className="min-w-0 flex-1 truncate font-display text-h4">{title}</p>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t('Close')} className="grid size-9 place-items-center rounded-md text-[22px] leading-none hover:bg-white/15">
              ×
            </button>
          </div>
          <VideoView url={url} title={t('Promo video: {title}', { title })} addressPath={`/catalog/courses/${encodeURIComponent(slug)}/promo-video`} captions={captions} captionsPath={`/promo-subtitles/${encodeURIComponent(slug)}`} autoPlay />
        </dialog>
      )}
    </>
  );
}
