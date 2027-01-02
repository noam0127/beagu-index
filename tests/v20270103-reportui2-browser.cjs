'use strict';
/*
 * #142 (석담님 2027-01-02 22:23 직접 지시) 상세조회 UI 개편 브라우저 실측 — 로컬 전용, 외부 네트워크 없음.
 *  fixture·정적 서버·Supabase 가로채기는 #140 reportdesk-browser 에서 그대로 가져왔다(백마초 7621063 · Lv.2 · 2026 R4·2025 8분야).
 *  로컬 정적 서버로 school-report.html?school_id=7621063 (백마초등학교 · 승인 공개값 fixture · Lv.2)을 열어
 *   ① 가운데 ‘분야별 지수’ 아코디언 → 연도 드롭다운(#reportA1CenterYear): 선택한 해의 3기준·8분야 하나만 보인다
 *   ② 오른쪽 연도 탭(2026·2025·2024·2023·전체)과 드롭다운 양방향 동기화(전체는 드롭다운 유지)
 *   ③ 기준·분야 클릭(2026 R4 분야 행 · 3기준 버튼) → 오른쪽 ‘역대 설문결과’에 연결 문항만 남김
 *   ④ 2024·2023: 「개별 학교 소급 점수는 인계 대기 중」+ 연결 문항 목록, 데이터 슬롯(setRetroSchools)에 넣으면 점수 렌더
 *   ⑤ 기본카드: 연도별 가로 백분위 줄·전년 대비·조사기록 삭제, 오른쪽 세로 막대그래프(#beaguYearGraph)를 기본카드 안으로 이동
 *   ⑥ 1440·1280·390: 넘침 0 · 콘솔/404 0
 * usage: node tests/v20270103-reportui2-browser.cjs [shotsDir]
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let pw; try { pw = require('/workspace/tmp/pw/node_modules/playwright'); } catch (e) { pw = require('playwright'); }
const { chromium } = pw;

const root = path.resolve(__dirname, '..');
const SHOTS = process.argv[2] || process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-03/report-ui2/test';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 900))); throw new Error(name); }
  total += 1; console.log('ok ' + total + ' ' + name);
};
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

/* ── 정적 서버 ── */
function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
        const file = path.join(root, p);
        if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res);
      } catch (e) { res.writeHead(500); res.end('error'); }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

/* ── 7621063 백마초등학교 fixture (승인 공개값) ── */
const SCHOOL_ID = '7621063';
const school = { school_id: SCHOOL_ID, school_name: '백마초등학교', address: '경기도 고양시 일산동구 백마로 12', support_office: '경기도고양교육지원청', sido: '경기', sido_standard: '경기', establishment: '공립', status: '운영' };
const GRADES = ['매우 낮음', '낮음', '중간', '높음', '매우 높음'];
const gradeFor = p => GRADES[Math.min(4, Math.floor(p / 20))];
const DOMAINS_NEW = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const DOMAINS_OLD = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
const R4 = {
  D26R4_01: { value: 16.7, natP: 26.1, regP: 22.6, simP: 23.4 }, D26R4_02: { value: 8.3, natP: 29.8, regP: 26.0, simP: 27.5 },
  D26R4_03: { value: 6.3, natP: 35.2, regP: 31.0, simP: 30.4 }, D26R4_04: { value: 36.1, natP: 63.2, regP: 59.1, simP: 56.7 },
  D26R4_05: { value: 16.7, natP: 15.0, regP: 14.6, simP: 12.2 }, D26R4_06: { value: 12.2, natP: 35.8, regP: 54.4, simP: 34.4 },
  D26R4_08: { value: 12.5, natP: 31.3, regP: 28.0, simP: 32.5 }
};
const DOMAINS_2025 = { '교직관행': 42.7, '교직원 문화': 41.9, '복무관행': 21.9, '업무부하': 64.0, '조직운영': 35.0, '체험학습 관행': 0.0, '학교환경': 26.5, '학생·학부모 문화': 12.5 };

function domains26() {
  const idx = { D26R4_01: 0, D26R4_02: 1, D26R4_03: 2, D26R4_04: 3, D26R4_05: 4, D26R4_06: 5, D26R4_08: 7 };
  return {
    year: 2026, school_id: SCHOOL_ID, access_level: 1, status: 'APPROVED', formula: '2026-DOMAIN-Q50-BURDEN-R4',
    items: Object.keys(R4).map(key => {
      const i = idx[key], r = R4[key];
      return { key, value: r.value, status: 'APPROVED', comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2026, label: DOMAINS_OLD[i], school: SCHOOL_ID, value: r.value, level: 1,
        edition: '2026-DOMAIN-Q50-BURDEN-R4', region: '경기', regional: gradeFor(r.regP), national: { p: r.natP, label: gradeFor(r.natP) }, size: '300~599명', sizeYear: 2026, similar: gradeFor(r.simP) } };
    })
  };
}
function metrics2025() {
  return DOMAINS_NEW.map((_, i) => {
    const label = DOMAINS_OLD[i], value = DOMAINS_2025[label];
    return { group: '2025년 조사 영역별 점수 · 응답 표본 참고', label, value: value.toFixed(1) + '점', referenceYear: 2025, comparisonKind: 'average',
      comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2025, label, school: SCHOOL_ID, value, level: 1, edition: '2025-CURATED', region: '경기', regional: '중간', national: { p: 50, label: '중간' }, size: '300~599명', sizeYear: 2024, similar: '중간' } };
  });
}

