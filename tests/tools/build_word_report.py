"""
Build the Word test report (docs/testing/Qademy_Test_Report.docx) from the latest test bed run.

    npm run test:report            runs the tests, then this script
    python tests/tools/build_word_report.py

Input:  docs/testing/results/test-results.json (written by tests/scripts/run.mjs --report), and the browser journeys'
        screenshots in docs/testing/screenshots/
Styles: Qademy_Developer_Manual.docx, so both documents look the same (styles, theme, numbering, footer).
On Windows with Microsoft Word installed, Word then fills in the contents page numbers; elsewhere the
contents fill in when the reader updates the field (right-click > Update Field).
Screenshots are made smaller for the report when Pillow is installed (pip install pillow); the full-size ones stay in
docs/testing/screenshots/. Otherwise the standard library only, and the report is about twice the size.
"""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from xml.sax.saxutils import escape

try:
    from PIL import Image
except ImportError:
    Image = None

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RESULTS = os.path.join(ROOT, 'docs', 'testing', 'results', 'test-results.json')
TEMPLATE = os.path.join(ROOT, 'Qademy_Developer_Manual.docx')
OUTPUT = os.path.join(ROOT, 'docs', 'testing', 'Qademy_Test_Report.docx')

TEXT_WIDTH = 9638  # A4 with the manual's margins, in twentieths of a point
LANDSCAPE_WIDTH = 14570  # the same page turned on its side
NAVY, GREY_TEXT, BORDER = '1F4E79', '595959', 'BFBFBF'
RESULT_COLOURS = {  # fill, text
    'Pass': ('E2F0D9', '375623'),
    'Pass (partial)': ('FFF2CC', '7F6000'),
    'Fail': ('F8D7DA', 'C00000'),
    'Skipped': ('EDEDED', '404040'),
    'Not tested': ('EDEDED', '404040'),
}
SEVERITY_COLOURS = {'High': RESULT_COLOURS['Fail'], 'Medium': ('FCE4D6', '843C0C'), 'Low': RESULT_COLOURS['Pass (partial)'], 'Info': RESULT_COLOURS['Not tested']}
STATUS_LABEL = {'pass': 'Pass', 'fail': 'Fail', 'skip': 'Skipped'}
BUILD_LABEL = {'implemented': 'Built', 'partial': 'Partly built', 'not-started': 'Not built'}


# ----------------------------------------------------------------------------------------------- XML helpers

def run(text, bold=False, italic=False, color=None, size=None, code=False):
    props = ''
    if code:
        props += '<w:rFonts w:ascii="Consolas" w:eastAsia="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>'
    if bold:
        props += '<w:b/><w:bCs/>'
    if italic:
        props += '<w:i/><w:iCs/>'
    if code and not color:
        color = 'A31515'
    if color:
        props += f'<w:color w:val="{color}"/>'
    if size or code:
        sz = size or 18
        props += f'<w:sz w:val="{sz}"/><w:szCs w:val="{sz}"/>'
    rpr = f'<w:rPr>{props}</w:rPr>' if props else ''
    return f'<w:r>{rpr}<w:t xml:space="preserve">{escape(str(text))}</w:t></w:r>'


def rich(text, size=None, color=None):
    """`code` and **bold** markup inside plain text."""
    out = []
    for part in re.split(r'(`[^`]+`|\*\*[^*]+\*\*)', str(text)):
        if not part:
            continue
        if part.startswith('`'):
            out.append(run(part[1:-1], code=True, size=size))
        elif part.startswith('**'):
            out.append(run(part[2:-2], bold=True, size=size, color=color))
        else:
            out.append(run(part, size=size, color=color))
    return ''.join(out)


def para(content, style=None, align=None, before=None, after=None, keep_next=False, page_break=False):
    ppr = ''
    if style:
        ppr += f'<w:pStyle w:val="{style}"/>'
    if keep_next:
        ppr += '<w:keepNext/>'
    if page_break:
        ppr += '<w:pageBreakBefore/>'
    if before is not None or after is not None:
        ppr += '<w:spacing' + (f' w:before="{before}"' if before is not None else '') + (f' w:after="{after}"' if after is not None else '') + '/>'
    if align:
        ppr += f'<w:jc w:val="{align}"/>'
    return f'<w:p>{"<w:pPr>" + ppr + "</w:pPr>" if ppr else ""}{content}</w:p>'


