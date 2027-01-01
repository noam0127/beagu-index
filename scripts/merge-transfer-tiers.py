#!/usr/bin/env python3
"""초등교사 전보 급지(transfer tier) 공개 표시 데이터 병합 스크립트.

입력(어느 것이든 조합 가능 — 모두 선택):
  --archive PATH     beagu_private.research_archive_v1 덤프 JSON.
                     행 목록([{"to_jsonb": {...}}] 또는 [ {...} ])이며
                     payload.document_class == 'school_transfer_tier' 행을 급지로,
                     payload.document_class == 'region_transfer_rule' 행을 규정 메타 후보로 읽는다.
  --rows PATH        닷이 새로 확보한 시도 급지 전달용 간단 JSON 목록. 각 항목 예:
                       {"school_id":"7181012","region":"부산","tier":"가","school_year":2025,
                        "effective_date":"2025-03-01","source_title":"...","source_section":"제7조·별표3",
                        "source_url":"https://...pdf#page=43","source_pdf_page":43,"source_print_page":28}
                     school_id 가 없고 school_name 이 있으면 공개 명부에서 (region 안에서) 정확 일치로 찾는다.
                     못 찾으면 억지로 넣지 않고 unmatched 에 기록한다.
  --regulations PATH 시도별 규정 메타 JSON. 예:
                       {"부산":{"transfer":{"title":"...","url":"https://...","max_years_by_tier":{"가":4,...},
                                             "effective_year":2025,"source_url":"https://..."},
                                 "promotion":{"title":"...","url":"https://...","effective_year":2025,"source_url":"https://..."}}}
                     transfer 는 전보 규정(Lv.1+ 표시), promotion 은 승진 규정(Lv.2+ 표시)이다.
                     각 갈래는 해당 키만 허용하며, url 은 http(s) 문자열일 때만 남긴다(없으면 null/생략).
  --directory PATH   공개 학교 명부(data/public-compare-school-directory-v1.json). school_id·학교명 대조용.
  --out PATH         결과 JSON(기본 data/transfer-tiers-v1.json).
  --edge PATH        Edge 공유 모듈 출력(기본 supabase/functions/_shared/transfer-tiers-v1.mjs).
  --dry-run          파일을 쓰지 않고 요약만 출력.

병합 규칙:
  · 기존 out 파일이 있으면 읽어서 그 위에 병합한다(멱등).
  · 학교 항목은 school_id 로, 급지 1건은 (region, school_year) 로 식별한다 — 같은 시도·같은 학년도는 교체.
  · 같은 학교에 다른 시도·다른 학년도 급지가 있으면 entries 배열에 함께 남는다(최신 학년도를 표시에 쓴다).
  · 공개 명부에 없는 school_id·이름 불일치는 학교로 넣지 않고 unmatched 에 남긴다.
  · 모든 값은 해당 school_year 기준이며 2027 현행 값이 아니다(문구는 데이터의 years·school_year 로 판단).
"""
import argparse
import datetime
import json
import os
import re
import sys

URL_RE = re.compile(r'^https?://\S+$')


def load_json(path):
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def unwrap(row):
    return row.get('to_jsonb') if isinstance(row, dict) and isinstance(row.get('to_jsonb'), dict) else row


def clean_url(value):
    if isinstance(value, str) and URL_RE.match(value.strip()):
        return value.strip()
    return None


def load_directory(path):
    data = load_json(path)
    if not isinstance(data, dict) or not isinstance(data.get('rows'), list):
        raise SystemExit('DIRECTORY_INVALID: ' + path)
    by_id = {}
    by_name = {}
    for row in data['rows']:
        if not isinstance(row, list) or len(row) < 5:
            continue
        sid, name, region, office = str(row[0]), str(row[1]), str(row[2]), str(row[3])
        by_id[sid] = {'id': sid, 'name': name, 'region': region, 'office': office}
        by_name.setdefault((region, name), []).append(sid)
    return by_id, by_name


