/** Subtitles in several languages (FR-ADV-008): suite UT-SUBT. */
import assert from 'node:assert/strict';
import { subtitleCounts } from '@qademy/db/dist/course-sync.js';
import { captionProblems, compareVersions, draftProblems, inLanguage, isCaptionsAddress, languageOfFile, parseCaptions, parseVtt, readSubtitles, searchTranscript, subtitleLabel, takesSubtitles, uploadedSubtitles, videoFileHtml } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const FILE = `${'ab12'.repeat(6)}.vtt`;
const UP = `/media/subtitles/${FILE}`;

tc('UT-SUBT-01', () => {
  // SubRip, as Windows programs write it: numbers, commas, colours and positions, and signs WebVTT would misread.
  const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\n{\\an8}<font color="#ff0">नमस्ते</font> <i>सब</i>\r\n\r\n2\r\n0:01:03,5 --> 0:01:04,25\r\nif a < b && b --> c\r\n\r\n';
  const made = readSubtitles(srt);
  assert.equal(made.vtt, 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nनमस्ते <i>सब</i>\n\n2\n00:01:03.500 --> 00:01:04.250\nif a &lt; b &amp;&amp; b → c\n');
  assert.deepEqual([made.lines, made.endSeconds], [2, 64]);
  assert.deepEqual(parseVtt(made.vtt).map((l) => l.text), ['नमस्ते सब', 'if a < b && b → c']);
  // WebVTT stays as it is.
  const vtt = 'WEBVTT - made by hand\n\nNOTE a note\n\n00:01.000 --> 00:02.000 align:start\n<v Asha>Hello</v>\n';
  assert.deepEqual(readSubtitles(vtt.replaceAll('\n', '\r\n')), { vtt, lines: 1, endSeconds: 2 });
  for (const [text, problem] of [['', /empty/], [' \n\n', /empty/], ['WEBVTT\n', /no lines/], ['Just some notes', /not a subtitles file/], ['<html></html>', /not a subtitles file/], ['1\n00:00:01,000 --> 00:00:02,000\n\n', /no lines/]])
    assert.match(readSubtitles(text).problem, problem, JSON.stringify(text));

  for (const [name, lang] of [['loops.hi.srt', 'hi'], ['loops_ta-in.vtt', 'ta-IN'], ['Loops EN.vtt', 'en'], ['Loops Hindi final.vtt', 'hi'], ['te.srt', 'te'], ['lesson.vtt', ''], ['how-to-do-it.vtt', ''], ['loops.zz.vtt', '']])
    assert.equal(languageOfFile(name), lang, name);
  assert.deepEqual(['hi', 'en'].map(subtitleLabel), ['हिन्दी', 'English']);
  // The chosen language, or the same one for another region.
  const list = [{ lang: 'en' }, { lang: 'ta-IN' }];
  assert.deepEqual([inLanguage(list, 'ta')?.lang, inLanguage(list, 'en-GB')?.lang, inLanguage(list, 'hi'), inLanguage(list, null)], ['ta-IN', 'en', undefined, undefined]);
  // Vowel signs count in a search.
  const lines = ['राम की किताब', 'राम का घर'].map((text, i) => ({ start: i, end: i + 1, text }));
  assert.deepEqual([searchTranscript(lines, 'की'), searchTranscript(lines, 'राम')], [[0], [0, 1]]);
});

tc('UT-SUBT-02', () => {
  assert.equal(uploadedSubtitles(UP), FILE);
  for (const url of [UP.replace('ab12', 'AB12'), `${UP}?x`, UP.replace('subtitles/', 'subtitles/../'), `https://x.example${UP}`, UP.replace('.vtt', '.srt')]) assert.equal(uploadedSubtitles(url), null, url);
  assert.ok(isCaptionsAddress(UP));
  assert.deepEqual(captionProblems([{ lang: 'hi', label: 'हिन्दी', url: UP }], 'P'), []);

  // Uploaded subtitles load from the player's own address and need no CORS; others do.
  const mp4 = 'https://cdn.example.com/a.mp4';
  const own = videoFileHtml(mp4, 'V', [{ lang: 'hi', label: 'हिन्दी', url: UP }]);
  assert.ok(own.includes(`<track kind="subtitles" src="subtitles/${FILE}" srclang="hi" label="हिन्दी"`));
  assert.ok(!own.includes('crossorigin'));
  const mixed = videoFileHtml(mp4, 'V', [{ lang: 'hi', label: 'हिन्दी', url: UP }, { lang: 'en', label: 'English', url: 'https://cdn.example.com/en.vtt' }]);
  assert.ok(mixed.includes('crossorigin="anonymous"'));

  // What a course has: videos, and how many have each language.
  const pkg = (...pages) => ({ modules: [{ title: 'M', sections: [{ title: 'S', pages: pages.map((html, i) => ({ title: `P${i}`, html })) }] }] });
  const yt = '<div><iframe src="https://www.youtube-nocookie.com/embed/abcdefgh"></iframe></div>';
  assert.deepEqual(subtitleCounts(pkg(own, mixed, yt, '<p>srclang="fr"</p>')), { videos: 3, subtitles: [{ lang: 'hi', videos: 2 }, { lang: 'en', videos: 1 }] });
  assert.deepEqual(subtitleCounts(pkg(yt, videoFileHtml(mp4, 'V'))), {}, 'none: nothing is said');
});

tc('UT-SUBT-03', () => {
  const mp4 = 'https://cdn.example.com/promo.mp4';
  const row = { lang: 'hi', label: 'हिन्दी', url: UP };
  for (const [url, takes] of [[mp4, true], ['https://youtu.be/dQw4w9WgXcQ', false], ['https://vimeo.com/12345', false], ['', false], [null, false], ['nonsense', false]]) assert.equal(takesSubtitles(url), takes, String(url));

  const details = { slug: 'a', title: 'A', subtitle: 'S', description: 'd'.repeat(60), level: 'BEGINNER', outcomes: ['o'], requirements: [], priceMinor: 0, codeLanguage: 'NONE', previewPages: 0, categoryId: null };
  const promo = (more) => draftProblems({ ...details, ...more }, { modules: [] }).filter((p) => p.startsWith('Promo video'));
  assert.deepEqual(promo({ promoVideoUrl: mp4, promoCaptions: [row] }), []);
  assert.equal(promo({ promoVideoUrl: 'https://youtu.be/dQw4w9WgXcQ', promoCaptions: [row] }).length, 1);
  assert.equal(promo({ promoVideoUrl: mp4, promoCaptions: [{ ...row, lang: '' }] }).length, 1);

  // Only the three texts are kept; anything else in the wrong form is refused.
  assert.deepEqual(parseCaptions([{ ...row, extra: 1 }]), [row]);
  assert.deepEqual(parseCaptions(null), []);
  for (const bad of ['x', {}, [null], [{ lang: 'hi' }], [{ ...row, url: 5 }], [{ ...row, url: 'x'.repeat(301) }], Array(21).fill(row)]) assert.throws(() => parseCaptions(bad));

  const version = { ...details, currency: 'INR', language: 'en', category: null, thumbnailUrl: null, promoVideoUrl: mp4, content: { modules: [] } };
  const fields = (a, b) => compareVersions(a, b).details.map((f) => f.field);
  assert.deepEqual(fields(version, { ...version, promoCaptions: [] }), []);
  assert.deepEqual(fields(version, { ...version, promoCaptions: [row] }), ['promoCaptions']);
});
