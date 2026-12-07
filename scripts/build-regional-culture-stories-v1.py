#!/usr/bin/env python3
"""Offline regional editorial summaries. No network, credentials or raw-data export.

Inputs are the four owner-provided season XLSX files in a private directory.
Only allowlisted closed choices enter analysis. Source rows stay outside the repo.
This is a repeated cross-sectional descriptive analysis, not a causal/panel study.
"""
from __future__ import annotations
import argparse
import collections
import datetime as dt
import hashlib
import json
import math
import re
import statistics
import unicodedata
from pathlib import Path
import openpyxl

REGIONS = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']
ROOT = Path(__file__).resolve().parents[1]
POLICY = dict(minimum_schools=10, minimum_valid_rows=10, minimum_outcome_schools=3,
              current_difference_pp=10, recurring_difference_pp=8,
              contradictory_difference_pp=5, expanded_school_count=60,
              ordinary_max_stories=3, expanded_max_stories=5,
              secondary_tail_fraction=0.25, facilities_max_stories=1)
PRIMARY_FAMILIES = {'autonomy','allocation','voice','support','support_system','rest','evaluation'}
SECONDARY_METRICS = {'preterm_required_days_four_plus','milk_meals','classroom_meals','teacher_photo_yearbook'}

def norm(value):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', str(value or ''))).rstrip('.')

def school_name(value):
    v = re.sub(r'[^가-힣A-Za-z0-9]', '', unicodedata.normalize('NFKC', str(value or '')))
    return v.replace('초등학교', '초').removesuffix('초')

def office_name(value, region):
    v = norm(re.sub(r'^\s*[①-⑳㉑-㉟㊱-㊿]\s*', '', str(value or '')))
    v = re.sub(r"[,.'\"“”\[\]()/\\\-]", '', v)
    if v in ('교육지원청없음세종', '세종특별자치시교육청'):
        return '세종'
    v = re.sub(r'전남광주통합특별시|서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도', '', v)
    if re.fullmatch(r'창원교육지원청(?:마산센터|마산권)|마산(?:교육지원청|교육청|센터)?(?:폐지)?', v):
        return '마산'
    if re.fullmatch(r'창원교육지원청(?:진해센터|진해권)|진해(?:교육지원청|교육청|센터)?(?:폐지)?', v):
        return '진해'
    if re.fullmatch(r'창원(?:교육지원청|교육청)?(?:본청|폐지|의창·성산권|의창성산권)?', v):
        return '창원'
    v = re.sub(r'교육지원청|교육청', '', v)
    if region == '광주' and v in ('광주동부', '광주서부'):
        return v[2:]
    if region == '제주' and v in ('제주', '제주시'):
        return '제주시'
    if region == '제주' and v in ('서귀포', '서귀포시'):
        return '서귀포시'
    if region == '부산' and v == '해운대기장군포함':
        return '해운대'
    return v

def region_name(value):
    return {'전남권(구 전라남도)':'전남','광주권(구 광주광역시)':'광주'}.get(str(value or '').strip(), str(value or '').strip())

def directory_index():
    rows = json.loads((ROOT/'data/public-compare-school-directory-v1.json').read_text())['rows']
    by_name = collections.defaultdict(dict)
    for sid, name, region, office, establishment, *_ in rows:
        aliases = {school_name(name)}
        if region in ['서울','부산','대구','인천','광주','대전','울산'] and name.startswith(region):
            aliases.add(school_name(name[len(region):]))
        for alias in aliases:
            by_name[region, alias][sid] = (office_name(office, region), establishment)
    return by_name

