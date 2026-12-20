"""
Build the requirements traceability matrix in Word (docs/testing/Qademy_Requirements_Traceability_Matrix.docx): every FRD
requirement with its build status, the commits that built it, its test cases by level and their latest result, and where it
is in the two FRDs (Word and docs/Requirements.md) and in docs/testing/Test_Cases.md, with whether those agree.

    npm run test:report            runs the tests, then the Word test report and this script
    python tests/tools/build_traceability_matrix.py

Input:  docs/testing/results/test-results.json (the latest test run) and docs/Requirements.md (the commits of each
        requirement). The two must agree on each requirement's status; the script stops when they don't. The Word FRD and
        Test_Cases.md are compared with them; differences are listed in the matrix.
Styles: the same as the Word test report (build_word_report.py). Standard library only.
"""
import html
import json
import os
import re
import sys
import zipfile

sys.dont_write_bytecode = True  # no __pycache__ folder next to the tools
import build_word_report as word
from build_word_report import BUILD_LABEL, NAVY, NB_HYPHEN, RESULT_COLOURS, ROOT, STATUS_LABEL, badge, bullets, fmt_time, h1, h2, id_list, p, para, run, table

OUTPUT = os.path.join(ROOT, 'docs', 'testing', 'Qademy_Requirements_Traceability_Matrix.docx')
REQUIREMENTS = os.path.join(ROOT, 'docs', 'Requirements.md')
FRD = os.path.join(ROOT, 'Qademy_Functional_Requirements_Document.docx')
TEST_CASES = os.path.join(ROOT, 'docs', 'testing', 'Test_Cases.md')
word.TEXT_WIDTH = word.LANDSCAPE_WIDTH

LEVELS = ['Unit', 'API', 'Web', 'Browser']
PHASES = [('P1', 'Phase 1 (launch)'), ('P2', 'Phase 2'), ('P3', 'Phase 3'), ('P4', 'Phase 4'), (None, 'Non-functional')]
BUILD_COLOURS = {'Built': RESULT_COLOURS['Pass'], 'Partly built': RESULT_COLOURS['Pass (partial)'], 'Not built': RESULT_COLOURS['Not tested']}


def commits_by_requirement(requirements):
    """The "Built in" commits of each requirement in docs/Requirements.md."""
    with open(REQUIREMENTS, encoding='utf-8') as f:
        rows = re.findall(r'^\| ((?:FR-[A-Z]+|NFR)-\d+) \|(.*)\|$', f.read(), re.M)
    found = {}
    for rid, rest in rows:
        cells = [c.strip() for c in re.split(r'(?<!\\)\|', rest)]
        found[rid] = (cells[-3], re.findall(r'`([0-9a-f]{7,})`', cells[-1]))
    for q in requirements:
        if q['id'] not in found:
            sys.exit(f'{q["id"]} is not in docs/Requirements.md.')
        status = {'Not started': 'Not built'}.get(found[q['id']][0], found[q['id']][0])
        if status != BUILD_LABEL[q['build']]:
            sys.exit(f'{q["id"]}: docs/Requirements.md says "{status}", the test results say "{BUILD_LABEL[q["build"]]}".')
    return {rid: commits for rid, (_, commits) in found.items()}


def in_word_frd():
    """Each requirement in the Word FRD: its section and text, and its status and commits in section 11.2 (None if absent)."""
    with zipfile.ZipFile(FRD) as z:
        xml = z.read('word/document.xml').decode('utf-8')
    text = lambda x: html.unescape(''.join(re.findall(r'<w:t(?: [^>]*)?>([^<]*)</w:t>', x))).strip()
    found, section = {}, ''
    for m in re.finditer(r'<w:tr[ >].*?</w:tr>|<w:p[ >](?:(?!<w:p[ >]).)*?</w:p>', xml, re.S):
        if m[0].startswith('<w:p'):
            if re.search(r'<w:pStyle w:val="Heading[12]"', m[0]):
                section = text(m[0])
            continue
        cells = [text(c) for c in re.findall(r'<w:tc>.*?</w:tc>|<w:tc .*?</w:tc>', m[0], re.S)]
        if not cells or not re.fullmatch(r'(FR-[A-Z]+|NFR)-\d+', cells[0]):
            continue
        item = found.setdefault(cells[0], {'section': None, 'text': None, 'status': None, 'commits': None})
        if section.startswith('11.2'):
            item.update(status=cells[-2], commits=re.findall(r'\b[0-9a-f]{7,}\b', cells[-1]))
        elif item['section'] is None and not section.startswith('11'):
            item.update(section=section, text=cells[2 if cells[0].startswith('NFR') else 1])  # NFRs have their area first
    return found


