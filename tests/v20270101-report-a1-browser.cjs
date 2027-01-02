'use strict';
/*
 * school-report.html A안 1단계 (2027-01-01 #69961·#69998) + 후속 reporta2 (#70128·#70143·#70154·#70185) Playwright 실측 — 로컬 전용, 외부 네트워크 없음
 *  0) 전국 평균 세로선(|)·주황/초록 막대·범례(2026 B안 11개 · 2025 8분야) · 하단 ‘3기준·8분야’(1440/390·Lv.1/Lv.0) ·
 *     #reportFacilities ‘한눈에 보는 학교’ 채워진 예시(2025 공개 선택값 모의) · 시안 색감·스크린샷
 *  0b) report3c1: 전국 평균선 기준·분야별 유효 학교 수 n 병기(라벨·툴팁·aria·범례) · 2026 3기준 전국·시도
 *      공개 표(#reportCriteria2026Public, 접힘·Lv.0에서도 표시·n>=15 시도 14개·보호 3개) · 값 없는 항목은 세로선 없음
 *  0c) criteria5 (#141): 3기준 공개 표 시도 값을 전국 평균 기준 5단계 배지(매우높음~매우낮음)로 · 점수·n은
 *      ⓘ 팝오버(#reportCriteriaInfoPop, 클릭·호버·포커스·Esc·바깥 클릭)로 · 표 본문에 숫자 없음
 *  1) 1440px Lv.1 (모의 kr3x8 + 2025 분야별 지수): 데스크탑 3열 · 3기준·8분야 클릭 → 연결 문항 필터/해제 ·
 *     연도 탭(2026·2025·2024·2023·전체) · 문항 검색 · 만족도 별점/계속 근무 의향 · 지표 해석 가이드
 *  2) 1440px Lv.0: 3열 + 가운데/오른쪽 Lv.1 잠금 카드 · 보호 문항 0 · 인증 버튼은 기존 인증 흐름 재사용
 *  3) 390px Lv.1: 모바일 3탭(기본카드/3기준·8분야/역대 설문) · 탭 자동 전환 · 필터 + 검색 · 위젯 z-index
 *  4) 390px Lv.0: 3탭 + 잠금 · 보호 문항 0
 * usage: node tests/v20270101-report-a1-browser.cjs [screenshotDir]
 */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), origin = 'https://preview.invalid';
const SHOTS = process.argv[2] || '';
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); throw new Error(name); }
  total += 1;
};

const allow = new Set(['beagu-school-subscription-v1', 'beagu-game-rank-ui-v12304', 'beagu-game-rank-snapshot-v12304', 'beagu-game-medal-placement-v12304',
  'beagu-game-medals-v12304', 'beagu-honor-core-v12310', 'beagu-honor-ui-v12311', 'beagu-first-participation-v1', 'beagu-region-honor-v1', 'school-search-card-v1',
  'master-percentiles-v1.2', 'beagu-card-report-analysis-v1', 'beagu-report-action-dock-v1', 'beagu-detail-rails-v1', 'beagu-rotary-picker-v1',
  '2026-approved-question-results', '2026-questionnaire-options-v1.2', 'public-school-basics-2026-v1', 'beagu-survey-fold-v1',
  'beagu-school-stars-v1', 'historical-questionnaire-choices', 'historical-original-questions', 'beagu-history-question-v1', 'school-facilities-v11126',
  'beagu-report-a1-layout-v1', 'beagu-dwell-ball-v1', 'beagu-bolly-widget-v1', 'beagu-first-visit-tour-v1']);

const DOMAINS_NEW = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const DOMAINS_OLD = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
const CRITERIA = ['시간의 보장', '존엄과 자율성', '공정하고 투명한 운영'];

async function open(browser, width, tier, opts = {}) {
  const school_id = 'X123456';
  const school = { school_id, school_name: '가상봄초등학교', address: '강원특별자치도 가상시 봄길 12', support_office: '가상솔교육지원청', sido: '강원', establishment: '공립', status: '운영' };
  const axis = [54, 62, 74];
  const q49 = [{ questionId: 'Q49', row: 0, values: ['그렇다'] }, { questionId: 'Q49', row: 1, values: ['그렇다'] }];
  const kr3x8 = { year: 2026, school_id, status: 'APPROVED', access_level: 1, formula: 'KR-3x8-C1-20261227-1643', variant: 'B',
    edition: '2026:3847:1188', computed_on: '2026-12-27', method: 'B-2026-EDIT-20261227-v1', batch: 'af8b'.repeat(16),
    items: (opts.items || [['T', 48], ['J', 55], ['P', 62], ['D01', 22], ['D02', 37], ['D03', 44], ['D04', 61], ['D05', 28], ['D06', 72], ['D07', 33], ['D08', 58]])
      .map(([key, value]) => ({ key, value, status: 'APPROVED' })) };
  const metrics2025 = DOMAINS_NEW.map((_, i) => ({ group: '2025년 조사 영역별 점수 · 응답 표본 참고', label: DOMAINS_OLD[i], value: (20 + i * 6).toFixed(1) + '점',
    referenceYear: 2025, comparisonKind: 'average',
    comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2025, label: DOMAINS_OLD[i], school: school_id, value: 20 + i * 6, level: 1,
      edition: '2025-CURATED', region: '강원', regional: '중간', national: { p: 50, label: '중간' }, size: '300~599명', sizeYear: 2024, similar: '중간' } }));
  // 2025 공개 선택값(모의) — ‘한눈에 보는 학교’(#reportFacilities)와 2025 본문에 채워지는 예시.
  // 실제 운영 응답이 아니라 harness 전용 가상 학교 데이터다(운영 코드·계약은 그대로).
  const modes2025 = [
    { year: 2025, questionId: 'Q17', modeOption: '② ★★★★☆' },
    { year: 2025, questionId: 'Q01', modeOption: '② 나는 하지 않는데 가끔 누가 한다(자율)' },
    { year: 2025, questionId: 'Q02', modeOption: '③ 2회' },
    { year: 2025, questionId: 'Q11', modeOption: '② 원칙은 있으나 지켜지지 않는다' },
    { year: 2025, questionId: 'Q14', modeOption: '① 수업중인 교사 외의 인력에 의해 여러 장소로 실제로 분리된다' },
    { year: 2025, questionId: 'Q20', modeOption: '② 모든 학년에 연구실이 있다' },
    { year: 2025, questionId: 'Q25', modeOption: '② 자율적이다' },
    { year: 2025, questionId: 'Q36', modeOption: '있다' },
    { year: 2025, questionId: 'Q37', modeOption: '있다' },
    { year: 2025, questionId: 'Q38', modeOption: '있다' },
    { year: 2025, questionId: 'Q39', modeOption: '없다' },
    { year: 2025, questionId: 'Q40', modeOption: '있다' },
    { year: 2025, questionId: 'Q43', modeOption: '있다' },
    { year: 2025, questionId: 'Q45', modeOption: '있다' }
  ];
  const selections2025 = [];
  const data = {
    'data/public-school-basics-2026-v1.json': { version: 'schoolinfo-2026-certified-v1', source_year: 2026, rows: Array.from({ length: 6277 }, (_, i) => [i ? 'Z' + String(i).padStart(6, '0') : school_id, 312, 28, 8, 4]) },
    'data/public-school-reports-v1.json': {},
    'data/public-2023-2025-school-records-v2.json': { schoolIdsByYear: { 2023: [school_id], 2024: [school_id], 2025: [school_id] } },
    'data/public-lv0-percentiles-v1.2.json': { data_version: 'public-lv0-20261120-all-regions-verified-percentiles-v1.4', publication_status: 'LV0_EXISTING_PUBLIC_SCOPE', rows: [{ school_id, percentiles: axis, statuses: axis.map(() => 'EXISTING_PUBLIC_VALUE_PRESERVED') }] },
    'rest/v1/beagu_home_cumulative_stats': [{ participation2026: { year: 2026, scope: 'public_valid_school_participation_v1', status: 'complete', revision: '1'.repeat(32), schoolIds: [school_id] } }]
  };
  const mobile = width <= 768;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 960 }, deviceScaleFactor: 1, hasTouch: mobile, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push('console: ' + msg.text().slice(0, 220)); });
  page.setDefaultTimeout(20000);
  await page.addInitScript(({ school, tier, axis, kr3x8, metrics2025, q49, school_id }) => {
    if (tier) localStorage.setItem('beagu-level-session-v1', 'test-token');
    try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true })); localStorage.setItem('beagu-bolly-quiet-v1', '1'); } catch (e) {}
    window.SUPABASE_URL = 'https://preview.invalid'; window.SUPABASE_PUBLISHABLE_KEY = 'fixture';
    window.__fixture = { kr3x8, metrics2025, q49, school_id };
    window.supabaseClient = { from: table => {
      const data = table === 'schools' ? school : table === 'beagu_2025_empirical_percentiles' ? { national_percentile: axis[2] } : table === 'beagu_school_report_yearly' ? axis.map((percentile, i) => ({ survey_year: 2023 + i, percentile })) : [];
      const query = new Proxy({ then: resolve => resolve({ data, error: null }) }, { get: (t, key) => key in t ? t[key] : () => query }); return query;
    } };
    window.BeaguSchoolLikes = { create() { const b = document.createElement('button'); b.innerHTML = '<span class="school-like-glyph">♡</span><span class="school-like-count">0</span>'; b.className = 'school-like-button'; return b; }, refreshCards() {} };
    window.BeaguSchoolViewCounts = { refreshOne(b) { b.querySelector('strong').textContent = '6'; } };
    window.BeaguOfficialSchoolRankReader = async () => ({ scope: 'verified_complete', categories: { total: [{ schoolId: school.school_id, schoolName: school.school_name, rank: 1, value: 520 }], volleyFastest: [], volleyScore: [], runScore: [] } });
    window.BeaguSchoolGamePoints = { readTotals: async () => new Map([[school.school_id, 520]]), refreshCards() {}, refreshOne() {} };
  }, { school, tier, axis, kr3x8, metrics2025, q49, school_id });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname.slice(1);
    const json = d => route.fulfill({ json: d });
    if (url.origin !== origin) return route.fulfill({ status: 200, body: '', contentType: req.resourceType() === 'stylesheet' ? 'text/css' : 'text/plain' });
    if (p === 'school-report.html') {
      const read = file => fs.readFileSync(path.join(root, file), 'utf8');
      const html = read(p).replace(/<link [^>]*href="(styles\/[.\w-]+\.css)[^"]*"[^>]*>/gi, (tag, css) => '<style>' + read(css) + '</style>')
        .replace(/<script [^>]*src="([^"]?[^"]*)"[^>]*><\/script>/gi, (tag, file) => allow.has(path.basename(file.split('?')[0], '.js')) ? tag : '');
      return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    }
    if (Object.hasOwn(data, p)) return json(data[p]);
    if (/^data\/[.\w-]+\.json$/.test(p) && fs.existsSync(path.join(root, p))) return route.fulfill({ path: path.join(root, p) });
    if (p.startsWith('functions/v1/')) {
      const body = req.postDataJSON() || {};
      if (body.action === 'verify') return json({ level: tier, authKind: tier ? 'personal' : 'none', provisional: false, expires_at: '2099-01-01T00:00:00Z' });
      if (body.action === 'school' && body.scope === 'history') return json({ scope: 'history', school_id, level: tier, edited2026: true, editedPercentile: 86,
        schoolQuestionModes: modes2025, schoolQuestionSelections: selections2025, historyStatus: 'OK',
        rows: [{ year: 2025, access_level: 1, summary: { metrics: metrics2025 } }], participationYears: [2025] });
      if (body.action === 'school') return json({ scope: body.scope, school_id, level: tier, edited2026: true, editedPercentile: 86, schoolQuestionResults2026: q49,
        schoolQuestionModes: [], historyStatus: 'OK', rows: [], participationYears: [2025], ...(tier ? { kr3x8 } : {}) });
      if (body.action === 'percentiles') return json({ honorParticipation2026: { scope: 'approved_registered_edition_membership_v1', basis: 'current_approved_visible_edition', level: 1, year: 2026, status: 'complete_batch', schools: [{ schoolId: school_id, participated: true }] }, housingPricesStatus: 'OK', housingPrices: { [school_id]: 203000000 }, remoteSchoolDesignations2026: {}, septemberParticipationRate2023: { [school_id]: 80 }, septemberParticipationStatus: 'OK', values: {} });
      if (body.action === 'survey_comparisons') return json({ year: body.year, region: body.region, items: {} });
      return json({ ok: true });
    }
    if (/^(styles|js)\/[.\w-]+\.(css|js)$/.test(p) && fs.existsSync(path.join(root, p)) && (!p.endsWith('.js') || allow.has(path.basename(p, '.js')))) return route.fulfill({ path: path.join(root, p) });
    return route.fulfill({ body: '', contentType: p.endsWith('.js') ? 'application/javascript' : 'text/plain' });
  });
  await page.goto(origin + '/school-report.html?school_id=' + school_id);
  await page.waitForFunction(t => (t === 0 ? true : document.querySelector('#tier' + t)?.getAttribute('aria-pressed') === 'true') && !document.querySelector('#mainContent').hidden, tier);
  await page.waitForFunction(() => !!document.querySelector('#reportA1Grid'), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  return { page, errors };
}