def resolve_school(index, region, name, offices, school_type=None):
    matches = index.get((region, school_name(name)), {})
    if not matches:
        return None, 'unmatched'
    supplied = [office_name(o, region) for o in offices if str(o or '').strip()]
    if len(supplied) > 1:
        return None, 'multiple_offices'
    if supplied and supplied[0] not in ('미분류', ''):
        narrowed = [sid for sid, (office, establishment) in matches.items()
                    if office == supplied[0] or (supplied[0] == '관할외국립학교등' and office == '교육부'
                        and '국립' in str(school_type or '') and '국립' in str(establishment))]
        if len(narrowed) == 1:
            return narrowed[0], 'office_verified'
        return None, 'office_conflict_or_ambiguous'
    if len(matches) == 1:
        return next(iter(matches)), 'unique_region_name'
    return None, 'ambiguous'

def label_body(value):
    s = unicodedata.normalize('NFKC', str(value or '')).strip()
    # Remove an explicit option number only, never a numeric measurement.
    return norm(re.sub(r'^\d+(?:점\s*[:：.]?|[.)\]:：]|\s+)\s*', '', s))

def label_parts(value):
    raw = str(value or '').strip()
    if re.match(r'^[①-⑳㉑-㉟㊱-㊿]', raw):
        return int(unicodedata.numeric(raw[0])), norm(raw[1:])
    s = unicodedata.normalize('NFKC', raw)
    match = re.match(r'^(\d+)(?:점\s*[:：.]?|[.)\]:：]|\s+)\s*(.*)$', s)
    return (int(match[1]), norm(match[2])) if match else (None, norm(s))

def option_value(value, definition):
    if value is None or value == '':
        return None, 'blank'
    if isinstance(value, (int, float)) or re.fullmatch(r'[1-6](?:\.0)?', str(value).strip()):
        try:
            numeric = float(value)
            if not math.isfinite(numeric) or numeric != int(numeric):
                return None, 'unregistered'
            raw = str(int(numeric))
        except (ValueError, TypeError):
            return None, 'unregistered'
        index = definition.get('rawBareCodeMap', {}).get(raw)
        if index is None:
            return None, 'unregistered'
    else:
        full = norm(value)
        number, body = label_parts(value)
        matches = [i for i, text in zip(definition['validIndices'], definition['validOptions'])
                   if (number is None or number == i+1) and
                   (full == norm(text) or body == label_parts(text)[1])]
        if len(matches) != 1:
            is_excluded = any(full == norm(text) or body == label_parts(text)[1]
                              for text in definition.get('excludedOptions', []))
            return None, 'nonanswer' if is_excluded else 'unregistered'
        index = matches[0]
    if index not in definition['validIndices']:
        return None, 'nonanswer'
    return int(index in definition['positiveIndices']), 'valid'

def column_index(headers, year, definition):
    number = int(definition['questionId'][1:])
    if year == 2026:
        found = [i for i,h in enumerate(headers) if re.match(r'^Q'+str(number).zfill(2)+r'\.',str(h or '').strip())]
        row = max(0, definition.get('row', -1))
        if row >= len(found):
            raise ValueError('Missing source question '+str(year)+' '+definition['questionId'])
        return found[row]
    if 'sourceColumnOneBased' in definition:
        return definition['sourceColumnOneBased']-1
    return (3 if year == 2023 else 19) + number-1

