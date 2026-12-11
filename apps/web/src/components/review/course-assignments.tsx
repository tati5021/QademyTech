'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { AdminCourseRow, InstructorOption } from '@qademy/shared';
import { input } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

const STATUS: Record<string, string> = { DRAFT: 'being changed', REJECTED: 'sent back', IN_REVIEW: 'waiting for review' };

/** The course list with an instructor picker on each row; a change is saved at once (with a confirmation). */
export function CourseAssignments({ initialCourses, instructors }: { initialCourses: AdminCourseRow[]; instructors: InstructorOption[] }) {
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

  return (
    <>
      <div className="mt-6 max-w-sm">
        <label htmlFor="course-filter" className="sr-only">
          Find a course
        </label>
        <input id="course-filter" className={input} placeholder="Find a course, instructor or category" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <div className="mt-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-body-sm">
          <thead className="bg-bg-subtle text-caption text-text-secondary">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">Course</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Category</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Instructor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((c) => (
              <tr key={c.slug} className="align-top">
                <td className="px-4 py-3">
                  <Link href={`/courses/${c.slug}`} className="font-semibold hover:text-primary hover:underline">
                    {c.title}
                  </Link>
                  {c.status !== 'PUBLISHED' && <span className="ml-2 text-caption text-text-secondary">({c.status.toLowerCase()})</span>}
                  {c.openDraft && (
                    <p className="mt-0.5 text-caption text-amber-700">
                      Change {STATUS[c.openDraft.status] ?? 'in progress'} by {c.openDraft.author}
                    </p>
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
                <td colSpan={3} className="px-4 py-6 text-center text-text-secondary">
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
