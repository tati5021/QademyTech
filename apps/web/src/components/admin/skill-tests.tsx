'use client';

import { useId, useState } from 'react';
import {
  CAREER_LIMITS,
  careerAddressProblem,
  cleanSkillTest,
  landingAddress,
  readTestQuestions,
  SITE_LIMITS,
  SKILL_TEST_KIND_LABEL,
  skillTestProblem,
  writeTestQuestions,
  type AdminSkillTest,
  type SkillTestBoard,
  type SkillTestInput,
  type SkillTestKind,
} from '@qademy/shared';
import { Field, input, mono, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { BoardList } from './board-list';
import { Check, CoursePicker, FormButtons } from './parts';
import { useBoard } from './use-board';

/** Admin › Skill tests (FR-ADV-006). */
export function SkillTestsEditor({ initial }: { initial: SkillTestBoard }) {
  const { board, open, show, send, notice, fail } = useBoard(initial, '/admin/skill-tests');
  return (
    <BoardList
      items={board.tests}
      name="Skill test"
      at="/skill-tests"
      open={open}
      notice={notice}
      onShow={show}
      facts={(x) => `${SKILL_TEST_KIND_LABEL[x.kind]} · ${x.questions.length} questions · taken by ${x.taken.toLocaleString('en-IN')}`}
      onDelete={(x) => void send('DELETE', `/${x.id}`, undefined, `Deleted “${x.title}”.`)}
      form={(x) => (
        <TestForm
          initial={x}
          onCancel={() => show(null)}
          onProblem={fail}
          onSave={(v, slug) => void send(x ? 'PATCH' : 'POST', x ? `/${x.id}` : '', x ? v : { ...v, slug }, v.published ? `Saved “${v.title}”. It is at /skill-tests/${slug}.` : `Saved “${v.title}”. It is not published.`)}
        />
      )}
    />
  );
}

const LEVELS: AdminSkillTest['levels'] = [
  { from: 0, name: 'Beginner', advice: '', courses: [] },
  { from: 40, name: 'Intermediate', advice: '', courses: [] },
  { from: 75, name: 'Advanced', advice: '', courses: [] },
];

function TestForm({ initial, onSave, onCancel, onProblem }: { initial: AdminSkillTest | null; onSave: (t: SkillTestInput, slug: string) => void; onCancel: () => void; onProblem: (text: string) => void }) {
  const id = useId();
  const [t, setT] = useState({ kind: initial?.kind ?? ('PLACEMENT' as SkillTestKind), title: initial?.title ?? '', summary: initial?.summary ?? '', published: initial?.published ?? false });
  const [questions, setQuestions] = useState(() => writeTestQuestions(initial?.questions ?? []));
  const [levels, setLevels] = useState(() => initial?.levels ?? LEVELS);
  // Follows the title until it is typed in.
  const [address, setAddress] = useState<string | null>(initial?.slug ?? null);
  const slug = address ?? landingAddress(t.title);
  const set = (change: Partial<typeof t>) => setT((old) => ({ ...old, ...change }));
  const setLevel = (i: number, change: Partial<(typeof levels)[number]>) => setLevels((old) => old.map((l, j) => (j === i ? { ...l, ...change } : l)));

  return (
    <form
      noValidate
      aria-label={initial ? `Edit ${initial.title}` : 'New skill test'}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const read = readTestQuestions(questions);
        if (!read.ok) return onProblem(read.message);
        const v = cleanSkillTest({ ...t, questions: read.items, levels: levels.map((l) => ({ ...l, courses: l.courses.map((c) => c.slug) })) });
        const problem = skillTestProblem(v) ?? (initial ? null : careerAddressProblem(slug.trim()));
        if (problem) onProblem(problem);
        else onSave(v, slug.trim());
      }}
    >
      <Field id={`${id}-kind`} title="Kind">
        <select id={`${id}-kind`} className={input} value={t.kind} onChange={(e) => set({ kind: e.target.value as SkillTestKind })}>
          <option value="PLACEMENT">Placement test: where to begin</option>
          <option value="SKILL">Skill test: how good someone is at one skill</option>
        </select>
      </Field>
      <Field id={`${id}-title`} title="Title">
        <input id={`${id}-title`} autoFocus className={input} maxLength={CAREER_LIMITS.title} value={t.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      {initial ? (
        <p className="text-body-sm break-all text-text-secondary">Address: /skill-tests/{initial.slug} (it stays, so links keep working)</p>
      ) : (
        <Field id={`${id}-slug`} title="Address" help={`The test will be at /skill-tests/${slug || '…'}. It can’t be changed later.`}>
          <input id={`${id}-slug`} className={input} maxLength={SITE_LIMITS.pageAddress} value={slug} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      )}
      <Field id={`${id}-summary`} title="Summary" help={`${t.summary.length} of ${CAREER_LIMITS.summary} characters.`}>
        <textarea id={`${id}-summary`} rows={2} className={input} maxLength={CAREER_LIMITS.summary} value={t.summary} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <Field id={`${id}-questions`} title="Questions" help="One thing a line: ? the question, @ its topic (optional), * a right choice, - a wrong choice. Leave a blank line between questions. Put code between `backticks`.">
        <textarea
          id={`${id}-questions`}
          rows={14}
          spellCheck={false}
          className={mono}
          value={questions}
          placeholder={'? What does an assertion do?\n@ Basics\n* Compares the result with what was expected\n- Opens the browser\n- Writes the report'}
          onChange={(e) => setQuestions(e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-4">
        <h3 className="text-label">Levels, by score</h3>
        {levels.map((l, i) => (
          <fieldset key={i} className="flex flex-col gap-3 rounded-md border border-border p-4">
            <legend className="px-1 text-body-sm font-semibold">Level {i + 1}</legend>
            <div className="flex flex-wrap gap-3">
              <Field id={`${id}-from-${i}`} title="From (%)">
                <input id={`${id}-from-${i}`} type="number" min={0} max={100} className={`${input} w-24`} value={Number.isNaN(l.from) ? '' : l.from} onChange={(e) => setLevel(i, { from: e.target.valueAsNumber })} />
              </Field>
              <div className="flex-1">
                <Field id={`${id}-name-${i}`} title="Name">
                  <input id={`${id}-name-${i}`} className={input} maxLength={CAREER_LIMITS.levelName} value={l.name} onChange={(e) => setLevel(i, { name: e.target.value })} />
                </Field>
              </div>
            </div>
            <Field id={`${id}-advice-${i}`} title="Advice">
              <textarea id={`${id}-advice-${i}`} rows={2} className={input} maxLength={CAREER_LIMITS.advice} value={l.advice} onChange={(e) => setLevel(i, { advice: e.target.value })} />
            </Field>
            <CoursePicker name={`Courses to start with at level ${i + 1}`} value={l.courses} onChange={(courses) => setLevel(i, { courses })} max={CAREER_LIMITS.levelCourses} />
            {levels.length > 1 && (
              <div>
                <button type="button" className={smallBtn} aria-label={`Remove level ${i + 1}`} onClick={() => setLevels((old) => old.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
            )}
          </fieldset>
        ))}
        {levels.length < CAREER_LIMITS.levels && (
          <div>
            <button type="button" className={secondaryBtn} onClick={() => setLevels((old) => [...old, { from: 100, name: '', advice: '', courses: [] }])}>
              + Level
            </button>
          </div>
        )}
      </div>
      <Check checked={t.published} onChange={(published) => set({ published })}>
        Published: anyone can take it
      </Check>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}