const SUPABASE = 'https://snvzwrexuqavnfvzgxqj.supabase.co';
const json = (route, data) => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(data) });

async function handleSupabase(route, state) {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
  if (p.startsWith('/functions/v1/')) {
    const fn = p.split('/')[3] || '';
    if (body.action === 'stay_ball_award') { state.awardCalls = (state.awardCalls || 0) + 1; return json(route, { ok: true, awarded: false, outcome: 'too_soon' }); }
    if (fn === 'beagu-level-api') {
      const action = body.action;
      if (action === 'verify') return json(route, { level: 2, authKind: 'personal', provisional: false, expires_at: '2099-01-01T00:00:00Z' });
      if (action === 'school' && body.scope === 'history') return json(route, {
        scope: 'history', school_id: SCHOOL_ID, level: 2, edited2026: true, editedPercentile: null, schoolQuestionModes: [], schoolQuestionSelections: [], historyStatus: 'OK',
        rows: [{ year: 2025, access_level: 1, summary: { metrics: metrics2025() } },
          { year: 2024, access_level: 1, summary: { metrics: [{ group: '편집본 공식 학교정보', label: '2024년 전국 백분위', value: '39.80%' }] } },
          { year: 2023, access_level: 1, summary: { metrics: [{ group: '편집본 공식 학교정보', label: '2023년 전국 백분위', value: '86.43%' }] } }],
        participationYears: [2025]
      });
      if (action === 'school') return json(route, { scope: body.scope || 'latest', school_id: SCHOOL_ID, level: 2, edited2026: true, editedPercentile: 53.88,
        schoolQuestionResults2026: [{ questionId: 'Q05', row: -1, values: ['그렇다'] }], schoolQuestionModes: [], historyStatus: 'OK', rows: [], participationYears: [2025], domains26: domains26() });
      if (action === 'percentiles') return json(route, { honorParticipation2026: { scope: 'approved_registered_edition_membership_v1', basis: 'current_approved_visible_edition', level: 1, year: 2026, status: 'complete_batch', schools: [] }, housingPricesStatus: 'OK', housingPrices: {}, remoteSchoolDesignations2026: {}, septemberParticipationRate2023: {}, septemberParticipationStatus: 'OK', values: {} });
      if (action === 'transfer_tiers') return json(route, { schools: {}, regulations: {}, scope_legend: {}, count: 0, years: [2025, 2026, 2027] });
      if (action === 'promotion_extended') return json(route, { schools: {} });
      if (action === 'survey_comparisons') return json(route, { year: body.year, region: body.region || '경기', items: {} });
      return json(route, { ok: true });
    }
    return json(route, { ok: true });
  }
  if (p === '/rest/v1/schools') return json(route, (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? school : [school]);
  if (p === '/rest/v1/beagu_2025_empirical_percentiles') return route.fulfill({ status: 200, contentType: 'application/vnd.pgrst.object+json; charset=utf-8', body: 'null' });
  return json(route, []);
}

async function open(browser, origin, width, extraQuery, opts = {}) {
  const mobile = width <= 768;
  const state = { awardCalls: 0 };
  const context = await browser.newContext({ viewport: { width, height: opts.height || (mobile ? 844 : 1000) }, deviceScaleFactor: 1, hasTouch: mobile, reducedMotion: opts.motion || 'reduce' });
  const page = await context.newPage();
  const errors = [], missing = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(origin)) missing.push(r.status() + ' ' + r.url()); });
  page.setDefaultTimeout(25000);
  await page.addInitScript(({ school }) => {
    try {
      localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' }));
      localStorage.setItem('beagu-bolly-quiet-v1', '1');
    } catch (e) {}
    const tables = { schools: [school] };
    window.__beaguCreateClient = function () {
      function from(table) {
        const st = { filters: [], single: false };
        const q = {
          select() { return q; }, eq(c, v) { st.filters.push([c, v]); return q; }, neq() { return q; }, in() { return q; }, ilike() { return q; },
          is() { return q; }, gte() { return q; }, lte() { return q; }, lt() { return q; }, gt() { return q; }, not() { return q; }, or() { return q; },
          filter() { return q; }, match() { return q; }, order() { return q; }, limit() { return q; }, range() { return q; },
          maybeSingle() { st.single = true; return q; }, single() { st.single = true; return q; },
          insert() { return Promise.resolve({ data: null, error: null }); }, update() { return q; }, delete() { return q; }, upsert() { return Promise.resolve({ data: null, error: null }); },
          then(resolve, reject) {
            let rows = (tables[table] || []).slice();
            for (const [c, v] of st.filters) rows = rows.filter(r => r && r[c] === v);
            const out = st.single ? (rows[0] || null) : rows;
            Promise.resolve().then(() => resolve({ data: out, error: null })).then(resolve, reject);
          }
        };
        return q;
      }
      return { from, rpc: () => Promise.resolve({ data: null, error: null }), auth: { getSession: () => Promise.resolve({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, removeAllChannels() {} };
    };
  }, { school });
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(origin)) return route.continue();
    if (url.startsWith(SUPABASE)) return handleSupabase(route, state);
    if (url.includes('cdn.jsdelivr.net')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.supabase={createClient(){return window.__beaguCreateClient();}};' });
    return route.abort();
  });
  await page.goto(origin + '/school-report.html?school_id=' + SCHOOL_ID + (extraQuery || ''));
  await page.waitForFunction(() => !document.querySelector('#mainContent').hidden, null, { timeout: 25000 });
  await page.waitForFunction(() => !!document.querySelector('#reportA1Grid'), null, { timeout: 25000 });
  await page.waitForFunction(() => document.querySelectorAll('#reportA1CenterCharts > .a1-year-panel').length === 4, null, { timeout: 25000 });
  await page.waitForTimeout(1200);
  return { context, page, errors, missing, state };
}