def allowed_regulation_branch(branch, kind):
    """허용 키만 남기고 정리한다. kind: 'transfer' | 'promotion'."""
    if not isinstance(branch, dict):
        return None
    out = {}
    if isinstance(branch.get('title'), str) and branch['title'].strip():
        out['title'] = branch['title'].strip()
    out['url'] = clean_url(branch.get('url'))
    if kind == 'transfer':
        if isinstance(branch.get('max_years_by_tier'), dict):
            clean = {}
            for k, v in branch['max_years_by_tier'].items():
                if isinstance(k, str) and k.strip() and (isinstance(v, (int, float)) or v in ('무한', None)):
                    clean[k.strip()] = v
            if clean:
                out['max_years_by_tier'] = clean
        if branch.get('effective_year') is not None:
            out['effective_year'] = branch['effective_year']
        note = branch.get('note')
        if isinstance(note, str) and note.strip():
            out['note'] = note.strip()
    out['source_url'] = clean_url(branch.get('source_url'))
    if not out.get('url') and not out.get('source_url') and not out.get('title') and not out.get('max_years_by_tier'):
        return None
    return out


def normalize_entry(school_id, region, office, name, tier, school_year, src):
    entry = {
        'tier': str(tier),
        'school_year': int(school_year),
    }
    for key in ('effective_date', 'source_title', 'source_section', 'source_url', 'alias_evidence'):
        value = src.get(key)
        if isinstance(value, str) and value.strip():
            entry[key] = value.strip()
        elif value is not None and key == 'alias_evidence':
            entry[key] = value
    for key in ('source_pdf_page', 'source_print_page'):
        value = src.get(key)
        if isinstance(value, int):
            entry[key] = value
    record_id = src.get('record_id')
    if isinstance(record_id, str) and record_id.strip():
        entry['record_id'] = record_id.strip()
    return entry


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    repo = os.path.dirname(here)
    ap = argparse.ArgumentParser(description='Merge transfer-tier data for 배구지수 web display')
    ap.add_argument('--archive')
    ap.add_argument('--rows')
    ap.add_argument('--regulations')
    ap.add_argument('--directory', default=os.path.join(repo, 'data', 'public-compare-school-directory-v1.json'))
    ap.add_argument('--out', default=os.path.join(repo, 'data', 'transfer-tiers-v1.json'))
    ap.add_argument('--edge', default=os.path.join(repo, 'supabase', 'functions', '_shared', 'transfer-tiers-v1.mjs'))
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    by_id, by_name = load_directory(args.directory)

    # 기존 결과가 있으면 이어서 병합한다.
    base = None
    if os.path.exists(args.out):
        try:
            base = load_json(args.out)
        except Exception:
            base = None
    schools = {}
    unmatched = {}
    regulations = {}
    rule_candidates = {}
    years = set()
    if isinstance(base, dict):
        for sid, rec in (base.get('schools') or {}).items():
            if isinstance(rec, dict) and isinstance(rec.get('entries'), list):
                schools[str(sid)] = {'name': rec.get('name'), 'region': rec.get('region'), 'office': rec.get('office'),
                                     'entries': list(rec['entries'])}
        for item in base.get('unmatched') or []:
            if isinstance(item, dict):
                key = json.dumps(item, ensure_ascii=False, sort_keys=True)
                unmatched[key] = item
        if isinstance(base.get('regulations'), dict):
            regulations = dict(base['regulations'])
        for e in [e for rec in schools.values() for e in rec['entries']]:
            if isinstance(e.get('school_year'), int):
                years.add(e['school_year'])

    def put_school(sid, region, office, name, entry, raw_source):
        info = by_id.get(sid)
        if not info:
            return False
        # 이름이 명부와 정확히 같을 때만 연결한다(동명이교·오매칭 방지).
        if name and info['name'] != name:
            return False
        rec = schools.setdefault(sid, {'name': info['name'], 'region': info['region'], 'office': info['office'], 'entries': []})
        rec['name'] = info['name']
        rec['region'] = info['region']
        rec['office'] = info['office']
        rec['entries'] = [e for e in rec['entries']
                          if not (e.get('school_year') == entry['school_year'] and (e.get('source_region') or region) == region)]
        entry = dict(entry)
        entry['source_region'] = region
        rec['entries'].append(entry)
        rec['entries'].sort(key=lambda e: (-int(e.get('school_year') or 0), str(e.get('source_region') or '')))
        years.add(entry['school_year'])
        return True

    def add_unmatched(region, office, name, tier, school_year, note, src):
        item = {'name': name, 'region': region, 'office': office, 'tier': str(tier),
                'school_year': int(school_year), 'mapping_status': 'unmatched', 'note': note}
        if src.get('record_id'):
            item['record_id'] = src['record_id']
        unmatched[json.dumps(item, ensure_ascii=False, sort_keys=True)] = item

    # ── 1. research_archive_v1 덤프 ────────────────────────────────────────────
    if args.archive:
        raw = load_json(args.archive)
        rows = [unwrap(r) for r in raw] if isinstance(raw, list) else []
        for row in rows:
            payload = row.get('payload') if isinstance(row, dict) else None
            if not isinstance(payload, dict):
                continue
            kind = payload.get('document_class')
            if kind == 'school_transfer_tier':
                sid = str(row.get('entity_code') or '').strip()
                region = str(payload.get('region') or '').strip()
                tier = payload.get('grade_label')
                school_year = payload.get('school_year')
                name = str(payload.get('school_name') or '').strip()
                office = str(payload.get('support_office') or '').strip()
                if not region or tier is None or not isinstance(school_year, int) or not name:
                    continue
                src = dict(payload)
                src['record_id'] = row.get('record_id')
                if not payload.get('source_url'):
                    src['source_url'] = row.get('evidence_url')
                entry = normalize_entry(sid, region, office, name, tier, school_year, src)
                if sid and sid in by_id and put_school(sid, region, office, name, entry, row):
                    continue
                if not sid and payload.get('mapping_status') == 'unmatched':
                    add_unmatched(region, office, name, tier, school_year, '현 명부 school_id 미연결 — 공개 배지 미표시', src)
                elif sid and sid not in by_id:
                    add_unmatched(region, office, name, tier, school_year, '명부에 없는 school_id — 공개 배지 미표시', src)
                elif sid and by_id.get(sid, {}).get('name') != name:
                    add_unmatched(region, office, name, tier, school_year, '명부 학교명 불일치 — 공개 배지 미표시', src)
            elif kind == 'region_transfer_rule':
                region = str(payload.get('region') or '').strip()
                school_year = payload.get('school_year')
                if not region or not isinstance(school_year, int):
                    continue
                candidate = dict(payload)
                if isinstance(row.get('title'), str) and row['title'].strip():
                    candidate.setdefault('row_title', row['title'].strip())
                rule_candidates.setdefault(region, []).append((school_year, candidate, row.get('evidence_url')))

    # ── 2. 닷이 전달한 간단 행 JSON ────────────────────────────────────────────
    if args.rows:
        raw = load_json(args.rows)
        rows = raw.get('rows') if isinstance(raw, dict) and isinstance(raw.get('rows'), list) else raw
        if not isinstance(rows, list):
            raise SystemExit('ROWS_INVALID: expected a list or {"rows": [...]}')
        for row in rows:
            if not isinstance(row, dict):
                continue
            region = str(row.get('region') or row.get('sido') or '').strip()
            tier = row.get('tier', row.get('grade_label'))
            school_year = row.get('school_year', row.get('year'))
            name = str(row.get('school_name') or row.get('name') or '').strip()
            sid = str(row.get('school_id') or row.get('entity_code') or '').strip()
            if not region or tier is None or not isinstance(school_year, (int, str)) or not name:
                continue
            try:
                school_year = int(school_year)
            except Exception:
                continue
            if not sid:
                hits = by_name.get((region, name), [])
                if len(hits) == 1:
                    sid = hits[0]
                elif len(hits) == 0:
                    add_unmatched(region, str(row.get('office') or ''), name, tier, school_year,
                                  '명부에서 학교명 미발견 — 공개 배지 미표시', row)
                    continue
                else:
                    add_unmatched(region, str(row.get('office') or ''), name, tier, school_year,
                                  '명부 동명 학교 복수 — 수동 확인 필요', row)
                    continue
            office = str(row.get('office') or row.get('support_office') or by_id.get(sid, {}).get('office') or '')
            entry = normalize_entry(sid, region, office, name, tier, school_year, row)
            if not put_school(sid, region, office, name, entry, row):
                add_unmatched(region, office, name, tier, school_year,
                              '명부 school_id/학교명 불일치 — 공개 배지 미표시', row)

    # ── 3. 시도별 규정 메타 ──────────────────────────────────────────────────
    # 3-a. 명시 전달분(--regulations)
    if args.regulations:
        supplied = load_json(args.regulations)
        if not isinstance(supplied, dict):
            raise SystemExit('REGULATIONS_INVALID: expected {sido: {transfer, promotion}}')
        for sido, branches in supplied.items():
            if not isinstance(branches, dict):
                continue
            cur = regulations.get(sido) if isinstance(regulations.get(sido), dict) else {}
            for kind in ('transfer', 'promotion'):
                if kind not in branches:
                    continue
                branch = allowed_regulation_branch(branches.get(kind), kind)
                if branch is not None:
                    cur[kind] = branch
                elif branches.get(kind) is None:
                    cur[kind] = None
            if cur:
                regulations[sido] = cur

    # 3-b. archive 의 region_transfer_rule 행에서 확인된 전보 규정 후보(실제 URL·급지 목록이 있는 경우만)
    for region, items in rule_candidates.items():
        # 가장 최신 학년도 후보를 우선하되, 실제로 확인된 source_url 이 있어야 한다.
        items.sort(key=lambda x: -x[0])
        for school_year, payload, evidence_url in items:
            grade_labels = payload.get('grade_labels')
            if not isinstance(grade_labels, list) or not grade_labels:
                continue  # 학교별 급지표가 확인되지 않은 시도의 규정은 넘긴다
            src_url = clean_url(payload.get('source_url')) or clean_url(evidence_url)
            title = None
            # 학교별 항목이 같은 문서 제목을 하나로 말하면 그것을 규정 제목으로 쓴다(예: 「2025학년도 유·초등교원 인사관리세부기준」).
            src_titles = sorted({e.get('source_title') for rec in schools.values() for e in rec['entries']
                                 if e.get('source_region') == region and e.get('school_year') == school_year and e.get('source_title')})
            if len(src_titles) == 1:
                title = src_titles[0]
            if not title and isinstance(payload.get('source_title'), str):
                title = payload['source_title']
            if not title and isinstance(payload.get('title'), str):
                title = payload['title']
            if not title and isinstance(payload.get('row_title'), str):
                title = payload['row_title']
            branch = allowed_regulation_branch({
                'title': title,
                'url': src_url,
                'max_years_by_tier': payload.get('tenure_years'),
                'effective_year': school_year,
                'source_url': src_url,
                'note': payload.get('scope'),
            }, 'transfer')
            if branch is None:
                continue
            cur = regulations.get(region) if isinstance(regulations.get(region), dict) else {}
            existing = cur.get('transfer')
            if existing is None or (isinstance(existing, dict) and 'title' not in existing and 'title' in branch):
                cur['transfer'] = branch
            if cur:
                regulations[region] = cur
            break

    # ── 4. 요약 재계산 ────────────────────────────────────────────────────────
    coverage = {}
    for sid, rec in schools.items():
        for e in rec['entries']:
            region = e.get('source_region') or rec.get('region') or ''
            year = e.get('school_year')
            cov = coverage.setdefault(region, {})
            key = str(year)
            slot = cov.setdefault(key, {'school_year': year, 'matched': 0, 'grade_count': {}, 'sources': []})
            slot['matched'] += 1
            slot['grade_count'][e['tier']] = slot['grade_count'].get(e['tier'], 0) + 1
            if e.get('source_title') and e['source_title'] not in slot['sources']:
                slot['sources'].append(e['source_title'])
    for item in unmatched.values():
        region = item.get('region') or ''
        cov = coverage.setdefault(region, {})
        slot = cov.setdefault(str(item.get('school_year')), {'school_year': item.get('school_year'), 'matched': 0, 'grade_count': {}, 'sources': []})
        slot['unmatched'] = slot.get('unmatched', 0) + 1

    schools_sorted = {sid: schools[sid] for sid in sorted(schools)}
    all_years = sorted(years)
    doc = {
        'schema': 'beagu.transfer-tiers.v1',
        'generated_at': datetime.date.today().isoformat(),
        'title': '초등교사 전보 급지 — 시·도교육청 공식 인사관리기준 별표',
        'visibility': 'Lv.1 이상 회원부터 열람 — 비회원·Lv.0 비공개',
        'basis': ('시·도교육청 공식 인사관리기준 별표의 학교별 전보 급지만 수록한다. 급지는 도서·벽지·접적 승진가산점이나 '
                  '연구학교·교육실습학교 승진가산점과 다른 제도이며, 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않는다. '
                  '모든 값은 항목의 school_year 학년도 기준이며 2027학년도 현행 값이 아니다. 규정 링크(url)은 원문이 확인된 경우에만 있다.'),
        'years': all_years,
        'count': len(schools_sorted),
        'coverage': coverage,
        'regulations': {k: regulations[k] for k in sorted(regulations)},
        'schools': schools_sorted,
        'unmatched': sorted(unmatched.values(), key=lambda x: (str(x.get('region')), int(x.get('school_year') or 0), str(x.get('name')))),
    }

    # ── 5. 출력 ──────────────────────────────────────────────────────────────
    json_text = json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=False) + '\n'
    edge_text = build_edge_module(doc)
    if args.dry_run:
        print('dry-run: schools=%d unmatched=%d regulations=%s years=%s bytes(json)=%d bytes(edge)=%d'
              % (doc['count'], len(doc['unmatched']), list(doc['regulations']), doc['years'], len(json_text.encode()), len(edge_text.encode())))
        return
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write(json_text)
    os.makedirs(os.path.dirname(args.edge), exist_ok=True)
    with open(args.edge, 'w', encoding='utf-8') as f:
        f.write(edge_text)
    print('wrote %s (%d schools, %d unmatched, %d bytes)' % (args.out, doc['count'], len(doc['unmatched']), len(json_text.encode())))
    print('wrote %s (%d bytes)' % (args.edge, len(edge_text.encode())))


