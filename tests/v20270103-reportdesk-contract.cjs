'use strict';
/*
 * #140 (석담님 2027-01-02 20:44~47 · public.web_feedback_v1) 계약 검증 — 브라우저·네트워크 없음.
 *  ① 데스크탑(≥1024px) 학교 상세에서 오른쪽 ‘연관 학교’ 레일 제거(본문 3열이 전체 너비 사용), 모바일 하단 목록 유지
 *  ② 회색 작은 안내문(「항목을 누르면~」·「연도를 고르고~」·「2023~2026년 배구지수 확인 가능 N개 연도」·
 *     「백분위가 있는 연도만 평균합니다」·해석 주의문)을 지우고 ⓘ 정보 팝오버로 옮김(문구는 보존)
 *  ③ 분야별 지수 R4 표기 삭제 + 2026·2025·2024·2023 연도별 접힘/펼침(2026 기본 펼침, 자료 없는 연도는 「자료 없음」)
 *  ④ 체류 배구공 히트박스 확대(44px 공 + 사방 14px 투명 ::before → 72px) + 캐시 키 갱신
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
const analysis = read('js/beagu-card-report-analysis-v1.js');
const disc = read('styles/school-discovery-v1.css');
const region = read('styles/region-personal-feed-v1.css');
const dwell = read('js/beagu-dwell-ball-v1.js');
const DWELL_KEY = '20270103-dwell5';
// #142 통합: A1 CSS·JS 캐시 키는 20270103-reportui2 하나로 통일(#140 reportdesk1 · #141 criteria5 통합).
const A1_KEY = '20270103-reportui2';
const REPORTDESK_KEY = '20270103-reportdesk1';

// ── ① 데스크탑 연관학교 제거 · 3열 확장 ─────────────────────────────────────────
{
  const block = disc.slice(disc.indexOf('@media(min-width:1024px){\n body.beagu-page-report .school-detail-layout,'));
  check('discovery CSS: ≥1024px 학교 상세 레일 숨김(display:none!important)',
    disc.includes('body.beagu-page-report .school-detail-layout>#reportSimilarSchools{display:none!important}'));
  check('discovery CSS: ≥1024px 2열 그리드(var(--detail-columns)) 규칙을 학교 상세에서 제거',
    !/body\.beagu-page-report \.school-detail-layout:has\(#mainContent:not\(\[hidden\]\)\):has\(>#reportSimilarSchools:not\(\[hidden\]\)\)\{\s*display:grid/.test(disc));
  check('discovery CSS: ≥1024px 학교 상세는 block(본문 한 줄 전체 너비) · school-report-column flow-root',
    disc.includes('body.beagu-page-report .school-detail-layout,\n body.beagu-page-report .school-detail-layout:has(#mainContent:not([hidden])):has(>#reportSimilarSchools:not([hidden])){\n  display:block;min-width:0;max-width:100%\n }') &&
    disc.includes('body.beagu-page-report .school-detail-layout>.school-report-column{\n  display:flow-root;min-width:0\n }'));
  check('discovery CSS: 모바일(기본) 본문 아래 연관학교 목록(order:11)은 그대로', disc.includes('body.beagu-page-report .school-detail-layout>#reportSimilarSchools{grid-column:1/-1;') && disc.includes('order:11'));
  check('지역 상세(.region-detail-layout)는 그대로 — --detail-columns 공유 규칙 안 건드림',
    region.includes('html:is([data-region-feed-view=detail],[data-region-feed-view=aggregate]) .region-detail-layout{\n  display:grid;grid-template-columns:var(--detail-columns,minmax(0,1fr) clamp(300px,32%,390px))') &&
    !disc.replace(/\/\*[\s\S]*?\*\//g, '').includes('.region-detail-layout'));
  check('school-report: discovery CSS 캐시 키 갱신', html.includes('styles/school-discovery-v1.css?v=' + REPORTDESK_KEY));
  check('A1 CSS(#140): 3열 안 문항 카드는 데스크탑에서 1열(2열 쪼개짐 방지)',
    a1css.includes('html[data-report-a1="on"] body.beagu-page-report #reportA1ColRight #historyYears .question-list {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr);'));
}

// ── ② 작은 안내문 → ⓘ 팝오버 ───────────────────────────────────────────────────
{
  check('A1 JS: 중앙 머리 「항목을 누르면~」 문단 삭제 · ⓘ 버튼(reportA1CenterInfo)으로 대체',
    !a1js.includes("'<p>항목을 누르면 오른쪽 ‘역대 설문결과’에서 연결된 설문 문항만 모아 보여 줍니다. 점수가 높을수록 부담이 큽니다.</p>'") &&
    a1js.includes('id="reportA1CenterInfo"') && a1js.includes('data-a1-info="center"'));
  check('A1 JS: 오른쪽 머리 「연도를 고르고~」 문단(a1-right-sub) 삭제 · ⓘ 버튼(reportA1HistoryInfo)',
    !a1js.includes('class="a1-right-sub"') && a1js.includes('id="reportA1HistoryInfo"') && a1js.includes('data-a1-info="history"'));
  check('A1 JS: ⓘ 팝오버에 원문 보존 — 이용 안내·해석 주의문(지운 것이 아니라 접은 것)',
    ['항목을 누르면 오른쪽 ‘역대 설문결과’에서 연결된 설문 문항만 모아 보여 줍니다.',
      '점수가 높을수록 교사 부담이 큽니다. 100점 기준입니다.',
      '%는 비교 집단 내 백분위입니다. 점수 옆에는 전국 백분위를 표시합니다.',
      '0%부터 매우 낮음 · 20%부터 낮음 · 40%부터 중간 · 60%부터 높음 · 80%부터 매우 높음',
      '— 는 자료가 없거나 미공개인 경우입니다.',
      '연도별 문항과 산식이 달라 점수를 직접 비교할 수 없습니다.',
      '연도를 고르고 문항을 검색하면 우리 학교의 공개된 결과를 볼 수 있습니다.'].every(t => a1js.includes(t)));
  check('A1 JS: 팝오버는 role=tooltip · aria-expanded/aria-controls · Esc 닫기', a1js.includes("infoPop.setAttribute('role', 'tooltip')") &&
    a1js.includes("btn.setAttribute('aria-expanded', 'true')") && a1js.includes('aria-controls="reportA1InfoPop"') && a1js.includes("e.key === 'Escape'"));
  check('A1 CSS: ⓘ 팝오버는 html[data-report-a1="on"] 아래 · z-index 1800(체류 배구공 1900·위젯 2000 아래)', a1css.includes('html[data-report-a1="on"] .a1-info-pop {') &&
    a1css.includes('z-index: 1800;') && !a1css.includes('z-index: 2150'));
  check('school-report: 「2023~2026년 · 배구지수 확인 가능 N개 연도」 문구 삭제', !html.includes("'2023~2026년 · 배구지수 확인 가능 '+entries") && !html.includes("summary.textContent='2023~2026년") && !/summary\.hidden=false;/.test(html));
  check('school-report: 「백분위가 있는 연도만 평균합니다. 0%도 포함합니다.」 문단 삭제', !html.includes('report-percentile-note') && !html.includes("note.textContent='백분위가 있는 연도만 평균합니다. 0%도 포함합니다.'"));
  check('analysis JS: 「100점 기준 · …」 안내 문단 삭제 · rankNote는 빈 문자열(#140 팝오버로 이동)', !analysis.includes('100점 기준 · 점수가 높을수록 교사 부담이 큽니다.') &&
    /function rankNote\(\)\{[\s\S]*?return '';/.test(analysis) && !analysis.includes('연도별 문항과 산식'));
  check('A1 CSS: 가운데 차트 안 작은 해석 문단(d50-intro·beagu-analysis-note·차트 h5)은 감춤', a1css.includes('#reportA1CenterCharts .beagu-report-domain-chart > h5,') &&
    a1css.includes('#reportA1CenterCharts .d50-intro,') && a1css.includes('#reportA1CenterCharts .beagu-analysis-note {'));
  check('A1 JS: 2025 「숫자와 주황·초록 막대는…」 긴 안내(.a1-badge-legend) 삭제 → 범례 접힘 안에 보존', !a1js.includes("legend.className = 'a1-badge-legend'") &&
    a1js.includes('<b>전국·지역 참고 배지</b> 숫자와 주황·초록 막대는 우리 학교 점수') && a1js.includes('우리 학교 점수가 아닙니다'));
}

// ── ③ 분야별 지수 R4 삭제 · 4개 연도 접힘/펼침 ────────────────────────────────
{
  check('school-report: R4 제목 삭제 — 「분야별 지수 · R4」·「2026년 분야별 지수 · R4」 없음', !html.includes('분야별 지수 · R4') && !html.includes('기존 R4 산식으로 계산한 점수입니다'));
  check('school-report: R4 차트 제목은 「분야별 지수」', html.includes("'<section class=\"beagu-report-domain-chart d50 db-layout\" data-domain26 aria-label=\"2026년 분야별 지수\">'+\n      '<h5>분야별 지수</h5>'"));
  check('analysis JS: 2025 차트 제목도 「분야별 지수」', analysis.includes('<h5>분야별 지수</h5>') && !analysis.includes('<h5>2025년 분야별 지수</h5>'));
  check('A1 JS: 연도 순서 2026·2025·2024·2023 (CHART_YEARS)', a1js.includes('var CHART_YEARS = [2026, 2025, 2024, 2023];'));
  // #142(2027-01-02 22:23): 접힘 아코디언 4개 → 연도 드롭다운(#reportA1CenterYear) 하나. 고른 해의 패널(section)만 보인다.
  check('A1 JS: 연도 드롭다운(#reportA1CenterYear SELECT) · 패널은 section.a1-year-panel(옛 details·summary 아코디언 없음)',
    a1js.includes("'<select id=\"reportA1CenterYear\" class=\"a1-year-select\" aria-label=\"연도별 3기준·8분야 보기\">'") &&
    a1js.includes("panel.className = 'a1-chart-card a1-year-panel approved-summary';") && a1js.includes("D.createElement('section')") &&
    a1js.includes("body.className = 'a1-year-body'") && !a1js.includes('a1-year-summary') && !a1js.includes("D.createElement('details');\n    panel.className = 'a1-chart-card"));
  check('A1 JS: 차트 없는 2026은 「자료 없음」·과거 조회 중 2025년은 「확인 중」', a1js.includes("if (!chart2026) markYearEmpty(2026, '자료 없음');") &&
    a1js.includes("markYearEmpty(2025, waiting ? '확인 중' : '자료 없음');") && a1js.includes("p.className = 'a1-year-empty'"));
  check('A1 JS: 2024·2023은 개별 학교 소급 점수 인계 대기(지어내지 않음) + 3기준·8분야 연결 목록', a1js.includes('renderRetroPanel(2024);') && a1js.includes('renderRetroPanel(2023);') &&
    a1js.includes("'년 개별 학교 소급 점수는 인계 대기 중입니다.") && a1js.includes('unmeasured') && !a1js.includes("year === 2024 ? buildChartCard"));
  check('A1 JS: 2026 차트가 사라지면(권한 하락·철회) 패널 내용 비움 · 차트가 아예 없으면 패널 제거', a1js.includes("var slot26 = host.querySelector('.a1-year-panel[data-a1-year=\"2026\"] .a1-year-body');") &&
    a1js.includes('if (slot26) slot26.replaceChildren();') && a1js.includes("for (var x = 0; x < panels.length; x++) panels[x].remove();"));
  check('A1 JS: 차트 옮김 확인은 chart.parentNode !== slot(범례 삽입 뒤에도 반복 장식 안 함)', a1js.includes('if (chart.parentNode !== slot) {'));
  check('A1 CSS: 연도 패널(section.a1-year-panel · [hidden] display:none!important)·빈 안내(a1-year-empty)·연도 드롭다운(.a1-year-select 44px) 스타일',
    a1css.includes('#reportA1CenterCharts > .a1-year-panel {') && a1css.includes('#reportA1CenterCharts > .a1-year-panel[hidden] { display: none !important; }') &&
    a1css.includes('.a1-year-empty {') && a1css.includes('.a1-year-select {') && a1css.includes('min-height: 44px;'));
  check('A1 CSS: 모두 html[data-report-a1="on"] 아래(JS 없으면 기존 화면 그대로)', (() => {
    const added = a1css.slice(a1css.indexOf('/* ═══ #140'));
    const blocks = added.split(/}\s*/).map(b => b.trim()).filter(b => b && !b.startsWith('/*') && b.includes('{'));
    return blocks.every(b => /^(html\[data-report-a1="on"\]|@media)/.test(b.split('{')[0].trim()) || b.startsWith('@media'));
  })());
  check('school-report: A1 CSS·JS 캐시 키 갱신', html.includes('styles/beagu-report-a1-layout-v1.css?v=' + A1_KEY) && html.includes('js/beagu-report-a1-layout-v1.js?v=' + A1_KEY));
  check('school-report: 분석 JS 캐시 키 갱신(#140 reportdesk1 유지)', html.includes('js/beagu-card-report-analysis-v1.js?v=' + REPORTDESK_KEY) && read('search.html').includes('js/beagu-card-report-analysis-v1.js?v=') && read('search-lv1.html').includes('js/beagu-card-report-analysis-v1.js?v='));
}

