"""
Build the requirements traceability matrix in Word (docs/testing/Qademy_Requirements_Traceability_Matrix.docx): every FRD
requirement with its build status, the commits that built it, its test cases by level and their latest result.

    npm run test:report            runs the tests, then the Word test report and this script
    python tests/tools/build_traceability_matrix.py

Input:  docs/testing/results/test-results.json (the latest test run) and docs/Requirements.md (the commits of each
        requirement). The two must agree on each requirement's status; the script stops when they don't.
Styles: the same as the Word test report (build_word_report.py). Standard library only.
"""
import json
import os
import re
import sys

sys.dont_write_bytecode = True  # no __pycache__ folder next to the tools
import build_word_report as word
from build_word_report import BUILD_LABEL, NAVY, NB_HYPHEN, RESULT_COLOURS, ROOT, STATUS_LABEL, badge, bullets, fmt_time, h1, h2, id_list, p, para, run, table

OUTPUT = os.path.join(ROOT, 'docs', 'testing', 'Qademy_Requirements_Traceability_Matrix.docx')
REQUIREMENTS = os.path.join(ROOT, 'docs', 'Requirements.md')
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


def build_body(d):
    reqs, cases, r = d['requirements'], d['testCases'], d['run']
    c, rc = r['counts'], r['requirementCounts']
    cov = {x['id']: x for x in d['coverage']}
    case_by_id = {x['id']: x for x in cases}
    commits = commits_by_requirement(reqs)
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
                  'that built it, to the test cases that check it and their latest result. Section 5 goes the other way, from each test '
                  'case to its requirements.'))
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

    # 4 Partly built
    body.append(h1('4. Partly built requirements'))
    body.append(p('What is built of each, and what is missing.'))
    body.append(table(['Requirement', 'Phase', 'Built and missing', 'Test cases'], [
        [f'**{q["id"].replace("-", NB_HYPHEN)}**', q.get('phase') or '–', q['buildNote'], str(len(cov[q['id']]['cases']) or 'None')]
        for q in reqs if q['build'] == 'partial'], [1600, 900, 10670, 1400]))

    # 5 Reverse
    body.append(h1('5. Test cases to requirements'))
    for i, (key, name) in enumerate(((k, n) for k, n in d['suites'].items() if any(x['suite'] == k for x in cases)), 1):
        body.append(h2(f'5.{i} {key}: {name}'))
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
