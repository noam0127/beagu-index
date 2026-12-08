#!/usr/bin/env python3
"""Combine reviewed regional aggregates without changing the published 57 stories.

Inputs contain regional aggregates only. Raw school/response data is handled by
the separate builders and must stay outside the public repository.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

BASE_DIGEST = '5a00f03b902cb8c01a1bb70f4f9dc917de2376ef6f934bb0243da7a02806a24f'
REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
STORY_KEYS = {'id', 'kind', 'title', 'text', 'evidence', 'years'}


def read(path: Path) -> dict:
    return json.loads(path.read_text(encoding='utf-8'))


def index_regions(document: dict) -> dict:
    rows = document['regions']
    if [row['region'] for row in rows] != REGIONS:
        raise ValueError('Every input must contain all 17 regions in the reviewed order')
    return {row['region']: row for row in rows}


def combine(base_path: Path, profiles: dict, additions: dict) -> dict:
    if hashlib.sha256(base_path.read_bytes()).hexdigest() != BASE_DIGEST:
        raise ValueError('The original, reviewed 57-story snapshot is required')
    base = read(base_path)
    original = index_regions(base)
    profile_rows = index_regions(profiles)
    extra_rows = index_regions(additions)
    if additions['asOf'] != base['asOf']:
        raise ValueError('Culture additions must use the same original source snapshot')
    result = {
        'schema': 2,
        'asOf': base['asOf'],
        'scope': 'regional_public_stories_v2',
        'note': base['note'],
        'profileAsOf': profiles['asOf'],
        'profileNote': profiles['note'],
        'regions': [],
    }
    for region in REGIONS:
        old = original[region]
        extra = extra_rows[region]['stories']
        profile = profile_rows[region]['profileStories']
        if len(extra) != 1:
            raise ValueError(region + ': exactly one separately reviewed culture addition is required')
        if len(profile) > 8:
            raise ValueError(region + ': unexpected number of profile highlights')
        stories = old['stories'] + extra
        all_stories = profile + stories
        if len({item['id'] for item in all_stories}) != len(all_stories):
            raise ValueError(region + ': duplicate topic ID')
        if any(set(item) != STORY_KEYS for item in all_stories):
            raise ValueError(region + ': only approved public story fields are allowed')
        if any(item['kind'] != 'school_profile' for item in profile):
            raise ValueError(region + ': invalid profile category')
        row = {'region': region, 'profileStories': profile, 'stories': stories}
        if 'note' in old:
            row['note'] = old['note'].replace('이전 연도에 반복해서 나타난 특징부터', '이전 연도에서 확인한 특징부터')
        result['regions'].append(row)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', required=True, type=Path)
    parser.add_argument('--profiles', required=True, type=Path)
    parser.add_argument('--additions', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    result = combine(args.base, read(args.profiles), read(args.additions))
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({
        'regions': len(result['regions']),
        'culture_stories': sum(len(row['stories']) for row in result['regions']),
        'profile_stories': sum(len(row['profileStories']) for row in result['regions']),
        'preserved_stories': 57,
        'sha256': hashlib.sha256(args.output.read_bytes()).hexdigest(),
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
