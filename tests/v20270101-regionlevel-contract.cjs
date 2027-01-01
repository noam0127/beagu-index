'use strict';
/*
 * v20270101(2027-01-01 로컬 후보) 지역찾기(region-finder.html) 카드 레벨 반영 계약
 *  - 증상: 헤더 배지가 Lv.2여도 카드가 Lv.0(잠금)으로 그려졌다.
 *  - 원인: renderSchools 의 createCard 가 level:0 하드코딩, renderPercentiles 가 locked:true·viewerTier:0 고정.
 *  - 수정: viewerTier(서버 verify 응답) 로 카드를 그리고, Lv.1 이상만 beagu-level-api percentiles(세션)로
 *          승인된 2026 백분위·Lv.2 공시가격·0904 참여율을 받는다. Lv.0·비회원 경로는 그대로다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const KEY = '20270101-regionlevel1';
const html = read('region-finder.html');

// ── 1. 카드 레벨 연동 ─────────────────────────────────────────────────────────
check('1 카드 레벨: createCard 가 viewerTier 사용', html.includes("BeaguSchoolSearchCard.createCard(school,{\n        level:viewerTier,"));
check('1 카드 레벨: createCard 에 level:0 하드코딩 없음', !/createCard\(school,\{\s*level:0/.test(html));
check('1 카드 레벨: Lv.1·Lv.2 카드도 같은 학교 상세 링크(directDetail)', html.includes("        directDetail:true,\n        percentile:renderPercentiles(school),"));
check('1 카드 레벨: 정렬 첫 줄(2026 배구지수)도 현재 레벨 자료로 동기화', html.includes('function sync2026SortPrimary(card,current,tier)') && html.includes('sync2026SortPrimary(card,current2026.get(String(school.school_id)),viewerTier)'));
check('1 카드 레벨: 레벨별 백분위 패널(authorized=!locked)', html.includes('locked:false,viewerTier') && html.includes("status2026:current?.status || 'loading'"));

// ── 2. 승인 자료 호출(level-search와 같은 형식) ────────────────────────────────
check('2 승인 API: action percentiles · X-Beagu-Session', html.includes("action:'percentiles',schoolIds:ids,viewLevel:tier") && html.includes("'X-Beagu-Session':session"));
check('2 승인 API: Lv.2 전용 공시가격·0904 참여율 요청 옵션', html.includes("if(tier===2){payload.housingSchoolIds=ids.slice();payload.includeSeptemberParticipation2023=true;}"));
check('2 승인 API: 2026 값은 currentResult(서버 승인 상태)로만 채운다', html.includes('BeaguSchoolSearchCard.currentResult(result,id,tier)'));
check('2 승인 API: 공시가격·0904 참여율은 Lv.2 카드에만 반영', html.includes('function paintLevelExtras(card)') && html.includes("if(!card||viewerTier!==2||Number(card.dataset.accessLevel)!==2)return;"));
check('2 승인 API: Lv.1 이상 공개 기본정보 뒤에 승진가산점·0904·공시가격 칸 재부착', html.includes('BeaguSchoolSearchCard.prependSchoolContext(facts,{},level)'));
check('2 승인 API: honor authorizedCards(공개 연도·Lv.2 2026)', html.includes('window.BeaguHonorUI?.authorizedCards('));
check('2 승인 API: Lv.2 MBTI 는 school-mbti 모듈로', html.includes('window.BeaguSchoolMBTI.decorateCards(results,session)'));
check('2 승인 API: Lv.1 이상 승진가산점 확정 추가 자료(promotion_extended)', html.includes('function loadPromotionExtended()') && html.includes('helper.load(session)'));
check('2 승인 API: html 에 확정 추가 자료 스크립트', html.includes('js/promotion-designation-extended-v1.js?v=' + KEY));
check('2 승인 API: html 에 MBTI 스크립트·칩 CSS', ['styles/mbti-chip.css?v=13106', 'js/mbti-catalog.js?v=12307-r81', 'js/mbti-chip.js?v=13104-r3', 'js/mbti-registered-transport-v12307.js?v=13104-r3', 'js/school-mbti-v1.js?v=' + KEY].every(s => html.includes(s)));

// ── 3. 늦은 도착·레벨 변경·로그아웃 재잠금 ──────────────────────────────────────
check('3 레벨 변경: beagu:level-state-updated 가 applyViewerLevel 로 결과 재렌더', html.includes("window.addEventListener('beagu:level-state-updated'") && html.includes('function applyViewerLevel(level)') && html.includes('if(hasActiveResultsQuery())void loadSchools(true)'));
check('3 레벨 변경: 확인 중·확인 불가(error)도 Lv.0 으로 되돌림', html.includes("if(detail.status==='checking'||detail.status==='error'||level===null||level===undefined){"));
check('3 로그아웃: participation-logged-out 이 resetLevelView 후 재검색', /window\.addEventListener\('beagu:participation-logged-out',\(\)=>\{\s*if\(viewerTier===0\)return;\s*resetLevelView\(\);/.test(html));
check('3 재잠금: level-state-change 때 보호 값 즉시 거둠(clearProtectedExtras)', html.includes("window.addEventListener('beagu:level-state-change',()=>{") && html.includes('function clearProtectedExtras()'));
check('3 재잠금: storage 이벤트(레벨 세션 키) 처리', html.includes("window.addEventListener('storage',event=>{") && html.includes('LEVEL_SESSION_KEYS.includes(event.key)'));
check('3 세션 거부(401/403): lockProtectedView 로 Lv.0 복귀·재확인 요청', html.includes('function lockProtectedView(session,tier)') && html.includes('if(response.status===401||response.status===403||result?.error===\'ACCESS_DENIED\'||result?.error===\'LEVEL2_REQUIRED\'){'));
check('3 거부 세션 반복 방지: 같은 토큰·같은 등급 재승격 금지(30초)', html.includes('levelDenied.token===token&&Date.now()-levelDenied.at<30000') && html.includes('if(level===levelDenied.tier){'));
check('3 조회 실패(비 401/403): 레벨 유지하고 「조회 실패」 표시', html.includes('function markLevelDataFailed(list,tier)') && html.includes("housingFact.textContent='조회 실패'") && html.includes("label='조회 실패'"));

// ── 4. Lv.0·비회원 회귀 금지 ───────────────────────────────────────────────────
check('4 Lv.0: 승인 API 를 부르지 않는다(tier<1 조기 반환)', html.includes('if(tier<1||!Array.isArray(list)||!list.length)return;'));
check('4 Lv.0: 기존 잠금 패널 그대로(locked:true,viewerTier:0)', /if\(viewerTier<1\)\{[\s\S]*?locked:true,viewerTier:0/.test(html));
check('4 Lv.0: 보조 자료 준비 뒤 기존과 같은 전체 재렌더', html.includes('if(viewerTier===0)renderSchools(list,count||0);'));
check('4 Lv.0: 60초 공개 갱신은 Lv.1 이상에서 동작하지 않음', html.includes("if(viewerTier>0||refreshing2026||document.visibilityState!=='visible'||!visibleSchools.length)return;"));
check('4 Lv.0: 승인 API(ranked_schools) 레벨 정렬 거부·복귀 로직 유지', html.includes('denied.levelDenied=true') && html.includes("window.dispatchEvent(new Event('beagu:level-state-change'))"));
check('4 다른 페이지 무변경: search.html 은 공개 레벨 그대로', /createCard\(school,\{\s*level:0,/.test(read('search.html')));

console.log('PASS v20270101 region-finder 카드 레벨 반영 계약 — ' + passed + ' assertions');
