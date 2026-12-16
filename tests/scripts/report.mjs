/** Turns a test bed run (see run.mjs) into requirement coverage and the Markdown reports in docs/testing/. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STATUS_LABEL = { pass: 'Pass', fail: 'Fail', skip: 'Skipped' };
const BUILD_LABEL = { implemented: 'Built', partial: 'Partly built', 'not-started': 'Not built' };

/**
 * Adds data.coverage: one entry per FRD requirement with its linked test cases and an overall result.
 *   Pass            every linked case passed and the requirement is fully built
 *   Pass (partial)  every linked case passed, but the requirement is not finished (partly built, or not built yet and
 *                   only related parts are tested)
 *   Fail            at least one linked case failed
 *   Not tested      no test cases yet
 */
export function addCoverage(data) {
  const casesByReq = new Map();
  for (const c of data.testCases) for (const r of c.requirements) casesByReq.set(r, [...(casesByReq.get(r) ?? []), c]);
  data.coverage = data.requirements.map((r) => {
    const cases = casesByReq.get(r.id) ?? [];
    const failed = cases.filter((c) => c.result.status === 'fail');
    const result = !cases.length ? 'Not tested' : failed.length ? 'Fail' : r.build === 'implemented' ? 'Pass' : 'Pass (partial)';
    return { id: r.id, result, cases: cases.map((c) => c.id), failed: failed.map((c) => c.id) };
  });
  const tested = data.coverage.filter((c) => c.cases.length);
  // Having tests and being built are separate: some requirements that are not built have tests of related parts, and
  // some partly built ones have no tests yet.
  const build = new Map(data.requirements.map((r) => [r.id, r.build]));
  const ids = (hasTests, b) => data.coverage.filter((c) => c.cases.length > 0 === hasTests && build.get(c.id) === b).map((c) => c.id);
  const byBuild = (hasTests) => ({ built: ids(hasTests, 'implemented'), partlyBuilt: ids(hasTests, 'partial'), notBuilt: ids(hasTests, 'not-started') });
  data.run.requirementCounts = {
    total: data.requirements.length,
    tested: tested.length,
    untested: data.requirements.length - tested.length,
    fail: tested.filter((c) => c.result === 'Fail').length,
    notBuilt: data.requirements.filter((r) => r.build === 'not-started').length,
    withTests: byBuild(true),
    withoutTests: byBuild(false),
  };
  data.run.coverageText = { tested: testedText(data.run.requirementCounts), untested: untestedText(data.run.requirementCounts) };
  return data;
}

const andList = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** "They cover 65 of the 128 requirements in the FRD: 40 built, 22 partly built and 3 not built yet (…)". */
function testedText(rc) {
  const { built, partlyBuilt, notBuilt } = rc.withTests;
  const parts = [
    built.length && `${built.length} built`,
    partlyBuilt.length && `${partlyBuilt.length} partly built`,
    notBuilt.length && `${notBuilt.length} not built yet, where the tests check only related parts (${notBuilt.join(', ')})`,
  ].filter(Boolean);
  return `They cover ${rc.tested} of the ${rc.total} requirements in the FRD: ${andList(parts)}.` + (rc.fail ? ` ${rc.fail} of them have failing tests.` : '');
}

/** "The other 63 requirements have no tests yet: 61 are not built and 2 are partly built (…)". */
function untestedText(rc) {
  if (!rc.untested) return 'Every requirement has tests.';
  const { built, partlyBuilt, notBuilt } = rc.withoutTests;
  const are = (list, what, named) => list.length && `${list.length} ${list.length === 1 ? 'is' : 'are'} ${what}${named ? ` (${list.join(', ')})` : ''}`;
  const parts = [are(notBuilt, 'not built'), are(partlyBuilt, 'partly built', true), are(built, 'built', true)].filter(Boolean);
  return `The other ${rc.untested} requirements have no tests yet: ${andList(parts)}.`;
}