const chartState = page => page.evaluate(() => {
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
  const q = s => document.querySelector(s);
  const trend = q('#reportA1Trend'), graph = q('#beaguYearGraph'), left = q('#reportA1ColLeft');
  const svg = graph ? graph.querySelector('svg') : null;
  return {
    trendExists: !!trend, trendInLeft: !!(trend && left && left.contains(trend)),
    trendAfterBasic: !!(trend && q('#reportBasicCard') && q('#reportBasicCard').nextElementSibling === trend),
    graphInTrend: !!(trend && graph && trend.contains(graph)), graphVis: vis(graph),
    bars: graph ? [...graph.querySelectorAll('[data-plot-year]')].map(g => ({ y: g.dataset.plotYear, v: (g.querySelector('[data-year-value]') ? 'bar' : 'none'), label: (g.textContent || '').replace(/\s+/g, ' ').trim() })) : [],
    values: graph ? [...graph.querySelectorAll('[data-year-value]')].map(r => r.getAttribute('data-year-value') + ':' + (r.getAttribute('height') || r.getAttribute('y2') || '')) : [],
    aria: svg ? svg.getAttribute('aria-label') : null,
    svgW: svg ? Math.round(svg.getBoundingClientRect().width) : 0, svgH: svg ? Math.round(svg.getBoundingClientRect().height) : 0,
    changesVis: vis(graph ? graph.querySelector('.beagu-chart-changes') : null),
    changesDisplay: graph && graph.querySelector('.beagu-chart-changes') ? getComputedStyle(graph.querySelector('.beagu-chart-changes')).display : null,
    title: (graph && graph.querySelector('h4') ? graph.querySelector('h4').textContent : ''),
    graphInRight: !!document.querySelector('#reportA1ColRight #beaguYearGraph'),
    rows: [2026, 2025, 2024, 2023].map(y => { const r = q('#reportBasicCard .glory-year-row[data-year="' + y + '"]'); return r ? { y, vis: vis(r), display: getComputedStyle(r).display } : null; }),
    changeVis: vis(q('#reportBasicCard .glory-year-change')),
    recordVis: vis(q('#reportBasicCard .glory-record-years')),
    recordText: (q('#reportBasicCard .glory-record-years')?.textContent || '').trim(),
    leftText: (left?.innerText || '').replace(/\s+/g, ' '),
    rightHeadText: (q('#reportA1ColRight')?.innerText || '').replace(/\s+/g, ' ').slice(0, 260),
    sw: document.documentElement.scrollWidth, vw: innerWidth
  };
});

const centerState = page => page.evaluate(() => {
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
  const sel = document.getElementById('reportA1CenterYear');
  const panels = [...document.querySelectorAll('#reportA1CenterCharts > .a1-year-panel')].map(p => ({ y: p.dataset.a1Year, hidden: p.hidden, vis: vis(p), h: Math.round(p.getBoundingClientRect().height), text: (p.innerText || '').replace(/\s+/g, ' ') }));
  const shown = panels.filter(p => p.vis);
  const box = document.getElementById('reportA1CenterYearBar');
  return {
    tag: sel ? sel.tagName : null, value: sel ? sel.value : null, options: sel ? [...sel.options].map(o => o.textContent) : [],
    selVis: vis(sel), selInCenter: !!(sel && document.getElementById('reportA1ColCenter').contains(sel)), selH: Math.round(sel?.getBoundingClientRect().height || 0),
    barInHead: !!(box && document.getElementById('reportA1CenterHead').contains(box)),
    panels: panels.map(p => ({ y: p.y, hidden: p.hidden, vis: p.vis, h: p.h })),
    shown: shown.map(p => p.y), shownText: shown.map(p => p.text).join(' '),
    oldDetails: document.querySelectorAll('#reportA1CenterCharts details.a1-year-panel, #reportA1CenterCharts summary.a1-year-summary').length,
    detailsPanels: document.querySelectorAll('#reportA1CenterCharts > details').length,
    activeTabs: [...document.querySelectorAll('#reportA1YearTabs button[aria-selected="true"]')].map(b => b.innerText.trim()),
    openYears: [...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year),
    sw: document.documentElement.scrollWidth, vw: innerWidth
  };
});

const rowsOf = (page, year) => page.evaluate(y => {
  const body = document.querySelector('#historyYears > details[data-year="' + y + '"] > .report-body');
  if (!body) return null;
  const rows = [...body.querySelectorAll('.question-row')];
  return { total: rows.length, hidden: rows.filter(r => r.getAttribute('data-a1-x') === '1' ? false : false).length,
    hiddenA1: rows.filter(r => r.classList.contains('a1-row-hidden')).length,
    linked: rows.filter(r => r.classList.contains('a1-linked')).map(r => (r.querySelector('.question-code')?.textContent || '').trim().split('.')[0]),
    vis: rows.filter(r => r.getClientRects().length && getComputedStyle(r).display !== 'none').length };
}, year);

