'use strict';
/*
 * v2.02.45c reportfix1 (석담님 2027-01-02 01:26~01:29 지시) Playwright 실측 — 로컬 전용, 외부 네트워크 없음.
 *
 *  사진 2의 2026년 분야별 지수(R4 · 2026-DOMAIN-Q50-BURDEN-R4) 화면에서 확인된 결함 3가지를 실측한다.
 *   ① 3칩(전국·시도·학교규모) 상단 열 헤더 — A1 레이아웃이 .db-header를 숨기지 않고,
 *      칩 3열(.db-refs)과 세로 정렬(2026 R4 카드 · 2025 분야별 카드)되는지 좌표로 확인.
 *   ② 2026 R4 8분야 막대에도 전국 평균 세로선(|) + 주황/초록 색 판정 — R4 전국 평균 표
 *      (data/survey-region-domains-2026-v1.json)로 8행 모두 적용되는지 확인. B안 문항 필터(data-a1-key)는 붙이지 않는다.
 *   ③ 작은 안내 텍스트(a1-avg-legend) — 핵심 범례 한 줄만 기본 표시, 출처·n 설명은 기본 접힘 <details> 토글에 원문 보존,
 *      가로 잘림 없음(열었을 때도).
 *  대상: school-report.html Lv.2 (R4 픽스처 · 2025 분야별 픽스처) · 390px · 1440px.
 *  스크린샷: 기본 /workspace/attachments/2027-01-02/reportfix (BEAGU_SHOTS로 변경 가능).
 *  usage: node tests/v20270102-reportfix-browser.cjs [shotsDir]
 */
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('/workspace/tmp/pw/node_modules/playwright');

const root = path.resolve(__dirname, '..');
const SHOTS = process.argv[2] || process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-02/reportfix';
const origin = 'https://preview.invalid';
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};

const allow = new Set(['beagu-school-subscription-v1', 'beagu-game-rank-ui-v12304', 'beagu-game-rank-snapshot-v12304', 'beagu-game-medal-placement-v12304',
  'beagu-game-medals-v12304', 'beagu-honor-core-v12310', 'beagu-honor-ui-v12311', 'beagu-first-participation-v1', 'beagu-region-honor-v1', 'school-search-card-v1',
  'master-percentiles-v1.2', 'beagu-card-report-analysis-v1', 'beagu-report-action-dock-v1', 'beagu-detail-rails-v1', 'beagu-rotary-picker-v1',
  '2026-approved-question-results', '2026-questionnaire-options-v1.2', 'public-school-basics-2026-v1', 'beagu-survey-fold-v1',
  'beagu-school-stars-v1', 'historical-questionnaire-choices', 'historical-original-questions', 'beagu-history-question-v1', 'school-facilities-v11126',
  'beagu-report-a1-layout-v1', 'beagu-dwell-ball-v1', 'beagu-bolly-widget-v1', 'beagu-first-visit-tour-v1',
  'transfer-tier-v1', 'promotion-designation-extended-v1', 'mbti-catalog', 'mbti-chip', 'mbti-registered-transport-v12307', 'mbti-edited-adapter', 'mbti-detail-footer']);
