/** Lesson videos (FR-LRN-001): suite UT-VID. Address rules, captions checks and the markup the player starts from. */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const STREAM = 'https://cdn.example.com/course/intro/master.m3u8';
const FILE = 'https://cdn.example.com/course/intro/clip.mp4';
const EN = { lang: 'en', label: 'English', url: 'https://cdn.example.com/course/intro/en.vtt' };
const HI = { lang: 'hi', label: 'हिन्दी', url: 'https://cdn.example.com/course/intro/hi.vtt' };

tc('UT-VID-01', async () => {
  const { isVideoAddress, videoFileKind, isCaptionsAddress, renderPageHtml, videoFileHtml } = await import('@qademy/shared');

  // Which addresses are accepted, and as what.
  const kinds = {
    [STREAM]: 'hls',
    [FILE]: 'mp4',
    'https://cdn.example.com/a.M4V': 'mp4',
    'https://cdn.example.com/a.webm?token=abc&exp=1': 'webm',
    'http://localhost:9000/a.m3u8': 'hls', // a local server, outside production
    'http://127.0.0.1:8080/a.mp4': 'mp4',
  };
  for (const [url, kind] of Object.entries(kinds)) {
    assert.equal(videoFileKind(url), kind, url);
    assert.ok(isVideoAddress(url), url);
  }
  for (const url of [
    'http://cdn.example.com/a.mp4', // not https
    'http://localhost.example.com/a.mp4',
    'https://cdn.example.com/a.mov',
    'https://cdn.example.com/a.mp4/page.html',
    'javascript:alert(1)//a.mp4',
    'data:video/mp4;base64,AAAA.mp4',
    'https://user:secret@cdn.example.com/a.mp4',
    'https://cdn.example.com/a".mp4',
    "https://cdn.example.com/a'onerror='x.mp4",
    'https://cdn.example.com/a b.mp4',
    `https://cdn.example.com/${'a'.repeat(300)}.mp4`,
    '',
  ]) {
    assert.equal(videoFileKind(url), null, url);
    assert.equal(isVideoAddress(url), false, url);
  }
  assert.ok(isVideoAddress('https://www.youtube.com/watch?v=dQw4w9WgXcQ') && videoFileKind('https://www.youtube.com/watch?v=dQw4w9WgXcQ') === null, 'YouTube is a video, but not a file');
  assert.ok(isCaptionsAddress(EN.url));
  for (const url of ['https://cdn.example.com/en.srt', 'http://cdn.example.com/en.vtt', 'https://cdn.example.com/en.vtt.js']) assert.equal(isCaptionsAddress(url), false, url);

  // A stream: the player markup, with a subtitles track per complete captions file and CORS for hls.js and the tracks.
  const stream = renderPageHtml({ title: 'Intro "one" <1>', markdown: 'Text', videoUrl: STREAM, captions: [EN, HI, { lang: 'ta', label: '', url: '' }] });
  assert.match(stream, /^<figure class="qv" data-kind="hls" data-src="https:\/\/cdn\.example\.com\/course\/intro\/master\.m3u8" data-title="Intro &quot;one&quot; &lt;1&gt;">/);
  assert.match(stream, /<video controls preload="metadata" playsinline crossorigin="anonymous" aria-label="Video: Intro &quot;one&quot; &lt;1&gt;">/);
  assert.match(stream, /<source src="[^"]+master\.m3u8" type="application\/vnd\.apple\.mpegurl">/);
  assert.match(stream, /<track kind="subtitles" src="[^"]+en\.vtt" srclang="en" label="English" data-default><track kind="subtitles" src="[^"]+hi\.vtt" srclang="hi" label="हिन्दी"><\/video><\/figure>/);
  assert.equal((stream.match(/<track /g) ?? []).length, 2, 'the half-filled captions row is left out');
  assert.match(stream, /<\/figure>\n<p>Text<\/p>/, 'the text follows the video');

  // A plain file without captions: no CORS asked for, so files on hosts without CORS still play.
  const file = videoFileHtml(FILE, 'Clip');
  assert.match(file, /data-kind="mp4"/);
  assert.match(file, /<video controls preload="metadata" playsinline aria-label="Video: Clip"><source src="[^"]+clip\.mp4" type="video\/mp4"><\/video>/);
  assert.match(videoFileHtml('https://cdn.example.com/a.webm', 'W', [EN]), /type="video\/webm"/);
  assert.match(videoFileHtml('https://cdn.example.com/a.webm', 'W', [EN]), /crossorigin="anonymous"/, 'captions from another site need CORS');
  assert.equal(videoFileHtml('https://cdn.example.com/a.mov', 'X'), '', 'nothing for an address that is not a video file');

  // YouTube stays an embed; captions given for it are not drawn.
  const yt = renderPageHtml({ title: 'Y', markdown: '', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', captions: [EN] });
  assert.match(yt, /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
  assert.ok(!yt.includes('<track') && !yt.includes('figure'));
  assert.equal(renderPageHtml({ title: 'N', markdown: 'Only text' }).trim(), '<p>Only text</p>', 'no video, only the text');
});

tc('UT-VID-02', async () => {
  const { parseDraftContent, draftProblems } = await import('@qademy/shared');
  const page = (over) => ({ id: 'p1', title: 'Video page', kind: 'text', markdown: 'Watch this.', videoUrl: STREAM, ...over });
  const draft = (over) => ({ modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L', pages: [page(over)] }] }] });
  const details = { title: 'T', slug: 'tb-vid', subtitle: 'S', description: 'A description that is long enough for the course page, over fifty.', level: 'BEGINNER', outcomes: ['O'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 1, categoryId: null };
  const pageOf = (c) => c.modules[0].lessons[0].pages[0];

  // Saving keeps captions as typed, so a half-filled row does not stop the builder saving.
  assert.deepEqual(pageOf(parseDraftContent(draft({ captions: [EN, HI] }))).captions, [EN, HI]);
  assert.deepEqual(pageOf(parseDraftContent(draft({ captions: [{ lang: ' en ', label: '', url: '' }] }))).captions, [{ lang: 'en', label: '', url: '' }]);
  assert.equal(pageOf(parseDraftContent(draft({ captions: [] }))).captions, undefined, 'no captions, no field');
  assert.throws(() => parseDraftContent(draft({ captions: Array(21).fill(EN) })), /at most 20 captions files/);
  assert.throws(() => parseDraftContent(draft({ captions: 'en.vtt' })), /captions must be a list/);
  assert.throws(() => parseDraftContent(draft({ videoUrl: 'http://cdn.example.com/a.mp4' })), /YouTube or Vimeo link, or an https address of an \.m3u8 stream or an \.mp4 or \.webm file/);
  assert.equal(pageOf(parseDraftContent(draft({ videoUrl: FILE }))).videoUrl, FILE);

  // Submitting needs them complete, in distinct languages, and on a hosted video.
  const problems = (over) => draftProblems(details, parseDraftContent(draft(over)));
  assert.deepEqual(problems({ captions: [EN, HI] }), [], 'complete captions pass');
  assert.deepEqual(problems({}), [], 'a video without captions passes');
  const half = problems({ captions: [{ lang: 'en', label: '', url: '' }] });
  assert.ok(half.some((p) => /captions 1: the captions must be a \.vtt file at an https address, or a file uploaded here\./.test(p)), half.join(' | '));
  assert.ok(half.some((p) => /captions 1: give the language's name/.test(p)));
  assert.ok(problems({ captions: [{ ...EN, lang: 'English' }] }).some((p) => /give the language as a code such as en, hi or ta-IN/.test(p)));
  assert.ok(problems({ captions: [EN, { ...HI, lang: 'en' }] }).some((p) => /captions 2: there are already captions in en/.test(p)));
  assert.ok(problems({ captions: [{ ...EN, lang: 'EN' }] }).some((p) => /give the language as a code/.test(p)), 'codes are lower case');
  assert.ok(problems({ videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', captions: [EN] }).some((p) => /captions need a hosted video file or stream/.test(p)));
  assert.ok(problems({ videoUrl: undefined, captions: [EN] }).some((p) => /captions need a hosted video file or stream/.test(p)));
  assert.deepEqual(problems({ captions: [{ ...EN, lang: 'ta-IN', label: 'தமிழ்' }] }), [], 'a regional language code is fine');
});

tc('UT-VID-03', async () => {
  const { joinWatched, watchedShare, hasLessonVideo, renderPageHtml, WATCHED_PARTS_MAX, LECTURE_COMPLETE_THRESHOLD } = await import('@qademy/shared');
  assert.equal(LECTURE_COMPLETE_THRESHOLD, 0.9);

  assert.deepEqual(joinWatched([[20, 30], [0, 10], [5, 12], [12.4, 15], [40, 40]]), [[0, 15], [20, 30]], 'in order, joined, empty ones left out');
  const given = [[0, 5], [4, 8]];
  joinWatched(given);
  assert.deepEqual(given, [[0, 5], [4, 8]], 'the parts given are not changed');
  const many = joinWatched(Array.from({ length: WATCHED_PARTS_MAX + 50 }, (_, i) => [i * 10, i * 10 + (i < 50 ? 1 : 3)]));
  assert.equal(many.length, WATCHED_PARTS_MAX);
  assert.ok(many.every(([a, b]) => b - a === 3), 'the shortest are dropped');

  assert.equal(watchedShare([[0, 50], [0, 50], [20, 50]], 100), 0.5, 'watching again counts once');
  assert.equal(watchedShare([[0, 1], [95, 100]], 100), 0.06, 'skipping to the end is not watching');
  assert.equal(watchedShare([[0, 500]], 100), 1, 'never more than the whole video');
  assert.equal(watchedShare([[0, 10]], 0), 0);

  const page = (videoUrl) => renderPageHtml({ markdown: 'Text', title: 'T', videoUrl });
  for (const url of [STREAM, FILE, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://vimeo.com/76979871', '/media/videos/0123456789abcdef01234567/master.m3u8'])
    assert.equal(hasLessonVideo(page(url)), true, url);
  assert.equal(hasLessonVideo(page(undefined)), false);
  assert.equal(hasLessonVideo(renderPageHtml({ markdown: '```html\n<figure class="qv"></figure>\n```', title: 'T' })), false, 'markup shown as code is not a video');
  assert.equal(hasLessonVideo('<figure class="diagram"></figure><iframe src="https://example.com/"></iframe>'), false);
  assert.equal(hasLessonVideo(undefined), false);
});

tc('UT-VID-04', async () => {
  const { minutesFor, packageStats, videoLengths } = await import('@qademy/db/dist/course-sync.js');
  const { formatDuration, renderPageHtml, uploadedVideoUrl } = await import('@qademy/shared');
  const A = 'a'.repeat(24), B = 'b'.repeat(24);
  const page = (videoUrl, words = 180) => ({ title: 'P', html: renderPageHtml({ title: 'P', markdown: 'word '.repeat(words), videoUrl }) });
  const videos = new Map([[A, 600]]);

  assert.equal(minutesFor(page(undefined), videos), 1);
  assert.equal(minutesFor(page(uploadedVideoUrl(A)), videos), 11, '1 minute of reading and 10 of video');
  assert.equal(minutesFor(page(uploadedVideoUrl(A))), 1, 'a length that is not known adds nothing');
  assert.equal(minutesFor(page(uploadedVideoUrl(B)), videos), 1);
  assert.equal(minutesFor(page('https://vimeo.com/76979871'), videos), 1);
  assert.equal(minutesFor({ ...page(uploadedVideoUrl(A)), lab: true }, videos), 23, 'a lab with a video');
  assert.equal(minutesFor({ title: 'Q', quiz: { minutes: 20, questions: [] } }, videos), 20);

  const pkg = { title: 'C', modules: [{ title: 'M', sections: [{ title: 'S', pages: [page(uploadedVideoUrl(A)), page(uploadedVideoUrl(B)), page(FILE)] }] }] };
  assert.equal(packageStats(pkg, true, videos).minutes, 13);
  let asked;
  const db = { videoAsset: { findMany: async (q) => ((asked = q.where.id.in), [{ id: A, durationSeconds: 600 }]) } };
  assert.deepEqual([...(await videoLengths(db, pkg))], [[A, 600]]);
  assert.deepEqual(asked, [A, B], 'only uploaded videos are looked up');

  assert.deepEqual([60, 3000, 3600, 5100].map(formatDuration), ['1 min', '50 min', '1 h', '1 h 25 min']);
});
