/** The AI tutor, summaries and practice (FR-ADV-001 to 003): what is read, how it is searched, and what is sent to Claude. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { aiModel, findPassages, indexPages, pageSource, sourceHash } from '@qademy/ai';
import { checkStudyAid, checkTutorQuestion } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:05.000\nA loop repeats a block of code.\n\n00:01:10.000 --> 00:01:15.000\nUse break to leave a loop early.\n';
const lecture = { pageId: 'p1', title: 'Loops', lesson: 'Basics', html: '<figure class="qv" data-src="x"><video><track kind="subtitles" src="subtitles/hi.vtt" srclang="hi"><track kind="subtitles" src="subtitles/en.vtt" srclang="en"></video></figure><p>Read &amp; try.</p><pre>for i in range(3):\n    print(i)</pre>' };
const other = { pageId: 'p2', title: 'Functions', lesson: 'Basics', html: '<p>A function returns a value to its caller.</p>' };
const read = (file) => (file === 'en.vtt' ? VTT : null);
const pages = [pageSource(lecture, 'en', read), pageSource(other, 'en', read)];

tc('UT-AI-01', () => {
  const [p] = pages;
  assert.equal(p.hasVideo, true);
  assert.deepEqual(p.passages.map((s) => s.seconds), [1, 70, null], 'what is said, with its time, then the text');
  assert.equal(p.passages[2].text, 'Read & try.\nfor i in range(3):\n    print(i)');
  assert.notEqual(sourceHash(p), sourceHash(pageSource(lecture, 'en', () => null)));
  const index = indexPages(pages);
  const early = findPassages(index, 'How do I leave a loop early?', null);
  assert.equal(early.matched, true);
  assert.ok(early.pages[0].passages.some((s) => s.seconds === 70));
  assert.deepEqual(findPassages(index, 'What does a function return?', null).pages.map((x) => x.pageId), ['p2']);
  const foreign = findPassages(index, 'लूप क्या है?', 'p2');
  assert.equal(foreign.matched, false);
  assert.deepEqual(foreign.pages.map((x) => x.pageId), ['p2'], 'the page being read comes along');
});

tc('UT-AI-02', () => {
  const q = { q: 'Which?', options: ['a', 'b'], answer: 1, explain: 'Because.' };
  assert.deepEqual(checkStudyAid('QUESTION', { ...q, extra: 1 }), q);
  for (const bad of [{ answer: 2 }, { answer: '1' }, { options: ['a', 'A'] }, { options: ['a'] }, { explain: '' }, { q: 'x'.repeat(501) }]) assert.equal(checkStudyAid('QUESTION', { ...q, ...bad }), null, JSON.stringify(bad).slice(0, 40));
  assert.equal(checkStudyAid('SUMMARY', { overview: 'x', points: [] }), null);
  assert.equal(checkStudyAid('CARD', { front: 'x' }), null);
  assert.equal(checkStudyAid('CARD', null), null);
  assert.ok('problem' in checkTutorQuestion({ question: ' ' }));
  assert.ok('problem' in checkTutorQuestion({ question: 'x'.repeat(1001) }));
  const ok = checkTutorQuestion({ question: ' why? ', pageId: '../x', turns: [...Array(9)].map((_, i) => ({ question: `q${i}`, answer: 'a' })).concat([{ question: 1 }, null]) });
  assert.equal(ok.question, 'why?');
  assert.equal(ok.pageId, null);
  assert.deepEqual(ok.turns.map((t) => t.question), ['q3', 'q4', 'q5', 'q6', 'q7', 'q8']);
  assert.equal(aiModel({}), null);
  assert.equal(aiModel({ AI_STAND_IN: 'on' }).standIn, true);
  assert.equal(aiModel({ AI_STAND_IN: 'on', NODE_ENV: 'production' }), null, 'never on a live site');
});

tc('UT-AI-03', async () => {
  const seen = [];
  let reply;
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      seen.push({ url: req.url, beta: req.headers['anthropic-beta'], ...JSON.parse(body) });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
      reply.blocks.forEach((deltas, index) => {
        send('content_block_start', { index, content_block: { type: 'text', text: '', citations: null } });
        for (const delta of deltas) send('content_block_delta', { index, delta });
        send('content_block_stop', { index });
      });
      send('message_delta', { delta: { stop_reason: reply.stop ?? 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
      send('message_stop', {});
      res.end();
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const model = aiModel({ ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}` });
    const text = (t) => ({ type: 'text_delta', text: t });
    const cite = { type: 'citations_delta', citation: { type: 'content_block_location', cited_text: 'x', document_index: 0, document_title: 'Loops', start_block_index: 1, end_block_index: 2 } };
    const ask = async () => {
      const out = [];
      for await (const part of model.answer({ courseTitle: 'Python', question: 'How do I stop?', turns: [{ question: 'Hi', answer: 'Hello' }], pages, currentPage: 'Loops' })) out.push(part);
      return out;
    };
    reply = { blocks: [[text('You ')], [cite, text('use '), text('break.')]] };
    assert.deepEqual(await ask(), [{ text: 'You ' }, { text: 'use ' }, { text: 'break.' }, { page: 0, passage: 1 }], 'a source follows its words');
    const [sent] = seen;
    assert.equal(sent.model, 'claude-opus-5-6');
    assert.equal(sent.fallbacks, 'default');
    assert.match(sent.beta, /server-side-fallback/);
    assert.deepEqual(sent.messages.map((m) => m.role), ['user', 'assistant', 'user']);
    const documents = sent.messages[2].content.filter((b) => b.type === 'document');
    assert.equal(documents.length, 2);
    assert.ok(documents.every((d) => d.citations.enabled));
    assert.equal(documents[0].source.content[1].text, 'Use break to leave a loop early.');

    reply = { blocks: [], stop: 'refusal' };
    await assert.rejects(ask, /declined/);
    const request = { courseTitle: 'Python', page: pages[0] };
    reply = { blocks: [[text('{"overview":"Loops.","points":["They repeat."]}')]] };
    assert.deepEqual(await model.summarize(request), { overview: 'Loops.', points: ['They repeat.'] });
    assert.equal(seen.at(-1).output_config.format.type, 'json_schema');
    reply = { blocks: [[text('{"overview":"Lo')]], stop: 'max_tokens' };
    await assert.rejects(model.summarize(request), /max_tokens/);
    const good = { q: 'Which?', options: ['a', 'b'], answer: 0, explain: 'So.' };
    reply = { blocks: [[text(JSON.stringify({ questions: [good, { ...good, answer: 7 }], cards: [] }))]] };
    assert.deepEqual(await model.practice(request), { questions: [good], cards: [] }, 'a broken question is left out');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