const DOMAINS_NEW = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const DOMAINS_OLD = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
// data/survey-region-domains-2026-v1.json national (R4) — 권위 파일과 대조한다.
const R4_DATA = JSON.parse(fs.readFileSync(path.join(root, 'data/survey-region-domains-2026-v1.json'), 'utf8'));
const R4_AVG = {}, R4_N = {};
R4_DATA.domains.forEach((d, i) => { R4_AVG['D0' + (i + 1)] = R4_DATA.national.values[d.key]; R4_N['D0' + (i + 1)] = R4_DATA.national.nSchools[d.key]; });
const R4_VALUES = [25.0, 75.0, 37.5, 45.0, 30.0, 40.0, 30.0, 30.0]; // 25.0·75.0·37.5는 사진 2의 실제 값
const R4_ABOVE = ['D02', 'D03', 'D04', 'D06', 'D08'];
const R4_BELOW = ['D01', 'D05', 'D07'];
const AVG_2025 = { D01: 36.97, D02: 28.50, D03: 24.40, D04: 53.94, D05: 40.93, D06: 36.46, D07: 33.63, D08: 23.16 };
const ABOVE_2025 = ['D03', 'D05', 'D06', 'D07', 'D08'];
const BELOW_2025 = ['D01', 'D02', 'D04'];
const GRADES = ['매우 낮음', '낮음', '중간', '높음', '매우 높음'];
const NAT_P = [50, 90, 90, 70, 50, 70, 50, 50]; // 칩(전국 백분위 등급) — 사진 2처럼 중간·매우 높음이 섞이게
const ORANGE = 'rgb(229, 105, 45)', WARM = 'rgb(183, 71, 20)', TEAL = 'rgb(0, 120, 108)', LINE = 'rgb(12, 34, 69)';

