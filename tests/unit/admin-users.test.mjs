/** User management (FR-ADM-001): suite UT-ADM. Who may manage accounts, and the reason rule. */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-ADM-01', async () => {
  const { canManageUsers, canReview, isStaff, isSuperAdmin } = await import('@qademy/shared');
  // [roles, adminRole] -> [manages users, super admin, staff, reviews courses]
  const cases = [
    [['LEARNER'], null, false, false, false, false],
    [['LEARNER', 'INSTRUCTOR'], null, false, false, false, false],
    [['BUSINESS_ADMIN'], null, false, false, false, false],
    [['ADMIN'], null, true, true, true, true],
    [['LEARNER', 'ADMIN'], 'SUPER_ADMIN', true, true, true, true],
    [['LEARNER', 'ADMIN'], 'SUPPORT', true, false, true, false],
    [['LEARNER', 'ADMIN'], 'CONTENT_MODERATOR', false, false, true, true],
    [['LEARNER', 'ADMIN'], 'FINANCE', false, false, true, false],
    // An admin role without the ADMIN role grants nothing, but still counts as staff (so support can't touch it).
    [['LEARNER'], 'SUPER_ADMIN', false, false, true, false],
  ];
  for (const [roles, adminRole, manages, superAdmin, staff, reviews] of cases) {
    const who = `${roles.join('+')}/${adminRole}`;
    assert.equal(canManageUsers(roles, adminRole), manages, `manages users: ${who}`);
    assert.equal(isSuperAdmin(roles, adminRole), superAdmin, `super admin: ${who}`);
    assert.equal(isStaff(roles, adminRole), staff, `staff: ${who}`);
    assert.equal(canReview(roles, adminRole), reviews, `reviews courses: ${who}`);
  }
});

tc('UT-ADM-02', async () => {
  const { reasonProblem, ADMIN_USER_LIMITS, ADMIN_USER_FILTERS, ADMIN_USER_ROLES, AdminUserErrorCode, AuthErrorCode } = await import('@qademy/shared');
  assert.deepEqual(ADMIN_USER_LIMITS, { query: 100, reasonMin: 10, reasonMax: 1000, pageSize: 25 });
  for (const bad of [undefined, null, 42, '', '   ', 'Too short', '         x', ' spam ']) assert.match(reasonProblem(bad), /at least 10 characters/, JSON.stringify(bad));
  assert.equal(reasonProblem('Spam links.'), null);
  assert.equal(reasonProblem(`  ${'x'.repeat(10)}  `), null, 'the reason is measured without the spaces around it');
  assert.equal(reasonProblem('x'.repeat(1000)), null);
  assert.match(reasonProblem('x'.repeat(1001)), /1000 characters/);
  assert.deepEqual([...ADMIN_USER_FILTERS], ['current', 'active', 'suspended', 'deleted']);
  assert.deepEqual([...ADMIN_USER_ROLES], ['any', 'learner', 'instructor', 'staff']);
  assert.equal(AuthErrorCode.ACCOUNT_SUSPENDED, 'ACCOUNT_SUSPENDED');
  assert.deepEqual(Object.values(AdminUserErrorCode).sort(), ['USER_DELETE_BLOCKED', 'USER_EMAIL_TAKEN', 'USER_INVALID', 'USER_NOT_FOUND', 'USER_NO_CHANGE', 'USER_ROLE_BLOCKED', 'USER_SELF', 'USER_STAFF', 'USER_STATE']);
});

tc('UT-ADM-03', async () => {
  const { accountEditProblems, canViewAudit, auditActionLabel, AUDIT_ACTION_LABELS, ADMIN_BULK_ACTIONS, ADMIN_BULK_MAX, ADMIN_ROLE_OPTIONS, AUDIT_PAGE_SIZE, AUDIT_EXPORT_MAX } = await import('@qademy/shared');
  // Editing: only what is given is checked.
  assert.deepEqual(accountEditProblems({}), []);
  assert.deepEqual(accountEditProblems({ name: 'Ada Lovelace', email: 'ada@example.com', emailVerified: true, instructor: true, adminRole: 'SUPPORT', note: 'Asked by email' }), []);
  assert.deepEqual(accountEditProblems({ adminRole: null }), [], 'null takes admin access away');
  assert.deepEqual(accountEditProblems({ name: '   ' }), ['Give a name.']);
  assert.deepEqual(accountEditProblems({ name: 'x'.repeat(121) }), ['Keep the name to 120 characters.']);
  for (const email of ['ada', 'ada@example', 'ada @example.com', '"a"@example.com', `${'a'.repeat(250)}@x.com`]) assert.deepEqual(accountEditProblems({ email }), ['Give a valid email address.'], email);
  assert.deepEqual(accountEditProblems({ email: 'deleted-1@deleted.qademy.invalid' }), ['That address is reserved for deleted accounts.']);
  assert.deepEqual(accountEditProblems({ adminRole: 'KING' }), ['Choose an admin role from the list.']);
  assert.deepEqual(accountEditProblems({ note: 'x'.repeat(1001) }), ['Keep the note to 1000 characters.']);
  assert.equal(accountEditProblems({ name: '', email: 'x', adminRole: 'KING' }).length, 3, 'every problem at once');
  assert.deepEqual([...ADMIN_ROLE_OPTIONS], ['SUPER_ADMIN', 'CONTENT_MODERATOR', 'FINANCE', 'SUPPORT']);

  // Bulk actions and the audit log.
  assert.deepEqual([...ADMIN_BULK_ACTIONS], ['suspend', 'reactivate', 'delete']);
  assert.equal(ADMIN_BULK_MAX, 100);
  assert.equal(AUDIT_PAGE_SIZE, 50);
  assert.equal(AUDIT_EXPORT_MAX, 5000);
  assert.equal(canViewAudit(['LEARNER', 'ADMIN'], 'SUPER_ADMIN'), true);
  assert.equal(canViewAudit(['ADMIN'], null), true);
  for (const role of ['SUPPORT', 'CONTENT_MODERATOR', 'FINANCE']) assert.equal(canViewAudit(['LEARNER', 'ADMIN'], role), false, role);
  assert.equal(canViewAudit(['LEARNER'], null), false);
  // Every action the API writes has a label; an unknown one shows its code.
  for (const action of ['course.approve', 'course.approve-update', 'course.edit', 'course.reject', 'course.assign', 'course.unpublish', 'course.republish', 'course.delete', 'category.create', 'category.update', 'category.reorder', 'user.suspend', 'user.reactivate', 'user.update', 'user.delete', 'account.delete']) {
    assert.ok(AUDIT_ACTION_LABELS[action], action);
  }
  assert.equal(auditActionLabel('user.suspend'), 'Account suspended');
  assert.equal(auditActionLabel('something.new'), 'something.new');
});
