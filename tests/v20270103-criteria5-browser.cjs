/* criteria5 (#141, 2027-01-02 20:47 석담님 웹 불편) Playwright 실측 — 로컬 전용, 외부 네트워크 없음
 *
 *  지시: 「2026 3기준 전국 시도 평균 표 보기는 단순히 수치만 나열해놓았어. 전국을 평균내고 매우높음~매우낮음
 *        5단계로 나눠서 표시해. 기존 수치는 팝오버로 띄우고」
 *
 *  school-report.html > 가운데 3기준·8분야 > 2026 3기준 전국·시도 공개 표(#reportCriteria2026Public)에서
 *   ① 시도 14개 × 3기준 = 42칸이 전국 평균 기준 5단계 배지(매우높음~매우낮음)로 표시되고, 표 본문에는 숫자가 없다.
 *   ② 단계 = 매우높음 ≥ 평균+1.0σ · 높음 +0.5σ~+1.0σ · 보통 ±0.5σ 안 · 낮음 −0.5σ~−1.0σ · 매우낮음 ≤ −1.0σ
 *      (σ = 공개된 14개 시도 평균값의 표본표준편차: T 8.99 · J 4.74 · P 4.81). 42칸 모두 기대 단계와 일치.
 *   ③ 셀 버튼(글자 라벨 배지 + 5칸 단계 막대 + ⓘ)을 클릭·호버·포커스하면 ⓘ 팝오버(#reportCriteriaInfoPop)가
 *      점수·유효 학교 수 n·전국 평균·차이·구간 설명을 보여 준다(기존 수치). Esc·바깥 클릭·포인터 이탈로 닫힌다.
 *   ④ 전국 평균 행은 「기준」 배지 + ⓘ(단계 없음), 보호 시도(강원·세종·제주)는 행 자체가 없다.
 *   ⑤ 1440 · 390 모두 가로 넘침 0, 390에서 셀 버튼 터치 영역 확보, 팝오버가 화면 안에 들어온다.
 *   ⑥ Lv.0에서도 같은 표가 보인다(레벨 게이트 변화 없음).
 *
 *  스크린샷: 기본 /workspace/attachments/2027-01-03/criteria5 (argv[2] 또는 BEAGU_SHOTS로 변경 가능)
 *  usage: node tests/v20270103-criteria5-browser.cjs [shotsDir]
 */

'use strict';

const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/workspace/tmp/pw/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), origin = 'https://preview.invalid';
const SHOTS = process.argv[2] || process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-03/criteria5';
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

