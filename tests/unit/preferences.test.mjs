/**
 * Preferences (FR-ACC-007): suite UT-PREF. Time zones (which are real, their current names, the chooser's list and
 * labels), dates shown in a time zone, and the course-language rules.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-PREF-01', async () => {
  const { isTimeZone, currentZoneName, timeZoneList, timeZoneLabel, formatInZone, DEFAULT_TIME_ZONE, DOCUMENT_TIME_ZONE } = await import('@qademy/shared');

  // Real IANA zones, old names included; abbreviations, offsets and made-up zones are not.
  for (const z of ['Asia/Kolkata', 'Asia/Calcutta', 'Europe/London', 'America/Argentina/Buenos_Aires', 'UTC']) assert.ok(isTimeZone(z), z);
  for (const z of ['IST', 'GMT', '+05:30', 'Mars/Base', 'Asia/', '', 'a'.repeat(65), null, 5]) assert.ok(!isTimeZone(z), String(z));
  assert.equal(currentZoneName('Asia/Calcutta'), 'Asia/Kolkata');
  assert.equal(currentZoneName('Europe/Kiev'), 'Europe/Kyiv');
  assert.equal(currentZoneName('Europe/London'), 'Europe/London');

  // The chooser: UTC first, then A–Z under current names.
  const list = timeZoneList();
  assert.equal(list[0], 'UTC');
  assert.ok(list.length > 300, `${list.length} zones`);
  assert.ok(list.includes('Asia/Kolkata') && !list.includes('Asia/Calcutta'), 'India under its current name');
  assert.deepEqual(list.slice(1), [...list.slice(1)].sort(), 'A–Z');
  assert.ok(list.every(isTimeZone));
  assert.equal(timeZoneLabel('Asia/Kolkata'), 'Asia/Kolkata (GMT+5:30)');
  assert.equal(timeZoneLabel('America/New_York', new Date('2026-01-15T12:00:00Z')), 'America/New York (GMT-5)');
  assert.equal(timeZoneLabel('America/New_York', new Date('2026-07-15T12:00:00Z')), 'America/New York (GMT-4)', 'summer time');
  assert.equal(timeZoneLabel('UTC'), 'UTC (GMT+0)');

  // One moment, shown in each zone: the day can differ.
  const at = '2026-12-15T20:30:00Z';
  assert.equal(formatInZone(at, 'dateTime', 'Asia/Kolkata'), '16 Dec 2026, 2:00 am');
  assert.equal(formatInZone(at, 'dateTime', 'Europe/London'), '15 Dec 2026, 8:30 pm');
  assert.equal(formatInZone(at, 'longDate', 'America/Los_Angeles'), '15 December 2026');
  assert.equal(formatInZone(at, 'date', 'Pacific/Kiritimati'), '16 Dec 2026');
  assert.equal(formatInZone(at, 'dateTimeSeconds', 'UTC'), '15 Dec 2026, 8:30:00 pm');
  assert.equal(formatInZone(at, 'month', 'Asia/Kolkata'), 'December 2026');
  assert.equal(formatInZone(new Date(at), 'time', 'Asia/Kolkata'), '2:00:00 am');
  // An unknown zone falls back to India time; no moment shows nothing.
  assert.equal(formatInZone(at, 'dateTime', 'IST'), formatInZone(at, 'dateTime', 'Asia/Kolkata'));
  assert.equal(formatInZone(at, 'dateTime', null), '16 Dec 2026, 2:00 am');
  assert.equal(formatInZone(null, 'date', 'UTC'), '');
  assert.equal(formatInZone('not a date', 'date', 'UTC'), '');
  // Guests, and tax invoices and certificates, use India time.
  assert.equal(DEFAULT_TIME_ZONE, 'Asia/Kolkata');
  assert.equal(DOCUMENT_TIME_ZONE, 'Asia/Kolkata');
});

tc('UT-PREF-02', async () => {
  const { parseCourseLanguages, preferenceProblems, languageLabel, languageList, COURSE_LANGUAGE_OPTIONS, MAX_COURSE_LANGUAGES } = await import('@qademy/shared');

  assert.deepEqual(parseCourseLanguages(['hi', ' en ', 'hi']), ['hi', 'en'], 'trimmed, repeats dropped, order kept');
  assert.deepEqual(parseCourseLanguages('en,pt-BR'), ['en', 'pt-BR'], 'a cookie value');
  assert.deepEqual(parseCourseLanguages([]), []);
  assert.deepEqual(parseCourseLanguages(''), []);
  for (const bad of [['English'], ['en_US'], ['EN'], ['en', 5], 'en;hi', null, { en: true }]) assert.equal(parseCourseLanguages(bad), null, JSON.stringify(bad));
  const eleven = ['en', 'hi', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'ml', 'pa'];
  assert.equal(MAX_COURSE_LANGUAGES, 10);
  assert.equal(parseCourseLanguages(eleven), null, 'at most 10');
  assert.equal(parseCourseLanguages(eleven.slice(0, 10)).length, 10);

  assert.deepEqual(preferenceProblems({}), []);
  assert.deepEqual(preferenceProblems({ timeZone: 'Europe/London', courseLanguages: ['en'] }), []);
  assert.deepEqual(preferenceProblems({ timeZone: 'IST', courseLanguages: eleven }), [
    'Choose a time zone from the list, such as Asia/Kolkata.',
    'Choose up to 10 course languages from the list.',
  ]);

  // The chooser's languages: English and India's languages first; names in English with their own name.
  assert.deepEqual(COURSE_LANGUAGE_OPTIONS.slice(0, 3), ['en', 'hi', 'bn']);
  assert.ok(COURSE_LANGUAGE_OPTIONS.every((c) => parseCourseLanguages([c])));
  assert.equal(languageLabel('en'), 'English');
  assert.equal(languageLabel('hi'), 'Hindi (हिन्दी)');
  assert.equal(languageLabel('ta'), 'Tamil (தமிழ்)');
  assert.equal(languageList(['en']), 'English');
  assert.equal(languageList(['en', 'hi']), 'English and Hindi');
  assert.equal(languageList(['en', 'hi', 'ta']), 'English, Hindi and Tamil');
});
