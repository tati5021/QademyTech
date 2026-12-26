'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CAPTION_LINE, captionLineProblem, editableTime, parseVtt, readTime, searchForm, writeVtt, type UploadedSubtitles } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { useT } from '@/components/language';
import { TrashIcon } from '../icons';
import { hint, iconBtn, input, label, smallBtn } from './ui';

/** Lines shown at a time: an hour's lesson has about a thousand. */
const SHOWN = 40;

interface Row {
  key: number;
  start: string;
  end: string;
  text: string;
}

/**
 * Correct the lines of a subtitles file (FR-INS-008): what is said, when each line starts and ends, lines added and
 * removed. Saving stores a new file, whose address goes to the page; the earlier one stays for the published course.
 */
export function CaptionsEditor({ draftId, file, language, onSaved, onClose }: { draftId: string; file: string; language: string; onSaved: (added: UploadedSubtitles) => void; onClose: () => void }) {
  const t = useT();
  const id = useId();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [changed, setChanged] = useState(false);
  const [from, setFrom] = useState(0);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const next = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusText = useRef<number | null>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    let gone = false;
    (async () => {
      // The file can be read once the page that names it is saved, a moment after it is added.
      for (let tries = 0; !gone; tries++) {
        const res = await fetch(`/course-preview/${encodeURIComponent(draftId)}/subtitles/${file}`, { credentials: 'same-origin' }).catch(() => null);
        const lines = res?.ok ? parseVtt(await res.text()) : null;
        if (gone) return;
        if (lines) return setRows(lines.map((l) => ({ key: next.current++, start: editableTime(l.start), end: editableTime(l.end), text: l.text })));
        if (tries >= 5) return setError(t('We couldn’t open these subtitles. Check your connection and try again.'));
        await new Promise((r) => setTimeout(r, 1500));
      }
    })();
    return () => {
      gone = true;
    };
  }, [draftId, file]);
  useEffect(() => {
    if (focusText.current === null) return;
    document.getElementById(`${id}-text-${focusText.current}`)?.focus();
    focusText.current = null;
  });

  const wanted = searchForm(query);
  const found = (rows ?? []).map((row, i) => ({ row, i })).filter(({ row }) => !wanted || searchForm(row.text).includes(wanted));
  const start = Math.min(from, Math.max(0, Math.ceil(found.length / SHOWN) - 1) * SHOWN);
  const edit = (i: number, to: Partial<Row>) => {
    setChanged(true);
    setError(null);
    setRows((all) => all && all.map((r, j) => (j === i ? { ...r, ...to } : r)));
  };
  const addAfter = (i: number) => {
    if (!rows) return;
    const at = readTime(rows[i]?.end ?? '0') ?? 0;
    const following = rows[i + 1] ? readTime(rows[i + 1].start) : null;
    const key = next.current++;
    setChanged(true);
    setQuery('');
    setFrom(Math.floor((i + 1) / SHOWN) * SHOWN);
    setRows([...rows.slice(0, i + 1), { key, start: editableTime(at), end: editableTime(following !== null && following > at ? Math.min(following, at + 3) : at + 3), text: '' }, ...rows.slice(i + 1)]);
    focusText.current = key;
  };

  async function save() {
    if (!rows) return;
    const lines = rows.map((r) => ({ start: readTime(r.start), end: readTime(r.end), text: r.text }));
    const wrong = captionLineProblem(lines);
    if (wrong) {
      setQuery('');
      setFrom(Math.floor(wrong.line / SHOWN) * SHOWN);
      focusText.current = rows[wrong.line]?.key ?? null;
      return setError(t('Line {n}: {problem}.', { n: wrong.line + 1, problem: t(wrong.problem) }));
    }
    setSaving(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', new Blob([writeVtt(lines as { start: number; end: number; text: string }[])], { type: 'text/vtt' }), 'captions.vtt');
      onSaved(await apiSend<UploadedSubtitles>('POST', `/studio/drafts/${encodeURIComponent(draftId)}/subtitles`, body));
    } catch (err) {
      setError(t((err as Error).message));
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="rounded-lg border border-border bg-bg-subtle p-3">
      <h4 id={`${id}-h`} ref={heading} tabIndex={-1} className={`${label} outline-none`}>
        {t('Correct the lines')}
      </h4>
      {!rows && !error && <p role="status" className={hint}>{t('Loading…')}</p>}
      {rows && (
        <>
          <label className="mt-2 block text-caption text-text-secondary">
            {t('Find a word')}
            <input type="search" className={`${input} mt-1`} value={query} onChange={(e) => (setQuery(e.target.value), setFrom(0))} />
          </label>
          <p role="status" className={hint}>
            {found.length ? t('Lines {from} to {to} of {total}', { from: start + 1, to: Math.min(start + SHOWN, found.length), total: found.length }) : t('No lines.')}
          </p>
          <ol className="mt-2 flex max-h-[28rem] flex-col gap-3 overflow-y-auto pr-1" tabIndex={0} aria-label={t('Lines')}>
            {found.slice(start, start + SHOWN).map(({ row, i }) => (
              <li key={row.key} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0 sm:grid-cols-[6.5rem_6.5rem_1fr_auto]">
                <input aria-label={t('Line {n}: starts at', { n: i + 1 })} className={input} inputMode="decimal" value={row.start} aria-invalid={readTime(row.start) === null} onChange={(e) => edit(i, { start: e.target.value })} />
                <input aria-label={t('Line {n}: ends at', { n: i + 1 })} className={input} inputMode="decimal" value={row.end} aria-invalid={readTime(row.end) === null} onChange={(e) => edit(i, { end: e.target.value })} />
                <textarea
                  id={`${id}-text-${row.key}`}
                  aria-label={t('Line {n}: text', { n: i + 1 })}
                  lang={language || undefined}
                  rows={2}
                  maxLength={CAPTION_LINE.text}
                  className={`${input} order-last col-span-3 !h-auto sm:order-none sm:col-span-1`}
                  value={row.text}
                  onChange={(e) => edit(i, { text: e.target.value })}
                />
                <span className="flex gap-1">
                  <button type="button" className={smallBtn} aria-label={t('Add a line after line {n}', { n: i + 1 })} title={t('Add a line after line {n}', { n: i + 1 })} onClick={() => addAfter(i)}>
                    +
                  </button>
                  <button
                    type="button"
                    className={`${iconBtn} hover:!text-danger-600`}
                    aria-label={t('Remove line {n}', { n: i + 1 })}
                    title={t('Remove line {n}', { n: i + 1 })}
                    onClick={() => {
                      setChanged(true);
                      focusText.current = rows[i + 1]?.key ?? rows[i - 1]?.key ?? null;
                      setRows(rows.filter((_, j) => j !== i));
                    }}
                  >
                    <TrashIcon size={15} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
          {!rows.length && (
            <button type="button" className={`${smallBtn} mt-2`} onClick={() => addAfter(-1)}>
              {t('+ Add a line')}
            </button>
          )}
          {found.length > SHOWN && (
            <div className="mt-3 flex gap-2">
              <button type="button" className={smallBtn} disabled={start === 0} onClick={() => setFrom(start - SHOWN)}>
                {t('Earlier lines')}
              </button>
              <button type="button" className={smallBtn} disabled={start + SHOWN >= found.length} onClick={() => setFrom(start + SHOWN)}>
                {t('Later lines')}
              </button>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger-600">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={smallBtn} disabled={!changed || saving} onClick={() => void save()}>
          {saving ? t('Saving…') : t('Save the lines')}
        </button>
        <button type="button" className={smallBtn} disabled={saving} onClick={onClose}>
          {changed ? t('Close without saving') : t('Close')}
        </button>
      </div>
    </section>
  );
}
