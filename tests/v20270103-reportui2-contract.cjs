'use strict';
/*
 * #142 (석담님 2027-01-02 22:23 직접 지시 · 닷 #2946·#2947 확정 스키마) 계약 검증 — 브라우저·네트워크 없음.
 *  ① 가운데 ‘분야별 지수’ 접힘 아코디언 → 연도 드롭다운(#reportA1CenterYear): 고른 해의 3기준·8분야 패널 하나만 보인다
 *  ② 오른쪽 연도 탭(2026·2025·2024·2023·전체) ↔ 가운데 드롭다운 양방향 동기화
 *  ③ 기준·분야 클릭(2026 B안·R4 행, 3기준 버튼, 2025/2024/2023) → 오른쪽 ‘역대 설문결과’ 연결 문항 필터
 *  ④ 2024·2023: 「개별 학교 소급 점수는 인계 대기 중」 + 닷 인계 스키마 슬롯(미조사·학교 자료 없음·0점 구분 · rubric 연결)
 *  ⑤ 기본카드: 연도별 가로 백분위 줄·전년 대비·조사기록 삭제, 오른쪽 세로 막대그래프(#beaguYearGraph)를 기본카드 안으로 이동
 *  ⑥ 캐시 키 통일(20270103-reportui2) · #140/#141 기능 보존
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const html = read('school-report.html');
const a1js = read('js/beagu-report-a1-layout-v1.js');
const a1css = read('styles/beagu-report-a1-layout-v1.css');
const KEY = '20270103-reportui2';

// ── ⑥ 캐시 키 통일 (#140 reportdesk1 · #141 criteria5 → 하나) ─────────────────────
{
  check('school-report: A1 CSS·JS 캐시 키가 20270103-reportui2 하나로 통일', html.includes('styles/beagu-report-a1-layout-v1.css?v=' + KEY) &&
    html.includes('js/beagu-report-a1-layout-v1.js?v=' + KEY) && !html.includes('report-a1-layout-v1.css?v=20270103-criteria5') && !html.includes('report-a1-layout-v1.css?v=20270103-reportdesk1'));
  check('A1 JS: VERSION이 캐시 키와 같다', a1js.includes("var VERSION = '" + KEY + "';"));
  check('#140 보존: ⓘ 정보 팝오버·체류 배구공 히트박스 키·연관학교 숨김 CSS 그대로',
    a1js.includes('data-a1-info="center"') && html.includes('js/beagu-dwell-ball-v1.js?v=20270103-dwell5') &&
    read('styles/school-discovery-v1.css').includes('body.beagu-page-report .school-detail-layout>#reportSimilarSchools{display:none!important}'));
  check('#141 보존: 3기준 전국·시도 5단계 표·ⓘ 팝오버 그대로', a1js.includes('CRITERIA_LEVELS_2026') && a1js.includes('reportCriteriaInfoPop') &&
    a1js.includes('criteriaLevelSd2026') && html.includes('#reportCriteria2026Public') === false);
}

// ── ① 가운데 연도 드롭다운 ──────────────────────────────────────────────────────
{
  check('A1 JS: 가운데 머리에 연도 드롭다운(#reportA1CenterYear SELECT) · 2026~2023 옵션 · 접근성 라벨',
    a1js.includes('<select id="reportA1CenterYear" class="a1-year-select" aria-label="연도별 3기준·8분야 보기">') &&
    a1js.includes("YEARS.map(function (y) { return '<option value=\"' + y + '\">' + y + '년</option>'; }).join('')") &&
    a1js.includes('for="reportA1CenterYear"') && a1js.includes("colCenter.querySelector('#reportA1CenterYear').addEventListener('change'"));
  check('A1 JS: 옛 접힘 아코디언(details.a1-year-panel·summary.a1-year-summary) 제거 · 패널은 section.a1-year-panel',
    !a1js.includes('a1-year-summary') && !a1js.includes("D.createElement('details')") &&
    a1js.includes("panel = D.createElement('section');") && a1js.includes("panel.className = 'a1-chart-card a1-year-panel approved-summary';"));
  check('A1 JS: 선택한 해만 보인다(syncCenterYearUI가 :scope > .a1-year-panel hidden 전환) · 기본 st.centerYear = 2026',
    a1js.includes('function syncCenterYearUI() {') && a1js.includes("host.querySelectorAll(':scope > .a1-year-panel')") &&
    a1js.includes('if (p.hidden !== !on) p.hidden = !on;') && a1js.includes('centerYear: 2026'));
  check('A1 JS: setCenterYear는 오른쪽 연도 탭(setYearTab)도 같은 해로 맞추고 연결 필터 해제',
    /function setCenterYear\(year, opts\) \{[\s\S]*?if \(st\.filter\) st\.filter = null;[\s\S]*?setYearTab\(year, \{ url: true, user: !!opts\.user \}\);/.test(a1js));
  check('A1 CSS: 연도 드롭다운 44px 터치 목표 · 패널 [hidden] display:none!important · 모두 html[data-report-a1="on"] 아래',
    a1css.includes('html[data-report-a1="on"] #reportA1CenterHead .a1-year-select {') && a1css.includes('min-height: 44px;') &&
    a1css.includes('#reportA1CenterCharts > .a1-year-panel[hidden] { display: none !important; }'));
  check('A1 JS: lock(Lv.0)에서 연도 드롭다운 감춤 · 해제 시 다시 보임', a1js.includes("'reportA1CenterYearBar'") &&
    /showLock[\s\S]*?reportA1CenterYearBar/.test(a1js) && /showUnlocked[\s\S]*?reportA1CenterYearBar/.test(a1js));
}

// ── ② 양방향 동기화 ─────────────────────────────────────────────────────────────
{
  check('A1 JS: syncYearTabUI가 숫자 연도면 st.centerYear를 맞추고 syncCenterYearUI 호출(오른쪽 탭 → 드롭다운)',
    /function syncYearTabUI\(\) \{[\s\S]*?if \(typeof st\.yearTab === 'number' && YEARS\.indexOf\(st\.yearTab\) >= 0\) st\.centerYear = st\.yearTab;[\s\S]*?syncCenterYearUI\(\);/.test(a1js));
  check("A1 JS: 오른쪽 ‘전체’ 탭은 st.yearTab='all' — 드롭다운은 마지막 연도 유지(자연스러운 동작)",
    a1js.includes("return 'all';") === false && a1js.includes("setYearTab(v === 'all' ? 'all' : Number(v)") && a1js.includes("if (typeof value === 'number') st.centerYear = value;"));
  check('A1 JS: 연도 탭 클릭·드롭다운 변경 모두 연결 필터를 해제한다(같은 규칙)', a1js.includes('if (st.filter) { st.filter = null; }') &&
    /if \(st\.filter\) st\.filter = null;\n\s*setYearTab\(year/.test(a1js));
}

// ── ③ 기준·분야 클릭 → 연결 문항 필터 ────────────────────────────────────────────
{
  check('A1 JS: 3기준 버튼(.a1-link-btn)·R4 분야 행(details.db-topic summary)·2025 행 모두 pickMeasure로 연결',
    a1js.includes("e.target.closest('button.a1-link-btn')") && a1js.includes("if (topic.tagName === 'DETAILS' && !e.target.closest('summary')) return;") &&
    a1js.includes('pickMeasure(Number(topic.dataset.a1Year), topic.dataset.a1Key);'));
  check('A1 JS: 2026 R4 분야 행에도 data-a1-key(D01~D08) — 기존 승인 LINK 재사용(새 매핑을 지어내지 않음)',
    a1js.includes('if (r4topic.dataset.a1Key !== r4key) r4topic.dataset.a1Key = r4key;') && a1js.includes("r4topic.dataset.a1AvgSet = 'r4'"));
  check('A1 JS: 필터는 linkFor(그 해 rubric 우선 → 없으면 LINK)로 연결 문항 집합을 만든다', a1js.includes('function linkFor(year, key) {') &&
    /function linkFor\(year, key\) \{[\s\S]*?if \(rub\) return rub;[\s\S]*?return \(LINK\[String\(year\)\] && LINK\[String\(year\)\]\[key\]\) \|\| \[\];/.test(a1js) &&
    a1js.includes('new Set(linkFor(year, f.key))'));
  check('A1 JS: 클릭한 항목 표시 — 버튼 aria-pressed · .db-topic .a1-selected · 필터 바 + 「전체 문항 보기」',
    a1js.includes("querySelectorAll('button.beagu-domain-bar, button.a1-link-btn:not([disabled])')") && a1js.includes("topic.classList.toggle('a1-selected', on)") &&
    a1js.includes("btn.textContent = '전체 문항 보기'") && a1js.includes("var text = '‘' + f.label + '’ 연결 문항 · ' + f.year + '년 · ' + total + '문항';"));
  check('A1 JS: 클릭 뒤 데스크탑은 첫 연결 문항으로 스크롤해 해당 문항이 바로 보인다', a1js.includes("var row = body ? body.querySelector('.question-row.a1-linked') : null;") &&
    a1js.includes('W.scrollTo({ top: top'));
  check('A1 JS: 2025 차트 위에 3기준 연결 버튼(.a1-crit-links)·「8분야」 제목을 얹는다(B안 kr3x8은 차트 안에 이미 있어 생략)',
    a1js.includes('function ensureMeasureGroups(year) {') && a1js.includes("box.className = 'a1-crit-links';") && a1js.includes("h.textContent = '8분야';") && a1js.includes('var bChart = !!body.querySelector(\'[data-kr3x8]\');'));
}

// ── ④ 2023·2024 개별 학교 소급 점수 슬롯 (닷 #2946·#2947) ────────────────────────
{
  check('A1 JS: 슬롯 없으면 「연도 개별 학교 소급 점수는 인계 대기 중입니다.」 — 지어낸 점수 없음',
    a1js.includes("년 개별 학교 소급 점수는 인계 대기 중입니다. 항목을 누르면 연결된 설문 문항을 볼 수 있습니다.</p>"));
  check('A1 JS: 닷 확정 스키마 [{method, year, rows:[{school_code, T, J, P, D01…D08}]}] 정규화(rows·school_code·schools·단일 해 모두)',
    a1js.includes('function retroIndex() {') && a1js.includes('obj.school_code != null') && a1js.includes("r.school_code != null ? r.school_code") &&
    a1js.includes("Array.isArray(raw)"));
  check('#2946: 미조사 분야 고정 목록 — 2023 D06·D07·D08 / 2024 D06·D08 → 「해당 연도 미조사」',
    a1js.includes("var RETRO_UNMEASURED = { '2023': ['D06', 'D07', 'D08'], '2024': ['D06', 'D08'] };") && a1js.includes('>해당 연도 미조사</span>'));
  check('#2946: null → 「학교 자료 없음」 (0으로 바꾸지 않음)', a1js.includes('>학교 자료 없음</span>') && a1js.includes("if (val === null || val === undefined || val === '') state = 'nodata';"));
  check('#2946: 실제 0점은 「0점」으로 반드시 표시 — scoreText가 0을 0으로 쓰고 null은 쓰지 않는다',
    a1js.includes('function scoreText(v) {') && a1js.includes("return (Math.abs(v) < 1e-9 ? '0' : v.toFixed(1)) + '점';") && a1js.includes("if (v === null || v === undefined) return '';"));
  check('#2946: 0점·null 판정에 truthy 검사를 쓰지 않는다', !/if \(!val|val \|\| /.test(a1js) && a1js.includes('state = v === null ? \'nodata\' : \'value\';'));
  check('#2946: 연도 간 상승·하락 화살표(↑↓)를 만들지 않는다 — A1 JS 코드(주석 제외)에 화살표 문자 없음',
    !/[↑↓▲▼]/.test(a1js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')) && !/[↑↓]/.test(a1css.replace(/\/\*[\s\S]*?\*\//g, '')));
  check('#2946: 백분위를 조건으로 두지 않는다 — retroItem은 raw 값만 보고 점수를 그린다(percentile 검사 없음)',
    /function retroItem\(year, key, data\) \{[\s\S]*?var val = data\.raw\[key\];/.test(a1js) && !/retroItem[\s\S]{0,800}percentile/.test(a1js));
  check('#2946·#2947: rubric이 오면 그 해 산입 문항으로 필터 — rubricList가 먼저, 없으면 LINK',
    a1js.includes('function rubricList(rub, key) {') && a1js.includes('data.rubric') && a1js.includes("W.BeaguReportRetroRubric"));
  check('#2946 규칙1: 전체 JSON을 공개 정적 파일로 싣지 않는다 — school-report.html에 retro 데이터 script/파일 링크 없음',
    !/beaguReportRetroSchools[^>]*src=/.test(html) && !html.includes('retro_2023.json') && !html.includes('retro_2024.json') &&
    !fs.readdirSync(path.join(root, 'data')).some(f => /retro/i.test(f)));
  check('#2946 규칙1: 인증·레벨 API 응답(이 학교·연도 지표)에서만 슬롯으로 넘긴다 — installRetroSchool(r)',
    html.includes('function installRetroSchool(response){') && html.includes('BeaguReportA1&&window.BeaguReportA1.setRetroSchools(retro)') &&
    html.includes('installRetroSchool(r);'));
  check('#2947: 2026용 validBurden26·burdenFormula26 완화 없음', html.includes("const burdenFormula26='KR-3x8-C1-20261227-1643';") &&
    (html.match(/if\(row\?\.year!==2026\|\|row\.school_id!==state\.school\?\.school_id\|\|row\.access_level!==1\|\|/) || []).length === 1);
  check('공개 API: setRetroSchools(null)로 슬롯 비움 · retroYears [2023, 2024]', a1js.includes("setRetroSchools: function (data) {") && a1js.includes('retroYears: RETRO_YEARS'));
}

// ── ⑤ 기본카드: 가로 백분위 줄 삭제 + 오른쪽 세로 막대그래프 이동 ─────────────────
{
  check('A1 JS: #beaguYearGraph 노드를 #reportBasicCard 바로 뒤 #reportA1Trend로 옮긴다(placeTrendChart)',
    a1js.includes('function placeTrendChart() {') && a1js.includes("trend.id = 'reportA1Trend';") && a1js.includes('basic.parentNode.insertBefore(trend, basic.nextSibling);') &&
    a1js.includes("var graph = $('beaguYearGraph');") && a1js.includes('if (graph && graph.parentNode !== trend) trend.appendChild(graph);') && a1js.includes('placeTrendChart();'));
  check('A1 CSS: 기본카드의 연도별 가로 줄(2025·2024·2023)·전년 대비·조사기록 감춤(2026 현재 값 줄은 유지)',
    a1css.includes('#reportBasicCard .glory-four-year > .glory-year-row[data-year="2025"],') &&
    a1css.includes('#reportBasicCard .glory-four-year > .glory-year-row[data-year="2024"],') &&
    a1css.includes('#reportBasicCard .glory-four-year > .glory-year-row[data-year="2023"],') &&
    a1css.includes('#reportBasicCard .glory-four-year > .glory-year-change,') && a1css.includes('#reportBasicCard .glory-record-years {') &&
    !a1css.includes('#reportBasicCard .glory-four-year > .glory-year-row[data-year="2026"]'));
  check('A1 CSS: 기본카드 안 세로 막대그래프 — [hidden] 감춤 · 최초·전년 대비 요약 상자(.beagu-chart-changes) 감춤',
    a1css.includes('#reportA1ColLeft #beaguYearGraph {') && a1css.includes('#reportA1ColLeft #beaguYearGraph[hidden] { display: none !important; }') &&
    a1css.includes('#reportA1ColLeft #beaguYearGraph .beagu-chart-changes { display: none !important; }'));
  check('A1 CSS: 오른쪽 열에 있던 #beaguYearGraph 규칙 제거(중복 차트 없음)', !a1css.includes('#reportA1ColRight #beaguYearGraph'));
  check('A1 CSS·JS: 모두 html[data-report-a1="on"] 아래에서만 동작(JS 없으면 옛 화면 그대로)', (() => {
    const added = a1css.slice(a1css.indexOf('/* ── 연도 드롭다운 (#142'));
    const blocks = added.split(/}\s*/).map(b => b.trim()).filter(b => b && !b.startsWith('/*') && b.includes('{'));
    return blocks.length > 10 && blocks.every(b => /^(html\[data-report-a1="on"\]|@media|html body\.beagu-page-report|body\.beagu-page-report)/.test(b.split('{')[0].trim()) || b.startsWith('@media'));
  })());
  check('기본카드 렌더러(학교별 백분위)는 그대로 — percentiles()·updateRecordedYears 변경 없음(숨김은 A1 CSS 몫)', read('js/school-search-card-v1.js').includes("el('div','glory-year-change')") &&
    html.includes("window.BeaguSchoolSearchCard.percentiles({"));
}

console.log('PASS: #142 reportui2 contract (' + passed + ' checks)');
