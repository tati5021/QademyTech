'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AUDIENCE_GROUPS,
  cleanNewsletter,
  COUNTRY_CODES,
  countryName,
  landingBlocks,
  NEWSLETTER_LIMITS,
  newsletterProblem,
  type AudienceGroup,
  type Newsletter,
  type NewsletterAudience,
  type NewsletterBoard,
  type NewsletterInput,
} from '@qademy/shared';
import { Field, input, label, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { card, DeleteButton, FormButtons } from './parts';

const ROOT = '/admin/newsletters';
const people = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'person' : 'people'}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const reach = async (audience: NewsletterAudience) => (await studioRequest<{ people: number }>('POST', `${ROOT}/audience`, audience)).people;
const EMPTY: NewsletterInput = { subject: '', body: '', buttonLabel: '', link: '', audience: { group: 'everyone', category: null, countries: [] } };

type Open = { id: string } | { copy: NewsletterInput } | null;

/** Admin › Newsletters (FR-NOT-005). Each change replies with every newsletter as it is now, so the screen never drifts. */
export function NewslettersEditor({ initial }: { initial: NewsletterBoard }) {
  const [board, setBoard] = useState(initial);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);
  const sending = board.newsletters.some((n) => n.status === 'SENDING');

  // While one is being sent, its progress is kept up to date.
  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => {
      if (!busy.current) studioRequest<NewsletterBoard>('GET', ROOT).then(setBoard, () => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [sending]);

  const send = async (method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    try {
      setBoard(await studioRequest<NewsletterBoard>(method, `${ROOT}${path}`, body));
      setNotice({ text: done });
      if (body !== undefined) setOpen(null);
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    } finally {
      busy.current = false;
    }
  };
  const test = async (n: Newsletter) => {
    setNotice(null);
    try {
      const { sentTo } = await studioRequest<{ sentTo: string }>('POST', `${ROOT}/${n.id}/test`);
      setNotice({ text: `A test of “${n.subject}” is on its way to ${sentTo}.` });
    } catch (err) {
      setNotice({ text: messageOf(err), error: true });
    }
  };
  const show = (o: Open) => {
    setNotice(null);
    setOpen(o);
  };
  const form = (id: string | null, from: NewsletterInput) => (
    <NewsletterForm
      initial={from}
      name={id ? `Edit ${from.subject}` : 'New newsletter'}
      categories={board.categories}
      onCancel={() => show(null)}
      onProblem={(text) => setNotice({ text, error: true })}
      onSave={(v) => void send(id ? 'PATCH' : 'POST', id ? `/${id}` : '', v, `Saved “${v.subject}” as a draft. Nothing is sent yet.`)}
    />
  );

  return (
    <div className="max-w-3xl">
      {/* Always there, so screen readers hear each result; kept in view below the site header. */}
      <p role={notice?.error ? 'alert' : 'status'} className={`sticky top-16 z-10 mt-4 min-h-10 bg-bg py-2 text-body-sm break-words md:top-18 ${notice?.error ? 'text-danger-600' : 'text-success-600'}`}>
        {notice?.text}
      </p>
      <div className="mb-4">
        {open && 'copy' in open ? (
          <div className={card}>{form(null, open.copy)}</div>
        ) : (
          <button type="button" className={secondaryBtn} onClick={() => show({ copy: EMPTY })}>
            + Newsletter
          </button>
        )}
      </div>
      {board.newsletters.length === 0 && !open && <p className="text-body text-text-secondary">There are no newsletters yet.</p>}
      <ul className="flex flex-col gap-3" aria-label="Newsletters">
        {board.newsletters.map((n) => (
          <li key={n.id} className={card}>
            {open && 'id' in open && open.id === n.id ? (
              form(n.id, n)
            ) : (
              <>
                <h2 className="font-semibold break-words">{n.subject}</h2>
                <p className="text-caption break-words text-text-secondary">
                  <span className="font-semibold">
                    {n.status === 'DRAFT' && 'Draft'}
                    {n.status === 'SENDING' && `Sending: ${n.queued.toLocaleString('en-IN')} of ${people(n.recipients)}`}
                    {n.status === 'SENT' && `Sent to ${people(n.recipients)}`}
                    {n.status === 'STOPPED' && `Stopped after ${people(n.recipients)}`}
                    {n.sentAt && ` on ${day(n.sentAt)}`}
                  </span>{' '}
                  · {n.audienceText}
                </p>
                <details className="mt-2 text-body-sm">
                  <summary className="cursor-pointer text-primary">
                    Read it<span className="sr-only">: {n.subject}</span>
                  </summary>
                  <div className="mt-2 flex flex-col gap-2 border-l-2 border-border pl-3 break-words">
                    {landingBlocks(n.body).map((b, i) => (
                      <p key={i} className={b.kind === 'heading' ? 'font-semibold' : ''}>
                        {b.text}
                      </p>
                    ))}
                    {n.link && (
                      <p className="text-text-secondary">
                        Button: {n.buttonLabel} ({n.link})
                      </p>
                    )}
                  </div>
                </details>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {n.status === 'DRAFT' && <SendButton letter={n} onSend={() => void send('POST', `/${n.id}/send`, undefined, `“${n.subject}” is being sent.`)} />}
                  {n.status === 'SENDING' && (
                    <button type="button" className={smallBtn} aria-label={`Stop sending ${n.subject}`} onClick={() => void send('POST', `/${n.id}/stop`, undefined, `Stopped “${n.subject}”. Those already sent stay sent.`)}>
                      Stop
                    </button>
                  )}
                  <button type="button" className={smallBtn} aria-label={`Send me a test: ${n.subject}`} onClick={() => void test(n)}>
                    Send me a test
                  </button>
                  {n.status === 'DRAFT' ? (
                    <>
                      <button type="button" className={smallBtn} aria-label={`Edit ${n.subject}`} onClick={() => show({ id: n.id })}>
                        Edit
                      </button>
                      <DeleteButton name={n.subject} onDelete={() => void send('DELETE', `/${n.id}`, undefined, `Deleted “${n.subject}”.`)} />
                    </>
                  ) : (
                    <button type="button" className={smallBtn} aria-label={`Copy to a new one: ${n.subject}`} onClick={() => show({ copy: n })}>
                      Copy to a new one
                    </button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Says how many people it goes to, and asks once more. */
function SendButton({ letter, onSend }: { letter: Newsletter; onSend: () => void }) {
  const [count, setCount] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  if (count === null) {
    return (
      <>
        <button
          type="button"
          className={smallBtn}
          aria-label={`Send… ${letter.subject}`}
          onClick={() => {
            setProblem('');
            reach(letter.audience).then(setCount, (err: unknown) => setProblem(messageOf(err)));
          }}
        >
          Send…
        </button>
        {problem && (
          <span role="alert" className="text-body-sm text-danger-600">
            {problem}
          </span>
        )}
      </>
    );
  }
  return (
    <div role="group" aria-label={`Send ${letter.subject}`} className="flex basis-full flex-wrap items-center gap-2 rounded-md bg-bg-subtle p-3">
      <span className="text-body-sm">
        {count ? `Email it to ${people(count)} now? It can’t be taken back.` : 'Nobody in this audience has chosen to get offers and news. Edit it to choose a wider one.'}
      </span>
      {count > 0 && (
        <button
          type="button"
          autoFocus
          className={primaryBtn}
          onClick={() => {
            setCount(null);
            onSend();
          }}
        >
          Send to {people(count)}
        </button>
      )}
      <button type="button" className={secondaryBtn} autoFocus={!count} onClick={() => setCount(null)}>
        Not now
      </button>
    </div>
  );
}

function NewsletterForm({
  initial,
  name,
  categories,
  onSave,
  onCancel,
  onProblem,
}: {
  initial: NewsletterInput;
  name: string;
  categories: NewsletterBoard['categories'];
  onSave: (n: NewsletterInput) => void;
  onCancel: () => void;
  onProblem: (text: string) => void;
}) {
  const id = useId();
  const [n, setN] = useState<NewsletterInput>({ subject: initial.subject, body: initial.body, buttonLabel: initial.buttonLabel, link: initial.link, audience: initial.audience });
  const set = (change: Partial<NewsletterInput>) => setN((old) => ({ ...old, ...change }));
  const aim = (change: Partial<NewsletterAudience>) => setN((old) => ({ ...old, audience: { ...old.audience, ...change } }));
  const { audience } = n;
  const countries = useMemo(() => COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name)), []);
  // A category deleted since stays listed, so it is seen and can be changed.
  const subjects = audience.category && !categories.some((c) => c.slug === audience.category) ? [...categories, { slug: audience.category, name: 'A category no longer here' }] : categories;

  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    setCount(null);
    const timer = setTimeout(() => {
      reach(audience).then(
        (c) => current && setCount(c),
        () => {},
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [audience]);

  return (
    <form
      noValidate
      aria-label={name}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = cleanNewsletter(n);
        const problem = newsletterProblem(v);
        if (problem) onProblem(problem);
        else onSave(v);
      }}
    >
      <Field id={`${id}-subject`} title="Subject" help="Also the heading in the email.">
        <input id={`${id}-subject`} autoFocus className={input} maxLength={NEWSLETTER_LIMITS.subject} value={n.subject} onChange={(e) => set({ subject: e.target.value })} />
      </Field>
      <Field id={`${id}-body`} title="Text" help="It starts with “Hi” and the person’s first name. Leave a blank line between paragraphs. Start a line with ## for a heading.">
        <textarea id={`${id}-body`} rows={8} className={input} maxLength={NEWSLETTER_LIMITS.body} value={n.body} onChange={(e) => set({ body: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-label`} title="Button (optional)" help="Such as: See the courses">
          <input id={`${id}-label`} className={input} maxLength={NEWSLETTER_LIMITS.buttonLabel} value={n.buttonLabel} onChange={(e) => set({ buttonLabel: e.target.value })} />
        </Field>
        <Field id={`${id}-link`} title="Button’s link" help="A page on Qademy, such as /courses">
          <input id={`${id}-link`} className={input} maxLength={NEWSLETTER_LIMITS.link} value={n.link} onChange={(e) => set({ link: e.target.value })} />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-4 rounded-md border border-border p-4">
        <legend className={`${label} px-1`}>Who gets it</legend>
        <Field id={`${id}-group`} title="People">
          <select id={`${id}-group`} className={input} value={audience.group} onChange={(e) => aim({ group: e.target.value as AudienceGroup })}>
            {AUDIENCE_GROUPS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-category`} title="Learning or interested in">
          <select id={`${id}-category`} className={input} value={audience.category ?? ''} onChange={(e) => aim({ category: e.target.value || null })}>
            <option value="">Any subject</option>
            {subjects.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <details>
          <summary className="cursor-pointer text-body-sm">
            <span className="font-semibold">Countries:</span> {audience.countries.length ? audience.countries.map(countryName).sort().join(', ') : 'all'}
          </summary>
          <div tabIndex={0} role="group" aria-label="Countries" className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-2">
            {countries.map((c) => (
              <label key={c.code} className="flex items-center gap-2 text-body-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={audience.countries.includes(c.code)}
                  onChange={(e) => aim({ countries: e.target.checked ? [...audience.countries, c.code] : audience.countries.filter((x) => x !== c.code) })}
                />
                {c.name}
              </label>
            ))}
          </div>
        </details>
        <p role="status" className="min-h-5 text-body-sm font-semibold">
          {count === null ? '' : count ? `Reaches ${people(count)} now.` : 'Reaches nobody now.'}
        </p>
      </fieldset>
      <FormButtons onCancel={onCancel} />
    </form>
  );
}