async function open(browser, width, tier) {
  const school_id = 'X123456';
  const school = { school_id, school_name: '가상봄초등학교', address: '서울특별시 서대문구 가상로 12', support_office: '서울특별시서부교육지원청', sido: '서울', sido_standard: '서울', establishment: '사립', status: '운영' };
  const token = 'a'.repeat(64);
  const domains26 = {
    year: 2026, school_id, access_level: 1, status: 'APPROVED', formula: '2026-DOMAIN-Q50-BURDEN-R4',
    items: DOMAINS_NEW.map((_, i) => ({
      key: 'D26R4_0' + (i + 1), value: R4_VALUES[i], status: 'APPROVED',
      comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2026, label: DOMAINS_OLD[i], school: school_id, value: R4_VALUES[i], level: 1,
        edition: '2026-DOMAIN-Q50-BURDEN-R4', region: '서울', regional: '중간', national: { p: NAT_P[i], label: GRADES[Math.min(4, Math.floor(NAT_P[i] / 20))] },
        size: '600명 이상', sizeYear: 2026, similar: '중간' }
    }))
  };
  const metrics2025 = DOMAINS_NEW.map((_, i) => ({
    group: '2025년 조사 영역별 점수 · 응답 표본 참고', label: DOMAINS_OLD[i], value: (20 + i * 6).toFixed(1) + '점', referenceYear: 2025, comparisonKind: 'average',
    comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2025, label: DOMAINS_OLD[i], school: school_id, value: 20 + i * 6, level: 1,
      edition: '2025-CURATED', region: '서울', regional: '중간', national: { p: 50, label: '중간' }, size: '600명 이상', sizeYear: 2024, similar: '중간' }
  }));
  const data = {
    'data/public-school-basics-2026-v1.json': { version: 'schoolinfo-2026-certified-v1', source_year: 2026, rows: Array.from({ length: 6277 }, (_, i) => [i ? 'Z' + String(i).padStart(6, '0') : school_id, i ? 312 : 582, 28, i ? 8 : 13, i ? 4 : 7]) },
    'data/public-school-reports-v1.json': {},
    'data/public-2023-2025-school-records-v2.json': { schoolIdsByYear: { 2023: [], 2024: [], 2025: [] } },
    'data/public-lv0-percentiles-v1.2.json': { data_version: 'public-lv0-20261120-all-regions-verified-percentiles-v1.4', publication_status: 'LV0_EXISTING_PUBLIC_SCOPE', rows: [{ school_id, percentiles: [null, null, null], statuses: ['EXISTING_PUBLIC_VALUE_PRESERVED', 'EXISTING_PUBLIC_VALUE_PRESERVED', 'EXISTING_PUBLIC_VALUE_PRESERVED'] }] },
    'rest/v1/beagu_home_cumulative_stats': [{ participation2026: { year: 2026, scope: 'public_valid_school_participation_v1', status: 'complete', revision: '1'.repeat(32), schoolIds: [] } }]
  };
  const mobile = width <= 768;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 960 }, deviceScaleFactor: 1, hasTouch: mobile, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', msg => { if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) errors.push('console: ' + msg.text().slice(0, 220)); });
  page.setDefaultTimeout(20000);
  await page.addInitScript(({ school, token }) => {
    if (token) localStorage.setItem('beagu-level-session-v1', token);
    try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' })); localStorage.setItem('beagu-bolly-quiet-v1', '1'); } catch (e) {}
    window.SUPABASE_URL = 'https://preview.invalid'; window.SUPABASE_PUBLISHABLE_KEY = 'fixture';
    window.supabaseClient = { from: table => {
      const data = table === 'schools' ? school : [];
      const query = new Proxy({ then: resolve => resolve({ data, error: null }) }, { get: (t, key) => key in t ? t[key] : () => query }); return query;
    } };
    window.BeaguSchoolLikes = { create() { const b = document.createElement('button'); b.innerHTML = '<span class="school-like-glyph">♡</span><span class="school-like-count">0</span>'; b.className = 'school-like-button'; return b; }, refreshCards() {} };
    window.BeaguSchoolViewCounts = { refreshOne(b) { b.querySelector('strong').textContent = '6'; } };
    window.BeaguOfficialSchoolRankReader = async () => ({ scope: 'verified_complete', categories: { total: [], volleyFastest: [], volleyScore: [], runScore: [] } });
    window.BeaguSchoolGamePoints = { readTotals: async () => new Map([[school.school_id, 520]]), refreshCards() {}, refreshOne() {} };
  }, { school, token: tier ? token : '' });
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
      if (body.action === 'school' && body.scope === 'history') return json({
        scope: 'history', school_id, level: tier, edited2026: true, editedPercentile: null, schoolQuestionModes: [], schoolQuestionSelections: [], historyStatus: 'OK',
        rows: tier ? [{ year: 2025, access_level: 1, summary: { metrics: metrics2025 } }] : [], participationYears: []
      });
      if (body.action === 'school') return json({
        scope: body.scope, school_id, level: tier, edited2026: true, editedPercentile: null,
        schoolQuestionResults2026: tier ? [{ questionId: 'Q05', row: -1, values: ['그렇다'] }] : [],
        schoolQuestionModes: [], historyStatus: 'OK', rows: [], participationYears: [], ...(tier ? { domains26 } : {})
      });
      if (body.action === 'percentiles') return json({ honorParticipation2026: { scope: 'approved_registered_edition_membership_v1', basis: 'current_approved_visible_edition', level: 1, year: 2026, status: 'complete_batch', schools: [] }, housingPricesStatus: 'OK', housingPrices: {}, remoteSchoolDesignations2026: {}, septemberParticipationRate2023: {}, septemberParticipationStatus: 'OK', values: {} });
      if (body.action === 'transfer_tiers') return json({ schools: {}, regulations: {}, scope_legend: {}, count: 0, years: [2025, 2026, 2027] });
      if (body.action === 'promotion_extended') return json({ schools: {} });
      if (body.action === 'survey_comparisons') return json({ year: body.year, region: body.region, items: {} });
      return json({ ok: true });
    }
    if (/^(styles|js)\/[.\w-]+\.(css|js)$/.test(p) && fs.existsSync(path.join(root, p)) && (!p.endsWith('.js') || allow.has(path.basename(p, '.js')))) return route.fulfill({ path: path.join(root, p) });
    return route.fulfill({ body: '', contentType: p.endsWith('.js') ? 'application/javascript' : 'text/plain' });
  });
  await page.goto(origin + '/school-report.html?school_id=' + school_id);
  await page.waitForFunction(t => (t === 0 ? true : document.querySelector('#tier' + t)?.getAttribute('aria-pressed') === 'true') && !document.querySelector('#mainContent').hidden, tier);
  await page.waitForFunction(() => !!document.querySelector('#reportA1Grid'), null, { timeout: 15000 });
  await page.waitForTimeout(1000);
  return { page, errors };
}