const rowState = (page, year) => page.evaluate(y => {
  const b = document.querySelector('#historyYears > details[data-year="' + y + '"] > .report-body');
  if (!b) return null;
  const rows = [...b.querySelectorAll('.question-row')];
  return { total: rows.length,
    hidden: rows.filter(r => r.classList.contains('a1-row-hidden')).length,
    linked: rows.filter(r => r.classList.contains('a1-linked')).map(r => (r.querySelector('.question-code')?.textContent || '').trim()) };
}, year);

const overflowOf = page => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));

// 전국 평균 상수(계약 테스트와 같은 값) — 2026 B안 · 2025 분야별
const AVG_2026 = { T: 38.58, J: 34.42, P: 41.39, D01: 37.50, D02: 36.77, D03: 20.88, D04: 52.22, D05: 41.23, D06: 42.23, D07: 40.43, D08: 27.56 };
const AVG_2025 = { D01: 36.97, D02: 28.50, D03: 24.40, D04: 53.94, D05: 40.93, D06: 36.46, D07: 33.63, D08: 23.16 };
// 2026 B안 전국 평균 유효 학교 수 n (판본 2026:3847:1188 · B-2026-EDIT-20261227-v1) — 기준·분야마다 다르다.
const N_2026 = { T: 791, J: 763, P: 791, D01: 794, D02: 791, D03: 794, D04: 784, D05: 793, D06: 777, D07: 754, D08: 767 };
// 2026 3기준 전국·시도 공개 표(권위 파일 work/three-criteria-2026-public.json · 닷 #2570 일치). 시도는 [평균, n] — n<15인 강원·세종·제주는 보호.
const SIDO_PUBLIC_2026 = [
  ['서울', 33.5, 86, 35.2, 78, 40.4, 87], ['부산', 48.9, 65, 39.4, 65, 44.3, 66], ['대구', 59.4, 21, 40.3, 20, 52.7, 21],
  ['인천', 37.0, 41, 34.6, 41, 43.0, 41], ['광주', 36.8, 18, 27.4, 18, 32.6, 18], ['대전', 26.3, 18, 31.6, 17, 37.8, 18],
  ['울산', 35.6, 16, 37.8, 15, 44.3, 16], ['경기', 34.7, 279, 34.3, 271, 40.7, 279], ['충북', 44.2, 25, 39.0, 23, 44.4, 25],
  ['충남', 34.7, 34, 27.9, 33, 37.2, 34], ['전북', 32.1, 23, 25.4, 23, 37.9, 23], ['전남', 53.0, 26, 38.1, 25, 44.8, 26],
  ['경북', 38.9, 46, 36.3, 42, 45.2, 44], ['경남', 44.4, 56, 33.3, 56, 42.5, 56]
];
const PROTECTED_VALUES = ['30.7', '34.4', '41.9', '31.9', '59.3', '34.1', '38.6'];
const ABOVE_2026 = ['T', 'J', 'P', 'D02', 'D03', 'D04', 'D06', 'D08'];
const BELOW_2026 = ['D01', 'D05', 'D07'];
const ABOVE_2025 = ['D03', 'D05', 'D06', 'D07', 'D08'];
const BELOW_2025 = ['D01', 'D02', 'D04'];
const ORANGE = 'rgb(229, 105, 45)', WARM = 'rgb(183, 71, 20)', TEAL = 'rgb(0, 120, 108)', LINE = 'rgb(12, 34, 69)';

const compareState = page => page.evaluate(() => {
  // #142: 가운데 연도 드롭다운은 한 해 패널만 보여 준다. 2026·2025 비교 측정 동안만 두 패널을 함께 펼쳐 재고 되돌린다.
  const hostC = document.getElementById('reportA1CenterCharts');
  const wasHidden = [...hostC.querySelectorAll(':scope > .a1-year-panel[hidden]')];
  wasHidden.forEach(p => { p.hidden = false; });
  const pick = el => {
    const line = el.querySelector('.a1-avg-line'), track = el.querySelector('.beagu-domain-track');
    const fill = el.querySelector('.beagu-domain-track > span:not(.a1-avg-line)');
    const score = el.querySelector('strong') || el.querySelector('.db-number > b');
    const t = track ? track.getBoundingClientRect() : null, l = line ? line.getBoundingClientRect() : null;
    return { key: el.dataset.a1Key, cmp: el.dataset.a1Compare || null,
      above: el.classList.contains('a1-bar-above'), below: el.classList.contains('a1-bar-below'),
      left: line ? parseFloat(line.style.left) : null,
      lineBg: line ? getComputedStyle(line).backgroundColor : null,
      lineW: l ? Math.round(l.width * 10) / 10 : null, lineH: l ? Math.round(l.height * 10) / 10 : null, trackH: t ? Math.round(t.height * 10) / 10 : null,
      lineOver: !!(l && t && l.top < t.top - 1 && l.bottom > t.bottom + 1),
      fill: fill ? getComputedStyle(fill).backgroundColor : null,
      scoreColor: score ? getComputedStyle(score).color : null,
      label: (el.querySelector('.a1-avg-label')?.textContent || '').trim(),
      n: (el.querySelector('.a1-avg-label')?.getAttribute('data-a1-avg-n') || null),
      lineN: (line?.getAttribute('data-a1-avg-n') || null),
      title: (el.querySelector('.a1-avg-label')?.title || ''),
      aria: el.tagName === 'BUTTON' ? (el.getAttribute('aria-label') || '') : (track ? (track.getAttribute('aria-label') || '') : '') };
  };
  const card = y => document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="' + y + '"]');
  const measured = {
    bars: [...(card('2026')?.querySelectorAll('button.beagu-domain-bar') || [])].map(pick),
    topics: [...(card('2025')?.querySelectorAll('.db-topic') || [])].map(pick),
    legends: [...document.querySelectorAll('#reportA1CenterCharts .a1-avg-legend')].map(l => {
      const keys = l.querySelector('.a1-avg-legend-keys'), d = l.querySelector('.a1-avg-legend-more'), detail = l.querySelector('.a1-avg-legend-detail');
      return { text: l.innerText.replace(/\s+/g, ' ').trim(), full: l.textContent.replace(/\s+/g, ' ').trim(),
        hasDetails: !!d, open: d ? d.open : null, toggle: d ? (d.querySelector('summary')?.textContent || '').trim() : '',
        detailText: detail ? detail.innerText.replace(/\s+/g, ' ').trim() : '',
        keysH: keys ? Math.round(keys.getBoundingClientRect().height) : null, keysCount: keys ? keys.querySelectorAll('.a1-lg').length : 0,
        overflow: l.scrollWidth > l.clientWidth + 1, cw: l.clientWidth, sw: l.scrollWidth };
    })
  };
  wasHidden.forEach(p => { p.hidden = true; });
  return measured;
});

const dockState = page => page.evaluate(() => {
  const box = document.getElementById('reportActionDock');
  const inner = box.querySelector('.report-dock-inner');
  const els = [...inner.children].filter(e => e.getClientRects().length && getComputedStyle(e).display !== 'none');
  const items = els.map(e => {
    const r = e.getBoundingClientRect(), lb = e.querySelector('.report-dock-label');
    const lr = lb ? lb.getBoundingClientRect() : null;
    return { id: e.id || e.className, t: Math.round(r.top), l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height),
      txt: (e.innerText || '').replace(/\s+/g, ' ').trim(), pressed: e.getAttribute('aria-pressed'), locked: e.dataset.locked || null, aria: e.getAttribute('aria-label') || null,
      labelFits: lr ? (lr.left >= r.left - 0.5 && lr.right <= r.right + 0.5) : null, after: getComputedStyle(e, '::after').content };
  });
  const ib = inner.getBoundingClientRect();
  return { visible: !box.hidden && getComputedStyle(box).display !== 'none', cols: getComputedStyle(inner).gridTemplateColumns.split(' ').length,
    items, inner: { l: Math.round(ib.left), r: Math.round(ib.right), w: Math.round(ib.width) },
    sw: document.documentElement.scrollWidth, vw: innerWidth };
});

