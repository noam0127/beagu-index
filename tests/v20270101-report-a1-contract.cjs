'use strict';
/*
 * school-report.html A안 1단계 (2027-01-01 #69961·#69998) 계약 테스트 — 정적(네트워크·브라우저 없음)
 *  - 데스크탑 3열 · 모바일 3탭 HTML/CSS 레이어: js/beagu-report-a1-layout-v1.js + styles/beagu-report-a1-layout-v1.css
 *  - 3기준·8분야 공식 명칭 통일(#2415·#2416) · 항목 → 연결 설문 문항 점프 · 연도 탭(2023~2026·전체) · 문항 검색
 *  - 기존 레벨 잠금·실DB·만족도 별점·승진가산점·공시·유사학교·주변학교·위젯·투어 연동은 그대로 둔다.
 *  - 시안(baegu-v3.html)의 <svg> 통그림·가상 학교(해솔마루초)·미승인 정적 수치(R)는 운영 화면에 넣지 않는다.
 *  - 기존 스크립트·DOM·캐시 키는 바꾸지 않고, A1 캐시 키만 20270101-reporta1로 붙인다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  assert.ok(cond, name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400)));
  passed += 1;
};

const html = read('school-report.html');
const js = read('js/beagu-report-a1-layout-v1.js');
const css = read('styles/beagu-report-a1-layout-v1.css');

const CRITERIA = ['시간의 보장', '존엄과 자율성', '공정하고 투명한 운영'];
const FIELDS = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담',
  '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const KEYS = ['T', 'J', 'P', 'D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08'];
const OLD_DESIGN_TITLES = ['시간의 제약', '존엄과 자율성의 제약', '공정성과 투명성의 부족', '교직 관행과 역할'];

// ── 1. school-report.html 연결·캐시 키 ─────────────────────────────────────────
check('html: A1 CSS 링크 + 캐시 키 20270101-reporta1',
  html.includes('<link rel="stylesheet" href="styles/beagu-report-a1-layout-v1.css?v=20270101-reporta1">'));
check('html: A1 JS 스크립트(defer) + 캐시 키 20270101-reporta1',
  html.includes('<script defer src="js/beagu-report-a1-layout-v1.js?v=20270101-reporta1"></script>'));
check('html: A1 링크는 tour CSS 앞, 스크립트는 dwell-ball 뒤(기존 순서 보존)',
  html.indexOf('beagu-report-a1-layout-v1.css?v=20270101-reporta1') < html.indexOf('beagu-first-visit-tour-v1.css?v=20270101-tour2') &&
  html.indexOf('beagu-report-a1-layout-v1.js?v=20270101-reporta1') > html.indexOf('beagu-dwell-ball-v1.js?v=20270101-dwell4'));
check('html: 기존 스크립트 캐시 키 유지(분석·체류배구공·볼리·투어)',
  html.includes('js/beagu-card-report-analysis-v1.js?v=20270101-rename38') &&
  html.includes('js/beagu-dwell-ball-v1.js?v=20270101-dwell4') &&
  html.includes('js/beagu-bolly-widget-v1.js?v=20270101-bollyfold1') &&
  html.includes('js/beagu-first-visit-tour-v1.js?v=20270101-tour2'));

// ── 2. 기존 DOM·권한 통로 100% 보존 ────────────────────────────────────────────
const LEGACY_IDS = ['mainContent', 'tierPanel', 'tier0', 'tier1', 'tier2', 'reportSchoolBasics', 'reportBasicCard',
  'reportSchoolFacts', 'reportPublicBasics2026', 'reportReferenceFacts', 'reportFacilities', 'reportHistory',
  'historyYears', 'reportSurvey', 'reportOutcomes', 'approvedSummary', 'officialSummary', 'schoolSurveySnapshot',
  'reportSimilarSchools', 'schoolAiTools', 'reportActionDock', 'reportDataFlag', 'comparisonHelp',
  'questionSearch', 'sections', 'categoryNav'];
check('html: 기존 학교 상세 DOM id 전부 유지', LEGACY_IDS.every(id => html.includes('id="' + id + '"')) ||
  LEGACY_IDS.filter(id => !html.includes('id="' + id + '"')).length === 0, LEGACY_IDS.filter(id => !html.includes('id="' + id + '"')));
check('html: 레벨 잠금·공개 경계 문구 유지',
  html.includes('Lv.0에서는 학교 개요와 공개 백분위를 볼 수 있습니다.') &&
  html.includes('Lv.1 인증 후에는 학교별 최다 선택값과 전국·지역 비교를 확인할 수 있습니다.'));
check('html: openYear는 기존 가드(box.open·body·tier<1·panel 일치)를 유지하고 buildYearBody를 부른다',
  /function openYear\(panel\)\{\n\s+if\(!panel\.box\.open\|\|panel\.body\|\|state\.tier<1\|\|yearPanels\.get\(panel\.year\)!==panel\)return;\n\s+buildYearBody\(panel\);/.test(html));
check('html: buildYearBody가 reportSurvey 복제·id 접미·검색 리스너·지리 조회·refreshYear를 그대로 수행',
  /function buildYearBody\(panel\)\{/.test(html) &&
  html.includes("const year=panel.year,body=$('reportSurvey').cloneNode(true);") &&
  html.includes("node.id+='-'+year;") &&
  html.includes('void fetchHistoricalGeography(year);') &&
  html.includes('refreshYear(year);'));
check('html: A1 브리지는 읽기·표시용 state/prepare/refresh/ensureYear만 노출',
  html.includes('window.BeaguReportA1Bridge=Object.freeze({') &&
  html.includes('state:()=>({tier:state.tier,demo:state.demo,selected:state.selected,') &&
  html.includes('prepare(){') && html.includes('refresh(){') && html.includes('ensureYear(year,opts){') &&
  html.includes('if(!panel||state.tier<1)return null;'));
check('html: 2026 새 3기준·8분야 표시 명칭(rename 계약) 그대로',
  html.includes("const criteria26=[['T','시간의 보장'],['J','존엄과 자율성'],['P','공정하고 투명한 운영']];") &&
  html.includes("['D08','학생·학부모 관계와 대응']];") &&
  html.includes("const burdenFormula26='KR-3x8-C1-20261227-1643';"));
check('html: 만족도 별점·계속 근무 의향·승진가산점 렌더러(모듈) 유지',
  html.includes('js/beagu-school-stars-v1.js?v=20261231-v202243stars1') &&
  html.includes('js/promotion-designation-extended-v1.js?v=20261230-v202238p') &&
  html.includes('js/beagu-card-report-analysis-v1.js?v=20270101-rename38'));
check('html: 위젯·체류 배구공·첫 방문 투어 스크립트 유지',
  html.includes('beagu-bolly-widget-v1.js') && html.includes('beagu-dwell-ball-v1.js') && html.includes('beagu-first-visit-tour-v1.js'));

// ── 3. A1 JS: 공식 명칭·연결표·연도 탭·검색·필터 ────────────────────────────────
check('js: 구문 유효', (() => { new vm.Script(js); return true; })());
check('js: 3기준 공식 명칭', CRITERIA.every(n => js.includes("'" + n + "'")));
check('js: 8분야 공식 명칭', FIELDS.every(n => js.includes("'" + n + "'")));
check('js: 시안의 구 명칭(titles)을 쓰지 않는다', !OLD_DESIGN_TITLES.some(n => js.includes(n)));
check('js: 3기준·8분야 키 T·J·P·D01~D08 그대로', KEYS.every(k => new RegExp('\\b' + k + ':').test(js)));

// 연결표(LINK) 추출: 문항 번호만 있고 수치·확률은 없다.
const linkStart = js.indexOf('var LINK = {');
const linkEnd = js.indexOf('};', linkStart) + 2;
check('js: LINK 연결표 존재', linkStart > 0 && linkEnd > linkStart);
const linkBlock = js.slice(linkStart, linkEnd);
const linkMatch = linkBlock.match(/var LINK = (\{[\s\S]*\});/);
const LINK = linkMatch ? vm.runInNewContext('(' + linkMatch[1] + ')') : null;
check('js: LINK 파싱', !!LINK && Object.keys(LINK).sort().join(',') === '2023,2024,2025,2026');
check('js: LINK 모든 연도에 11키(T·J·P·D01~D08)',
  [2026, 2025, 2024, 2023].every(y => KEYS.every(k => Array.isArray(LINK[y][k]))));
check('js: LINK 값은 Q번호 문자열만(수치·비율·소수 없음)',
  [2026, 2025, 2024, 2023].every(y => KEYS.every(k => LINK[y][k].every(q => /^Q\d{2}$/.test(q)))));

// 실제 문항 목록(embeddedCatalog)과 대조: 연결된 문항은 그 연도 카탈로그에 반드시 있다.
const catMatch = html.match(/<script type="application\/json" id="embeddedCatalog">([\s\S]*?)<\/script>/);
const catalog = JSON.parse(catMatch[1]);
for (const y of [2026, 2025, 2024, 2023]) {
  const ids = new Set(catalog.years[String(y)].items.map(it => it.id));
  const all = [...new Set(KEYS.flatMap(k => LINK[y][k]))];
  check('js: LINK ' + y + ' 연결 문항이 embeddedCatalog에 모두 존재', all.every(q => ids.has(q)),
    all.filter(q => !ids.has(q)));
}
check('js: 2026 3기준 연결 문항 존재(시간·존엄·공정 모두 1개 이상)',
  ['T', 'J', 'P'].every(k => LINK[2026][k].length > 0));
check('js: 2025 8분야 연결 문항 존재(분야별 1개 이상)', FIELDS.every((_, i) => LINK[2025]['D0' + (i + 1)].length > 0));
check('js: 2026 교외 체험학습(D06) = Q34·Q35', JSON.stringify(LINK[2026].D06) === JSON.stringify(['Q34', 'Q35']));
check('js: 2025 교외 체험학습(D06) = Q02·Q31', JSON.stringify(LINK[2025].D06) === JSON.stringify(['Q02', 'Q31']));

check('js: 모바일 3탭 라벨(기본카드 / 3기준·8분야 / 역대 설문)과 role=tab',
  js.includes('>기본카드</button>') && js.includes('>3기준·8분야</button>') && js.includes('>역대 설문</button>') &&
  js.includes("tabs.setAttribute('role', 'tablist')") && js.includes("b.setAttribute('aria-selected'"));
check('js: 연도 탭 2026·2025·2024·2023·전체',
  js.includes("var YEARS = [2026, 2025, 2024, 2023];") && js.includes("b.textContent = y + '년';") && js.includes("all.textContent = '전체';"));
check('js: 문항 검색 입력·지우기·상태 안내',
  js.includes('id="reportA1Search"') && js.includes('placeholder="문항 검색 (예: 조퇴, 체험학습, Q02)"') &&
  js.includes('id="reportA1SearchClear"') && js.includes('id="reportA1SearchStatus"'));
check('js: 필터 해제 버튼(전체 문항 보기)과 필터 상태 바',
  js.includes("btn.textContent = '전체 문항 보기'") && js.includes('id="reportA1FilterBar"') && js.includes('clearFilter'));
check('js: 문항 행 필터는 .question-code로 문항번호를 읽어 a1-row-hidden/a1-linked 적용',
  js.includes("row.querySelector('.question-code')") && js.includes("'a1-row-hidden'") && js.includes("'a1-linked'"));
check('js: 기존 연도 검색 입력(#questionSearch-<연도>)에 값을 넣고 input 이벤트로 기존 필터 재사용',
  js.includes("body.querySelector('#questionSearch-' + year)") && js.includes("new Event('input', { bubbles: true })"));
check('js: kr3x8 막대(.beagu-domain-bar)를 실제 <button>으로 바꿔 클릭·키보드 접근',
  js.includes("bar.tagName === 'BUTTON'") && js.includes("D.createElement('button')") && js.includes("bar.className + ' a1-measure'"));
check('js: 2025 분야 행(.db-topic)에 연결 문항 버튼(.a1-topic-jump)과 클릭 위임',
  js.includes("jump.className = 'a1-topic-jump'") && js.includes("closest('.db-topic')") && js.includes("closest('.db-size-tip')"));
check('js: 2026 차트는 .kr-scores 그룹 순서대로 3기준→8분야 키 부여',
  js.includes("var plan = [criteriaKeys(), fieldKeys()];"));
check('js: 학교 점수 vs 참고 배지 구분 칩(우리 학교 점수·전국·지역 참고 배지)',
  js.includes('a1-chip-school') && js.includes('>우리 학교 점수<') && js.includes('전국·지역 참고 배지') &&
  js.includes('우리 학교 점수가 아닙니다'));
check('js: Lv.0 잠금 카드(🔒 LV.1)와 Lv.1 인증 버튼은 기존 인증 흐름 재사용',
  js.includes('🔒 LV.1') && js.includes("data-a1-unlock=\"history\"") &&
  js.includes('Lv.1 인증하고 보기') && js.includes("#reportDetailJumps a[href=\"#reportHistory\"]"));
check('js: Lv.0에서 보호 연도 본문·차트를 남기지 않는다(showLock에서 비움)',
  /function showLock\(\)[\s\S]*?host\.replaceChildren\(\)/.test(js) && js.includes("if (st.tier < 1) {"));
check('js: <svg> 통그림·캔버스 새로 그리지 않는다(HTML DOM 재사용)',
  !js.includes('createElementNS') && !/createElement\(['"]svg['"]\)/.test(js) && !js.includes('<svg'));
check('js: 시안 가상 학교·정적 수치를 넣지 않는다', !js.includes('해솔마루') && !js.includes('가상 학교') &&
  !/58\.7|62\.2|43\.96|49\.67/.test(js) && !js.includes('const R='));
check('js: 모든 동작은 try/catch·기능 감지로 감싸 기존 화면을 깨지 않는다',
  js.includes("if (W.BeaguReportA1 && W.BeaguReportA1.version) return;") &&
  js.includes('function sync() {') && js.includes('catch (e)'));

// ── 4. A1 CSS: html[data-report-a1="on"] 아래에서만 동작 ────────────────────────
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
const blocks = [...cssNoComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => m[1].trim()).filter(s => !s.startsWith('@'));
const unscoped = blocks.flatMap(sel => sel.split(',')).map(s => s.trim()).filter(s => s && !s.includes('html[data-report-a1="on"]'));
check('css: 모든 규칙이 html[data-report-a1="on"] 아래에서만 동작(JS 없으면 기존 화면 그대로)', blocks.length > 40 && unscoped.length === 0, unscoped.slice(0, 5));
check('css: 데스크탑 3열 그리드', css.includes('grid-template-columns: minmax(0, 0.96fr) minmax(0, 1fr) minmax(0, 1.06fr);'));
check('css: 모바일(<1100px) 3탭 전환 규칙', css.includes('@media (max-width: 1099px)') && css.includes('grid-template-columns: repeat(3, minmax(0, 1fr));') &&
  css.includes('data-a1-tab="measures"') && css.includes('data-a1-tab="history"'));
check('css: 탭 터치 목표 44px 이상', css.includes('min-height: 44px;'));
check('css: 위젯·체류 배구공(z 1900·2000+)보다 낮은 z-index만 사용', (() => {
  const zs = [...css.matchAll(/z-index:\s*(\d+)/g)].map(m => Number(m[1]));
  return zs.every(z => z <= 10);
})());
check('css: 가로 넘침 방지(min-width:0·overflow-wrap)', css.includes('min-width: 0;') && css.includes('overflow-wrap: anywhere;'));
check('css: 문항 하이라이트(.a1-linked)·숨김(.a1-row-hidden)·빈 그룹 숨김', css.includes('.a1-row-hidden') && css.includes('.question-row.a1-linked') && css.includes('.category-group.a1-group-hidden'));
check('css: 학교 점수 칩(진한 파랑) vs 참고 배지(연한 회색) 대비 구분', css.includes('.a1-chip-school') && css.includes('.a1-chip-ref'));
check('css: 기존 연도 접힘 summary·연도별 본문은 숨기지 않고 오른쪽 패널 안에서만 표시',
  css.includes('#reportA1ColRight #historyYears > details > summary') && css.includes('#reportA1ColRight #historyYears > details > .report-body'));
check('css: 레거시 per-body 검색창(.controls-bar)은 숨기고 A1 통합 검색을 쓴다', css.includes('#reportA1ColRight #historyYears .controls-bar'));

console.log('PASS v20270101 report A1 stage-1 contract: ' + passed + ' checks');