def load_sources(source_dir, source_date, metrics, index):
    groups = collections.defaultdict(lambda: collections.defaultdict(list))
    coverage, provenance, coding = {}, {}, collections.Counter()
    for year in [2023,2024,2025,2026]:
        path = source_dir/f'source-{year}-{source_date}.xlsx'
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
        sheet = workbook.worksheets[0]
        iterator = sheet.iter_rows(values_only=True)
        headers = next(iterator)
        definitions = [(m, m['years'][str(year)], column_index(headers, year, m['years'][str(year)]))
                       for m in metrics if str(year) in m['years']]
        count = collections.Counter()
        matched_schools = collections.defaultdict(set)
        seen = set()
        for row in iterator:
            if not row or not row[0]:
                continue
            row = tuple(row) + (None,) * max(0, len(headers)-len(row))
            count['submitted_rows'] += 1
            timestamp = row[0]
            if not isinstance(timestamp, (dt.datetime, dt.date)):
                count['invalid_timestamp'] += 1
                continue
            date = timestamp.date() if isinstance(timestamp, dt.datetime) else timestamp
            # Season files can include the following January/February.
            lower = dt.date(year, 11, 1) if year == 2026 else dt.date(year, 1, 1)
            upper = dt.date(2027, 2, 16) if year == 2026 else dt.date(year+1, 3, 1)
            if not lower <= date < upper:
                count['outside_season'] += 1
                continue
            region = region_name(row[1])
            if region not in REGIONS:
                count['outside_regions'] += 1
                continue
            school_column = 2 if year == 2023 else 21 if year == 2026 else 18
            if year == 2026 and any(x in str(row[22] or '') for x in ['재외','대안']):
                count['outside_school_type'] += 1
                continue
            offices = [] if year == 2023 else row[2:school_column]
            sid, method = resolve_school(index, region, row[school_column], offices, row[22] if year == 2026 else None)
            count[method] += 1
            if sid is None:
                continue
            # A matching timestamp and choices cannot prove duplicate people.
            # Retain all submissions; record the flag only for sensitivity work.
            signature = (str(timestamp), region, sid, tuple(str(row[c] or '') for _,_,c in definitions))
            if signature in seen:
                count['suspected_duplicate_rows_retained'] += 1
            seen.add(signature)
            count['included_rows'] += 1
            matched_schools[region].add(sid)
            for metric, definition, column in definitions:
                value, reason = option_value(row[column], definition)
                coding[f'{year}|{metric["id"]}|{reason}'] += 1
                if value is not None:
                    groups[year, metric['id']][region, sid].append(value)
        count['matched_schools'] = sum(len(ids) for ids in matched_schools.values())
        coverage[str(year)] = dict(count, region_schools={r:len(matched_schools[r]) for r in REGIONS})
        provenance[str(year)] = dict(sha256=hashlib.sha256(path.read_bytes()).hexdigest(), sheet=sheet.title,
                                    submitted_rows=count['submitted_rows'])
        workbook.close()
    return groups, coverage, provenance, dict(coding)

def regional_statistics(groups, metrics):
    statistics_by_metric = collections.defaultdict(dict)
    for (year, metric_id), schools in groups.items():
        all_schools = [(region, statistics.mean(values), len(values)) for (region,_),values in schools.items()]
        for region in REGIONS:
            selected = [(v,n) for r,v,n in all_schools if r == region]
            rest = [(v,n) for r,v,n in all_schools if r != region]
            if not selected or not rest:
                continue
            avg = statistics.mean(v for v,_ in selected)*100
            reference = statistics.mean(v for v,_ in rest)*100
            valid = all(len(xs)>=POLICY['minimum_schools'] and sum(n for _,n in xs)>=POLICY['minimum_valid_rows']
                        and sum(v>0 for v,_ in xs)>=POLICY['minimum_outcome_schools']
                        and sum(v<1 for v,_ in xs)>=POLICY['minimum_outcome_schools'] for xs in [selected,rest])
            statistics_by_metric[region, metric_id][year] = dict(year=year, percentage=avg, comparison_percentage=reference,
                difference_pp=avg-reference, schools=len(selected), comparison_schools=len(rest),
                valid_rows=sum(n for _,n in selected), comparison_rows=sum(n for _,n in rest), eligible=valid)
    # Rank is used only to avoid generic editorial choices for secondary topics.
    # Include all adequately sized regional samples, even if rare-outcome rules
    # separately prohibit publishing an extreme regional value.
    for (region, metric_id), years in statistics_by_metric.items():
        for year, value in years.items():
            peers = [v[year]['percentage'] for (r,m),v in statistics_by_metric.items()
                     if m == metric_id and year in v and v[year]['schools'] >= POLICY['minimum_schools']
                     and v[year]['valid_rows'] >= POLICY['minimum_valid_rows']]
            value.update(rank_population=len(peers),
                         rank_high=1+sum(p>value['percentage']+1e-9 for p in peers),
                         rank_low=1+sum(p<value['percentage']-1e-9 for p in peers))
    return statistics_by_metric

