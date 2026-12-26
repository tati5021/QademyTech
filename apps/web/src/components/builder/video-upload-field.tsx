'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBytes, isVideoUploadType, MAX_VIDEO_UPLOAD_BYTES, uploadedVideoId, VIDEO_ACCEPT, VIDEO_UPLOAD, type UploadedVideo } from '@qademy/shared';
import { ApiError, apiPutBytes, apiSend } from '@/lib/api';
import { hint, smallBtn } from './ui';
import { useT } from '@/components/language';

/** The size limit in GB, as instructors read it (4 GB, not 4096 MB). */
const MAX_GB = MAX_VIDEO_UPLOAD_BYTES / 1024 ** 3;
/** How often a video being processed is checked on. */
const POLL_MS = 3000;
/** How many times a piece is sent again after the connection drops, before the upload stops. */
const RETRIES = 4;

const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/**
 * Upload a video for a reading page (FR-INS-003), or the course's promo video (FR-INS-005). The file goes to the API in pieces (so files up to 4 GB upload
 * without trouble, and a dropped connection only resends one piece); the worker then transcodes it to HLS at 360p,
 * 720p and 1080p. Once uploaded, the page's video is the stream's address, and this shows how processing is going.
 * A course can be submitted only when its videos are ready.
 */
export function VideoUploadField({
  draftId,
  startPath = `/studio/drafts/${encodeURIComponent(draftId)}/videos`,
  url,
  what = 'video',
  disabled,
  onChange,
  whenReady,
}: {
  draftId: string;
  /** Where an upload is started, when not for a draft: a live class's recording (FR-ADV-004). */
  startPath?: string;
  /** The video's address now: an uploaded one is followed here, any other hides the upload button. */
  url: string | undefined;
  /** What the buttons call it. */
  what?: string;
  disabled: boolean;
  /** The uploaded video's address, or undefined when it is removed. */
  onChange: (url: string | undefined) => void;
  /** Shown under the status once the video can be played. */
  whenReady?: React.ReactNode;
}) {
  const t = useT();
  const videoId = uploadedVideoId(url?.trim());
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [sending, setSending] = useState<{ name: string; size: number; received: number } | null>(null);
  const [video, setVideo] = useState<UploadedVideo | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Follow the page's uploaded video: once, and then every few seconds while it is being processed.
  useEffect(() => {
    if (!videoId) {
      setVideo(null);
      return;
    }
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const v = await apiSend<UploadedVideo>('GET', `/studio/videos/${videoId}`);
        if (stop) return;
        setVideo(v);
        if (v.status === 'PROCESSING') timer = setTimeout(check, POLL_MS);
      } catch (err) {
        if (!stop) setVideo(null);
        if (!stop && err instanceof ApiError && err.status === 404) setError(t('This uploaded video was not found. Upload it again.'));
      }
    };
    void check();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [videoId]);

  // An upload stops when the page is left.
  useEffect(() => () => abort.current?.abort(), []);

  async function upload(file: File) {
    setError(null);
    if (!isVideoUploadType(file.name)) {
      setError(t('{name}: upload a video file ({join}).', { name: file.name, join: VIDEO_UPLOAD.extensions.map((e) => `.${e}`).join(', ') }));
      return;
    }
    if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
      setError(t('{name} is {size}; a video can be at most {value} GB.', { name: file.name, size: formatBytes(file.size), value: MAX_GB }));
      return;
    }
    if (!file.size) {
      setError(t('{name} is empty.', { name: file.name }));
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setSending({ name: file.name, size: file.size, received: 0 });
    let started: (UploadedVideo & { chunkBytes: number }) | null = null;
    try {
      started = await apiSend<UploadedVideo & { chunkBytes: number }>('POST', startPath, { name: file.name, size: file.size });
      let at = 0;
      let tries = 0;
      let last: UploadedVideo = started;
      while (at < file.size) {
        if (ctrl.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        try {
          last = await apiPutBytes<UploadedVideo>(`/studio/videos/${started.id}/content?offset=${at}`, file.slice(at, at + started.chunkBytes), ctrl.signal);
          at = last.received;
          tries = 0;
        } catch (err) {
          // The API says where it has got to: carry on from there.
          const received = err instanceof ApiError ? (err.body as { received?: number }).received : undefined;
          if (err instanceof ApiError && err.status === 409 && typeof received === 'number') {
            at = received;
            continue;
          }
          if ((err as Error).name === 'AbortError' || err instanceof ApiError || ++tries > RETRIES) throw err;
          await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
        }
        setSending({ name: file.name, size: file.size, received: at });
      }
      setVideo(last);
      onChange(last.url);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setError(null);
      } else {
        setError(`${file.name}: ${(err as Error).message}`);
      }
      // Throw away what was sent of a stopped upload.
      if (started) void apiSend('DELETE', `/studio/videos/${started.id}`).catch(() => {});
    } finally {
      abort.current = null;
      setSending(null);
    }
  }

  function removeVideo() {
    if (video?.status === 'FAILED') void apiSend('DELETE', `/studio/videos/${video.id}`).catch(() => {});
    onChange(undefined);
    setVideo(null);
    setError(null);
  }

  const pct = sending ? Math.floor((sending.received / sending.size) * 100) : 0;

  return (
    <div className="mt-2">
      {sending ? (
        <div className="rounded-md border border-border p-3">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-body-sm">
              {t('Uploading {name}: {received} of {size}', { name: sending.name, received: formatBytes(sending.received), size: formatBytes(sending.size) })}
            </span>
            <button type="button" className={smallBtn} onClick={() => abort.current?.abort()}>
              {t('Cancel')}
            </button>
          </div>
          <progress className="mt-2 h-2 w-full accent-primary" max={100} value={pct} aria-label={t('Uploading {name}', { name: sending.name })} aria-valuetext={`${pct}%`} />
        </div>
      ) : video ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-body-sm" aria-live="polite">
          <span className="min-w-0 flex-1">
            <span className="font-semibold">{video.name}</span> ({formatBytes(video.size)}
            {video.durationSeconds ? `, ${clock(video.durationSeconds)}` : ''}):{' '}
            {video.status === 'READY' && <span className="text-success-600">{t('ready in {join}', { join: video.renditions.map((h) => `${h}p`).join(', ') })}</span>}
            {video.status === 'PROCESSING' && (
              <span>
                {t('processing')}{video.progress ? ` (${video.progress}%)` : t(', waiting to start')}{t('. It plays here when it is ready; you can keep working.')}
              </span>
            )}
            {video.status === 'UPLOADING' && <span className="text-danger-600">{t('the upload did not finish. Remove it and upload the file again.')}</span>}
            {video.status === 'FAILED' && <span className="text-danger-600">{t('could not be processed.')}{' '}{video.error}</span>}
          </span>
          {!disabled && (
            <button type="button" className={smallBtn} onClick={removeVideo}>
              {t('Remove {what}', { what: t(what) })}
            </button>
          )}
          {video.status === 'PROCESSING' && <progress className="h-2 w-full accent-primary" max={100} value={video.progress} aria-label={t('Processing {name}', { name: video.name })} />}
        </div>
      ) : (
        !disabled &&
        !url?.trim() && (
          <>
            <input
              ref={picker}
              type="file"
              accept={VIDEO_ACCEPT}
              className="sr-only"
              aria-label={what === 'video' ? t('Choose a video file to upload') : t('Choose a {what} to upload', { what: t(what) })}
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void upload(file);
              }}
            />
            <button type="button" className={smallBtn} onClick={() => picker.current?.click()}>
              {what === 'video' ? t('Upload a video file') : t('Upload a {what}', { what: t(what) })}
            </button>
            <p className={hint}>{t('MP4, MOV, WebM, MKV or AVI, up to {value} GB. Qademy converts it to 360p, 720p and 1080p for smooth playback on any connection.', { value: MAX_GB })}</p>
          </>
        )
      )}
      {!sending && video?.status === 'READY' && whenReady}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