// #142(2027-01-02 22:23): #140의 연도별 접힘 4개는 가운데 연도 드롭다운(#reportA1CenterYear)으로 바뀌었다.
// 측정 전에 드롭다운으로 그 연도를 고른다(고른 해 패널 하나만 보인다).
const openYear = async (page, year) => {
  if (await page.locator('#reportA1CenterYear').inputValue() !== String(year)) await page.selectOption('#reportA1CenterYear', String(year));
  await page.waitForFunction(y => document.querySelector('#reportA1CenterCharts > .a1-year-panel[data-a1-year="' + y + '"]')?.hidden === false, year);
  await page.waitForTimeout(400);
};
const cardState = page => page.evaluate(() => {
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
  const R = el => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left * 10) / 10, r: Math.round(r.right * 10) / 10, w: Math.round(r.width * 10) / 10, t: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10 }; };
  const cardOf = y => document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="' + y + '"]');
  // #142: 연도 드롭다운은 한 해 패널만 보여 준다 — 2026·2025를 함께 재는 동안만 둘을 펼쳐 재고 되돌린다.
  const hostC = document.getElementById('reportA1CenterCharts');
  const wasHidden = [...hostC.querySelectorAll(':scope > .a1-year-panel[hidden]')];
  wasHidden.forEach(p => { p.hidden = false; });
  const out = { cards: document.querySelectorAll('#reportA1CenterCharts .a1-chart-card').length };
  for (const y of [2026, 2025]) {
    const card = cardOf(y);
    if (!card) { out[y] = null; continue; }
    const header = card.querySelector('.db-header');
    const headRefs = header ? [...header.querySelectorAll('.db-refs > span, .db-refs > button')] : [];
    const topics = [...card.querySelectorAll('.db-topic')];
    const rows = topics.map(t => {
      const line = t.querySelector('.a1-avg-line'), track = t.querySelector('.beagu-domain-track');
      const fill = t.querySelector('.beagu-domain-track > span:not(.a1-avg-line)');
      const score = t.querySelector('strong') || t.querySelector('.db-number > b');
      let lineOver = false;
      if (line && track) { const l = line.getBoundingClientRect(), tr = track.getBoundingClientRect(); lineOver = l.top < tr.top - 1 && l.bottom > tr.bottom + 1; }
      return {
        key: t.dataset.a1Key || t.dataset.a1R4Key || null, a1Key: t.dataset.a1Key || null, r4key: t.dataset.a1R4Key || null, avgSet: t.dataset.a1AvgSet || null,
        above: t.classList.contains('a1-bar-above'), below: t.classList.contains('a1-bar-below'), cmp: t.dataset.a1Compare || null,
        lineLeft: line ? parseFloat(line.style.left) : null, lineBg: line ? getComputedStyle(line).backgroundColor : null, lineW: line ? Math.round(line.getBoundingClientRect().width * 10) / 10 : null,
        lineOver, fillBg: fill ? getComputedStyle(fill).backgroundColor : null, scoreColor: score ? getComputedStyle(score).color : null,
        label: (t.querySelector('.a1-avg-label')?.textContent || '').trim(), labelTitle: t.querySelector('.a1-avg-label')?.title || '',
        n: t.querySelector('.a1-avg-label')?.getAttribute('data-a1-avg-n') || null, aria: track ? (track.getAttribute('aria-label') || '') : '',
        chips: [...t.querySelectorAll('.db-ref')].map(c => R(c)), refsRect: t.querySelector('.db-refs') ? R(t.querySelector('.db-refs')) : null
      };
    });
    const legend = card.querySelector('.a1-avg-legend');
    const more = legend ? legend.querySelector('.a1-avg-legend-more') : null;
    out[y] = {
      map: card.querySelector('[data-domain26]') ? (card.querySelector('[data-kr3x8]') ? 'b' : 'r4') : '2025',
      header: header ? { visible: vis(header), display: getComputedStyle(header).display, rect: R(header), text: header.textContent.replace(/\s+/g, ' ').trim(),
        refsRect: header.querySelector('.db-refs') ? R(header.querySelector('.db-refs')) : null,
        refs: headRefs.map(h => ({ text: h.textContent.trim(), rect: R(h), tag: h.tagName })) } : null,
      rows,
      legend: legend ? { visible: vis(legend), text: legend.innerText.replace(/\s+/g, ' ').trim(), full: legend.textContent.replace(/\s+/g, ' ').trim(),
        hasDetails: !!more, open: more ? more.open : null, summary: more ? (more.querySelector('summary')?.textContent || '').trim() : '',
        detailText: more ? (more.querySelector('.a1-avg-legend-detail')?.innerText || '').replace(/\s+/g, ' ').trim() : '',
        keysCount: legend.querySelectorAll('.a1-lg').length, keysH: Math.round(legend.querySelector('.a1-avg-legend-keys').getBoundingClientRect().height),
        sw: legend.scrollWidth, cw: legend.clientWidth, rect: R(legend) } : null,
      cardRect: R(card), sw: document.documentElement.scrollWidth, vw: innerWidth
    };
  }
  wasHidden.forEach(p => { p.hidden = true; });
  return out;
});