def select_stories(stats, metrics, coverage):
    selections = {}
    def editorial_priority(item):
        metric = item['metric']
        if metric['id'] in SECONDARY_METRICS:
            return 3
        if metric['family'] in PRIMARY_FAMILIES:
            return 0
        return 1 if metric['family']=='workload' else 2
    def distinctive_secondary(metric, value, direction):
        if metric['id'] not in SECONDARY_METRICS:
            return True
        return value['rank_high' if direction>0 else 'rank_low'] <= math.ceil(value['rank_population']*POLICY['secondary_tail_fraction'])
    for region in REGIONS:
        recurring, current = [], []
        for metric in metrics:
            years = stats.get((region,metric['id']),{})
            eligible = {y:s for y,s in years.items() if s['eligible']}
            historical_years = [y for y,s in eligible.items() if abs(s['difference_pp'])>=POLICY['recurring_difference_pp']]
            for direction in [-1,1]:
                same = [y for y in historical_years if eligible[y]['difference_pp']*direction>0
                        and distinctive_secondary(metric, eligible[y], direction)]
                opposite = [y for y,s in eligible.items() if s['difference_pp']*direction<=-POLICY['contradictory_difference_pp']]
                if len(same)>=2 and max(same)>=2025 and not opposite:
                    # A recent informative reversal cannot be hidden by choosing only old years.
                    newest = max(eligible)
                    if eligible[newest]['difference_pp']*direction<=0:
                        continue
                    selected = [eligible[y] for y in sorted(same)]
                    recurring.append(dict(metric=metric, kind='recurring', direction=direction, values=selected,
                        score=min(abs(s['difference_pp']) for s in selected)+3*len(selected)))
            now = eligible.get(2026)
            if now and abs(now['difference_pp'])>=POLICY['current_difference_pp'] and distinctive_secondary(metric,now,1 if now['difference_pp']>0 else -1):
                current.append(dict(metric=metric, kind='new_2026' if metric['historicalClass']=='current_only' else 'current_2026',
                    direction=1 if now['difference_pp']>0 else -1, values=[now], score=abs(now['difference_pp'])))
        order = lambda x:(editorial_priority(x),-x['score'],x['kind']!='recurring',x['metric']['id'])
        recurring.sort(key=order)
        current.sort(key=lambda x:(editorial_priority(x),x['kind']!='new_2026',-x['score'],x['metric']['id']))
        limit = POLICY['expanded_max_stories'] if coverage['2026']['region_schools'][region]>=POLICY['expanded_school_count'] else POLICY['ordinary_max_stories']
        chosen, used = [], set()
        def add(item):
            if item['kind']!='recurring':
                repeated = next((x for x in recurring if x['metric']['id']==item['metric']['id']
                                 and any(v['year']==2026 for v in x['values'])),None)
                if repeated:
                    item = repeated
            if item['metric']['family']=='facilities' and sum(c['metric']['family']=='facilities' for c in chosen)>=POLICY['facilities_max_stories']:
                return
            if item['metric']['id'] not in used and len(chosen)<limit:
                used.add(item['metric']['id']);chosen.append(item)
        # Preserve both historical and current discoveries where the data support both.
        if recurring:
            add(recurring[0])
        fresh = [x for x in current if x['metric']['id'] not in used]
        if fresh:
            diverse_fresh = [x for x in fresh if editorial_priority(x)==editorial_priority(fresh[0])
                             and not any(c['metric']['family']==x['metric']['family'] for c in chosen)]
            add((diverse_fresh or fresh)[0])
        candidates = sorted(recurring+current,key=order)
        # Prefer distinct core topics, then historical workload. A second core
        # topic from the same family still precedes facilities/album details.
        for item in candidates:
            if editorial_priority(item)<=1 and not any(c['metric']['family']==item['metric']['family'] for c in chosen):
                add(item)
        for item in candidates:
            if editorial_priority(item)==0:
                add(item)
        for diverse in [True,False]:
            for item in candidates:
                if diverse and any(c['metric']['family']==item['metric']['family'] for c in chosen):
                    continue
                add(item)
        chosen.sort(key=lambda x:(x['kind']!='recurring',editorial_priority(x),-x['score']))
        selections[region] = chosen
    return selections

