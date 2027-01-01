// v2.02.33d 로컬 배치 35차 계약 테스트 — web_feedback #123~#132 (로컬 수정·자정 통합 배포 대기)
'use strict';
const fs = require('fs'), path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; } else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 300) : '')); } };
const KEY = '20261228-v202233d';

const widget = read('js/beagu-bolly-widget-v1.js');
const toss = read('js/beagu-bolly-toss-v1.js');
const rows = read('js/beagu-home-topic-rows-v1.js');
const ui = read('js/personal-discovery-ui-v1.js');
const honor = read('js/beagu-honor-explorer-v1.js');
const regionHonor = read('js/beagu-region-honor-v1.js');
const honorCss = read('styles/beagu-honor-explorer-v1.css');
const regionHonorCss = read('styles/beagu-region-honor-v1.css');
const regionFeed = read('js/region-personal-feed-v1.js');
const levelSearch = read('js/level-search.js');
const report = read('school-report.html');
const history = read('js/beagu-history-participation-v12802.js');
const research = read('js/beagu-research-stories-v1.js');
const researchCss = read('styles/beagu-research-stories-v1.css');
const home = read('home.html');

// ── #123 인사 문구 ─────────────────────────────────────────────────────────
check('#123 인사 문구 자연스러운 한국어', widget.includes("() => '선생님 곁에서 돕는 비서, 볼리예요!',") && !widget.includes('곁을 돕는'));

// ── #124 순위 행 승진가산점 혼합·꼬리표 제외 ────────────────────────────────
check('#124 순위 행 제외 목록(신규·저연차 포함)', rows.includes("const PROMOTION_RANKED_SKIP=new Set(['school-beagu-high','school-beagu-low','school-male-high','school-male-low','school-second-high','school-second-low','school-likes']);") && rows.includes('PROMOTION_RANKED_SKIP.has(topicId)') && rows.includes('promotionRankedSkip:PROMOTION_RANKED_SKIP'));
check('#124 순위 행 카드 승진가산점 꼬리표 숨김', ui.includes('if(row.hidePromotionTag)return card;') && ui.includes('shelves.promotionRankedSkip?.has?.(id)?{...row,hidePromotionTag:true}:row'));

// ── #125 교감 2명 이상 학교 ────────────────────────────────────────────────
const vpData = JSON.parse(read('data/public-school-vice-principals-2026-v1.json'));
check('#125 데이터: 478개교(2명 470 · 3명 8)', vpData.count === 478 && Object.keys(vpData.schools).length === 478 && Object.values(vpData.schools).filter((n) => n === 3).length === 8 && vpData.visibility.includes('Lv.1'));
const vpClient = read('js/vice-principals-2026-v1.js');
check('#125 클라이언트: 서버 게이트 action·두 세션 키·메모리 전용', vpClient.includes("action:'vice_principals_2026'") && vpClient.includes("MEMBER_KEY='beagu-member-login-session-v2'") && !vpClient.includes('localStorage.setItem') && vpClient.includes("root.BeaguVicePrincipals2026=Object.freeze"));
check('#125 홈 주제 행 school-vice-principals(순서 53 · Lv.1 이상)', rows.includes("id:'school-vice-principals',order:53,title:'교감 2명 이상 학교'") && rows.includes('if(level>=1&&args.vicePrincipals') && ui.includes("root.BeaguVicePrincipals2026.load(t)") && ui.includes("root.addEventListener('beagu:vice-principals'"));
check('#125 home.html 스크립트 추가', home.includes(`js/vice-principals-2026-v1.js?v=${KEY}`));
check('#125 Edge 후보 action', fs.existsSync(path.join(__dirname, '../supabase/functions/_shared/vice-principals-2026-v1.mjs')) && read('supabase/functions/_shared/vice-principals-2026-v1.mjs').includes('export function projectVicePrincipals2026V1(tier)'));
check('#125 Edge 후보 서버 파일', fs.existsSync('/workspace/work/v202228/server/batch35/level-api/index.ts') && fs.readFileSync('/workspace/work/v202228/server/batch35/level-api/index.ts', 'utf8').includes("body.action === 'vice_principals_2026'"));

// ── #126 회원번호 기록·클릭 복사 안내 ───────────────────────────────────────
check('#126 안내 상수 + 동적 말풍선 1줄', widget.includes("const MEMBER_NUMBER_REMINDER = '회원번호를 꼭 기록해 주세요. 제 아래 회원번호를 클릭하면 복사할 수 있어요!';") && widget.includes("() => (points.loaded && String(points.memberNumber || '').trim() ? MEMBER_NUMBER_REMINDER : ''),"));
check('#126 회원번호 표시 문구에 반영(4곳)', (widget.match(/MEMBER_NUMBER_REMINDER/g) || []).length >= 6 && widget.includes('${MEMBER_NUMBER_REMINDER}</div>`') && widget.includes("' + MEMBER_NUMBER_REMINDER;"));