function checkHeader(label, card, expectRegion) {
  const h = card.header;
  ok(label + ' 칩 3열 상단 헤더 표시 — display:grid · 눈에 보임 · 「분야별 점수 | 전국 | ' + expectRegion + ' | 학교규모」',
    !!h && h.visible && h.display === 'grid' && h.rect.w > 200 && h.rect.h > 20 &&
    h.text.startsWith('분야별 점수') && h.refs.length === 3 && JSON.stringify(h.refs.map(x => x.text)) === JSON.stringify(['전국', expectRegion, '학교규모']), h);
  ok(label + ' 헤더 3열이 모든 행의 칩 3열과 세로 정렬(좌우 끝·열 경계 ±1.5px)',
    card.rows.length > 0 && card.rows.every(r => r.chips.length === 3 && r.refsRect &&
      Math.abs(h.refsRect.l - r.refsRect.l) <= 1.5 && Math.abs(h.refsRect.r - r.refsRect.r) <= 1.5 &&
      h.refs.every((c, i) => Math.abs(c.rect.l - r.chips[i].l) <= 1.5 && Math.abs(c.rect.r - r.chips[i].r) <= 1.5)),
    { headerRefs: h.refs.map(x => x.rect), row0: card.rows[0] && card.rows[0].chips });
}

