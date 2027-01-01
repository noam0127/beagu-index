import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const lv0=readFileSync('search.html','utf8');
const lv1=readFileSync('search-lv1.html','utf8');
const lv1Script=readFileSync('js/level-search.js','utf8');
const server=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8');

// v2.02.45(석담님 2027-01-01 22:50 지시) 3단계 열람 규칙:
//   · 비회원/Lv.0 공개 정렬 = 주소·학교명·좋아요 수 3종. 승진 가산점 정렬은 Lv.2부터라 비회원 화면에는 옵션 자체가 없다.
//   · Lv.1(search-lv1) 정렬 메뉴는 SORT_GROUPS 의 최소 레벨로 만들고, 승진 가산점(2)·0904 참여율(2)·공동주택 공시가격(2)은 Lv.2 잠금.
const publicUsable=[['address','주소'],['school_name','학교명'],['like_count','좋아요 수']];
const lv0Locked=[
  ['beagu_percentile_2026','2026 배구지수'],
  ['beagu_percentile_mean','2023~2025 평균 배구지수'],
  ['student_count','학생수'],
  ['junior_teacher_ratio','2정교사비'],
  ['male_teacher_ratio','남교사비'],
  ['september_participation_rate','0904 참여율 (Lv.2)'],
  ['game_points','게임포인트'],
  ['view_count','조회수'],
  ['housing_price_won','공동주택 평균 공시가격']
];
const publicSelect=lv0.match(/<select id="publicSort"[^>]*>([\s\S]*?)<\/select>/);
const tierSelect=lv1.match(/<select id="regionSort"[^>]*>([\s\S]*?)<\/select>/);
assert.ok(publicSelect,'Lv.0 public sort control should remain in region search');
assert.ok(tierSelect,'Lv.1 sort control must remain available after authorization');
const publicOptions=[...publicSelect[1].matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)]
  .map(m=>({value:m[1],attrs:m[2],label:m[3]}));
const tierOptions=[...tierSelect[1].matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)]
  .map(m=>({value:m[1],attrs:m[2],label:m[3]}));
assert.equal(publicOptions.length,12,'Three public sorts plus nine locked sorts');
assert.ok(!publicOptions.some(x=>x.value==='promotion_designation'),'Lv.0 shows no 승진 가산점 sort option (Lv.2 from)');
assert.deepEqual(publicOptions.slice(0,3).map(x=>[x.value,x.label]),publicUsable);
assert.ok(publicOptions.slice(0,3).every(x=>!/\bdisabled\b/.test(x.attrs)),
  'Address, school name and like count remain selectable by Lv.0');
assert.deepEqual(publicOptions.slice(3).map(x=>[x.value,x.label]),
  lv0Locked.map(([value,label])=>[value,'🔒 '+label]));
assert.ok(publicOptions.slice(3).every(x=>/\bdisabled\b/.test(x.attrs)),
  'Every restricted sort must be a genuinely disabled native option');
assert.ok(tierOptions.some(x=>x.value==='promotion_designation'),'search-lv1 retains the 승진 가산점 sort (Lv.2 locked in menu)');
assert.deepEqual(tierOptions.filter(x=>/\bdisabled\b/.test(x.attrs)).map(x=>x.value).sort(),['housing_price_won','september_participation_rate'].sort(),
  'static Lv.1 menu locks only the two Lv.2 sorts inline; 승진 가산점 is locked by SORT_GROUPS min 2');
assert.match(publicSelect[0],/aria-describedby="publicSortLevelHelp"/);
assert.match(lv0,/<optgroup label="🔒 LV\.1 정렬">/);
assert.match(lv0,/<optgroup label="🔒 LV\.2 정렬">/);
assert.match(lv0,/id="publicSortLevelHelp"[^>]*>[\s\S]*?Lv\.1 정렬 7종 · Lv\.2 정렬 3종 추가 · 승진 가산점은 Lv\.2부터 공개 <a href="search-lv1\.html"[^>]*>레벨업 →<\/a>/);
assert.match(lv0,/<select id="publicSort"[^>]*>/);
assert.match(lv0,/const sortColumn=sortKey\.startsWith\('address'\)\?'address':'school_name'/,
  'Lv.0 continues querying public data with public-only sort columns');
assert.match(lv0,/\.from\('schools'\)/,
  'Lv.0 never sends protected sorting to the Lv.1 authenticated backend');
assert.doesNotMatch(lv0,/promotionDesignation2026/,'Lv.0 화면은 승진 가산점 지정 목록을 읽지 않는다');
assert.match(lv1Script,/const SORTS=new Set\(SORT_GROUPS\.flatMap/);
assert.match(lv1Script,/\["like_count","좋아요 수",0\]/,'like count stays a Lv.0 sort');
assert.match(lv1Script,/\["promotion_designation","승진 가산점",2\]/,'v2.02.45: 승진 가산점 정렬은 Lv.2부터');
assert.match(lv1Script,/promotion_designation:2/);
assert.doesNotMatch(lv1Script,/promotion_designation:[01]/);
assert.match(server,/ACCESS_DENIED/);
console.log('PASS: Lv.0 mirrors the Lv.1 sort set with three public sorts and nine disabled locks (승진 가산점 정렬 Lv.2 잠금)');
