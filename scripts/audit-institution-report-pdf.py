#!/usr/bin/env python3
"""Development-only offline PDF audit of generated public Lv0 candidate reports.
Requires local Chromium, Python playwright and PyMuPDF. Never publishes or saves PDFs.
"""
import argparse
import bisect
import json
import os
from pathlib import Path
import re
import unicodedata

import fitz
from playwright.sync_api import sync_playwright

LEVELS = ('school', 'office', 'province', 'ministry', 'national')
PDF_CONTRACT = dict(schema='beagu.report-pdf-export.v1', scope='public-lv0',
                    mode='browser-print-save', staticPdfUrl=None,
                    includesSources=True, restrictedExport='not-implemented')


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def norm(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', s)).replace('\u00ad', '')


def audit_report(page, report, markup):
    require(report.get('schema') == 'beagu.institution-improvement-report.v1'
            and report.get('targetYear') == 2027 and report.get('level') in LEVELS,
            'REPORT_SCHEMA')
    require(report.get('pdfExport') == PDF_CONTRACT, 'REPORT_PDF_SCOPE')
    expected = []
    catalog = report['numericProvenance']['catalog']
    for section in report['sections']:
        require(len(section['body']) == len(section['provenance']), 'SOURCE_COUNT')
        for body, provenance in zip(section['body'], section['provenance']):
            refs = provenance['sourceRefs']
            require(bool(refs) and all(ref in catalog for ref in refs), 'SOURCE_REF')
            expected.append((body, '근거: ' + ' '.join('[' + ref + ']' for ref in refs)
                             + ' · ' + provenance['method']))
    page.set_content(markup, wait_until='load')
    page.emulate_media(media='print')
    page.evaluate('document.fonts.ready')
    require(page.locator('h1').inner_text() == report['title'], 'TITLE_MISMATCH')
    require(page.locator('#report-pdf-save[data-export-scope="public-lv0"]').count() == 1,
            'EXPORT_MARKER')
    require(not page.locator('#report-pdf-save').is_visible(), 'PRINT_BUTTON_VISIBLE')
    groups = page.locator('main .report-paragraph').evaluate_all('''nodes=>nodes.map(n=>({
      body:n.querySelector(':scope > p')?.textContent,
      note:n.querySelector(':scope > .report-source-note')?.textContent,
      height:n.getBoundingClientRect().height}))''')
    require(len(groups) == len(expected), 'PARAGRAPH_COUNT')
    require(all(g['body'] == b and g['note'] == n for g, (b, n) in zip(groups, expected)),
            'HTML_JSON_CLAIM_SOURCE_MISMATCH')
    pdf = page.pdf(prefer_css_page_size=True, display_header_footer=False, print_background=False)
    with fitz.open(stream=pdf, filetype='pdf') as doc:
        require(len(doc) > 0, 'EMPTY_PDF')
        require(all(abs(p.rect.width-595.28) < 2 and abs(p.rect.height-841.89) < 2 for p in doc),
                'NOT_A4')
        pages = [norm(p.get_text()) for p in doc]
    text = ''.join(pages)
    require(norm(report['title']) in text and norm(report['canonical']) in text,
            'PRINT_TITLE_OR_CANONICAL_MISSING')
    require(norm('PDF로 저장 · 인쇄') not in text, 'PRINT_BUTTON_TEXT_VISIBLE')
    require('\ufffd' not in text, 'REPLACEMENT_CHARACTER')
    offsets = [0]
    for p in pages:
        offsets.append(offsets[-1] + len(p))
    cursor = 0
    split = 0
    for (body, note), group in zip(expected, groups):
        b, n = norm(body), norm(note)
        i = text.find(b+n, cursor)
        require(i >= 0, 'PRINT_CLAIM_SOURCE_MISSING_OR_REORDERED')
        end = i+len(b+n)
        if bisect.bisect_right(offsets, i) != bisect.bisect_right(offsets, end-1):
            split += 1
            # Page content height with the renderer's 15 mm vertical margins.
            require(group['height'] > (297-30)*96/25.4,
                    'PRINT_AVOIDABLE_CLAIM_SOURCE_SPLIT')
        cursor = end
    for src in catalog.values():
        require(norm(src['url']) in text, 'PRINT_SOURCE_URL_MISSING')
    return {'level': report['level'], 'pages': len(pages), 'paragraphs': len(expected),
            'oversized_split_groups': split, 'source_urls': len(catalog)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('candidate', type=Path, help='Generated agents/institution-reports folder')
    p.add_argument('--chromium', default=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'))
    args = p.parse_args()
    root = args.candidate.resolve()
    audit = json.loads((root/'build-audit.json').read_text(encoding='utf-8'))
    index = json.loads((root/'index.json').read_text(encoding='utf-8'))
    require(audit.get('status') == 'candidate-not-published' and audit.get('targetYear') == 2027,
            'CANDIDATE_ONLY')
    count = audit['reportCount']
    require(count == audit['htmlFiles'] == audit['jsonFiles'] == len(index['allReports']),
            'CANDIDATE_COUNT_MISMATCH')
    # Select the largest HTML by level, stressing pagination without a mass print job.
    prefix = 'https://baeguindex.com/agents/institution-reports/'
    selections = {}
    for row in index['allReports']:
        require(row['level'] in LEVELS and row['url'].startswith(prefix), 'INDEX_SCOPE')
        key = row['url'][len(prefix):]
        require(re.fullmatch(r'(?:school/[A-Z0-9]{7}|office/[a-f0-9-]+|region/[a-f0-9-]+|national|ministry)\.html', key), 'INDEX_PATH')
        html_path = (root/key).resolve()
        require(html_path.is_relative_to(root), 'PATH_ESCAPE')
        size = html_path.stat().st_size
        old = selections.get(row['level'])
        if old is None or size > old[0]:
            selections[row['level']] = (size, html_path)
    require(set(selections) == set(LEVELS), 'LEVEL_COVERAGE')
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, headless=True, args=['--no-sandbox'])
        context = browser.new_context(java_script_enabled=False, viewport={'width':688,'height':1009})
        context.route('**/*', lambda route: route.abort())
        page = context.new_page()
        for level in LEVELS:
            _, hp = selections[level]
            jp = hp.with_suffix('.json').resolve()
            require(jp.is_relative_to(root), 'PATH_ESCAPE')
            r = json.loads(jp.read_text(encoding='utf-8'))
            require(r['level'] == level and r['canonical'] == prefix+hp.relative_to(root).as_posix(), 'REPORT_IDENTITY')
            results.append(audit_report(page, r, hp.read_text(encoding='utf-8')))
        context.close()
        browser.close()
    print(json.dumps({'status':'development-pdf-audit-only','candidate_reports':count,
                      'sampled_reports':len(results),'results':results}, ensure_ascii=False))


if __name__ == '__main__':
    main()
