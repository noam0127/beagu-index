'use strict';
/*
 * #140 (석담님 2027-01-02 20:44~47 · public.web_feedback_v1) 브라우저 실측 — 로컬 전용, 외부 네트워크 없음.
 *  로컬 정적 서버로 school-report.html?school_id=7621063 (백마초등학교 · 승인 공개값 fixture · Lv.2)을 열어
 *   ① 데스크탑 1440·1280: 오른쪽 연관학교 레일 없음 · 본문 3열이 전체 너비로 확장
 *   ② 작은 안내문 삭제 + ⓘ 정보 팝오버(열림/닫힘·원문 보존)
 *   ③ 분야별 지수: R4 표기 없음 · 연도 패널 4개(2026 기본 펼침) · 2025 펼침 · 2024/2023 「자료 없음」
 *   ④ 390 모바일: 하단 연관학교 목록 유지 · 가로 넘침 0 · 탭 ‘3기준·8분야’ 연도 패널 · 오류 0
 *   ⑤ 체류 배구공 히트박스: 공(22px 반지름) 밖 8px 빗나간 누름도 잡힌다 · 55px 밖은 안 잡힌다
 * usage: node tests/v20270103-reportdesk-browser.cjs [shotsDir]
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let pw; try { pw = require('/workspace/tmp/pw/node_modules/playwright'); } catch (e) { pw = require('playwright'); }
const { chromium } = pw;

const root = path.resolve(__dirname, '..');
const SHOTS = process.argv[2] || process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-03/reportdesk/test';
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

const layoutState = page => page.evaluate(() => {
  const q = s => document.querySelector(s);
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
  const R = el => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), t: Math.round(r.top), h: Math.round(r.height) }; };
  const rail = q('#reportSimilarSchools'), grid = q('#reportA1Grid'), main = q('#mainContent');
  // #142: 아코디언(details) → 연도 드롭다운(#reportA1CenterYear). 패널은 section이고 고른 해만 보인다.
  const yearSel = q('#reportA1CenterYear');
  const panels = [...document.querySelectorAll('#reportA1CenterCharts > .a1-year-panel')].map(d => ({ year: d.dataset.a1Year, hidden: d.hidden, vis: vis(d), title: (d.getAttribute('aria-label') || '').trim(), text: d.textContent.replace(/\s+/g, ' ').trim() }));
  const dropdown = yearSel ? { tag: yearSel.tagName, value: yearSel.value, options: [...yearSel.options].map(o => o.textContent), h: Math.round(yearSel.getBoundingClientRect().height) } : null;
  return {
    vw: innerWidth, sw: document.documentElement.scrollWidth,
    rail: { exists: !!rail, vis: vis(rail), w: Math.round(rail?.getBoundingClientRect().width || 0), cards: rail?.querySelectorAll('.school-card').length || 0, display: rail ? getComputedStyle(rail).display : null },
    main: main ? R(main) : null, grid: grid ? R(grid) : null,
    cols: grid ? [...grid.querySelectorAll(':scope>[data-a1-col]')].map(c => ({ col: c.dataset.a1Col, vis: vis(c), ...R(c) })) : [],
    gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
    panels, dropdown,
    centerText: (q('#reportA1ColCenter')?.innerText || '').replace(/\s+/g, ' '),
    rightText: (q('#reportA1ColRight')?.innerText || '').replace(/\s+/g, ' '),
    leftText: (q('#reportA1ColLeft')?.innerText || '').replace(/\s+/g, ' '),
    info: [...document.querySelectorAll('#reportA1ColCenter [data-a1-info], #reportA1ColRight [data-a1-info]')].map(b => ({ id: b.id, expanded: b.getAttribute('aria-expanded'), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) }))
  };
});

(async () => {
  const server = await serve();
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    /* ── A. 1440 데스크탑 (Lv.2) ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 1440);
      const s = await layoutState(page);
      ok('1440: 오른쪽 연관학교 레일 감춤 (display:none, 카드는 DOM에 있음) · 모바일이 아니므로 유지 아님', s.rail.exists && s.rail.vis === false && s.rail.display === 'none' && s.rail.cards >= 1, s.rail);
      ok('1440: 본문이 전체 너비로 확장 (main ≥ 1000px · 이전 767px)', s.main.w >= 1000, s.main);
      ok('1440: 3열 유지 · 세 열 모두 300px 이상(이전 234/244/258) · 겹침 없음',
        s.gridColumns === 3 && s.cols.length === 3 && s.cols.every(c => c.vis && c.w > 300) && s.cols[0].r <= s.cols[1].l + 1 && s.cols[1].r <= s.cols[2].l + 1, s.cols);
      ok('1440: 가로 넘침 0', s.sw <= s.vw + 1, { sw: s.sw, vw: s.vw });
      ok('1440: 가운데 연도 드롭다운(SELECT · 2026~2023년 · 기본 2026년) · 패널 4개 중 2026년 하나만 보임',
        s.dropdown && s.dropdown.tag === 'SELECT' && JSON.stringify(s.dropdown.options) === JSON.stringify(['2026년', '2025년', '2024년', '2023년']) &&
        s.dropdown.value === '2026' && s.dropdown.h >= 44 &&
        JSON.stringify(s.panels.map(p => p.year)) === JSON.stringify(['2026', '2025', '2024', '2023']) &&
        JSON.stringify(s.panels.map(p => p.vis)) === JSON.stringify([true, false, false, false]), { dropdown: s.dropdown, panels: s.panels.map(p => [p.year, p.vis]) });
      ok('1440: 2026년 패널 이름 = 「2026년 3기준·8분야」 · 「R4」 글자 없음 · 3기준·8분야 명칭 보임',
        s.panels[0].title === '2026년 3기준·8분야' && !s.centerText.includes('R4') && s.centerText.includes('3기준') && s.centerText.includes('8분야') && s.centerText.includes('분야별 점수'), { title: s.panels[0].title, center: s.centerText.slice(0, 200) });
      ok('1440: 작은 안내문 삭제 — 「항목을 누르면」·「연도를 고르고」·「배구지수 확인 가능」·「백분위가 있는 연도만 평균」·「기존 R4 산식」',
        !s.centerText.includes('항목을 누르면') && !s.rightText.includes('연도를 고르고') && !s.rightText.includes('배구지수 확인 가능') &&
        !s.leftText.includes('백분위가 있는 연도만') && !s.centerText.includes('기존 R4') && !s.centerText.includes('100점 기준'), { c: s.centerText.slice(0, 160), r: s.rightText.slice(0, 160) });
      ok('1440: ⓘ 버튼 2개(가운데 제목 옆·역대 설문결과 제목 옆) · aria-expanded=false', s.info.length === 2 && s.info.every(b => b.expanded === 'false'), s.info);

      // ⓘ 가운데 팝오버: 연 원문이 보이고, Esc로 닫힌다
      await page.locator('#reportA1CenterInfo').click();
      await page.waitForFunction(() => { const p = document.getElementById('reportA1InfoPop'); return p && !p.hidden; });
      const pop = await page.evaluate(() => { const p = document.getElementById('reportA1InfoPop'), r = p.getBoundingClientRect(); return { text: p.innerText.replace(/\s+/g, ' '), role: p.getAttribute('role'), sw: p.scrollWidth, cw: p.clientWidth, inV: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, expanded: document.getElementById('reportA1CenterInfo').getAttribute('aria-expanded') }; });
      ok('1440: ⓘ 가운데 팝오버 — 「항목을 누르면…」·해석 주의문 원문 보존 · role=tooltip · 화면 안 · 가로 잘림 0',
        pop.role === 'tooltip' && pop.text.includes('항목을 누르면 오른쪽 ‘역대 설문결과’에서 연결된 설문 문항만 모아 보여 줍니다.') && pop.text.includes('연도별 문항과 산식이 달라 점수를 직접 비교할 수 없습니다.') &&
        pop.text.includes('0%부터 매우 낮음') && pop.sw <= pop.cw + 1 && pop.inV && pop.expanded === 'true', pop);
      await shot(page, 'desktop1440-info-popover.png');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('reportA1InfoPop').hidden);
      ok('1440: Esc → 팝오버 닫힘 · aria-expanded=false', await page.locator('#reportA1CenterInfo').getAttribute('aria-expanded') === 'false');
      await page.locator('#reportA1HistoryInfo').click();
      await page.waitForFunction(() => !document.getElementById('reportA1InfoPop').hidden);
      const pop2 = await page.evaluate(() => document.getElementById('reportA1InfoPop').innerText.replace(/\s+/g, ' '));
      ok('1440: ⓘ 역대 설문결과 팝오버 — 「연도를 고르고 문항을 검색하면…」 원문', pop2.includes('연도를 고르고 문항을 검색하면 우리 학교의 공개된 결과를 볼 수 있습니다.'), pop2);
      await page.locator('#reportA1ColRight h2').click();
      await page.waitForFunction(() => document.getElementById('reportA1InfoPop').hidden);

      // 드롭다운으로 2025년 → 8분야 보임 · 2024·2023 → 소급 점수 인계 대기 중 + 연결 문항 목록
      await page.selectOption('#reportA1CenterYear', '2025');
      await page.waitForFunction(() => document.querySelector('#reportA1CenterCharts > .a1-year-panel[data-a1-year="2025"]')?.hidden === false);
      await page.waitForTimeout(400);
      const y25 = await page.evaluate(() => {
        const d = document.querySelector('#reportA1CenterCharts > .a1-year-panel[data-a1-year="2025"]');
        const rows = [...d.querySelectorAll('.db-topic')].filter(r => r.getClientRects().length);
        const sel = document.getElementById('reportA1CenterYear');
        return { rows: rows.length, visible: rows.every(r => r.getBoundingClientRect().height > 20), head: (d.getAttribute('aria-label') || '').trim(), sel: sel.value,
          tab: [...document.querySelectorAll('#reportA1YearTabs button[aria-selected="true"]')].map(b => b.innerText.trim()) };
      });
      ok('1440: 드롭다운 2025년 → 2025년 패널(분야 8행) 보임 · 오른쪽 연도 탭 2025년 동기화', y25.rows === 8 && y25.visible && y25.head === '2025년 3기준·8분야' && y25.sel === '2025' && JSON.stringify(y25.tab) === JSON.stringify(['2025년']), y25);
      for (const y of ['2024', '2023']) {
        await page.selectOption('#reportA1CenterYear', y);
        await page.waitForFunction(yy => document.querySelector(`#reportA1CenterCharts > .a1-year-panel[data-a1-year="${yy}"]`)?.hidden === false, y);
        await page.waitForTimeout(250);
        const empty = await page.evaluate(yy => {
          const d = document.querySelector(`#reportA1CenterCharts > .a1-year-panel[data-a1-year="${yy}"]`);
          const e = d.querySelector('.a1-year-none');
          return { text: (e?.innerText || '').trim(), visible: !!(e && e.getClientRects().length), charts: d.querySelectorAll('.beagu-report-domain-chart').length,
            buttons: d.querySelectorAll('button.a1-link-btn').length, scored: d.querySelectorAll('.a1-link-score').length };
        }, y);
        ok(`1440: ${y}년 → 「개별 학교 소급 점수는 인계 대기 중」 + 3기준·8분야 연결 버튼 11개 (지어낸 수치 0)`,
          empty.visible && empty.text.startsWith(y + '년 개별 학교 소급 점수는 인계 대기 중입니다.') && empty.charts === 0 && empty.buttons === 11 && empty.scored === 0, empty);
      }
      ok('1440: 2026년 패널은 숨겨진 채(한 번에 한 해만) · 화면 글자에 2026년 지수와 2024년 안내가 섞이지 않는다',
        await page.locator('#reportA1CenterCharts > .a1-year-panel[data-a1-year="2026"]').evaluate(el => el.hidden) === true &&
        !(await page.locator('#reportA1ColCenter').innerText()).includes('16.7점'));
      await shot(page, 'desktop1440-year-panels-open.png');
      const nearby = await page.evaluate(() => { const el = document.getElementById('reportNearbySchools'); if (!el) return null; const r = el.getBoundingClientRect(); return { vis: !!(el.getClientRects().length && getComputedStyle(el).display !== 'none'), w: Math.round(r.width), cards: el.querySelectorAll('.school-card').length, mainW: Math.round(document.getElementById('mainContent').getBoundingClientRect().width) }; });
      ok('1440: 아래 「주변학교」 섹션은 그대로(있으면 보임 · 본문과 같은 너비)', !nearby || (nearby.vis && nearby.cards >= 1 && Math.abs(nearby.w - nearby.mainW) < 2), nearby);
      ok('1440: 콘솔·페이지 오류 0 · 404 0', errors.length === 0 && missing.length === 0, { errors, missing });
      await context.close();
    }

    /* ── B. 1280 데스크탑 ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 1280);
      const s = await layoutState(page);
      ok('1280: 레일 감춤 · 3열 모두 260px 이상 · 겹침 없음 · 넘침 0',
        s.rail.vis === false && s.cols.length === 3 && s.cols.every(c => c.w > 260) && s.cols[0].r <= s.cols[1].l + 1 && s.cols[1].r <= s.cols[2].l + 1 && s.sw <= s.vw + 1, { rail: s.rail.vis, cols: s.cols, sw: s.sw });
      ok('1280: 2026년 패널만 보임 · R4 없음 · 오류 0', JSON.stringify(s.panels.map(p => p.vis)) === JSON.stringify([true, false, false, false]) && !s.centerText.includes('R4') && errors.length === 0 && missing.length === 0, { errors, missing });
      await shot(page, 'desktop1280-top.png');
      await context.close();
    }

    /* ── C. 390 모바일 ── */
    {
      const { context, page, errors, missing } = await open(browser, origin, 390);
      const s = await layoutState(page);
      ok('390: 하단 연관학교 목록 유지(보임 · 1열 그리드 · 카드 ≥ 1)', s.rail.vis === true && s.rail.cards >= 1 && s.gridColumns === 1, { rail: s.rail, gridColumns: s.gridColumns });
      const below = await page.evaluate(() => {
        const rail = document.getElementById('reportSimilarSchools').getBoundingClientRect();
        const main = document.getElementById('mainContent').getBoundingClientRect();
        return { railTop: Math.round(rail.top), mainBottom: Math.round(main.bottom), w: Math.round(rail.width) };
      });
      ok('390: 연관학교가 본문 아래(rail.top ≥ main.bottom - 1) · 폭이 본문과 같음', below.railTop >= below.mainBottom - 1 && Math.abs(below.w - Math.round(s.main.w)) < 2, below);
      ok('390: 가로 넘침 0', s.sw <= s.vw + 1, { sw: s.sw, vw: s.vw });
      ok('390: 본문 기본 탭 — 3탭(A1) 보임 · 레일은 모바일이라 그대로', await page.locator('#reportA1Tabs').isVisible());
      await page.locator('#reportA1TabMeasures').click();
      await page.waitForFunction(() => document.getElementById('reportA1Grid').dataset.a1Tab === 'measures');
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => {
        const host = document.getElementById('reportA1CenterCharts');
        const panels = [...host.querySelectorAll(':scope > .a1-year-panel')].map(d => ({ y: d.dataset.a1Year, hidden: d.hidden, h: Math.round(d.getBoundingClientRect().height) }));
        const sel = document.getElementById('reportA1CenterYear');
        return { panels, selH: Math.round(sel?.getBoundingClientRect().height || 0), sel: sel?.value,
          centerText: document.getElementById('reportA1ColCenter').innerText.replace(/\s+/g, ' '), info: !!document.getElementById('reportA1CenterInfo'), infoH: Math.round(document.getElementById('reportA1CenterInfo')?.getBoundingClientRect().height || 0) };
      });
      ok('390: 3기준·8분야 탭 — 연도 드롭다운(44px 이상 · 2026년) · 2026년 패널 하나만(높이>300) · 나머지 숨김(높이 0) · R4 없음',
        m.panels.length === 4 && m.sel === '2026' && m.selH >= 44 && m.panels[0].hidden === false && m.panels[0].h > 300 && m.panels.slice(1).every(p => p.hidden === true && p.h === 0) && !m.centerText.includes('R4'), m.panels);
      ok('390: ⓘ 버튼 터치 목표 40px 이상', m.info && m.infoH >= 40, m);
      await shot(page, 'mobile390-measures-top.png');
      ok('390: 콘솔·페이지 오류 0 · 404 0', errors.length === 0 && missing.length === 0, { errors, missing });
      await context.close();
    }

    /* ── D. 체류 배구공 히트박스 (390 모바일 · 감소 모션 고정 등장) ── */
    for (const width of [390, 1440]) {
      const mobile = width === 390;
      const hit = await open(browser, origin, width, '&dwell_now=1', { motion: 'reduce' });
      await hit.page.waitForSelector('.beagu-db-ball', { timeout: 15000 }).catch(() => {});
      const hasBall = await hit.page.locator('.beagu-db-ball').count();
      ok(`${width}: 체류 배구공 등장(감소 모션 고정)`, hasBall === 1, hasBall);
      const box = await hit.page.locator('.beagu-db-ball').boundingBox();
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      ok(`${width}: 공 버튼 44×44`, Math.round(box.width) === 44 && Math.round(box.height) === 44, box);
      // 공 밖으로 9px 빗나간 곳 (반지름 22 + 9 = 31px, 히트박스 22+14=36px 안) → 잡혀야 한다
      await hit.page.mouse.click(cx + 31, cy);
      await hit.page.waitForTimeout(120);
      const after = await hit.page.evaluate(() => {
        const el = document.querySelector('.beagu-db-ball');
        return { exists: !!el, caughtClass: !!el && (el.classList.contains('is-caught') || el.classList.contains('is-flown')), active: !!(window.__beaguDwellBall && window.__beaguDwellBall.state().active) };
      });
      ok(`${width}: 공 밖 9px 빗나간 누름도 잡힌다(히트박스 14px 확대)`, after.caughtClass || after.active === false, after);
      await hit.page.waitForFunction(() => !document.querySelector('.beagu-db-ball'), null, { timeout: 3000 }).catch(() => {});
      ok(`${width}: 잡힌 뒤 공 제거 · 적립 요청은 서버 응답대로 처리 · 오류 0`,
        (await hit.page.locator('.beagu-db-ball').count()) === 0 && hit.state.awardCalls === 1 && hit.errors.length === 0 && hit.missing.length === 0, { awardCalls: hit.state.awardCalls, errors: hit.errors, missing: hit.missing });
      await hit.context.close();

      // 대조: 공에서 55px 떨어진 곳(히트박스 36px 밖)은 잡지 않는다
      const miss = await open(browser, origin, width, '&dwell_now=1', { motion: 'reduce' });
      await miss.page.waitForSelector('.beagu-db-ball', { timeout: 15000 }).catch(() => {});
      const b2 = await miss.page.locator('.beagu-db-ball').boundingBox();
      await miss.page.mouse.click(b2.x + b2.width / 2 + 55, b2.y + b2.height / 2);
      await miss.page.waitForTimeout(200);
      const still = await miss.page.evaluate(() => ({ exists: !!document.querySelector('.beagu-db-ball'), active: !!(window.__beaguDwellBall && window.__beaguDwellBall.state().active) }));
      ok(`${width}: 공에서 55px 떨어진 곳은 잡지 않는다(히트박스 36px 밖) · 적립 요청 0`, still.exists && still.active && miss.state.awardCalls === 0, { still, awardCalls: miss.state.awardCalls });
      await miss.context.close();
    }

    console.log('PASS #140 reportdesk browser (' + total + ' checks) · shots ' + SHOTS);
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