const filterBar = page => page.evaluate(() => { const b = document.getElementById('reportA1FilterBar'); return { hidden: b.hidden, text: (b.innerText || '').replace(/\s+/g, ' ').trim(), button: (b.querySelector('button')?.innerText || '').trim() }; });
const btnState = (page, year, key) => page.evaluate(({ year, key }) => {
  const b = document.querySelector('#reportA1CenterCharts .a1-year-panel[data-a1-year="' + year + '"] .a1-link-btn[data-a1-key="' + key + '"]');
  if (!b) return null;
  return { pressed: b.getAttribute('aria-pressed'), disabled: b.disabled, tag: (b.querySelector('.a1-link-tag')?.textContent || '').trim(), score: (b.querySelector('.a1-link-score')?.textContent || '').trim(), text: (b.innerText || '').replace(/\s+/g, ' ').trim(), aria: b.getAttribute('aria-label'), h: Math.round(b.getBoundingClientRect().height) };
}, { year, key });

// 닷 인계 확정 스키마(#2946·#2947): [{method:'RETRO-20261229-v1', year, rows:[{school_code, T,J,P,D01…D08}]}] · 숫자 또는 null
// 2024 D04는 실제 0점, 2023 D05는 null(조사했지만 학교 유효 자료 없음) — 미조사(D06~D08/2024 D06·D08)는 데이터의 null과 다르게 표시돼야 한다.
const RETRO = [
  { method: 'RETRO-20261229-v1', year: 2023, rows: [{ school_code: '7621063', T: 41.7, J: 33.3, P: 47.9, D01: 18.8, D02: 41.2, D03: 28.4, D04: 61.5, D05: null, D06: null, D07: null, D08: null }] },
  { method: 'RETRO-20261229-v1', year: 2024, rubric: { T: ['Q02', 'Q07'] }, rows: [{ school_code: '7621063', T: 39.6, J: 30.7, P: 64.2, D01: 25.1, D02: 22.8, D03: 20.3, D04: 0, D05: 63.8, D06: null, D07: 41.9, D08: null }] }
];

