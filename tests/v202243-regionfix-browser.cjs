'use strict';
/*
 * v2.02.43 지역찾기 4건 + 하단 작은 문구 삭제 — Playwright 검증 (2027-01-01, 로컬 전용)
 * usage: node tests/v202243-regionfix-browser.cjs
 * 자체 모의 서버 + 모의 Supabase(전북 405교 = 실제 공개 명부) + 모의 beagu-level-api(verify/ranked_schools).
 * 실웹·실DB 호출 없음. 스크린샷은 attachments/2027-01-01/regionfix/ 에 저장한다.
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '..', '..', 'attachments', '2027-01-01', 'regionfix');
let shotDir = outDir;
if (!fs.existsSync(path.join(root, 'region-finder.html'))) throw new Error('worktree root가 아니다');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); throw new Error(name); }
  total += 1;
};

const directory = JSON.parse(fs.readFileSync(path.join(root, 'data/public-compare-school-directory-v1.json'), 'utf8'));
const fixtureSchools = directory.rows.filter(r => r[2] === '전북').map((r, i) => ({
  school_id: r[0], school_name: r[1], sido: '전북', sido_standard: '전북', support_office: r[3],
  address: '전북특별자치도 ' + r[3].replace('전북특별자치도', '').replace('교육지원청', '') + '읍 가상로 ' + (i + 1),
  establishment: r[4] || '공립', status: '운영'
}));
if (fixtureSchools.length !== 405) throw new Error('fixture 405 expected, got ' + fixtureSchools.length);
const schoolIndex = new Map(fixtureSchools.map((s, i) => [s.school_id, i]));
const RANKED_ORDER = fixtureSchools.slice(0, 21).reverse().slice(0, 20); // 기본 명부 순서와 다른 순서(역순 20교)
const GAME_POINTS = fixtureSchools.map((s, i) => ({ school_id: s.school_id, points: i + 1 }));

const basicsFile = JSON.parse(fs.readFileSync(path.join(root, 'data/public-school-basics-2026-v1.json'), 'utf8'));
const basicsMap = new Map(basicsFile.rows.map(([id, n, t, m, s]) => [id, { student_count: n, teacher_total: t, male_teacher_ratio: Math.round(m * 10000 / t) / 100, second_grade_teacher_ratio: Math.round(s * 10000 / t) / 100 }]));
const maxStudentCount = Math.max(...fixtureSchools.map(s => basicsMap.get(s.school_id)?.student_count ?? -1));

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

const LEVEL_TOKEN = 'b'.repeat(64);

async function openPage(browser, origin, { width, height = 844, level, control = {} }) {
  const ctl = Object.assign({ level, rankedDenied: false, rankedError: null }, control);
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
        // 토큰이 있는데 레벨이 0으로 바뀐 경우 = 세션 만료(실서버는 401/403).
        if (ctl.level === 0 && (request.headers()['x-beagu-session'] || '')) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
        const payload = ctl.level > 0 ? { level: ctl.level, authKind: 'legacy', expLevel: ctl.level, accountLevel: ctl.level, provisional: false } : { level: 0, authKind: 'public' };
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify(payload) });
      }
      if (body.action === 'ranked_schools') {
        if (ctl.rankedDenied) return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'ACCESS_DENIED' }) });
        if (ctl.rankedError) return route.fulfill({ status: 503, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ error: 'RANKED_SEARCH_UNAVAILABLE' }) });
        return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ schools: RANKED_ORDER, total: fixtureSchools.length, page: body.page || 0, sort: body.sort, direction: body.direction }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: '{}' });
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
  await page.waitForFunction(l => document.getElementById('beaguLevelState').dataset.level === String(l), ctl.level, { timeout: 15000 });
  await page.waitForTimeout(200);
  return { context, page, errors, apiCalls, ctl };
}

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const optionState = page => page.evaluate(() => ({
  value: document.getElementById('publicSort').value,
  options: [...document.querySelectorAll('#publicSort option')].map(o => ({ v: o.value, t: o.textContent, d: o.disabled, g: o.parentElement.label })),
  count: document.getElementById('resultCount').textContent.trim(),
  names: [...document.querySelectorAll('#results .school-card .school-name-text')].map(n => n.textContent.replace(/›\s*$/, '').trim()),
  describedBy: document.getElementById('publicSort').getAttribute('aria-describedby')
}));
const waitCount = (page, text) => page.waitForFunction(t => (document.getElementById('resultCount').textContent || '').includes(t), text, { timeout: 15000 });
const shot = async (page, name) => { fs.mkdirSync(shotDir, { recursive: true }); await page.screenshot({ path: path.join(shotDir, 'check-' + name + '.png') }); };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ── A. 390×844 · Lv.2 ───────────────────────────────────────────────────────
    {
      const { context, page, errors, apiCalls, ctl } = await openPage(browser, origin, { width: 390, level: 2 });
      try {
        // 1. 상단 안내문구
        ok('A1 hero lead: 시·도 또는 소속 교육지원청', (await page.locator('.beagu-hero-lead').innerText()).trim() === '시·도 또는 소속 교육지원청을 고르면 그 지역 학교를 한눈에 볼 수 있어요.');
        ok('A1 hero 에 옛 문구 없음', !(await page.locator('main').innerText()).includes('시·도를 고르고 교육지원청을 선택하면'));

        // 2. 지도 카드 머리 = 지금 지도의 보기
        const head = () => page.evaluate(() => ({
          summary: document.querySelector('#beaguRegionMapSection summary').innerText.replace(/\s+/g, ' ').trim(),
          view: document.getElementById('beaguRegionMapView')?.textContent.trim() ?? null,
          sub: !!document.querySelector('.beagu-region-map-sub'),
          lines: (() => { const r = document.getElementById('beaguRegionMapView').getBoundingClientRect(); const s = document.querySelector('#beaguRegionMapSection summary').getBoundingClientRect(); return { h: Math.round(s.height), viewTop: Math.round(r.top - s.top), viewBottom: Math.round(r.bottom - s.top), viewRight: Math.round(r.right), viewLeft: Math.round(r.left), sumRight: Math.round(s.right), viewW: Math.round(r.width), viewScroll: document.getElementById('beaguRegionMapView').scrollWidth, viewClient: document.getElementById('beaguRegionMapView').clientWidth }; })()
        }));
        let h = await head();
        ok('A2 머리: 「지도를 눌러 고르기」 삭제', h.sub === false && !h.summary.includes('지도를 눌러 고르기') && !(await page.locator('#beaguRegionMapSection summary').innerText()).includes('지도를 눌러 고르기'), h);
        ok('A2 머리: 기본 보기 「전국」', h.view === '전국' && h.summary === '지도로 찾기 전국', h);
        ok('A2 머리 한 줄(390px) · 보기 알약이 잘리지 않음', h.lines.h <= 50 && h.lines.viewTop >= 0 && h.lines.viewBottom <= h.lines.h && h.lines.viewScroll <= h.lines.viewClient + 1, h.lines);
        await page.locator('#beaguRegionMapSection summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot(page, '390-map-national');

        await page.selectOption('#regionSelect', '경북');
        await page.waitForTimeout(450);
        h = await head();
        ok('A2 시도 선택 → 보기 「경북」', h.view === '경북' && h.summary === '지도로 찾기 경북', h);
        ok('A2 경북 보기 알약 한 줄 안에 있음', h.lines.h <= 50 && h.lines.viewScroll <= h.lines.viewClient + 1, h.lines);
        await page.locator('#beaguRegionMapSection summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot(page, '390-map-gyeongbuk');
        await page.selectOption('#officeSelect', '경상북도울릉교육지원청');
        await page.waitForTimeout(450);
        h = await head();
        ok('A2 지원청 선택 → 보기 「경북 · 울릉」', h.view === '경북 · 울릉' && h.summary === '지도로 찾기 경북 · 울릉', h);
        ok('A2 울릉 보기 알약 잘림 없음', h.lines.viewScroll <= h.lines.viewClient + 1, h.lines);
        await page.locator('#beaguRegionMapSection summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot(page, '390-map-ulleung');
        await page.selectOption('#regionSelect', '경북');
        await page.waitForTimeout(350);
        await page.selectOption('#officeSelect', '');
        await page.waitForTimeout(350);
        ok('A2 지원청 해제 → 보기 「경북」', (await head()).view === '경북');
        await page.locator('#beaguRegionMapBreadcrumb button', { hasText: '전국' }).click();
        await page.waitForTimeout(400);
        ok('A2 전국으로 → 보기 「전국」· 선택 비움', (await head()).view === '전국' && await page.evaluate(() => document.getElementById('regionSelect').value === ''));
        // 접기/펼치기 유지
        await page.locator('#beaguRegionMapSection summary').click();
        ok('A2 접기: details 닫힘 · 보기 유지', await page.evaluate(() => document.getElementById('beaguRegionMapSection').open === false && document.getElementById('beaguRegionMapView').textContent.trim() === '전국'));
        await page.locator('#beaguRegionMapSection summary').click();
        ok('A2 펼치기: details 열림', await page.evaluate(() => document.getElementById('beaguRegionMapSection').open === true));
        // 지도 아래 경계 안내 문구 삭제
        ok('A5 지도 아래 KOSTAT 안내 문구 삭제', await page.evaluate(() => !document.querySelector('.beagu-region-map-credit') && !document.getElementById('beaguRegionMapSection').innerText.includes('KOSTAT') && !document.getElementById('beaguRegionMapSection').innerText.includes('별도 칸')));
        ok('A2 지도 상태 문구(동작 안내)는 유지', (await page.locator('#beaguRegionMapStatus').innerText()).includes('전국 17개 시·도'));

        // 정렬: Lv.2 잠금 해제
        let st = await optionState(page);
        ok('A3 Lv.2: 정렬 13종 모두 선택 가능 · 잠금 표시 없음', st.options.length === 13 && st.options.every(o => !o.d) && st.options.every(o => !o.t.startsWith('🔒')), st.options);
        ok('A3 Lv.2: 묶음 라벨 잠금 해제', st.options.find(o => o.v === 'beagu_percentile_2026').g === 'LV.1 정렬' && st.options.find(o => o.v === 'housing_price_won').g === 'LV.2 정렬');
        ok('A5 정렬 도움말 문단·aria-describedby 삭제', await page.evaluate(() => !document.getElementById('publicSortLevelHelp') && !document.getElementById('beaguSortUpgrade') && !document.querySelector('.beagu-public-sort-help') && document.getElementById('publicSort').getAttribute('aria-describedby') === null));
        ok('A5 정렬 도움말 문구가 화면에 없음', !(await page.locator('main').innerText()).includes('Lv.1 정렬 7종'));

        // 4. 전북: 지역 알아보기 삭제 · 학교 평균 유지
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length === 20, null, { timeout: 15000 });
        await page.waitForTimeout(900);
        const jb = await page.evaluate(() => ({
          discovery: !!document.getElementById('beaguRegionDiscovery'),
          text: document.querySelector('main').innerText.includes('지역 알아보기'),
          quick: (document.getElementById('beaguRegionQuickAverages') || {}).innerText || '',
          quickVisible: !!document.getElementById('beaguRegionQuickAverages') && !document.getElementById('beaguRegionQuickAverages').hidden && document.getElementById('beaguRegionQuickAverages').getBoundingClientRect().height > 0
        }));
        ok('A4 「지역 알아보기」 상자 삭제', jb.discovery === false && jb.text === false, jb);
        ok('A4 「학교 평균」 상자 유지(405개교)', jb.quickVisible && jb.quick.includes('전북 · 학교 평균') && jb.quick.includes('405개교'));
        ok('A4 결과 목록 그대로(405개 · 20장)', (await optionState(page)).count.includes('검색 결과 405개 · 1~20번째 표시') && (await optionState(page)).names.length === 20);
        await page.locator('#regionPanel .beagu-search-sort').scrollIntoViewIfNeeded();
        await shot(page, '390-jeonbuk-sort-area');
        await page.locator('#resultCount').scrollIntoViewIfNeeded();
        await shot(page, '390-jeonbuk-results');

        // 3. Lv.2 정렬 실제 동작: 2026 배구지수 → ranked_schools 서버 정렬
        await page.locator('#publicSort').scrollIntoViewIfNeeded();
        await page.selectOption('#publicSort', 'beagu_percentile_2026');
        await page.waitForTimeout(900);
        const call1 = apiCalls.filter(c => c.action === 'ranked_schools').at(-1);
        ok('A3 정렬 요청: ranked_schools · sort=beagu_percentile_2026 · direction=desc · region=전북', !!call1 && call1.body.sort === 'beagu_percentile_2026' && call1.body.direction === 'desc' && call1.body.region === '전북' && call1.body.office === '' && call1.body.page === 0, call1);
        ok('A3 정렬 요청: 서버 세션 헤더 전달', !!call1 && call1.session === LEVEL_TOKEN, call1 && call1.session);
        st = await optionState(page);
        ok('A3 2026 배구지수 정렬 결과 순서 = 서버 정렬 순서', JSON.stringify(st.names) === JSON.stringify(RANKED_ORDER.map(s => s.school_name)), st.names.slice(0, 3));
        ok('A3 결과 수 문구에 적용 정렬 표시', st.count === '검색 결과 405개 · 1~20번째 표시 · 2026 배구지수 높은 순', st.count);
        await page.locator('#publicSort').scrollIntoViewIfNeeded();
        await shot(page, '390-sorted-percentile2026');
        // 방향 전환 → asc 재요청
        await page.locator('#publicSortDirection').click();
        await page.waitForTimeout(700);
        const call2 = apiCalls.filter(c => c.action === 'ranked_schools').at(-1);
        ok('A3 방향 전환 → direction=asc · 문구 「낮은 순」', call2.body.direction === 'asc' && (await optionState(page)).count.includes('2026 배구지수 낮은 순'), call2.body);
        // 지원청 선택 시 office 파라미터
        await page.selectOption('#officeSelect', '전북특별자치도전주교육지원청');
        await page.waitForTimeout(800);
        const call3 = apiCalls.filter(c => c.action === 'ranked_schools').at(-1);
        ok('A3 지원청 선택 → office 파라미터 전달', call3.body.office === '전북특별자치도전주교육지원청' && call3.body.sort === 'beagu_percentile_2026', call3.body);
        ok('A3 라벨: LV.1/LV.2 묶음 잠금 없음', (await optionState(page)).options.every(o => !o.g.includes('🔒')));

        ok('A 콘솔·페이지 오류 0 (정상 Lv.2 흐름)', errors.length === 0, errors.slice(0, 4));

        // 3-만료: 세션이 레벨 0으로 바뀌고 서버가 거부하면 공개 정렬로 복귀
        await page.selectOption('#officeSelect', '');
        await page.waitForTimeout(600);
        ctl.level = 0; ctl.rankedDenied = true;
        await page.selectOption('#publicSort', 'view_count');
        await page.waitForTimeout(1200);
        st = await optionState(page);
        ok('A3 만료·거부 시: 공개 정렬 주소로 복귀', st.value === 'address' && st.count.includes('검색 결과 405개 · 1~20번째 표시') && !st.count.includes('조회수'), st);
        ok('A3 만료·거부 시: 잠금 다시 적용(10종 disabled · 승진 가산점 포함)', st.options.filter(o => o.d).length === 10 && st.options.every(o => { const lv = ['promotion_designation', 'beagu_percentile_2026', 'beagu_percentile_mean', 'student_count', 'junior_teacher_ratio', 'male_teacher_ratio', 'september_participation_rate', 'game_points', 'view_count', 'housing_price_won'].includes(o.v); return lv === o.d && (!o.d || o.t.startsWith('🔒')); }), st.options);

        // 390px 가로 넘침 0
        ok('A 넘침 0 (390, 전북 목록)', await overflow(page) <= 0, await overflow(page));
        // 320px 에서도 머리 한 줄·넘침 0
        await page.setViewportSize({ width: 320, height: 720 });
        await page.waitForTimeout(250);
        await page.selectOption('#regionSelect', '경북');
        await page.waitForTimeout(450);
        h = await head();
        ok('A2 320px: 머리 한 줄 · 보기 알약 넘침 없음', h.lines.h <= 50 && h.lines.viewScroll <= h.lines.viewClient + 1 && h.view === '경북', h.lines);
        ok('A 넘침 0 (320)', await overflow(page) <= 0, await overflow(page));
        await page.locator('#beaguRegionMapSection summary').evaluate(el => el.scrollIntoView({ block: 'center' }));
        await shot(page, '320-map-gyeongbuk');
        ok('A 만료 시나리오: 예상한 403 네트워크 로그 외 오류 없음', errors.filter(e => !e.includes('status of 403')).length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    // ── B. 1440×900 · Lv.2 ──────────────────────────────────────────────────────
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900, level: 2 });
      try {
        ok('B1 hero lead', (await page.locator('.beagu-hero-lead').innerText()).trim().startsWith('시·도 또는 소속 교육지원청을 고르면'));
        const h = await page.evaluate(() => ({ view: document.getElementById('beaguRegionMapView').textContent.trim(), h: Math.round(document.querySelector('#beaguRegionMapSection summary').getBoundingClientRect().height) }));
        ok('B2 머리 보기 「전국」 한 줄', h.view === '전국' && h.h <= 50, h);
        await shot(page, '1440-top');
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await page.waitForTimeout(800);
        ok('B4 「지역 알아보기」 없음 · 「학교 평균」 있음', await page.evaluate(() => !document.getElementById('beaguRegionDiscovery') && !document.getElementById('beaguRegionQuickAverages').hidden && document.getElementById('beaguRegionQuickAverages').innerText.includes('전북 · 학교 평균')));
        await shot(page, '1440-jeonbuk');
        await page.selectOption('#publicSort', 'beagu_percentile_2026');
        await page.waitForTimeout(900);
        const st = await optionState(page);
        ok('B3 Lv.2 정렬 적용(순서·문구)', JSON.stringify(st.names) === JSON.stringify(RANKED_ORDER.map(s => s.school_name)) && st.count.includes('2026 배구지수 높은 순'), st.count);
        await shot(page, '1440-sorted');
        ok('B 넘침 0', await overflow(page) <= 0, await overflow(page));
        ok('B 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    // ── C. 390×844 · Lv.1 ──────────────────────────────────────────────────────
    {
      const { context, page, errors, apiCalls } = await openPage(browser, origin, { width: 390, level: 1 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await page.waitForTimeout(700);
        let st = await optionState(page);
        const enabled = st.options.filter(o => !o.d).map(o => o.v);
        const disabled = st.options.filter(o => o.d).map(o => o.v);
        ok('C3 Lv.1: 공개 3종 + LV.1 7종만 열림 (승진 가산점은 Lv.2)', JSON.stringify(enabled) === JSON.stringify(['address', 'school_name', 'like_count', 'beagu_percentile_2026', 'beagu_percentile_mean', 'student_count', 'junior_teacher_ratio', 'male_teacher_ratio', 'game_points', 'view_count']), enabled);
        ok('C3 Lv.1: 승진 가산점·0904 참여율·공동주택 평균 공시가격은 잠금 유지', JSON.stringify(disabled) === JSON.stringify(['promotion_designation', 'september_participation_rate', 'housing_price_won']) && st.options.filter(o => o.d).every(o => o.t.startsWith('🔒 ')) && st.options.find(o => o.v === 'september_participation_rate').t === '🔒 0904 참여율 (Lv.2)' && st.options.find(o => o.v === 'promotion_designation').t === '🔒 승진 가산점', st.options.filter(o => o.d));
        ok('C3 Lv.1: 묶음 라벨 LV.1 열림 · LV.2 잠금', st.options.find(o => o.v === 'beagu_percentile_2026').g === 'LV.1 정렬' && st.options.find(o => o.v === 'housing_price_won').g === '🔒 LV.2 정렬');

        // 서버 정렬(평균 배구지수): ranked_schools
        await page.selectOption('#publicSort', 'beagu_percentile_mean');
        await page.waitForTimeout(800);
        const call = apiCalls.filter(c => c.action === 'ranked_schools').at(-1);
        ok('C3 Lv.1 서버 정렬: sort=beagu_percentile_mean · desc', !!call && call.body.sort === 'beagu_percentile_mean' && call.body.direction === 'desc' && call.session === LEVEL_TOKEN, call && call.body);
        st = await optionState(page);
        ok('C3 Lv.1 서버 정렬: 순서·문구', JSON.stringify(st.names) === JSON.stringify(RANKED_ORDER.map(s => s.school_name)) && st.count.includes('2023~2025 평균 배구지수 높은 순'), st.count);

        // 로컬 정렬 1: 학생수(2026 공개 기본정보) — 서버 호출 없이 정렬
        const beforeServerCalls = apiCalls.filter(c => c.action === 'ranked_schools').length;
        await page.selectOption('#publicSort', 'student_count');
        await page.waitForFunction(() => (document.getElementById('resultCount').textContent || '').includes('학생수 높은 순'), null, { timeout: 15000 });
        await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length === 20, null, { timeout: 15000 });
        const sCounts = await page.evaluate(() => [...document.querySelectorAll('#results .school-card')].map(c => c.dataset.schoolId));
        ok('C3 학생수 정렬: ranked_schools 추가 호출 없음(공개 기본정보 로컬 정렬)', apiCalls.filter(c => c.action === 'ranked_schools').length === beforeServerCalls);
        let sc = sCounts.map(id => basicsMap.get(id)?.student_count).filter(v => typeof v === 'number');
        ok('C3 학생수 정렬: 20교가 학생수 내림차순', sc.length === 20 && sc.every((v, i) => i === 0 || sc[i - 1] >= v), sc.slice(0, 6));
        ok('C3 학생수 정렬: 1번 카드가 전북 최대 학생수', (basicsMap.get(sCounts[0])?.student_count ?? -1) === maxStudentCount, { first: basicsMap.get(sCounts[0])?.student_count, maxStudentCount });
        ok('C3 학생수 정렬: 결과 수 문구', (await optionState(page)).count === '검색 결과 405개 · 1~20번째 표시 · 학생수 높은 순');

        // 로컬 정렬 2: 게임포인트 — 공개 RPC 합계로 정렬(내림차순: 인덱스 큰 학교부터)
        await page.selectOption('#publicSort', 'game_points');
        await page.waitForFunction(() => (document.getElementById('resultCount').textContent || '').includes('게임포인트 높은 순'), null, { timeout: 15000 });
        await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length === 20, null, { timeout: 15000 });
        st = await optionState(page);
        const expectedPointsOrder = fixtureSchools.slice(-20).reverse().map(s => s.school_name);
        ok('C3 게임포인트 정렬: 포인트 내림차순 = 명부 뒤쪽 학교부터', JSON.stringify(st.names) === JSON.stringify(expectedPointsOrder), st.names.slice(0, 3));
        ok('C3 게임포인트 정렬: 카드에 게임포인트 값 표시', await page.evaluate(() => document.querySelector('#results .school-card .glory-points-value').textContent.includes('P')));
        await page.locator('#publicSort').scrollIntoViewIfNeeded();
        await shot(page, '390-lv1-gamepoints');
        await page.locator('#resultCount').scrollIntoViewIfNeeded();
        await shot(page, '390-lv1-gamepoints-results');
        ok('C 넘침 0', await overflow(page) <= 0, await overflow(page));
        ok('C 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    // ── D. 390×844 · 비회원 ────────────────────────────────────────────────────
    {
      const { context, page, errors, apiCalls } = await openPage(browser, origin, { width: 390, level: 0 });
      try {
        await page.selectOption('#regionSelect', '전북');
        await waitCount(page, '검색 결과 405개');
        await page.waitForTimeout(500);
        const st = await optionState(page);
        ok('D3 비회원: 공개 3종만 선택 가능 · LV.1 7 + Lv.2 3 잠금(승진 가산점 포함)', JSON.stringify(st.options.filter(o => !o.d).map(o => o.v)) === JSON.stringify(['address', 'school_name', 'like_count']) && JSON.stringify(st.options.filter(o => o.d).map(o => o.v)) === JSON.stringify(['promotion_designation', 'beagu_percentile_2026', 'beagu_percentile_mean', 'student_count', 'junior_teacher_ratio', 'male_teacher_ratio', 'september_participation_rate', 'game_points', 'view_count', 'housing_price_won']), st.options);
        ok('D3 비회원: 잠긴 항목 라벨 🔒 유지', st.options.filter(o => o.d).every(o => o.t.startsWith('🔒 ')));
        // 잠긴 값을 강제로 넣어도 공개 정렬로 되돌리고 서버를 부르지 않는다
        await page.evaluate(() => { const sel = document.getElementById('publicSort'); sel.value = 'beagu_percentile_2026'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.waitForTimeout(600);
        const after = await optionState(page);
        ok('D3 비회원: 잠긴 정렬 요청은 주소로 되돌림 · 서버 호출 없음', after.value === 'address' && apiCalls.filter(c => c.action === 'ranked_schools').length === 0, after.value);
        ok('D3 비회원: 공개 정렬(학교명)은 그대로 동작', await (async () => {
          await page.selectOption('#publicSort', 'school_name');
          await page.waitForTimeout(600);
          const s2 = await optionState(page);
          return s2.value === 'school_name' && s2.count.includes('학교명순');
        })());
        ok('D 콘솔·페이지 오류 0', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    console.log('PASS v2.02.43 region-finder 4건 + 하단 문구 삭제 browser — ' + total + ' assertions · screenshots: ' + shotDir);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
