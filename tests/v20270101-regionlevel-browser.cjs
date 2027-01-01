'use strict';
/*
 * v20270101 region-finder 카드 레벨 반영 — Playwright 검증 (2027-01-01, 로컬 전용)
 * usage: node tests/v20270101-regionlevel-browser.cjs
 * 자체 모의 서버 + 모의 Supabase(전북 405교) + 모의 beagu-level-api(verify/ranked_schools/percentiles/promotion_extended)
 * + 모의 beagu-school-culture-v1(MBTI batch). 실웹·실DB 호출 없음.
 * 스크린샷: attachments/2027-01-01/regionfinder-level/
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '..', '..', 'attachments', '2027-01-01', 'regionfinder-level');
if (!fs.existsSync(path.join(root, 'region-finder.html'))) throw new Error('worktree root가 아니다');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};

const directory = JSON.parse(fs.readFileSync(path.join(root, 'data/public-compare-school-directory-v1.json'), 'utf8'));
const fixtureSchools = directory.rows.filter(r => r[2] === '전북').map((r, i) => ({
  school_id: r[0], school_name: r[1], sido: '전북', sido_standard: '전북', support_office: r[3],
  address: '전북특별자치도 ' + r[3].replace('전북특별자치도', '').replace('교육지원청', '') + '읍 가상로 ' + (i + 1),
  establishment: r[4] || '공립', status: '운영'
}));
if (fixtureSchools.length !== 405) throw new Error('fixture 405 expected, got ' + fixtureSchools.length);
const RANKED_ORDER = fixtureSchools.slice(0, 21).reverse().slice(0, 20);
const GAME_POINTS = fixtureSchools.map((s, i) => ({ school_id: s.school_id, points: i + 1 }));

// 승인 자료 모의값: 카드 순서(명부 순서) 기준
const LEVEL_VALUE = id => { const i = fixtureSchools.findIndex(s => s.school_id === id); return i % 5 === 4 ? null : Math.round((90 - i * 3.1) * 10) / 10; };
const HOUSING = id => { const i = fixtureSchools.findIndex(s => s.school_id === id); return 850000000 + i * 10000000; };
const SEPTEMBER = id => { const i = fixtureSchools.findIndex(s => s.school_id === id); return i % 7 === 6 ? null : 80 + (i % 10); };
const fmtHousing = raw => { const millions = Math.round(raw / 1e6); return millions ? (millions / 100) + '억' : '0.01억 미만'; };

const fakeSupabase = `
(function(){
  const db = ${JSON.stringify({ schools: fixtureSchools, points: GAME_POINTS })};
  function query(table){
    const st={filters:[],wantCount:false,from:0,to:null,single:false};
    const q={
      select(cols,opts){ if(opts&&opts.count==='exact') st.wantCount=true; return q; },
      eq(col,val){ st.filters.push([col,'eq',val]); return q; },
      neq(col,val){ st.filters.push([col,'neq',val]); return q; },
      in(col,list){ st.filters.push([col,'in',list]); return q; },
      ilike(col,pat){ st.filters.push([col,'ilike',String(pat)]); return q; },
      is(col,val){ st.filters.push([col,'eq',val]); return q; },
      gte(){return q;}, lte(){return q;}, not(){return q;}, or(){return q;}, filter(){return q;}, match(){return q;},
      order(){ return q; },
      limit(n){ st.to=st.from+n-1; return q; },
      range(a,b){ st.from=a; st.to=b; return q; },
      single(){ st.single=true; return q; }, maybeSingle(){ st.single=true; return q; },
      insert(){ return Promise.resolve({data:null,error:null}); },
      update(){ return q; }, delete(){ return q; }, upsert(){ return Promise.resolve({data:null,error:null}); },
      then(resolve,reject){
        try{
          let rows=(db[table]||[]).slice();
          for(const [col,op,val] of st.filters){
            if(op==='eq') rows=rows.filter(r=>r[col]===val);
            else if(op==='neq') rows=rows.filter(r=>r[col]!==val);
            else if(op==='in') rows=rows.filter(r=>val.includes(r[col]));
            else if(op==='ilike'){ const pat=String(val).replace(/^%|%$/g,'').toLowerCase(); rows=rows.filter(r=>String(r[col]||'').toLowerCase().includes(pat)); }
          }
          const total=st.wantCount?rows.length:null;
          const data=st.single?(rows[st.from]||null):rows.slice(st.from, st.to==null?undefined:st.to+1);
          Promise.resolve().then(()=>resolve({data,count:total,error:null})).then(resolve,reject);
        }catch(e){ Promise.resolve().then(()=>resolve({data:null,count:null,error:e})).then(resolve,reject); }
      }
    };
    return q;
  }
  window.supabase={createClient:function(){
    return {
      from:query,
      rpc:function(name,args){
        if(name==='beagu_school_game_points'){
          const want=(args&&args.p_school_ids)||[];
          return Promise.resolve({data:db.points.filter(p=>want.includes(p.school_id)),error:null});
        }
        return Promise.resolve({data:[],error:null});
      },
      auth:{getSession:()=>Promise.resolve({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
      channel:()=>({on(){return this;},subscribe(){return this;}}),
      removeChannel(){}, removeAllChannels(){},
      storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}})})}
    };
  }};
})();`;

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});

const LEVEL_TOKEN = 'c'.repeat(64);

async function openPage(browser, origin, { width, height = 844, level, control = {}, waitLevel = true }) {
  const ctl = Object.assign({ level, percentilesDenied: false, percentilesFail: false, mbti: true, promotion: true }, control);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 768, reducedMotion: 'reduce' });
  await context.addInitScript(({ token, level }) => {
    try {
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true }));
      if (level > 0) localStorage.setItem('beagu-level-session-v1', token);
    } catch (e) { /* noop */ }
  }, { token: LEVEL_TOKEN, level });
  await context.addInitScript({ content: fakeSupabase });
  const page = await context.newPage();
  const errors = []; const apiCalls = [];
  page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); });
  page.setDefaultTimeout(20000);
  const corsHeaders = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, x-beagu-session, apikey, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
  await page.route('**/*', route => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.pathname.includes('/functions/v1/beagu-level-api')) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
      let body = {}; try { body = JSON.parse(request.postData() || '{}'); } catch (e) { /* noop */ }
      apiCalls.push({ action: body.action, body, session: request.headers()['x-beagu-session'] || '' });
      if (body.action === 'verify') {
        if (ctl.level === 0 && (request.headers()['x-beagu-session'] || '')) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
        const payload = ctl.level > 0 ? { level: ctl.level, authKind: 'legacy', expLevel: ctl.level, accountLevel: ctl.level, provisional: false } : { level: 0, authKind: 'public' };
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify(payload) });
      }
      if (body.action === 'percentiles') {
        const verified = Number(ctl.level) || 0;
        if (ctl.percentilesDenied || body.viewLevel > verified) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
        if (ctl.percentilesFail) return route.fulfill({ status: 503, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'READ_BUSY' }) });
        const ids = Array.isArray(body.schoolIds) ? body.schoolIds : [];
        const values = {}, housingPrices = {}, september = {};
        for (const id of ids) {
          const v = LEVEL_VALUE(id); if (v !== null) values[id] = v;
          if (body.housingSchoolIds && body.housingSchoolIds.includes(id)) housingPrices[id] = HOUSING(id);
          if (body.includeSeptemberParticipation2023) { const s = SEPTEMBER(id); september[id] = s; }
        }
        const payload = { values, remoteSchoolDesignations2026: {}, official2026_status: 'OK' };
        if (body.housingSchoolIds && body.housingSchoolIds.length) { payload.housingPricesStatus = 'OK'; payload.housingPrices = housingPrices; }
        if (body.includeSeptemberParticipation2023) { payload.septemberParticipationStatus = 'OK'; payload.septemberParticipationRate2023 = september; }
        if (body.viewLevel === 2) payload.honorParticipation2026 = { level: 2, year: 2026, status: 'complete_batch', scope: 'approved_registered_edition_membership_v1', basis: 'current_approved_visible_edition', schools: [] };
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify(payload) });
      }
      if (body.action === 'ranked_schools') {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ schools: RANKED_ORDER, total: fixtureSchools.length, page: body.page || 0, sort: body.sort, direction: body.direction }) });
      }
      if (body.action === 'promotion_extended') {
        if (!ctl.promotion || !(Number(ctl.level) >= 1)) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
        const id = fixtureSchools[0].school_id;
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ schools: { [id]: { badges: ['🔬26', '🎓'], researchMarks: ['26'], entries: [{ kind: 'research', badge: '🔬26', title: '연구학교' }, { kind: 'practice', year: '2026', title: '교육실습학교' }] } } }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: '{}' });
    }
    if (u.pathname.includes('/functions/v1/beagu-school-culture-v1')) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders, body: '' });
      let body = {}; try { body = JSON.parse(request.postData() || '{}'); } catch (e) { /* noop */ }
      apiCalls.push({ action: 'mbti:' + body.action, body, session: request.headers()['x-beagu-session'] || '' });
      if (!ctl.mbti || Number(ctl.level) !== 2) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
      const ids = Array.isArray(body.schoolIds) ? body.schoolIds : [];
      const values = {};
      for (const id of ids) if (id === fixtureSchools[0].school_id) values[id] = { status: 'published', schoolId: id, year: 2026, edition: '2026:1:1', type: 'ENFJ' };
      return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ status: 'ready', edition: '2026:1:1', level: 2, values }) });
    }
    if (u.hostname.endsWith('.supabase.co')) {
      if (u.pathname.includes('/rpc/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      if (u.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.BeaguRegionMap && window.BeaguRegionMap.state().ready === true, null, { timeout: 20000 });
  if (waitLevel) {
    await page.waitForFunction(l => document.getElementById('beaguLevelState').dataset.level === String(l), ctl.level, { timeout: 15000 });
    await page.waitForTimeout(200);
  }
  return { context, page, errors, apiCalls, ctl };
}

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const waitCount = (page, text) => page.waitForFunction(t => (document.getElementById('resultCount').textContent || '').includes(t), text, { timeout: 15000 });
const waitSchools = (page, n) => page.waitForFunction(k => document.querySelectorAll('#results .school-card').length === k, n, { timeout: 15000 });
const shot = async (locator, name) => { fs.mkdirSync(outDir, { recursive: true }); await locator.screenshot({ path: path.join(outDir, name) }); };

const cardSummary = page => page.evaluate(() => {
  const c = document.querySelector('#results .school-card');
  if (!c) return null;
  const id = c.dataset.schoolId;
  const q = s => c.querySelector(s);
  const txt = s => (q(s)?.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    id, accessLevel: c.dataset.accessLevel,
    lockCount: c.querySelectorAll('[data-beagu-lock-level]').length,
    locks: [...c.querySelectorAll('[data-beagu-lock-level]')].map(n => ({ text: n.textContent.trim(), aria: n.getAttribute('aria-label') })),
    record: txt('.glory-record-years'),
    fourYears: [...c.querySelectorAll('.glory-four-year .glory-year-row')].map(r => ({ y: r.dataset.year, v: (r.querySelector('.glory-year-value')?.textContent || '').trim() })),
    yearRows: c.querySelectorAll('.glory-year-row').length,
    mean: txt('[data-card-score-kind="average"]'),
    currentState: q('.percentile-panel')?.dataset.currentState,
    housing: txt('[data-fact-key="housing_price_won"] .glory-fact-value') || txt('.glory-price-locked .glory-fact-value'),
    housingLocked: !!q('.glory-price-locked'),
    september: txt('[data-beagu-september-participation] .glory-context-value'),
    septemberLocked: !!q('[data-beagu-september-participation] [data-beagu-lock-level]'),
    septemberState: q('[data-beagu-september-participation]')?.dataset.beaguSeptemberState,
    mbtiText: txt('.glory-mbti-slot'),
    mbtiChip: q('.beagu-mbti-badge .bi-mbti-inline__chip') ? { kind: q('.beagu-mbti-badge .bi-mbti-inline__chip').dataset.kind, text: txt('.beagu-mbti-badge .bi-mbti-inline__chip') } : null,
    promotionExtended: [...c.querySelectorAll('[data-beagu-promotion-extended]')].map(n => n.textContent.trim()),
    facts: [...c.querySelectorAll('.public-official-basics .glory-fact')].map(n => ({ key: n.dataset.factKey || '', label: (n.querySelector('.glory-fact-label')?.textContent || '').trim(), value: (n.querySelector('.glory-fact-value')?.textContent || '').trim() })),
    basicsTitle: txt('.official-school-basics-2026'),
    text: c.innerText
  };
});
const waitFirstCard = (page, level, pred) => page.waitForFunction(({ level, pred }) => {
  const c = document.querySelector('#results .school-card');
  if (!c || c.dataset.accessLevel !== level) return false;
  return !pred || new Function('c', 'return (' + pred + ')(c);')(c);
}, { level, pred: pred ? pred.toString() : null }, { timeout: 15000 });

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  const first = fixtureSchools[0];
  const firstValue = LEVEL_VALUE(first.school_id);
  try {
    // ── A. 390×844 · Lv.2: 2026 연도·0904 참여율·공시가격·MBTI 잠금 해제 ────────────
    {
      const { context, page, errors, apiCalls } = await openPage(browser, origin, { width: 390, level: 2 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '2', c => (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('%'));
        await page.waitForFunction(() => { const c = document.querySelector('#results .school-card'); return c && (c.querySelector('[data-beagu-september-participation]')?.dataset.beaguSeptemberState === 'resolved'); }, null, { timeout: 15000 });
        await page.waitForFunction(() => !!document.querySelector('#results .school-card .beagu-mbti-badge .bi-mbti-inline__chip'), null, { timeout: 15000 });
        await page.waitForFunction(() => document.querySelector('#results .school-card [data-beagu-promotion-extended]'), null, { timeout: 15000 });
        await page.waitForTimeout(250);

        const calls = apiCalls.filter(c => c.action === 'percentiles');
        ok('A1 Lv.2 percentiles 호출 1회 · 요청 형식(level-search와 동일)', calls.length >= 1 && calls.at(-1).body.viewLevel === 2 && calls.at(-1).body.schoolIds.length === 20 && Array.isArray(calls.at(-1).body.housingSchoolIds) && calls.at(-1).body.housingSchoolIds.length === 20 && calls.at(-1).body.includeSeptemberParticipation2023 === true && calls.at(-1).session === LEVEL_TOKEN && calls.at(-1).body.action === 'percentiles', calls.at(-1));

        const s = await cardSummary(page);
        ok('A2 Lv.2 카드 data-access-level="2"', s.accessLevel === '2', s.accessLevel);
        ok('A2 Lv.2 카드에 잠금 버튼 0개(전부 해제)', s.lockCount === 0 && !s.text.includes('🔒'), { lockCount: s.lockCount, locks: s.locks });
        ok('A3 2026 연도 행 값 표시(90.0%)', s.fourYears.length === 4 && s.fourYears[0].y === '2026' && s.fourYears[0].v === firstValue.toFixed(1) + '%', s.fourYears);
        ok('A3 4개년(2026·2025·2024·2023) 행', JSON.stringify(s.fourYears.map(r => r.y)) === JSON.stringify(['2026', '2025', '2024', '2023']), s.fourYears);
        ok('A3 조사기록에 「2026 · 🔒 LV.1」 없음', !s.record.includes('🔒') && !s.record.includes('LV.1') && s.record.startsWith('조사기록'), s.record);
        ok('A4 행정동 공시가격 해제(8.5억)', s.housing === fmtHousing(HOUSING(first.school_id)) && s.housingLocked === false, s.housing);
        ok('A5 0904 참여율 해제(80%)', s.september === '80%' && s.septemberLocked === false && s.septemberState === 'resolved', { september: s.september, state: s.septemberState });
        ok('A6 학교 MBTI 해제(ENFJ · 유형 칩)', !!s.mbtiChip && s.mbtiChip.kind === 'type' && s.mbtiChip.text.includes('ENFJ') && s.mbtiText.includes('ENFJ'), { mbtiChip: s.mbtiChip, mbtiText: s.mbtiText });
        ok('A7 승진가산점 확정 추가 배지(🔬26 연구 · 🎓26 교육실습)', s.promotionExtended.includes('🔬26 연구') && s.promotionExtended.includes('🎓26 교육실습'), s.promotionExtended);
        ok('A8 공개 기본정보·공개 가산점 표시 유지', s.basicsTitle.includes('학교 기본정보') && s.facts.some(f => f.label === '승진 가산점'), { basicsTitle: s.basicsTitle, facts: s.facts.map(f => f.label) });
        ok('A8 공개 기본정보 실제 값 4개 확인', ['학생 수', '교원 수', '2급 정교사 비율', '남교사 비율'].every((label, i) => s.facts[i] && s.facts[i].label === label && s.facts[i].value !== '자료 없음' && s.facts[i].value !== '확인 중'), s.facts);
        ok('A 넘침 0 (390, Lv.2)', await overflow(page) <= 0, await overflow(page));
        ok('A 콘솔·페이지 오류 0 (Lv.2)', errors.length === 0, errors.slice(0, 4));

        const card = page.locator('#results .school-card').first();
        await card.scrollIntoViewIfNeeded();
        await shot(card, 'lv2-card-390.png');
        await shot(page, 'lv2-viewport-390.png');
      } finally { await context.close(); }
    }

    // ── B. 390×844 · Lv.1: 2026·백분위 공개, Lv.2 전용은 잠금 유지 ────────────────
    {
      const { context, page, errors, apiCalls } = await openPage(browser, origin, { width: 390, level: 1 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '1', c => (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('%'));
        await page.waitForFunction(() => document.querySelector('#results .school-card [data-beagu-promotion-extended]'), null, { timeout: 15000 });
        await page.waitForTimeout(250);

        const calls = apiCalls.filter(c => c.action === 'percentiles');
        ok('B1 Lv.1 percentiles 요청: viewLevel 1 · Lv.2 옵션 없음', calls.length >= 1 && calls.at(-1).body.viewLevel === 1 && calls.at(-1).body.housingSchoolIds === undefined && calls.at(-1).body.includeSeptemberParticipation2023 === undefined && calls.at(-1).session === LEVEL_TOKEN, calls.at(-1));
        ok('B1 Lv.1 MBTI·Lv.2 승인 API 호출 없음(공개 자료만)', !apiCalls.some(c => c.action === 'mbti:batch'), apiCalls.map(c => c.action));

        const s = await cardSummary(page);
        ok('B2 Lv.1 카드 data-access-level="1"', s.accessLevel === '1', s.accessLevel);
        ok('B3 Lv.1 2026 연도 행 값 표시(1개년 행)', s.yearRows === 1 && s.fourYears[0] && s.fourYears[0].y === '2026' && s.fourYears[0].v === firstValue.toFixed(1) + '%', s.fourYears);
        ok('B3 Lv.1 조사기록에 「2026 · 🔒 LV.1」 없음', !s.record.includes('🔒') && !s.record.includes('LV.1') && s.record.startsWith('조사기록'), s.record);
        ok('B4 Lv.1 행정동 공시가격 🔒 LV.2 유지', s.housingLocked === true && s.housing === '🔒 LV.2', { housing: s.housing, locked: s.housingLocked });
        ok('B5 Lv.1 0904 참여율 🔒 LV.2 유지', s.septemberLocked === true && s.september === '🔒 LV.2' && s.septemberState !== 'resolved', { september: s.september, state: s.septemberState });
        ok('B6 Lv.1 학교 MBTI 🔒 LV.2 유지', s.mbtiChip === null && s.mbtiText.includes('🔒 LV.2'), { mbtiChip: s.mbtiChip, mbtiText: s.mbtiText });
        ok('B6 Lv.1 잠금 버튼은 공시가격·0904 참여율 2개만', s.lockCount === 2 && s.locks.every(l => l.text === '🔒 LV.2' && l.aria.includes('레벨 2')), s.locks);
        ok('B7 Lv.1 승진가산점 확정 추가 배지 표시', s.promotionExtended.includes('🔬26 연구'), s.promotionExtended);
        ok('B 넘침 0 (390, Lv.1)', await overflow(page) <= 0, await overflow(page));
        ok('B 콘솔·페이지 오류 0 (Lv.1)', errors.length === 0, errors.slice(0, 4));

        const card = page.locator('#results .school-card').first();
        await card.scrollIntoViewIfNeeded();
        await shot(card, 'lv1-card-390.png');
      } finally { await context.close(); }
    }

    // ── C. 390×844 · Lv.0(비회원): 기존과 동일한 잠금 화면 ─────────────────────────
    {
      const { context, page, errors, apiCalls } = await openPage(browser, origin, { width: 390, level: 0 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '0');
        await page.waitForTimeout(700);

        ok('C1 Lv.0 승인 percentiles 호출 없음', !apiCalls.some(c => c.action === 'percentiles' || c.action === 'promotion_extended' || c.action.startsWith('mbti:')), apiCalls.map(c => c.action));
        const s = await cardSummary(page);
        ok('C2 Lv.0 카드 data-access-level="0"', s.accessLevel === '0', s.accessLevel);
        ok('C3 Lv.0 조사기록 「2026 · 🔒 LV.1」 유지', s.record.includes('2026 · 🔒 LV.1'), s.record);
        ok('C3 Lv.0 2026 연도 행 없음(공개 연도 패널)', s.yearRows === 0, s.yearRows);
        ok('C4 Lv.0 행정동 공시가격 🔒 LV.2 유지', s.housingLocked === true && s.housing === '🔒 LV.2', { housing: s.housing, locked: s.housingLocked });
        ok('C5 Lv.0 0904 참여율 🔒 LV.2 유지', s.septemberLocked === true && s.september === '🔒 LV.2', s.september);
        ok('C6 Lv.0 학교 MBTI 🔒 LV.2 유지', s.mbtiChip === null && s.mbtiText.includes('🔒 LV.2'), { mbtiText: s.mbtiText });
        ok('C7 Lv.0 공개 기본정보·공개 승진가산점 표시 유지', s.basicsTitle.includes('학교 기본정보') && s.facts.some(f => f.label === '승진 가산점') && s.promotionExtended.length === 0, { facts: s.facts.map(f => f.label), promo: s.promotionExtended });
        ok('C 넘침 0 (390, Lv.0)', await overflow(page) <= 0, await overflow(page));
        ok('C 콘솔·페이지 오류 0 (Lv.0)', errors.length === 0, errors.slice(0, 4));

        const card = page.locator('#results .school-card').first();
        await card.scrollIntoViewIfNeeded();
        await shot(card, 'lv0-card-390.png');
      } finally { await context.close(); }
    }

    // ── D. 레벨이 늦게 도착·바뀔 때: Lv.0 카드 → Lv.2 재렌더, 로그아웃 → Lv.0 재잠금 ─────
    {
      const { context, page, errors, apiCalls, ctl } = await openPage(browser, origin, { width: 390, level: 0 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '0');
        ok('D1 처음에는 비회원 Lv.0 카드', (await cardSummary(page)).accessLevel === '0');

        // 늦게 Lv.2 세션이 확인된 상황(토큰 저장 + 레벨 재확인)
        ctl.level = 2;
        await page.evaluate(token => { localStorage.setItem('beagu-level-session-v1', token); window.dispatchEvent(new Event('beagu:level-state-change')); }, LEVEL_TOKEN);
        await page.waitForFunction(() => document.getElementById('beaguLevelState').dataset.level === '2', null, { timeout: 15000 });
        await waitFirstCard(page, '2', c => (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('%'));
        await page.waitForFunction(() => { const c = document.querySelector('#results .school-card'); return c && c.querySelector('[data-beagu-september-participation]')?.dataset.beaguSeptemberState === 'resolved'; }, null, { timeout: 15000 });
        await page.waitForTimeout(200);
        let s = await cardSummary(page);
        ok('D2 뒤늦게 Lv.2 확인 → 카드 재렌더(잠금 해제·2026 값)', s.accessLevel === '2' && s.lockCount === 0 && s.fourYears[0].v === firstValue.toFixed(1) + '%' && s.housing === fmtHousing(HOUSING(first.school_id)) && s.september === '80%', s);
        ok('D2 뒤늦은 Lv.2에서도 percentiles 요청(viewLevel 2)', apiCalls.filter(c => c.action === 'percentiles').at(-1).body.viewLevel === 2);

        // 로그아웃(토큰 제거 + 레벨 재확인) → Lv.0 재잠금
        ctl.level = 0;
        await page.evaluate(() => { localStorage.removeItem('beagu-level-session-v1'); window.dispatchEvent(new Event('beagu:level-state-change')); });
        await page.waitForFunction(() => document.getElementById('beaguLevelState').dataset.level === '0', null, { timeout: 15000 });
        await waitFirstCard(page, '0');
        await page.waitForTimeout(500);
        s = await cardSummary(page);
        ok('D3 로그아웃 → 카드 재잠금(Lv.0·보호 값 제거)', s.accessLevel === '0' && s.record.includes('2026 · 🔒 LV.1') && s.housing === '🔒 LV.2' && s.september === '🔒 LV.2' && s.mbtiText.includes('🔒 LV.2') && !s.text.includes(firstValue.toFixed(1) + '%'), { accessLevel: s.accessLevel, record: s.record, housing: s.housing, september: s.september });
        ok('D3 재잠금 뒤 보호 배지·MBTI 칩 제거', s.promotionExtended.length === 0 && s.mbtiChip === null, { promo: s.promotionExtended, chip: s.mbtiChip });
        ok('D3 재잠금 뒤 percentiles 추가 호출 없음(비회원)', await (async () => { const before = apiCalls.filter(c => c.action === 'percentiles').length; await page.waitForTimeout(600); return apiCalls.filter(c => c.action === 'percentiles').length === before; })());
        ok('D 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    // ── E. 세션 거부(403): 보호 자료 즉시 거두고 Lv.0으로 안전 복귀 ─────────────────
    {
      const { context, page, errors, apiCalls, ctl } = await openPage(browser, origin, { width: 390, level: 2 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '2', c => (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('%'));
        await page.waitForFunction(() => { const c = document.querySelector('#results .school-card'); return c && c.querySelector('[data-beagu-september-participation]')?.dataset.beaguSeptemberState === 'resolved'; }, null, { timeout: 15000 });
        ok('E1 Lv.2 정상 표시', (await cardSummary(page)).housing === fmtHousing(HOUSING(first.school_id)));

        // 다음 페이지 → percentiles 가 403 ACCESS_DENIED (세션 거부·만료 상황)
        ctl.level = 0; ctl.percentilesDenied = true;
        const before = apiCalls.filter(c => c.action === 'percentiles').length;
        await page.click('#nextPage');
        await page.waitForFunction(n => document.querySelectorAll('#results .school-card').length === 20 && document.querySelector('#results .school-card')?.dataset.accessLevel === '0' && document.getElementById('beaguLevelState').dataset.level === '0', before, { timeout: 15000 });
        await page.waitForTimeout(500);
        const s = await cardSummary(page);
        ok('E2 403 뒤 Lv.0 카드로 재잠금', s.accessLevel === '0' && s.record.includes('2026 · 🔒 LV.1') && s.housing === '🔒 LV.2' && s.september === '🔒 LV.2' && !s.text.includes('%p'), { accessLevel: s.accessLevel, record: s.record, housing: s.housing, september: s.september });
        ok('E2 403 뒤 보호 배지·MBTI 칩 없음', s.promotionExtended.length === 0 && s.mbtiChip === null && s.lockCount >= 3, { promo: s.promotionExtended, chip: s.mbtiChip, lockCount: s.lockCount });
        ok('E2 만료 세션 정리(저장 토큰 제거)', await page.evaluate(() => localStorage.getItem('beagu-level-session-v1') === null));
        ok('E2 403 뒤 추가 percentiles 반복 없음(루프 없음)', apiCalls.filter(c => c.action === 'percentiles').length === before + 1, apiCalls.filter(c => c.action === 'percentiles').length - before);
        ok('E 콘솔·페이지 오류: 예상한 403 네트워크 로그 외 없음', errors.filter(e => !e.includes('status of 403')).length === 0, errors.slice(0, 4));
        ok('E 넘침 0 (390, 재잠금)', await overflow(page) <= 0, await overflow(page));
      } finally { await context.close(); }
    }

    // ── F. 승인 자료 호출 실패(503): 잠금 해제 상태 유지하고 「조회 실패」 표시 ──────────
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, level: 2, control: { percentilesFail: true } });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await page.waitForFunction(() => { const c = document.querySelector('#results .school-card'); return c && (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('조회 실패'); }, null, { timeout: 15000 });
        await page.waitForTimeout(400);
        const s = await cardSummary(page);
        ok('F1 실패 시 카드는 Lv.2 유지(과거 값·다른 레벨 데이터 없음)', s.accessLevel === '2' && s.lockCount === 0, { accessLevel: s.accessLevel, lockCount: s.lockCount });
        ok('F2 2026 연도·평균·공시가격·0904 참여율 모두 「조회 실패」', s.fourYears[0].v === '조회 실패' && s.mean.includes('조회 실패') && s.housing === '조회 실패' && s.september === '조회 실패', { y2026: s.fourYears[0], mean: s.mean, housing: s.housing, september: s.september });
        ok('F3 실패해도 Lv.0 잠금 문구를 섞지 않음', !s.text.includes('🔒 LV.1') && !s.text.includes('🔒 LV.2'), s.text.slice(0, 200));
        ok('F 콘솔·페이지 오류: 예상한 503 네트워크 로그 외 없음', errors.filter(e => !e.includes('status of 503')).length === 0, errors.slice(0, 4));
        ok('F 넘침 0', await overflow(page) <= 0, await overflow(page));
      } finally { await context.close(); }
    }

    // ── G. 1440×900 · Lv.2: 데스크톱에서도 잠금 해제·넘침 0 ───────────────────────────
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900, level: 2 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await waitSchools(page, 20);
        await waitFirstCard(page, '2', c => (c.querySelector('.glory-year-row[data-year="2026"] .glory-year-value')?.textContent || '').includes('%'));
        await page.waitForFunction(() => { const c = document.querySelector('#results .school-card'); return c && c.querySelector('[data-beagu-september-participation]')?.dataset.beaguSeptemberState === 'resolved'; }, null, { timeout: 15000 });
        await page.waitForFunction(() => !!document.querySelector('#results .school-card .beagu-mbti-badge .bi-mbti-inline__chip'), null, { timeout: 15000 });
        await page.waitForTimeout(250);
        const s = await cardSummary(page);
        ok('G1 1440 Lv.2 카드 잠금 해제(2026·공시가격·0904·MBTI)', s.accessLevel === '2' && s.lockCount === 0 && s.fourYears[0].v === firstValue.toFixed(1) + '%' && s.housing === fmtHousing(HOUSING(first.school_id)) && s.september === '80%' && s.mbtiChip && s.mbtiChip.kind === 'type', s);
        ok('G2 1440 넘침 0', await overflow(page) <= 0, await overflow(page));
        ok('G 1440 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    console.log('PASS v20270101 region-finder 카드 레벨 반영 browser — ' + total + ' assertions · screenshots: ' + outDir);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