def in_requirements_page():
    """Each requirement's text in docs/Requirements.md."""
    with open(REQUIREMENTS, encoding='utf-8') as f:
        rows = re.findall(r'^\| ((?:FR-[A-Z]+|NFR)-\d+) \|(.*)\|$', f.read(), re.M)
    cells = {rid: re.split(r'(?<!\\)\|', rest) for rid, rest in rows}
    return {rid: c[1 if rid.startswith('NFR') else 0].strip().replace('\\|', '|') for rid, c in cells.items()}  # NFRs have their area first


def in_test_cases():
    """The test cases that docs/testing/Test_Cases.md links to each requirement."""
    with open(TEST_CASES, encoding='utf-8') as f:
        cases = re.findall(r'^### (\S+) .*?^\| Requirements \| (.*?) \|$', f.read(), re.M | re.S)
    found = {}
    for case, reqs in cases:
        for rid in re.findall(r'(?:FR-[A-Z]+|NFR)-\d+', reqs):
            found.setdefault(rid, []).append(case)
    return found


def compare_documents(reqs, cov, commits):
    """Per requirement: where it is in the three documents, and what doesn't agree."""
    word_frd, page, cases = in_word_frd(), in_requirements_page(), in_test_cases()
    plain = lambda s: re.sub(r'[*`]', '', s or '').replace('\u2019', "'")
    found = {}
    for q in reqs:
        rid, w = q['id'], word_frd.get(q['id'])
        label = {'Not built': 'Not started'}.get(BUILD_LABEL[q['build']], BUILD_LABEL[q['build']])
        diffs = []
        if not w or not w['section']:
            diffs.append('not in the Word FRD')
        elif plain(w['text']) != plain(q['text']):
            diffs.append('text of the Word FRD')
        # Section 11.2 lists what is built or partly built.
        if w and (w['status'] or 'Not started') != label:
            diffs.append('status in the Word FRD')
        elif w and w['commits'] is not None and set(w['commits']) != set(commits[rid]):
            diffs.append('commits in the Word FRD')
        if plain(page[rid]) != plain(q['text']):
            diffs.append('text of Requirements.md')
        if set(cases.get(rid, [])) != set(cov[rid]['cases']):
            diffs.append('test cases in Test_Cases.md')
        found[rid] = {'section': w and w['section'], 'label': label, 'cases': cases.get(rid, []), 'diffs': diffs}
    return found


