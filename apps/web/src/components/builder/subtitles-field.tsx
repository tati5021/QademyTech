'use client';

import { useId, useRef, useState } from 'react';
import {
  captionProblems,
  COURSE_LANGUAGE_OPTIONS,
  formatBytes,
  isSubtitleType,
  languageList,
  languageOfFile,
  SUBTITLE_ACCEPT,
  SUBTITLE_LIMITS,
  subtitleLabel,
  timestampLabel,
  uploadedSubtitles,
  VIDEO_LIMITS,
  type DraftCaption,
  type DraftPage,
  type UploadedSubtitles,
} from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { TextField } from './clearable';
import { hint, iconBtn, input, label, smallBtn } from './ui';
import { TrashIcon } from '../icons';

const KNOWN: readonly string[] = COURSE_LANGUAGE_OPTIONS;
const OTHER = 'other';

/**
 * Subtitles of a lesson video (FR-ADV-008): one file per language, uploaded as .vtt or .srt, or the address of a .vtt
 * file elsewhere. A file is uploaded as soon as it is chosen, and its language is read from its name when it says so.
 */
export function SubtitlesField({
  draftId,
  page,
  disabled,
  change,
}: {
  draftId: string;
  page: DraftPage;
  disabled: boolean;
  change: (fn: (p: DraftPage) => void) => void;
}) {
  const id = useId();
  const list = page.captions ?? [];
  const picker = useRef<HTMLInputElement>(null);
  // The row a chosen file replaces; null adds new ones.
  const [replacing, setReplacing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What was read from the files uploaded just now, by address. */
  const [read, setRead] = useState<Record<string, UploadedSubtitles>>({});
  const [others, setOthers] = useState<Record<number, boolean>>({});
  const unnamed = list.findIndex((c, i) => !c.lang && !others[i]);
  const problems = unnamed >= 0 ? [`Subtitles ${unnamed + 1}: choose the language`] : list.length ? captionProblems(list, 'Subtitles') : [];
  const room = VIDEO_LIMITS.captions - list.length;

  const edit = (i: number, to: Partial<DraftCaption>) =>
    change((p) => {
      const all = (p.captions ??= []);
      all[i] = { ...all[i], ...to };
    });
  const choose = (at: number | null) => {
    setReplacing(at);
    picker.current?.click();
  };

  async function upload(files: File[]) {
    const at = replacing;
    setError(null);
    if (at === null && files.length > room) {
      setError(`A video can have subtitles in at most ${VIDEO_LIMITS.captions} languages.`);
      return;
    }
    for (const file of files) {
      if (!isSubtitleType(file.name)) return setError(`${file.name}: upload a WebVTT (.vtt) or SubRip (.srt) file.`);
      if (file.size > SUBTITLE_LIMITS.bytes) return setError(`${file.name} is ${formatBytes(file.size)}; a subtitles file can be at most ${formatBytes(SUBTITLE_LIMITS.bytes)}.`);
    }
    for (const file of files) {
      setBusy(file.name);
      try {
        const body = new FormData();
        body.append('file', file);
        const added = await apiSend<UploadedSubtitles>('POST', `/studio/drafts/${encodeURIComponent(draftId)}/subtitles`, body);
        setRead((r) => ({ ...r, [added.url]: added }));
        if (at !== null) edit(at, { url: added.url });
        else {
          const lang = languageOfFile(file.name);
          change((p) => void (p.captions = [...(p.captions ?? []), { lang, label: lang ? subtitleLabel(lang) : '', url: added.url }]));
        }
      } catch (err) {
        setError(`${file.name}: ${(err as Error).message}`);
        break;
      } finally {
        setBusy(null);
      }
    }
  }

  return (
    <fieldset className="rounded-lg border border-border p-3">
      <legend className={`${label} px-1`}>Subtitles (optional)</legend>
      <p className={`${hint} !mt-0`}>
        One file per language, as WebVTT (.vtt) or SubRip (.srt), up to {formatBytes(SUBTITLE_LIMITS.bytes)} each. Learners choose the language in the player, and
        the transcript shows it. The course page lists the languages.
      </p>
      {list.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3" aria-label="Subtitles of this video">
          {list.map((c, i) => {
            const n = i + 1;
            const file = uploadedSubtitles(c.url);
            const other = others[i] || (c.lang !== '' && !KNOWN.includes(c.lang));
            const info = read[c.url];
            return (
              <li key={i} className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Subtitles ${n}: language`}
                    className={`${input} !w-56`}
                    value={other ? OTHER : c.lang}
                    disabled={disabled}
                    onChange={(e) => {
                      const v = e.target.value;
                      setOthers((o) => ({ ...o, [i]: v === OTHER }));
                      edit(i, v === OTHER ? { lang: '', label: '' } : { lang: v, label: v ? subtitleLabel(v) : '' });
                    }}
                  >
                    <option value="">Choose the language</option>
                    {KNOWN.map((code) => (
                      <option key={code} value={code}>
                        {languageList([code])}
                      </option>
                    ))}
                    <option value={OTHER}>Another language…</option>
                  </select>
                  {file && (
                    <>
                      <span className="text-caption text-text-secondary">
                        Uploaded{info ? `: ${info.lines.toLocaleString('en-IN')} ${info.lines === 1 ? 'line' : 'lines'}, up to ${timestampLabel(info.endSeconds)}` : ''}
                      </span>
                      <a
                        className="text-body-sm font-semibold text-primary underline underline-offset-3"
                        href={`/course-preview/${encodeURIComponent(draftId)}/subtitles/${file}`}
                        download={`subtitles-${c.lang || n}.vtt`}
                        aria-label={`Download subtitles ${n}`}
                      >
                        Download
                      </a>
                      {!disabled && (
                        <button type="button" className={smallBtn} disabled={!!busy} aria-label={`Replace subtitles ${n}`} onClick={() => choose(i)}>
                          Replace
                        </button>
                      )}
                    </>
                  )}
                  {!disabled && (
                    <button
                      type="button"
                      className={`${iconBtn} ml-auto hover:!text-danger-600`}
                      title="Remove these subtitles"
                      aria-label={`Remove subtitles ${n}`}
                      onClick={() => {
                        setOthers({});
                        change((p) => void (p.captions = (p.captions ?? []).filter((_, j) => j !== i)));
                      }}
                    >
                      <TrashIcon size={15} />
                    </button>
                  )}
                </div>
                {other && (
                  <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
                    <TextField aria-label={`Subtitles ${n}: language code`} className={input} value={c.lang} maxLength={12} disabled={disabled} placeholder="ta-IN" onChange={(e) => edit(i, { lang: e.target.value.trim() })} />
                    <TextField aria-label={`Subtitles ${n}: language name`} className={input} value={c.label} maxLength={VIDEO_LIMITS.captionLabel} disabled={disabled} placeholder="The name learners see" onChange={(e) => edit(i, { label: e.target.value })} />
                  </div>
                )}
                {!file && (
                  <TextField aria-label={`Subtitles ${n}: file address`} className={input} value={c.url} maxLength={VIDEO_LIMITS.url} disabled={disabled} placeholder="https://…/subtitles.en.vtt" onChange={(e) => edit(i, { url: e.target.value.trim() })} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {problems.length > 0 && <p className="mt-2 text-caption text-danger-600">{problems[0].replace(/^Subtitles, captions /, 'Subtitles ')}</p>}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger-600">
          {error}
        </p>
      )}
      {!disabled && (
        <>
          <input
            ref={picker}
            id={`${id}-files`}
            type="file"
            multiple={replacing === null}
            accept={SUBTITLE_ACCEPT}
            className="sr-only"
            aria-label="Choose subtitles files"
            tabIndex={-1}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) void upload(files);
            }}
          />
          {room > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={smallBtn} disabled={!!busy} onClick={() => choose(null)}>
                {busy ? `Uploading ${busy}…` : '+ Upload subtitles'}
              </button>
              <button type="button" className={smallBtn} onClick={() => change((p) => void (p.captions = [...(p.captions ?? []), { lang: '', label: '', url: '' }]))}>
                + Give an address
              </button>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
