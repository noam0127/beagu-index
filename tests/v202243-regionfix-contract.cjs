'use strict';
/*
 * v2.02.43 지역찾기 4건 + 하단 작은 문구 삭제 계약 (2027-01-01 로컬 후보, 배포 없음)
 *  1) 상단 안내문구: 시·도 또는 소속 교육지원청 기준
 *  2) 지도 카드 머리: 「지도를 눌러 고르기」 삭제 → 지금 지도의 보기(전국/경북/경북 · 울릉)
 *  3) 정렬: 서버가 확인한 회원 레벨에 맞춰 LV.1/LV.2 정렬이 실제로 열리고 서버 정렬 파라미터로 전달
 *  4) 「지역 알아보기」 상자 삭제 (학교 평균 상자는 유지)
 *  +) 04:32 추가 지시: 지도 아래 KOSTAT 경계 안내·정렬 도움말 문구 삭제
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const exists = p => fs.existsSync(path.join(root, p));
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const KEY = '20270101-v202243regionfix';
// 2027-01-02 #73796: 지도(경로 줄)만 새 캐시 키로 갱신했다 — discovery·navigator 자산은 기존 KEY 그대로다.
const MAP_KEY = '20270102-redundant1';
const html = read('region-finder.html');
const mapJs = read('js/beagu-region-map-v1.js');
const mapCss = read('styles/beagu-region-map-v1.css');
const discoveryJs = read('js/beagu-region-discovery-v1.js');
const navigatorCss = read('styles/beagu-region-navigator-v1.css');
const tourJs = read('js/beagu-first-visit-tour-v1.js');
const searchHtml = read('search.html');
const searchLv1Html = read('search-lv1.html');

// ── 1. 상단 안내문구 (시·도 또는 소속 교육지원청) ───────────────────────────────
check('1 hero: 시·도 또는 소속 교육지원청 문구', html.includes('<p class="beagu-hero-lead">시·도 또는 소속 교육지원청을 고르면 그 지역 학교를 한눈에 볼 수 있어요.</p>'));
check('1 hero: 옛 문구 없음', !html.includes('시·도를 고르고 교육지원청을 선택하면'));
check('1 meta description: 같은 뜻으로 정리', html.includes('<meta name="description" content="시·도 또는 소속 교육지원청을 골라 지역 학교를 찾아보는 화면">'));
check('1 둘러보기 STEP region: 같은 뜻(1곳만 최소 수정)', tourJs.includes("body:'시·도 또는 소속 교육지원청을 고르면 그 지역 학교를 한눈에 찾아볼 수 있어요.'"));
check('1 둘러보기 STEP region: 옛 문구 없음', !tourJs.includes('시·도를 고르고 교육지원청을 선택하면'));
const stale = ['region-finder.html', 'search.html', 'search-lv1.html', 'js/beagu-first-visit-tour-v1.js', 'home.html', 'index.html', 'guide.html', 'faq.html']
  .filter(p => exists(p) && /시·도를 고르고\s*<?[^<]{0,10}교육지원청을 선택하면/.test(read(p)));
check('1 저장소 안내 문구에 옛 표현이 남지 않음', stale.length === 0, stale);

// ── 2. 지도 카드 머리: 지금 지도의 보기 ─────────────────────────────────────────
check('2 html: 「지도를 눌러 고르기」 삭제', !html.includes('지도를 눌러 고르기') && !html.includes('beagu-region-map-sub'));
check('2 html: 머리에 보기 표시(기본 전국)', /<summary>\s*<span class="beagu-region-map-title" id="beaguRegionMapTitle">지도로 찾기<\/span><span class="beagu-region-map-view" id="beaguRegionMapView">전국<\/span>\s*<\/summary>/.test(html));
check('2 js: 지도 state에서 보기 이름을 파생해 갱신', mapJs.includes("el.view = $('beaguRegionMapView')") || mapJs.includes("view: $('beaguRegionMapView')"));
check('2 js: 전국 → 시도 → 시도 · 지원청', mapJs.includes("if (el.view) el.view.textContent = !sido ? '전국' : (office ? sido.short + ' · ' + office.label : sido.short);"));
check('2 js: updateUI(상태 갱신) 안에서 호출', /function updateUI\(\)[\s\S]*?beaguRegionMapView|function updateUI\(\)[\s\S]*?el\.view\.textContent/.test(mapJs));
check('2 css: 보기 알약 스타일 + 접기 버튼은 오른쪽 끝', mapCss.includes('.beagu-region-map-view {') && /\.beagu-region-map-view \{[^}]*margin-left: auto;[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/.test(mapCss) && /content: '접기';\s*margin-left: 0;/.test(mapCss));
check('2 html: 접기/펼치기 details 유지', /<details id="beaguRegionMapSection" class="beagu-region-map" open\b/.test(html));
check('2 js: 캐시 키·버전', mapJs.includes("version: '" + MAP_KEY + "'") && mapJs.includes("data/region-map-v1.json?v=" + MAP_KEY));
check('2 html: 지도 CSS·JS 캐시 키', html.includes('styles/beagu-region-map-v1.css?v=' + MAP_KEY) && html.includes('js/beagu-region-map-v1.js?v=' + MAP_KEY));
check('2 js: 전국 화면 경로 줄 숨김(#73796)', mapJs.includes('nav.hidden = true; return;') && mapJs.includes('nav.hidden = false;') && mapCss.includes('.beagu-region-map[data-map-mode="national"] .beagu-region-map-toolbar { display: none; }'));

// ── 3. 정렬 레벨별 동작 ─────────────────────────────────────────────────────────
check('3 html: 정렬 옵션 13종 그대로(주소·학교명·승진·좋아요 + LV.1 7 + Lv.2 2 + 0904)', (html.match(/<option value="(address|school_name|promotion_designation|like_count|beagu_percentile_2026|beagu_percentile_mean|student_count|junior_teacher_ratio|male_teacher_ratio|september_participation_rate|game_points|view_count|housing_price_won)"/g) || []).length === 13);
check('3 html: 잠금 항목은 정적으로 disabled 유지(비회원 미리보기)', (html.match(/<option value="[^"]+" disabled>/g) || []).length === 9 && (html.match(/<option value="[^"]+" disabled>🔒 /g) || []).length === 9);
check('3 js: 레벨별 최소 레벨 표 — Lv.1 7종', /beagu_percentile_2026:1,beagu_percentile_mean:1,student_count:1,junior_teacher_ratio:1,male_teacher_ratio:1,game_points:1,view_count:1/.test(html));
check('3 js: 레벨별 최소 레벨 표 — Lv.2 2종', /september_participation_rate:2,housing_price_won:2/.test(html));
check('3 js: 레벨 판정은 서버 verify 이벤트만 사용', html.includes("window.addEventListener('beagu:level-state-updated'") && html.includes('beagu-level-session-v1') && html.includes('beagu-member-login-session-v2') && html.includes("window.addEventListener('beagu:participation-logged-out'"));
check('3 js: 레벨에 맞춰 잠금/해제·라벨 갱신', html.includes('function syncLevelSortOptions()') && html.includes('option.disabled=denied;') && html.includes("option.textContent=(denied?'🔒 ':'')+option.dataset.baseLabel;"));
check('3 js: 서버 정렬 파라미터로 ranked_schools 전달', html.includes("action:'ranked_schools'") && html.includes("'X-Beagu-Session':session") && html.includes("sort:publicSort.value") && html.includes("direction:ascending?'asc':'desc'"));
check('3 js: 레벨 정렬은 레벨 확인 전에는 거부(회귀 방지)', html.includes("if(!session||!sortAllowedForViewer(publicSort.value))") && html.includes("if(mode==='region'&&!sortAllowedForViewer(publicSort.value)){publicSort.value='address'"));
check('3 js: 공개 기본정보 로컬 정렬(학생수·2정교사비·남교사비·게임포인트)', html.includes("const LOCAL_LEVEL_SORTS=new Set(['student_count','junior_teacher_ratio','male_teacher_ratio','game_points']);") && html.includes('BeaguPublicSchoolBasics2026.rank(rows,publicSort.value') && html.includes('BeaguSchoolGamePoints.rank(rows,totals'));
check('3 js: 레벨 강등·만료 시 공개 정렬로 복귀', html.includes('denied.levelDenied=true') && html.includes("window.dispatchEvent(new Event('beagu:level-state-change'))"));
check('3 js: 적용 정렬 문구를 결과 수에 표시', html.includes('resultCount.textContent=sortSummaryText?countText+'));
check('3 (변경 전 사고) 페이지는 더 이상 공개 4종 외 정렬을 무조건 address로 되돌리지 않는다', !html.includes("includes(publicSort.value)){publicSort.value='address'"));

// ── 4. 「지역 알아보기」 상자 삭제 + 하단 문구 삭제 ─────────────────────────────
check('4 js: 「지역 알아보기」 카드 호스트·라벨 삭제', !discoveryJs.includes('beaguRegionDiscovery') && !discoveryJs.includes('beagu-region-discovery-button') && !discoveryJs.includes('선택한 지역 알아보기') && !discoveryJs.includes("' · 지역 알아보기'") && !discoveryJs.includes('beagu-region-discovery-controls') && !discoveryJs.includes('beagu-region-discovery-table'));
check('4 js: 삭제 카드의 계산(거리·유사 지역·분포)도 제거', !/function distance|function similar|function sufficient|function comparable/.test(discoveryJs));
check('4 js: 「학교 평균」 카드는 유지', discoveryJs.includes("quick.id='beaguRegionQuickAverages'") && discoveryJs.includes('학교당 평균 학생 수') && discoveryJs.includes('학교당 평균 교원 수'));
check('4 css: 삭제 카드 전용 스타일시트 제거', !exists('styles/beagu-region-discovery-v1.css'));
check('4 html×3: 삭제 카드 CSS 링크 제거 · 스크립트 캐시 키 갱신', [html, searchHtml, searchLv1Html].every(h => !h.includes('beagu-region-discovery-v1.css') && h.includes('js/beagu-region-discovery-v1.js?v=' + KEY)));
check('4 navigator css: 삭제 카드 규칙 제거 · 캐시 키 갱신', !navigatorCss.includes('beagu-region-discovery') && [html, searchHtml, searchLv1Html].every(h => h.includes('styles/beagu-region-navigator-v1.css?v=' + KEY)));
check('4 search-lv1: metrics-only 데이터 속성 제거', !searchLv1Html.includes('data-region-discovery-only-metrics'));
check('4 다른 곳에 같은 이름의 「지역 알아보기」 상자 없음', !['search.html', 'search-lv1.html', 'home.html', 'statistics.html'].some(p => exists(p) && read(p).includes('지역 알아보기')));

// ── + 04:32 추가 지시: 지도 아래 경계 안내·정렬 도움말 문구 삭제 ─────────────────
check('+ html: 지도 아래 KOSTAT 경계 안내 삭제', !html.includes('beagu-region-map-credit') && !html.includes('KOSTAT 2013 시군구 경계'));
check('+ html: 정렬 도움말 문단 삭제', !html.includes('publicSortLevelHelp') && !html.includes('beagu-public-sort-help') && !html.includes('beaguSortUpgrade'));
check('+ html: 정렬 select 의 aria-describedby 정리', /<select id="publicSort">/.test(html) && !/id="publicSort"[^>]*aria-describedby/.test(html));
check('+ html: 삭제 문단 전용 인라인 CSS 정리', !html.includes('.beagu-public-sort-help{') && !html.includes('.beagu-public-sort-help a'));
check('+ html: 잠금 옵션 흐림 스타일은 유지', html.includes('body.beagu-page-search .beagu-public-sort option:disabled{color:#8795a9;}'));
check('+ 다른 화면(search.html)의 Lv.0 도움말은 그대로', searchHtml.includes('id="publicSortLevelHelp"') && searchHtml.includes('aria-describedby="publicSortLevelHelp"'));
check('+ search-lv1 의 Lv.2 도움말은 그대로', searchLv1Html.includes('id="beaguLv2SortHelp"'));
check('+ 크기: 지도 js < 40KB · css < 12KB', Buffer.byteLength(mapJs) < 40000 && Buffer.byteLength(mapCss) < 12000, [Buffer.byteLength(mapJs), Buffer.byteLength(mapCss)]);

console.log('PASS v2.02.43 region-finder 4건 + 하단 문구 삭제 계약 — ' + passed + ' assertions');