def p(text, **kw):
    return para(rich(text), after=kw.pop('after', 120), **kw)


def h1(text, page_break=True):
    return para(run(text), style='Heading1', page_break=page_break)


def h2(text):
    return para(run(text), style='Heading2')


def bullets(items):
    out = []
    for i, item in enumerate(items):
        spacing = '<w:spacing w:after="120"/>' if i == len(items) - 1 else ''
        out.append(f'<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>{spacing}</w:pPr>{rich(item)}</w:p>')
    return ''.join(out)


def cell(content, width, fill=None, header=False):
    borders = ''.join(f'<w:{side} w:val="single" w:sz="4" w:space="0" w:color="{BORDER}"/>' for side in ('top', 'left', 'bottom', 'right'))
    shd = f'<w:shd w:val="clear" w:color="auto" w:fill="{NAVY if header else fill}"/>' if (header or fill) else ''
    margins = '<w:tcMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>'
    paras = content if isinstance(content, list) else [content]
    body = ''.join(f'<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>{c}</w:p>' for c in paras)
    return f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/><w:tcBorders>{borders}</w:tcBorders>{shd}{margins}</w:tcPr>{body}</w:tc>'


def table(headers, rows, widths):
    """rows: lists of cell values. A value is text (with markup), a list of run strings, or (text, fill, colour)."""
    assert sum(widths) == TEXT_WIDTH, (sum(widths), headers)
    grid = ''.join(f'<w:gridCol w:w="{w}"/>' for w in widths)
    head = ''.join(cell(run(h, bold=True, color='FFFFFF', size=19), w, header=True) for h, w in zip(headers, widths))
    out = [
        f'<w:tbl><w:tblPr><w:tblW w:w="{TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/>'
        '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>'
        f'<w:tblGrid>{grid}</w:tblGrid>',
        f'<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>{head}</w:tr>',
    ]
    for row in rows:
        cells = []
        for value, w in zip(row, widths):
            if isinstance(value, tuple):
                text, fill, colour = value
                cells.append(cell(run(text, bold=True, color=colour, size=18), w, fill=fill))
            elif isinstance(value, list):
                cells.append(cell(value, w))
            else:
                cells.append(cell(rich(value, size=18), w))
        out.append(f'<w:tr><w:trPr><w:cantSplit/></w:trPr>{"".join(cells)}</w:tr>')
    out.append('</w:tbl>')
    return ''.join(out) + para('', after=120)


MEDIA = []  # (zip name, file path, relationship id) of the pictures placed in the document
SHOTS_ROOT = os.path.join(ROOT, 'docs', 'testing')
EMU_PER_TWIP = 635


def jpeg_size(path):
    """Width and height of a JPEG, read from its start-of-frame marker (standard library only)."""
    with open(path, 'rb') as f:
        data = f.read()
    i = 2
    while i < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        length = int.from_bytes(data[i + 2:i + 4], 'big')
        if marker in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(data[i + 7:i + 9], 'big'), int.from_bytes(data[i + 5:i + 7], 'big')
        i += 2 + length
    raise ValueError(f'Not a JPEG: {path}')


def smaller(path):
    """A screenshot at about 150 dots per inch of its place on the page: the report stays under GitHub's 50 MB warning."""
    with Image.open(path) as im:
        scale = min(1, 1000 / im.width, 2400 / im.height)
        if scale < 1:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, 'JPEG', quality=55, optimize=True, progressive=True)
    data = out.getvalue()
    return data if len(data) < os.path.getsize(path) else open(path, 'rb').read()