def build_body(d):
    reqs, cases, r = d['requirements'], d['testCases'], d['run']
    c, rc = r['counts'], r['requirementCounts']
    cov = {x['id']: x for x in d['coverage']}
    case_by_id = {x['id']: x for x in cases}
    commits = commits_by_requirement(reqs)
    docs = compare_documents(reqs, cov, commits)
    known = {q['id'] for q in reqs}
    count = lambda b: sum(q['build'] == b for q in reqs)
    body = []

    # Cover
    body.append(para('', before=1400))
    body.append(para(run('Qademy', bold=True, color=NAVY, size=72), align='center'))
    body.append(para(run('Requirements Traceability Matrix', color='404040', size=40), align='center', after=600))
    body.append(table(['Item', 'Detail'], [
        ['Requirements source', f'{d["requirementsSource"]["file"]}, version {d["requirementsSource"]["version"]}'],
        ['Requirements', f'{len(reqs)}: {count("implemented")} built, {count("partial")} partly built, {count("not-started")} not built'],
        ['Test cases', f'{c["pass"]} passed, {c["fail"]} failed, {c["skip"]} skipped, of {c["total"]}'],
        ['Test run', fmt_time(r['finished'])],
        ['Code tested', f'{r["branch"]} @ {r["commit"]}' + (' (with changes not yet committed at that time)' if r['uncommittedChanges'] else '')],
    ], [3200, 11370]))

    # 1 How to read
    body.append(h1('1. How to read this matrix'))
    body.append(p('The matrix follows each requirement of the Functional Requirements Document (FRD) from its text, through the commits '
                  'that built it, to the test cases that check it and their latest result. Section 4 shows where each requirement '
                  'is in both FRDs and in the test cases document, section 5 follows a requirement statement by statement, and '
                  'section 7 goes the other way, from each test case to its requirements.'))
    body.append(table(['Result', 'Meaning'], [
        [badge('Pass'), 'The requirement is built and every linked test case passed.'],
        [badge('Pass (partial)'), 'Every linked test case passed, but the requirement is not finished.'],
        [badge('Fail'), 'At least one linked test case failed.'],
        [badge('Not tested'), 'No test case is linked yet.'],
    ], [2200, 12370]))
    body.append(bullets([
        f'Test case numbers in a row are shortened: {id_list(["API-PAY-10", "API-PAY-11", "API-PAY-12", "API-PAY-13"])} means 10, 11, 12 and 13.',
        'Test levels: Unit (shared code), API (requests to the running API), Web (pages as the server sends them) and Browser (journeys in Chrome).',
        'Built in: commit numbers on the main branch, from `docs/Requirements.md`.',
        'Steps and expected results of each test case are in `docs/testing/Test_Cases.md`.',
    ]))

    # 2 Summary
    body.append(h1('2. Summary', page_break=False))
    body.append(p(f'{c["pass"]} of {c["total"]} test cases passed. {r["coverageText"]["tested"]} {r["coverageText"]["untested"]}'))
    rows = []
    for name, qs in [(label, [q for q in reqs if q.get('phase') == key]) for key, label in PHASES] + [('**All**', reqs)]:
        n = lambda test: str(sum(1 for q in qs if test(q)))
        rows.append([name, str(len(qs))] + [n(lambda q, b=b: q['build'] == b) for b in ('implemented', 'partial', 'not-started')] +
                    [n(lambda q: cov[q['id']]['cases']), n(lambda q: not cov[q['id']]['cases']), n(lambda q: cov[q['id']]['result'] == 'Fail')])
    body.append(table(['Phase', 'Requirements', 'Built', 'Partly built', 'Not built', 'With test cases', 'Without', 'Failing'], rows,
                      [3370, 1600, 1600, 1600, 1600, 1600, 1600, 1600]))
    body.append(h2('2.1 Gaps'))
    built = [q for q in reqs if q['build'] == 'implemented']
    named = lambda ids: ', '.join(ids).replace('-', NB_HYPHEN) or 'None'
    body.append(table(['Check', 'Found'], [
        ['Built requirements without a test case', named([q['id'] for q in built if not cov[q['id']]['cases']])],
        ['Built or partly built requirements without a commit', named([q['id'] for q in reqs if q['build'] != 'not-started' and not commits[q['id']]])],
        ['Partly built requirements without a test case', named([q['id'] for q in reqs if q['build'] == 'partial' and not cov[q['id']]['cases']])],
        ['Requirements with a failing test case', named([q['id'] for q in reqs if cov[q['id']]['result'] == 'Fail'])],
        ['Requirements on which the FRDs and the test cases document differ', named([q['id'] for q in reqs if docs[q['id']]['diffs']])],
        ['Test cases without a requirement of the FRD', named([x['id'] for x in cases if not set(x['requirements']) & known])],
    ], [5800, 8770]))

    # 3 Matrix
    body.append(h1('3. Requirements to commits and test cases'))
    sections = list(dict.fromkeys(q['section'] for q in reqs))
    for i, section in enumerate(sections, 1):
        body.append(h2(f'3.{i} {re.sub(r"^[0-9.]+ ", "", section)} (FRD section {re.match(r"[0-9.]+[0-9]|[0-9]+", section).group()})'))
        rows = []
        for q in (q for q in reqs if q['section'] == section):
            linked = [case_by_id[i] for i in cov[q['id']]['cases']]
            label = BUILD_LABEL[q['build']]
            rows.append([f'**{q["id"].replace("-", NB_HYPHEN)}**', q['text'], ', '.join(x for x in (q.get('priority'), q.get('phase')) if x) or '–',
                         badge(label, BUILD_COLOURS), ', '.join(commits[q['id']]) or '–'] +
                        [id_list([x['id'] for x in linked if x['level'] == lv]) or '–' for lv in LEVELS] + [badge(cov[q['id']]['result'])])
        body.append(table(['Requirement', 'Text', 'Priority, phase', 'Status', 'Built in', *LEVELS, 'Result'], rows,
                          [1450, 3300, 950, 950, 1150, 1350, 1800, 1150, 1350, 1120]))

    # 4 Documents
    body.append(h1('4. Requirements in the documents'))
    body.append(p('Where each requirement is in the three documents. "Agree" means that its text, status and commits are the same in '
                  'both FRDs, and that the test cases document has the same test cases as the latest run.'))
    body.append(bullets([
        'FRD (Word): `Qademy_Functional_Requirements_Document.docx`; the status and commits are in its section 11.2.',
        'FRD (Markdown): `docs/Requirements.md`, under "All requirements".',
        'Test cases: `docs/testing/Test_Cases.md`, with the steps and expected result under each number.',
    ]))
    body.append(table(['Requirement', 'FRD (Word): section', 'Status in both FRDs', 'Built in', 'Test cases document', 'Documents'], [
        [f'**{q["id"].replace("-", NB_HYPHEN)}**', docs[q['id']]['section'] or '–', docs[q['id']]['label'], ', '.join(commits[q['id']]) or '–',
         id_list(docs[q['id']]['cases']) or '–',
         badge('Agree', {'Agree': RESULT_COLOURS['Pass']}) if not docs[q['id']]['diffs'] else 'Differ: ' + '; '.join(docs[q['id']]['diffs'])]
        for q in reqs], [1500, 3200, 1500, 2400, 4470, 1500]))

    # 5 Statement by statement
    body.append(h1('5. Requirements, statement by statement'))
    body.append(p('For requirements that say several things: which test cases check each statement.'))
    for i, q in enumerate((q for q in reqs if q.get('statements')), 1):
        linked, named_cases = set(cov[q['id']]['cases']), {x for s in q['statements'] for x in s['cases']}
        if ' '.join(s['text'] for s in q['statements']) != q['text'] or named_cases != linked:
            sys.exit(f'{q["id"]}: its statements in tests/requirements.json don\'t match its text or its test cases: {sorted(named_cases ^ linked)}.')
        status = lambda ids: next((s for s in ('fail', 'skip') if any(case_by_id[x]['result']['status'] == s for x in ids)), 'pass')
        body.append(h2(f'5.{i} {q["id"].replace("-", NB_HYPHEN)}'))
        body.append(table(['No.', 'Statement', 'Test cases', 'Result'], [
            [str(n), s['text'], '; '.join(f'**{x.replace("-", NB_HYPHEN)}** {case_by_id[x]["title"]}' for x in s['cases']), badge(STATUS_LABEL[status(s['cases'])])]
            for n, s in enumerate(q['statements'], 1)], [700, 5200, 7550, 1120]))

    # 6 Partly built
    body.append(h1('6. Partly built requirements'))
    body.append(p('What is built of each, and what is missing.'))
    body.append(table(['Requirement', 'Phase', 'Built and missing', 'Test cases'], [
        [f'**{q["id"].replace("-", NB_HYPHEN)}**', q.get('phase') or '–', q['buildNote'], str(len(cov[q['id']]['cases']) or 'None')]
        for q in reqs if q['build'] == 'partial'], [1600, 900, 10670, 1400]))

    # 7 Reverse
    body.append(h1('7. Test cases to requirements'))
    for i, (key, name) in enumerate(((k, n) for k, n in d['suites'].items() if any(x['suite'] == k for x in cases)), 1):
        body.append(h2(f'7.{i} {key}: {name}'))
        body.append(table(['ID', 'Test case', 'Level', 'Requirements', 'Automated in', 'Result'], [
            [f'**{x["id"].replace("-", NB_HYPHEN)}**', x['title'], x['level'], ', '.join(x['requirements']).replace('-', NB_HYPHEN),
             f'tests/{x["result"]["file"]}' if x['result'].get('file') else '–', badge(STATUS_LABEL[x['result']['status']])]
            for x in cases if x['suite'] == key], [1450, 5350, 950, 2900, 2900, 1020]))
    return ''.join(body)


def main():
    if not os.path.exists(word.RESULTS):
        sys.exit('No results yet: run "npm run test:report" first.')
    with open(word.RESULTS, encoding='utf-8') as f:
        data = json.load(f)
    word.build_docx(data, OUTPUT, 'Requirements Traceability Matrix', build_body, landscape=True)
    print(f'Traceability matrix written to {os.path.relpath(OUTPUT, ROOT)}')


if __name__ == '__main__':
    main()
