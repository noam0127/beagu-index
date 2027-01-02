'use strict';
/*
 * school-report.html A안 1단계 (2027-01-01 #69961·#69998) + 후속 reporta2 (#70128·#70143·#70154·#70185)
 *  + 3기준 공개 report3c1 (2027-01-01 저녁 승인 · 「상세조회에서도」) 계약 테스트 — 정적(네트워크·브라우저 없음)
 *  + v2.02.45c reportfix1 (2027-01-02 01:26~01:29 석담님 지시): 2026 R4 분야별 지수 전국 평균 세로선·주황/초록 ·
 *    칩 3열 상단 헤더(전국·시도·학교규모) · 작은 안내 텍스트 접힘 토글 · 캐시 키 20270102-reportfix1
 *  + criteria5 (#141, 2027-01-02 20:47 석담님 「전국을 평균내고 매우높음~매우낮음 5단계로 나눠서 표시해.
 *    기존 수치는 팝오버로 띄우고」): 3기준 공개 표 시도 값을 5단계 배지로, 점수·n은 ⓘ 팝오버로 ·
 *    캐시 키 20270103-criteria5 → #142 통합 뒤 20270103-reportui2 · (기준선 실패였던 tour/bolly 캐시 키 단언은 7fda16b7 현행 20270102-menu2로 현행화)
 *  - 전국 평균 세로선(|)·주황/초록 막대·범례 · 2026 B안/2025 전국 평균 상수 · 하단 ‘3기준·8분야’ · 캐시 키 report3c1
 *  - 전국 평균 기준·분야별 유효 학교 수 n(NATIONAL_N_2026) 병기 · 2026 3기준 전국·시도 공개 표(n>=15 시도 14개 · 보호 3개)
 *  - 데스크탑 3열 · 모바일 3탭 HTML/CSS 레이어: js/beagu-report-a1-layout-v1.js + styles/beagu-report-a1-layout-v1.css
 *  - 3기준·8분야 공식 명칭 통일(#2415·#2416) · 항목 → 연결 설문 문항 점프 · 연도 탭(2023~2026·전체) · 문항 검색
 *  - 기존 레벨 잠금·실DB·만족도 별점·승진가산점·공시·유사학교·주변학교·위젯·투어 연동은 그대로 둔다.
 *  - 시안(baegu-v3.html)의 <svg> 통그림·가상 학교(해솔마루초)·미승인 정적 수치(R)는 운영 화면에 넣지 않는다.
 *  - 기존 스크립트·DOM·캐시 키는 바꾸지 않고, A1 캐시 키만 20270101-report3c1로 붙인다.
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
check('html: A1 CSS 링크 + 캐시 키 20270103-reportui2',
  html.includes('<link rel="stylesheet" href="styles/beagu-report-a1-layout-v1.css?v=20270103-reportui2">'));
check('html: A1 JS 스크립트(defer) + 캐시 키 20270103-reportui2',
  html.includes('<script defer src="js/beagu-report-a1-layout-v1.js?v=20270103-reportui2"></script>'));
check('html: A1 링크는 tour CSS 앞, 스크립트는 dwell-ball 뒤(기존 순서 보존)',
  html.indexOf('beagu-report-a1-layout-v1.css?v=20270103-reportui2') < html.indexOf('beagu-first-visit-tour-v1.css?v=20270102-menu2') &&
  html.indexOf('beagu-report-a1-layout-v1.js?v=20270103-reportui2') > html.indexOf('beagu-dwell-ball-v1.js?v=20270103-dwell5'));
check('html: 기존 스크립트 캐시 키 유지(분석·체류배구공·볼리·투어)',
  html.includes('js/beagu-card-report-analysis-v1.js?v=20270103-reportdesk1') &&
  html.includes('js/beagu-dwell-ball-v1.js?v=20270103-dwell5') &&
  html.includes('js/beagu-bolly-widget-v1.js?v=20270102-menu2') &&
  html.includes('js/beagu-first-visit-tour-v1.js?v=20270102-menu2'));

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
  html.includes('js/promotion-designation-extended-v1.js?v=20270101-tiers2') &&
  html.includes('js/beagu-card-report-analysis-v1.js?v=20270103-reportdesk1'));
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
// #142(2027-01-02 22:23): #140의 연도별 접힘 아코디언(a1-year-summary)은 가운데 연도 드롭다운(#reportA1CenterYear)으로
// 바뀌었다. 참고 배지 설명은 「평균 기준 설명 보기」 접힘 안에 그대로 보존한다.
check('js: 연도 드롭다운(#reportA1CenterYear) + 참고 배지 설명 보존(전국·지역 참고 배지 · 우리 학교 점수가 아닙니다)',
  js.includes("id=\"reportA1CenterYear\"") && js.includes('연도별 3기준·8분야 보기') && js.includes('전국·지역 참고 배지') &&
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
check('css: 위젯·체류 배구공(z 1900·2000+)보다 낮은 z-index만 사용(3기준 팝오버 1100 포함)',
  (() => {
    const zs = [...css.matchAll(/z-index:\s*(\d+)/g)].map(m => Number(m[1]));
    return zs.length > 0 && zs.every(z => z < 1900) && zs.includes(1100);
  })());
check('css: 가로 넘침 방지(min-width:0·overflow-wrap)', css.includes('min-width: 0;') && css.includes('overflow-wrap: anywhere;'));
check('css: 문항 하이라이트(.a1-linked)·숨김(.a1-row-hidden)·빈 그룹 숨김', css.includes('.a1-row-hidden') && css.includes('.question-row.a1-linked') && css.includes('.category-group.a1-group-hidden'));
check('css: 학교 점수 칩(진한 파랑) vs 참고 배지(연한 회색) 대비 구분', css.includes('.a1-chip-school') && css.includes('.a1-chip-ref'));
check('css: 기존 연도 접힘 summary·연도별 본문은 숨기지 않고 오른쪽 패널 안에서만 표시',
  css.includes('#reportA1ColRight #historyYears > details > summary') && css.includes('#reportA1ColRight #historyYears > details > .report-body'));
check('css: 레거시 per-body 검색창(.controls-bar)은 숨기고 A1 통합 검색을 쓴다', css.includes('#reportA1ColRight #historyYears .controls-bar'));

// ── 5. reporta2: 전국 평균 세로선·주황/초록·범례 (#70128·#70143) ─────────────────
// #142: 캐시 키 통일(20270103-reportui2)로 버전 문자열도 함께 올린다.
check('js: 버전 문자열 20270103-reportui2', js.includes("var VERSION = '20270103-reportui2';"));
const AVG_2026 = { T: 38.58, J: 34.42, P: 41.39, D01: 37.50, D02: 36.77, D03: 20.88, D04: 52.22, D05: 41.23, D06: 42.23, D07: 40.43, D08: 27.56 };
const AVG_2025 = { D01: 36.97, D02: 28.50, D03: 24.40, D04: 53.94, D05: 40.93, D06: 36.46, D07: 33.63, D08: 23.16 };
const numObj = name => {
  const m = js.match(new RegExp('var ' + name + ' = \\{([\\s\\S]*?)\\};'));
  return m ? vm.runInNewContext('({' + m[1] + '})') : null;
};
const jAvg26 = numObj('NATIONAL_AVG_2026'), jAvg25 = numObj('NATIONAL_AVG_2025');
check('js: 2026 B안 전국 평균 11개 상수(학교 식별 불가 집계값)', !!jAvg26 && Object.keys(jAvg26).sort().join(',') === Object.keys(AVG_2026).sort().join(',') &&
  Object.keys(AVG_2026).every(k => Math.abs(jAvg26[k] - AVG_2026[k]) < 1e-9), jAvg26);
check('js: 2025 분야별 전국 평균 8개 상수', !!jAvg25 && Object.keys(jAvg25).sort().join(',') === Object.keys(AVG_2025).sort().join(',') &&
  Object.keys(AVG_2025).every(k => Math.abs(jAvg25[k] - AVG_2025[k]) < 1e-9), jAvg25);
check('js: 2025 상수에는 3기준(T·J·P)을 섞지 않는다', !!jAvg25 && !('T' in jAvg25) && !('J' in jAvg25) && !('P' in jAvg25));
const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
check('js: R4(D26R4_*) 평균·구산식을 전국 평균 상수로 쓰지 않는다(주석 제외 코드)', !jsCode.includes('D26R4_') && !jsCode.includes('2026-DOMAIN-Q50-BURDEN-R4'));
check('js: 전국 평균 출처 메모(2026 B안 전국 학교 평균 · 2025 전국 평균)', js.includes("'2026 B안 전국 학교 평균'") && js.includes("'2025 전국 평균'"));
check('js: 비교 평균은 동적 값(data-national-average·setNationalAverages) 우선, 없으면 상수(거짓 비교 금지)', js.includes("el.getAttribute('data-national-average')") &&
  js.includes('setNationalAverages: function') && js.includes('nationalAverage(year, key, el)') && js.includes('if (!track || !avg) return false;'));
check('js: 높을수록 부담 — 학교 점수 > 전국 평균이면 주황(above), 같거나 낮으면 초록(below)', js.includes('var above = value > avg.value;') &&
  js.includes("above ? 'a1-bar-above' : 'a1-bar-below'") && js.includes("above ? '평균보다 부담 큼' : '평균 이하'"));
check('js: 막대 트랙에 전국 평균 세로선(|) left:${avg}% · 0~100 클램프', js.includes("line.className = 'a1-avg-line'") &&
  js.includes("line.style.left = avg.value.toFixed(2) + '%'") && js.includes('v >= 0 && v <= 100'));
check('js: 각 행에 “전국 평균 XX.X점 (n N)” 라벨 + aria-label(점수·전국 평균·유효 학교·판정)', js.includes("label.className = 'a1-avg-label'") &&
  js.includes("label.textContent = '전국 평균 ' + avgText + '점' + nText") && js.includes("점, 전국 평균 ' + avgText + '점' + nAria + ', ' + verdict") &&
  js.includes("sentence + ' · 연결된 설문 문항 보기'") && js.includes("track.setAttribute('aria-label', sentence)"));
check('js: 차트 상단 범례 — 우리 학교 점수 vs 전국 평균 · 평균보다 부담 큼 · 평균 이하 · 전국 평균 · 출처', js.includes("box.className = 'a1-avg-legend'") &&
  js.includes('>우리 학교 점수 vs 전국 평균<') && js.includes('>평균보다 부담 큼<') && js.includes('>평균 이하<') && js.includes('>전국 평균<') &&
  js.includes('a1-sw-above') && js.includes('a1-sw-below') && js.includes('a1-sw-line') && js.includes('ensureAvgLegend(wrap, year, r4Chart') && js.includes("ensureAvgLegend(wrap, year, 'p')"));
check('js: 2026·2025 두 차트 모두 세로선·색 비교를 적용(applyNationalAverage)', (js.match(/applyNationalAverage\(/g) || []).length >= 4 &&
  js.includes('applyNationalAverage(btn, year, key)') && js.includes('applyNationalAverage(topic, year, fkey)'));
check('css: 주황 막대 #e5692d·숫자 #b74714 / 초록 #00786c / 세로선 #0c2245', css.includes('#e5692d') && css.includes('#b74714') && css.includes('#00786c') && css.includes('#0c2245'));
check('css: a1-bar-above/below별 막대·숫자 색 + a1-avg-line(2px·트랙 위아래 돌출·overflow visible)', css.includes('.a1-bar-above .beagu-domain-track > span:not(.a1-avg-line) { background: #e5692d; }') &&
  css.includes('.a1-bar-below .beagu-domain-track > span:not(.a1-avg-line) { background: #00786c; }') &&
  css.includes('.a1-bar-above strong') && css.includes('.a1-bar-below strong') && css.includes('.db-topic.a1-bar-above .db-number > b') &&
  css.includes('.a1-avg-line {') && css.includes('width: 2px;') && css.includes('background: #0c2245;') && css.includes('overflow: visible;') && css.includes('position: relative;'));
check('css: 범례·행 라벨 스타일(a1-avg-legend·a1-avg-label·a1-sw)', css.includes('.a1-avg-legend {') && css.includes('.a1-avg-legend-keys') &&
  css.includes('.a1-avg-label {') && css.includes('.a1-sw-above { background: #e5692d; }') && css.includes('.a1-sw-below { background: #00786c; }') && css.includes('.a1-sw-line {'));

// ── 6. reporta2: 하단 ‘3기준·8분야’ (#70185) ─────────────────────────────────────
check('js: #reportDetailJumps에 3기준·8분야(기본정보 다음·역대자료 앞) 추가 · aria-label', js.includes('function ensureMeasuresEntry()') &&
  js.includes("link.setAttribute('data-a1-jump', 'measures')") && js.includes("link.setAttribute('aria-label', '3기준·8분야')") &&
  js.includes('jumps.insertBefore(link, hist)') && js.includes("jumps.querySelector('a[href=\"#reportHistory\"]')"));
check('js: 하단 빠른 메뉴에 #reportDockMeasures(기본정보 다음) · 클릭 → measures 탭/가운데 열 이동', js.includes("btn.id = 'reportDockMeasures'") &&
  js.includes("btn.className = 'report-dock-action'") && js.includes("inner.insertBefore(btn, basicBtn.nextSibling)") &&
  js.includes('function activateMeasures()') && js.includes("setTab('measures', true)") && js.includes("center.scrollIntoView({ block: 'start'"));
check('js: Lv.0 잠금 표식(data-locked·aria “Lv.1 잠금”) + 데스크탑 강조(a1-jump-flash)', js.includes("btn.dataset.locked = locked") &&
  js.includes("'3기준·8분야 · Lv.1 잠금'") && js.includes("center.classList.add('a1-jump-flash')"));
check('css: 하단 메뉴 9칸(데스크탑)·5칸(모바일) 한 줄 + 잠금 🔒 표식 + 데스크탑 열 강조', css.includes('grid-template-columns: repeat(9, minmax(0, 1fr));') &&
  css.includes('grid-template-columns: repeat(5, minmax(0, 1fr));') && css.includes('#reportDockMeasures[data-locked="true"]::after') &&
  css.includes('content: "🔒";') && css.includes('#reportA1ColCenter.a1-jump-flash'));


// ── 7. report3c1: 기준·분야별 유효 학교 수 n · 2026 3기준 전국·시도 공개 표 ────────────
const N_2026 = { T: 791, J: 763, P: 791, D01: 794, D02: 791, D03: 794, D04: 784, D05: 793, D06: 777, D07: 754, D08: 767 };
const jN26 = numObj('NATIONAL_N_2026');
check('js: 2026 전국 평균 유효 학교 수 n 11개(NATIONAL_N_2026) — staging 기준(J 763·P 791 포함)', !!jN26 &&
  Object.keys(N_2026).length === 11 && Object.keys(N_2026).every(k => jN26[k] === N_2026[k]), jN26);
check('js: n 병기 — 라벨 “전국 평균 XX.X점 (n N)” · 툴팁(title) · aria “(유효 학교 N곳)” · 세로선 data-a1-avg-n', js.includes("label.textContent = '전국 평균 ' + avgText + '점' + nText") &&
  js.includes("var nText = n ? ' (n ' + n + ')' : '';") && js.includes("label.title = '전국 평균 ' + avgText + '점 · 유효 학교 수 n ' + n") &&
  js.includes("var nAria = n ? ' (유효 학교 ' + n + '곳)' : '';") && js.includes("line.setAttribute('data-a1-avg-n', String(n))") &&
  js.includes("label.setAttribute('data-a1-avg-n', String(n))"));
check('js: n은 상수 평균에만 붙이고 동적 평균에는 지어내지 않는다(n: null)', (js.match(/dynamic: true, n: null/g) || []).length === 2 &&
  js.includes("var n = nTable && isFinite(nTable[key]) && nTable[key] > 0 ? nTable[key] : null;"));
check('js: 2025 평균 상수에는 n을 지어내지 않는다(NATIONAL_N에 2025 없음)', !js.includes("'2025': NATIONAL_N_2025") && js.includes("var NATIONAL_N = { '2026': NATIONAL_N_2026 };"));
check('js: 값 없는(유효 n 0) 항목은 트랙이 없어 세로선·라벨을 붙이지 않는다', js.includes("if (!track || !avg) return false;") &&
  js.includes("if (!isFinite(value) || value < 0 || value > 100) return false;") && js.includes("if (!track || !avg) return false;"));
check('js: 2026 범례에 n 안내(기준·분야마다 n이 다름 · T 791·J 763·P 791)', js.includes('a1-avg-legend-note') && js.includes('기준·분야마다 n이 다릅니다') &&
  js.includes('시간의 보장 n 791 · 존엄과 자율성 n 763 · 공정하고 투명한 운영 n 791'));
check('js: n 안내는 2026 카드에만 붙는다(2025 카드 범례는 그대로)', js.includes("(String(year) === '2026'"));

const pubMatch = js.match(/var PUBLIC_CRITERIA_2026 = (\{[\s\S]*?\n  \});/);
const PUB = pubMatch ? vm.runInNewContext('(' + pubMatch[1] + ')') : null;
check('js: 공개 표 데이터 파싱', !!PUB && Array.isArray(PUB.sido));
check('js: 공개 표 판본 2026:3847:1188 · B-2026-EDIT-20261227-v1 · 최소 표본 n>=15', PUB.edition === '2026:3847:1188' &&
  PUB.method === 'B-2026-EDIT-20261227-v1' && PUB.minN === 15);
check('js: 공개 표 전국 T 38.58 (791) · J 34.42 (763) · P 41.39 (791)', JSON.stringify(PUB.national) === JSON.stringify({ T: [38.58, 791], J: [34.42, 763], P: [41.39, 791] }), PUB.national);
const PUB_EXPECT = {
  '서울': [[33.5, 86], [35.2, 78], [40.4, 87]], '부산': [[48.9, 65], [39.4, 65], [44.3, 66]], '대구': [[59.4, 21], [40.3, 20], [52.7, 21]],
  '인천': [[37.0, 41], [34.6, 41], [43.0, 41]], '광주': [[36.8, 18], [27.4, 18], [32.6, 18]], '대전': [[26.3, 18], [31.6, 17], [37.8, 18]],
  '울산': [[35.6, 16], [37.8, 15], [44.3, 16]], '경기': [[34.7, 279], [34.3, 271], [40.7, 279]], '충북': [[44.2, 25], [39.0, 23], [44.4, 25]],
  '충남': [[34.7, 34], [27.9, 33], [37.2, 34]], '전북': [[32.1, 23], [25.4, 23], [37.9, 23]], '전남': [[53.0, 26], [38.1, 25], [44.8, 26]],
  '경북': [[38.9, 46], [36.3, 42], [45.2, 44]], '경남': [[44.4, 56], [33.3, 56], [42.5, 56]]
};
const pubMap = Object.fromEntries(PUB.sido.map(r => [r[0], r.slice(1)]));
check('js: 공개 표 시도 14개(n>=15) — 15개 시도가 아니라 n>=15인 14개(JSON 권위 파일 기준)와 정확히 일치', PUB.sido.length === 14 &&
  Object.keys(PUB_EXPECT).length === 14 && Object.keys(PUB_EXPECT).every(k => JSON.stringify(pubMap[k]) === JSON.stringify(PUB_EXPECT[k])), pubMap);
check('js: 공개 표 모든 시도 칸이 유효 학교 수 n>=15', PUB.sido.every(r => r.slice(1).length === 3 && r.slice(1).every(v => v[1] >= 15)));
const pubBlock = pubMatch ? js.slice(pubMatch.index, pubMatch.index + pubMatch[0].length) : '';
const pubNoProt = pubBlock.replace(/protectedSido: \['강원', '세종', '제주'\],?/, '');
check('js: 보호 시도(강원·세종·제주)는 이름만 두고 값 숫자를 공개 코드에 싣지 않는다', JSON.stringify(PUB.protectedSido) === JSON.stringify(['강원', '세종', '제주']) &&
  !PUB.sido.some(r => PUB.protectedSido.includes(r[0])) && !/강원|세종|제주/.test(pubNoProt) && !/(?:30\.7|41\.9|31\.9|59\.3|34\.1|34\.4|38\.6)(?!\d)/.test(pubBlock));
check('js: 공개 표 마크업 — 접힘 <details id="reportCriteria2026Public"> · 전국+14개 시도 · caption', js.includes('function publicCriteriaMarkup()') &&
  js.includes('<details id="reportCriteria2026Public" class="a1-pub-crit">') && js.includes('전국 + \' + d.sido.length + \'개 시도') &&
  js.includes('<caption>점수가 높을수록 부담이 큽니다. 전국 평균을 기준으로 나눈 5단계(표시용)이며, 단계를 누르면 점수와 유효 학교 수 n이 보입니다.</caption>'));
check('js: 공개 표 각주 — 산식·판본(edition/method)·반올림·학교 동일가중·n 정의·n>=15 보호·0.0은 결측이 아님·지원청 미포함', js.includes('산식: 분야별 설계 가중치 합을 100%로 환산한 뒤') &&
  js.includes("'<li>판본 ' + d.edition + ' · 산출 방식 ' + d.method + '</li>'") && js.includes('시도는 소수 첫째 자리, 전국은 둘째 자리에서 반올림') &&
  js.includes('학교 동일가중') && js.includes('개인 응답 수가 아니라 그 기준 점수가 있는 학교 수') && js.includes('0.0은 결측이 아니라 실제 0점') &&
  js.includes('교육지원청 단위 평균은 이 표에 포함하지 않았습니다') && js.includes('표본 보호를 위해 값을 표시하지 않습니다'));
check('js: 공개 표는 셸을 만들 때(ensureShell) 가운데 열에 한 번만 들어가고 레벨(tier)에 따라 숨기지 않는다', js.includes('publicCriteriaMarkup();') &&
  !/reportCriteria2026Public/.test(js.split('function showLock')[1] || '') && !/reportCriteria2026Public/.test(js.split('function syncCenterCharts')[1].split('function publicCriteriaMarkup')[0]));
check('css: 공개 표·n 안내 스타일(접힘 요약 44px · 표 고정 레이아웃 · 보호 안내 · 각주)', css.includes('.a1-avg-legend-note {') &&
  css.includes('.a1-pub-crit > summary {') && css.includes('.a1-pub-crit-table {') && css.includes('table-layout: fixed;') &&
  css.includes('.a1-pub-crit-protected {') && css.includes('.a1-pub-crit-notes {') && css.includes('.a1-pub-nat td'));

// ── 8. v2.02.45c reportfix1: 2026 R4 전국 평균 세로선·주황/초록 · 칩 3열 헤더 · 안내 접힘 토글 ─────
const R4DATA = JSON.parse(read('data/survey-region-domains-2026-v1.json'));
const R4_KEYS = R4DATA.domains.map(d => d.key);
const R4_VALUES = {}, R4_N = {};
R4_KEYS.forEach((k, i) => { R4_VALUES['D0' + (i + 1)] = R4DATA.national.values[k]; R4_N['D0' + (i + 1)] = R4DATA.national.nSchools[k]; });
const jR4Avg = numObj('NATIONAL_AVG_2026_R4'), jR4N = numObj('NATIONAL_N_2026_R4');
check('js: 2026 R4 전국 평균 8개 상수(NATIONAL_AVG_2026_R4) — data/survey-region-domains-2026-v1.json national.values와 정확히 일치', !!jR4Avg &&
  Object.keys(jR4Avg).sort().join(',') === 'D01,D02,D03,D04,D05,D06,D07,D08' && Object.keys(R4_VALUES).every(k => Math.abs(jR4Avg[k] - R4_VALUES[k]) < 1e-9), { jR4Avg, R4_VALUES });
check('js: 2026 R4 유효 학교 수 n 8개(NATIONAL_N_2026_R4) — national.nSchools와 정확히 일치', !!jR4N && Object.keys(R4_N).every(k => jR4N[k] === R4_N[k]), { jR4N, R4_N });
check('js: R4 평균은 B안 상수·출처와 분리 — R4 전용 출처 상수 · data-a1-avg-set=r4 분기', js.includes("var NATIONAL_AVG_SOURCE_R4 = '2026 R4 전국 학교 평균';") &&
  js.includes("if (el.getAttribute('data-a1-avg-set') === 'r4') return String(year) === '2026' ? r4NationalAverage(key) : null;") && !Object.keys(jR4Avg || {}).some(k => /^[TJP]$/.test(k)));
check('js: 2026 R4 분야별 지수(.db-layout[data-domain26], data-kr3x8 없음) 8행에 data-a1-avg-set=r4 · applyNationalAverage', js.includes("r4Chart = wrap.querySelector('.beagu-report-domain-chart.db-layout[data-domain26]')") &&
  js.includes("r4topic.dataset.a1AvgSet = 'r4'") && js.includes('applyNationalAverage(r4topic, year, r4key)'));
// #142(2027-01-02 22:23 석담님 「해당 기준이나 분야를 클릭하면 역대 설문결과에서 해당되는 문항이 나타나도록」):
// 2026 공개 8분야는 R4(D26R4_01~08)와 B안(D01~D08)이 같은 분야 이름·같은 키 순서다. R4 분야 행(details.d50-row)도
// 눌러서 승인된 문항 연결표(LINK['2026'])의 연결 문항을 연다 — 새 매핑을 지어내지 않고 기존 LINK를 그대로 쓴다.
// R4 전용 키(data-a1R4Key)는 평균 비교용으로 그대로 둔다.
check('js: R4 분야 행도 data-a1-key(D01~D08)로 연결 문항 필터 — 기존 LINK 재사용 · data-a1R4Key 유지', /r4topic\.dataset\.a1Key\s*=\s*r4key/.test(js) && js.includes('r4topic.dataset.a1R4Key') &&
  js.includes("if (topic.tagName === 'DETAILS' && !e.target.closest('summary')) return;"));
check('js: R4 카드 범례는 R4 출처 사용 — ensureAvgLegend 3번째 인자 r4/b/p · legendNote', js.includes("ensureAvgLegend(wrap, year, r4Chart ? 'r4' : 'b')") &&
  js.includes("ensureAvgLegend(wrap, year, 'p')") && js.includes('function legendNote(year, variant)'));
check('js: R4 범례 n 안내 — 분야마다 n이 다름(교직 자율성과 역할 n 1,085 …)', js.includes('괄호 안 n은 그 분야의 전국 평균에 쓰인 유효 학교 수입니다. 분야마다 n이 다릅니다(') &&
  js.includes("LABEL[k] + ' n ' + NATIONAL_N_2026_R4[k].toLocaleString('ko-KR')"));
check('js: 작은 안내 텍스트는 기본 접힘 <details class="a1-avg-legend-more"> 안에 원문 보존(출처·n 안내)', js.includes('<details class="a1-avg-legend-more">') &&
  js.includes('<summary class="a1-avg-legend-toggle">평균 기준 설명 보기</summary>') && js.includes('<p class="a1-avg-source"><b>전국 평균 기준</b> ') &&
  !js.includes('class="a1-avg-legend-more" open'));
check('css: A1에서 .db-header를 숨기지 않는다 — display:grid 열 헤더(전국·시도·학교규모)', !/\.db-layout \.db-header \{\s*display: none;/.test(css) &&
  css.includes('html[data-report-a1="on"] #reportA1CenterCharts .db-layout .db-header {\n  display: grid;') && css.includes('.db-layout .db-header .db-refs'));
check('css: 헤더 3열 .db-refs = 칩과 같은 repeat(3,1fr) · 2025 카드 헤더 좌우 8px 안쪽 정렬 · 말줄임', css.includes('html[data-report-a1="on"] #reportA1CenterCharts .db-layout .db-header .db-refs {\n  grid-template-columns: repeat(3, minmax(0, 1fr));') &&
  css.includes('html[data-report-a1="on"] #reportA1CenterCharts .a1-chart-card[data-a1-year="2025"] .db-layout .db-header {\n  margin-left: 8px;\n  margin-right: 8px;\n}') &&
  css.includes('text-overflow: ellipsis;'));
check('css: 범례 접힘 토글 스타일(a1-avg-legend-more/toggle/detail) · a1-avg-source 줄바꿈 허용(가로 잘림 0)', css.includes('.a1-avg-legend-more {') &&
  css.includes('.a1-avg-legend-toggle {') && css.includes('.a1-avg-legend-detail {') && css.includes('white-space: normal;'));


// ── 9. criteria5 (#141): 3기준 공개 표 5단계 + 숫자 팝오버 ─────────────────────────
const LEVEL_LABELS = ['매우높음', '높음', '보통', '낮음', '매우낮음'];
const SD_2026 = { T: 8.99, J: 4.74, P: 4.81 };
const jSd = numObj('CRITERIA_LEVEL_SD_2026');
check('js: 5단계 표준편차 상수 T 8.99 · J 4.74 · P 4.81', !!jSd && Object.keys(SD_2026).every(k => Math.abs(jSd[k] - SD_2026[k]) < 1e-9), jSd);
const sdCalc = {};
['T', 'J', 'P'].forEach((k, i) => {
  const vals = PUB.sido.map(r => r[i + 1][0]);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  sdCalc[k] = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1));
});
check('js: σ는 공개 14개 시도 평균값의 표본표준편차(n−1·시도 같은 무게)와 소수 둘째 자리까지 일치',
  ['T', 'J', 'P'].every(k => Math.abs(sdCalc[k] - jSd[k]) < 0.005), { sdCalc, jSd });
const lvlStart = js.indexOf('  var CRITERIA_POP_ID = ');
const lvlEnd = js.indexOf('  function criteriaBandText');
check('js: 5단계 상수·criteriaLevel·criteriaBandText·criteriaMeter 존재', lvlStart > 0 && lvlEnd > lvlStart &&
  js.includes('function criteriaLevel(key, value)') && js.includes('function criteriaBandText(lv)') && js.includes('function criteriaMeter(level)'));
const L = vm.runInNewContext(js.slice(lvlStart, lvlEnd) + '; ({ criteriaLevel: criteriaLevel, levels: CRITERIA_LEVELS_2026, sd: CRITERIA_LEVEL_SD_2026 });', { PUBLIC_CRITERIA_2026: PUB });
check('js: 5단계 라벨·단계 순서(매우높음 5 → 낮음 2 → 매우낮음 1)', JSON.stringify(L.levels.map(l => [l.label, l.level])) ===
  JSON.stringify([['매우높음', 5], ['높음', 4], ['보통', 3], ['낮음', 2], ['매우낮음', 1]]), L.levels);
const expectLevel = (k, v, sd) => {
  const d = v - PUB.national[k][0];
  if (d >= sd) return '매우높음';
  if (d >= sd * 0.5) return '높음';
  if (d > -sd * 0.5) return '보통';
  if (d > -sd) return '낮음';
  return '매우낮음';
};
const mism = [], mismExact = [];
PUB.sido.forEach(r => ['T', 'J', 'P'].forEach((k, i) => {
  const got = L.criteriaLevel(k, r[i + 1][0]).label;
  if (got !== expectLevel(k, r[i + 1][0], SD_2026[k])) mism.push([r[0], k, r[i + 1][0], got]);
  if (got !== expectLevel(k, r[i + 1][0], sdCalc[k])) mismExact.push([r[0], k, r[i + 1][0], got]);
}));
check('js: criteriaLevel이 14개 시도×3기준 42칸을 σ구간(±0.5σ·±1.0σ)대로 분류', mism.length === 0, mism);
check('js: σ를 소수 둘째 자리로 반올림해도 42칸 분류가 같다(정확한 σ와 동일)', mismExact.length === 0, mismExact);
const counts = {};
['T', 'J', 'P'].forEach((k, i) => {
  counts[k] = {}; LEVEL_LABELS.forEach(l => { counts[k][l] = 0; });
  PUB.sido.forEach(r => { counts[k][L.criteriaLevel(k, r[i + 1][0]).label] += 1; });
});
check('js: 5단계 분포 — 시간의 보장 매우높음 3·높음 2·보통 6·낮음 2·매우낮음 1', JSON.stringify(counts.T) === JSON.stringify({ '매우높음': 3, '높음': 2, '보통': 6, '낮음': 2, '매우낮음': 1 }), counts.T);
check('js: 5단계 분포 — 존엄과 자율성 2·3·5·1·3', JSON.stringify(counts.J) === JSON.stringify({ '매우높음': 2, '높음': 3, '보통': 5, '낮음': 1, '매우낮음': 3 }), counts.J);
check('js: 5단계 분포 — 공정하고 투명한 운영 1·5·4·3·1', JSON.stringify(counts.P) === JSON.stringify({ '매우높음': 1, '높음': 5, '보통': 4, '낮음': 3, '매우낮음': 1 }), counts.P);
let minGap = Infinity, minAt = null;
PUB.sido.forEach(r => ['T', 'J', 'P'].forEach((k, i) => {
  const ratio = (r[i + 1][0] - PUB.national[k][0]) / SD_2026[k];
  [0.5, 1.0].forEach(b => { const g = Math.abs(Math.abs(ratio) - b); if (g < minGap) { minGap = g; minAt = [r[0], k, r[i + 1][0], Number(ratio.toFixed(3))]; } });
}));
check('js: 어떤 시도 값도 구간 경계(±0.5σ·±1.0σ)에 붙어 있지 않다(최소 여유 0.03σ 이상)', minGap >= 0.03, { minGap, minAt });

const cellStart = js.indexOf('  function criteriaNationalCell(');
const popStart = js.indexOf('  function criteriaPopContent(');
check('js: 표 마크업 함수(셀·범례)에는 숫자 포맷(toFixed)이 없다 — 점수·n은 팝오버(criteriaPopContent)에서만 만든다',
  cellStart > 0 && popStart > cellStart && !js.slice(cellStart, popStart).includes('toFixed'));
check('js: 시도 셀 버튼 — data-a1-crit-info="sido" · data-a1-sido · data-a1-key · aria-expanded=false · aria-controls=팝오버 · aria-label(시도·기준·단계·점수/유효 학교 수 보기)',
  js.includes('function criteriaSidoCell(sidoName, key, pair)') &&
  js.includes('data-a1-crit-info="sido" data-a1-sido="\' + sidoName + \'" data-a1-key="\' + key + \'"') &&
  js.includes('aria-expanded="false" aria-controls="\' + CRITERIA_POP_ID + \'" aria-label="\' + aria + \'"') &&
  js.includes("' — 점수와 유효 학교 수 보기'"));
check('js: 시도 셀은 글자 라벨 배지 + 5칸 단계 막대 + ⓘ 를 함께 그린다(색만으로 구분하지 않음)',
  js.includes('<span class="a1-crit-badge" data-a1-level="\' + lv.level + \'">\' + lv.label + \'</span>') &&
  js.includes('criteriaMeter(lv.level)') && js.includes('class="a1-crit-glyph" aria-hidden="true">ⓘ'));
check('js: 전국 행 셀은 「기준」 배지 + ⓘ (data-a1-crit-info="national") · 전국 평균 칸에는 단계 없음',
  js.includes('data-a1-crit-info="national"') && js.includes('a1-crit-badge-base">기준<') && !js.includes('criteriaMeter(lv.level)') === false);
check('js: 범례에 5단계 배지 5개 + 「전국 평균 기준 ±0.5σ·±1.0σ 구간 · 표시용(통계적 유의성 아님)」',
  js.includes("'<p class=\"a1-crit-legend\">' + legend") && js.includes('전국 평균 기준 ±0.5σ·±1.0σ 구간 · 표시용(통계적 유의성 아님)') &&
  js.includes('CRITERIA_LEVELS_2026.map(function (l)'));
check('js: 각주 7번째 — 5단계 구간(±0.5σ·±1.0σ) · σ 정의(표본표준편차, 시도 같은 무게) · 값(8.99·4.74·4.81) · 통계적 유의성·우열 아님',
  js.includes('<li>5단계 구간(표시용): 전국 평균에서의 차이를 그 기준 시도 평균값의 표본표준편차 σ로 나눠') &&
  js.includes('시간의 보장 8.99 · 존엄과 자율성 4.74 · 공정하고 투명한 운영 4.81') &&
  js.includes('이 단계는 표시용 구간이며 통계적 유의성이나 시도 간 우열을 뜻하지 않습니다.'));
check('js: 기존 각주 6줄 유지(산식·판본·평균·n 정의·표본 보호·0.0/지원청)', js.includes('<li>산식: 분야별 설계 가중치 합을 100%로 환산한 뒤') &&
  js.includes("'<li>판본 ' + d.edition + ' · 산출 방식 ' + d.method + '</li>'") && js.includes('0.0은 결측이 아니라 실제 0점') &&
  js.includes('표본 보호를 위해 값을 표시하지 않습니다'));

check('js: ⓘ 팝오버 — role="tooltip" · body 끝 fixed · id reportCriteriaInfoPop · hidden 기본', js.includes("critPop.el.setAttribute('role', 'tooltip')") &&
  js.includes("critPop.el.className = 'a1-crit-pop'") && js.includes('D.body.appendChild(critPop.el)') && js.includes('critPop.el.hidden = true'));
check('js: 팝오버 열림 — aria-expanded=true · aria-describedby=reportCriteriaInfoPop · 닫힘은 false로 되돌림', js.includes("btn.setAttribute('aria-expanded', 'true')") &&
  js.includes("btn.setAttribute('aria-describedby', CRITERIA_POP_ID)") && js.includes("btn.setAttribute('aria-expanded', 'false')") && js.includes("btn.removeAttribute('aria-describedby')"));
check('js: 팝오버가 기존 수치를 보여 준다 — 점수(소수 첫째 자리) · 유효 학교 수 n · 전국 평균(둘째 자리) · 차이 · 5단계 구간 설명',
  js.includes("value.toFixed(1) + '점</b>") && js.includes("<span>유효 학교 수</span> <b>n ' + n + '</b>") && js.includes("mu.toFixed(2) + '점</b>") &&
  js.includes("<em>차이 ' + diffText + '점</em></p>") && js.includes('band">5단계 구간: \' + lv.label + \' — \' + criteriaBandText(lv)'));
check('js: 전국 행 팝오버 — 전국 평균(둘째 자리)·n·σ·구간 경계 설명(5단계의 기준값)',
  js.includes("nv[0].toFixed(2) + '점</b>") && js.includes("<span>유효 학교 수</span> <b>n ' + nv[1] + '</b>") && js.includes('5단계 구간의 기준값입니다. σ ') &&
  js.includes('매우높음·매우낮음 ±\' + sd.toFixed(2) + \'점 밖'));
check('js: 팝오버에 통계적 유의성·우열 아님 · 높을수록 부담 큼 안내', js.includes('표시용 구간이며 통계적 유의성·우열을 뜻하지 않습니다. 점수가 높을수록 부담이 큽니다.'));
check('js: 팝오버 닫기 — Esc · 바깥 pointerdown · 포커스 이탈 · 포인터 이탈 · 스크롤 · 리사이즈 · pagehide', js.includes("event.key !== 'Escape'") &&
  js.includes("target.closest('#reportCriteria2026Public [data-a1-crit-info]')") && js.includes("D.addEventListener('focusout'") && js.includes('critPopHideSoon(140)') &&
  js.includes("W.addEventListener('scroll'") && js.includes("W.addEventListener('resize'") && js.includes("W.addEventListener('pagehide'"));
check('js: 셸을 만들 때 팝오버 이벤트를 한 번만 묶는다(initCriteriaPopover · critPop.bound)', js.includes('initCriteriaPopover();') &&
  js.includes("if (critPop.bound || !$('reportCriteria2026Public')) return;"));
check('js: 보호 시도(강원·세종·제주)는 표에 행이 없어 팝오버 트리거도 없다(값·단계 미표시 유지)', !PUB.sido.some(r => PUB.protectedSido.includes(r[0])) &&
  PUB.sido.length === 14 && PUB.protectedSido.join('·') === '강원·세종·제주' && !js.includes("criteriaSidoCell('강원'"));

const lumOf = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrastOf = (a, b) => { const la = lumOf(a), lb = lumOf(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
const CONTRAST_PAIRS = [['#ffffff', '#9a3412'], ['#7c2d12', '#fde4d3'], ['#334155', '#eef2f7'], ['#004f46', '#d5efea'], ['#ffffff', '#00594f'], ['#1d4694', '#eef4ff']];
check('css: 5단계 배지 글자/배경 대비 4.5:1 이상(AA) — 6쌍 최소 7:1 안팎', CONTRAST_PAIRS.every(p => contrastOf(p[0], p[1]) >= 4.5),
  CONTRAST_PAIRS.map(p => [p[1], Number(contrastOf(p[0], p[1]).toFixed(2))]));
check('css: 5단계 배지 색(매우높음 #9a3412 흰 글자 · 높음 #fde4d3/#7c2d12 · 낮음 #d5efea/#004f46 · 매우낮음 #00594f · 기준 #eef4ff)',
  css.includes('.a1-crit-badge[data-a1-level="5"] { background: #9a3412; border-color: #7c2d12; color: #fff; }') &&
  css.includes('.a1-crit-badge[data-a1-level="4"] { background: #fde4d3; border-color: #e5692d; color: #7c2d12; }') &&
  css.includes('.a1-crit-badge[data-a1-level="3"] { background: #eef2f7; border-color: #c3d0e0; color: #334155; }') &&
  css.includes('.a1-crit-badge[data-a1-level="2"] { background: #d5efea; border-color: #2f9e8f; color: #004f46; }') &&
  css.includes('.a1-crit-badge[data-a1-level="1"] { background: #00594f; border-color: #00443c; color: #fff; }') &&
  css.includes('.a1-crit-badge-base { background: #eef4ff; border-color: #c5d6f3; color: #1d4694; }'));
check('css: 셀 버튼·단계 막대·ⓘ·범례 스타일(a1-crit-cell · a1-crit-pip 5단계 채움 · a1-crit-glyph · a1-crit-legend)',
  css.includes('.a1-crit-cell {') && css.includes('min-height: 34px;') && css.includes('.a1-crit-pip {') && css.includes('.a1-crit-glyph {') &&
  css.includes('.a1-crit-legend {') && css.includes('.a1-pub-crit-table td[data-a1-level="5"] .a1-crit-pip.on { background: #9a3412; }') &&
  css.includes('.a1-pub-crit-table td[data-a1-level="1"] .a1-crit-pip.on { background: #00594f; }'));
check('css: 팝오버 — position: fixed · z-index: 1100 · 최대 너비 calc(100vw - 20px) · hidden 규칙 · forced-colors 대비',
  css.includes('.a1-crit-pop {') && css.includes('position: fixed;') && css.includes('z-index: 1100;') &&
  css.includes('width: min(300px, calc(100vw - 20px));') && css.includes('.a1-crit-pop[hidden] { display: none !important; }') &&
  css.includes('@media (forced-colors: active) {'));

console.log('PASS v20270101 report A1 stage-1 contract: ' + passed + ' checks');