def picture(rel_path, max_width=TEXT_WIDTH, max_height=11500):
    """A centred picture (a screenshot under docs/testing), scaled to fit max_width x max_height twips."""
    path = os.path.join(SHOTS_ROOT, rel_path)
    if not os.path.exists(path):
        return p(f'(Screenshot missing: `{rel_path}`)')
    w, h = jpeg_size(path)
    scale = min(max_width / w, max_height / h)
    cx, cy = int(w * scale * EMU_PER_TWIP), int(h * scale * EMU_PER_TWIP)
    n = len(MEDIA) + 1
    rid = f'rIdShot{n}'
    MEDIA.append((f'word/media/shot{n}.jpg', path, rid))
    pid = 1000 + n
    a = 'http://schemas.openxmlformats.org/drawingml/2006/main'
    pic = 'http://schemas.openxmlformats.org/drawingml/2006/picture'
    drawing = (
        f'<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="{pid}" name="Screenshot {n}"/>'
        f'<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="{a}" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        f'<a:graphic xmlns:a="{a}"><a:graphicData uri="{pic}"><pic:pic xmlns:pic="{pic}">'
        f'<pic:nvPicPr><pic:cNvPr id="{pid}" name="shot{n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
        f'<a:ln w="6350"><a:solidFill><a:srgbClr val="{BORDER}"/></a:solidFill></a:ln></pic:spPr>'
        '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
    )
    return para(drawing, align='center', after=240)


NB_HYPHEN = '‑'


def id_list(ids):
    """"UT-PWD-01, UT-PWD-02, UT-PWD-03, API-SUP-05" -> "UT-PWD-01–03, API-SUP-05", with hyphens that never break a line."""
    groups = []
    for i in ids:
        prefix, num = i.rsplit('-', 1)
        n = int(num)
        if groups and groups[-1][0] == prefix and groups[-1][2] == n - 1:
            groups[-1][2] = n
        else:
            groups.append([prefix, n, n])
    parts = [f'{pre}-{a:02d}' + (f'–{b:02d}' if b > a else '') for pre, a, b in groups]
    return ', '.join(parts).replace('-', NB_HYPHEN)


def badge(label, colours=RESULT_COLOURS):
    fill, colour = colours.get(label, RESULT_COLOURS['Not tested'])
    return (label, fill, colour)


def fmt_time(iso):
    return datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(timezone.utc).strftime('%d %B %Y, %H:%M UTC').lstrip('0')


# ----------------------------------------------------------------------------------------------- content

