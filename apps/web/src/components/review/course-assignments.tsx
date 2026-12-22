'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { AdminCourseRow, DraftDetail, InstructorOption } from '@qademy/shared';
import { input } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

const STATUS: Record<string, string> = { DRAFT: 'in progress', REJECTED: 'sent back', IN_REVIEW: 'waiting for review' };

type Action = 'edit' | 'unpublish' | 'publish' | 'delete';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const smallBtn = 'inline-flex h-8 items-center rounded-md border px-3 text-caption font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';

/**
 * A course's status and what a reviewer can do with it: edit it directly (unless they teach it); unpublish a published course; publish an unpublished one
 * again, or delete it when nobody ever enrolled in it or bought it (otherwise it stays, so learners keep it).
 */
function CourseStatus({ course: c, own, busy, onAct }: { course: AdminCourseRow; own: boolean; busy: boolean; onAct: (a: Action) => void }) {
  const published = c.status === 'PUBLISHED';
  const deletable = !published && c.learners === 0 && c.purchases === 0;
  return (
    <div className="flex flex-col items-start gap-2">
      <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${published ? 'bg-success-50 text-success-600' : 'bg-bg-muted text-text-secondary'}`}>
        {published ? 'Published' : c.status === 'UNPUBLISHED' ? 'Unpublished' : c.status.toLowerCase()}
      </span>
      <span className="text-caption text-text-secondary">
        {plural(c.learners, 'learner')} · {plural(c.purchases, 'order')}
      </span>
      <span className="flex flex-wrap gap-2">
        {!own && (
          <button type="button" className={`${smallBtn} border-border-strong text-text hover:border-primary hover:text-primary`} disabled={busy} onClick={() => onAct('edit')}>
            {c.staffEdit?.mine ? 'Continue editing' : 'Edit'}
          </button>
        )}
        {published && (
          <button type="button" className={`${smallBtn} border-border-strong text-text hover:border-primary hover:text-primary`} disabled={busy} onClick={() => onAct('unpublish')}>
            Unpublish
          </button>
        )}
        {c.status === 'UNPUBLISHED' && (
          <button type="button" className={`${smallBtn} border-primary text-primary hover:bg-teal-50`} disabled={busy} onClick={() => onAct('publish')}>
            Publish again
          </button>
        )}
        {!published && (
          <button
            type="button"
            className={`${smallBtn} border-danger-600 text-danger-600 hover:bg-danger-50`}
            disabled={busy || !deletable}
            title={deletable ? 'Delete this course' : 'Learners enrolled in or bought this course, so it stays (unpublished) for them'}
            onClick={() => onAct('delete')}
          >
            Delete
          </button>
        )}
      </span>
    </div>
  );
}

/** The course list with an instructor picker on each row; a change is saved at once (with a confirmation). */
export function CourseAssignments({ userId, initialCourses, instructors }: { userId: string; initialCourses: AdminCourseRow[]; instructors: InstructorOption[] }) {
  const router = useRouter();
  const [courses, setCourses] = useState(initialCourses);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ slug: string; text: string; error?: boolean } | null>(null);
  const [filter, setFilter] = useState('');

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? courses.filter((c) => `${c.title} ${c.instructor.name} ${c.category?.name ?? ''}`.toLowerCase().includes(f)) : courses;
  }, [courses, filter]);

  const assign = async (course: AdminCourseRow, instructorId: string) => {
    const teacher = instructors.find((i) => i.id === instructorId);
    if (!teacher || instructorId === course.instructor.id) return;
    const moving = course.openDraft ? ` The change ${course.openDraft.author} has started moves to ${teacher.name} too.` : '';
    if (!window.confirm(`Make ${teacher.name} the instructor of “${course.title}”?${moving}`)) return;
    setBusy(course.slug);
    setNotice(null);
    try {
      setCourses(await studioRequest<AdminCourseRow[]>('PUT', `/admin/courses/${encodeURIComponent(course.slug)}/instructor`, { instructorId }));
      setNotice({ slug: course.slug, text: `${teacher.name} teaches it now.` });
    } catch (err) {
      setNotice({ slug: course.slug, text: messageOf(err), error: true });
    } finally {
      setBusy(null);
    }
  };

  /** Open the course in the builder for a direct edit, after saying whose work it touches. */
  const edit = async (course: AdminCourseRow) => {
    const other = course.staffEdit && !course.staffEdit.mine ? course.staffEdit.author : null;
    const ask = other
      ? `${other} is already editing “${course.title}”. Take over their edit, with the changes they have made so far? They can no longer change it.`
      : course.openDraft && !course.staffEdit
        ? `${course.openDraft.author} has a change to “${course.title}” open. Your edit starts from the published version, without their change. They are told when you publish, so they don’t undo yours.\n\nEdit the course?`
        : null;
    if (ask && !window.confirm(ask)) return;
    setBusy(course.slug);
    setNotice(null);
    try {
      const draft = await studioRequest<DraftDetail>('POST', `/admin/courses/${encodeURIComponent(course.slug)}/edit`, { takeOver: !!other });
      router.push(`/instructor/courses/${draft.id}`);
    } catch (err) {
      setNotice({ slug: course.slug, text: messageOf(err), error: true });
      setBusy(null);
    }
  };

  /**
   * Unpublish (with the reason the instructor gets the course back with), publish again or delete, after saying what
   * happens to learners and the instructor.
   */
  const act = async (course: AdminCourseRow, action: Action) => {
    if (action === 'edit') return edit(course);
    const learners = plural(course.learners, 'learner');
    let body: { reason: string } | undefined;
    if (action === 'unpublish') {
      const reason = window.prompt(
        `Unpublish “${course.title}” and send it back to ${course.instructor.name} to check?\n\n` +
          `It leaves the catalog and nobody new can enrol in it or buy it. ${course.learners ? `The ${learners} already enrolled keep it.` : 'Nobody is enrolled in it.'} ` +
          'It is back in the catalog once you approve the instructor’s change.\n\nWhy? Tell the instructor what to check (at least 10 characters):',
      );
      if (reason === null) return;
      if (reason.trim().length < 10) {
        setNotice({ slug: course.slug, text: 'Give the instructor a reason of at least 10 characters.', error: true });
        return;
      }
      body = { reason: reason.trim() };
    } else {
      const ask = {
        publish: `Publish “${course.title}” again? It goes back in the catalog straight away${course.openDraft?.status === 'REJECTED' ? ', and no longer waits for its instructor to check it' : ''}.`,
        delete: `Delete “${course.title}” for good? Its catalog page, curriculum and drafts are removed. Its files are kept in the archive folder.`,
      }[action];
      if (!window.confirm(ask)) return;
    }
    setBusy(course.slug);
    setNotice(null);
    try {
      const path = `/admin/courses/${encodeURIComponent(course.slug)}`;
      setCourses(await studioRequest<AdminCourseRow[]>(action === 'delete' ? 'DELETE' : 'POST', action === 'delete' ? path : `${path}/${action}`, body));
      setNotice(
        action === 'delete'
          ? { slug: '', text: `“${course.title}” was deleted.` }
          : { slug: course.slug, text: action === 'unpublish' ? `Unpublished and sent back to ${course.instructor.name}.` : 'Published again.' },
      );
    } catch (err) {
      setNotice({ slug: course.slug, text: messageOf(err), error: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {notice?.slug === '' && (
        <p role="status" className="mt-6 text-body-sm text-success-600">
          {notice.text}
        </p>
      )}
      <div className="mt-6 max-w-sm">
        <label htmlFor="course-filter" className="sr-only">
          Find a course
        </label>
        <input id="course-filter" className={input} placeholder="Find a course, instructor or category" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <div className="relative mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-body-sm">
          <thead className="bg-bg-subtle text-caption text-text-secondary">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">Course</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Category</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Instructor</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((c) => (
              <tr key={c.slug} className="align-top">
                <td className="px-4 py-3">
                  {c.status === 'PUBLISHED' ? (
                    <Link href={`/courses/${c.slug}`} className="font-semibold hover:text-primary hover:underline">
                      {c.title}
                    </Link>
                  ) : (
                    <span className="font-semibold">{c.title}</span>
                  )}
                  <p className="mt-0.5 text-caption">
                    <Link href={`/admin/courses/${encodeURIComponent(c.slug)}/versions`} className="text-primary underline underline-offset-2">
                      Versions<span className="sr-only"> of {c.title}</span>
                    </Link>
                  </p>
                  {c.openDraft &&
                    (c.openDraft.status === 'IN_REVIEW' ? (
                      <p className="mt-0.5 text-caption">
                        <Link href={`/admin/review/${c.openDraft.id}`} className="font-semibold text-primary underline">
                          {c.status === 'UNPUBLISHED' ? 'Resubmitted' : 'Change submitted'} by {c.openDraft.author}: review it
                        </Link>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-caption text-amber-700">
                        Change {STATUS[c.openDraft.status] ?? 'in progress'} by {c.openDraft.author}
                      </p>
                    ))}
                  {c.staffEdit && (
                    <p className="mt-0.5 text-caption text-amber-700">{c.staffEdit.mine ? 'You are editing it: not published yet' : `Being edited by ${c.staffEdit.author}`}</p>
                  )}
                </td>
                <td className="px-4 py-3 text-text-secondary">{c.category ? `${c.category.parent ? `${c.category.parent} › ` : ''}${c.category.name}` : '—'}</td>
                <td className="px-4 py-3">
                  <label className="sr-only" htmlFor={`teacher-${c.slug}`}>
                    Instructor of {c.title}
                  </label>
                  <select
                    id={`teacher-${c.slug}`}
                    className={`${input} !py-1.5 min-w-56`}
                    value={c.instructor.id}
                    disabled={busy !== null}
                    onChange={(e) => assign(c, e.target.value)}
                  >
                    {/* The current instructor may not be in the list (e.g. an account that no longer teaches). */}
                    {!instructors.some((i) => i.id === c.instructor.id) && <option value={c.instructor.id}>{c.instructor.name}</option>}
                    {instructors.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.email})
                      </option>
                    ))}
                  </select>
                  {busy === c.slug && <p className="mt-1 text-caption text-text-secondary">Saving…</p>}
                </td>
                <td className="px-4 py-3">
                  <CourseStatus course={c} own={c.instructor.id === userId} busy={busy !== null} onAct={(a) => act(c, a)} />
                  {notice?.slug === c.slug && (
                    <p role={notice.error ? 'alert' : 'status'} className={`mt-1 text-caption ${notice.error ? 'text-danger-600' : 'text-success-600'}`}>
                      {notice.text}
                    </p>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-text-secondary">
                  No course matches “{filter}”.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
