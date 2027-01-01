'use strict';
/*
 * v2.02.28h 로컬 배치 7차 — 지역 · 교육지원청 나란히 비교 UI (#102, web_feedback_v1) 계약 검증
 *   정적(statistics.html · js/beagu-region-compare-v1.js · styles/beagu-region-compare-v1.css · data · sql)
 *   + VM(실제 디렉터리 JSON을 넣고 검색·필터·연도 조회 함수 실행). 네트워크·브라우저 없음.
 *
 *  범위
 *   - 1단계 검증 데이터 배치(data/·sql/)와 해시 고정
 *   - 상단 「학교 비교 | 지역 · 교육지원청 비교」 모드 전환 탭 · ?mode=region/#region-compare
 *   - Lv.0 공개(로그인·레벨 게이트 없음) · 최대 4개 · 검색(전국·시도명·지원청명) · 빠른 필터
 *   - ① 공식 기본정보 ② 2026 분야별 지수 8종(low_sample) ③ 2023~2025 대표 지표(연도별 분리)
 *   - ④ 문항별 상세: 지연 로드 · 연도 탭 2026/2025/2024/2023 · n_schools/n_answered · 상위 5개 보기
 *   - 주의 문구(연도 간 금지·소표본·창원 통합·세종·학교 평균 비율)
 *   - 기존 학교 비교 UI/계약 보존
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const html = read('statistics.html');
const js = read('js/beagu-region-compare-v1.js');
const css = read('styles/beagu-region-compare-v1.css');
const cmp = read('js/statistics-compare.js');
const sql = read('sql/20261226234000_beagu_region_compare_v1.sql');
const dirRaw = read('data/public-compare-region-directory-v1.json');
const qRaw = read('data/public-compare-region-questions-v1.json');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const dir = JSON.parse(dirRaw);
const qs = JSON.parse(qRaw);
const byKey = new Map(dir.regions.map((r) => [r.region_key, r]));

// ── 1. 데이터 배치(1단계 검증 산출물) ─────────────────────────────────────
check('directory sha256 = 보호 빌드(be984ed3c2ea…)', sha(dirRaw) === 'be984ed3c2ea74f991af096877485512229d365c57cf3d889721547c153f7394');
check('questions sha256 = 보호 빌드(b7550f9c2346…)', sha(qRaw) === 'b7550f9c2346b3d6f3e894c6a700506fb35ba820276419d6d41d63423ef7b2c6');
check('directory schema v1 · counts 195 = 1 + 17 + 177', dir.schema_version === 1 && dir.version === 'public-compare-region-directory-v1' && dir.counts.total === 195 && dir.counts.national === 1 && dir.counts.sido === 17 && dir.counts.office === 177 && dir.regions.length === 195);
check('scope 분포 national 1 · sido 17 · office 177', dir.regions.filter((r) => r.scope === 'national').length === 1 && dir.regions.filter((r) => r.scope === 'sido').length === 17 && dir.regions.filter((r) => r.scope === 'office').length === 177);
check('region_key 195개 중복 0 · national/시도/시도·지원청 형식', byKey.size === 195 && dir.regions.every((r) => r.region_key === 'national' ? r.scope === 'national' : r.scope === 'sido' ? !r.region_key.includes('/') : r.region_key === r.sido + '/' + r.office));
check('전국 공식 fact(563.6명·32.0명·24.6%·18.3%·6,340교·유효 3,350교)', (() => { const n = byKey.get('national'); return n.official.students === 563.6 && n.official.teachers === 32.0 && n.official.male_teacher_ratio === 24.6 && n.official.junior_teacher_ratio === 18.3 && n.official.school_count === 6340 && n.official.n_schools === 3350; })());
check('전국 2026 분야별 지수 8종 · 교직관행 36.6(n=1,085) · 응답자 최대 1,628', (() => { const n = byKey.get('national'); return dir.domain_catalog.length === 8 && n.domain2026.domains.D26R4_01.value === 36.6 && n.domain2026.domains.D26R4_01.n_schools === 1085 && n.domain2026.domains.D26R4_01.low_sample === false && n.domain2026.n_respondents === 1628; })());
check('low_sample은 n_schools<5 규칙 그대로(전 분야 셀)', dir.regions.every((r) => !r.domain2026 || Object.values(r.domain2026.domains).every((d) => d.low_sample === (d.n_schools < 5))));
check('자료 없는 지역: official null 3 · domain2026 null 53 (0으로 채우지 않음)', dir.regions.filter((r) => !r.official).length === 3 && dir.regions.filter((r) => !r.domain2026).length === 53 && dir.regions.filter((r) => !r.official).every((r) => r.official === null));
check('부산/부산광역시동래교육지원청 실데이터(582.4명·45교·2026 분야 44.1)', (() => { const r = byKey.get('부산/부산광역시동래교육지원청'); return !!r && r.scope === 'office' && r.official.students === 582.4 && r.official.school_count === 59 && r.official.n_schools === 45 && r.domain2026.domains.D26R4_01.value === 44.1; })());
check('창원 통합: 경남/창원교육지원청 1곳 · 마산/진해센터 지역키 없음', byKey.has('경남/창원교육지원청') && !dir.regions.some((r) => r.region_key.includes('마산센터') || r.region_key.includes('진해센터')) && byKey.get('경남/창원교육지원청').official.students === 757.8);
check('세종 office 미러(시·도 세종과 같은 값 · 2026 분야 없음)', byKey.get('세종/세종특별자치시교육청').mirror_of === '세종' && byKey.get('세종/세종특별자치시교육청').domain2026 === null && byKey.get('세종/세종특별자치시교육청').official.students === byKey.get('세종').official.students);
check('요약 지표 카탈로그: 2025·2024·2023 각 5문항', [2025, 2024, 2023].every((y) => dir.summary_indicator_catalog[String(y)].length === 5));
check('연도 기준: comparable_across_years=false · 직접 비교 금지 문구', dir.year_basis.comparable_across_years === false && dir.year_basis.comparability_note.includes('직접 비교하지 않는다') && dir.field_notes.comparability.includes('직접 비교'));
check('대표 지표: 2025 Q01 66.6% · 보호한 대체 지표 메타데이터 없음', byKey.get('national').summary2025.indicators[0].question_id === 'Q01' && byKey.get('national').summary2025.indicators[0].share_pct === 66.6 &&
  dir.regions.every(r => (r.summary2025?.indicators || []).every(i => i.share_pct !== null || (i.mode_option === null && !i.fallback))));

// ── 2. 문항별 상세 데이터 ─────────────────────────────────────────────────
check('문항 수: 2026 48 · 2025 48 · 2024 13 · 2023 10', qs['2026'].questions.length === 48 && qs['2025'].questions.length === 48 && qs['2023_2024']['2024'].questions.length === 13 && qs['2023_2024']['2023'].questions.length === 10);
const allQids = [...qs['2026'].questions, ...qs['2025'].questions, ...qs['2023_2024']['2024'].questions, ...qs['2023_2024']['2023'].questions].map((q) => q.question_id);
check('Q31·Q50·Q51 전 연도 제외', !['Q31', 'Q50', 'Q51'].some((id) => allQids.includes(id)) && JSON.stringify(qs.excluded_question_ids) === JSON.stringify(['Q31', 'Q50', 'Q51']));
check('2026 Q01 전국 값 [4.17, 그렇다, 1150, 1628, 1583, false]', JSON.stringify(qs['2026'].questions[0].rows[0].values.national) === JSON.stringify([4.17, '그렇다', 1150, 1628, 1583, false]));
check('2026 Q19(시간) 전국 08:33 · Q27(선택) 전국 없다 48.5%(765명)', (() => { const t = qs['2026'].questions.find((q) => q.question_id === 'Q19'); const c = qs['2026'].questions.find((q) => q.question_id === 'Q27'); return t.measure_kind === 'time' && t.rows[0].values.national[1] === '08:33' && c.measure_kind === 'choice' && JSON.stringify(c.rows[0].options.national[0]) === JSON.stringify(['없다', 48.5, 765]); })());
check('응답수 보호 계약은 두 파일에 함께 적용', dir.school_response_counts === 'protected-v1' && qs.school_response_counts === 'protected-v1');
const regionalCells = qs['2026'].questions.flatMap(q => q.rows.flatMap(row =>
  Object.entries(row.values).map(([key, v]) => ({v, options: row.options?.[key]}))));
check('2026 문항별 저표본 표시는 공개 가능 셀에만 유지', regionalCells.length === 16195 &&
  regionalCells.filter(({v}) => v[5] === true).length === 2508 &&
  regionalCells.filter(({v}) => v[5] === null).length === 10833 &&
  JSON.stringify(qs['2026'].value_columns) === JSON.stringify(['mean', 'mean_label', 'n_schools', 'n_answered', 'n_responses', 'low_sample']));
check('보호한 문항은 학교 수만 남기고 분모·평균·보기·소표본 표지를 제거', regionalCells.every(({v, options}) =>
  Number.isSafeInteger(v[2]) && (v[2] > 1 && v[3] != null && v[4] != null
    ? typeof v[5] === 'boolean'
    : [0, 1, 3, 4, 5].every(i => v[i] === null) && options === undefined)));
check('이전 연도 단일 학교 문항의 보기 분포 제거', [qs['2025'], ...Object.values(qs['2023_2024'])].every(y =>
  y.questions.every(q => Object.values(q.regions).every(v => v.n_schools > 1 || (v.option_count === null && !v.options.length)))));
check('2025 Q01 전국 보기 상위 5개(66.6% 첫 보기)', qs['2025'].questions[0].regions.national.n_schools === 1408 && qs['2025'].questions[0].regions.national.options.length === 5 && qs['2025'].questions[0].regions.national.options[0][1] === 66.6);
check('2023·2024 문항 번호 체계 분리(Q02 서로 다른 문항)', qs['2023_2024']['2023'].questions.find((q) => q.question_id === 'Q02').title !== qs['2023_2024']['2024'].questions.find((q) => q.question_id === 'Q02').title);
check('문항 주의문: 연도 간 직접 평균 비교 금지 · 학교 평균(응답자 가중 아님) 대비', qs.comparability_notes.cross_year.includes('연도 간 직접 평균 비교 금지') && qs.comparability_notes['2025'].includes('학교 평균') && qs.comparability_notes['2026'].includes('low_sample'));

// ── 3. SQL 초안(미적용) 정적 점검 ─────────────────────────────────────────
check('SQL 초안 배치 · 미적용 주석', sql.includes('20261226234000_beagu_region_compare_v1.sql') && sql.includes('적용되지 않았다') && sql.includes('초안'));
check('SQL 공개 뷰: all/sido/office만 · 공개 SELECT · 쓰기 회수', sql.includes('create or replace view public.beagu_region_compare_summary_v1 as') && sql.includes('revoke all on public.beagu_region_compare_summary_v1 from anon, authenticated;') && sql.includes('grant select on public.beagu_region_compare_summary_v1 to anon, authenticated;') && sql.includes("question_id not in ('Q31', 'Q50', 'Q51')"));
check('SQL은 all/sido/office 행만(필터 2곳) · school/size_band 행 없음', (sql.match(/group_type in \('all', 'sido', 'office'\)/g) || []).length === 2);

// ── 4. statistics.html — 모드 탭 · 지역 작업영역 ─────────────────────────
check('캐시 키: statistics-compare.js = v20270101-regionai1 (2027-01-01 지역 AI 상담사 공유)', html.includes('<script src="js/statistics-compare.js?v=20270101-regionai1"></script>'));
const compareSrc = 'js/beagu-region-compare-v1.js?v=' + sha(js).slice(0, 12);
check('캐시 키: 지역 비교 스크립트의 파일 지문과 순서', html.includes('<script src="' + compareSrc + '"></script>') && html.indexOf('js/statistics-compare.js?v=20270101-regionai1') < html.indexOf(compareSrc));
check('캐시 키: 비교 칸 확장 스크립트가 비교 스크립트 앞', html.includes('<script src="js/beagu-compare-slots-v1.js?v=20261228-v202233b"></script>') && html.indexOf('js/beagu-compare-slots-v1.js?v=20261228-v202233b') < html.indexOf('js/statistics-compare.js?v=20270101-regionai1'));
check('구 캐시 키 v20261226-v202228g 없음', !html.includes('v20261226-v202228g'));
check('지역 비교 CSS 연결 v20261228-v202233b', html.includes('<link rel="stylesheet" href="styles/beagu-region-compare-v1.css?v=20261228-v202233b">'));
check('모드 전환 탭: 학교 비교 | 지역 · 교육지원청 비교 (기본 학교 비교)', html.includes('id="compareModeSwitch"') && html.includes('id="compareModeSchool" aria-pressed="true">학교 비교</button>') && html.includes('id="compareModeRegion" aria-pressed="false">지역 · 교육지원청 비교</button>'));
check('모드 탭 위치: 히어로 뒤 · 회원번호 카드 앞', html.indexOf('id="compareModeSwitch"') > html.indexOf('id="headingTitle"') && html.indexOf('id="compareModeSwitch"') < html.indexOf('id="compareLv1AuthPanel"'));
check('모드 안내: 지역 통계는 로그인·레벨과 무관하게 누구나', html.includes('지역·교육지원청·전국 통계는 로그인·레벨과 무관하게 누구나 볼 수 있습니다'));
for (const id of ['regionCompareWorkspace', 'regionSearchInput', 'regionSearchClear', 'regionScopeFilter', 'regionPickerCount', 'regionSearchResults', 'regionPickerStatus', 'regionDirectoryRetry', 'regionPicked', 'regionCounter', 'regionCopyLink', 'regionClear', 'regionFeedback', 'regionCompareResults', 'regionCompareScroll', 'regionCompareTable', 'regionQuestionsPanel', 'regionQuestionsLoad', 'regionQuestionsStatus', 'regionQuestionYearTabs', 'regionQuestionNote', 'regionQuestionScroll', 'regionQuestionTable', 'regionCompareNotes', 'regionNoteDynamic']) {
  check('지역 작업영역 id #' + id + ' 1회', (html.match(new RegExp('id="' + id + '"', 'g')) || []).length === 1);
}
check('지역 작업영역은 비교 작업영역 뒤 · 스냅샷 라벨 앞 · 기본 hidden', html.indexOf('class="comparison-workspace"') < html.indexOf('id="regionCompareWorkspace"') && html.indexOf('id="regionCompareWorkspace"') < html.indexOf('id="snapshotLabel"') && /<section id="regionCompareWorkspace"[^>]*\bhidden\b/.test(html));
check('빠른 필터 4개(전체·전국·시·도·교육지원청)', ['all', 'national', 'sido', 'office'].every((s) => html.includes('data-region-scope="' + s + '"')) && (html.match(/data-region-scope=/g) || []).length === 4);
check('연도 선택 탭 2026·2025·2024·2023 (2026 기본)', ['2026', '2025', '2024', '2023'].every((y) => html.includes('data-region-year="' + y + '"')) && html.includes('data-region-year="2026" aria-pressed="true">2026 · 48문항') && html.includes('data-region-year="2025" aria-pressed="false">2025 · 48문항') && html.includes('data-region-year="2024" aria-pressed="false">2024 · 13문항') && html.includes('data-region-year="2023" aria-pressed="false">2023 · 10문항'));
const wsStart = html.indexOf('<section id="regionCompareWorkspace"');
const wsEnd = html.indexOf('<span id="snapshotLabel"', wsStart);
const regionHtml = html.slice(wsStart, wsEnd);
// 2027-01-01: 지역·교육지원청 통계는 그대로 Lv.0 공개이고, Lv.2 잠금은 하단 AI 상담사(#regionCompareAiPanel)에만 있다.
const regionStatsHtml = regionHtml.slice(0, regionHtml.indexOf('<section id="regionCompareAiPanel"'));
check('지역 통계 영역에 🔒 잠금 표기 없음(Lv.0 공개) — 잠금은 하단 AI 상담사 패널에만', regionHtml.indexOf('<section id="regionCompareAiPanel"') > 0 && !regionStatsHtml.includes('🔒') && !regionStatsHtml.includes('Lv.1부터') && !regionStatsHtml.includes('Lv.2부터') && regionHtml.includes('id="regionCompareAiPanel"'));
check('지역 공개 안내: 로그인 없이 누구나 · 195개 단위', regionHtml.includes('로그인 없이 누구나') && regionHtml.includes('195개 단위') && regionHtml.includes('최대 5개') && regionHtml.includes('비교 칸 확장권'));
check('주의 문구 1: 연도 간 직접 비교 금지 · 2023·2024 문항 번호 다름 · 2026년에만', regionHtml.includes('연도 간 직접 비교 금지') && regionHtml.includes('문항 번호·보기·척도가 서로 다름') && regionHtml.includes('분야별지수는 2026년에만 있습니다'));
check('주의 문구 2: 소표본(low_sample) — 5개교 미만/응답 15명 미만', regionHtml.includes('소표본(low_sample)') && regionHtml.includes('5개교 미만') && regionHtml.includes('응답 15명 미만'));
check('주의 문구 3: 2023~2025 보기별 학교 평균 비율 · 응답자 수 가중 아님 · 상위 5개', regionHtml.includes('보기별 학교 평균 비율') && regionHtml.includes('응답자 수 가중 아님') && regionHtml.includes('상위 5개 보기만'));
check('주의 문구 4: 창원(마산센터·진해센터) 통합 · 세종 시·도/교육청 동일 기준', regionHtml.includes('창원교육지원청(마산센터)·(진해센터)') && regionHtml.includes('경남/창원교육지원청') && regionHtml.includes('세종특별자치시교육청') && regionHtml.includes('시·도 「세종」과 교육지원청 「세종특별자치시교육청」은 같은 값'));
check('주의 문구 5: n_schools·n_respondents 해석 유보 · 대표 지표는 해설용', regionHtml.includes('n_schools와 문항 응답자 수(n_respondents)') && regionHtml.includes('해설용으로 고른 문항'));
check('표 안내: 내부 가로 스크롤 · 표 구성 ①②③④', regionHtml.includes('표를 좌우로 움직여 비교하세요') && regionHtml.includes('① 공식 학교정보') && regionHtml.includes('② 2026 분야별 지수') && regionHtml.includes('③ 2023~2025 대표 지표') && regionHtml.includes('④ 문항별 상세 비교'));

// 기존 학교 비교 보존
for (const id of ['compareLv1AuthPanel', 'compareLv1Form', 'compareLv1Code', 'compareLv1Badge', 'compareLv1Toggle', 'compareLv1Submit', 'compareLv2Upgrade', 'compareLv2Form', 'compareLv2Code', 'compareSearchOnly', 'searchInput', 'compareSuggestions', 'compareSelections', 'compareCounter', 'clearCompare', 'copyCompareLink', 'compareResults', 'compareScroll', 'compareTable', 'compareAiPanel', 'compareAiCopy']) {
  if (id === 'compareSearchOnly') { check('기존 학교 비교: 검색 영역 그대로', html.includes('class="content-card controls compare-search-only"')); continue; }
  check('기존 학교 비교 id #' + id + ' 유지', html.includes('id="' + id + '"'));
}
check('기존 학교 비교 순서 유지: 회원번호 < Lv.2 < 검색', html.indexOf('id="compareLv1AuthPanel"') < html.indexOf('id="compareLv2Upgrade"') && html.indexOf('id="compareLv2Upgrade"') < html.indexOf('id="searchInput"'));
check('기존 문구 유지: 학교를 나란히 비교 · 학교 비교하기 · 미공개/잠금 안내', html.includes('<h1 id="headingTitle">학교를 <span class="compare-heading-phrase">나란히 비교</span></h1>') && html.includes('id="compareHeading">학교 비교하기') && html.includes('「미공개」로') && html.includes('「🔒 Lv.1부터」·「🔒 Lv.2부터」'));
check('기존 statistics-compare.js 계약 유지(잠금/미공개 라벨·Lv.2 가격 잠금)', cmp.includes("if(year===2026) return make('span','미공개','compare-unavailable');") && cmp.includes("'🔒 Lv.1부터'") && cmp.includes("'🔒 Lv.2부터'") && cmp.includes('district_housing_price_mean'));

// ── 5. CSS ────────────────────────────────────────────────────────────────
check('CSS: 지역 모드에서만 학교 비교 작업영역 숨김', css.includes('body.beagu-compare-mode-region #compareLv1AuthPanel') && css.includes('body.beagu-compare-mode-region .comparison-workspace{display:none!important}'));
check('CSS: 표는 max-width 100% + 내부 가로 스크롤 · 고정 열', /\.region-compare-scroll\{[^}]*overflow-x:auto[^}]*max-width:100%/.test(css) && css.includes('.region-compare-table tbody th{position:sticky;left:0'));
check('CSS: 모바일(720px) 규칙 · 390px 규칙', css.includes('@media(max-width:720px)') && css.includes('@media(max-width:390px)'));
check('CSS: 데스크탑 2단 그리드에서 모드 탭·지역 작업영역 전체 폭', css.includes('body.beagu-page-compare main.shell > #compareModeSwitch') && css.includes('body.beagu-page-compare main.shell > #regionCompareWorkspace{grid-column:1/-1'));

// ── 6. JS 정적 계약 ──────────────────────────────────────────────────────
check('JS 구문 유효', (() => { new vm.Script(js); return true; })());
check('JS 데이터 URL 2개만 · fetch 2회(디렉터리 + 문항 지연 로드)', js.includes("const DIRECTORY_URL = 'data/public-compare-region-directory-v1.json?v=protected-v1';") && js.includes("const QUESTIONS_URL = 'data/public-compare-region-questions-v1.json?v=protected-v1';") && (js.match(/\bfetch\(/g) || []).length === 2 && js.includes('fetch(DIRECTORY_URL') && js.includes('fetch(QUESTIONS_URL'));
check('JS 인증·레벨·저장소 접근 없음(Lv.0 공개)', !/beagu-level-api|authLevel|localStorage|sessionStorage|supabase/i.test(js) && !js.includes('🔒'));
check('JS 기본 2칸 · 최대 5칸(스토어 확장) · 연도 [2026, 2025, 2024, 2023]', js.includes('const BASE_LIMIT = 2;') && js.includes('const MAX_LIMIT = 5;') && js.includes('const YEARS = [2026, 2025, 2024, 2023];'));
check('JS URL 모드: ?mode=region · #region-compare · regions 파라미터', js.includes("params.get('mode') === 'region'") && js.includes("window.location.hash === '#region-compare'") && js.includes("url.searchParams.set('mode', 'region')") && js.includes("url.searchParams.set('regions'") && js.includes("new URLSearchParams(window.location.search).get('regions')"));
check('JS 딥링크 보존: 디렉터리 로드 전 regions 파라미터 삭제 금지', js.includes("if (state.directoryStatus === 'ready') {") && js.indexOf("url.searchParams.set('regions'") > js.indexOf("if (state.directoryStatus === 'ready') {"));
check('JS 히어로 전환: 지역을 + 나란히 비교 · 원복 보존', js.includes("document.createTextNode('지역을 ')") && js.includes("hero.heading.replaceChildren(...hero.nodes)"));
check('JS ①②③④ 라벨 · low_sample 배지 · n_schools/n_answered · 상위 보기', js.includes("'① 공식 학교 기본정보") && js.includes("'② 2026 분야별 지수 8종") && js.includes("'③ 2023~2025 대표 지표") && js.includes('소표본(low_sample)') && js.includes("'n_schools='") && js.includes("' · n_answered='") && js.includes('상위 ') && js.includes("'대체 지표'"));
check('JS 2023~2025 연도별 분리(년 대표 지표 소제목) · 공식 5지표', js.includes("String(year) + '년 대표 지표'") && js.includes("'평균 학생 수'") && js.includes("'평균 교원 수'") && js.includes("'남교사 비율'") && js.includes("'2급 정교사 비율'") && js.includes("'학교 수 (학교 디렉터리)'"));
check('JS 공개 API 노출', js.includes('window.BeaguRegionCompare = {') && ['setMode', 'addRegion', 'removeRegion', 'clearRegions', 'loadQuestions', 'setDetailYear'].every((name) => js.includes(name)));
check('JS 문항 지연 로드: 불러오기 버튼 → loadQuestions()', html.includes('id="regionQuestionsLoad"') && js.includes("elements.questionsLoad?.addEventListener('click', () => { void loadQuestions(); });"));

// ── 7. VM 실행(실데이터): 검색·필터·연도 조회 ────────────────────────────
function sliceBetween(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, 'slice ' + from + ' .. ' + to);
  return src.slice(a, b);
}
const s1 = sliceBetween(js, '  const normalize =', '  /* ── URL · 모드');
const s2 = sliceBetween(js, '  function readUrlMode()', '  function updateUrl()');
const s3 = sliceBetween(js, '  function filteredRegions()', '  function renderPickerResults()');
const s4 = sliceBetween(js, '  function yearSummary(', '  function summaryCountCell(');
const s5 = sliceBetween(js, '  function measureLabel(', '  function appendOptionList(');
const state = { mode: 'region', directory: dir, byKey, selected: ['national'], query: '', scope: 'all' };
const ctx = {
  state, elements: {},
  window: { location: { search: '', hash: '' } },
  URLSearchParams, document: { createElement: () => ({}) }, Intl, Map, Set, Array, Number, String, JSON
};
vm.runInNewContext([s1, s2, s3, s4, s5, 'this.api = { normalize, fmtInt, fmtDec, selectedRegions, readUrlMode, readUrlRegions, filteredRegions, yearSummary, indicatorFor, indicatorRowsFor, measureLabel };'].join('\n'), ctx);
const api = ctx.api;

check('VM normalize: NFKC·소문자·공백 제거', api.normalize(' 부산  동래 ') === '부산동래' && api.normalize('A  b') === 'ab');
check('VM fmtInt/fmtDec', api.fmtInt(3350) === '3,350' && api.fmtInt(null) === '—' && api.fmtDec(563.6, 1) === '563.6' && api.fmtDec(null, 1) === null);
check('VM selectedRegions → 디렉터리 객체', api.selectedRegions().length === 1 && api.selectedRegions()[0].display_name === '대한민국');

state.query = '동래'; state.scope = 'all';
check('VM 검색 "동래" → 부산광역시동래교육지원청 1건', api.filteredRegions().length === 1 && api.filteredRegions()[0].region_key === '부산/부산광역시동래교육지원청');
state.query = '부산';
check('VM 검색 "부산" → 시·도 + 지원청 5곳 = 6건', api.filteredRegions().length === 6 && api.filteredRegions().some((r) => r.scope === 'sido') && api.filteredRegions().filter((r) => r.scope === 'office').length === 5);
state.query = '전국';
check('VM 검색 "전국" → national 1건', api.filteredRegions().length === 1 && api.filteredRegions()[0].region_key === 'national');
state.query = '창원';
check('VM 검색 "창원" → 통합된 경남/창원교육지원청 1건', api.filteredRegions().length === 1 && api.filteredRegions()[0].region_key === '경남/창원교육지원청');
state.query = ''; state.scope = 'national';
check('VM 필터 전국 → 1건', api.filteredRegions().length === 1);
state.scope = 'sido';
check('VM 필터 시·도 → 17건', api.filteredRegions().length === 17);
state.scope = 'office';
check('VM 필터 교육지원청 → 177건', api.filteredRegions().length === 177);
state.scope = 'all';
check('VM 필터 전체 → 195건', api.filteredRegions().length === 195);

ctx.window.location.search = '?mode=region'; ctx.window.location.hash = '';
check('VM URL ?mode=region → region', api.readUrlMode() === 'region');
ctx.window.location.search = ''; ctx.window.location.hash = '#region-compare';
check('VM 해시 #region-compare → region', api.readUrlMode() === 'region');
ctx.window.location.search = ''; ctx.window.location.hash = '';
check('VM 기본 → school', api.readUrlMode() === 'school');
ctx.window.location.search = '?regions=' + encodeURIComponent('national,부산,부산/부산광역시동래교육지원청');
check('VM regions 파라미터 3개 복원', JSON.stringify(api.readUrlRegions()) === JSON.stringify(['national', '부산', '부산/부산광역시동래교육지원청']));

check('VM measureLabel: 서열형/시간/복수·단일선택', api.measureLabel({ measure_kind: 'ordinal', scale: 5 }) === '서열형 5점' && api.measureLabel({ measure_kind: 'time' }) === '시간 평균(분)' && api.measureLabel({ measure_kind: 'multi' }).includes('복수선택') && api.measureLabel({ measure_kind: 'choice' }).includes('단일선택'));
state.selected = ['national'];
check('VM yearSummary/indicatorFor: 2025 Q01 = 66.6%', api.yearSummary(byKey.get('national'), 2025).n_schools === 1408 && api.indicatorFor(api.yearSummary(byKey.get('national'), 2025), 'Q01').share_pct === 66.6 && api.yearSummary(byKey.get('national'), 2023).n_schools !== api.yearSummary(byKey.get('national'), 2024).n_schools);
check('VM indicatorRowsFor(2025) 전국: 카탈로그 5행', api.indicatorRowsFor(2025).length === 5 && api.indicatorRowsFor(2025)[0].label === 'Q01 · 조퇴 구두보고 강제 여부');
state.selected = ['충북/충청북도보은교육지원청'];
check('VM 보호된 대체 지표는 응답 비율과 보기 없이 학교 수만 보존', api.indicatorRowsFor(2025).some(row => row.question_id === 'Q30') &&
  api.yearSummary(byKey.get(state.selected[0]), 2025).indicators.every(i => i.share_pct === null && i.mode_option === null && !i.fallback && Number.isInteger(i.n_schools)));
state.selected = ['경북/경상북도울릉교육지원청'];
check('VM 자료 없는 지역(울릉): official·summary null → 자료 없음 처리 경로', api.yearSummary(byKey.get('경북/경상북도울릉교육지원청'), 2025) === null && api.yearSummary(byKey.get('경북/경상북도울릉교육지원청'), 2024) === null && byKey.get('경북/경상북도울릉교육지원청').official === null && byKey.get('경북/경상북도울릉교육지원청').domain2026 === null);

console.log(`PASS: v202228h region/office comparison UI — data placement, mode tabs, Lv.0 public picker, 4-region table, year tabs, lazy questions, caveats, school-compare preservation (${passed} checks)`);