// ── #127 입력 초안 보존 ────────────────────────────────────────────────────
check('#127 초안 저장/복원/전송 시 비움', widget.includes("const DRAFT_KEY = 'beagu-bw-draft-v1';") && widget.includes('writeDraft(askInput.value)') && widget.includes("if (!askInput.value) askInput.value = readDraft();") && widget.includes("writeDraft(askInput.value || state.askText || '');") && widget.includes("writeDraft('');"));

// ── #128 명예의 전당 문장 삭제·토글 상자 ────────────────────────────────────
const honorCode = honor.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
check('#128 긴 문장 삭제(공개 명부 기준·확인 완료·무작위)', !honorCode.includes('(공개 명부 기준)') && !honorCode.includes('공개 조사 참여 및 공식 게임 기록 확인 완료.') && !honorCode.includes('무작위 추출은 순위나 학교 평가가 아닙니다.'));
check('#128 「펼쳐보기」 문장 제거 + 상자형 토글', !/접기|펼쳐보기/.test(honor.match(/summary\.textContent/g) || '') && honor.includes('hex-fold-toggle') && honor.includes('hex-fold-chevron') && honorCss.includes('.hex-fold-toggle{') && honorCss.includes('.hex-fold[open] .hex-fold-chevron{transform:rotate(180deg)}'));
check('#128 지역 명예의 전당 토글도 상자형', regionHonor.includes('region-honor-fold-toggle') && regionHonor.includes('region-honor-fold-chevron') && !regionHonor.includes("' 접기':' 펼쳐보기'") && regionHonorCss.includes('.region-honor-fold-toggle{'));

// ── #129 두 세션 키 읽기 ────────────────────────────────────────────────────
check('#129 personal-discovery-ui 두 키', ui.includes("const MEMBER_SESSION_KEY='beagu-member-login-session-v2';") && ui.includes("localStorage.getItem('beagu-level-session-v1')||localStorage.getItem(MEMBER_SESSION_KEY)||''"));
check('#129 region-personal-feed 두 키', regionFeed.includes("root.localStorage.getItem('beagu-level-session-v1')||root.localStorage.getItem('beagu-member-login-session-v2')||''"));
check('#129 level-search storedToken()', levelSearch.includes("const storedToken = () => { try { return localStorage.getItem(key) || localStorage.getItem(memberKey) || ''; } catch (_) { return ''; } };") && (levelSearch.match(/localStorage\.getItem\(key\)/g) || []).length === 2 && levelSearch.includes("loggedOut('현재 코드가 이 등급에 미달합니다.',localStorage.getItem(key)===verifyingToken)") && (levelSearch.match(/storedToken\(\)/g) || []).length >= 15);
check('#129 school-report 두 키', report.includes("const TIER_SESSION_KEY='beagu-level-session-v1',MEMBER_TIER_KEY='beagu-member-login-session-v2';") && report.includes("localStorage.getItem(TIER_SESSION_KEY)||localStorage.getItem(MEMBER_TIER_KEY)||''"));
check('#129 school-discovery·mbti·likes·home-search 두 키', read('js/school-discovery-v1.js').includes("localStorage.getItem('beagu-level-session-v1')||localStorage.getItem('beagu-member-login-session-v2')||''") && read('js/school-mbti-v1.js').includes("localStorage.getItem(key)||localStorage.getItem('beagu-member-login-session-v2')||''") && read('js/school-likes-v1.js').includes("localStorage.getItem(key)||localStorage.getItem('beagu-member-login-session-v2')||''") && read('js/beagu-home-school-search-v1.js').includes("e.key==='beagu-member-login-session-v2'"));
check('#129 statistics-compare·notice·interest 두 키', read('js/statistics-compare.js').includes("MEMBER_SESSION_KEY='beagu-member-login-session-v2'") && read('js/beagu-home-notice-public-v1.js').includes("localStorage.getItem(\"beagu-member-login-session-v2\")") && read('js/beagu-region-interest-v1.js').includes("localStorage.getItem('beagu-member-login-session-v2')") && read('js/beagu-school-interest-v1.js').includes("localStorage.getItem('beagu-member-login-session-v2')") && read('search.html').includes("memberKey='beagu-member-login-session-v2'"));

