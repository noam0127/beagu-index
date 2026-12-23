import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const lv0=readFileSync('search.html','utf8');
const lv1=readFileSync('search-lv1.html','utf8');
const lv1Script=readFileSync('js/level-search.js','utf8');
const server=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8');

// Current sort contract (2026-12-23 recheck): like_count is a Lv.0 public sort
// (level-search SORT_GROUPS min level 0, search.html sorts by it directly), so
// Lv.0 lists the three usable sorts first and then the locked groups, while
// Lv.1 groups by category and like_count sits last in 이용자 반응. The two
// pages therefore share the same option set but not the identical order; the
// old expectation of identical order (and of six locked sorts) predates the
// public like sort and the 2026/mean/game-points additions.
const publicUsable=[['address','주소'],['school_name','학교명'],['like_count','좋아요 수']];
const lv0Locked=[
  ['beagu_percentile_2026','2026 배구지수'],
  ['beagu_percentile_mean','2023~2025 평균 배구지수'],
  ['student_count','학생수'],
  ['junior_teacher_ratio','2정교사비'],
  ['male_teacher_ratio','남교사비'],
  ['september_participation_rate','0904 참여율 (Lv.2)'],
  ['promotion_designation','승진 가산점 (Lv.2)'],
  ['game_points','게임포인트'],
  ['view_count','조회수'],
  ['housing_price_won','공동주택 평균 공시가격']
];
const lv1Locked=['september_participation_rate','promotion_designation','housing_price_won'];
const publicSelect=lv0.match(/<select id="publicSort"[^>]*>([\s\S]*?)<\/select>/);
const tierSelect=lv1.match(/<select id="regionSort"[^>]*>([\s\S]*?)<\/select>/);
assert.ok(publicSelect,'Lv.0 public sort control should remain in region search');
assert.ok(tierSelect,'Lv.1 sort control must remain available after authorization');
const publicOptions=[...publicSelect[1].matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)]
  .map(m=>({value:m[1],attrs:m[2],label:m[3]}));
const tierOptions=[...tierSelect[1].matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)]
  .map(m=>({value:m[1],attrs:m[2],label:m[3]}));
assert.deepEqual(publicOptions.map(x=>x.value).sort(),tierOptions.map(x=>x.value).sort(),
  'Lv.0 shows the same sort set as Lv.1');
assert.equal(publicOptions.length,13,'Three public sorts plus ten locked sorts');
assert.deepEqual(publicOptions.slice(0,3).map(x=>[x.value,x.label]),publicUsable);
assert.ok(publicOptions.slice(0,3).every(x=>!/\bdisabled\b/.test(x.attrs)),
  'Address, school name and like count remain selectable by Lv.0');
assert.deepEqual(publicOptions.slice(3).map(x=>[x.value,x.label]),
  lv0Locked.map(([value,label])=>[value,'🔒 '+label]));
assert.ok(publicOptions.slice(3).every(x=>/\bdisabled\b/.test(x.attrs)),
  'Every restricted sort must be a genuinely disabled native option');
assert.deepEqual(tierOptions.filter(x=>/\bdisabled\b/.test(x.attrs)).map(x=>x.value),lv1Locked,
  'Lv.1 locks only the three Lv.2 sorts');
assert.match(publicSelect[0],/aria-describedby="publicSortLevelHelp"/);
assert.match(lv0,/<optgroup label="🔒 LV\.1 정렬">/);
assert.match(lv0,/<optgroup label="🔒 LV\.2 정렬">/);
assert.match(lv0,/id="publicSortLevelHelp"[^>]*>[\s\S]*?Lv\.1 정렬 7종 · Lv\.2 정렬 3종 추가 <a href="search-lv1\.html"[^>]*>레벨업 →<\/a>/);
assert.match(lv0,/<select id="publicSort"[^>]*>/);
assert.match(lv0,/const sortColumn=sortKey\.startsWith\('address'\)\?'address':'school_name'/,
  'Lv.0 continues querying public data with public-only sort columns');
assert.match(lv0,/\.from\('schools'\)/,
  'Lv.0 never sends protected sorting to the Lv.1 authenticated backend');
assert.match(lv1Script,/const SORTS=new Set\(SORT_GROUPS\.flatMap/);
assert.match(lv1Script,/\["like_count","좋아요 수",0\]/,'like count stays a Lv.0 sort');
assert.match(server,/ACCESS_DENIED/);
console.log('PASS: Lv.0 mirrors the Lv.1 sort set with three public sorts and ten disabled locks');
