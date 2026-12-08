#!/usr/bin/env python3
"""Append one reviewed culture topic per region without rebuilding the original 57.

Sixteen additions reuse the previously verified private regional aggregate audit.
For Gyeonggi only, nine pre-defined 2026 items are read from the same source
snapshot. Raw rows and school identities are never exported. This is exploratory
editorial selection, not a registered or confirmatory statistical analysis.
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import hashlib
import importlib.util
import json
import math
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
BASE_DIGEST = '5a00f03b902cb8c01a1bb70f4f9dc917de2376ef6f934bb0243da7a02806a24f'
SOURCE_AS_OF = '2026-12-07'
ANALYSIS_DATE = '2026-12-08'
SOURCE_2026_DIGEST = '48eb2f454eac6c248d7775a5b8f47ea4dcd84222a2acc6746633fc6e6fc66085'

# These choices were reviewed against the subjects of all existing stories,
# including inverse/closely related formulations, not just their identifiers.
# Different dimensions within a broad family are allowed, e.g. vacation duty
# versus pre-term preparation days. Equivalent thresholds of one item are not.
REUSED_SELECTIONS = {
    '서울': ('vacation_duty', 'recurring', [2023, 2025, 2026]),
    '부산': ('custom_over_judgment', 'new_2026', [2026]),
    '대구': ('vacation_duty', 'recurring', [2023, 2025, 2026]),
    '인천': ('desire_to_continue', 'new_2026', [2026]),
    '광주': ('monthly_documents_under_one', 'recurring', [2023, 2024, 2025, 2026]),
    '대전': ('allocation_criteria_shared', 'new_2026', [2026]),
    '울산': ('weekly_lessons_twenty_two_plus', 'current_2026', [2026]),
    '세종': ('desire_to_continue', 'new_2026', [2026]),
    '강원': ('student_guidance_shared_response', 'new_2026', [2026]),
    '충북': ('custom_over_judgment', 'new_2026', [2026]),
    '충남': ('desire_to_continue', 'new_2026', [2026]),
    '전북': ('declining_activities_accepted', 'new_2026', [2026]),
    '전남': ('gender_age_informal_work', 'current_2026', [2026]),
    '경북': ('monthly_documents_six_plus', 'recurring', [2025, 2026]),
    '경남': ('preterm_required_days_four_plus', 'new_2026', [2026]),
    '제주': ('teaching_relief_work_team', 'historical_snapshot', [2025]),
}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def base_module():
    path = ROOT / 'scripts/build-regional-culture-stories-v1.py'
    spec = importlib.util.spec_from_file_location('regional_culture_base', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def check_source_catalog(metrics):
    source = (ROOT / 'js/2026-questionnaire-options-v1.2.js').read_text(encoding='utf-8')
    catalog = json.loads(source[source.index('{'):source.rfind('}') + 1])
    for metric in metrics:
        definition = metric['years']['2026']
        question = catalog[definition['questionId']]
        options = question['columns'] if definition['row'] >= 0 else question['options']
        assert definition['sourceQuestion'] == question['question']
        assert definition['sourceDescription'] == question['description']
        if definition['row'] >= 0:
            assert definition['sourceRow'] == question['rows'][definition['row']]
        for indices, labels in [('positiveIndices', 'positiveOptions'), ('validIndices', 'validOptions')]:
            assert [options[i] for i in definition[indices]] == definition[labels]
        assert set(definition['positiveIndices']).issubset(definition['validIndices'])
        assert definition['excludedOptions'] == [options[-1]]


def load_targeted_2026(base, path, metrics):
    """Apply the original cohort/matching/option rules to these nine items only."""
    if sha256(path) != SOURCE_2026_DIGEST:
        raise ValueError('The original 2026-12-07 source snapshot is required')
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = workbook['설문지 응답 시트1']
    iterator = sheet.iter_rows(values_only=True)
    headers = next(iterator)
    definitions = [(m, m['years']['2026'], base.column_index(headers, 2026, m['years']['2026']))
                   for m in metrics]
    index = base.directory_index()
    groups = collections.defaultdict(lambda: collections.defaultdict(list))
    coverage, coding = collections.Counter(), collections.Counter()
    matched = collections.defaultdict(set)
    seen = set()
    for row in iterator:
        if not row or not row[0]:
            continue
        row = tuple(row) + (None,) * max(0, len(headers) - len(row))
        coverage['submitted_rows'] += 1
        timestamp = row[0]
        if not isinstance(timestamp, (dt.date, dt.datetime)):
            coverage['invalid_timestamp'] += 1
            continue
        date = timestamp.date() if isinstance(timestamp, dt.datetime) else timestamp
        if not dt.date(2026, 11, 1) <= date < dt.date(2027, 2, 16):
            coverage['outside_season'] += 1
            continue
        region = base.region_name(row[1])
        if region not in base.REGIONS:
            coverage['outside_regions'] += 1
            continue
        if any(label in str(row[22] or '') for label in ['재외', '대안']):
            coverage['outside_school_type'] += 1
            continue
        sid, method = base.resolve_school(index, region, row[21], row[2:21], row[22])
        coverage[method] += 1
        if sid is None:
            continue
        signature = (str(timestamp), region, sid, tuple(str(row[c] or '') for _, _, c in definitions))
        if signature in seen:
            coverage['suspected_duplicate_rows_retained'] += 1
        seen.add(signature)
        coverage['included_rows'] += 1
        matched[region].add(sid)
        for metric, definition, column in definitions:
            value, reason = base.option_value(row[column], definition)
            coding[f'2026|{metric["id"]}|{reason}'] += 1
            if value is not None:
                groups[2026, metric['id']][region, sid].append(value)
    coverage['matched_schools'] = sum(len(ids) for ids in matched.values())
    coverage = dict(coverage, region_schools={r: len(matched[r]) for r in base.REGIONS})
    provenance = dict(sha256=sha256(path), sheet=sheet.title, submitted_rows=coverage['submitted_rows'])
    workbook.close()
    stats = base.regional_statistics(groups, metrics)
    # Regional disclosure diagnostics only; no school names, IDs or row data.
    for (region, mid), years in stats.items():
        schools = groups[2026, mid]
        selected = [values for (r, _), values in schools.items() if r == region]
        rest = [values for (r, _), values in schools.items() if r != region]
        years[2026].update(
            positive_schools=sum(any(v == 1 for v in values) for values in selected),
            nonpositive_schools=sum(any(v == 0 for v in values) for values in selected),
            comparison_positive_schools=sum(any(v == 1 for v in values) for values in rest),
            comparison_nonpositive_schools=sum(any(v == 0 for v in values) for values in rest))
    return stats, coverage, provenance, dict(coding)


def item_from_audit(base, region, metric, kind, selected_years, all_years):
    eligible = {year: value for year, value in all_years.items() if value['eligible']}
    values = [eligible[year] for year in selected_years]
    direction = 1 if values[-1]['difference_pp'] > 0 else -1
    threshold = base.POLICY['recurring_difference_pp'] if kind == 'recurring' else base.POLICY['current_difference_pp']
    for value in values:
        assert value['schools'] >= base.POLICY['minimum_schools']
        assert value['comparison_schools'] >= base.POLICY['minimum_schools']
        assert value['valid_rows'] >= base.POLICY['minimum_valid_rows']
        assert value['comparison_rows'] >= base.POLICY['minimum_valid_rows']
        assert value['difference_pp'] * direction >= threshold
        if metric['id'] in base.SECONDARY_METRICS:
            rank = value['rank_high' if direction > 0 else 'rank_low']
            assert rank <= math.ceil(value['rank_population'] * base.POLICY['secondary_tail_fraction'])
    if kind == 'recurring':
        assert len(values) >= 2 and max(selected_years) >= 2025
        assert all(value['difference_pp'] * direction > -base.POLICY['contradictory_difference_pp']
                   for value in eligible.values())
        assert eligible[max(eligible)]['difference_pp'] * direction > 0
        qualifying = sorted(year for year, value in eligible.items()
                            if value['difference_pp'] * direction >= threshold)
        assert selected_years == qualifying, (region, metric['id'], selected_years, qualifying)
    elif kind == 'historical_snapshot':
        assert len(selected_years) == 1 and selected_years[0] == max(eligible) < 2026
    else:
        expected = 'new_2026' if metric['historicalClass'] == 'current_only' else 'current_2026'
        assert kind == expected and selected_years == [2026]
    return dict(metric=metric, kind=kind, direction=direction, values=values)


def format_addition(base, region, item):
    if item['kind'] != 'historical_snapshot':
        return base.format_story(region, item)
    # The legacy formatter deliberately remains unchanged for all original 57.
    value = item['values'][0]
    year = value['year']
    result = base.format_story(region, dict(item, kind='current_2026'))
    result['kind'] = 'historical_snapshot'
    result['text'] = result['text'].replace('2026년', f'{year}년', 1)
    result['text'] += f' {year}년 기록에서 확인한 단년도 특징이에요.'
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', required=True, type=Path, help='Frozen public 57-story JSON')
    parser.add_argument('--source-audit', required=True, type=Path, help='Previously verified private aggregate audit')
    parser.add_argument('--source-2026', required=True, type=Path, help='Original 2026-12-07 XLSX snapshot')
    parser.add_argument('--output', required=True, type=Path, help='Additions only; root release process merges them')
    parser.add_argument('--audit', required=True, type=Path, help='Private supplementary regional aggregate audit')
    args = parser.parse_args()
    if args.audit.resolve().is_relative_to(ROOT):
        raise ValueError('Private audit must remain outside the public repository')
    if args.output.resolve() == args.base.resolve():
        raise ValueError('The original 57-story JSON must not be replaced')
    if sha256(args.base) != BASE_DIGEST:
        raise ValueError('The frozen, reviewed 57-story snapshot is required')
    base = base_module()
    original = read_json(args.base)
    prior_audit = read_json(args.source_audit)
    if original['asOf'] != SOURCE_AS_OF or prior_audit['policy'] != base.POLICY:
        raise ValueError('Snapshot or disclosure policy differs from the reviewed baseline')
    old_metrics = {m['id']: m for m in read_json(ROOT / 'scripts/regional-culture-metrics-v1.json')['metrics']}
    extra_config = read_json(ROOT / 'scripts/regional-culture-additions-metrics-v1.json')
    metrics = extra_config['metrics']
    check_source_catalog(metrics)
    old_stats = {(entry['region'], entry['metric']): {v['year']: v for v in entry['values']}
                 for entry in prior_audit['statistics']}
    old_regions = {row['region']: row['stories'] for row in original['regions']}
    # Confirm that this audit really describes the immutable published baseline.
    for record in prior_audit['selected']:
        region, mid = record['region'], record['metric']
        values = [old_stats[region, mid][year] for year in record['years']]
        item = dict(metric=old_metrics[mid], kind=record['kind'], values=values,
                    direction=1 if values[-1]['difference_pp'] > 0 else -1)
        assert base.format_story(region, item) in old_regions[region]
    assert len(prior_audit['selected']) == sum(map(len, old_regions.values())) == 57
    targeted_stats, coverage, provenance, coding = load_targeted_2026(base, args.source_2026, metrics)
    for key in ['submitted_rows', 'included_rows', 'matched_schools', 'region_schools']:
        assert coverage[key] == prior_audit['coverage']['2026'][key], key
    assert provenance['sha256'] == prior_audit['provenance']['2026']['sha256']
    selections = {}
    for region, (mid, kind, years) in REUSED_SELECTIONS.items():
        selections[region] = item_from_audit(base, region, old_metrics[mid], kind, years, old_stats[region, mid])
    gyeonggi_candidates = []
    for metric in metrics:
        value = targeted_stats.get(('경기', metric['id']), {}).get(2026)
        if value and value['eligible'] and abs(value['difference_pp']) >= base.POLICY['current_difference_pp']:
            gyeonggi_candidates.append(item_from_audit(base, '경기', metric, 'new_2026', [2026], {2026: value}))
    if not gyeonggi_candidates:
        raise ValueError('Gyeonggi has no distinct additional item meeting the unchanged disclosure/difference rules')
    def order(item):
        family = item['metric']['family']
        priority = 0 if family in base.PRIMARY_FAMILIES else 1 if family == 'workload' else 2
        return priority, -abs(item['values'][0]['difference_pp']), item['metric']['id']
    selections['경기'] = min(gyeonggi_candidates, key=order)
    rows, selected_audit = [], []
    for region in base.REGIONS:
        item = selections[region]
        assert item['metric']['id'] not in {story['id'] for story in old_regions[region]}
        story = format_addition(base, region, item)
        rows.append(dict(region=region, stories=[story]))
        selected_audit.append(dict(region=region, metric=item['metric']['id'], kind=item['kind'],
            years=[v['year'] for v in item['values']], values=item['values'],
            origin='targeted_2026' if region == '경기' else 'verified_prior_audit', story=story))
    output = dict(schema=1, asOf=SOURCE_AS_OF, regions=rows)
    audit = dict(schema=1, sourceAsOf=SOURCE_AS_OF, analysisDate=ANALYSIS_DATE,
        policy=base.POLICY, sourceAuditSha256=sha256(args.source_audit), baseSha256=sha256(args.base),
        additionalMetricsSha256=sha256(ROOT / 'scripts/regional-culture-additions-metrics-v1.json'),
        originalMetricsSha256=sha256(ROOT / 'scripts/regional-culture-metrics-v1.json'),
        provenance=prior_audit['provenance'], targetedCoverage=coverage, targetedProvenance=provenance,
        targetedCoding=coding,
        targetedStatistics=[dict(region=r, metric=mid, values=list(years.values()))
                            for (r, mid), years in targeted_stats.items()],
        selected=selected_audit)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.audit.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    args.audit.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    assert sha256(args.base) == BASE_DIGEST
    print(json.dumps(dict(regions=len(rows), additions=len(selected_audit), base_preserved=True,
                         gyeonggi_metric=selections['경기']['metric']['id'], output_sha256=sha256(args.output)), ensure_ascii=False))


if __name__ == '__main__':
    main()