def build_body(d):
    r = d['run']
    c = r['counts']
    rc = r['requirementCounts']
    req_by_id = {q['id']: q for q in d['requirements']}
    cases = d['testCases']
    verdict = f'{c["fail"]} test case(s) failed' if c['fail'] else 'All test cases passed'
    body = []

    # Cover
    body.append(para('', before=3000))
    body.append(para(run('Qademy', bold=True, color=NAVY, size=72), align='center'))
    body.append(para(run('Test Report', color='404040', size=40), align='center', after=600))
    body.append(para(run('Test bed results against the Functional Requirements Document', color=GREY_TEXT, size=26), align='center'))
    body.append(para('', before=1200))
    body.append(table(['Item', 'Detail'], [
        ['Document', 'Test Report'],
        ['Run', fmt_time(r['finished'])],
        ['Result', badge('Pass' if not c['fail'] else 'Fail')],
        ['Test cases', f'{c["pass"]} passed, {c["fail"]} failed, {c["skip"]} skipped, of {c["total"]}'],
        ['Requirements', f'{rc["tested"]} of {rc["total"]} covered; {rc["notBuilt"]} not built yet'],
        ['Code', f'{r["branch"]} @ {r["commit"]}' + (' (with uncommitted changes)' if r['uncommittedChanges'] else '')],
        ['Requirements source', f'{d["requirementsSource"]["file"]}, version {d["requirementsSource"]["version"]}'],
    ], [2400, 7238]))

    # Contents
    body.append(para(run('Contents', bold=True, color=NAVY, size=32), page_break=True, after=200))
    body.append(
        '<w:p><w:pPr><w:pStyle w:val="TOC1"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9628"/></w:tabs></w:pPr>'
        '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve">TOC \\h \\o "1-2"</w:instrText></w:r>'
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('Right-click here and choose Update Field to show the contents.', italic=True, color=GREY_TEXT) +
        '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
    )

    # 1 Introduction
    body.append(h1('1. Introduction'))
    body.append(p('This report gives the results of the Qademy test bed: automated test cases, each mapped to the requirements in the '
                  'Functional Requirements Document (FRD) it verifies. It covers what is built so far: accounts (sign-up with email '
                  'verification, log-in, sessions and password reset), the course catalog and course pages, enrolment and the course '
                  'player with progress and quizzes, and buying a course through the checkout. Besides API and page tests, it drives the '
                  'site in Chrome the way a learner does, and keeps the address and a screenshot of every step (section 8).'))
    body.append(h2('1.1 Test levels'))
    body.append(table(['Level', 'What it checks', 'Needs'], [
        ['Unit', 'Shared code on its own: the password rules, password hashing and account helpers.', 'Nothing. Runs in CI on every push (`npm test`).'],
        ['API', 'The real API over HTTP. Emails are read from the Mailpit inbox; the database is checked for what the API does not show '
                '(for example that only hashes are stored) and used to move timestamps instead of waiting for expiry.', 'The local stack: `npm run infra:up` and `npm run dev`.'],
        ['Web', 'Server-rendered pages from the web app, signed out and signed in: content, redirects, header and basic accessibility.', 'The local stack.'],
        ['Browser', 'Journeys through the web app in Chrome (Playwright): clicking, typing, reading emails and paying in the test checkout, '
                    'checking each step and keeping its address and a screenshot.', 'The local stack and Google Chrome.'],
    ], [1300, 5338, 3000]))
    body.append(h2('1.2 Environment'))
    env_rows = [['Run', f'{fmt_time(r["started"])}, {r["durationMs"] / 1000:.1f} s'],
                ['Code', f'{r["branch"]} @ {r["commit"]}' + (' (with uncommitted changes)' if r['uncommittedChanges'] else '')],
                ['Runtime', f'Node {r["node"]} on {r["platform"]}']]
    names = {'api': 'API', 'web': 'Web app', 'mailpit': 'Mail inbox (Mailpit)'}
    env_rows += [[names[k], f'`{v}`'] for k, v in r['targets'].items()]
    body.append(table(['Item', 'Value'], env_rows, [2400, 7238]))
    body.append(h2('1.3 Test data'))
    body.append(bullets([
        'Each run creates its own accounts with emails starting `tb-` at qademy.test, and random passwords that meet the rules. '
        'They, their sign-up codes and their emails are deleted at the end of the run.',
        'Log-in and password reset cases use the seeded test account (`packages/db/src/test-fixtures.ts`). It is reset before and after those cases.',
    ]))

    # 2 Summary
    body.append(h1('2. Summary'))
    body.append(p(f'**{verdict}.** {c["pass"]} of {c["total"]} test cases passed. {r["coverageText"]["tested"]} '
                  f'{r["coverageText"]["untested"]} Section 6 lists them. '
                  f'{len(d["findings"])} findings are listed in section 5; none is a test failure.'))
    journeys = [x for x in cases if x['level'] == 'Browser']
    if journeys:
        shots = sum(len([st for st in (x.get('evidence') or {}).get('steps', []) if st.get('screenshot')]) for x in journeys)
        body.append(p(f'The {len(journeys)} browser journeys took {shots} screenshots; section 8 shows each step with its address and screenshot.'))
    body.append(h2('2.1 Results by suite'))
    rows = []
    for key, name in d['suites'].items():
        cs = [x for x in cases if x['suite'] == key]
        if not cs:
            continue
        n = lambda s: sum(1 for x in cs if x['result']['status'] == s)
        rows.append([f'**{key}** {name}', str(len(cs)), str(n('pass')), str(n('fail')), str(n('skip'))])
    rows.append(['**Total**', str(c['total']), str(c['pass']), str(c['fail']), str(c['skip'])])
    body.append(table(['Suite', 'Cases', 'Passed', 'Failed', 'Skipped'], rows, [5638, 1000, 1000, 1000, 1000]))
    body.append(h2('2.2 Failures'))
    failed = [x for x in cases if x['result']['status'] == 'fail']
    if not failed and not d['fileErrors']:
        body.append(p('None.'))
    for x in failed:
        body.append(p(f'**{x["id"]} {x["title"]}** ({", ".join(x["requirements"])})'))
        body.append(p(f'`{x["result"].get("error") or ""}`'))
    for e in d['fileErrors']:
        body.append(p(f'**{e["file"] or e["name"]}:** `{e["error"]}`'))

    # 3 Traceability
    body.append(h1('3. Requirement traceability'))
    body.append(p('Every requirement that has test cases, with how much of it is built and the overall result. "Pass (partial)" means '
                  'the tests pass but the requirement is not finished. Section 7 has the full list of cases.'))
    rows = []
    for cov in d['coverage']:
        if not cov['cases']:
            continue
        q = req_by_id[cov['id']]
        rows.append([f'**{q["id"]}**', q['text'], f'**{BUILD_LABEL[q["build"]]}.** {q["buildNote"]}', id_list(cov['cases']), badge(cov['result'])])
    body.append(table(['Requirement', 'Text', 'Build status', 'Test cases', 'Result'], rows, [1250, 2600, 2900, 1700, 1188]))

    # 4 Coverage by phase
    body.append(h1('4. Coverage by release phase', page_break=False))
    body.append(p('How many requirements in each phase are built and tested. Phase 1 is the MVP.'))
    phases = {}
    for q in d['requirements']:
        key = q.get('phase') or 'NFR'
        ph = phases.setdefault(key, {'total': 0, 'tested': 0, 'built': 0, 'partial': 0})
        ph['total'] += 1
        ph['built'] += q['build'] == 'implemented'
        ph['partial'] += q['build'] == 'partial'
    for cov in d['coverage']:
        if cov['cases']:
            phases[req_by_id[cov['id']].get('phase') or 'NFR']['tested'] += 1
    label = {'P1': 'P1 – MVP', 'P2': 'P2 – Engagement', 'P3': 'P3 – Growth', 'P4': 'P4 – Differentiation', 'NFR': 'Non-functional'}
    rows = [[label[k], str(v['total']), str(v['built']), str(v['partial']), str(v['tested'])] for k, v in sorted(phases.items(), key=lambda kv: (kv[0] == 'NFR', kv[0]))]
    body.append(table(['Phase', 'Requirements', 'Built', 'Partly built', 'With tests'], rows, [3238, 1600, 1600, 1600, 1600]))

    # 5 Findings
    body.append(h1('5. Findings'))
    body.append(p('Observations from building and running the test bed that are not test failures: gaps against the FRD, risks and small '
                  'code issues. Severity: High (fix before launch), Medium (plan a fix), Low (tidy-up), Info (known and accepted for now).'))
    rows = [[f'**{f["id"]}**', badge(f['severity'], SEVERITY_COLOURS), ', '.join(f['requirements']), f'**{f["title"]}.** {f["detail"]}'] for f in d['findings']]
    body.append(table(['ID', 'Severity', 'Requirements', 'Finding'], rows, [700, 1050, 1450, 6438]))

    # 6 Not tested
    body.append(h1('6. Requirements not tested yet'))
    untested = [req_by_id[cov['id']] for cov in d['coverage'] if not cov['cases']]
    body.append(p(f'{r["coverageText"]["untested"]} Test cases will be added as each is built.'))
    sections = []
    for q in untested:
        if q['section'] not in sections:
            sections.append(q['section'])
    rows = []
    for s in sections:
        qs = [q for q in untested if q['section'] == s]
        rows.append([s, str(len(qs)), ', '.join(f'{q["id"]} ({q["phase"]})' if q.get('phase') else q['id'] for q in qs)])
    body.append(table(['FRD section', 'Count', 'Requirements (phase)'], rows, [2800, 838, 6000]))

    # 7 Test cases
    body.append(h1('7. Test cases and results'))
    body.append(p('Each case with the requirements it verifies, its steps, the expected result and the result of this run. '
                  'The cases are defined in `tests/test-cases.mjs` and automated in `tests/unit` and `tests/e2e`.'))
    for key, name in d['suites'].items():
        cs = [x for x in cases if x['suite'] == key]
        if not cs:
            continue
        body.append(h2(f'7.{list(d["suites"]).index(key) + 1} {key}: {name}'))
        rows = []
        for x in cs:
            res = x['result']
            what = [rich(f'**{x["title"]}**', size=18), run(f'{x["level"]} · {x["type"]} · {", ".join(x["requirements"])}', color=GREY_TEXT, size=16),
                    rich(x['steps'], size=18)]
            rows.append([f'**{x["id"].replace("-", NB_HYPHEN)}**', what, x['expected'], badge(STATUS_LABEL[res['status']]), f'{res["durationMs"]} ms'])
        body.append(table(['ID', 'Test case, requirements and steps', 'Expected result', 'Result', 'Time'], rows, [1150, 3900, 2900, 888, 800]))

    # 8 Browser journeys
    journeys = [x for x in cases if x['level'] == 'Browser']
    if journeys:
        body.append(h1('8. Browser journeys: steps, addresses and screenshots'))
        body.append(p('Each journey was run in Google Chrome against the web app, signed out or as a fresh test account, the way a learner '
                      'uses the site. Every step was checked by the test, and its address and a screenshot were kept. Desktop journeys use '
                      'a 1366 x 860 window; UI-15 uses a 360 x 760 phone screen. The screenshots are also in `docs/testing/screenshots/`.'))
        body.append(table(['Test ID', 'Journey', 'Requirements', 'Steps', 'Result'], [
            [f'**{x["id"].replace("-", NB_HYPHEN)}**', x['title'], ', '.join(x['requirements']), str(len((x.get('evidence') or {}).get('steps', []))),
             badge(STATUS_LABEL[x['result']['status']])] for x in journeys], [1000, 4638, 2200, 800, 1000]))
        for i, x in enumerate(journeys, 1):
            e = x.get('evidence')
            body.append(h2(f'8.{i} {x["id"]} {x["title"]}'))
            res = x['result']
            body.append(table(['Item', 'Detail'], [
                ['Requirements', [rich(f'**{rid}** {req_by_id[rid]["text"]}', size=18) for rid in x['requirements']]],
                ['Result', badge(STATUS_LABEL[res['status']])],
                ['Expected', x['expected']],
                ['Addresses visited', ' → '.join(f'`{a}`' for a in e['paths']) if e else 'Not run'],
                ['Failed requests', '; '.join(e.get('failedRequests') or []) or 'None' if e else '-'],
            ] + ([['Error', f'`{res["error"]}`']] if res.get('error') else []), [2400, 7238]))
            if not e:
                continue
            body.append(table(['Step', 'What was done and seen', 'Address'],
                              [[str(st['n']), st['action'], f'`{st["path"]}`'] for st in e['steps']], [700, 5438, 3500]))
            for st in e['steps']:
                if not st.get('screenshot'):
                    continue
                body.append(para(rich(f'**{x["id"]} step {st["n"]}.** {st["action"]}', size=18), keep_next=True, after=60))
                body.append(picture(st['screenshot']))

    # Appendix
    body.append(h1('Appendix A. Running the test bed'))
    body.append(table(['Command (from the repository root)', 'What it does'], [
        ['`npm test`', 'Unit tests only. No services needed; CI runs this on every push.'],
        ['`npm run test:e2e`', 'API, web page and browser tests against the running stack (start it with `npm run infra:up` and `npm run dev`; needs `DATABASE_URL` in `.env`, and Google Chrome for the browser journeys).'],
        ['`npm run test:report`', 'All tests, then writes `docs/testing/Test_Report.md`, `Test_Cases.md`, `results/test-results.json` and this Word report.'],
    ], [3200, 6438]))
    body.append(bullets([
        'Add a test case to `tests/test-cases.mjs` (ID, title, requirements, level, type, steps, expected), then automate it with `tc(\'<ID>\', …)` in a test file.',
        'When a requirement is built or partly built, update its `build` status in `tests/requirements.json`.',
        'Add review observations that are not failures to `tests/findings.mjs`.',
    ]))
    return ''.join(body)


