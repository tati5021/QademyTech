'use client';

import { useRef, useState } from 'react';
import { formatBytes, isVideoAddress, takesSubtitles, THUMBNAIL, uploadedVideoId, VIDEO_ADDRESS_HELP, VIDEO_LIMITS, type DraftCaption } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { CourseImage } from '../catalog/course-image';
import { VideoView } from '../video/video-view';
import { TextField } from './clearable';
import { Field, hint, input, label, smallBtn } from './ui';
import { SubtitlesField, type VideoWithSubtitles } from './subtitles-field';
import { VideoUploadField } from './video-upload-field';
import { useT } from '@/components/language';

const MAX_MB = THUMBNAIL.bytes / 1024 ** 2;

/** The course picture (FR-INS-005): uploaded as soon as it is chosen, then saved with the details. Optional. */
export function ThumbnailField({ draftId, value, subcategory, disabled, onChange }: {
  draftId: string;
  value: string | null;
  /** The chosen subcategory's slug, for the drawn picture shown without a thumbnail. */
  subcategory?: string;
  disabled: boolean;
  onChange: (url: string | null) => void;
}) {
  const t = useT();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (file.size > THUMBNAIL.bytes) return setError(t('{name} is {size}; a thumbnail can be at most {value} MB.', { name: file.name, size: formatBytes(file.size), value: MAX_MB }));
    setBusy(true);
    try {
      const body = new FormData();
      body.append('image', file);
      onChange((await apiSend<{ url: string }>('POST', `/studio/drafts/${encodeURIComponent(draftId)}/thumbnail`, body)).url);
    } catch (err) {
      setError(`${file.name}: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-labelledby="d-thumb">
      <p id="d-thumb" className={label}>{t('Thumbnail')}</p>
      <div className="mt-1.5 flex flex-wrap items-start gap-4">
        <div className="aspect-video w-60 shrink-0 overflow-hidden rounded-md border border-border" data-testid="thumbnail-preview">
          <CourseImage thumbnailUrl={value} subcategory={subcategory} />
        </div>
        <div className="min-w-56 flex-1">
          {!disabled && (
            <div className="flex flex-wrap gap-2">
              <input
                ref={picker}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label={t('Choose a thumbnail to upload')}
                tabIndex={-1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void upload(file);
                }}
              />
              <button type="button" className={smallBtn} disabled={busy} onClick={() => picker.current?.click()}>
                {busy ? t('Uploading…') : value ? t('Change thumbnail') : t('Upload a thumbnail')}
              </button>
              {value && !busy && (
                <button type="button" className={smallBtn} onClick={() => onChange(null)}>
                  {t('Remove thumbnail')}
                </button>
              )}
            </div>
          )}
          <p className={hint}>
            {t('Optional: the picture on the course card and the course page. A JPEG, PNG or WebP of {width} × {height} pixels is best (at least {minWidth} × {minHeight}, up to {value} MB); other shapes are cropped to 16:9.', { width: THUMBNAIL.width, height: THUMBNAIL.height, minWidth: THUMBNAIL.minWidth, minHeight: THUMBNAIL.minHeight, value: MAX_MB })}
            {!value && ' ' + t('Without one, the course gets the drawn picture shown here.')}
          </p>
          {error && (
            <p role="alert" className="mt-2 text-caption text-danger-600">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** The promo video (FR-INS-005): an upload or an address, as for a page's video. Optional. */
export function PromoVideoField({ draftId, value, captions, title, disabled, onChange, changeCaptions }: {
  draftId: string;
  value: string;
  captions: DraftCaption[];
  title: string;
  disabled: boolean;
  onChange: (url: string) => void;
  changeCaptions: (fn: (video: VideoWithSubtitles) => void) => void;
}) {
  const t = useT();
  const url = value.trim();
  const uploaded = !!uploadedVideoId(url);
  const valid = isVideoAddress(url);
  const player = valid && (
    <div className="mt-2 max-w-md overflow-hidden rounded-md">
      <VideoView url={url} addressPath={`/studio/drafts/${encodeURIComponent(draftId)}/videos/${uploadedVideoId(url)}/address`} captions={captions} captionsPath={`/course-preview/${encodeURIComponent(draftId)}/subtitles`} title={t('Promo video: {title}', { title })} />
    </div>
  );
  return (
    <Field
      id="d-promo"
      title={t('Promo video')}
      help={t('Optional: a short video that anyone can watch on the course page before enrolling. Upload a file, or give a YouTube or Vimeo address, or the https address of an .m3u8, .mp4 or .webm video you host.')}
    >
      {!uploaded && (
        <TextField
          id="d-promo"
          className={input}
          value={value}
          maxLength={VIDEO_LIMITS.url}
          disabled={disabled}
          placeholder="https://www.youtube.com/watch?v=… or https://…/promo.mp4"
          aria-invalid={!!url && !valid}
          aria-describedby={url && !valid ? 'd-promo-error' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {url && !valid && <p id="d-promo-error" className="mt-1 text-caption text-danger-600">{VIDEO_ADDRESS_HELP}</p>}
      <VideoUploadField draftId={draftId} url={value} what="promo video" disabled={disabled} onChange={(u) => onChange(u ?? '')} whenReady={player} />
      {!uploaded && player}
      {(takesSubtitles(url) || captions.length > 0) && (
        <div className="mt-3">
          <SubtitlesField draftId={draftId} page={{ videoUrl: url, captions }} disabled={disabled} change={changeCaptions} promo />
        </div>
      )}
    </Field>
  );
}