const SIDO_PUBLIC_2026 = [
  ['서울', 33.5, 86, 35.2, 78, 40.4, 87], ['부산', 48.9, 65, 39.4, 65, 44.3, 66], ['대구', 59.4, 21, 40.3, 20, 52.7, 21],
  ['인천', 37.0, 41, 34.6, 41, 43.0, 41], ['광주', 36.8, 18, 27.4, 18, 32.6, 18], ['대전', 26.3, 18, 31.6, 17, 37.8, 18],
  ['울산', 35.6, 16, 37.8, 15, 44.3, 16], ['경기', 34.7, 279, 34.3, 271, 40.7, 279], ['충북', 44.2, 25, 39.0, 23, 44.4, 25],
  ['충남', 34.7, 34, 27.9, 33, 37.2, 34], ['전북', 32.1, 23, 25.4, 23, 37.9, 23], ['전남', 53.0, 26, 38.1, 25, 44.8, 26],
  ['경북', 38.9, 46, 36.3, 42, 45.2, 44], ['경남', 44.4, 56, 33.3, 56, 42.5, 56]
];
const PROTECTED_VALUES = ['30.7', '34.4', '41.9', '31.9', '59.3', '34.1', '38.6'];
const LEVEL_SD_2026 = { T: 8.99, J: 4.74, P: 4.81 };
const LEVEL_NAT_2026 = { T: 38.58, J: 34.42, P: 41.39 };
const LEVEL_NAMES = ['매우높음', '높음', '보통', '낮음', '매우낮음'];
const LEVEL_NUM = { '매우높음': 5, '높음': 4, '보통': 3, '낮음': 2, '매우낮음': 1 };
const LEVEL_BG = { '5': 'rgb(154, 52, 18)', '4': 'rgb(253, 228, 211)', '3': 'rgb(238, 242, 247)', '2': 'rgb(213, 239, 234)', '1': 'rgb(0, 89, 79)' };
const LEVEL_FG = { '5': 'rgb(255, 255, 255)', '4': 'rgb(124, 45, 18)', '3': 'rgb(51, 65, 85)', '2': 'rgb(0, 79, 70)', '1': 'rgb(255, 255, 255)' };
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
const contrastOf = (a, b) => {
  const L = h => { const c = h.match(/\d+/g).slice(0, 3).map(v => Number(v) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const la = L(a), lb = L(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const publicTableState = page => page.evaluate(() => {
  const d = document.getElementById('reportCriteria2026Public');
  if (!d) return null;
  const table = d.querySelector('table.a1-pub-crit-table');
  const cellInfo = td => {
    const btn = td.querySelector('button.a1-crit-cell');
    const badge = btn ? btn.querySelector('.a1-crit-badge') : null;
    const pips = btn ? [...btn.querySelectorAll('.a1-crit-pip')] : [];
    const cs = badge ? getComputedStyle(badge) : null;
    return { level: td.dataset.a1Level || null, label: badge ? badge.textContent.trim() : '', badgeLevel: badge ? badge.dataset.a1Level : null,
      bg: cs ? cs.backgroundColor : null, fg: cs ? cs.color : null, fs: cs ? cs.fontSize : null,
      aria: btn ? btn.getAttribute('aria-label') : '', expanded: btn ? btn.getAttribute('aria-expanded') : null,
      popId: btn ? btn.getAttribute('aria-controls') : null, crit: btn ? btn.getAttribute('data-a1-crit-info') : null,
      sido: btn ? (btn.getAttribute('data-a1-sido') || '') : '', key: btn ? (btn.getAttribute('data-a1-key') || '') : '',
      pipsOn: pips.filter(p => p.classList.contains('on')).length, pipsTotal: pips.length,
      glyph: btn ? (btn.querySelector('.a1-crit-glyph')?.textContent || '').trim() : '',
      w: btn ? Math.round(btn.getBoundingClientRect().width) : null, h: btn ? Math.round(btn.getBoundingClientRect().height) : null,
      cellOverflow: btn ? btn.scrollWidth - btn.clientWidth : null };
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
    docOverflow: document.documentElement.scrollWidth - innerWidth
  };
});
const popState = page => page.evaluate(() => {
  const p = document.getElementById('reportCriteriaInfoPop');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  const active = document.querySelector('#reportCriteria2026Public button.a1-crit-cell[aria-expanded="true"]');
  return { exists: true, hidden: p.hidden, role: p.getAttribute('role'), id: p.id, text: (p.textContent || '').replace(/\s+/g, ' ').trim(),
    pos: getComputedStyle(p).position, z: getComputedStyle(p).zIndex, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left),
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
  ok(label + ' 시도 42칸 배지 색 = 단계별 배경/글자색(매우높음 #9a3412·높음 #fde4d3·보통 #eef2f7·낮음 #d5efea·매우낮음 #00594f) · 배지 안 잘림 없음', flat.every(c =>
    c.bg === LEVEL_BG[String(LEVEL_NUM[c.label])] && c.fg === LEVEL_FG[String(LEVEL_NUM[c.label])] && c.cellOverflow <= 1),
    flat.filter(c => c.bg !== LEVEL_BG[String(LEVEL_NUM[c.label])] || c.fg !== LEVEL_FG[String(LEVEL_NUM[c.label])]).slice(0, 3));
  ok(label + ' 배지 글자/배경 대비 AA(4.5:1) 이상 — 실측 최소 ' + Math.min(...flat.map(c => contrastOf(c.fg, c.bg))).toFixed(2) + ':1',
    flat.every(c => contrastOf(c.fg, c.bg) >= 4.5), [...new Set(flat.map(c => c.label + ' ' + contrastOf(c.fg, c.bg).toFixed(2)))]);
  ok(label + ' 시도 셀 버튼 터치 영역(너비 40px·높이 30px 이상) · 버튼 안 가로 넘침 0', flat.every(c => c.w >= 40 && c.h >= 30 && c.cellOverflow <= 1), flat.filter(c => !(c.w >= 40 && c.h >= 30)).slice(0, 4));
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
  ok(label + ' 공개 표 가로 넘침 없음(표 너비 <= 본문 상자 · 문서 넘침 0)', t.bodyOverflow !== null && t.bodyOverflow <= 1 && t.tableW <= t.boxW + 1 && t.docOverflow <= 1, { tableW: t.tableW, boxW: t.boxW, bodyOverflow: t.bodyOverflow, docOverflow: t.docOverflow });

  // ── ⓘ 팝오버: 서울 T(낮음) 클릭 → 점수 33.5 · n 86 · 전국 평균 38.58 · 차이 -5.1 · 구간 설명 ──
  const seoulT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="서울 시간의 보장"]';
  const daeguT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="대구 시간의 보장"]';
  const natT = '#reportCriteria2026Public button.a1-crit-cell[aria-label^="전국 평균 시간의 보장"]';
  await page.locator(seoulT).click();
  await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
  const p1 = await popState(page);
  ok(label + ' ⓘ 팝오버(서울 T) — role=tooltip · position:fixed · z 1100 · 화면 안 · 가로 넘침 0 · aria-expanded=true · aria-describedby=reportCriteriaInfoPop',
    p1 && !p1.hidden && p1.role === 'tooltip' && p1.pos === 'fixed' && p1.z === '1100' && p1.inView && p1.overflowX <= 1 && p1.sw <= p1.vw + 1 &&
    p1.active && p1.active.expanded === 'true' && p1.active.describedby === 'reportCriteriaInfoPop' && p1.w <= 300, p1);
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
  } else {
    // 모바일(터치): 키보드 포커스로도 열린다 → 두 번째 탭으로 핀 고정을 풀고 닫는다.
    await page.locator(seoulT).focus();
    await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
    const foc = await popState(page);
    ok(label + ' 키보드 포커스(모바일) → ⓘ 팝오버 열림(서울 시간의 보장 33.5점)', !foc.hidden && foc.text.includes('33.5점') && foc.inView, foc.text);
    await page.locator(seoulT).click();
    await page.waitForTimeout(50);
    const pinned = await popState(page);
    ok(label + ' 탭(클릭) → 같은 셀 팝오버는 핀 고정 상태로 유지', !pinned.hidden && pinned.active && pinned.active.expanded === 'true', pinned.active);
    await page.locator(seoulT).click();
    await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
    ok(label + ' 같은 셀을 다시 탭 → 팝오버 닫힘', await page.evaluate(() => document.getElementById('reportCriteriaInfoPop').hidden && document.querySelectorAll('#reportCriteria2026Public button.a1-crit-cell[aria-expanded="true"]').length === 0));
  }

  await page.locator('#reportCriteria2026Public > summary').click();
  await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
  return t;
};

const shotsFor = async (page, prefix) => {
  if (!SHOTS) return;
  await page.locator('#reportCriteria2026Public > summary').click();
  await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
  await page.locator('#reportCriteria2026Public').scrollIntoViewIfNeeded();
  await page.mouse.move(2, 2); // 스크롤로 포인터가 표 셀 위에 남아 호버 팝오버가 뜨지 않게 치운다
  await page.waitForTimeout(260);
  if (!(await page.evaluate(() => document.getElementById('reportCriteriaInfoPop')?.hidden !== false))) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
  }
  await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } });
  await page.waitForTimeout(60);
  await page.locator('#reportCriteria2026Public').screenshot({ path: path.join(SHOTS, prefix + '-criteria5-table.png') });
  await page.locator('#reportCriteria2026Public button.a1-crit-cell[aria-label^="서울 시간의 보장"]').click();
  await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(SHOTS, prefix + '-criteria5-popover.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
  await page.evaluate(() => { for (const id of ['reportActionDock', 'beaguBwRoot']) { const el = document.getElementById(id); if (el) el.style.visibility = ''; } });
  await page.locator('#reportCriteria2026Public > summary').click();
  await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(120);
};

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    /* ── 1. 1440px Lv.1 ─────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 1440, 1);
      await page.waitForFunction(() => !!document.getElementById('reportCriteria2026Public'), null, { timeout: 20000 });
      await checkPublicTable('1440/Lv1', page);
      await shotsFor(page, 'desktop-1440');
      // 팝오버 열림 중에도 문서 가로 넘침 0
      await page.locator('#reportCriteria2026Public > summary').click();
      await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
      await page.locator('#reportCriteria2026Public button.a1-crit-cell[aria-label^="서울 시간의 보장"]').click();
      await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
      const ovPop = await overflowOf(page);
      ok('1440/Lv1 팝오버 열린 상태에서도 문서 가로 넘침 0', ovPop.sw <= ovPop.vw + 1, ovPop);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
      await page.locator('#reportCriteria2026Public > summary').click();
      await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
      ok('1440/Lv1 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 2. 1440px Lv.0 — 레벨 게이트 변화 없음(같은 표가 보인다) ───────── */
    {
      const { page, errors } = await open(browser, 1440, 0);
      await page.waitForTimeout(600);
      const pub0 = await publicTableState(page);
      ok('1440/Lv0 3기준 공개 표는 Lv.0에서도 가운데 열에 접힘 상태로 보인다', !!pub0 && pub0.visible && pub0.warpHidden === false && pub0.open === false && pub0.inCenter, pub0 && { visible: pub0.visible, warpHidden: pub0.warpHidden, open: pub0.open });
      await checkPublicTable('1440/Lv0', page);
      const after = await page.evaluate(() => ({ lock: !document.getElementById('reportA1CenterLock').hidden, charts: document.getElementById('reportA1CenterCharts').childElementCount, bodies: document.querySelectorAll('#historyYears .report-body').length }));
      ok('1440/Lv0 공개 표를 열어도 개별 학교 상세 잠금은 그대로(차트 0·연도 본문 0·잠금 카드 유지)', after.lock && after.charts === 0 && after.bodies === 0, after);
      ok('1440/Lv0 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 3. 390px Lv.1 ──────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 390, 1);
      await page.waitForFunction(() => !!document.getElementById('reportCriteria2026Public'), null, { timeout: 20000 });
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      await checkPublicTable('390/Lv1', page);
      await shotsFor(page, 'mobile-390');
      // 팝오버 열림 중 390 가로 넘침 0
      await page.locator('#reportCriteria2026Public > summary').click();
      await page.waitForFunction(() => document.getElementById('reportCriteria2026Public').open);
      await page.locator('#reportCriteria2026Public button.a1-crit-cell[aria-label^="대구 시간의 보장"]').click();
      await page.waitForFunction(() => { const p = document.getElementById('reportCriteriaInfoPop'); return p && !p.hidden; });
      const p390 = await popState(page);
      ok('390/Lv1 대구 T 팝오버 — 화면 안(390×844) · 너비 300px 이하 · 가로 넘침 0', p390.inView && p390.w <= 300 && p390.overflowX <= 1 && p390.sw <= p390.vw + 1 && p390.text.includes('59.4점'), p390);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('reportCriteriaInfoPop').hidden);
      await page.locator('#reportCriteria2026Public > summary').click();
      await page.waitForFunction(() => !document.getElementById('reportCriteria2026Public').open);
      const ov = await overflowOf(page);
      ok('390/Lv1 가로 넘침 0', ov.sw <= ov.vw + 1, ov);
      ok('390/Lv1 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    /* ── 4. 390px Lv.0 ──────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 390, 0);
      await page.waitForTimeout(500);
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      const pub0 = await publicTableState(page);
      ok('390/Lv0 3기준 공개 표는 Lv.0에서도 measures 탭에 접힘 상태로 보인다', !!pub0 && pub0.visible && pub0.warpHidden === false && pub0.open === false && pub0.inCenter, pub0 && { visible: pub0.visible, warpHidden: pub0.warpHidden, open: pub0.open });
      await checkPublicTable('390/Lv0', page);
      const ov = await overflowOf(page);
      ok('390/Lv0 가로 넘침 0', ov.sw <= ov.vw + 1, ov);
      ok('390/Lv0 console/page error 0', errors.length === 0, errors);
      await page.close();
    }

    console.log('PASS criteria5 (#141) 3기준 5단계·팝오버 browser — ' + total + ' assertions');
  } finally { await browser.close(); }
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