const cell = (s) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');
const table = (head, rows) =>
  [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const fmtDate = (iso) => new Date(iso).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');

export function writeMarkdownReports(data, outDir) {
  writeFileSync(join(outDir, 'Test_Report.md'), testReport(data));
  writeFileSync(join(outDir, 'Test_Cases.md'), testCasesDoc(data));
  writeFileSync(join(outDir, 'Requirement_Traceability.md'), requirementTraceability(data));
  writeFileSync(join(outDir, 'Course_Builder_Traceability.md'), builderTraceability(data));
}

const PHASES = [['P1', 'Phase 1 (launch)'], ['P2', 'Phase 2'], ['P3', 'Phase 3'], ['P4', 'Phase 4'], [undefined, 'Non-functional']];

/** Requirement_Traceability.md: every FRD requirement mapped to its test cases, and every test case to its requirements. */
function requirementTraceability(data) {
  const { testCases, coverage, requirements, run } = data;
  const covById = new Map(coverage.map((c) => [c.id, c]));
  const casesOf = (r) => covById.get(r.id)?.cases ?? [];
  const phaseOf = (r) => r.phase ?? '—';

  const out = ['# Requirement traceability', ''];
  out.push(
    `Every requirement of the FRD (${data.requirementsSource.file}, version ${data.requirementsSource.version}) mapped to the test cases that verify it, and back. ` +
      `Generated by \`npm run test:report\` on ${fmtDate(run.finished)}; edit \`tests/requirements.json\` and \`tests/test-cases.mjs\`, not this file. ` +
      'Steps and expected results of each case are in [Test_Cases.md](Test_Cases.md); the course builder has its own page, [Course_Builder_Traceability.md](Course_Builder_Traceability.md).',
    '',
  );

  out.push('## 1. Summary', '');
  out.push(`${run.counts.pass} of ${run.counts.total} test cases passed. ${run.coverageText.tested} ${run.coverageText.untested}`, '');
  const row = (name, rs) => {
    const n = (pred) => rs.filter(pred).length;
    const is = (b) => n((r) => r.build === b);
    return [name, rs.length, is('implemented'), is('partial'), is('not-started'), n((r) => casesOf(r).length), n((r) => !casesOf(r).length), n((r) => covById.get(r.id)?.result === 'Fail')];
  };
  out.push(
    table(
      ['Phase', 'Requirements', 'Built', 'Partly built', 'Not built', 'With test cases', 'Without', 'Failing'],
      [...PHASES.map(([p, name]) => row(name, requirements.filter((r) => r.phase === p))), row('All', requirements)],
    ),
    '',
  );

  out.push('## 2. Requirements to test cases', '');
  out.push(
    '**Pass:** built, and every case passes. **Pass (partial):** every case passes, but the requirement is only partly built, or not built and only related parts are tested. ' +
      '**Fail:** a case fails. **Not tested:** no cases yet.',
    '',
  );
  for (const section of new Set(requirements.map((r) => r.section))) {
    out.push(`### ${section}`, '');
    out.push(
      table(
        ['Requirement', 'Text', 'Priority', 'Phase', 'Build', 'Test cases', 'Result'],
        requirements
          .filter((r) => r.section === section)
          .map((r) => [r.id, r.text, r.priority ?? '—', phaseOf(r), BUILD_LABEL[r.build], casesOf(r).join(', ') || '—', covById.get(r.id)?.result ?? 'Not tested']),
      ),
      '',
    );
  }

  out.push('## 3. Partly built requirements', '');
  const partial = requirements.filter((r) => r.build === 'partial');
  out.push(partial.length ? table(['Requirement', 'Phase', 'What is built, and what is missing', 'Test cases'], partial.map((r) => [r.id, phaseOf(r), r.buildNote, casesOf(r).length || 'None'])) : 'None.', '');

  out.push('## 4. Requirements without test cases', '');
  const untested = requirements.filter((r) => !casesOf(r).length);
  out.push(untested.length ? table(['Requirement', 'Text', 'Phase', 'Build'], untested.map((r) => [r.id, r.text, phaseOf(r), BUILD_LABEL[r.build]])) : 'None.', '');

  out.push('## 5. Test cases to requirements', '');
  out.push(
    table(
      ['ID', 'Test case', 'Level', 'Type', 'Requirements', 'Result', 'Automated in'],
      testCases.map((c) => [c.id, c.title, c.level, c.type, c.requirements.join(', '), STATUS_LABEL[c.result.status], c.result.file ? `tests/${c.result.file}` : '-']),
    ),
    '',
  );
  return out.join('\n');
}

/** Requirement areas of the course builder and course review: instructor tools (FR-INS) and admin tools (FR-ADM). */
const BUILDER_AREA = /^FR-(INS|ADM)-/;

/**
 * Course_Builder_Traceability.md: the course builder's FRD requirements mapped to their test cases and back.
 * A test case belongs here when it verifies at least one FR-INS or FR-ADM requirement.
 */
function builderTraceability(data) {
  const { testCases, coverage, requirements, run } = data;
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const covById = new Map(coverage.map((c) => [c.id, c]));
  const cases = testCases.filter((c) => c.requirements.some((r) => BUILDER_AREA.test(r)));
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const areaReqs = requirements.filter((r) => BUILDER_AREA.test(r.id));
  const linked = [...new Set(cases.flatMap((c) => c.requirements))].map((id) => reqById.get(id)).filter(Boolean);
  const tested = areaReqs.filter((r) => covById.get(r.id)?.cases.length);
  const count = (pred) => cases.filter(pred).length;
  const levels = ['Unit', 'API', 'Web', 'Browser'];

  const out = ['# Course builder: test cases mapped to the requirements', ''];
  out.push(
    'Traceability between the course builder and course review requirements of the FRD ' +
      `(${data.requirementsSource.file}, version ${data.requirementsSource.version}) and the test bed in \`tests/\`. ` +
      `Generated by \`npm run test:report\` on ${fmtDate(run.finished)}; edit \`tests/test-cases.mjs\`, not this file. ` +
      'Steps and expected results of each case are in [Test_Cases.md](Test_Cases.md).',
    '',
  );

  out.push('## 1. Summary', '');
  out.push(
    table(
      ['Item', 'Value'],
      [
        ['Test cases', `${cases.length}: ${levels.map((l) => `${count((c) => c.level === l)} ${l}`).join(', ')}`],
        ['By type', ['Positive', 'Negative', 'Security'].map((t) => `${count((c) => c.type === t)} ${t}`).join(', ')],
        ['Latest result', `${count((c) => c.result.status === 'pass')} passed, ${count((c) => c.result.status === 'fail')} failed, ${count((c) => c.result.status === 'skip')} skipped`],
        ['FR-INS and FR-ADM requirements', `${areaReqs.length} in the FRD; ${tested.length} have test cases; ${areaReqs.filter((r) => r.build === 'not-started').length} are not built yet`],
      ],
    ),
    '',
  );

  out.push('## 2. Requirements to test cases', '');
  out.push('Every requirement the course builder cases verify, with how much of it is built and the cases that check it.', '');
  out.push(
    table(
      ['Requirement', 'Text', 'Build', 'Test cases', 'Result'],
      linked
        .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
        .map((r) => {
          const ids = covById.get(r.id)?.cases ?? [];
          const inArea = ids.filter((id) => caseById.has(id));
          const other = ids.length - inArea.length;
          return [
            r.id,
            r.text,
            `${BUILD_LABEL[r.build]}${r.buildNote ? `: ${r.buildNote}` : ''}`,
            inArea.join(', ') + (other ? ` (and ${other} other case${other === 1 ? '' : 's'})` : ''),
            covById.get(r.id)?.result ?? 'Not tested',
          ];
        }),
    ),
    '',
  );

  out.push('## 3. Test cases to requirements', '');
  out.push(
    table(
      ['ID', 'Test case', 'Level', 'Type', 'Requirements', 'Result', 'Automated in'],
      cases.map((c) => [c.id, c.title, c.level, c.type, c.requirements.join(', '), STATUS_LABEL[c.result.status], c.result.file ? `tests/${c.result.file}` : '-']),
    ),
    '',
  );

  out.push('## 4. Coverage grid', '');
  out.push('An x marks a test case that verifies the requirement.', '');
  const gridReqs = linked.filter((r) => BUILDER_AREA.test(r.id)).map((r) => r.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  out.push(table(['Test case', ...gridReqs], cases.map((c) => [c.id, ...gridReqs.map((r) => (c.requirements.includes(r) ? 'x' : ''))])), '');

  out.push('## 5. FR-INS and FR-ADM requirements without test cases', '');
  const untested = areaReqs.filter((r) => !covById.get(r.id)?.cases.length);
  out.push(
    untested.length
      ? table(['Requirement', 'Text', 'Build'], untested.map((r) => [r.id, r.text, BUILD_LABEL[r.build]]))
      : 'None.',
    '',
  );
  return out.join('\n');
}

function testReport(data) {
  const { run, testCases, coverage, requirements, findings, suites } = data;
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const verdict = run.counts.fail ? `**${run.counts.fail} test case(s) failed.**` : '**All test cases passed.**';
  const out = [];
  out.push('# Qademy test report', '');
  out.push(
    `Generated by \`npm run test:report\` on ${fmtDate(run.finished)}. Do not edit by hand: re-run the test bed instead. ` +
      'The Word version is `Qademy_Test_Report.docx` in this folder.',
    '',
  );

  out.push('## 1. Summary', '');
  out.push(
    `${verdict} ${run.counts.pass} of ${run.counts.total} test cases passed` +
      (run.counts.skip ? `, ${run.counts.skip} skipped` : '') +
      `. ${run.coverageText.tested} ${run.coverageText.untested}`,
    '',
  );
  out.push(
    table(
      ['Item', 'Value'],
      [
        ['Scope', { unit: 'Unit tests only', e2e: 'API, web page and browser tests', all: 'Unit, API, web page and browser tests' }[run.scope]],
        ['Run', `${fmtDate(run.started)}, ${(run.durationMs / 1000).toFixed(1)} s`],
        ['Code', `${run.branch} @ ${run.commit}${run.uncommittedChanges ? ' (with uncommitted changes)' : ''}`],
        ['Environment', `Node ${run.node} on ${run.platform}`],
        ...Object.entries(run.targets).map(([k, v]) => [{ api: 'API', web: 'Web app', mailpit: 'Mail inbox (Mailpit)' }[k], v]),
        ['Requirements', `${data.requirementsSource.file}, version ${data.requirementsSource.version}`],
      ],
    ),
    '',
  );

  out.push('## 2. Results by suite', '');
  out.push(
    table(
      ['Suite', 'Test cases', 'Passed', 'Failed', 'Skipped'],
      Object.entries(suites)
        .map(([key, name]) => {
          const cs = testCases.filter((c) => c.suite === key);
          if (!cs.length) return null;
          const n = (s) => cs.filter((c) => c.result.status === s).length;
          return [`${key}: ${name}`, cs.length, n('pass'), n('fail'), n('skip')];
        })
        .filter(Boolean),
    ),
    '',
  );

  const failed = testCases.filter((c) => c.result.status === 'fail');
  out.push('## 3. Failures', '');
  if (!failed.length && !data.fileErrors.length) out.push('None.', '');
  for (const c of failed) out.push(`### ${c.id} ${c.title}`, '', `Requirements: ${c.requirements.join(', ')}`, '', '```', c.result.error ?? '', '```', '');
  for (const e of data.fileErrors) out.push(`### ${e.file || e.name}`, '', '```', e.error, '```', '');

  out.push('## 4. Requirement coverage', '');
  out.push('Requirements with at least one test case. "Pass (partial)" means the tests pass but the requirement is not finished.', '');
  out.push(
    table(
      ['Requirement', 'Text', 'Build', 'Test cases', 'Result'],
      coverage
        .filter((c) => c.cases.length)
        .map((c) => {
          const r = reqById.get(c.id);
          return [c.id, r.text, `${BUILD_LABEL[r.build]}${r.buildNote ? `: ${r.buildNote}` : ''}`, c.cases.join(', '), c.result];
        }),
    ),
    '',
  );

  out.push('## 5. Findings', '');
  out.push('Observations that are not test failures: gaps against the FRD, risks and small code issues.', '');
  out.push(table(['ID', 'Severity', 'Requirements', 'Finding'], findings.map((f) => [f.id, f.severity, f.requirements.join(', '), `**${f.title}.** ${f.detail}`])), '');

  out.push('## 6. Requirements not tested yet', '');
  const untested = coverage.filter((c) => !c.cases.length).map((c) => reqById.get(c.id));
  const byPhase = {};
  for (const r of untested) byPhase[r.phase ?? 'NFR'] = (byPhase[r.phase ?? 'NFR'] ?? 0) + 1;
  out.push(`${run.coverageText.untested} By phase: ` + Object.entries(byPhase).map(([p, n]) => `${n} in ${p === 'NFR' ? 'the non-functional list' : `Phase ${p.slice(1)}`}`).join(', ') + '.', '');
  const sections = [...new Set(untested.map((r) => r.section))];
  out.push(table(['Section', 'Requirements'], sections.map((s) => [s, untested.filter((r) => r.section === s).map((r) => (r.phase ? `${r.id} (${r.phase})` : r.id)).join(', ')])), '');

  out.push('## 7. Test case results', '');
  out.push('Steps and expected results for each case are in [Test_Cases.md](Test_Cases.md).', '');
  out.push(
    table(
      ['ID', 'Test case', 'Requirements', 'Level', 'Type', 'Result', 'Time'],
      testCases.map((c) => [c.id, c.title, c.requirements.join(', '), c.level, c.type, STATUS_LABEL[c.result.status], `${c.result.durationMs} ms`]),
    ),
    '',
  );
  out.push(...browserJourneys(data));
  return out.join('\n');
}

/** Section 8: each browser journey with its requirements, result, the addresses it went through and every step's screenshot. */
function browserJourneys(data) {
  const journeys = data.testCases.filter((c) => c.level === 'Browser');
  if (!journeys.length) return [];
  const reqById = new Map(data.requirements.map((r) => [r.id, r]));
  const out = ['## 8. Browser journeys: steps, addresses and screenshots', ''];
  const shots = journeys.reduce((n, c) => n + (c.evidence?.steps.filter((s) => s.screenshot).length ?? 0), 0);
  out.push(
    `${journeys.length} journeys were run in Chrome against the web app, the way a learner uses it. Every step was checked and ` +
      `photographed: ${shots} screenshots in [screenshots/](screenshots/). Desktop journeys use a 1366 x 860 window; UI-15 uses a 360 x 760 phone screen.`,
    '',
  );
  out.push(
    table(
      ['Test ID', 'Journey', 'Requirements', 'Steps', 'Result'],
      journeys.map((c) => [c.id, c.title, c.requirements.join(', '), c.evidence?.steps.length ?? 0, STATUS_LABEL[c.result.status]]),
    ),
    '',
  );
  for (const c of journeys) {
    const e = c.evidence;
    out.push(`### ${c.id} ${c.title}`, '');
    out.push(
      table(
        ['Field', 'Value'],
        [
          ['Requirements', c.requirements.map((id) => `${id}: ${reqById.get(id)?.text ?? ''}`).join('<br>')],
          ['Result', `${STATUS_LABEL[c.result.status]} (${(c.result.durationMs / 1000).toFixed(1)} s)${c.result.error ? `: ${c.result.error}` : ''}`],
          ['Expected', c.expected],
          ['Addresses visited', e ? e.paths.map((p) => `\`${p}\``).join(' → ') : 'Not run'],
          ['Window', e?.viewport ?? '-'],
          ['Failed requests', e?.failedRequests?.length ? e.failedRequests.join('; ') : 'None'],
          ['Browser console errors', e?.consoleErrors?.length ? e.consoleErrors.join('; ') : 'None'],
        ],
      ),
      '',
    );
    if (!e) continue;
    out.push(table(['Step', 'What was done and seen', 'Address'], e.steps.map((st) => [st.n, st.action, `\`${st.path}\``])), '');
    for (const st of e.steps.filter((x) => x.screenshot)) out.push(`**${c.id} step ${st.n}.** ${st.action}`, '', `![${c.id} step ${st.n}](${st.screenshot})`, '');
  }
  return out;
}

function testCasesDoc(data) {
  const { testCases, suites, run } = data;
  const out = ['# Qademy test cases', ''];
  out.push(
    'The test bed in `tests/`: every test case, the FRD requirements it verifies, its steps, expected result and latest result. ' +
      `Generated from \`tests/test-cases.mjs\` on ${fmtDate(run.finished)}; edit the catalog, not this file.`,
    '',
  );
  for (const [key, name] of Object.entries(suites)) {
    const cs = testCases.filter((c) => c.suite === key);
    if (!cs.length) continue;
    out.push(`## ${key}: ${name}`, '');
    for (const c of cs) {
      out.push(`### ${c.id} ${c.title}`, '');
      out.push(
        table(
          ['Field', 'Value'],
          [
            ['Requirements', c.requirements.join(', ')],
            ['Level / type', `${c.level} / ${c.type}`],
            ['Steps', c.steps],
            ['Expected', c.expected],
            ['Latest result', `${STATUS_LABEL[c.result.status]} (${c.result.durationMs} ms)${c.result.error ? `: ${c.result.error}` : ''}`],
            ['Automated in', c.result.file ? `tests/${c.result.file}` : '-'],
            ...(c.evidence
              ? [
                  ['Addresses visited', c.evidence.paths.map((p) => `\`${p}\``).join(' → ')],
                  ['Evidence', `${c.evidence.steps.length} steps, each with a screenshot: [Test_Report.md](Test_Report.md#${c.id.toLowerCase()}-${c.title.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-')})`],
                ]
              : []),
          ],
        ),
        '',
      );
    }
  }
  return out.join('\n');
}