// ── ④ 체류 배구공 히트박스 ─────────────────────────────────────────────────────
{
  check('dwell JS: 공(44px) 둘레 14px 투명 ::before 히트박스(총 72px) · pointer-events:auto', dwell.includes("'.beagu-db-ball::before{content:\"\";position:absolute;inset:-14px;border-radius:50%;background:transparent;pointer-events:auto}',"));
  check('dwell JS: 공 자체 44px·aria-label·잡기(click·pointerdown) 로직은 그대로', dwell.includes('const BALL = 44;') && dwell.includes("btn.setAttribute('aria-label', '배구공 잡기')") &&
    dwell.includes("btn.addEventListener('click', onCatch);") && dwell.includes("btn.addEventListener('pointerdown', onPress);"));
  const htmlFiles = fs.readdirSync(root).filter(x => x.endsWith('.html'));
  const withTag = htmlFiles.filter(f => read(f).includes('js/beagu-dwell-ball-v1.js'));
  check('체류 배구공 캐시 키 ' + DWELL_KEY + ' — 공개 48쪽 모두 정확히 1번, 옛 키(20270101-dwell4) 없음', withTag.length === 48 &&
    withTag.every(f => { const s = read(f); return s.includes('js/beagu-dwell-ball-v1.js?v=' + DWELL_KEY) && !s.includes('20270101-dwell4'); }));
}

console.log('PASS: #140 reportdesk contract (' + passed + ' checks)');