def build_edge_module(doc):
    compact = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    return (
        '// 초등교사 전보 급지 — Lv.1 이상 회원 전용(비회원·Lv.0 비공개).\n'
        '// 생성: scripts/merge-transfer-tiers.py (이 파일은 직접 고치지 말고 원천 데이터를 병합해 다시 만든다).\n'
        '// 원천: 시·도교육청 공식 인사관리기준 별표(학교별 전보 급지) · 승진가산점·도서벽지와 별개.\n'
        'export const TRANSFER_TIERS_V1=Object.freeze(' + compact + ');\n'
        '// Lv.1 이상에게만 전체 지도를 돌려준다. Lv.0·비회원은 빈 객체.\n'
        'export function projectTransferTiersV1(tier){\n'
        '  if(![1,2,3].includes(Number(tier)))return {schools:{},count:0,regulations:{},coverage:{},years:[]};\n'
        '  return TRANSFER_TIERS_V1;\n'
        '}\n'
        '// 요청한 school_id만 골라 돌려준다.\n'
        'export function projectTransferTiersForIds(tier,ids){\n'
        '  if(![1,2,3].includes(Number(tier))||!Array.isArray(ids))return {};\n'
        '  const out={};\n'
        '  for(const id of ids)if(typeof id===\'string\'&&Object.prototype.hasOwnProperty.call(TRANSFER_TIERS_V1.schools,id))out[id]=TRANSFER_TIERS_V1.schools[id];\n'
        '  return out;\n'
        '}\n'
    )


if __name__ == '__main__':
    main()