// ── #130 지역교육청 정렬 기준 ──────────────────────────────────────────────
check('#130 SCOPED_REMOTE_SORTS 8종 추가(전국과 같은 13종)', regionFeed.includes('const SCOPED_REMOTE_SORTS=[') && regionFeed.includes("['address','주소',1,'',null]") && regionFeed.includes("['housing_price_won','공동주택 평균 공시가격',2,'원',1e15]") && regionFeed.includes("AGGREGATE_SORTS.concat(SCOPED_REMOTE_SORTS)") && regionFeed.includes('SCOPED_REMOTE_SORTS.includes(def)'));
check('#130 BeaguRegionRank 어댑터 + ranked_schools(region·office)', levelSearch.includes('window.BeaguRegionRank=Object.freeze({read:async(region,office,sort,direction,page)=>{') && levelSearch.includes("api('ranked_schools',{searchText:'',region,office:office||'',sort,direction,page})"));
check('#130 game_points 로컬 정렬(readTotals)', regionFeed.includes("def[0]==='game_points'") && regionFeed.includes('root.BeaguSchoolGamePoints.readTotals(all.map(x=>x.id))'));

// ── #131 데스크탑 토스 ─────────────────────────────────────────────────────
check('#131 데스크탑 pointerdown + 키보드 click(detail=0)', toss.includes('el.addEventListener("pointerdown", (event) => {\n          if (event.pointerType === "touch") return;\n          if (event.pointerType === "mouse" && typeof event.button === "number" && event.button !== 0) return;') && toss.includes('if (typeof event.detail === "number" && event.detail > 0) return; // 마우스·펜 포인터 클릭은 pointerdown 이 이미 셌다') && toss.includes('if (nowMs() - lastMouseDownAt < TOSS_TOUCH_CLICK_GUARD_MS) return;'));
check('#131 터치 분기 유지', toss.includes('if (touchMode) {') && toss.includes('event.pointerType === "mouse"') === true);

// ── #132 설문 연도 순서·핵심연구 UI ─────────────────────────────────────────
check('#132 지역별 연도 2023→2025', history.includes('const years=d.years.slice(),buttons=years.map(y=>{') && !history.includes('d.years.slice().reverse()'));
check('#132 핵심 연구 항목 UI 통일(tc-ha-tabs·tc-ha-years)', research.includes("const choices=make('div','tc-ha-tabs tc-rs-choices')") && research.includes("make('div','tc-ha-years tc-rs-years')") && research.includes("make('button','',y+'년')") && !research.includes('attachButtons(yearNav)') && researchCss.includes('.tc-rs-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));'));

// ── 캐시 키 ────────────────────────────────────────────────────────────────
for (const [page, asset] of [['home.html', 'js/beagu-bolly-widget-v1.js?v=20261230-v202238p'], ['statistics.html', 'js/beagu-bolly-widget-v1.js?v=20261230-v202238p'], ['member-card.html', 'js/beagu-bolly-widget-v1.js?v=20261230-v202238p'], ['index.html', 'js/beagu-bolly-toss-v1.js?v=20261231-btfull1'], ['school-qa.html', 'js/beagu-bolly-toss-v1.js?v=20261231-btfull1'], ['survey.html', 'js/beagu-history-participation-v12802.js?v=20261230-v202238p'], ['survey.html', 'js/beagu-research-stories-v1.js?v=20270101-survey5'], ['honor-hall.html', 'js/beagu-honor-explorer-v1.js?v=20270101-honor1'], ['school-report.html', 'js/school-discovery-v1.js'], ['search-lv1.html', 'js/level-search.js?v=20270101-rename38'], ['home.html', 'js/personal-discovery-ui-v1.js?v=20261230-v202238p'], ['home.html', 'js/beagu-home-topic-rows-v1.js?v=20261230-v202238p'], ['statistics.html', 'js/statistics-compare.js?v=20270101-rename38'], ['statistics.html', 'js/beagu-home-notice-public-v1.js?v=20270101-v202244n'], ['member-card.html', 'js/beagu-home-notice-public-v1.js?v=20270101-v202244n'], ['home.html', 'js/beagu-region-honor-v1.js?v=20270101-honor1'], ['search-lv1.html', 'js/school-mbti-v1.js']]) {
  check(`cache ${page} ${asset}`, read(page).includes(asset.includes('?v=') ? asset : `${asset}?v=${KEY}`), asset);
}
const crypto = require('crypto');
const sha12 = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', p))).digest('hex').slice(0, 12);
check('region-personal-feed sha 키(검색 2쪽)', read('search.html').includes('js/region-personal-feed-v1.js?v=' + sha12('js/region-personal-feed-v1.js')) && read('search-lv1.html').includes('js/region-personal-feed-v1.js?v=' + sha12('js/region-personal-feed-v1.js')));
check('toss CSS 키 유지(변경 없음)', read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS: v2.02.33d local batch 35 contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
