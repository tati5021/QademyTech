/** Live classes and webinars (FR-ADV-004): times, meeting links, Zoom's signature and which recording is kept. */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { checkLiveClass, isMeetingUrl, liveClassState, momentOf, pickerTime } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const { isZoomSignature, pickRecording, zoomChallenge } = createRequire(import.meta.url)('../../apps/api/dist/modules/live/zoom.js');
const now = new Date('2027-01-05T10:00:00Z');
const good = { kind: 'CLASS', title: 'Questions and answers', about: '', startsAt: '2027-01-06T10:00:00Z', minutes: 60, provider: 'LINK', meetingUrl: 'https://meet.google.com/abc-defg-hij' };

tc('UT-LIVE-01', () => {
  assert.equal(checkLiveClass(good, now).ok, true);
  for (const [field, value] of [['title', 'Hey'], ['startsAt', '2027-01-05T09:59:00Z'], ['startsAt', 'tomorrow'], ['startsAt', '2028-06-01T10:00:00Z'], ['minutes', 5], ['minutes', '60'], ['kind', 'PARTY'], ['meetingUrl', 'https://evil.example/zoom.us']]) {
    const bad = checkLiveClass({ ...good, [field]: value }, now);
    assert.ok(!bad.ok && bad.problems[field], `${field}: ${value}`);
  }
  for (const url of ['https://us02web.zoom.us/j/123?pwd=x', 'https://teams.microsoft.com/l/meetup-join/x', 'https://acme.webex.com/meet/x']) assert.ok(isMeetingUrl(url), url);
  for (const url of ['http://zoom.us/j/1', 'https://zoom.us.evil.example/j/1', 'https://user@zoom.us/j/1', 'https://notzoom.us/j/1', 'https://zoom.us/', 'javascript:alert(1)', 5]) assert.ok(!isMeetingUrl(url), String(url));
  const c = { startsAt: '2027-01-05T10:00:00Z', minutes: 60 };
  const at = (time) => liveClassState(c, new Date(`2027-01-05T${time}Z`));
  assert.deepEqual(['09:49:59', '09:50:00', '11:30:00', '11:30:01'].map(at), ['UPCOMING', 'OPEN', 'OPEN', 'ENDED']);
  assert.equal(liveClassState({ ...c, canceledAt: now }, now), 'CANCELED');
});

tc('UT-LIVE-02', () => {
  assert.equal(momentOf('2027-01-05T18:30', 'Asia/Kolkata'), '2027-01-05T13:00:00.000Z');
  assert.equal(momentOf('2027-07-05T09:00', 'America/New_York'), '2027-07-05T13:00:00.000Z', 'summer time');
  assert.equal(momentOf('2027-01-05T09:00', 'America/New_York'), '2027-01-05T14:00:00.000Z', 'winter time');
  for (const zone of ['Asia/Kolkata', 'America/New_York', 'Australia/Lord_Howe', 'UTC']) for (const t of ['2027-03-14T12:00', '2027-10-31T23:59']) assert.equal(pickerTime(momentOf(t, zone), zone), t, zone);
  assert.ok(momentOf('2027-03-14T02:30', 'America/New_York'), 'a time that the clock skips');
  assert.equal(momentOf('', 'UTC'), null);
});

tc('UT-LIVE-03', () => {
  const body = Buffer.from('{"event":"recording.completed"}');
  const seconds = String(now.getTime() / 1000);
  const sign = (t, b = body, secret = 'key') => `v0=${createHmac('sha256', secret).update(`v0:${t}:${b}`).digest('hex')}`;
  assert.ok(isZoomSignature(body, seconds, sign(seconds), 'key', now.getTime()));
  assert.ok(!isZoomSignature(Buffer.from('{}'), seconds, sign(seconds), 'key', now.getTime()), 'changed');
  assert.ok(!isZoomSignature(body, seconds, sign(seconds, body, 'other'), 'key', now.getTime()), 'another key');
  assert.ok(!isZoomSignature(body, seconds, sign(seconds), 'key', now.getTime() + 301_000), 'old');
  assert.ok(!isZoomSignature(body, undefined, undefined, 'key'));
  assert.equal(zoomChallenge('abc', 'key').encryptedToken, createHmac('sha256', 'key').update('abc').digest('hex'));
  const file = (recording_type, file_size, more) => ({ file_type: 'MP4', status: 'completed', download_url: `https://zoom.us/rec/${recording_type}/${file_size}`, recording_type, file_size, ...more });
  const best = pickRecording([{ file_type: 'M4A', download_url: 'x' }, file('gallery_view', 900), file('shared_screen_with_speaker_view', 5), file('shared_screen_with_speaker_view', 50), file('unknown_view', 9999)]);
  assert.equal(best.download_url, 'https://zoom.us/rec/shared_screen_with_speaker_view/50');
  assert.equal(pickRecording([file('active_speaker', 1, { status: 'processing' })]), null);
  assert.equal(pickRecording(undefined), null);
});