const nearAvg = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.06;
const cmpSummary = c => ({ bars: c.bars.map(b => [b.key, b.left, b.cmp, b.fill, b.scoreColor]), topics: c.topics.map(t => [t.key, t.left, t.cmp, t.fill, t.scoreColor]) });
const checkComparison = (label, cmp) => {
  ok(label + ' 2026 kr3x8 11개 막대에 전국 평균 세로선(|) — 상수 위치·#0c2245·2px·트랙 위아래 돌출',
    cmp.bars.length === 11 && cmp.bars.every(b => b.key && nearAvg(b.left, AVG_2026[b.key]) && b.lineBg === LINE && b.lineW === 2 && b.lineOver), cmpSummary(cmp));
  ok(label + ' 2026 막대·숫자 주황(평균 초과 8개)·초록(평균 이하 3개)',
    JSON.stringify(cmp.bars.filter(b => b.above).map(b => b.key)) === JSON.stringify(ABOVE_2026) &&
    JSON.stringify(cmp.bars.filter(b => b.below).map(b => b.key)) === JSON.stringify(BELOW_2026) &&
    cmp.bars.every(b => b.cmp === (b.above ? 'above' : 'below') && (b.above ? (b.fill === ORANGE && b.scoreColor === WARM) : (b.below && b.fill === TEAL && b.scoreColor === TEAL))), cmpSummary(cmp));
  ok(label + ' 2026 행 라벨 “전국 평균 XX.X점 (n N)” · aria-label(점수·전국 평균·유효 학교·판정)',
    cmp.bars.find(b => b.key === 'T')?.label === '전국 평균 38.6점 (n 791)' && cmp.bars.find(b => b.key === 'D04')?.label === '전국 평균 52.2점 (n 784)' &&
    cmp.bars.find(b => b.key === 'T')?.aria === '시간의 보장 48.0점, 전국 평균 38.6점 (유효 학교 791곳), 평균보다 부담 큼 · 연결된 설문 문항 보기' &&
    (cmp.bars.find(b => b.key === 'D01')?.aria || '').startsWith('교직 자율성과 역할 22.0점, 전국 평균 37.5점 (유효 학교 794곳), 평균 이하'), cmp.bars.map(b => [b.key, b.label, b.aria]));
  ok(label + ' 2026 11개 막대 모두 자기 전국 평균의 유효 학교 수 n을 라벨·세로선·툴팁에 병기(기준마다 다름: T 791·J 763·P 791)',
    cmp.bars.every(b => b.n === String(N_2026[b.key]) && b.lineN === String(N_2026[b.key]) && b.label === '전국 평균 ' + AVG_2026[b.key].toFixed(1) + '점 (n ' + N_2026[b.key] + ')' &&
      b.title.includes('유효 학교 수 n ' + N_2026[b.key]) && b.aria.includes('전국 평균 ' + AVG_2026[b.key].toFixed(1) + '점 (유효 학교 ' + N_2026[b.key] + '곳)')) &&
    cmp.bars.find(b => b.key === 'J')?.n === '763' && cmp.bars.find(b => b.key === 'P')?.n === '791', cmp.bars.map(b => [b.key, b.label, b.title, b.n, b.lineN]));
  ok(label + ' 2025 분야별 8개 행에도 전국 평균 세로선·주황/초록·라벨·meter aria',
    cmp.topics.length === 8 && cmp.topics.every(t => t.key && nearAvg(t.left, AVG_2025[t.key]) && t.lineBg === LINE && t.lineW === 2 && t.lineOver) &&
    JSON.stringify(cmp.topics.filter(t => t.above).map(t => t.key)) === JSON.stringify(ABOVE_2025) &&
    JSON.stringify(cmp.topics.filter(t => t.below).map(t => t.key)) === JSON.stringify(BELOW_2025) &&
    cmp.topics.every(t => t.cmp === (t.above ? 'above' : 'below') && t.fill === (t.above ? ORANGE : TEAL) && t.scoreColor === (t.above ? WARM : TEAL) &&
      t.label === '전국 평균 ' + AVG_2025[t.key].toFixed(1) + '점' && t.aria.includes('전국 평균 ' + AVG_2025[t.key].toFixed(1) + '점') &&
      t.n === null && t.lineN === null && !t.aria.includes('유효 학교')), cmp.topics.map(t => [t.key, t.label, t.n, t.lineN]));
  const L0 = cmp.legends[0], L1 = cmp.legends[1];
  ok(label + ' 차트 상단 범례(기본 접힘) — 핵심 범례 한 줄(부담 큼·평균 이하·전국 평균) + 「평균 기준 설명 보기」 토글 · 가로 잘림 0',
    cmp.legends.length === 2 &&
    L0.text.includes('우리 학교 점수 vs 전국 평균') && L0.text.includes('평균보다 부담 큼') && L0.text.includes('평균 이하') && L0.text.includes('전국 평균') &&
    L0.text.includes('평균 기준 설명 보기') && L0.hasDetails === true && L0.open === false && L1.open === false &&
    !L0.text.includes('2026 B안 전국 학교 평균') && !L0.text.includes('괄호 안 n은') && !L1.text.includes('2025 전국 평균') &&
    cmp.legends.every(l => l.keysCount === 3 && l.keysH !== null && l.keysH <= 24 && l.overflow === false), cmp.legends);
  ok(label + ' 접힌 범례 안에 원문 보존 — 2026 B안 출처·n 안내(791·763·791) / 2025 출처(괄호 n 안내 없음)',
    L0.full.includes('2026 B안 전국 학교 평균') && L0.full.includes('괄호 안 n은') && L0.full.includes('기준·분야마다 n이 다릅니다') &&
    L0.full.includes('시간의 보장 n 791 · 존엄과 자율성 n 763 · 공정하고 투명한 운영 n 791') &&
    L1.full.includes('2025 전국 평균') && !L1.full.includes('괄호 안 n은'), cmp.legends);
};