(async () => {
  const server = await serve();
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  let summary = [];
  try {
    /* ── A. 1440 데스크탑 (Lv.2) ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 1440);
      await page.waitForFunction(() => document.querySelector('#beaguYearGraph svg [data-plot-year]'), null, { timeout: 25000 });
      await page.waitForTimeout(400);

      /* A1. 기본카드: 가로 백분위 줄 삭제 · 연도별 세로 막대그래프 이동 */
      const c = await chartState(page);
      ok('1440 기본카드: 화면의 세로 막대그래프(#beaguYearGraph)가 기본카드 열(#reportA1ColLeft) 안에 있다',
        c.trendExists && c.trendInLeft && c.graphInTrend && c.graphVis, { trendInLeft: c.trendInLeft, graphInTrend: c.graphInTrend, graphVis: c.graphVis });
      ok('1440 기본카드: #reportA1Trend가 #reportBasicCard 바로 뒤(그 자리)에 있다', c.trendAfterBasic);
      ok('1440 기본카드: 세로 막대그래프가 4개 연도(2023·2024·2025·2026)와 값 86.4/60.2/53.9/53.9%를 그대로 그린다',
        c.bars.length === 4 && JSON.stringify(c.bars.map(b => b.y)) === JSON.stringify(['2023', '2024', '2025', '2026']) &&
        c.bars.every(b => b.v === 'bar') && c.bars[0].label.includes('86.4%') && c.bars[1].label.includes('60.2%') && c.bars[2].label.includes('53.9%') && c.bars[3].label.includes('53.9%') && c.bars[3].label.includes('2026'), c.bars);
      ok('1440 기본카드: 차트 제목 「배구지수 백분위」 · svg 크기 양수(가로 잘림 없음)', c.title === '배구지수 백분위' && c.svgW > 150 && c.svgH > 80 && c.sw <= c.vw + 1, { title: c.title, svgW: c.svgW, svgH: c.svgH });
      ok('1440 기본카드: 연도별 가로 백분위 줄(2025·2024·2023) 삭제(display:none) · 2026 현재 값 줄은 유지',
        c.rows.every(r => r) && !c.rows[1].vis && !c.rows[2].vis && !c.rows[3].vis && c.rows[1].display === 'none' && c.rows[2].display === 'none' && c.rows[3].display === 'none' && c.rows[0].vis, c.rows);
      ok('1440 기본카드: 「전년 대비 백분위 변화」·「조사기록」 줄 삭제', !c.changeVis && !c.recordVis, { change: c.changeVis, record: c.recordVis, recordText: c.recordText });
      ok('1440 기본카드: 화면 글자에 「전년 대비 백분위 변화」·「조사기록」·가로 막대 연도 줄이 없다 · 「역대 평균 배구지수」·「2026 배구지수」는 남는다',
        !c.leftText.includes('전년 대비 백분위 변화') && !c.leftText.includes('조사기록') && c.leftText.includes('역대 평균 배구지수 (2023~2026)') && c.leftText.includes('2026 배구지수') && c.leftText.includes('53.9%') && c.leftText.includes('63.6%'), c.leftText.slice(0, 400));
      ok('1440 기본카드: 세로 막대그래프의 최초·전년 대비 요약 상자(.beagu-chart-changes) 감춤(중복 정리)',
        c.changesVis === false && c.changesDisplay === 'none' && !c.leftText.includes('최초 유효 조사 대비') && !c.leftText.includes('최근 전년 대비'), { vis: c.changesVis, display: c.changesDisplay });
      ok('1440 오른쪽 열: 세로 막대그래프 없음(중복 차트 0) — 곧바로 연도 본문(문항)이 시작된다',
        c.graphInRight === false && !c.rightHeadText.includes('배구지수 백분위') && c.rightHeadText.includes('문항 검색') && c.rightHeadText.includes('2026년 · 53.9%'), c.rightHeadText);
      await shot(page, 'desktop-1440-top.png');

      /* A2. 가운데 연도 드롭다운 */
      const s0 = await centerState(page);
      ok('1440 가운데: 연도 드롭다운은 SELECT · 2026년·2025년·2024년·2023년 옵션 · 기본 2026년 · 가운데 머리 안',
        s0.tag === 'SELECT' && s0.selVis && s0.selInCenter && s0.barInHead && s0.selH >= 44 && s0.value === '2026' &&
        JSON.stringify(s0.options) === JSON.stringify(['2026년', '2025년', '2024년', '2023년']), s0);
      ok('1440 가운데: 옛 아코디언(details.a1-year-panel·summary.a1-year-summary) 없음 — 패널은 section 4개', s0.oldDetails === 0 && s0.detailsPanels === 0 && s0.panels.length === 4, s0.panels);
      ok('1440 가운데: 기본은 2026년 패널 하나만 보인다(나머지 3개 hidden)', JSON.stringify(s0.shown) === JSON.stringify(['2026']) &&
        s0.panels.filter(p => p.y !== '2026').every(p => p.hidden), s0.panels);
      ok('1440 가운데 2026: 3기준 3개 버튼 + 8분야 8행(교외 체험학습 포함) · 공식 명칭',
        ['시간의 보장', '존엄과 자율성', '공정하고 투명한 운영'].every(n => s0.shownText.includes(n)) && DOMAINS_NEW.every(n => s0.shownText.includes(n)) &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2026"] .a1-crit-links button.a1-link-btn').count() === 3 &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2026"] details.db-topic').count() === 8, s0.shownText.slice(0, 200));
      ok('1440 가운데: 3기준 버튼은 40px 이상 터치 목표 · aria-pressed=false', (await btnState(page, 2026, 'T')).pressed === 'false' && (await btnState(page, 2026, 'T')).h >= 40 && (await btnState(page, 2026, 'T')).aria.includes('문항'), await btnState(page, 2026, 'T'));

      /* A3. 드롭다운 → 오른쪽 연도 탭 동기화 */
      await page.selectOption('#reportA1CenterYear', '2025');
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2025"]');
      await page.waitForTimeout(500);
      const s25 = await centerState(page);
      ok('드롭다운 2025년 → 오른쪽 연도 탭 2025년 선택 · 2025 본문 열림', JSON.stringify(s25.activeTabs) === JSON.stringify(['2025년']) && JSON.stringify(s25.openYears) === JSON.stringify(['2025']), s25.activeTabs);
      ok('드롭다운 2025년 → 가운데는 2025년 패널만(3기준 + 8분야 8행) · 2026 패널 hidden',
        JSON.stringify(s25.shown) === JSON.stringify(['2025']) && s25.panels.find(p => p.y === '2026').hidden && DOMAINS_NEW.every(n => s25.shownText.includes(n)) && s25.shownText.includes('3기준') &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2025"] .db-topic').count() === 8, s25.shown);
      ok('1440 2025: 3기준·8분야 항목 클릭 가능(3기준 버튼 3 + 연결 버튼 8 + 8분야 행 8)', await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2025"] .a1-crit-links button.a1-link-btn').count() === 3 &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2025"] .a1-topic-jump').count() === 8);
      await shot(page, 'desktop-1440-year-2025.png');

      /* A4. 오른쪽 연도 탭 → 드롭다운 동기화 (역방향) */
      await page.locator('#reportA1YearTabs button[data-a1-year="2024"]').click();
      await page.waitForFunction(() => document.getElementById('reportA1CenterYear').value === '2024');
      await page.waitForTimeout(500);
      const s24 = await centerState(page);
      ok('오른쪽 연도 탭 2024년 → 가운데 드롭다운도 2024년으로 동기화 · 2024 패널만 보인다', s24.value === '2024' && JSON.stringify(s24.shown) === JSON.stringify(['2024']) && JSON.stringify(s24.activeTabs) === JSON.stringify(['2024년']), s24.shown);
      ok('1440 2024: 「개별 학교 소급 점수는 인계 대기 중」 + 3기준 3 + 8분야 8 버튼 (지어낸 점수 0 — 점수 표시 없음)',
        s24.shownText.includes('2024년 개별 학교 소급 점수는 인계 대기 중입니다.') && s24.shownText.includes('3기준') && s24.shownText.includes('8분야') && DOMAINS_NEW.every(n => s24.shownText.includes(n)) &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"] button.a1-link-btn').count() === 11 &&
        !/\d+(\.\d+)?점/.test(s24.shownText) && !s24.shownText.includes('전국 평균'), s24.shownText.slice(0, 240));
      const d24 = await page.evaluate(() => [...document.querySelectorAll('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"] button.a1-link-btn')].filter(b => b.disabled).map(b => b.dataset.a1Key));
      ok('1440 2024: 연결 문항이 없는 분야(교외 체험학습·학생·학부모)는 잠금(disabled)', JSON.stringify(d24) === JSON.stringify(['D06', 'D08']), d24);
      await shot(page, 'desktop-1440-year-2024.png');

      await page.selectOption('#reportA1CenterYear', '2023');
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2023"]');
      await page.waitForTimeout(400);
      const s23 = await centerState(page);
      const d23 = await page.evaluate(() => [...document.querySelectorAll('#reportA1CenterCharts .a1-year-panel[data-a1-year="2023"] button.a1-link-btn')].filter(b => b.disabled).map(b => b.dataset.a1Key));
      ok('드롭다운 2023년 → 오른쪽 2023년 탭·2023 패널 · 「인계 대기 중」 · 연결 문항 없는 3분야(체험학습·근무환경·학생·학부모) 잠금',
        JSON.stringify(s23.activeTabs) === JSON.stringify(['2023년']) && JSON.stringify(s23.shown) === JSON.stringify(['2023']) && s23.shownText.includes('2023년 개별 학교 소급 점수는 인계 대기 중입니다.') &&
        JSON.stringify(d23) === JSON.stringify(['D06', 'D07', 'D08']), { shown: s23.shown, d23 });

      /* A5. ‘전체’ 탭: 4개 연도 본문 모두 열림, 드롭다운은 마지막 연도 유지(자연스러운 동작) */
      await page.locator('#reportA1YearTabs button[data-a1-year="all"]').click();
      await page.waitForFunction(() => document.querySelectorAll('#historyYears > details[open]').length === 4, null, { timeout: 20000 });
      await page.waitForTimeout(400);
      const sAll = await centerState(page);
      ok('‘전체’ 탭 → 4개 연도 본문 열림 · 가운데 드롭다운은 마지막 연도(2023년) 그대로 · 패널 유지',
        JSON.stringify(sAll.activeTabs) === JSON.stringify(['전체']) && sAll.openYears.length === 4 && sAll.value === '2023' && JSON.stringify(sAll.shown) === JSON.stringify(['2023']), { tabs: sAll.activeTabs, value: sAll.value });
      await page.locator('#reportA1YearTabs button[data-a1-year="2026"]').click();
      await page.waitForFunction(() => document.getElementById('reportA1CenterYear').value === '2026');
      await page.waitForTimeout(300);
      ok('오른쪽 연도 탭 2026년 → 드롭다운 2026년 복귀', (await centerState(page)).value === '2026');

      /* A6. 기준·분야 클릭 → 오른쪽 ‘역대 설문결과’ 연결 문항 필터 */
      const p2026 = page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2026"]');
      await p2026.locator('details.db-topic', { hasText: '교외 체험학습' }).locator('summary').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const fb1 = await filterBar(page);
      const r26 = await rowsOf(page, 2026);
      ok('2026 8분야 행(교외 체험학습) 클릭 → 필터 바 「‘교외 체험학습’ 연결 문항 · 2026년 · 2문항」 + 「전체 문항 보기」 버튼',
        fb1.text.includes('‘교외 체험학습’ 연결 문항 · 2026년 · 2문항') && fb1.button === '전체 문항 보기' && fb1.hidden === false, fb1);
      ok('2026 연결 문항 Q34·Q35만 남고 나머지 숨김 + 하이라이트 + 행 선택 표시',
        r26.vis === 2 && JSON.stringify(r26.linked) === JSON.stringify(['Q34', 'Q35']) && r26.hiddenA1 === r26.total - 2 &&
        await p2026.locator('details.db-topic[data-a1-key="D06"]').evaluate(el => el.classList.contains('a1-selected')), r26);
      const jumpQ = await page.evaluate(() => { const r = document.querySelector('#historyYears > details[data-year="2026"] > .report-body .question-row.a1-linked'); const b = r.getBoundingClientRect(); return { top: Math.round(b.top), vis: b.top >= 0 && b.top < innerHeight, code: (r.querySelector('.question-code')?.textContent || '').trim() }; });
      ok('2026 분야 클릭 → 첫 연결 문항(Q34)으로 스크롤되어 화면 안에 보인다', jumpQ.vis && jumpQ.code.startsWith('Q34'), jumpQ);
      await shot(page, 'desktop-1440-filter-domain.png');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      await shot(page, 'desktop-1440-filter-bar.png');
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const r26b = await rowsOf(page, 2026);
      ok('「전체 문항 보기」 → 필터 해제(문항 복귀 · a1-selected 해제)', r26b.hiddenA1 === 0 && r26b.linked.length === 0 &&
        await p2026.locator('details.db-topic[data-a1-key="D06"]').evaluate(el => !el.classList.contains('a1-selected')), r26b);

      await btnState(page, 2026, 'T');
      await p2026.locator('.a1-crit-links button.a1-link-btn[data-a1-key="T"]').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const fb2 = await filterBar(page);
      const t26 = await rowsOf(page, 2026);
      ok('2026 3기준(시간의 보장) 클릭 → 필터 「‘시간의 보장’ 연결 문항 · 2026년 · 16문항」 · 버튼 aria-pressed=true',
        fb2.text.includes('‘시간의 보장’ 연결 문항 · 2026년 · 16문항') && (await btnState(page, 2026, 'T')).pressed === 'true', fb2);
      ok('2026 3기준 연결 문항 16개만 보이고 모두 하이라이트', t26.vis === 16 && t26.linked.length === 16 && t26.linked.includes('Q02') && t26.linked.includes('Q45'), t26.linked);

      /* A7. 2024 패널의 3기준·8분야 클릭 → 2024 연결 문항 필터 */
      await page.selectOption('#reportA1CenterYear', '2024');
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2024"]');
      await page.waitForFunction(() => (document.querySelector('#historyYears > details[data-year="2024"] > .report-body')?.querySelectorAll('.question-row').length || 0) > 10, null, { timeout: 20000 });
      await page.waitForTimeout(500);
      const fbAfterYear = await filterBar(page);
      ok('연도를 바꾸면 연결 필터는 해제된다(오른쪽 연도 탭과 같은 규칙)', fbAfterYear.hidden === true, fbAfterYear);
      const p2024 = page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"]');
      await p2024.locator('button.a1-link-btn[data-a1-key="T"]').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const fb3 = await filterBar(page);
      const r24 = await rowsOf(page, 2024);
      ok('2024 3기준(시간의 보장) 클릭 → 필터 「‘시간의 보장’ 연결 문항 · 2024년 · 5문항」 · 2024 문항 5개만 보임',
        fb3.text.includes('‘시간의 보장’ 연결 문항 · 2024년 · 5문항') && r24.vis === 5 && JSON.stringify(r24.linked) === JSON.stringify(['Q02', 'Q07', 'Q08', 'Q13', 'Q14']), { fb3, r24 });
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(200);

      /* A8. 2024·2023 데이터 슬롯 — 닷 #2946·#2947 형식을 그대로 꽂으면 점수가 그 자리에 렌더된다 */
      await page.evaluate(d => window.BeaguReportA1.setRetroSchools(d), RETRO);
      await page.waitForTimeout(700);
      const rv24 = await page.evaluate(() => {
        const p = document.querySelector('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"]');
        const b = k => { const el = p.querySelector('button.a1-link-btn[data-a1-key="' + k + '"]'); return el ? { score: (el.querySelector('.a1-link-score')?.textContent || '').trim(), tag: (el.querySelector('.a1-link-tag')?.textContent || '').trim(), disabled: el.disabled, pressed: el.getAttribute('aria-pressed'), aria: el.getAttribute('aria-label') } : null; };
        return { note: (p.querySelector('.a1-retro-note')?.textContent || '').trim(), waiting: !!p.querySelector('.a1-year-none'), t: b('T'), j: b('J'), p: b('P'), d01: b('D01'), d04: b('D04'), d07: b('D07'), d06: b('D06'), d08: b('D08'), text: (p.innerText || '').replace(/\s+/g, ' ') };
      });
      ok('슬롯(닷 형식 [{method, year, rows}])에 2024 학교별 소급 점수를 꽂으면 그 값 그대로 렌더 — 39.6·30.7·64.2·25.1·41.9점 · RETRO-20261229-v1',
        rv24.waiting === false && rv24.t.score === '39.6점' && rv24.j.score === '30.7점' && rv24.p.score === '64.2점' && rv24.d07.score === '41.9점' && rv24.d01.score === '25.1점' && rv24.note.includes('2024년 개별 학교 소급 점수') && rv24.note.includes('RETRO-20261229-v1'), rv24);
      ok('슬롯 2024: 실제 0점(수업과 업무 부담)은 반드시 「0점」으로 표시(누락·null→0 금지) · 점 있는 분야는 클릭 가능',
        rv24.d04.score === '0점' && rv24.d04.tag === '' && rv24.d04.disabled === false && rv24.d04.aria.includes('0점'), rv24.d04);
      ok('슬롯 2024: 미조사 분야(교외 체험학습·학생·학부모)는 「해당 연도 미조사」 (null의 「학교 자료 없음」과 구분)',
        rv24.d06.tag === '해당 연도 미조사' && rv24.d06.score === '' && rv24.d08.tag === '해당 연도 미조사' && rv24.d06.disabled === true && rv24.d08.disabled === true && !rv24.text.includes('학교 자료 없음'), rv24);
      await page.selectOption('#reportA1CenterYear', '2023');
      await page.waitForTimeout(700);
      const rv23 = await page.evaluate(() => {
        const p = document.querySelector('#reportA1CenterCharts .a1-year-panel[data-a1-year="2023"]');
        const b = k => { const el = p.querySelector('button.a1-link-btn[data-a1-key="' + k + '"]'); return el ? { score: (el.querySelector('.a1-link-score')?.textContent || '').trim(), tag: (el.querySelector('.a1-link-tag')?.textContent || '').trim(), disabled: el.disabled, aria: el.getAttribute('aria-label') } : null; };
        return { t: b('T'), d04: b('D04'), d05: b('D05'), d06: b('D06'), d07: b('D07'), d08: b('D08'), text: (p.innerText || '').replace(/\s+/g, ' ') };
      });
      ok('슬롯 2023: 3기준 + 5분야 점수 렌더(시간의 보장 41.7점 · 수업과 업무 부담 61.5점) · 2023 미조사 3분야(교외 체험학습·교사 근무환경·학생·학부모)는 「해당 연도 미조사」',
        rv23.t.score === '41.7점' && rv23.d04.score === '61.5점' && rv23.d06.tag === '해당 연도 미조사' && rv23.d07.tag === '해당 연도 미조사' && rv23.d08.tag === '해당 연도 미조사' && rv23.d06.disabled && rv23.d07.disabled && rv23.d08.disabled, rv23);
      ok('슬롯 2023: null(조사했지만 학교 유효 자료 없음) 분야 D05는 「학교 자료 없음」 — 0점으로 바꾸지 않는다 · 연결 문항(Q09)은 그대로 클릭 가능',
        rv23.d05 && rv23.d05.score === '' && rv23.d05.tag === '학교 자료 없음' && rv23.d05.disabled === false && rv23.d05.aria.includes('학교 자료 없음'), rv23.d05);
      ok('슬롯 2023: 지역·전국 평균을 학교 점수처럼 섞지 않는다 — 안내문에 전국 평균·지역 평균 없음 · 상승/하락 화살표 없음',
        !rv23.text.includes('전국 평균') && !rv23.text.includes('지역 평균') && !/[↑↓▲▼]/.test(rv23.text), rv23.text.slice(0, 200));
      await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2023"] button.a1-link-btn[data-a1-key="D04"]').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const fb4 = await filterBar(page);
      ok('2023 슬롯 점수 버튼(수업과 업무 부담) 클릭 → 필터 「‘수업과 업무 부담’ 연결 문항 · 2023년 · 1문항」', fb4.text.includes('‘수업과 업무 부담’ 연결 문항 · 2023년 · 1문항'), fb4);
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(200);
      // rubric이 오면 그 해 산입 문항으로 필터한다 — 2024 rubric T = [Q02, Q07] (LINK의 5문항 대신)
      await page.selectOption('#reportA1CenterYear', '2024');
      await page.waitForFunction(() => JSON.stringify([...document.querySelectorAll('#historyYears > details[open]')].map(d => d.dataset.year)) === '["2024"]');
      await page.waitForFunction(() => (document.querySelector('#historyYears > details[data-year="2024"] > .report-body')?.querySelectorAll('.question-row').length || 0) > 10, null, { timeout: 20000 });
      await page.waitForTimeout(400);
      await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"] button.a1-link-btn[data-a1-key="T"]').click();
      await page.waitForFunction(() => !document.getElementById('reportA1FilterBar').hidden);
      await page.waitForTimeout(300);
      const fb5 = await filterBar(page);
      const r24r = await rowsOf(page, 2024);
      ok('rubric이 있으면 2024 연결 필터는 rubric 산입 문항(T → Q02·Q07 · 2문항)을 쓴다 — rubric 도착 시 바로 연결되는 구조',
        fb5.text.includes('‘시간의 보장’ 연결 문항 · 2024년 · 2문항') && r24r.vis === 2 && JSON.stringify(r24r.linked) === JSON.stringify(['Q02', 'Q07']), { fb5, r24r });
      await page.locator('#reportA1FilterBar button').click();
      await page.waitForFunction(() => document.getElementById('reportA1FilterBar').hidden);
      await page.evaluate(() => window.BeaguReportA1.setRetroSchools(null));
      await page.waitForTimeout(700);
      const cleared = await page.evaluate(() => (document.querySelector('#reportA1CenterCharts .a1-year-panel[data-a1-year="2024"] .a1-year-none')?.textContent || '').trim());
      ok('슬롯을 비우면(setRetroSchools(null)) 다시 「인계 대기 중」으로 돌아간다', cleared.includes('2024년 개별 학교 소급 점수는 인계 대기 중입니다.'), cleared);
      ok('1440 콘솔·페이지 오류 0 · 404 0', errors.length === 0 && missing.length === 0, { errors, missing });
      await context.close();
    }

    /* ── B. 1280 데스크탑 ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 1280);
      await page.waitForTimeout(400);
      const c = await chartState(page);
      const s = await centerState(page);
      ok('1280: 기본카드 세로 막대그래프 보임 · 가로 줄 삭제 · 가운데 드롭다운 2026 · 넘침 0 · 오류 0',
        c.graphInTrend && c.graphVis && !c.rows[1].vis && s.value === '2026' && JSON.stringify(s.shown) === JSON.stringify(['2026']) && c.sw <= c.vw + 1 && s.sw <= s.vw + 1 && errors.length === 0 && missing.length === 0, { errors, missing });
      await context.close();
    }

    /* ── C. 390 모바일 ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 390);
      await page.waitForTimeout(400);
      const c = await chartState(page);
      ok('390 기본카드 탭: 세로 막대그래프가 기본카드 안에 보임 · 가로 줄 삭제 · 넘침 0', c.graphInTrend && c.graphVis && !c.rows[1].vis && !c.changeVis && !c.recordVis && c.sw <= c.vw + 1, { sw: c.sw, vw: c.vw });
      await shot(page, 'mobile-390-top.png');
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      await page.waitForTimeout(400);
      const s = await centerState(page);
      ok('390 3기준·8분야 탭: 연도 드롭다운 보임(44px 이상) · 2026 패널 하나만 · 3기준 버튼 3 · 넘침 0',
        s.selVis && s.selH >= 44 && s.value === '2026' && JSON.stringify(s.shown) === JSON.stringify(['2026']) && s.selInCenter &&
        await page.locator('#reportA1CenterCharts .a1-year-panel[data-a1-year="2026"] .a1-crit-links button.a1-link-btn').count() === 3 && s.sw <= s.vw + 1, { sel: s.selH, shown: s.shown, sw: s.sw });
      await page.selectOption('#reportA1CenterYear', '2025');
      await page.waitForTimeout(900);
      const s2 = await centerState(page);
      ok('390 드롭다운 2025년 → 오른쪽 연도 탭 2025 · 2025 패널 · 넘침 0', s2.value === '2025' && JSON.stringify(s2.activeTabs) === JSON.stringify(['2025년']) && JSON.stringify(s2.shown) === JSON.stringify(['2025']) && s2.sw <= s2.vw + 1, s2.activeTabs);
      await shot(page, 'mobile-390-measures.png');
      ok('390 콘솔·페이지 오류 0 · 404 0', errors.length === 0 && missing.length === 0, { errors, missing });
      await context.close();
    }
  } finally {
    await browser.close(); server.close();
  }
  console.log('PASS #142 reportui2 browser — ' + total + ' assertions · shots ' + SHOTS);
})().catch(e => { console.error('FAILED:', e && e.message); process.exit(1); });