def format_story(region, item):
    metric, values = item['metric'], item['values']
    latest = values[-1]
    direction = '높' if item['direction']>0 else '낮'
    options = metric['years'][str(latest['year'])]['positiveOptions']
    label = ' · '.join(re.sub(r'^\d+(?:점\s*[:：.]?|[.)\]:：]|\s+)\s*', '', unicodedata.normalize('NFKC',x)).strip() for x in options)
    years = [s['year'] for s in values]
    if item['kind']=='recurring':
        text = '·'.join(map(str,years))+f'년 기록에서 관련 응답의 비중이 다른 지역보다 반복해서 {direction}았어요. '
        text += f'{latest["year"]}년 비교는 ‘{label}’ 응답을 기준으로 했어요.'
    else:
        text = f'2026년 ‘{label}’ 응답의 비중이 다른 지역보다 {abs(latest["difference_pp"]):.1f}%p {direction}았어요.'
    evidence = ' / '.join(f'{s["year"]} {region} {s["percentage"]:.1f}% · 다른 지역 {s["comparison_percentage"]:.1f}%' for s in values)
    evidence += f' · {latest["year"]}년 유효 학교: {region} {latest["schools"]:,}개교 · 다른 지역 {latest["comparison_schools"]:,}개교'
    return dict(id=metric['id'], kind=item['kind'], title=metric['titles']['high' if item['direction']>0 else 'low'],
                text=text, evidence=evidence, years=years)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir',type=Path,required=True)
    parser.add_argument('--source-date',default='20261207')
    parser.add_argument('--as-of',required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--audit',type=Path,required=True,help='Private aggregate audit; keep outside public repository')
    args=parser.parse_args()
    if args.audit.resolve().is_relative_to(ROOT):
        raise ValueError('Private audit must remain outside the public repository')
    config=json.loads((ROOT/'scripts/regional-culture-metrics-v1.json').read_text())
    metrics=config['metrics']
    groups,coverage,provenance,coding=load_sources(args.source_dir,args.source_date,metrics,directory_index())
    stats=regional_statistics(groups,metrics)
    selections=select_stories(stats,metrics,coverage)
    summary=dict(schema=1,asOf=args.as_of,scope='regional_public_culture_summary_v1',
        note='특징은 연도별 설문 기록을 학교마다 같은 비중으로 비교한 결과로, 지도 참여 현황과 집계 대상이 달라요. 숫자는 학교별 응답 비율의 평균이며, 2026년은 집계일 현재 기록입니다. 연도별 질문과 참여 학교가 달라 같은 학교의 변화나 전체 교사의 의견을 뜻하지는 않아요.',
        regions=[dict(region=r,stories=[format_story(r,x) for x in selections[r]],
            **({'note':'2026년은 비교 가능한 학교 수가 공개 기준인 10개교보다 적어, 이전 연도에 반복해서 나타난 특징부터 전해 드립니다.'}
               if coverage['2026']['region_schools'][r]<POLICY['minimum_schools'] else {})) for r in REGIONS])
    audit=dict(policy=POLICY,coverage=coverage,provenance=provenance,coding=coding,
        statistics=[dict(region=r,metric=mid,values=list(ys.values())) for (r,mid),ys in stats.items()],
        selected=[dict(region=r,metric=x['metric']['id'],kind=x['kind'],years=[s['year'] for s in x['values']],score=x['score']) for r,items in selections.items() for x in items])
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.audit.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    args.audit.write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(dict(coverage=coverage,stories={r:len(v) for r,v in selections.items()},total=sum(map(len,selections.values()))),ensure_ascii=False))

if __name__=='__main__':
    main()