// 2026 3기준 전국·시도 공개 표(#reportCriteria2026Public) — 접힘·Lv.0에서도 표시·n>=15 시도 14개·보호 3개
// #141 criteria5: 시도 칸은 전국 평균 기준 5단계 배지(글자 라벨)만 보이고, 점수·n은 ⓘ 팝오버(#reportCriteriaInfoPop)로.
const LEVEL_SD_2026 = { T: 8.99, J: 4.74, P: 4.81 };
const LEVEL_NAT_2026 = { T: 38.58, J: 34.42, P: 41.39 };
const LEVEL_NAMES = ['매우높음', '높음', '보통', '낮음', '매우낮음'];
const LEVEL_NUM = { '매우높음': 5, '높음': 4, '보통': 3, '낮음': 2, '매우낮음': 1 };
const CRIT_KEYS = ['T', 'J', 'P'];
const CRIT_LABEL = { T: '시간의 보장', J: '존엄과 자율성', P: '공정하고 투명한 운영' };
const level2026 = (k, v) => {
  const sd = LEVEL_SD_2026[k], d = v - LEVEL_NAT_2026[k];
  if (d >= sd) return '매우높음';
  if (d >= sd * 0.5) return '높음';
  if (d > -sd * 0.5) return '보통';
  if (d > -sd) return '낮음';
  return '매우낮음';
};
const publicTableState = page => page.evaluate(() => {
  const d = document.getElementById('reportCriteria2026Public');
  if (!d) return null;
  const table = d.querySelector('table.a1-pub-crit-table');
  const cellInfo = td => {
    const btn = td.querySelector('button.a1-crit-cell');
    const badge = btn ? btn.querySelector('.a1-crit-badge') : null;
    const pips = btn ? [...btn.querySelectorAll('.a1-crit-pip')] : [];
    return { level: td.dataset.a1Level || null, label: badge ? badge.textContent.trim() : '', badgeLevel: badge ? badge.dataset.a1Level : null,
      aria: btn ? btn.getAttribute('aria-label') : '', expanded: btn ? btn.getAttribute('aria-expanded') : null,
      popId: btn ? btn.getAttribute('aria-controls') : null, crit: btn ? btn.getAttribute('data-a1-crit-info') : null,
      sido: btn ? (btn.getAttribute('data-a1-sido') || '') : '', key: btn ? (btn.getAttribute('data-a1-key') || '') : '',
      pipsOn: pips.filter(p => p.classList.contains('on')).length, pipsTotal: pips.length,
      glyph: btn ? (btn.querySelector('.a1-crit-glyph')?.textContent || '').trim() : '',
      w: btn ? Math.round(btn.getBoundingClientRect().width) : null, h: btn ? Math.round(btn.getBoundingClientRect().height) : null };
  };
  const rows = [...(table?.querySelectorAll('tbody tr') || [])].map(tr => ({ name: (tr.querySelector('th')?.textContent || '').trim(), cells: [...tr.querySelectorAll('td')].map(cellInfo) }));
  const box = d.querySelector('.a1-pub-crit-body');
  return {
    tag: d.tagName, open: d.open, visible: !!(d.getClientRects().length && getComputedStyle(d).display !== 'none'),
    warpHidden: document.getElementById('reportA1ColCenter') ? getComputedStyle(document.getElementById('reportA1ColCenter')).display === 'none' : null,
    summary: (d.querySelector('summary')?.textContent || '').replace(/\s+/g, ' ').trim(),
    head: [...(table?.querySelectorAll('thead th') || [])].map(th => th.textContent.replace(/\s+/g, ' ').trim()),
    rows, text: (table?.textContent || '').replace(/\s+/g, ' '),
    tbodyText: (table?.querySelector('tbody')?.textContent || '').replace(/\s+/g, ' '),
    allText: (d.textContent || '').replace(/\s+/g, ' '),
    caption: (table?.querySelector('caption')?.textContent || '').trim(),
    legend: [...d.querySelectorAll('.a1-crit-legend .a1-crit-badge')].map(b => ({ label: b.textContent.trim(), level: b.dataset.a1Level })),
    legendText: (d.querySelector('.a1-crit-legend')?.textContent || '').replace(/\s+/g, ' ').trim(),
    protectedNote: (d.querySelector('.a1-pub-crit-protected')?.textContent || '').trim(),
    notes: [...d.querySelectorAll('.a1-pub-crit-notes li')].map(li => li.textContent.trim()),
    inCenter: !!d.closest('#reportA1ColCenter'),
    tableW: table ? Math.round(table.getBoundingClientRect().width) : null,
    boxW: box ? Math.round(box.getBoundingClientRect().width) : null,
    bodyOverflow: table ? table.scrollWidth - table.clientWidth : null,
    pop: (() => { const p = document.getElementById('reportCriteriaInfoPop'); return p ? { hidden: p.hidden, role: p.getAttribute('role'), text: (p.textContent || '').replace(/\s+/g, ' ').trim() } : null; })()
  };
});
const popState = page => page.evaluate(() => {
  const p = document.getElementById('reportCriteriaInfoPop');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  const active = document.querySelector('#reportCriteria2026Public button.a1-crit-cell[aria-expanded="true"]');
  return { exists: true, hidden: p.hidden, role: p.getAttribute('role'), id: p.id, text: (p.textContent || '').replace(/\s+/g, ' ').trim(),
    pos: getComputedStyle(p).position, z: getComputedStyle(p).zIndex, w: Math.round(r.width), h: Math.round(r.height),
    inView: r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1,
    overflowX: p.scrollWidth - p.clientWidth, sw: document.documentElement.scrollWidth, vw: innerWidth,
    active: active ? { aria: active.getAttribute('aria-label'), describedby: active.getAttribute('aria-describedby'), expanded: active.getAttribute('aria-expanded') } : null };
});
const checkPublicTable = async (label, page) => {
  const closed = await publicTableState(page);
  ok(label + ' 공개 표 #reportCriteria2026Public: 가운데 열 안 접힘 <details>로 존재(기본 닫힘)', !!closed && closed.tag === 'DETAILS' && closed.inCenter && closed.open === false &&
    closed.summary.includes('2026 3기준 전국·시도 평균 표 보기') && closed.summary.includes('전국 + 14개 시도'), closed && { summary: closed.summary, open: closed.open });
  await page.locator('#reportCriteria2026Public > summary').click();
  await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
  const t = await publicTableState(page);
  ok(label + ' 공개 표 머리글 — 시도 · 시간의 보장 T · 존엄과 자율성 J · 공정하고 투명한 운영 P', JSON.stringify(t.head) === JSON.stringify(['시도', '시간의 보장 T', '존엄과 자율성 J', '공정하고 투명한 운영 P']), t.head);
  ok(label + ' 공개 표 행 = 전국 + 시도 14개(n>=15)', t.rows.length === 15 && t.rows[0].name === '전국' && JSON.stringify(t.rows.slice(1).map(r => r.name)) === JSON.stringify(SIDO_PUBLIC_2026.map(r => r[0])), t.rows.map(r => r.name));
  ok(label + ' 공개 표 본문(tbody)에 숫자 0개 — 점수·n은 표가 아니라 ⓘ 팝오버로', !/\d/.test(t.tbodyText), t.tbodyText.slice(0, 240));
  ok(label + ' 전국 행은 「기준」 배지 + ⓘ(단계·단계막대 없음) · data-a1-crit-info=national', t.rows[0].cells.length === 3 && t.rows[0].cells.every((c, i) =>
    c.label === '기준' && c.level === null && c.badgeLevel == null && c.pipsTotal === 0 && c.crit === 'national' && c.key === CRIT_KEYS[i] &&
    c.expanded === 'false' && c.popId === 'reportCriteriaInfoPop' && c.glyph === 'ⓘ'), t.rows[0].cells);
  const flat = [];
  t.rows.slice(1).forEach((r, ri) => r.cells.forEach((c, ci) => flat.push({ ...c, name: r.name, key: CRIT_KEYS[ci], value: SIDO_PUBLIC_2026[ri][1 + ci * 2], n: SIDO_PUBLIC_2026[ri][2 + ci * 2] })));
  ok(label + ' 시도 42칸 = 전국 평균 기준 5단계 배지(글자 라벨) — criteriaLevel 계산과 42칸 전부 일치', flat.length === 42 && flat.every(c =>
    c.label === level2026(c.key, c.value) && c.badgeLevel === String(LEVEL_NUM[c.label]) && Number(c.level) === LEVEL_NUM[c.label]), flat.filter(c => c.label !== level2026(c.key, c.value)).slice(0, 5));
  ok(label + ' 시도 42칸 = 5칸 단계 막대(채운 칸 수 = 단계) + ⓘ · 색만이 아니라 글자 라벨 병기', flat.every(c =>
    c.pipsTotal === 5 && c.pipsOn === LEVEL_NUM[c.label] && c.glyph === 'ⓘ' && LEVEL_NAMES.includes(c.label)), flat.filter(c => !(c.pipsTotal === 5 && c.pipsOn === LEVEL_NUM[c.label])).slice(0, 5));
  ok(label + ' 시도 셀 aria-label = 「시도 기준 단계 — 점수와 유효 학교 수 보기」·aria-controls=reportCriteriaInfoPop·aria-expanded=false', flat.every(c =>
    c.aria === c.name + ' ' + CRIT_LABEL[c.key] + ' ' + c.label + ' — 점수와 유효 학교 수 보기' && c.expanded === 'false' && c.popId === 'reportCriteriaInfoPop' &&
    c.crit === 'sido' && c.sido === c.name), flat.filter(c => !c.aria.endsWith('점수와 유효 학교 수 보기')).slice(0, 4));
  ok(label + ' 시도 셀 버튼 터치 영역(너비 40px·높이 30px 이상)', flat.every(c => c.w >= 40 && c.h >= 30), flat.filter(c => !(c.w >= 40 && c.h >= 30)).slice(0, 4));
  const dist = k => { const m = {}; LEVEL_NAMES.forEach(x => { m[x] = flat.filter(c => c.key === k && c.label === x).length; }); return m; };
  ok(label + ' 5단계 분포 — 시간의 보장 3·2·6·2·1 / 존엄과 자율성 2·3·5·1·3 / 공정하고 투명한 운영 1·5·4·3·1',
    JSON.stringify(LEVEL_NAMES.map(x => dist('T')[x])) === JSON.stringify([3, 2, 6, 2, 1]) &&
    JSON.stringify(LEVEL_NAMES.map(x => dist('J')[x])) === JSON.stringify([2, 3, 5, 1, 3]) &&
    JSON.stringify(LEVEL_NAMES.map(x => dist('P')[x])) === JSON.stringify([1, 5, 4, 3, 1]), { T: dist('T'), J: dist('J'), P: dist('P') });
  ok(label + ' 대표 칸 — 서울 T 낮음 · 대구 T 매우높음 · 대전 T 매우낮음 · 경기 T 보통 · 부산 J 매우높음 · 충북 J 높음 · 인천 P 보통 · 광주 P 매우낮음',
    flat.find(c => c.name === '서울' && c.key === 'T').label === '낮음' && flat.find(c => c.name === '대구' && c.key === 'T').label === '매우높음' &&
    flat.find(c => c.name === '대전' && c.key === 'T').label === '매우낮음' && flat.find(c => c.name === '경기' && c.key === 'T').label === '보통' &&
    flat.find(c => c.name === '부산' && c.key === 'J').label === '매우높음' && flat.find(c => c.name === '충북' && c.key === 'J').label === '높음' &&
    flat.find(c => c.name === '인천' && c.key === 'P').label === '보통' && flat.find(c => c.name === '광주' && c.key === 'P').label === '매우낮음');
  ok(label + ' 범례 = 5단계 배지(매우높음~매우낮음) + 「전국 평균 기준 ±0.5σ·±1.0σ 구간 · 표시용(통계적 유의성 아님)」',
    JSON.stringify(t.legend.map(l => l.label)) === JSON.stringify(LEVEL_NAMES) && JSON.stringify(t.legend.map(l => l.level)) === JSON.stringify(['5', '4', '3', '2', '1']) &&
    t.legendText.includes('전국 평균 기준 ±0.5σ·±1.0σ 구간') && t.legendText.includes('표시용(통계적 유의성 아님)'), t.legend);
  ok(label + ' 캡션 — 전국 평균 기준 5단계(표시용)·높을수록 부담·단계를 누르면 점수와 n',
    t.caption.includes('점수가 높을수록 부담이 큽니다') && t.caption.includes('전국 평균을 기준으로 나눈 5단계(표시용)') &&
    t.caption.includes('단계를 누르면 점수와 유효 학교 수 n이 보입니다'), t.caption);
  ok(label + ' 공개 표: 강원·세종·제주는 보호/미표시 — 이름만 안내하고 값·단계를 노출하지 않는다',
    t.protectedNote.includes('강원·세종·제주') && t.protectedNote.includes('15곳 미만') && t.protectedNote.includes('표시하지 않습니다') &&
    !t.rows.some(r => ['강원', '세종', '제주'].includes(r.name)) && !new RegExp('(?:' + PROTECTED_VALUES.map(v => v.replace('.', '\\.')).join('|') + ')(?!\\d)').test(t.text), { note: t.protectedNote, text: t.text.slice(0, 260) });
  ok(label + ' 공개 표 각주 7줄 — 기존 6줄(산식·판본·평균·n 정의·보호·0.0/지원청) 유지 + 5단계 구간(σ 8.99·4.74·4.81·통계적 유의성·우열 아님)',
    t.notes.length === 7 && t.notes[0].includes('산식') && t.notes[1].includes('2026:3847:1188') && t.notes[1].includes('B-2026-EDIT-20261227-v1') &&
    t.notes[2].includes('학교 동일가중') && t.notes[2].includes('소수 첫째 자리') && t.notes[2].includes('전국은 둘째 자리') && t.notes[2].includes('시도 평균이 아니라 학교별 점수에서 바로 계산') &&
    t.notes[3].includes('기준마다 유효 학교 수(n)가 다릅니다') && t.notes[4].includes('15곳 이상일 때만') && t.notes[5].includes('0.0은 결측이 아니라 실제 0점') && t.notes[5].includes('교육지원청') &&
    t.notes[6].includes('5단계 구간(표시용)') && t.notes[6].includes('표본표준편차') && t.notes[6].includes('시간의 보장 8.99 · 존엄과 자율성 4.74 · 공정하고 투명한 운영 4.81') &&
    t.notes[6].includes('통계적 유의성이나 시도 간 우열을 뜻하지 않습니다'), t.notes);
  ok(label + ' 공개 표 가로 넘침 없음(표 너비 <= 본문 상자)', t.bodyOverflow !== null && t.bodyOverflow <= 1 && t.tableW <= t.boxW + 1, { tableW: t.tableW, boxW: t.boxW, bodyOverflow: t.bodyOverflow });

  // ── ⓘ 팝오버: 서울 T(낮음) 클릭 → 점수 33.5 · n 86 · 전국 평균 38.58 · 차이 -5.1 · 구간 설명 ──
  const seoulT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="서울 시간의 보장"]';
  const daeguT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="대구 시간의 보장"]';
  const natT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="전국 평균 시간의 보장"]';
  await page.locator(seoulT).click();
  await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
  const p1 = await popState(page);
  ok(label + ' ⓘ 팝오버(서울 T) — role=tooltip · position:fixed · z 1100 · 화면 안 · 가로 넘침 0 · aria-expanded=true · aria-describedby=reportCriteriaInfoPop',
    p1 && !p1.hidden && p1.role === 'tooltip' && p1.pos === 'fixed' && p1.z === '1100' && p1.inView && p1.overflowX <= 1 && p1.sw <= p1.vw + 1 &&
    p1.active && p1.active.expanded === 'true' && p1.active.describedby === 'reportCriteriaInfoPop', p1);
  ok(label + ' ⓘ 팝오버(서울 T) — 기존 수치(점수 33.5점 · n 86) · 전국 평균 38.58점 · 차이 -5.1점 · 구간 「낮음」 · σ 8.99 · 통계적 유의성 아님',
    p1.text.includes('서울 · 시간의 보장') && p1.text.includes('낮음') && p1.text.includes('점수 33.5점') && p1.text.includes('유효 학교 수 n 86') &&
    p1.text.includes('전국 평균 38.58점') && p1.text.includes('차이 -5.1점') && p1.text.includes('5단계 구간: 낮음 — 전국 평균보다 0.5σ ~ 1.0σ 낮음') &&
    p1.text.includes('σ 8.99') && p1.text.includes('통계적 유의성·우열을 뜻하지 않습니다') && p1.text.includes('점수가 높을수록 부담이 큽니다'), p1.text);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
  const pClosed = await popState(page);
  ok(label + ' Esc → 팝오버 닫힘 · aria-expanded=false · aria-describedby 제거', pClosed.hidden && pClosed.active === null &&
    await page.locator(seoulT).getAttribute('aria-expanded') === 'false' && await page.locator(seoulT).getAttribute('aria-describedby') === null, pClosed);

  // 전국 평균 셀 팝오버(기준값): 전국 평균 T 38.58 · n 791
  await page.locator(natT).click();
  await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
  const pNat = await popState(page);
  ok(label + ' ⓘ 팝오버(전국 평균 T) — 전국 평균 38.58점 · n 791 · 5단계 구간의 기준값 · σ 8.99 구간 경계',
    pNat.text.includes('전국 평균 · 시간의 보장') && pNat.text.includes('점수 38.58점') && pNat.text.includes('유효 학교 수 n 791') &&
    pNat.text.includes('5단계 구간의 기준값입니다') && pNat.text.includes('σ 8.99') && pNat.text.includes('보통 ±4.50점 안') && pNat.inView, pNat.text);
  await page.locator('#reportCriteria2026Public caption').click();
  await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
  ok(label + ' 바깥 클릭 → 팝오버 닫힘(표는 열린 채 유지)', await page.evaluate(() => document.getElementById('reportCriteria2026Public').open && document.getElementById('reportCriteriaInfoPop').hidden));

  // 다른 셀(대구 T → 매우높음): 팝오버 내용이 그 셀의 수치로 바뀐다 — 59.4점 · n 21 · 차이 +20.8점
  await page.locator(daeguT).click();
  await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
  const p2 = await popState(page);
  ok(label + ' ⓘ 팝오버(대구 T) — 59.4점 · n 21 · 차이 +20.8점 · 「매우높음 — 전국 평균보다 1.0σ 이상 높음」',
    p2.text.includes('대구 · 시간의 보장') && p2.text.includes('점수 59.4점') && p2.text.includes('유효 학교 수 n 21') && p2.text.includes('차이 +20.8점') &&
    p2.text.includes('5단계 구간: 매우높음 — 전국 평균보다 1.0σ 이상 높음') && p2.active && p2.active.aria.startsWith('대구 시간의 보장'), p2.text);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);

  if (page.viewportSize().width > 768) {
    // 마우스 호버(데스크탑) → 열림, 포인터가 벗어나면 닫힘
    await page.locator(seoulT).hover();
    await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
    const hov = await popState(page);
    ok(label + ' 마우스 호버(데스크탑) → ⓘ 팝오버 열림(서울 시간의 보장 33.5점)', !hov.hidden && hov.text.includes('서울 · 시간의 보장') && hov.text.includes('33.5점') && hov.inView, hov.text);
    await page.mouse.move(3, 3);
    await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden, null, { timeout: 3000 });
    ok(label + ' 포인터가 벗어나면 팝오버가 닫힌다', await page.evaluate(() => document.getElementById('reportCriteriaInfoPop').hidden && document.querySelectorAll('#reportCriteria2026Public button[aria-expanded="true"]').length === 0));
    await page.mouse.move(700, 400);
  }

  await page.locator('#reportCriteria2026Public > summary').click();
  await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
  return t;
};

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    /* ── 1. 1440px Lv.1 ─────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 1440, 1);
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts button.beagu-domain-bar').length === 11, null, { timeout: 20000 });
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .db-topic').length === 8, null, { timeout: 20000 });

      // 데스크탑 3열
      const cols = await page.evaluate(() => {
        const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, w: b.width, h: b.height, d: getComputedStyle(e).display }; };
        return { left: r('#reportA1ColLeft'), center: r('#reportA1ColCenter'), right: r('#reportA1ColRight'),
          tabs: getComputedStyle(document.getElementById('reportA1Tabs')).display,
          gridCols: getComputedStyle(document.getElementById('reportA1Grid')).gridTemplateColumns.split(' ').length };
      });
      ok('1440/Lv1 3열 그리드', cols.gridCols === 3 && cols.left && cols.center && cols.right, cols);
      ok('1440/Lv1 왼쪽·가운데·오른쪽 가로로 나란히(겹침 없음)', cols.left.r <= cols.center.l + 1 && cols.center.r <= cols.right.l + 1 && cols.left.w > 300 && cols.center.w > 300 && cols.right.w > 300 &&
        Math.abs(cols.left.t - cols.center.t) < 40 && Math.abs(cols.center.t - cols.right.t) < 40, cols);
      ok('1440/Lv1 모바일 3탭은 숨김', cols.tabs === 'none', cols.tabs);

      // 가운데: 3기준·8분야 공식 명칭 + 학교 점수 칩 + 2025 분야 카드
      const center = await page.locator('#reportA1ColCenter').innerText();
      ok('1440/Lv1 가운데 3기준 공식 명칭', CRITERIA.every(n => center.includes(n)), center.slice(0, 120));
      ok('1440/Lv1 가운데 8분야 공식 명칭', DOMAINS_NEW.every(n => center.includes(n)));
      ok('1440/Lv1 학교 점수 칩과 연도 칩', center.includes('우리 학교 점수') && center.includes('2026년') && center.includes('2025년'));
      ok('1440/Lv1 2026 kr3x8 막대 11개가 실제 버튼', await page.locator('#reportA1CenterCharts button.beagu-domain-bar').count() === 11);
      ok('1440/Lv1 2026 막대에 연결 문항 안내(버튼 라벨·시각 단서)', await page.locator('#reportA1CenterCharts button.beagu-domain-bar').first().evaluate(el => el.hasAttribute('aria-pressed') && (el.getAttribute('aria-label') || '').includes('연결된 설문 문항 보기') && getComputedStyle(el, '::after').content.includes('연결 문항 보기')));
      // #142(2027-01-02 22:23): #140의 연도별 접힘 아코디언 4개 → 가운데 연도 드롭다운(#reportA1CenterYear, 2026~2023).
      // 기본 2026년만 보이고, 2025년은 드롭다운으로 골라 확인한다. 참고 배지 설명은 「평균 기준 설명 보기」 접힘 안에 그대로다.
      ok('1440/Lv1 연도 드롭다운(2026~2023 · 기본 2026년) · 패널 4개 중 2026년만 보임 · 옛 아코디언 없음',
        await page.locator('#reportA1CenterCharts details.a1-year-panel, #reportA1CenterCharts summary.a1-year-summary').count() === 0 &&
        await page.locator('#reportA1CenterCharts > .a1-year-panel').count() === 4 &&
        JSON.stringify(await page.locator('#reportA1CenterYear option').allTextContents()) === JSON.stringify(['2026년', '2025년', '2024년', '2023년']) &&
        await page.locator('#reportA1CenterYear').inputValue() === '2026' &&
        JSON.stringify(await page.locator('#reportA1CenterCharts > .a1-year-panel').evaluateAll(ps => ps.map(p => p.dataset.a1Year + ':' + p.hidden))) === JSON.stringify(['2026:false', '2025:true', '2024:true', '2023:true']));
      await page.selectOption('#reportA1CenterYear', '2025');
      await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts > .a1-year-panel[data-a1-year="2025"]')?.hidden === false);
      await page.waitForTimeout(300);
      ok('1440/Lv1 2025 선택 → 2025 분야별 카드(항목 8개 + 연결 버튼 8개 + 참고 배지 구분 문구) · 오른쪽 연도 탭도 2025년',
        await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2025"] .db-topic').count() === 8 &&
        await page.locator('#reportA1CenterCharts .a1-topic-jump').count() === 8 &&
        (await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2025"]').textContent()).includes('전국·지역 참고 배지') &&
        (await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2025"]').textContent()).includes('우리 학교 점수가 아닙니다') &&
        await page.locator('#reportA1YearTabs button[aria-selected="true"]').innerText() === '2025년');

      // #142: 2025년을 본 뒤 드롭다운을 2026년으로 되돌려 2026 범례·필터를 이어서 확인한다(compareState는 두 해를 함께 재고 되돌린다).
      await page.selectOption('#reportA1CenterYear', '2026');
      await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts > .a1-year-panel[data-a1-year="2026"]')?.hidden === false);
      await page.waitForTimeout(300);

      // #70128·#70143: 전국 평균 세로선(|) · 주황/초록 · 범례(2026 B안·2025)
      checkComparison('1440/Lv1', await compareState(page));
      {
        const leg = page.locator('#reportA1CenterCharts .a1-avg-legend-more').first();
        await leg.locator('summary').click();
        await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts .a1-avg-legend-more')?.open === true);
        const opened = await page.evaluate(() => { const d = document.querySelector('#reportA1CenterCharts .a1-avg-legend-more'); const l = d.closest('.a1-avg-legend'); return { open: d.open, text: d.innerText.replace(/\s+/g, ' ').trim(), sw: l.scrollWidth, cw: l.clientWidth }; });
        ok('1440/Lv1 범례 토글 펼침 — 출처·n 안내 원문 표시 · 가로 잘림 0', opened.open && opened.text.includes('2026 B안 전국 학교 평균') && opened.text.includes('괄호 안 n은') && opened.text.includes('전국 평균 기준') && opened.sw <= opened.cw + 1, opened);
        await leg.locator('summary').click();
        await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts .a1-avg-legend-more')?.open === false);
      }
      await checkPublicTable('1440/Lv1', page);
      ok('1440/Lv1 2025 참고 배지 안내도 주황·초록 막대 기준으로 갱신(범례 접힘 안에 보존)', (await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2025"] .a1-avg-legend-detail').textContent()).includes('주황·초록 막대'));

      // #70185: #reportDetailJumps · 하단 빠른 메뉴 ‘3기준·8분야’ (데스크탑)
      const jumpLinks = await page.evaluate(() => [...document.querySelectorAll('#reportDetailJumps > a')].map(x => ({ href: x.getAttribute('href'), txt: (x.textContent || '').trim(), aria: x.getAttribute('aria-label') || '' })));
      ok('1440/Lv1 #reportDetailJumps: 기본정보 다음·역대자료 앞에 3기준·8분야', jumpLinks.length === 4 && jumpLinks[0].href === '#reportSchoolBasics' &&
        jumpLinks[1].href === '#reportA1ColCenter' && jumpLinks[1].txt === '3기준·8분야' && jumpLinks[1].aria === '3기준·8분야' && jumpLinks[2].href === '#reportHistory', jumpLinks);
      const dock = await dockState(page);
      ok('1440/Lv1 하단 메뉴 9개가 한 줄 · 3기준·8분야는 기본정보 다음·역대자료 앞 · 라벨 잘림 없음',
        dock.visible && dock.cols === 9 && dock.items.length === 9 && new Set(dock.items.map(i => i.t)).size === 1 &&
        dock.items[0].id === 'reportDockBasic' && dock.items[1].id === 'reportDockMeasures' && dock.items[2].id === 'reportDockHistory' &&
        dock.items[1].aria === '3기준·8분야' && dock.items[1].locked === 'false' && dock.items[1].pressed === 'false' &&
        dock.items.every(i => i.labelFits !== false && i.l >= dock.inner.l - 1 && i.r <= dock.inner.r + 1) && dock.sw <= dock.vw + 1, dock);
      await page.locator('#reportDockMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1ColCenter').classList.contains('a1-jump-flash'));
      await page.waitForTimeout(120);
      const jumped = await page.evaluate(() => { const c = document.getElementById('reportA1ColCenter').getBoundingClientRect(); return { top: Math.round(c.top), flash: document.getElementById('reportA1ColCenter').classList.contains('a1-jump-flash'), sw: document.documentElement.scrollWidth, vw: innerWidth }; });
      // #140(2027-01-02): 2025년 차트가 접혀 문서가 짧아진 만큼, 스크롤이 문서 끝에 닿으면 가운데 열 윗선이
      // 화면 맨 위(0)까지 못 가고 남은 거리만큼(≤70px) 아래에서 멈춘다 — 상단 정렬 의도는 그대로 통과로 본다.
      ok('1440/Lv1 하단 3기준·8분야 클릭 → 가운데 열 상단 정렬 + 강조 + 넘침 0', jumped.top >= -2 && jumped.top <= 70 && jumped.flash && jumped.sw <= jumped.vw + 1, jumped);
      ok('1440/Lv1 하단 3기준·8분야는 모바일 탭이 아니므로 눌림(aria-pressed) 표시 없음', await page.locator('#reportDockMeasures').getAttribute('aria-pressed') === 'false');

      // 오른쪽: 연도 탭·검색·기본 2026 본문·만족도 별점/계속 근무 의향
      const yearTabs = await page.locator('#reportA1YearTabs button').allTextContents();
      ok('1440/Lv1 연도 탭 2026·2025·2024·2023·전체', JSON.stringify(yearTabs) === JSON.stringify(['2026년', '2025년', '2024년', '2023년', '전체']), yearTabs);
      ok('1440/Lv1 기본 연도 탭 2026년 선택', await page.locator('#reportA1YearTabs button[aria-selected="true"]').innerText() === '2026년');
      ok('1440/Lv1 문항 검색 입력', (await page.locator('#reportA1Search').getAttribute('placeholder')).includes('문항 검색'));
      ok('1440/Lv1 기본으로 2026년 본문만 열림', JSON.stringify(await page.locator('#historyYears > details[open]').evaluateAll(n => n.map(x => x.dataset.year))) === JSON.stringify(['2026']));
      const outcomes = page.locator('#reportOutcomes-2026');
      ok('1440/Lv1 학교 만족도 5개 별점 보존', await outcomes.locator('[data-beagu-star-rating]').count() === 1 &&
        await outcomes.locator('[data-beagu-star-rating] svg path').count() === 5 && await outcomes.locator('[data-beagu-star-rating]').getAttribute('data-beagu-star-rating') === '4');
      const outcomesText = (await outcomes.innerText()).replace(/\s+/g, ' ');
      ok('1440/Lv1 별점 응답 경향 라벨·계속 근무 의향 글자 보기 보존', outcomesText.includes('응답 경향 · 그렇다') && outcomesText.includes('근무 지속 의향') && outcomesText.includes('그렇다'), outcomesText.slice(0, 160));
      ok('1440/Lv1 2026 본문에 응답 경향·별점 안내 유지', (await page.locator('#historyYears [data-year="2026"] > .report-body').innerText()).includes('별점은 응답 경향'));

      // 3기준·8분야 클릭 → 연결 문항 필터
      await page.locator('#reportA1CenterCharts button.beagu-domain-bar[data-a1-key="D06"]').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      ok('1440/Lv1 필터 바 문구(교외 체험학습·2026·2문항)', (await page.locator('#reportA1FilterBar').innerText()).replace(/\s+/g, ' ').includes('‘교외 체험학습’ 연결 문항 · 2026년 · 2문항'));
      ok('1440/Lv1 클릭한 항목 aria-pressed', await page.locator('#reportA1CenterCharts button.beagu-domain-bar[data-a1-key="D06"]').getAttribute('aria-pressed') === 'true');
      const filtered = await rowState(page, 2026);
      ok('1440/Lv1 연결 문항 Q34·Q35만 남기고 하이라이트', filtered.hidden === 48 && JSON.stringify(filtered.linked) === JSON.stringify(['Q34', 'Q35']), filtered);
      ok('1440/Lv1 연결 문항 행 배경 하이라이트 클래스', await page.locator('#historyYears [data-year="2026"] .question-row.a1-linked').count() === 2);
      ok('1440/Lv1 다른 연도(2025)는 영향 없음(50문항 그대로)', (await rowState(page, 2025)).hidden === 0);

      // 전체 문항 보기(필터 해제)
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      const restored = await rowState(page, 2026);
      ok('1440/Lv1 전체 문항 보기로 필터 해제(50문항 복귀)', restored.hidden === 0 && restored.linked.length === 0, restored);
      ok('1440/Lv1 해제 후 aria-pressed false', await page.locator('#reportA1CenterCharts button.beagu-domain-bar[data-a1-key="D06"]').getAttribute('aria-pressed') === 'false');

      // 연도 탭 전환
      await page.locator('#reportA1YearTabs button[data-a1-year="2025"]').click();
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2025"]');
      ok('1440/Lv1 2025년 탭: 2025년 본문 표시', (await page.locator('#historyYears [data-year="2025"] > .report-body').innerText()).includes('2025년 근무·교육활동'));
      ok('1440/Lv1 2025년 탭 선택 표시', await page.locator('#reportA1YearTabs button[aria-selected="true"]').innerText() === '2025년');
      ok('1440/Lv1 2025 Q17 만족도 별점 칸 보존', await page.locator('#historyYears [data-year="2025"] [data-beagu-star-rating]').count() >= 1);

      await page.locator('#reportA1YearTabs button[data-a1-year="all"]').click();
      await page.waitForFunction(() => document.querySelectorAll('#historyYears > details[open]').length === 4, null, { timeout: 20000 });
      await page.waitForFunction(() => [2026, 2025, 2024, 2023].every(y => (document.querySelector('#historyYears > details[data-year="' + y + '"] > .report-body')?.querySelectorAll('.question-row').length || 0) > 10), null, { timeout: 20000 });
      const allRows = {};
      for (const y of [2026, 2025, 2024, 2023]) allRows[y] = (await rowState(page, y)).total;
      ok('1440/Lv1 전체 탭: 4개 연도 본문(50+50+14+14=128문항)', allRows[2026] === 50 && allRows[2025] === 50 && allRows[2024] === 14 && allRows[2023] === 14, allRows);

      // 문항 검색 즉시 필터링
      await page.locator('#reportA1Search').fill('조퇴');
      await page.waitForFunction(() => (document.getElementById('reportA1SearchStatus')?.textContent || '').includes('5문항'), null, { timeout: 10000 });
      const search = { status: await page.locator('#reportA1SearchStatus').innerText() };
      for (const y of [2026, 2025, 2024, 2023]) search[y] = (await rowState(page, y)).total;
      ok('1440/Lv1 문항 검색(조퇴): 4개년 5문항으로 즉시 필터', search[2026] === 1 && search[2025] === 2 && search[2024] === 1 && search[2023] === 1 && search.status.includes('‘조퇴’ 검색 결과 5문항'), search);
      await page.locator('#reportA1SearchClear').click();
      await page.waitForFunction(() => document.getElementById('reportA1SearchStatus').hidden && [2026, 2025, 2024, 2023].every(y => document.querySelector('#historyYears > details[data-year="' + y + '"] > .report-body').querySelectorAll('.question-row').length > 10), null, { timeout: 10000 });
      ok('1440/Lv1 검색 지우기 → 전체 문항 복귀', true);

      // 지표 해석 가이드(오른쪽 패널 머리로 옮긴 기존 버튼)
      await page.locator('#comparisonHelp').click();
      await page.waitForFunction(() => document.getElementById('infoDialog').open);
      ok('1440/Lv1 지표 해석 가이드 대화상자 열림', await page.locator('#infoDialog').isVisible());
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('infoDialog').open);

      // 위젯 z-index 충돌 0
      const z = await page.evaluate(() => {
        const w = document.getElementById('beaguBwRoot');
        return { widget: w ? getComputedStyle(w).zIndex : null, tabs: getComputedStyle(document.getElementById('reportA1Tabs')).zIndex, grid: getComputedStyle(document.getElementById('reportA1Grid')).zIndex };
      });
      ok('1440/Lv1 볼리 위젯(z 2000)보다 아래 z-index', Number(z.widget) >= 2000 && (z.tabs === 'auto' || Number(z.tabs) <= 10) && (z.grid === 'auto' || Number(z.grid) <= 10), z);

      const ov = await overflowOf(page);
      ok('1440/Lv1 가로 넘침 0', ov.sw <= ov.vw + 1, ov);

      // #70154: 왼쪽 ‘한눈에 보는 학교’(#reportFacilities)가 공개 항목으로 채워진 모습
      const fac = await page.evaluate(() => { const el = document.getElementById('reportFacilities'); return { hidden: el.hidden, text: el.innerText.replace(/\s+/g, ' '), tiles: el.querySelectorAll('.beagu-facility').length, groups: el.querySelectorAll('.beagu-facts-group').length, w: Math.round(el.getBoundingClientRect().width) }; });
      ok('1440/Lv1 #reportFacilities(한눈에 보는 학교): 시설·업무 항목으로 채워짐(빈 안내 아님)',
        !fac.hidden && fac.w > 200 && fac.tiles >= 12 && fac.groups >= 5 && fac.text.includes('한눈에 보는 학교') && fac.text.includes('2025년 조사') &&
        fac.text.includes('시설·비품') && fac.text.includes('학년 연구실') && fac.text.includes('교직원 화장실') && fac.text.includes('학습준비물실') &&
        fac.text.includes('업무·복무') && fac.text.includes('급식·복지') && fac.text.includes('O: 해당함 · X: 해당하지 않음') &&
        !fac.text.includes('확인된 시설·근무환경 자료가 없습니다.'), fac.text.slice(0, 300));
      if (SHOTS) {
        // 확대 캡처에는 고정 하단 메뉴·볼리 위젯이 겹치지 않게 잠시 숨긴다(화면·동작에는 영향 없음).
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } });
        await page.locator('#reportFacilities').screenshot({ path: path.join(SHOTS, 'desktop-facilities-zoom-1440.png') });
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = ''; } });
      }

      // 스크린샷: 깨끗한 초기 상태(2026년 탭·검색 없음·필터 없음)로 되돌린 뒤 3열 상단
      await page.locator('#reportA1YearTabs button[data-a1-year="2026"]').click();
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2026"]');
      await page.evaluate(() => { const g = document.getElementById('reportA1Grid'); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 8); });
      await page.waitForTimeout(250);
      await shot(page, 'desktop-3columns-1440.png');
      if (SHOTS) {
        await page.locator('#reportCriteria2026Public > summary').click();
        await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } });
        await page.locator('#reportCriteria2026Public').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.locator('#reportCriteria2026Public').screenshot({ path: path.join(SHOTS, 'desktop-criteria-table-1440.png') });
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = ''; } });
        await page.locator('#reportCriteria2026Public > summary').click();
        await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
      }

      // Lv.0으로 내리면 보호 차트·연도 본문이 화면과 DOM에서 즉시 사라지고 잠금으로 돌아간다.
      await page.locator('#tier0').click();
      await page.waitForFunction(() => !document.getElementById('reportA1CenterLock').hidden && document.getElementById('reportA1CenterCharts').childElementCount === 0, null, { timeout: 15000 });
      const downgraded = await page.evaluate(() => ({ charts: document.getElementById('reportA1CenterCharts').childElementCount,
        bodies: document.querySelectorAll('#historyYears .report-body').length, krNodes: document.querySelectorAll('[data-kr3x8]').length,
        topics: document.querySelectorAll('#reportA1CenterCharts .db-topic').length, rightLock: !document.getElementById('reportA1RightLock').hidden }));
      ok('1440/Lv1→Lv.0 하락: 옮겨 둔 2026·2025 차트와 연도 본문 제거, 잠금 복귀', downgraded.charts === 0 && downgraded.bodies === 0 && downgraded.krNodes === 0 && downgraded.topics === 0 && downgraded.rightLock, downgraded);
      ok('1440/Lv1 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 2. 1440px Lv.0 ─────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 1440, 0);
      await page.waitForTimeout(600);
      const cols = await page.evaluate(() => ['left', 'center', 'right'].map(k => getComputedStyle(document.getElementById('reportA1Col' + k[0].toUpperCase() + k.slice(1))).display));
      ok('1440/Lv0 3열 모두 표시', cols.every(d => d !== 'none'), cols);
      const centerLock = await page.locator('#reportA1CenterLock').innerText();
      ok('1440/Lv0 가운데 Lv.1 잠금 카드 + 3기준·8분야 이름 안내', centerLock.includes('🔒 LV.1') && CRITERIA.every(n => centerLock.includes(n)) && DOMAINS_NEW.every(n => centerLock.includes(n)));
      ok('1440/Lv0 가운데 차트 버튼 없음', await page.locator('#reportA1CenterCharts button').count() === 0);
      ok('1440/Lv0 오른쪽 잠금 카드 + Lv.1 인증 버튼', await page.locator('#reportA1RightLock').isVisible() && await page.locator('#reportA1RightLock [data-a1-unlock]').isVisible());
      ok('1440/Lv0 연도 탭·검색 감춤', !(await page.locator('#reportA1YearTabs').isVisible()) && !(await page.locator('#reportA1Search').isVisible()));
      ok('1440/Lv0 보호 연도 본문 0', await page.locator('#historyYears .report-body').count() === 0);
      const pub0 = await publicTableState(page);
      ok('1440/Lv0 3기준 공개 표는 Lv.0에서도 가운데 열에 보인다(잠금 카드 아래)', !!pub0 && pub0.visible && pub0.warpHidden === false && pub0.open === false && pub0.inCenter, pub0 && { visible: pub0.visible, warpHidden: pub0.warpHidden, open: pub0.open });
      await checkPublicTable('1440/Lv0', page);
      const afterPub0 = await page.evaluate(() => ({ lock: !document.getElementById('reportA1CenterLock').hidden, charts: document.getElementById('reportA1CenterCharts').childElementCount, bodies: document.querySelectorAll('#historyYears .report-body').length }));
      ok('1440/Lv0 공개 표를 열어도 개별 학교 상세 잠금은 그대로(차트 0·연도 본문 0·잠금 카드 유지)', afterPub0.lock && afterPub0.charts === 0 && afterPub0.bodies === 0, afterPub0);
      const dock0 = await dockState(page);
      const dm0 = dock0.items.find(i => i.id === 'reportDockMeasures');
      ok('1440/Lv0 하단 3기준·8분야 잠금 표시(🔒·aria “Lv.1 잠금”) + 9개 한 줄',
        dock0.visible && dock0.cols === 9 && new Set(dock0.items.map(i => i.t)).size === 1 && dm0 && dm0.locked === 'true' &&
        dm0.aria === '3기준·8분야 · Lv.1 잠금' && String(dm0.after).includes('🔒'), dm0);
      await page.locator('#reportDockMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1ColCenter').classList.contains('a1-jump-flash'));
      await page.waitForTimeout(120);
      const c0 = await page.evaluate(() => ({ top: Math.round(document.getElementById('reportA1ColCenter').getBoundingClientRect().top), lock: !document.getElementById('reportA1CenterLock').hidden, lockText: document.getElementById('reportA1CenterLock').innerText.includes('🔒 LV.1'), sw: document.documentElement.scrollWidth, vw: innerWidth }));
      ok('1440/Lv0 하단 3기준·8분야 클릭 → 가운데 Lv.1 잠금 카드로 이동 + 강조 + 넘침 0', c0.lock && c0.lockText && c0.top >= -2 && c0.top <= 40 && c0.sw <= c0.vw + 1, c0);
      ok('1440/Lv0 기존 잠금 표식([data-domain26-locked]) 보존', await page.locator('#reportBasicCard [data-domain26-locked]').count() === 1);
      await page.evaluate(() => { window.__po = []; window.addEventListener('beagu:participation-open', e => window.__po.push(e.detail)); });
      await page.locator('#reportA1RightLock [data-a1-unlock]').click();
      await page.waitForFunction(() => window.__po && window.__po.length === 1);
      ok('1440/Lv0 Lv.1 인증 버튼은 기존 참여 인증 흐름(targetLevel 1)을 연다', JSON.stringify(await page.evaluate(() => window.__po)) === JSON.stringify([{ targetLevel: 1 }]));
      const ov = await overflowOf(page);
      ok('1440/Lv0 가로 넘침 0', ov.sw <= ov.vw + 1, ov);
      ok('1440/Lv0 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 3. 390px Lv.1 모바일 3탭 ───────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 390, 1);
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts button.beagu-domain-bar').length === 11, null, { timeout: 20000 });
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .db-topic').length === 8, null, { timeout: 20000 });

      const tabs = await page.evaluate(() => {
        const box = document.getElementById('reportA1Tabs');
        const btns = [...box.querySelectorAll('button')];
        return { display: getComputedStyle(box).display, labels: btns.map(b => b.textContent.trim()),
          heights: btns.map(b => Math.round(b.getBoundingClientRect().height)), selected: btns.filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.textContent.trim()),
          cols: getComputedStyle(document.getElementById('reportA1Grid')).gridTemplateColumns.split(' ').length,
          visibleCols: ['basic', 'measures', 'history'].filter(k => { const e = document.querySelector('[data-a1-col="' + k + '"]'); return e && getComputedStyle(e).display !== 'none'; }) };
      });
      ok('390/Lv1 모바일 3탭 표시(기본카드/3기준·8분야/역대 설문)', tabs.display !== 'none' && JSON.stringify(tabs.labels) === JSON.stringify(['기본카드', '3기준·8분야', '역대 설문']), tabs);
      ok('390/Lv1 탭 터치 높이 44px 이상', tabs.heights.every(h => h >= 44), tabs.heights);
      ok('390/Lv1 한 번에 한 열만(기본 탭=기본카드)', tabs.cols === 1 && JSON.stringify(tabs.visibleCols) === JSON.stringify(['basic']) && JSON.stringify(tabs.selected) === JSON.stringify(['기본카드']), tabs);
      ok('390/Lv1 기본 탭에서 학교 카드·배구지수 요약 표시', await page.locator('#reportSchoolBasics').isVisible() && await page.locator('#reportBasicCard').isVisible());

      // #70185: 모바일 하단 메뉴 5개 한 줄 · 3기준·8분야(기본정보 다음·역대자료 앞)
      const dockM = await dockState(page);
      const dmM = dockM.items.find(i => i.id === 'reportDockMeasures');
      ok('390/Lv1 하단 메뉴 5개가 한 줄(기본정보·3기준·8분야·역대자료·AI 상담·더보기) · 잘림·넘침 0',
        dockM.visible && dockM.cols === 5 && dockM.items.length === 5 && new Set(dockM.items.map(i => i.t)).size === 1 &&
        JSON.stringify(dockM.items.map(i => i.id)) === JSON.stringify(['reportDockBasic', 'reportDockMeasures', 'reportDockHistory', 'reportDockAI', 'reportDockMore']) &&
        dmM.aria === '3기준·8분야' && dmM.locked === 'false' && dmM.pressed === 'false' &&
        dockM.items.every(i => i.labelFits !== false && i.l >= dockM.inner.l - 1 && i.r <= dockM.inner.r + 1) && dockM.sw <= dockM.vw + 1, dockM);
      const beforeJump = await page.evaluate(() => Math.round(scrollY));
      await page.locator('#reportDockMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures' && document.getElementById('reportDockMeasures').getAttribute('aria-pressed') === 'true');
      await page.waitForTimeout(120);
      const dm1 = await page.evaluate(() => ({ tab: document.getElementById('reportA1Grid').dataset.a1Tab, scrollY: Math.round(scrollY),
        pressedM: document.getElementById('reportDockMeasures').getAttribute('aria-pressed'), pressedB: document.getElementById('reportDockBasic').getAttribute('aria-pressed'),
        cols: ['basic', 'measures', 'history'].filter(k => getComputedStyle(document.querySelector('[data-a1-col="' + k + '"]')).display !== 'none'),
        top: Math.round(document.getElementById('reportA1MiniBar').getBoundingClientRect().top), sw: document.documentElement.scrollWidth, vw: innerWidth }));
      ok('390/Lv1 하단 3기준·8분야 클릭 → measures 탭 전환 + 상단 스크롤 + 눌림 표시 하나 + 넘침 0',
        dm1.tab === 'measures' && JSON.stringify(dm1.cols) === JSON.stringify(['measures']) && dm1.pressedM === 'true' && dm1.pressedB === 'false' &&
        dm1.scrollY > beforeJump && dm1.top >= -2 && dm1.top <= 60 && dm1.sw <= dm1.vw + 1, dm1);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(120);

      // 3기준·8분야 탭
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      const m = await page.evaluate(() => ({ cols: ['basic', 'measures', 'history'].filter(k => getComputedStyle(document.querySelector('[data-a1-col="' + k + '"]')).display !== 'none'),
        mini: document.getElementById('reportA1MiniBar').dataset.a1Show, miniText: document.getElementById('reportA1MiniBar').innerText.replace(/\s+/g, ' ').trim(),
        tabsZ: getComputedStyle(document.getElementById('reportA1Tabs')).zIndex, widgetZ: document.getElementById('beaguBwRoot') ? getComputedStyle(document.getElementById('beaguBwRoot')).zIndex : null }));
      ok('390/Lv1 3기준·8분야 탭: 가운데만 표시 + 상단 학교 요약 유지', JSON.stringify(m.cols) === JSON.stringify(['measures']) && m.mini === 'true' && m.miniText.includes('가상봄초등학교'), m);
      ok('390/Lv1 볼리 위젯(z 2000)보다 낮은 z-index로 탭 동작', (m.widgetZ === null || Number(m.widgetZ) >= 2000) && (m.tabsZ === 'auto' || Number(m.tabsZ) <= 10), m);
      checkComparison('390/Lv1', await compareState(page));
      await checkPublicTable('390/Lv1', page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      await shot(page, 'mobile-measures-390.png');
      if (SHOTS) {
        await page.locator('#reportCriteria2026Public > summary').click();
        await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
        await page.locator('#reportCriteria2026Public').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        const ovT = await overflowOf(page);
        ok('390/Lv1 공개 표를 펼쳐도 가로 넘침 0', ovT.sw <= ovT.vw + 1, ovT);
        // 확대 캡처에는 고정 하단 메뉴·볼리 위젯이 겹치지 않게 잠시 숨긴다(화면·동작에는 영향 없음).
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } });
        await page.waitForTimeout(80);
        await page.locator('#reportCriteria2026Public').screenshot({ path: path.join(SHOTS, 'mobile-criteria-table-390.png') });
        await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = ''; } });
        await page.locator('#reportCriteria2026Public > summary').click();
        await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(120);
      }

      // 항목 클릭 → 역대 설문 탭 자동 전환 + 필터
      await page.locator('#reportA1CenterCharts button.beagu-domain-bar[data-a1-key="D06"]').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'history' && !document.getElementById('reportA1FilterBar').hidden);
      const f = await rowState(page, 2026);
      ok('390/Lv1 항목 클릭 → 역대 설문 탭 자동 전환 + 2026 연결 문항(Q34·Q35) 필터', f.hidden === 48 && JSON.stringify(f.linked) === JSON.stringify(['Q34', 'Q35']), f);
      ok('390/Lv1 필터 바 + 전체 문항 보기 버튼', (await page.locator('#reportA1FilterBar').innerText()).replace(/\s+/g, ' ').includes('2문항') && await page.locator('#reportA1FilterBar button').isVisible());

      // 검색과 필터 결합
      await page.locator('#reportA1Search').fill('체험');
      await page.waitForFunction(() => (document.getElementById('reportA1SearchStatus')?.textContent || '').includes('검색 결과 1문항'), null, { timeout: 10000 });
      const fs = await rowState(page, 2026);
      ok('390/Lv1 필터 + 문항 검색(체험) 결합: Q34만 남음(1문항)', fs.total === 1 && JSON.stringify(fs.linked) === JSON.stringify(['Q34']) &&
        (await page.locator('#reportA1FilterBar').innerText()).replace(/\s+/g, ' ').includes('1문항'), fs);
      await page.waitForTimeout(250);
      await shot(page, 'mobile-history-filter-390.png');

      await page.locator('#reportA1SearchClear').click();
      await page.waitForFunction(() => document.getElementById('reportA1SearchStatus').hidden, null, { timeout: 10000 });

      // 연도 탭 바꾸면 연결 필터 해제, 검색은 연도별로 동작
      await page.locator('#reportA1YearTabs button[data-a1-year="2025"]').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden && JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2025"]');
      const r25 = await rowState(page, 2025);
      ok('390/Lv1 연도 탭 2025 전환 시 연결 필터 해제(50문항)', r25.total === 50 && r25.hidden === 0, r25);
      await page.locator('#reportA1Search').fill('조퇴');
      await page.waitForFunction(() => (document.getElementById('reportA1SearchStatus')?.textContent || '').includes('2문항'), null, { timeout: 10000 });
      ok('390/Lv1 2025년 문항 검색(조퇴) 2문항', (await rowState(page, 2025)).total === 2);

      // 기본카드 탭 복귀
      await page.locator('#reportA1TabBasic').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'basic');
      ok('390/Lv1 기본카드 탭 복귀 시 학교 카드 다시 표시', await page.locator('#reportSchoolBasics').isVisible());
      const ov = await overflowOf(page);
      ok('390/Lv1 가로 넘침 0', ov.sw <= ov.vw + 1, ov);
      ok('390/Lv1 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 4. 390px Lv.0 ─────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 390, 0);
      await page.waitForTimeout(500);
      ok('390/Lv0 3탭 표시', await page.locator('#reportA1Tabs').isVisible() && await page.locator('#reportA1Tabs button').count() === 3);
      ok('390/Lv0 기본 탭: 보호 문항 0', await page.locator('#sections .question-row').count() === 0 && await page.locator('#historyYears .report-body').count() === 0);
      const dockM0 = await dockState(page);
      const dmM0 = dockM0.items.find(i => i.id === 'reportDockMeasures');
      ok('390/Lv0 하단 3기준·8분야 잠금 표시(🔒·aria “Lv.1 잠금”) + 5개 한 줄 + 라벨 잘림 없음',
        dockM0.visible && dockM0.cols === 5 && dockM0.items.length === 5 && new Set(dockM0.items.map(i => i.t)).size === 1 && dmM0 &&
        dmM0.locked === 'true' && dmM0.aria === '3기준·8분야 · Lv.1 잠금' && String(dmM0.after).includes('🔒') &&
        dockM0.items.every(i => i.labelFits !== false) && dockM0.sw <= dockM0.vw + 1, dockM0);
      await page.locator('#reportDockMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      ok('390/Lv0 하단 3기준·8분야 클릭 → measures 탭의 Lv.1 잠금 카드 노출', await page.locator('#reportA1CenterLock').isVisible() &&
        (await page.locator('#reportA1CenterLock').innerText()).includes('🔒 LV.1') && await page.locator('#reportDockMeasures').getAttribute('aria-pressed') === 'true' &&
        await page.locator('#reportDockMeasures').getAttribute('aria-label') === '3기준·8분야 · Lv.1 잠금');
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      ok('390/Lv0 3기준·8분야 탭: 잠금 카드', await page.locator('#reportA1CenterLock').isVisible() && (await page.locator('#reportA1CenterLock').innerText()).includes('🔒 LV.1'));
      await page.locator('#reportA1TabHistory').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'history');
      ok('390/Lv0 역대 설문 탭: 잠금 카드 + Lv.1 인증 버튼', await page.locator('#reportA1RightLock').isVisible() && await page.locator('#reportA1RightLock [data-a1-unlock]').isVisible());
      ok('390/Lv0 보호 문항·연도 본문 여전히 0', await page.locator('#sections .question-row').count() === 0 && await page.locator('#historyYears .report-body').count() === 0);
      const ov = await overflowOf(page);
      ok('390/Lv0 가로 넘침 0', ov.sw <= ov.vw + 1, ov);
      ok('390/Lv0 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 5. 1440px Lv.1 — 값이 없는 기준·0점 기준의 세로선 처리 ─────── */
    {
      // T 0점(실제 0점) · J 없음(유효 값 없음 → 값 없음) · 나머지는 기본값
      const items = [['T', 0], ['P', 62], ['D01', 22], ['D02', 37], ['D03', 44], ['D04', 61], ['D05', 28], ['D06', 72], ['D07', 33], ['D08', 58]];
      const { page, errors } = await open(browser, 1440, 1, { items });
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts button.beagu-domain-bar').length === 11, null, { timeout: 20000 });
      const partial = await compareState(page);
      const barJ = partial.bars.find(b => b.key === 'J'), barT = partial.bars.find(b => b.key === 'T');
      ok('값 없는 항목(존엄과 자율성 누락): 세로선·라벨·색 비교 없음(거짓 비교 금지)', !!barJ && barJ.left === null && barJ.label === '' && barJ.cmp === null && !barJ.above && !barJ.below && barJ.n === null && barJ.lineN === null &&
        (barJ.aria || '').includes('존엄과 자율성'), barJ);
      ok('값 없는 항목은 —로 표시하고 막대 트랙을 만들지 않는다', await page.locator('#reportA1CenterCharts button.beagu-domain-bar[data-a1-key="J"]').evaluate(el => !el.querySelector('.beagu-domain-track') && (el.querySelector('strong')?.textContent || '').trim() === '—'));
      ok('0점은 결측이 아니라 실제 0점: 세로선(38.58%)·라벨 (n 791)·평균 이하 초록 유지', !!barT && nearAvg(barT.left, AVG_2026.T) && barT.below && !barT.above && barT.fill === TEAL && barT.scoreColor === TEAL &&
        barT.label === '전국 평균 38.6점 (n 791)' && barT.n === '791' && barT.title.includes('유효 학교 수 n 791'), barT);
      ok('값 있는 나머지 10개 막대는 그대로 전국 평균 세로선·n 병기', partial.bars.filter(b => b.key !== 'J').length === 10 && partial.bars.filter(b => b.key !== 'J').every(b => nearAvg(b.left, AVG_2026[b.key]) && b.n === String(N_2026[b.key])), partial.bars.map(b => [b.key, b.left, b.n]));
      ok('값 없는 항목이 있어도 공개 표는 그대로(전국+14개 시도)', (await publicTableState(page)).rows.length === 15);
      ok('값 누락 시나리오 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    console.log('PASS school-report A1 report3c1 browser — ' + total + ' assertions');
  } finally { await browser.close(); }
})().catch(e => { console.error(e && e.stack || e); process.exitCode = 1; });