# ----------------------------------------------------------------------------------------------- package

def build_docx(d, output=OUTPUT, title='Test Report', content=None, landscape=False):
    """Write a document in the manual's styles. build_traceability_matrix.py uses this too, with its own content."""
    if landscape:
        assert TEXT_WIDTH == LANDSCAPE_WIDTH
    tpl = zipfile.ZipFile(TEMPLATE)
    doc = tpl.read('word/document.xml').decode('utf-8')
    root_open = doc[: doc.index('<w:body>')]  # XML declaration and <w:document> with every namespace
    sect = doc[doc.rindex('<w:sectPr'): doc.rindex('</w:body>')]
    if landscape:
        sect = re.sub(r'<w:pgSz [^>]*/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>', sect)
    document = f'{root_open}<w:body>{(content or build_body)(d)}{sect}</w:body></w:document>'

    rels = tpl.read('word/_rels/document.xml.rels').decode('utf-8')
    rels = re.sub(r'<Relationship [^>]*relationships/image"[^>]*/>', '', rels)
    footer = tpl.read('word/footer1.xml').decode('utf-8').replace('Qademy Developer Manual', f'Qademy {title}')
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" '
            'xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
            f'<dc:title>Qademy – {title}</dc:title><dc:creator>Qademy</dc:creator>'
            f'<dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">{now}</dcterms:modified></cp:coreProperties>')

    rels = rels.replace('</Relationships>', ''.join(
        f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="{name[5:]}"/>'
        for name, _, rid in MEDIA) + '</Relationships>')
    types = tpl.read('[Content_Types].xml').decode('utf-8')
    if 'Extension="jpg"' not in types:
        types = types.replace('<Default Extension="xml"', '<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="xml"')

    replaced = {'word/document.xml': document, 'word/_rels/document.xml.rels': rels, 'word/footer1.xml': footer, 'docProps/core.xml': core,
                '[Content_Types].xml': types}
    os.makedirs(os.path.dirname(output), exist_ok=True)
    tmp = output + '.tmp'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as out:
        names = [i.filename for i in tpl.infolist() if not i.filename.startswith('word/media/') and not i.filename.endswith('/')]
        names.sort(key=lambda n: n != '[Content_Types].xml')  # content types first
        for name in names:
            data = replaced.get(name)
            out.writestr(name, data.encode('utf-8') if data is not None else tpl.read(name))
        if not Image:
            print('Pillow is not installed, so the screenshots keep their full size: pip install pillow')
        with ThreadPoolExecutor(4) as pool:
            pictures = pool.map(smaller if Image else lambda path: open(path, 'rb').read(), [path for _, path, _ in MEDIA])
            for (name, _, _), data in zip(MEDIA, pictures):
                out.writestr(name, data, compress_type=zipfile.ZIP_STORED)  # already compressed
    os.replace(tmp, output)


