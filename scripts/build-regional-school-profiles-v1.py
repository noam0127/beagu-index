#!/usr/bin/env python3
"""Build regional school-profile stories from verified, existing source files.

Offline only. The participation input contains regional aggregates, never school
records. Public output contains editorial stories only; all numeric working data
remain in the separately supplied private audit path.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from decimal import Decimal
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import re

REGIONS = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']
ROOT = Path(__file__).resolve().parents[1]
POLICY = dict(minimum_schools=10, minimum_official_coverage=0.90,
              extreme_region_count=4, minimum_difference_pp=5,
              participation_minimum_difference_pp=10,
              small_max_students=60, large_min_students=600)
METRICS = [
    ('profile_small_schools_le60',2026,'학생 60명 이하 학교 비중'),
    ('profile_large_schools_ge600',2026,'학생 600명 이상 학교 비중'),
    ('profile_male_teacher_ratio',2026,'학교별 남교원 비율 평균'),
    ('profile_second_grade_teacher_ratio',2026,'학교별 2급 정교사 비율 평균'),
    ('profile_0904_participation_mean',2023,'자료가 확인된 학교별 9·4 참여율 평균'),
]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def integer(value, upper):
    return type(value) is int and 0 <= value <= upper


def load_official(root):
    path = root/'data/public-school-basics-2026-v1.json'
    directory_path = root/'data/public-compare-school-directory-v1.json'
    data = json.loads(path.read_text())
    directory = json.loads(directory_path.read_text())
    expected_columns = ['school_id','student_count','certified_teacher_total','certified_male_count','second_grade_count']
    if data.get('version') != 'schoolinfo-2026-certified-v1' or data.get('source_year') != 2026 or data.get('columns') != expected_columns:
        raise ValueError('Unsupported official data definition')
    directory_regions = {}
    for row in directory['rows']:
        if len(row) != 5 or row[0] in directory_regions:
            raise ValueError('Duplicate or invalid directory identity')
        directory_regions[row[0]] = row[2]
    if directory.get('count') != len(directory_regions):
        raise ValueError('Incomplete directory snapshot')
    populations = Counter(r for r in directory_regions.values() if r in REGIONS)
    rows = defaultdict(list)
    seen = set()
    for row in data['rows']:
        if len(row) != 5:
            raise ValueError('Invalid official row shape')
        sid,students,total,male,second = row
        if not isinstance(sid,str) or not re.fullmatch('[A-Z0-9]{7}',sid) or sid in seen:
            raise ValueError('Invalid or duplicate official identity')
        if not(integer(students,100000) and integer(total,10000) and total>0 and integer(male,total) and integer(second,total)):
            raise ValueError('Invalid count or qualification denominator')
        region = directory_regions.get(sid)
        if region not in REGIONS:
            raise ValueError('Official row outside exact domestic directory')
        seen.add(sid)
        rows[region].append((students,total,male,second))
    if set(rows) != set(REGIONS):
        raise ValueError('Missing official region')
    provenance = dict(official_file=str(path.relative_to(root)),official_sha256=digest(path),
        directory_file=str(directory_path.relative_to(root)),directory_sha256=digest(directory_path),
        directory_generated_at=directory.get('generated_at'),source_year=2026,
        valid_schools=len(seen),domestic_directory_schools=sum(populations.values()),
        missing_schools=sum(populations.values())-len(seen),
        source='학교알리미 2026',qualification_denominator='reported first-grade + second-grade + associate elementary-teacher qualifications')
    return rows,populations,provenance


def load_participation(path):
    data = json.loads(path.read_text())
    if data.get('fact_key')!='september_participation_rate' or data.get('source_year')!=2023 or data.get('survey_year')!=2025 or data.get('review_status')!='APPROVED':
        raise ValueError('Unsupported participation source')
    out = {}
    for row in data['regions']:
        r=row['region'];n=row['valid_schools']
        if r not in REGIONS or r in out or type(n) is not int or n<0:
            raise ValueError('Invalid participation region')
        if not(row['records']==row['schools']==n==row['operating_schools']) or row['missing_values']!=0 or row['zero_values']!=0 or row['hundred_values']!=0:
            raise ValueError('Participation approval scope changed; review required')
        total=Fraction(Decimal(str(row['rate_sum']))) if n else Fraction()
        if n and not 0<total<100*n:
            raise ValueError('Invalid participation rate sum')
        out[r]=(n,total)
    if set(out)!=set(REGIONS):
        raise ValueError('Incomplete participation region set')
    return out,dict(source='public.beagu_school_report_official_facts',source_year=2023,survey_year=2025,
        fact_key='september_participation_rate',review_status='APPROVED',retrieved_at=data['retrieved_at'],
        aggregate_sha256=digest(path),valid_schools=sum(n for n,s in out.values()),
        selection='Approved records only; zero/100-percent and some small-school records excluded upstream; not all schools or all teachers')


def analyze(rows,populations,participation):
    by_metric={}
    for mid,year,label in METRICS:
        parts={}
        for region in REGIONS:
            school_rows=rows[region]
            if year==2023:
                n,total=participation[region];numerator=None
            else:
                n=len(school_rows)
                if mid=='profile_small_schools_le60':
                    numerator=sum(students<=POLICY['small_max_students'] for students,t,m,s in school_rows)
                    total=Fraction(numerator*100)
                elif mid=='profile_large_schools_ge600':
                    numerator=sum(students>=POLICY['large_min_students'] for students,t,m,s in school_rows)
                    total=Fraction(numerator*100)
                else:
                    index=2 if mid=='profile_male_teacher_ratio' else 3
                    numerator=None
                    total=sum((Fraction(row[index]*100,row[1]) for row in school_rows),Fraction())
            coverage=Fraction(n,populations[region])
            parts[region]=dict(n=n,total=total,numerator=numerator,coverage=coverage)
        total_n=sum(p['n'] for p in parts.values())
        total_sum=sum((p['total'] for p in parts.values()),Fraction())
        eligible_regions=[r for r,p in parts.items() if p['n']>=POLICY['minimum_schools'] and
            (year==2023 or p['coverage']>=Fraction(Decimal(str(POLICY['minimum_official_coverage'])))) and total_n-p['n']>=POLICY['minimum_schools']]
        eligible_means=[parts[r]['total']/parts[r]['n'] for r in eligible_regions]
        stats={}
        threshold=POLICY['participation_minimum_difference_pp'] if year==2023 else POLICY['minimum_difference_pp']
        for region,p in parts.items():
            avg=p['total']/p['n'] if p['n'] else None
            rest_n=total_n-p['n'];rest=(total_sum-p['total'])/rest_n if rest_n else None
            gap=avg-rest if avg is not None and rest is not None else None
            eligible=region in eligible_regions
            # Competition ranks include exact ties at an extreme-band boundary.
            high_rank=1+sum(value>avg for value in eligible_means) if eligible else None
            low_rank=1+sum(value<avg for value in eligible_means) if eligible else None
            selected=eligible and ((high_rank<=POLICY['extreme_region_count'] and gap>=threshold) or
                (low_rank<=POLICY['extreme_region_count'] and gap<=-threshold))
            stats[region]=dict(year=year,label=label,percentage=float(avg) if avg is not None else None,
                comparison_percentage=float(rest) if rest is not None else None,difference_pp=float(gap) if gap is not None else None,
                schools=p['n'],comparison_schools=rest_n,condition_schools=p['numerator'],
                comparison_condition_schools=(sum(x['numerator'] for x in parts.values())-p['numerator']) if p['numerator'] is not None else None,
                directory_schools=populations[region],directory_reference_coverage=float(p['coverage']),
                eligible=eligible,eligible_regions=len(eligible_regions),high_rank=high_rank,low_rank=low_rank,
                difference_threshold_pp=threshold,selected=bool(selected),
                reason='selected' if selected else 'insufficient_coverage_or_schools' if not eligible else 'outside_extreme_band_or_difference_below_threshold')
        by_metric[mid]=stats
    return by_metric


def story(region,mid,s):
    year=s['year'];high=s['difference_pp']>0;direction='높' if high else '낮'
    current=f'{s["percentage"]:.1f}%';rest=f'{s["comparison_percentage"]:.1f}%';delta=f'{abs(s["difference_pp"]):.1f}%p'
    if mid in ['profile_small_schools_le60','profile_large_schools_ge600']:
        band='60명 이하' if mid=='profile_small_schools_le60' else '600명 이상'
        title=f'학생 {band} 학교가 상대적으로 '+('많아요' if high else '적어요')
        text=(f'2026년 학생 수가 확인된 {s["schools"]:,}개교 중 {s["condition_schools"]:,}개교({current})가 학생 {band}예요. '
              f'다른 지역의 해당 학교 비중 {rest}보다 {delta} {direction}아요. 학교 규모를 살피기 위한 분석용 구간이에요.')
    elif mid=='profile_male_teacher_ratio':
        title=f'남교원 비중이 상대적으로 {direction}아요'
        text=(f'2026년 남교원 비율을 학교마다 같은 비중으로 평균하면 {current}로, 다른 지역 학교평균 {rest}보다 {delta} {direction}아요. '
              '분모는 공시된 초등 정교사1급·2급·준교사 인원 합계이며, 지역 교원을 모두 합친 성비와는 달라요.')
    elif mid=='profile_second_grade_teacher_ratio':
        title=f'학교별 2급 정교사 비율 평균이 {direction}아요'
        text=(f'2026년 2급 정교사 비율을 학교마다 같은 비중으로 평균하면 {current}로, 다른 지역 학교평균 {rest}보다 {delta} {direction}아요. '
              '분모는 공시된 초등 정교사1급·2급·준교사 인원 합계예요. 자격 구분을 나타내며 신규·저연차 교사의 비율과 같지는 않아요.')
    else:
        title=f'자료가 확인된 학교의 9·4 참여율 평균이 {direction}아요'
        text=(f'2023년 9·4 참여율이 확인된 {s["schools"]:,}개교의 학교별 비율 평균은 {current}로, 다른 지역의 확인된 학교평균 {rest}보다 {delta} {direction}아요. '
              '0%·100% 및 일부 소규모 학교가 제외된 승인자료로, 지역 전체 교원의 참여율을 뜻하지 않아요.')
    evidence=(f'{year} {region} {current} · 다른 지역 {rest} · {year}년 유효 학교: {region} {s["schools"]:,}개교 · 다른 지역 {s["comparison_schools"]:,}개교')
    result=dict(id=mid,kind='school_profile',title=title,text=text,evidence=evidence,years=[year])
    if len(title)>100 or len(text)>600 or len(evidence)>800:
        raise ValueError('Public story length exceeded')
    return result


def report_text(result,audit):
    lines=['# 시도별 학교 규모·교원 구성·9·4 참고 기록', '',f'확인 시각: {result["asOf"]}', '',
      '## 자료와 분석 단위','',
      '- 2026 학교알리미 공개 기본정보 6,277개교를 국내 학교명부 6,335개교와 불변 학교 ID로 정확하게 연결했다. 명부 대비 99.1%이며, 자료 없는 58개교를 0으로 채우지 않았다.',
      '- 학교 규모는 학생 60명 이하와 600명 이상이라는 분석용 구간이다. 법령·교육청의 공식 소규모·대규모 분류가 아니다. 현재 전체 분포의 제1사분위수는 51명, 제3사분위수는 527명이다.',
      '- 규모 비중의 분모는 학생 수가 확인된 학교 수이고, 분자는 해당 구간에 속한 학교 수다.',
      '- 남교원 및 2급 정교사 비율의 분모는 공시된 초등 정교사1급·2급·준교사 인원 합계다. 학교별 비율의 산술평균을 계산했고, 지역의 모든 교원 인원을 합친 비율로 바꾸지 않았다. 2급 자격은 신규·저연차와 같은 개념이 아니다.',
      '- 9·4 자료는 source_year=2023, survey_year=2025인 승인 학교별 비율의 지역 집계다. 승인자료 878개교만 포함하며 0%·100%와 일부 소규모 학교가 상위 과정에서 제외되어 있다. 미관측 학교를 미참여로 처리하지 않았고 전체 교원의 총참여율을 계산하지 않았다.',
      '- 9·4의 현 학교명부 대비 자료확인 비중은 범위 참고값이다. 2023년 전체 학교 모집단에 대한 표집률이 아니다. 학교별 보호자료와 기존 Lv.2 접근권한은 변경하지 않았다.', '',
      '## 탐색적 편집 기준','',
      '- 각 지표에서 비교 가능한 지역의 상위 4개 또는 하위 4개 범위에 속하고, 나머지 16개 지역 학교를 합친 비교값과 차이가 5%p 이상인 경우를 모두 채택한다. 9·4는 10%p 이상을 적용한다.',
      '- 각 지역과 나머지 지역 모두 유효 학교가 10개교 이상이어야 한다. 2026 공시자료는 지역 명부 대비 자료확인 비중 90% 이상도 필요하다.',
      '- 상·하위 범위는 기준을 충족한 지역에서 계산하며, 정확한 동률은 경계에 함께 포함한다. 최소 학교 수를 충족하지 못한 9·4 지역은 순위와 공개 수치 비교에서 제외한다.',
      '- 이는 효과크기와 분포 위치를 함께 이용한 탐색적 설명 선정이다. 유의성 검정, 원인 추정, 지역 전체 교원의 특성 판정이 아니다. 남·여교원 비중은 동일 지표에서 하나의 특징만 만든다.', '',
      '## 지역별 자료 확인과 채택 개수','',
      '| 지역 | 2026 유효/명부 학교 | 자료 확인 비중 | 9·4 승인 학교 | 현재 명부 대비 9·4 자료 확인 | 추가 특징 |',
      '|---|---:|---:|---:|---:|---:|']
    for entry in result['regions']:
        region=entry['region'];s=audit['statistics']['profile_small_schools_le60'][region];p=audit['statistics']['profile_0904_participation_mean'][region]
        lines.append(f'| {region} | {s["schools"]:,}/{s["directory_schools"]:,} | {s["directory_reference_coverage"]*100:.1f}% | {p["schools"]:,} | {p["directory_reference_coverage"]*100:.1f}% | {len(entry["profileStories"])} |')
    lines+=['','## 추가한 지역 특징','']
    for entry in result['regions']:
        lines += [f'### {entry["region"]}','']
        if not entry['profileStories']:
            lines+=['이번 다섯 지표에서는 편집 기준을 동시에 충족한 특징이 없다. 기존 교직문화 특징은 그대로 유지한다.','']
        for s in entry['profileStories']:
            lines += [f'**{s["title"]}**', '', s['text'], '', s['evidence'], '']
    lines+=['## 출처와 재현','',
      '- 공개 공시자료: `data/public-school-basics-2026-v1.json` 및 `data/public-compare-school-directory-v1.json`.',
      '- 공시 분모 정의: `docs/v11118-static-school-basics.md`, `js/public-school-basics-2026-v1.js`.',
      '- 9·4 원천 정의: `docs/lv1-official-school-comparisons-20261117.md`; 운영 DB 승인된 `public.beagu_school_report_official_facts`의 `september_participation_rate`를 SQL에서 시도별로만 집계했다.',
      '- 재현 스크립트: `scripts/build-regional-school-profiles-v1.py`. 외부 네트워크나 DB 변경 없이 공개 공시파일과 비공개 지역집계 입력을 읽는다.',
      '- 학교 ID·학교명·개별 학교 참여율은 생성한 공개 JSON과 이 보고서에 포함하지 않는다. 10개교 미만 지역의 9·4 평균도 이 보고서에 공개하지 않는다.',
      f'- 공시파일 SHA-256: `{audit["official_provenance"]["official_sha256"]}`.',
      f'- 명부 SHA-256: `{audit["official_provenance"]["directory_sha256"]}`.',
      f'- 9·4 비공개 집계 입력 SHA-256: `{audit["participation_provenance"]["aggregate_sha256"]}`.',
      f'- 9·4 조회 시각: `{audit["participation_provenance"]["retrieved_at"]}`.','']
    return '\n'.join(lines)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo-root',type=Path,default=ROOT)
    parser.add_argument('--participation-aggregate',type=Path,required=True)
    parser.add_argument('--as-of',required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--audit-output',type=Path,required=True)
    parser.add_argument('--report-output',type=Path)
    args=parser.parse_args();root=args.repo_root.resolve()
    if args.audit_output.resolve().is_relative_to(root):
        raise ValueError('Numeric audit must stay outside the public repository')
    rows,populations,provenance=load_official(root)
    participation,participation_provenance=load_participation(args.participation_aggregate)
    statistics=analyze(rows,populations,participation)
    note=('학교 규모·교원 구성은 2026 학교알리미 자료이며, 국내 명부 6,335개교 중 자료가 확인된 6,277개교를 비교했어요. '
          '학생 60명 이하·600명 이상은 분석용 구간이에요. 교원 구성은 학교별 비율의 평균이며 공시된 초등 정교사1급·2급·준교사를 기준으로 해요. '
          '2023년 9·4는 0%·100%와 일부 소규모 학교가 제외된 승인자료 878개교의 학교평균으로, 전체 교원 참여율이 아니에요. '
          '상·하위 범위와 차이 크기를 함께 본 탐색적 설명이며, 자료 없음은 0을 뜻하지 않아요.')
    if len(note)>600:raise ValueError('Profile note too long')
    result=dict(asOf=args.as_of,note=note,regions=[])
    for region in REGIONS:
        result['regions'].append(dict(region=region,profileStories=[story(region,mid,statistics[mid][region]) for mid,year,label in METRICS if statistics[mid][region]['selected']]))
    audit=dict(schema='beagu-regional-school-profile-audit-v1',as_of=args.as_of,policy=POLICY,
        official_provenance=provenance,participation_provenance=participation_provenance,statistics=statistics,
        region_story_counts={r['region']:len(r['profileStories']) for r in result['regions']},
        story_count=sum(len(r['profileStories']) for r in result['regions']))
    for path,data in [(args.output,result),(args.audit_output,audit)]:
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    args.audit_output.chmod(0o600)
    if args.report_output:
        args.report_output.parent.mkdir(parents=True,exist_ok=True)
        args.report_output.write_text(report_text(result,audit))
    print(json.dumps(dict(story_count=audit['story_count'],region_story_counts=audit['region_story_counts'],
        official_schools=provenance['valid_schools'],official_missing=provenance['missing_schools'],
        participation_schools=participation_provenance['valid_schools'],output=str(args.output)),ensure_ascii=False))


if __name__=='__main__':
    main()
