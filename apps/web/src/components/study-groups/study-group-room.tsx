'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { formatInZone, STUDY_GROUP_LIMITS, type StudyGroupMember, type StudyGroupMessage, type StudyGroupMessages, type StudyGroupView } from '@qademy/shared';
import { input, primaryBtn, secondaryBtn, smallBtn } from '@/components/builder/ui';
import { ReportButton } from '@/components/community/report-button';
import { useTimeZone } from '@/components/time-zone';
import { messageOf, studioRequest } from '@/lib/studio-client';
import { GroupForm, planText } from './group-form';

/** How often an open group looks for new messages, while its tab is in view. */
const POLL_MS = 20_000;

/** A study group: joining it, its people and how far each is, and what they write. */
export function StudyGroupRoom({ initial }: { initial: StudyGroupView }) {
  const router = useRouter();
  const [group, setGroup] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<'leave' | 'delete' | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const path = `/study-groups/${group.id}`;

  const run = async (what: () => Promise<void>) => {
    setError('');
    setStatus('');
    try {
      await what();
    } catch (err) {
      setError(messageOf(err));
    }
  };
  const change = (method: 'POST' | 'PATCH' | 'DELETE', at: string, said: string, body?: unknown) =>
    run(async () => {
      setGroup(await studioRequest<StudyGroupView>(method, `${path}${at}`, body));
      setStatus(said);
    });
  const goBack = () => {
    router.push(`/courses/${group.course.slug}/study-groups`);
    router.refresh();
  };

  return (
    <>
      <h1 className="mt-2 max-w-3xl font-display text-h1 break-words">{group.name}</h1>
      <p className="mt-2 text-body-sm text-text-secondary">
        {group.members} of {group.size} people · {group.byInstructor ? 'Run by the instructor' : `Run by ${group.organiser}`}
        {group.startsOn && group.endsOn && ` · ${planText(group.startsOn, group.endsOn)}`}
      </p>
      {group.about && <p className="mt-3 max-w-3xl text-body break-words whitespace-pre-wrap">{group.about}</p>}
      {group.hidden && <p className="mt-4 max-w-3xl rounded-md border border-border bg-amber-100 p-3 text-body-sm text-amber-900">A moderator has hidden this group, so only admins and content moderators can see it.</p>}

      {editing ? (
        <GroupForm
          name={`Edit ${group.name}`}
          members={group.members}
          initial={{ name: group.name, about: group.about, size: group.size, startsOn: group.startsOn, endsOn: group.endsOn }}
          onCancel={() => setEditing(false)}
          onSave={async (g) => {
            setGroup(await studioRequest<StudyGroupView>('PATCH', path, g));
            setEditing(false);
            setStatus('Saved.');
          }}
        />
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {group.canJoin && (
            <button type="button" className={primaryBtn} onClick={() => void change('POST', '/join', 'You’ve joined the group.')}>
              Join this group
            </button>
          )}
          {group.canManage && (
            <button type="button" className={smallBtn} onClick={() => setEditing(true)}>
              Edit group
            </button>
          )}
          {group.joined && asking !== 'leave' && (
            <button type="button" className={smallBtn} onClick={() => setAsking('leave')}>
              Leave group
            </button>
          )}
          {group.canManage && asking !== 'delete' && (
            <button type="button" className={smallBtn} onClick={() => setAsking('delete')}>
              Delete group
            </button>
          )}
          {!(group.canManage && group.joined) && !group.hidden && <ReportButton path={`${path}/report`} what="group" />}
        </div>
      )}
      {asking && (
        <div role="group" aria-label={asking === 'leave' ? 'Leave the group' : 'Delete the group'} className="mt-3 max-w-2xl rounded-md bg-bg-subtle p-4">
          <p className="text-body-sm">
            {asking === 'delete'
              ? 'Delete the group for everyone, with all its messages? This can’t be undone.'
              : group.members === 1
                ? 'Leave the group? You are the only one in it, so it will be deleted.'
                : 'Leave the group? What you wrote stays, unless you delete it first.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              className={`${secondaryBtn} text-danger-600`}
              onClick={() =>
                void run(async () => {
                  await studioRequest(asking === 'leave' ? 'POST' : 'DELETE', asking === 'leave' ? `${path}/leave` : path);
                  goBack();
                })
              }
            >
              {asking === 'leave' ? 'Yes, leave' : 'Yes, delete it'}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setAsking(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <p role="status" className={status ? 'mt-3 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-body-sm text-danger-600">
          {error}
        </p>
      )}

      {group.people && group.messages ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
          <Messages key={group.id} group={group} initial={group.messages} />
          <People group={group} people={group.people} onRemove={(m) => void change('DELETE', `/members/${m.id}`, `${m.name} is no longer in the group.`)} />
        </div>
      ) : (
        <p className="mt-6 max-w-2xl text-body text-text-secondary">
          {group.canJoin
            ? 'Join to read and write messages. Members see your first name, last initial, photo and how far you are in the course.'
            : group.members >= group.size
              ? 'This group is full. Its messages are for its members.'
              : 'You can’t join this group. Its messages are for its members.'}
        </p>
      )}
    </>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
    <img src={url} alt="" width={32} height={32} className="size-8 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-bg-muted text-body-sm font-semibold text-text">
      {name.charAt(0)}
    </span>
  );
}

function People({ group, people, onRemove }: { group: StudyGroupView; people: StudyGroupMember[]; onRemove: (m: StudyGroupMember) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <section aria-labelledby="group-people" className="self-start rounded-lg border border-border p-4 lg:col-start-2 lg:row-start-1">
      <h2 id="group-people" className="font-display text-h4">
        People
      </h2>
      {group.plannedPct !== null && <p className="mt-1 text-body-sm text-text-secondary">By today, the plan is {group.plannedPct}% of the course.</p>}
      <ul className="mt-3 flex flex-col gap-4">
        {people.map((m) => (
          <li key={m.id} className="flex gap-3">
            <Avatar name={m.name} url={m.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="text-body-sm break-words">
                <span className="font-semibold">{m.name}</span>
                {m.you && ' (you)'}
                {(m.instructor || m.organiser) && <span className="block text-caption text-text-secondary">{[m.instructor && 'Instructor', m.organiser && 'Runs the group'].filter(Boolean).join(' · ')}</span>}
              </p>
              {m.progressPct !== null && (
                <>
                  <div role="progressbar" aria-label={`${m.name}’s progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.progressPct} className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${m.progressPct}%` }} />
                  </div>
                  <p className="mt-0.5 text-caption text-text-secondary">{m.progressPct}% complete</p>
                </>
              )}
              {group.canManage && !m.organiser && !m.you && (
                <div className="mt-1 flex flex-wrap gap-2">
                  {asking === m.id ? (
                    <>
                      <button type="button" autoFocus className={`${smallBtn} text-danger-600`} aria-label={`Yes, remove ${m.name}`} onClick={() => { setAsking(null); onRemove(m); }}>
                        Yes, remove
                      </button>
                      <button type="button" className={smallBtn} aria-label={`Keep ${m.name}`} onClick={() => setAsking(null)}>
                        Keep
                      </button>
                      <p className="basis-full text-caption text-text-secondary">They can’t join again.</p>
                    </>
                  ) : (
                    <button type="button" className={smallBtn} aria-label={`Remove ${m.name}`} onClick={() => setAsking(m.id)}>
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Messages({ group, initial }: { group: StudyGroupView; initial: StudyGroupMessages }) {
  const id = useId();
  const timeZone = useTimeZone();
  const [messages, setMessages] = useState(initial.messages);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const older = useRef(false);
  const path = `/study-groups/${group.id}`;

  /** The newest page as it is now, and any older ones already opened. */
  const latest = useCallback((page: StudyGroupMessages) => {
    setMessages((was) => {
      const oldest = page.messages.at(-1);
      const keep = older.current && page.nextCursor && oldest ? was.filter((m) => m.createdAt < oldest.createdAt) : [];
      return [...page.messages, ...keep];
    });
    if (!older.current) setCursor(page.nextCursor);
  }, []);

  useEffect(() => {
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      if (group.joined) await studioRequest('POST', `${path}/seen`).catch(() => undefined);
      await studioRequest<StudyGroupMessages>('GET', `${path}/messages`).then(latest, () => undefined);
    };
    void look();
    const timer = setInterval(() => void look(), POLL_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [group.joined, path, latest]);

  const run = async (what: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await what();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="group-messages" className="min-w-0 lg:col-start-1 lg:row-start-1">
      <h2 id="group-messages" className="font-display text-h3">
        Messages
      </h2>
      {group.canWrite && (
        <form
          aria-label="Write a message"
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return setError('Write a message.');
            void run(async () => {
              latest(await studioRequest<StudyGroupMessages>('POST', `${path}/messages`, { body: text }));
              setText('');
              setStatus('Sent.');
            });
          }}
        >
          <label htmlFor={`${id}-text`} className="text-label">
            Your message
          </label>
          <textarea id={`${id}-text`} rows={3} maxLength={STUDY_GROUP_LIMITS.message} className={`${input} mt-1.5`} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="mt-1 text-caption text-text-secondary">The group, the course’s instructor and Qademy’s moderators can read it.</p>
          <button type="submit" className={`${primaryBtn} mt-2`} disabled={busy}>
            Send
          </button>
        </form>
      )}
      <p role="status" className={status ? 'mt-2 text-body-sm text-success-600' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {messages.length === 0 ? (
        <p className="mt-6 text-body text-text-secondary">No messages yet.{group.canWrite && ' Say hello, and what you hope to learn.'}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-5" aria-label="Messages, newest first">
          {messages.map((m) => (
            <Message
              key={m.id}
              m={m}
              when={formatInZone(m.createdAt, 'dateTime', timeZone)}
              path={path}
              canReport={!group.hidden && group.canWrite}
              onDelete={() =>
                void run(async () => {
                  await studioRequest('DELETE', `${path}/messages/${m.id}`);
                  setMessages((was) => was.filter((x) => x.id !== m.id));
                  setStatus('Your message is deleted.');
                })
              }
            />
          ))}
        </ul>
      )}
      {cursor && (
        <button
          type="button"
          className={`${secondaryBtn} mt-6`}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const page = await studioRequest<StudyGroupMessages>('GET', `${path}/messages?before=${encodeURIComponent(cursor)}`);
              older.current = true;
              setMessages((was) => [...was, ...page.messages]);
              setCursor(page.nextCursor);
            })
          }
        >
          Show older messages
        </button>
      )}
    </section>
  );
}

function Message({ m, when, path, canReport, onDelete }: { m: StudyGroupMessage; when: string; path: string; canReport: boolean; onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="flex gap-3">
      <Avatar name={m.author.name} url={m.author.avatarUrl} />
      <div className="min-w-0 flex-1">
        <p className="text-body-sm">
          <span className="font-semibold">{m.author.name}</span>
          {m.own && ' (you)'}
          {m.author.instructor && <span className="ml-1 rounded-sm bg-bg-muted px-1.5 text-caption font-semibold">Instructor</span>} <time dateTime={m.createdAt} className="text-caption text-text-secondary">{when}</time>
        </p>
        <p className="mt-1 text-body break-words whitespace-pre-wrap">{m.body}</p>
        {m.own ? (
          <div className="mt-1 flex gap-2">
            {asking ? (
              <>
                <button type="button" autoFocus className={`${smallBtn} text-danger-600`} onClick={onDelete}>
                  Yes, delete
                </button>
                <button type="button" className={smallBtn} onClick={() => setAsking(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" className={smallBtn} aria-label={`Delete your message of ${when}`} onClick={() => setAsking(true)}>
                Delete
              </button>
            )}
          </div>
        ) : (
          canReport && <ReportButton path={`${path}/messages/${m.id}/report`} what="message" />
        )}
      </div>
    </li>
  );
}
