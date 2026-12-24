'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import {
  cleanLearningPath,
  landingAddress,
  learningPathAddressProblem,
  learningPathProblem,
  PATH_LIMITS,
  SITE_LIMITS,
  type AdminLearningPath,
  type LearningPathBoard,
  type LearningPathInput,
  type PickedCourse,
} from '@qademy/shared';
import { Field, input, label, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { card, Check, CoursePicker, DeleteButton, FormButtons } from './parts';

const people = (n: number) => `${n.toLocaleString('en-IN')} certificate${n === 1 ? '' : 's'} earned`;

/** Admin › Learning paths (FR-CRT-004). Each save replies with every path as it is now, so the screen never drifts. */
export function LearningPathsEditor({ initial }: { initial: LearningPathBoard }) {
  const [paths, setPaths] = useState(initial.paths);
  /** The path being edited, 'new' for one being added. */
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);

  const send = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      setPaths((await studioRequest<LearningPathBoard>(method, `/admin/learning-paths${path}`, body)).paths);
      setNotice({ text: done });
      if (method !== 'DELETE') setOpen(null);
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };
  const show = (id: string | null) => {
    setNotice(null);
    setOpen(id);
  };
  const form = (p: AdminLearningPath | null) => (
    <PathForm
      initial={p}
      onCancel={() => show(null)}
      onProblem={(text) => setNotice({ text, error: true })}
      onSave={(v, slug) => void send(p ? 'PATCH' : 'POST', p ? `/${p.id}` : '', p ? v : { ...v, slug }, v.published ? `Saved “${v.title}”. It is at /paths/${slug}.` : `Saved “${v.title}”. It is not published.`)}
    />
  );

  return (
    <div className="max-w-3xl">
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      {paths.length === 0 && open !== 'new' && <p className="text-body text-text-secondary">There are no learning paths yet.</p>}
      <ul className="flex flex-col gap-3" aria-label="Learning paths">
        {paths.map((p) => {
          const out = p.courses.filter((c) => !c.published).length;
          return (
            <li key={p.id} className={card}>
              {open === p.id ? (
                form(p)
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <h2 className="font-semibold break-words">{p.title}</h2>
                    <p className="text-caption break-words text-text-secondary">
                      {p.published ? 'Published' : 'Not published'} · {p.courses.length} course{p.courses.length === 1 ? '' : 's'} · {people(p.certificates)} ·{' '}
                      <Link href={`/paths/${p.slug}`} className="text-primary underline underline-offset-2">
                        {p.published ? '' : 'Preview '}/paths/{p.slug}
                      </Link>
                    </p>
                    {p.published && out > 0 && (
                      <p className="mt-1 text-caption text-danger-600">
                        {out === 1 ? 'One of its courses is' : `${out} of its courses are`} unpublished, so new learners can’t finish it and it isn’t listed. Replace {out === 1 ? 'it' : 'them'} to list it again.
                      </p>
                    )}
                    {p.published && p.courses.length < PATH_LIMITS.minCourses && <p className="mt-1 text-caption text-danger-600">Courses were deleted, so it has too few to be shown. Add another.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={smallBtn} aria-label={`Edit ${p.title}`} onClick={() => show(p.id)}>
                      Edit
                    </button>
                    <DeleteButton name={p.title} onDelete={() => void send('DELETE', `/${p.id}`, undefined, `Deleted “${p.title}”.${p.certificates ? ' Certificates already earned stay valid.' : ''}`)} />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-3">
        {open === 'new' ? (
          <div className={card}>{form(null)}</div>
        ) : (
          <button type="button" className={secondaryBtn} onClick={() => show('new')}>
            + Learning path
          </button>
        )}
      </div>
    </div>
  );
}

function PathForm({ initial, onSave, onCancel, onProblem }: { initial: AdminLearningPath | null; onSave: (p: LearningPathInput, slug: string) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const id = useId();
  const [p, setP] = useState({ title: initial?.title ?? '', summary: initial?.summary ?? '', body: initial?.body ?? '', published: initial?.published ?? false });
  const [courses, setCourses] = useState<PickedCourse[]>(initial?.courses ?? []);
  // Follows the title until it is typed in.
  const [address, setAddress] = useState<string | null>(initial?.slug ?? null);
  const slug = address ?? landingAddress(p.title);
  const set = (change: Partial<typeof p>) => setP((old) => ({ ...old, ...change }));

  return (
    <form
      noValidate
      aria-label={initial ? `Edit ${initial.title}` : 'New learning path'}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = cleanLearningPath({ ...p, courses: courses.map((c) => c.slug) });
        const problem = learningPathProblem(v) ?? (initial ? null : learningPathAddressProblem(slug.trim()));
        if (problem) onProblem(problem);
        else onSave(v, slug.trim());
      }}
    >
      <Field id={`${id}-title`} title="Title" help="Also the name on the certificate.">
        <input id={`${id}-title`} autoFocus className={input} maxLength={PATH_LIMITS.title} value={p.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      {initial ? (
        <p className="text-body-sm break-all text-text-secondary">Address: /paths/{initial.slug} (it stays, so links to the path keep working)</p>
      ) : (
        <Field id={`${id}-slug`} title="Address" help={`The path will be at /paths/${slug || '…'}. It can’t be changed later.`}>
          <input id={`${id}-slug`} className={input} maxLength={SITE_LIMITS.pageAddress} value={slug} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      )}
      <Field id={`${id}-summary`} title="Summary" help={`${p.summary.length} of ${PATH_LIMITS.summary} characters. Shown on the path’s card and by search engines.`}>
        <textarea id={`${id}-summary`} rows={2} className={input} maxLength={PATH_LIMITS.summary} value={p.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <Field id={`${id}-body`} title="Text (optional)" help="Leave a blank line between paragraphs. Start a line with ## for a heading.">
        <textarea id={`${id}-body`} rows={5} className={input} maxLength={PATH_LIMITS.body} value={p.body} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <div>
        <p className={`${label} mb-1.5`} aria-hidden>
          Courses, in the order to take them
        </p>
        <CoursePicker name="Courses, in the order to take them" value={courses} onChange={setCourses} max={PATH_LIMITS.maxCourses} />
        {!!initial?.certificates && <p className="mt-2 text-caption text-text-secondary">{people(initial.certificates)} so far. They stay as they are if you change the courses.</p>}
      </div>
      <Check checked={p.published} onChange={(published) => set({ published })}>
        Published: learners can see it and earn its certificate
      </Check>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}
