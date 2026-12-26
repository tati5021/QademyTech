'use client';

import { useId, useState } from 'react';
import {
  CAREER_LIMITS,
  careerAddressProblem,
  careerTrackProblem,
  cleanCareerTrack,
  landingAddress,
  readTrackItems,
  SITE_LIMITS,
  writeTrackItems,
  type AdminCareerTrack,
  type CareerTrackBoard,
  type CareerTrackInput,
} from '@qademy/shared';
import { Field, input, label, mono, smallBtn } from '@/components/builder/ui';
import { BoardList } from './board-list';
import { Arrows, Check, FormButtons, swap } from './parts';
import { useBoard } from './use-board';

/** Admin › Career tracks (FR-ADV-007). */
export function CareerTracksEditor({ initial }: { initial: CareerTrackBoard }) {
  const { board, open, show, send, notice, fail } = useBoard(initial, '/admin/career-tracks');
  return (
    <BoardList
      items={board.tracks}
      name="Career track"
      at="/career-tracks"
      open={open}
      notice={notice}
      onShow={show}
      facts={(x) => `${x.paths.length} paths · ${x.projects.length} projects · ${x.interview.length} interview questions · begun by ${x.learners.toLocaleString('en-IN')}`}
      onDelete={(x) => void send('DELETE', `/${x.id}`, undefined, `Deleted “${x.title}”.`)}
      form={(x) => (
        <TrackForm
          initial={x}
          paths={board.paths}
          tests={board.tests}
          onCancel={() => show(null)}
          onProblem={fail}
          onSave={(v, slug) => void send(x ? 'PATCH' : 'POST', x ? `/${x.id}` : '', x ? v : { ...v, slug }, v.published ? `Saved “${v.title}”. It is at /career-tracks/${slug}.` : `Saved “${v.title}”. It is not published.`)}
        />
      )}
    />
  );
}

type Choice = CareerTrackBoard['paths'];
const named = (x: Choice[number]) => `${x.title}${x.published ? '' : ' (not published)'}`;

function TrackForm({ initial, paths, tests, onSave, onCancel, onProblem }: { initial: AdminCareerTrack | null; paths: Choice; tests: Choice; onSave: (t: CareerTrackInput, slug: string) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const id = useId();
  const [t, setT] = useState({ title: initial?.title ?? '', summary: initial?.summary ?? '', body: initial?.body ?? '', test: initial?.test ?? '', published: initial?.published ?? false });
  const [chosen, setChosen] = useState(initial?.paths ?? []);
  const [projects, setProjects] = useState(() => writeTrackItems(initial?.projects ?? [], '#'));
  const [interview, setInterview] = useState(() => writeTrackItems(initial?.interview ?? [], '?'));
  const [address, setAddress] = useState<string | null>(initial?.slug ?? null);
  const slug = address ?? landingAddress(t.title);
  const set = (change: Partial<typeof t>) => setT((old) => ({ ...old, ...change }));
  const titleOf = (s: string) => {
    const path = paths.find((p) => p.slug === s);
    return path ? named(path) : s;
  };

  return (
    <form
      noValidate
      aria-label={initial ? `Edit ${initial.title}` : 'New career track'}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const p = readTrackItems(projects, '#', 'project');
        if (!p.ok) return onProblem(`Projects: ${p.message}`);
        const q = readTrackItems(interview, '?', 'interview question');
        if (!q.ok) return onProblem(`Interview questions: ${q.message}`);
        const v = cleanCareerTrack({ ...t, test: t.test || null, paths: chosen, projects: p.items, interview: q.items });
        const problem = careerTrackProblem(v) ?? (initial ? null : careerAddressProblem(slug.trim()));
        if (problem) onProblem(problem);
        else onSave(v, slug.trim());
      }}
    >
      <Field id={`${id}-title`} title="Job role" help="Such as Test automation engineer.">
        <input id={`${id}-title`} autoFocus className={input} maxLength={CAREER_LIMITS.title} value={t.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      {initial ? (
        <p className="text-body-sm break-all text-text-secondary">Address: /career-tracks/{initial.slug} (it stays, so links keep working)</p>
      ) : (
        <Field id={`${id}-slug`} title="Address" help={`The track will be at /career-tracks/${slug || '…'}. It can’t be changed later.`}>
          <input id={`${id}-slug`} className={input} maxLength={SITE_LIMITS.pageAddress} value={slug} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      )}
      <Field id={`${id}-summary`} title="Summary" help={`${t.summary.length} of ${CAREER_LIMITS.summary} characters.`}>
        <textarea id={`${id}-summary`} rows={2} className={input} maxLength={CAREER_LIMITS.summary} value={t.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <Field id={`${id}-body`} title="About the role (optional)" help="Leave a blank line between paragraphs. Start a line with ## for a heading.">
        <textarea id={`${id}-body`} rows={5} className={input} maxLength={CAREER_LIMITS.body} value={t.body} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <Field id={`${id}-test`} title="Test to begin with (optional)">
        <select id={`${id}-test`} className={input} value={t.test} onChange={(e) => set({ test: e.target.value })}>
          <option value="">None</option>
          {tests.map((x) => (
            <option key={x.slug} value={x.slug}>
              {named(x)}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <p className={label}>Learning paths, in order</p>
        <ol className="divide-y divide-border">
          {chosen.map((s, i) => (
            <li key={s} className="flex items-center gap-3 py-2 text-body-sm">
              <Arrows name={titleOf(s)} index={i} count={chosen.length} onMove={(by) => setChosen(swap(chosen, i, by))} />
              <span className="min-w-0 flex-1 break-words">{titleOf(s)}</span>
              <button type="button" className={smallBtn} aria-label={`Remove ${titleOf(s)}`} onClick={() => setChosen(chosen.filter((x) => x !== s))}>
                Remove
              </button>
            </li>
          ))}
        </ol>
        <select aria-label="Add a learning path" className={`${input} mt-2`} value="" disabled={chosen.length >= CAREER_LIMITS.trackPaths} onChange={(e) => e.target.value && setChosen([...chosen, e.target.value])}>
          <option value="">Add a learning path…</option>
          {paths
            .filter((p) => !chosen.includes(p.slug))
            .map((p) => (
              <option key={p.slug} value={p.slug}>
                {named(p)}
              </option>
            ))}
        </select>
      </div>
      <Field id={`${id}-projects`} title="Projects" help="Start each project with a line “# its name”, then say what to build. Put code between `backticks`. Learners’ ticks follow the name, so keep it when you change the text.">
        <textarea id={`${id}-projects`} rows={8} className={mono} value={projects} placeholder={'# A test suite for a web shop\nAutomate the log-in, search and checkout…'} onChange={(e) => setProjects(e.target.value)} />
      </Field>
      <Field id={`${id}-interview`} title="Interview questions" help="Start each question with a line “? the question”, then write a good answer.">
        <textarea id={`${id}-interview`} rows={10} className={mono} value={interview} placeholder={'? What makes a test flaky?\nIt depends on something it doesn’t control…'} onChange={(e) => setInterview(e.target.value)} />
      </Field>
      <Check checked={t.published} onChange={(published) => set({ published })}>
        Published: learners can see it
      </Check>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}
