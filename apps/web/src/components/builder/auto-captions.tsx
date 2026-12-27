'use client';

import { useEffect, useState } from 'react';
import { captionLanguage, COURSE_LANGUAGE_OPTIONS, languageList, subtitleLabel, uploadedVideoId, type DraftPage, type UploadedVideo } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { useT } from '@/components/language';
import { hint, input, smallBtn } from './ui';

const POLL_MS = 3000;
const LANGUAGES = COURSE_LANGUAGE_OPTIONS.filter((code) => captionLanguage(code));

/**
 * The captions Qademy makes from what is said in an uploaded video (FR-INS-008): how they are coming along, and, once
 * ready, a button that adds them to the page, where they are corrected like any other subtitles. Nothing is shown for a
 * video elsewhere, or where the server can't make them.
 */
export function AutoCaptions({ page, disabled, room, onAdd }: { page: Pick<DraftPage, 'videoUrl' | 'captions'>; disabled: boolean; room: boolean; onAdd: (captions: { lang: string; label: string; url: string }) => void }) {
  const t = useT();
  const videoId = uploadedVideoId(page.videoUrl?.trim());
  const [video, setVideo] = useState<UploadedVideo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('');
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (!videoId) return setVideo(null);
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      const v = await apiSend<UploadedVideo>('GET', `/studio/videos/${videoId}`).catch(() => null);
      if (stop) return;
      if (v) setVideo(v);
      if (!v || v.status === 'PROCESSING' || v.captions?.status === 'QUEUED' || v.captions?.status === 'RUNNING') timer = setTimeout(check, POLL_MS);
    };
    void check();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [videoId, asked]);

  const made = video?.captions;
  if (!videoId || !video || !made || video.status !== 'READY') return null;
  const working = made.status === 'QUEUED' || made.status === 'RUNNING';
  const spoken = language || made.language || 'en';
  const added = !!made.url && (page.captions ?? []).some((c) => c.url === made.url);
  const taken = !!made.language && (page.captions ?? []).some((c) => captionLanguage(c.lang) === made.language);

  async function make() {
    setError(null);
    try {
      setVideo(await apiSend<UploadedVideo>('POST', `/studio/videos/${videoId}/captions`, { language: spoken }));
      setAsked((n) => n + 1);
    } catch (err) {
      setError(t((err as Error).message));
    }
  }

  return (
    <div role="group" aria-label={t('Automatic captions')} className="mt-3 rounded-md border border-border p-3">
      <p className="text-body-sm font-semibold">{t('Automatic captions')}</p>
      <p role="status" className={`${hint} !mt-0`}>
        {working && t('Qademy is writing down what is said ({n}%). You can keep working.', { n: made.progress })}
        {made.status === 'NONE' && t('Qademy can write down what is said in this video.')}
        {made.status === 'FAILED' && t(made.error ?? 'The captions could not be made. Try again, or upload a subtitles file.')}
        {made.status === 'READY' &&
          (added
            ? t('Added to this video. Read them through and correct names and special words.')
            : taken
              ? t('Ready in {language}. This video already has subtitles in that language; remove them to use these.', { language: languageList([made.language!]) })
              : t('Ready in {language}. Add them, then read them through and correct names and special words.', { language: languageList([made.language!]) }))}
      </p>
      {working && <progress className="mt-2 h-2 w-full accent-primary" max={100} value={made.progress} aria-label={t('Making captions')} />}
      {!disabled && !working && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {made.status === 'READY' && !added && !taken && room && (
            <button type="button" className={smallBtn} onClick={() => onAdd({ lang: made.language!, label: subtitleLabel(made.language!), url: made.url! })}>
              {t('Add these captions')}
            </button>
          )}
          <select aria-label={t('Language spoken in the video')} className={`${input} !w-52`} value={spoken} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageList([code])}
              </option>
            ))}
          </select>
          <button type="button" className={smallBtn} onClick={() => void make()}>
            {made.status === 'READY' ? t('Make them again') : t('Make captions')}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
