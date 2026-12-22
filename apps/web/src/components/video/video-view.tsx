'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadedVideoId, videoEmbedUrl, videoFileKind } from '@qademy/shared';
import { signedVideoSource } from '@/lib/signed-video';

/**
 * A video at any address a course can use (isVideoAddress), filling its 16:9 box: YouTube and Vimeo in their own
 * embedded players, a file or an HLS stream (hosted or uploaded) in the browser's. Streams play through hls.js, loaded
 * only when one is shown, except where the browser plays them itself (Safari). Nothing is shown for any other address.
 * An uploaded video plays from a signed address (NFR-002), which the API gives at `addressPath` to those who may watch.
 */
export function VideoView({ url, title, addressPath, autoPlay = false }: { url: string; title: string; addressPath: string; autoPlay?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const embed = videoEmbedUrl(url);
  const kind = embed ? null : videoFileKind(url);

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
      />
      {failed && (
        <p role="alert" className="absolute inset-0 grid place-items-center bg-black p-4 text-center text-body-sm text-white">
          This video can’t be played just now.
        </p>
      )}
    </div>
  );
}
