'use client';

import { useState } from 'react';
import { accountEditProblems, ADMIN_EDIT_LIMITS, ADMIN_ROLE_NAMES, ADMIN_ROLE_OPTIONS, type AdminRole, type AdminUserDetail, type AdminUserUpdate } from '@qademy/shared';
import { hint, input, primaryBtn, secondaryBtn } from '@/components/builder/ui';
import { messageOf, studioRequest } from '@/lib/studio-client';

/**
 * Edit an account's name, email (and whether it is verified) and roles (FR-ADM-001, FR-ADM-011). Only the fields that
 * changed are sent. The admin role is shown to super admins only; support admins change the instructor role.
 */
export function UserEdit({ user, onChange }: { user: AdminUserDetail; onChange: (u: AdminUserDetail) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [verified, setVerified] = useState(user.emailVerified);
  const [instructor, setInstructor] = useState(user.instructor);
  const [adminRole, setAdminRole] = useState<AdminRole | ''>(user.adminRole ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = (u: AdminUserDetail) => {
    setName(u.name);
    setEmail(u.email);
    setVerified(u.emailVerified);
    setInstructor(u.instructor);
    setAdminRole(u.adminRole ?? '');
    setNote('');
    setError(null);
  };

  const changes = (): AdminUserUpdate => {
    const c: AdminUserUpdate = {};
    if (name.trim() !== user.name) c.name = name;
    const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();
    if (emailChanged) c.email = email;
    if (verified !== user.emailVerified || emailChanged) c.emailVerified = verified;
    if (instructor !== user.instructor) c.instructor = instructor;
    if (user.can.editRoles && (adminRole || null) !== user.adminRole) c.adminRole = adminRole || null;
    return c;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const body = changes();
    if (!Object.keys(body).length) return setError('Nothing was changed.');
    const problems = accountEditProblems({ ...body, note });
    if (problems.length) return setError(problems.join(' '));
    if (body.adminRole !== undefined && !window.confirm(body.adminRole ? `Make ${user.name} a ${ADMIN_ROLE_NAMES[body.adminRole]}?` : `Take away ${user.name}’s admin access?`)) return;
    setBusy(true);
    setError(null);
    try {
      const next = await studioRequest<AdminUserDetail>('PATCH', `/admin/users/${encodeURIComponent(user.id)}`, { ...body, ...(note.trim() ? { note } : {}) });
      onChange(next);
      reset(next);
      setOpen(false);
      setNotice('Saved. They have been emailed about the change.');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (!user.can.edit) return null;
  return (
    <div className="mt-6 rounded-lg border border-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-h4">Details and roles</h2>
        {!open && (
          <button type="button" className={secondaryBtn} onClick={() => (reset(user), setNotice(null), setOpen(true))}>
            Edit details and roles
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={save} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className="block text-label text-text">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={ADMIN_EDIT_LIMITS.name} className={`${input} mt-1`} />
          </label>
          <label>
            <span className="block text-label text-text">Email address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                // A new address starts out unverified; tick the box if you checked it with them.
                if (e.target.value.trim().toLowerCase() !== user.email.toLowerCase()) setVerified(false);
              }}
              maxLength={ADMIN_EDIT_LIMITS.email}
              className={`${input} mt-1`}
            />
          </label>
          <label className="flex items-center gap-2 text-body-sm sm:col-span-2">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="size-4 accent-primary" />
            The email address is verified
          </label>
          <label className="flex items-center gap-2 text-body-sm sm:col-span-2">
            <input type="checkbox" checked={instructor} onChange={(e) => setInstructor(e.target.checked)} className="size-4 accent-primary" />
            Instructor: can build courses in the course builder
          </label>
          {user.can.editRoles ? (
            <label>
              <span className="block text-label text-text">Admin role</span>
              <select value={adminRole} onChange={(e) => setAdminRole(e.target.value as AdminRole | '')} className={`${input} mt-1`}>
                <option value="">None (not staff)</option>
                {ADMIN_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ADMIN_ROLE_NAMES[r]}
                  </option>
                ))}
              </select>
              <span className={hint}>Super admins manage everything; content moderators review courses; support admins manage learner and instructor accounts.</span>
            </label>
          ) : (
            <p className={`${hint} sm:col-span-2`}>Only a super admin can give or take away admin roles.</p>
          )}
          <label className="sm:col-span-2">
            <span className="block text-label text-text">Note (optional, sent to them by email)</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={ADMIN_EDIT_LIMITS.note} className={`${input} mt-1`} />
          </label>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button type="submit" className={primaryBtn} disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className={secondaryBtn} disabled={busy} onClick={() => (reset(user), setOpen(false))}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-4 text-body-sm text-danger-600">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-md bg-success-50 px-4 py-3 text-body-sm text-success-600">
          {notice}
        </p>
      )}
    </div>
  );
}
