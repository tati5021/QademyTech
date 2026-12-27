'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadedSubtitles, uploadedVideoId, videoEmbedUrl, videoFileKind, type DraftCaption } from '@qademy/shared';
import { useConsent } from '@/lib/consent';
import { signedVideoSource } from '@/lib/signed-video';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const NO_CAPTIONS: DraftCaption[] = [];

/**
 * The captions as addresses of this page's own, for <track>: a browser loads subtitles from another site only for a video
 * it may read from there too, which many aren't. Any that can't be loaded are left out. Uploaded ones are at `path`.
 */
function useTracks(captions: DraftCaption[], path: string | undefined) {
  const [tracks, setTracks] = useState<{ lang: string; label: string; src: string }[]>([]);
  const key = JSON.stringify(captions);
  useEffect(() => {
    let stop = false;
    let made: string[] = [];
    void Promise.all(
      (JSON.parse(key) as DraftCaption[]).map(async ({ lang, label, url }) => {
        const file = uploadedSubtitles(url);
        const at = file ? path && `${path}/${file}` : url;
        const load = () => (at ? fetch(at, { credentials: file ? 'same-origin' : 'omit' }).catch(() => null) : null);
        let res = await load();
        // In the builder, subtitles uploaded a moment ago can be read once the draft has saved itself.
        for (let i = 0; i < 6 && !stop && res?.status === 404 && at && at.startsWith('/course-preview/'); i++) {
          await new Promise((r) => setTimeout(r, 1500));
          res = await load();
        }
        return res?.ok ? { lang, label, text: await res.text() } : null;
      }),
    ).then((all) => {
      if (stop) return;
      const loaded = all.flatMap((c) => (c ? [{ lang: c.lang, label: c.label, src: URL.createObjectURL(new Blob([c.text], { type: 'text/vtt' })) }] : []));
      made = loaded.map((c) => c.src);
      setTracks(loaded);
    });
    return () => {
      stop = true;
      made.forEach((src) => URL.revokeObjectURL(src));
    };
  }, [key, path]);
  return tracks;
}

/**
 * A video at any address a course can use (isVideoAddress), filling its 16:9 box: YouTube and Vimeo in their own
 * embedded players, a file or an HLS stream (hosted or uploaded) in the browser's. Streams play through hls.js, loaded
 * only when one is shown, except where the browser plays them itself (Safari). Nothing is shown for any other address.
 * YouTube and Vimeo are asked for nothing until the person allows their cookies or this one video (NFR-005).
 * An uploaded video plays from a signed address (NFR-002), which the API gives at `addressPath` to those who may watch.
 * `captions` (not for YouTube and Vimeo, which have their own) are chosen in the player's menu; uploaded ones load from `captionsPath`.
 */
export function VideoView({ url, title, addressPath, autoPlay = false, captions = NO_CAPTIONS, captionsPath }: { url: string; title: string; addressPath: string; autoPlay?: boolean; captions?: DraftCaption[]; captionsPath?: string }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const allowed = useConsent()?.videos;
  const [shown, setShown] = useState('');
  const embed = videoEmbedUrl(url);
  const kind = embed ? null : videoFileKind(url);
  const tracks = useTracks(kind ? captions : NO_CAPTIONS, captionsPath);

  useEffect(() => {
    setFailed(false);
    const el = video.current;
    if (kind !== 'hls' || !el) return;
    let stop = false;
    let close: (() => void) | undefined;
    const signed = uploadedVideoId(url) ? signedVideoSource(addressPath) : null;
    void import('hls.js')
      .then(async ({ default: Hls }) => {
        if (stop) return;
        if (!Hls.isSupported()) {
          const src = signed ? await signed() : url;
          if (!stop) el.src = src;
          return;
        }
        const hls = new Hls(signed ? { xhrSetup: async (xhr, at) => xhr.open('GET', (await signed()).replace(/[^/]*$/, at.split('/').pop()!), true) } : {});
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) setFailed(true);
        });
        hls.loadSource(url);
        hls.attachMedia(el);
        close = () => hls.destroy();
      })
      .catch(() => !stop && setFailed(true));
    return () => {
      stop = true;
      close?.();
    };
  }, [url, kind, addressPath]);

  if (embed && !allowed && shown !== url) {
    const site = embed.includes('vimeo') ? 'Vimeo' : 'YouTube';
    return (
      <div className="flex min-h-56 w-full flex-col items-center justify-center gap-3 bg-gray-900 p-4 text-center text-body-sm text-white sm:aspect-video">
        <p className="max-w-md">
          {t('This video is on {site}. If you show it, {site} sees your IP address and can keep information on your device.', { site })}
        </p>
        <button type="button" onClick={() => setShown(url)} className="inline-flex h-11 items-center rounded-md bg-white px-5 text-button text-gray-900 hover:bg-gray-100">
          {t('Show the video')}
        </button>
        <a href="/cookies" target="_blank" className="underline underline-offset-2">
          {rich(t, 'Cookie settings{span}', { span: <span className="sr-only">{' '}{t('(opens in a new tab)')}</span> })}
        </a>
      </div>
    );
  }
  if (embed) {
    return (
      <iframe
        src={autoPlay ? `${embed}?autoplay=1` : embed}
        title={title}
        className="block aspect-video w-full border-0 bg-black"
        allow="autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );
  }
  if (!kind) return null;
  return (
    <div className="relative aspect-video bg-black">
      <video
        ref={video}
        key={url}
        src={kind === 'hls' ? undefined : url}
        controls
        playsInline
        autoPlay={autoPlay}
        preload="metadata"
        aria-label={title}
        className="size-full"
        onError={() => setFailed(true)}
      >
        {tracks.map((c) => (
          <track key={c.src} kind="captions" src={c.src} srcLang={c.lang} label={c.label} />
        ))}
      </video>
      {failed && (
        <p role="alert" className="absolute inset-0 grid place-items-center bg-black p-4 text-center text-body-sm text-white">
          {t('This video can’t be played just now.')}
        </p>
      )}
    </div>
  );
}
