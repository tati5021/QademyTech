/**
 * Notification choices (FR-NOT-007): suite UT-NOT. Reading stored choices, the defaults, marketing email following the
 * sign-up opt-in, which topic a notification type is in, and hiding an address on the unsubscribe page.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-NOT-01', async () => {
  const {
    parseNotificationPrefs,
    wantsNotification,
    topicOfNotificationType,
    maskEmail,
    NOTIFICATION_TOPICS,
  } = await import('@qademy/shared');

  // Only known topics, the channels each one uses, and true or false are kept.
  assert.deepEqual(
    parseNotificationPrefs({
      'course-updates': { email: false, inApp: true, push: true },
      'review-queue': { email: 'no', inApp: false },
      marketing: { email: true, inApp: true },
      'made-up': { email: false },
    }),
    {
      'course-updates': { email: false, inApp: true },
      'review-queue': { inApp: false },
      marketing: { email: true },
    },
  );
  for (const junk of [
    null,
    undefined,
    'x',
    3,
    [],
    [{ 'course-updates': { email: false } }],
    { 'course-updates': [] },
    { 'course-updates': null },
  ]) {
    assert.deepEqual(parseNotificationPrefs(junk), {}, JSON.stringify(junk));
  }

  // Defaults: course and review notifications on both channels, reminders and replies on the phone app too; offers and news by email only, and off.
  assert.deepEqual(Object.fromEntries(NOTIFICATION_TOPICS.map((t) => [t.key, t.defaults])), {
    'course-updates': { email: true, inApp: true },
    'course-reviews': { email: true, inApp: true },
    'review-queue': { email: true, inApp: true },
    'qa-replies': { email: true, inApp: true, push: true },
    'qa-questions': { email: true, inApp: true },
    'assignment-submissions': { email: true, inApp: true },
    'assignment-results': { email: true, inApp: true, push: true },
    'course-announcements': { email: true, inApp: true, push: true },
    'live-classes': { email: true, inApp: true, push: true },
    'review-replies': { email: true, inApp: true, push: true },
    'study-groups': { email: true, inApp: true, push: true },
    'learning-reminders': { email: true, push: true },
    'learning-goals': { email: true, inApp: true, push: true },
    achievements: { inApp: true },
    marketing: { email: false },
  });
  assert.equal(wantsNotification({}, false, 'course-updates', 'email'), true);
  assert.equal(wantsNotification({}, false, 'review-queue', 'inApp'), true);
  assert.equal(
    wantsNotification({ 'course-updates': { email: false } }, false, 'course-updates', 'email'),
    false,
  );
  assert.equal(
    wantsNotification({ 'course-updates': { email: false } }, false, 'course-updates', 'inApp'),
    true,
    'one channel off leaves the other on',
  );

  // Marketing email is the sign-up opt-in, whatever is stored; it has no in-app channel; unknown topics get nothing.
  assert.equal(wantsNotification({}, true, 'marketing', 'email'), true);
  assert.equal(
    wantsNotification({ marketing: { email: true } }, false, 'marketing', 'email'),
    false,
  );
  assert.equal(wantsNotification({}, true, 'marketing', 'inApp'), false);
  assert.equal(wantsNotification({}, true, 'made-up', 'email'), false);

  // In-app notification types belong to topics.
  assert.equal(topicOfNotificationType('course.submitted'), 'review-queue');
  for (const t of [
    'course.approved',
    'course.rejected',
    'course.assigned',
    'course.unpublished',
    'course.published',
    'course.deleted',
  ]) {
    assert.equal(topicOfNotificationType(t), 'course-updates', t);
  }
  assert.equal(topicOfNotificationType('review.new'), 'course-reviews');
  assert.equal(topicOfNotificationType('qa.answer'), 'qa-replies');
  assert.equal(topicOfNotificationType('qa.accepted'), 'qa-replies');
  assert.equal(topicOfNotificationType('qa.question'), 'qa-questions');
  assert.equal(topicOfNotificationType('assignment.submitted'), 'assignment-submissions');
  assert.equal(topicOfNotificationType('assignment.graded'), 'assignment-results');
  assert.equal(topicOfNotificationType('assignment.returned'), 'assignment-results');
  assert.equal(topicOfNotificationType('course.announcement'), 'course-announcements');
  assert.equal(topicOfNotificationType('review.reply'), 'review-replies');
  assert.equal(topicOfNotificationType('learning.reminder'), 'learning-reminders');
  assert.equal(topicOfNotificationType('goal.reminder'), 'learning-goals');
  assert.equal(topicOfNotificationType('badge.earned'), 'achievements');
  // Learning reminders are sent by email only (FR-NOT-004).
  assert.equal(wantsNotification({}, false, 'learning-reminders', 'inApp'), false);
  assert.equal(topicOfNotificationType('review.new'), 'course-reviews');
  assert.equal(topicOfNotificationType('order.paid'), null);

  // The unsubscribe page shows the address with its name hidden.
  assert.equal(maskEmail('sam.k@example.com'), 's•••@example.com');
  assert.equal(maskEmail('a@b.co'), 'a•••@b.co');
  assert.equal(maskEmail('not-an-email'), '•••');
});