function checkLegend(label, card, { source, notePart, noNote }) {
  const L = card.legend;
  ok(label + ' 작은 안내 텍스트 — 핵심 범례 한 줄 + 기본 접힘 「평균 기준 설명 보기」 토글 · 가로 잘림 0',
    !!L && L.visible && L.hasDetails && L.open === false && L.summary === '평균 기준 설명 보기' &&
    L.text.includes('우리 학교 점수 vs 전국 평균') && L.text.includes('평균보다 부담 큼') && L.text.includes('평균 이하') && L.text.includes('전국 평균') &&
    !L.text.includes('괄호 안 n은') && !L.text.includes(source) && L.sw <= L.cw + 1 && L.keysCount === 3 && L.keysH <= 24, L);
  ok(label + ' 접힌 토글 안에 원문 보존 — 출처 「' + source + '」' + (notePart ? ' · n 안내' : ' · n 안내 없음'),
    L.full.includes(source) && (notePart ? L.full.includes(notePart) : !L.full.includes('괄호 안 n은')) && !!L.detailText === false, L);
  ok(label + ' (닫힘) detail 안의 안내는 innerText에 노출되지 않음', L.detailText === '', L.detailText);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    /* ── 390px Lv.2 ─────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 390, 2);
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .a1-chart-card').length === 4, null, { timeout: 20000 });
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .db-topic .a1-avg-line').length === 8, null, { timeout: 20000 });
      await openYear(page, 2025);
      await page.waitForTimeout(300);
      const s = await cardState(page);
      const c26 = s[2026], c25 = s[2025];

      // ① 헤더
      ok('390/Lv2 2026 카드 = 2026 R4 분야별 지수(data-kr3x8 없음) · 2025 카드 존재 · 연도 패널 4개(#140)', c26 && c26.map === 'r4' && c25 && c25.map === '2025' && s.cards === 4, [c26 && c26.map, c25 && c25.map, s.cards]);
      checkHeader('390/Lv2 2026 R4', c26, '서울');
      checkHeader('390/Lv2 2025 분야별', c25, '서울');

      // ② R4 8분야 전국 평균 세로선 + 주황/초록
      ok('390/Lv2 2026 R4 8분야 행 모두 data-a1-avg-set=r4 · R4 평균 세로선(|) #0c2245 · 2px · 트랙 위아래 돌출',
        c26.rows.length === 8 && c26.rows.every((r, i) => r.avgSet === 'r4' && r.key === 'D0' + (i + 1) && r.lineBg === LINE && r.lineW === 2 && r.lineOver &&
          typeof r.lineLeft === 'number' && Math.abs(r.lineLeft - R4_AVG[r.key]) < 0.06), c26.rows.map(r => [r.key, r.lineLeft, r.lineBg, r.lineW, r.lineOver]));
      ok('390/Lv2 2026 R4 막대·숫자 주황(평균 초과 5개)·초록(평균 이하 3개) — B안과 같은 기준(value > avg)',
        JSON.stringify(c26.rows.filter(r => r.above).map(r => r.key)) === JSON.stringify(R4_ABOVE) &&
        JSON.stringify(c26.rows.filter(r => r.below).map(r => r.key)) === JSON.stringify(R4_BELOW) &&
        c26.rows.every(r => r.cmp === (r.above ? 'above' : 'below') && (r.above ? (r.fillBg === ORANGE && r.scoreColor === WARM) : (r.below && r.fillBg === TEAL && r.scoreColor === TEAL))),
        c26.rows.map(r => [r.key, r.cmp, r.fillBg, r.scoreColor]));
      ok('390/Lv2 2026 R4 행 라벨 “전국 평균 XX.X점 (n N)” · R4 출처 툴팁·유효 학교 수(n) 병기',
        c26.rows[0].label === '전국 평균 36.6점 (n 1085)' && c26.rows[1].label === '전국 평균 26.4점 (n 989)' && c26.rows[2].label === '전국 평균 14.2점 (n 880)' &&
        c26.rows[0].labelTitle.includes('2026 R4 전국 학교 평균') && c26.rows[0].aria === '교직 자율성과 역할 25.0점, 전국 평균 36.6점 (유효 학교 1085곳), 평균 이하' &&
        c26.rows.every(r => r.n === String(R4_N[r.key]) && r.label === '전국 평균 ' + R4_AVG[r.key].toFixed(1) + '점 (n ' + R4_N[r.key] + ')'), c26.rows.map(r => [r.key, r.label, r.n, r.title]));
      // #142(2027-01-02 22:23 석담님 「해당 기준이나 분야를 클릭하면 역대 설문결과에서 해당되는 문항이 나타나도록」):
      // 2026 공개 8분야는 R4(D26R4_01~08)와 B안(D01~D08)이 같은 분야 이름·같은 키 순서다 → R4 행도 data-a1-key로 연결 문항을 연다.
      ok('390/Lv2 2026 R4 행에도 data-a1-key(D01~D08) = R4 key — 클릭하면 연결 문항 필터', c26.rows.every(r => r.a1Key === r.r4key && r.r4key), c26.rows.map(r => [r.key, r.a1Key, r.r4key]));
      ok('390/Lv2 2025 분야별 8행에도 세로선·주황/초록 그대로(회귀 없음)',
        c25.rows.length === 8 && c25.rows.every((r, i) => r.key === 'D0' + (i + 1) && Math.abs(r.lineLeft - AVG_2025[r.key]) < 0.06 && r.lineBg === LINE && r.lineOver) &&
        JSON.stringify(c25.rows.filter(r => r.above).map(r => r.key)) === JSON.stringify(ABOVE_2025) &&
        JSON.stringify(c25.rows.filter(r => r.below).map(r => r.key)) === JSON.stringify(BELOW_2025) &&
        c25.rows.every(r => r.fillBg === (r.above ? ORANGE : TEAL) && r.scoreColor === (r.above ? WARM : TEAL) && r.n === null && !r.labelTitle.includes('유효 학교 수 n')), c25.rows.map(r => [r.key, r.lineLeft, r.cmp]));

      // #142: R4 분야 행을 누르면 그 분야의 연결 문항만 남기고(모바일은 역대 설문 탭으로 자동 전환) 해석도 펼친다.
      await openYear(page, 2026); // 드롭다운을 2026년으로 되돌려 2026 패널을 보이게 한다(한 번에 한 해만 보임)
      await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .db-topic summary').first().click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'history' && !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(200);
      const afterClick = await page.evaluate(() => ({
        tab: document.getElementById('reportA1Grid').dataset.a1Tab, filterHidden: document.getElementById('reportA1FilterBar').hidden,
        filterText: (document.getElementById('reportA1FilterBar').innerText || '').replace(/\s+/g, ' ').trim(),
        open: document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .db-topic').open
      }));
      ok('390/Lv2 2026 R4 행 클릭 → 역대 설문 탭 전환 + 「교직 자율성과 역할」 연결 문항 필터(5문항) + 해석 펼침',
        afterClick.tab === 'history' && afterClick.filterHidden === false && afterClick.filterText.includes('‘교직 자율성과 역할’ 연결 문항 · 2026년 · 5문항') && afterClick.open === true, afterClick);
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      await page.waitForTimeout(250);

      // ③ 작은 안내 텍스트 접힘 토글
      checkLegend('390/Lv2 2026 R4', c26, { source: '2026 R4 전국 학교 평균', notePart: '괄호 안 n은 그 분야의 전국 평균에 쓰인 유효 학교 수입니다' });
      ok('390/Lv2 2026 R4 범례 full — 8분야 n 값(1,085 … 980) 모두 보존',
        c26.legend.full.includes('교직 자율성과 역할 n 1,085') && c26.legend.full.includes('교직원 관계와 문화 n 989') && c26.legend.full.includes('교사 근무환경 n 807') && c26.legend.full.includes('학생·학부모 관계와 대응 n 980'), c26.legend.full.slice(0, 400));
      checkLegend('390/Lv2 2025 분야별', c25, { source: '2025 전국 평균', notePart: null });
      ok('390/Lv2 2026 R4 범례에는 B안 출처(2026 B안 전국 학교 평균)가 섞이지 않는다', !c26.legend.full.includes('B안'));

      // 헤더·범례 가로 넘침 없음
      const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
      ok('390/Lv2 가로 넘침 0', ov.sw <= ov.vw + 1, ov);

      // 스크린샷: ① 기본(접힘) 상단 — 헤더·범례·첫 행
      await page.evaluate(() => { const l = document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend'); l.scrollIntoView({ block: 'start' }); window.scrollBy(0, -84); });
      await page.waitForTimeout(200);
      await shot(page, 'mobile390-measures-r4-top.png');
      // 스크린샷: 범례 토글 펼침
      await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend-toggle').click();
      await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend-more')?.open === true);
      const opened = await page.evaluate(() => {
        const d = document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend-more'), l = d.closest('.a1-avg-legend');
        return { open: d.open, text: d.innerText.replace(/\s+/g, ' ').trim(), sw: l.scrollWidth, cw: l.clientWidth };
      });
      ok('390/Lv2 범례 토글 펼침 — 출처·n 안내 원문 표시 · 가로 잘림 0', opened.open && opened.text.includes('전국 평균 기준') && opened.text.includes('2026 R4 전국 학교 평균') && opened.text.includes('괄호 안 n은 그 분야의') && opened.sw <= opened.cw + 1, opened);
      await page.evaluate(() => { const l = document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend'); l.scrollIntoView({ block: 'start' }); window.scrollBy(0, -84); });
      await page.waitForTimeout(200);
      await shot(page, 'mobile390-measures-r4-legend-open.png');
      await page.locator('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend-toggle').click();
      await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .a1-avg-legend-more')?.open === false);
      // 스크린샷: 주황·초록 막대·세로선이 보이는 중간(교직원 관계와 문화·근무와 휴가) + 2025 헤더
      await page.evaluate(() => { document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .db-topic:nth-of-type(2)')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
      await page.waitForTimeout(200);
      await shot(page, 'mobile390-measures-r4-bars.png');
      await page.evaluate(() => { document.querySelector('#reportA1CenterCharts .a1-chart-card[data-a1-year="2025"] .db-header')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
      await page.waitForTimeout(200);
      await shot(page, 'mobile390-measures-2025-header.png');
      ok('390/Lv2 console/page error 0', errors.length === 0, errors.slice(0, 5));
      await page.close();
    }

    /* ── 1440px Lv.2 ────────────────────────────────────────────── */
    {
      const { page, errors } = await open(browser, 1440, 2);
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .a1-chart-card').length === 4, null, { timeout: 20000 });
      await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts .a1-chart-card[data-a1-year="2026"] .db-topic .a1-avg-line').length === 8, null, { timeout: 20000 });
      await openYear(page, 2025);
      await page.waitForTimeout(300);
      const s = await cardState(page);
      const c26 = s[2026], c25 = s[2025];
      checkHeader('1440/Lv2 2026 R4', c26, '서울');
      checkHeader('1440/Lv2 2025 분야별', c25, '서울');
      ok('1440/Lv2 2026 R4 8행 세로선·주황/초록·라벨 그대로', c26.rows.length === 8 &&
        c26.rows.every(r => r.lineBg === LINE && r.lineW === 2 && r.lineOver && Math.abs(r.lineLeft - R4_AVG[r.key]) < 0.06 && r.fillBg === (r.above ? ORANGE : TEAL)) &&
        JSON.stringify(c26.rows.filter(r => r.above).map(r => r.key)) === JSON.stringify(R4_ABOVE), c26.rows.map(r => [r.key, r.lineLeft, r.cmp]));
      checkLegend('1440/Lv2 2026 R4', c26, { source: '2026 R4 전국 학교 평균', notePart: '괄호 안 n은 그 분야의 전국 평균에 쓰인 유효 학교 수입니다' });
      checkLegend('1440/Lv2 2025 분야별', c25, { source: '2025 전국 평균', notePart: null });
      const cols = await page.evaluate(() => {
        const r = s => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), d: getComputedStyle(e).display }; };
        return { left: r('#reportA1ColLeft'), center: r('#reportA1ColCenter'), right: r('#reportA1ColRight'), gridCols: getComputedStyle(document.getElementById('reportA1Grid')).gridTemplateColumns.split(' ').length };
      });
      ok('1440/Lv2 데스크탑 3열 유지 · 가로 넘침 0', cols.gridCols === 3 && cols.left.r <= cols.center.l + 1 && cols.center.r <= cols.right.l + 1 && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)), cols);
      ok('1440/Lv2 console/page error 0', errors.length === 0, errors.slice(0, 5));
      await page.evaluate(() => { document.getElementById('reportA1Grid').scrollIntoView({ block: 'start' }); window.scrollBy(0, -10); });
      await page.waitForTimeout(250);
      await shot(page, 'desktop1440-measures-r4.png');
      await page.close();
    }

    console.log('PASS v20270102 reportfix1 browser — 2026 R4 전국 평균선·주황/초록 · 칩 3열 헤더 정렬 · 안내 접힘 토글 · 390/1440 · 스크린샷 ' + SHOTS + ' (' + total + ')');
  } finally { await browser.close(); }
})().catch(e => { console.error(e && e.stack || e); process.exitCode = 1; });
