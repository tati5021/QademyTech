'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  checkNote,
  NOTE_LIMITS,
  notesMarkdown,
  sortNotes,
  timestampLabel,
  type CourseNotes,
  type LectureNote,
} from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';

const quietButton =
  'inline-flex h-9 items-center rounded-md px-3 text-body-sm font-semibold text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const smallButton =
  'inline-flex h-8 items-center rounded-md px-2 text-caption font-semibold text-primary hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const solidButton =
  'inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-body-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60';
const field =
  'w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text placeholder:text-text-secondary focus:border-primary focus:outline-2 focus:outline-primary/30';
const errorText = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');

/** Where the video on the page is, as the player last said. */
export interface VideoPlace {
  pageId: string;
  seconds: number;
  duration: number;
  playing: boolean;
}

/**
 * The Notes panel beside the course player (FR-LRN-009): the learner's own notes and bookmarks, on the page shown or on
 * the whole course. A note is kept at the time the video was at when the learner started writing it (the video pauses
 * meanwhile), and a bookmark at the time now; on a page without a video they are on the page. A time plays the video
 * from there, opening its page first when it is another; notes can be changed, deleted and downloaded as Markdown.
 */
export function NotesPanel({
  slug,
  pageId,
  pageTitle,
  video,
  onSeek,
  onOpenPage,
  onPause,
  onClose,
}: {
  slug: string;
  /** The page the player shows, or null before it says. */
  pageId: string | null;
  pageTitle: string | null;
  /** The video on the page shown, once the player has said where it is; null on a page without one. */
  video: VideoPlace | null;
  onSeek: (pageId: string, seconds: number) => void;
  onOpenPage: (pageId: string) => void;
  onPause: () => void;
  onClose: () => void;
}) {
  const base = `/learning/courses/${encodeURIComponent(slug)}/notes`;
  const [data, setData] = useState<CourseNotes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<'page' | 'course'>('page');
  const [said, setSaid] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await apiSend<CourseNotes>('GET', base));
    } catch (err) {
      setError(errorText(err));
    }
  }, [base]);

  useEffect(() => {
    void load();
    heading.current?.focus();
  }, [load]);

  const notes = data?.notes ?? [];
  const shown = scope === 'page' ? notes.filter((n) => n.pageId === pageId) : notes;
  const name = pageTitle ?? notes.find((n) => n.pageId === pageId)?.pageTitle ?? 'this page';
  const put = (n: LectureNote) => setData((d) => (d ? { ...d, notes: sortNotes([...d.notes.filter((x) => x.id !== n.id), n], d.pageOrder) } : d));
  const drop = (id: string) => setData((d) => (d ? { ...d, notes: d.notes.filter((x) => x.id !== id) } : d));

  const download = () => {
    if (!data) return;
    const blob = new Blob([notesMarkdown(data.course.title, data.notes)], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `notes-${slug}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <aside aria-labelledby="notes-h" className="absolute inset-0 z-20 flex flex-col border-l border-border bg-bg md:static md:w-[26rem] md:shrink-0">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 id="notes-h" ref={heading} tabIndex={-1} className="font-display text-card-title outline-none">
          Notes
        </h2>
        <button type="button" onClick={download} disabled={!data || !notes.length} className={`${quietButton} ml-auto`}>
          Download
        </button>
        <button type="button" onClick={onClose} className={quietButton} aria-label="Close notes">
          Close
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <p className="sr-only" role="status" aria-live="polite">
          {said}
        </p>
        {pageId && (
          <Composer
            key={pageId}
            base={base}
            pageId={pageId}
            pageName={name}
            video={video?.pageId === pageId ? video : null}
            onPause={onPause}
            onSaved={(n) => {
              put(n);
              setSaid(n.kind === 'BOOKMARK' ? 'Bookmark added.' : 'Note saved.');
            }}
          />
        )}

        <div role="group" aria-label="Which notes" className="mt-5 inline-flex rounded-md border border-border p-0.5">
          {(['page', 'course'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={`h-8 rounded px-3 text-body-sm font-semibold ${scope === s ? 'bg-primary text-on-primary' : 'text-text hover:bg-bg-subtle'}`}
            >
              {s === 'page' ? 'This page' : 'All pages'}
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-4 text-body-sm text-danger-600">
            {error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void load()}>
              Try again
            </button>
          </p>
        )}
        {!data && !error && <p className="mt-4 text-body-sm text-text-secondary">Loading your notes…</p>}
        {data && !shown.length && (
          <p className="mt-4 text-body-sm text-text-secondary">
            {scope === 'page' ? 'No notes on this page yet.' : 'No notes in this course yet. Notes and bookmarks you add show here, page by page.'}
          </p>
        )}

        <NoteList
          notes={shown}
          grouped={scope === 'course'}
          pageId={pageId}
          base={base}
          onSeek={onSeek}
          onOpenPage={onOpenPage}
          onChanged={(n) => {
            put(n);
            setSaid('Saved.');
          }}
          onDeleted={(id) => {
            drop(id);
            setSaid('Deleted.');
          }}
        />
      </div>
    </aside>
  );
}

/** Writing a note, and bookmarking, on the page shown. */
function Composer({
  base,
  pageId,
  pageName,
  video,
  onPause,
  onSaved,
}: {
  base: string;
  pageId: string;
  pageName: string;
  video: VideoPlace | null;
  onPause: () => void;
  onSaved: (n: LectureNote) => void;
}) {
  const id = useId();
  const [text, setText] = useState('');
  // The time the note is at: taken when the learner starts writing, so it stays put while the video carries on.
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = video ? Math.floor(video.seconds) : null;
  const noteAt = at ?? now;

  const start = () => {
    if (at === null && now !== null) {
      setAt(now);
      if (video?.playing) onPause();
    }
  };

  const save = async (kind: 'NOTE' | 'BOOKMARK') => {
    const seconds = kind === 'NOTE' ? noteAt : now;
    const checked = checkNote({ kind, seconds, body: kind === 'NOTE' ? text : '' });
    if (!checked.ok) return setError(checked.message);
    setBusy(true);
    setError(null);
    try {
      const n = await apiSend<LectureNote>('POST', base, { pageId, ...checked.value });
      if (kind === 'NOTE') {
        setText('');
        setAt(null);
      }
      onSaved(n);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save('NOTE');
      }}
    >
      <label htmlFor={`${id}-text`} className="block text-body-sm font-semibold text-text">
        {noteAt === null ? `Note on “${pageName}”` : `Note at ${timestampLabel(noteAt)}`}
      </label>
      <textarea
        id={`${id}-text`}
        value={text}
        rows={3}
        maxLength={NOTE_LIMITS.body}
        onFocus={start}
        onChange={(e) => {
          start();
          setText(e.target.value);
        }}
        placeholder={video ? 'What do you want to remember from this moment?' : 'What do you want to remember from this page?'}
        className={field}
        aria-describedby={error ? `${id}-err` : undefined}
        aria-invalid={!!error || undefined}
      />
      {error && (
        <p id={`${id}-err`} role="alert" className="text-body-sm text-danger-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy} className={solidButton}>
          Save note
        </button>
        {at !== null && now !== null && at !== now && (
          <button type="button" className={quietButton} onClick={() => setAt(now)}>
            Use {timestampLabel(now)} instead
          </button>
        )}
        <button type="button" disabled={busy} className={`${quietButton} ml-auto`} onClick={() => void save('BOOKMARK')}>
          {now === null ? 'Bookmark this page' : `Bookmark ${timestampLabel(now)}`}
        </button>
      </div>
    </form>
  );
}

function NoteList({
  notes,
  grouped,
  pageId,
  base,
  onSeek,
  onOpenPage,
  onChanged,
  onDeleted,
}: {
  notes: LectureNote[];
  grouped: boolean;
  pageId: string | null;
  base: string;
  onSeek: (pageId: string, seconds: number) => void;
  onOpenPage: (pageId: string) => void;
  onChanged: (n: LectureNote) => void;
  onDeleted: (id: string) => void;
}) {
  if (!notes.length) return null;
  const groups: { pageId: string; title: string; notes: LectureNote[] }[] = [];
  for (const n of notes) {
    const last = groups.at(-1);
    if (last && last.pageId === n.pageId) last.notes.push(n);
    else groups.push({ pageId: n.pageId, title: n.pageTitle, notes: [n] });
  }
  const items = (list: LectureNote[]) => (
    <ul className="divide-y divide-border">
      {list.map((n) => (
        <NoteItem key={n.id} note={n} here={n.pageId === pageId} base={base} onSeek={onSeek} onChanged={onChanged} onDeleted={onDeleted} />
      ))}
    </ul>
  );
  if (!grouped) return <div className="mt-3">{items(notes)}</div>;
  return (
    <div className="mt-3 space-y-4">
      {groups.map((g) => (
        <section key={g.pageId} aria-label={g.title}>
          <h3 className="flex items-center gap-2 text-body-sm font-bold text-text">
            <span className="min-w-0 truncate">{g.title}</span>
            {g.pageId !== pageId && (
              <button type="button" className={`${smallButton} ml-auto shrink-0`} onClick={() => onOpenPage(g.pageId)} aria-label={`Open “${g.title}”`}>
                Open
              </button>
            )}
          </h3>
          {items(g.notes)}
        </section>
      ))}
    </div>
  );
}

function NoteItem({
  note,
  here,
  base,
  onSeek,
  onChanged,
  onDeleted,
}: {
  note: LectureNote;
  here: boolean;
  base: string;
  onSeek: (pageId: string, seconds: number) => void;
  onChanged: (n: LectureNote) => void;
  onDeleted: (id: string) => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view');
  const [text, setText] = useState(note.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bookmark = note.kind === 'BOOKMARK';
  const what = bookmark ? 'bookmark' : 'note';

  const save = async () => {
    const checked = checkNote({ kind: note.kind, seconds: note.seconds, body: text });
    if (!checked.ok) return setError(checked.message);
    setBusy(true);
    setError(null);
    try {
      onChanged(await apiSend<LectureNote>('PATCH', `${base}/${note.id}`, { body: checked.value.body }));
      setMode('view');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiSend('DELETE', `${base}/${note.id}`);
      onDeleted(note.id);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        {note.seconds !== null ? (
          <button
            type="button"
            onClick={() => onSeek(note.pageId, note.seconds as number)}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-primary/10 px-2 text-caption font-bold text-primary hover:bg-primary/20"
            aria-label={`Play from ${timestampLabel(note.seconds)}${here ? '' : `, on “${note.pageTitle}”`}`}
          >
            <span aria-hidden="true">▶</span> {timestampLabel(note.seconds)}
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          {bookmark && (
            <p className="text-caption font-bold text-text-secondary">
              <span aria-hidden="true">🔖 </span>Bookmark
            </p>
          )}
          {mode === 'edit' ? (
            <div className="space-y-2">
              <label htmlFor={`${id}-edit`} className="sr-only">
                {bookmark ? 'Bookmark label' : 'Note'}
              </label>
              <textarea
                id={`${id}-edit`}
                value={text}
                rows={bookmark ? 1 : 3}
                maxLength={bookmark ? NOTE_LIMITS.label : NOTE_LIMITS.body}
                onChange={(e) => setText(e.target.value)}
                placeholder={bookmark ? 'A label (optional)' : undefined}
                className={field}
                autoFocus
              />
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void save()} className={solidButton}>
                  Save
                </button>
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => {
                    setText(note.body);
                    setError(null);
                    setMode('view');
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            note.body && <p className="whitespace-pre-wrap break-words text-body-sm text-text">{note.body}</p>
          )}
          {mode === 'delete' && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-body-sm text-text">
              Delete this {what}?
              <button type="button" disabled={busy} onClick={() => void remove()} className={`${smallButton} !text-danger-600`}>
                Delete
              </button>
              <button type="button" onClick={() => setMode('view')} className={smallButton}>
                Keep it
              </button>
            </p>
          )}
          {error && (
            <p role="alert" className="mt-1 text-body-sm text-danger-600">
              {error}
            </p>
          )}
        </div>
        {mode === 'view' && (
          <div className="flex shrink-0 gap-1">
            <button type="button" className={smallButton} onClick={() => setMode('edit')} aria-label={`Edit ${what}${note.seconds !== null ? ` at ${timestampLabel(note.seconds)}` : ''}`}>
              Edit
            </button>
            <button type="button" className={smallButton} onClick={() => setMode('delete')} aria-label={`Delete ${what}${note.seconds !== null ? ` at ${timestampLabel(note.seconds)}` : ''}`}>
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