def refresh_with_word(output=OUTPUT):
    """Let Word fill in the contents page numbers. Windows with Word only; skipped quietly elsewhere."""
    if sys.platform != 'win32' or not shutil.which('powershell'):
        return False
    with tempfile.TemporaryDirectory() as tmp:
        script = os.path.join(tmp, 'refresh.ps1')
        with open(script, 'w', encoding='utf-8') as f:
            f.write(
                'param([string]$Path)\n'
                '$word = New-Object -ComObject Word.Application\n'
                '$word.Visible = $false; $word.DisplayAlerts = 0\n'
                'try { $doc = $word.Documents.Open($Path, $false, $false, $false)\n'
                '  foreach ($t in $doc.TablesOfContents) { $t.Update() }\n'
                '  $doc.Save(); $doc.Close() } finally { $word.Quit() }\n'
            )
        result = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, output], capture_output=True, text=True, timeout=180)
        return result.returncode == 0


def main():
    if not os.path.exists(RESULTS):
        sys.exit('No results yet: run "npm run test:report" (or node tests/scripts/run.mjs all --report) first.')
    with open(RESULTS, encoding='utf-8') as f:
        data = json.load(f)
    build_docx(data)
    refreshed = refresh_with_word()
    print(f'Word report written to {os.path.relpath(OUTPUT, ROOT)}' + ('' if refreshed else ' (open it in Word and update the contents field for page numbers)'))


if __name__ == '__main__':
    main()
