'use strict';
/*
 * v2.02.42 로컬 후보 — 지역찾기 「지도로 찾기」 Playwright 검증 (2026-12-31, 로컬 전용)
 * 자체 모의 서버 + 모의 Supabase(공개 학교 명부 179개 지원청별 1교)로 외부 네트워크 없이 돈다.
 * usage: node tests/v202242-region-map-browser.cjs
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mapData = JSON.parse(fs.readFileSync(path.join(root, 'data/region-map-v1.json'), 'utf8'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); throw new Error(name); }
  total += 1;
};

// 179개 교육지원청마다 1교씩 있는 공개 명부 픽스처(학교명은 전부 가상).
const fixtureSchools = [];
let serial = 0;
for (const s of mapData.sidos) {
  for (const o of mapData.offices[s.key]) {
    serial += 1;
    fixtureSchools.push({
      school_id: 'T' + String(serial).padStart(6, '0'), school_name: '가상초등학교 ' + serial,
      sido: s.key, sido_standard: s.key, support_office: o.value,
      address: s.name + ' ' + (o.district && o.district[0] || '가상읍') + ' 가상로 ' + (serial + 1),
      establishment: '공립', status: '운영'
    });
  }
}

const fakeSupabase = `
(function(){
  const db = ${JSON.stringify({ schools: fixtureSchools })};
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
      rpc:()=>Promise.resolve({data:[],error:null}),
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

async function openPage(browser, origin, opts) {
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height || 900 },
    hasTouch: !!opts.mobile, isMobile: !!opts.mobile,
    reducedMotion: opts.reducedMotion === false ? 'no-preference' : 'reduce'
  });
  await context.addInitScript(() => { try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true })); } catch (e) { /* noop */ } });
  await context.addInitScript({ content: fakeSupabase });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); });
  page.setDefaultTimeout(20000);
  await page.route('**/*', route => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.hostname.endsWith('.supabase.co')) {
      if (u.pathname.includes('/rpc/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      if (u.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.BeaguRegionMap && window.BeaguRegionMap.state().ready === true, null, { timeout: 20000 });
  await page.waitForTimeout(150);
  return { context, page, errors };
}

const mapState = page => page.evaluate(() => window.BeaguRegionMap.state());
const viewBox = page => page.evaluate(() => document.getElementById('beaguRegionMapSvg').getAttribute('viewBox').trim().split(/\s+/).map(Number));
const visibleLayer = (page, kind) => page.evaluate(k => {
  const ls = [...document.querySelectorAll(`#beaguRegionMapSvg [data-map-layer="${k}"]`)].filter(g => getComputedStyle(g).display !== 'none');
  return ls.length ? ls[ls.length - 1].dataset.mapSido || 'national' : null;
}, kind);
const results = page => page.evaluate(() => ({ count: document.getElementById('resultCount').textContent.trim(), cards: document.querySelectorAll('#results .school-card').length }));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const near = (a, b, eps) => a.every((v, i) => Math.abs(v - b[i]) < (eps || 0.01));
const zoomBoxOf = key => mapData.sidos.find(s => s.key === key).zoomBox;

async function waitCount(page, text) {
  await page.waitForFunction(t => (document.getElementById('resultCount').textContent || '').includes(t), text, { timeout: 15000 });
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [1440, 390, 320]) {
      const mobile = width <= 768;
      const { context, page, errors } = await openPage(browser, origin, { width, height: width === 1440 ? 1100 : 844, mobile });
      const tag = width + 'px ';
      try {
        // ── A. 첫 화면: 전국 17개 시·도 지도 ────────────────────────────────
        const st0 = await mapState(page);
        ok(tag + 'initial state national', st0.mode === 'national' && st0.sido === '' && st0.ready === true, st0);
        ok(tag + 'national layer visible, no office layer visible', await visibleLayer(page, 'national') === 'national' && await visibleLayer(page, 'office') === null);
        const mapButtons = await page.evaluate(() => [...document.querySelectorAll('#beaguRegionMapSvg [data-map-sido]')].map(p => ({
          tag: p.tagName.toLowerCase(), role: p.getAttribute('role'), tab: p.getAttribute('tabindex'), aria: p.getAttribute('aria-label'), pressed: p.getAttribute('aria-pressed')
        })));
        ok(tag + '17 sido path buttons', mapButtons.length === 17 && mapButtons.every(b => b.tag === 'path' && b.role === 'button' && b.tab === '0' && b.aria && b.aria.length >= 2 && b.pressed === 'false'), mapButtons.slice(0, 2));
        ok(tag + 'national labels 17', await page.locator('#beaguRegionMapSvg [data-map-label-sido]').count() === 17);
        ok(tag + 'chips = 17 sido buttons', await page.locator('#beaguRegionMapChips button').count() === 17);
        ok(tag + 'details open by default', await page.evaluate(() => document.getElementById('beaguRegionMapSection').open === true));
        // 2027-01-02 #73796: 전국(깊이 0) 화면에서는 머리 오른쪽 보기 알약과 겹치는 「전국」 경로 줄을 숨긴다.
        const crumbNat = await page.evaluate(() => { const nav = document.getElementById('beaguRegionMapBreadcrumb'), bar = nav.parentElement, view = document.getElementById('beaguRegionMapView'); return { navHidden: nav.hidden, navText: nav.innerText.trim(), barDisplay: getComputedStyle(bar).display, barH: Math.round(bar.getBoundingClientRect().height), view: view.textContent.trim(), viewVisible: !!(view.offsetWidth || view.offsetHeight) }; });
        ok(tag + 'national: 경로 줄 「전국」 숨김(중복 제거)', crumbNat.navHidden && crumbNat.navText === '' && crumbNat.barDisplay === 'none' && crumbNat.barH === 0, crumbNat);
        ok(tag + 'national: 머리 오른쪽 「전국」 보기 알약 유지', crumbNat.view === '전국' && crumbNat.viewVisible, crumbNat);
        const visibleNat = await page.evaluate(() => [...document.querySelectorAll('#beaguRegionMapSection *')].filter(n => n.children.length === 0 && n.offsetParent !== null && n.textContent.trim() === '전국').length);
        ok(tag + 'national: 지도 카드 안 보이는 「전국」 텍스트는 보기 알약 1개뿐', visibleNat === 1, visibleNat);
        ok(tag + 'no horizontal overflow (national)', await overflow(page) <= 0, await overflow(page));

        // 호버 툴팁 (마우스 환경만)
        if (!mobile) {
          await page.locator('#beaguRegionMapSvg [data-map-sido="강원"]').hover();
          await page.waitForTimeout(60);
          const tip = await page.evaluate(() => { const t = document.getElementById('beaguRegionMapTip'); return { hidden: t.hidden, text: t.textContent }; });
          ok(tag + 'hover tooltip shows sido name', !tip.hidden && tip.text.includes('강원특별자치도'), tip);
          await page.mouse.move(5, 5);
          ok(tag + 'tooltip hides on leave', await page.evaluate(() => document.getElementById('beaguRegionMapTip').hidden));
        }

        // ── B. 지도에서 시·도 클릭 → 확대 + 기본 「전체」 ──────────────────────
        await page.locator('#beaguRegionMapSvg [data-map-sido="강원"]').first().click();
        await page.waitForTimeout(350);
        ok(tag + 'click 강원 → regionSelect = 강원', await page.evaluate(() => document.getElementById('regionSelect').value) === '강원');
        ok(tag + 'click 강원 → officeSelect = 전체("")', await page.evaluate(() => document.getElementById('officeSelect').value) === '');
        ok(tag + 'zoom state 강원', await mapState(page).then(s => s.mode === 'zoom' && s.sido === '강원' && s.office === ''), await mapState(page));
        ok(tag + 'office layer visible for 강원, national hidden', await visibleLayer(page, 'office') === '강원' && await visibleLayer(page, 'national') === null);
        ok(tag + 'viewBox = 강원 zoomBox', near(await viewBox(page), zoomBoxOf('강원'), 0.02), { vb: await viewBox(page), zb: zoomBoxOf('강원') });
        const officeButtons = await page.evaluate(() => [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].filter(g => getComputedStyle(g).display !== 'none').flatMap(g => [...g.querySelectorAll('.beagu-region-map-office')].map(p => ({ role: p.getAttribute('role'), tab: p.getAttribute('tabindex'), aria: p.getAttribute('aria-label'), pressed: p.getAttribute('aria-pressed') }))));
        ok(tag + '강원 office buttons 17 · role/tabindex/aria', officeButtons.length === 17 && officeButtons.every(b => b.role === 'button' && b.tab === '0' && b.aria.endsWith('교육지원청') && b.pressed === 'false'), officeButtons.slice(0, 2));
        const crumb = () => page.locator('#beaguRegionMapBreadcrumb').innerText();
        ok(tag + 'zoom: 경로 줄 보임', await page.locator('#beaguRegionMapBreadcrumb').isVisible() && !(await page.evaluate(() => document.getElementById('beaguRegionMapBreadcrumb').hidden)));
        ok(tag + 'breadcrumb 전국 › 강원특별자치도 › 전체', (await crumb()).replace(/\s+/g, '') === '전국›강원특별자치도›전체', await crumb());
        ok(tag + 'status says 강원특별자치도 전체 · 17곳', (await page.locator('#beaguRegionMapStatus').innerText()).includes('강원특별자치도 전체 · 교육지원청 17곳'));
        ok(tag + 'outline shown as whole-region selection', await page.evaluate(() => { const o = [...document.querySelectorAll('.beagu-region-map-outline')].find(x => getComputedStyle(x.parentElement).display !== 'none'); return !!o && !o.classList.contains('is-muted'); }));
        ok(tag + 'chips zoom: 전체 pressed + 17 offices', await page.locator('#beaguRegionMapChips button').count() === 18 && await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '전체');
        ok(tag + 'back button visible in zoom', await page.locator('#beaguRegionMapBack').isVisible());
        await waitCount(page, '검색 결과 17개');
        ok(tag + 'results list follows map (강원 17)', (await results(page)).count.includes('검색 결과 17개') && (await results(page)).cards === 17, await results(page));
        ok(tag + 'no horizontal overflow (zoom)', await overflow(page) <= 0, await overflow(page));

        // ── C. 지도에서 지원청 클릭(키보드 Enter) → 텍스트 선택·결과 동기화 ──────
        const chuncheon = '강원특별자치도춘천교육지원청';
        await page.evaluate(v => { const p = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].filter(g => getComputedStyle(g).display !== 'none')[0].querySelector(`.beagu-region-map-office[data-map-office="${v}"]`); p.focus(); }, chuncheon);
        ok(tag + 'focus tooltip on office', await page.evaluate(() => { const t = document.getElementById('beaguRegionMapTip'); return !t.hidden && t.textContent.includes('춘천교육지원청') && t.textContent.includes('강원특별자치도'); }));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(350);
        ok(tag + 'Enter on office → officeSelect 춘천', await page.evaluate(() => document.getElementById('officeSelect').value) === chuncheon);
        ok(tag + 'office aria-pressed/selected class', await page.evaluate(v => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); const p = [...g.querySelectorAll('.beagu-region-map-office')].find(x => x.dataset.mapOffice === v); return !!p && p.getAttribute('aria-pressed') === 'true' && p.classList.contains('is-selected'); }, chuncheon));
        ok(tag + 'breadcrumb ends 춘천교육지원청', (await crumb()).replace(/\s+/g, '') === '전국›강원특별자치도›춘천교육지원청', await crumb());
        ok(tag + 'outline muted when an office is selected', await page.evaluate(() => { const o = [...document.querySelectorAll('.beagu-region-map-outline')].find(x => getComputedStyle(x.parentElement).display !== 'none'); return !!o && o.classList.contains('is-muted'); }));
        ok(tag + 'chip 춘천 pressed', await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '춘천');
        ok(tag + 'focus stays on office path after Enter/Space', await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-map-office') === '강원특별자치도춘천교육지원청'));
        await waitCount(page, '검색 결과 1개');
        ok(tag + 'results list follows office (춘천 1)', (await results(page)).count.includes('검색 결과 1개') && (await results(page)).cards === 1, await results(page));
        ok(tag + 'no horizontal overflow (office)', await overflow(page) <= 0, await overflow(page));

        // ── D. 텍스트 드롭다운 → 지도 따라감 (다른 시도로) ─────────────────────
        await page.selectOption('#regionSelect', '부산');
        await page.waitForTimeout(350);
        ok(tag + 'text regionSelect 부산 → map zoom 부산', (await mapState(page)).sido === '부산' && near(await viewBox(page), zoomBoxOf('부산'), 0.02), await mapState(page));
        ok(tag + '부산 office layer visible · 5 offices', await visibleLayer(page, 'office') === '부산' && await page.evaluate(() => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); return g.querySelectorAll('.beagu-region-map-office').length; }) === 5);
        ok(tag + 'breadcrumb switches to 부산광역시 › 전체', (await crumb()).replace(/\s+/g, '') === '전국›부산광역시›전체', await crumb());
        ok(tag + 'no office selected after sido change', await page.locator('#beaguRegionMapSvg g[data-map-sido="부산"] .beagu-region-map-office.is-selected').count() === 0);
        await waitCount(page, '검색 결과 5개');
        ok(tag + 'results 부산 5', (await results(page)).count.includes('검색 결과 5개'));

        // 텍스트 교육지원청 선택 → 지도 하이라이트
        const haeundae = '부산광역시해운대교육지원청';
        await page.selectOption('#officeSelect', haeundae);
        await page.waitForTimeout(350);
        const haeSel = await page.evaluate(v => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); const p = [...g.querySelectorAll('.beagu-region-map-office')].find(x => x.dataset.mapOffice === v); return !!p && p.classList.contains('is-selected') && p.getAttribute('aria-pressed') === 'true'; }, haeundae);
        ok(tag + '해운대 path is-selected · aria-pressed=true', haeSel);
        ok(tag + 'breadcrumb ends 해운대교육지원청', (await crumb()).replace(/\s+/g, '') === '전국›부산광역시›해운대교육지원청', await crumb());
        ok(tag + 'chip 해운대 pressed', await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '해운대');
        await waitCount(page, '검색 결과 1개');
        ok(tag + 'results 해운대 1', (await results(page)).count.includes('검색 결과 1개'));

        // ── E. 브레드크럼 시도 클릭 → 지원청 전체로; 「전국으로 돌아가기」 ────────
        await page.locator('#beaguRegionMapBreadcrumb button', { hasText: '부산광역시' }).click();
        await page.waitForTimeout(300);
        ok(tag + 'breadcrumb sido → office cleared(전체)', await page.evaluate(() => document.getElementById('officeSelect').value) === '' && (await crumb()).replace(/\s+/g, '') === '전국›부산광역시›전체');
        ok(tag + 'breadcrumb sido → 전체 chip pressed', await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '전체');
        await waitCount(page, '검색 결과 5개');

        await page.locator('#beaguRegionMapBack').click();
        await page.waitForTimeout(350);
        ok(tag + 'back → national state & layer', (await mapState(page)).mode === 'national' && await visibleLayer(page, 'national') === 'national' && await visibleLayer(page, 'office') === null);
        ok(tag + 'back → selects cleared', await page.evaluate(() => document.getElementById('regionSelect').value === '' && document.getElementById('officeSelect').value === '' && document.getElementById('officeSelect').disabled === true));
        ok(tag + 'back → viewBox national', near(await viewBox(page), [0, 0, 1000, 1060], 0.02), await viewBox(page));
        ok(tag + 'back → 경로 줄 다시 숨김(전국) · back hidden', (await crumb()).trim() === '' && await page.evaluate(() => { const n = document.getElementById('beaguRegionMapBreadcrumb'); return n.hidden && getComputedStyle(n.parentElement).display === 'none'; }) && await page.locator('#beaguRegionMapBack').isHidden());
        ok(tag + 'back → 머리 보기 알약은 「전국」 그대로', (await page.locator('#beaguRegionMapView').innerText()).trim() === '전국');
        ok(tag + 'back → results cleared', await page.evaluate(() => document.getElementById('resultCount').textContent === '' && document.querySelectorAll('#results .school-card').length === 0));
        ok(tag + 'no horizontal overflow (national again)', await overflow(page) <= 0);

        // ── F. 칩으로 시도·지원청 선택 ─────────────────────────────────────────
        await page.locator('#beaguRegionMapChips button', { hasText: '서울' }).click();
        await page.waitForTimeout(350);
        ok(tag + 'chip 서울 → zoom 서울 · 11 offices', (await mapState(page)).sido === '서울' && await page.evaluate(() => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); return g.querySelectorAll('.beagu-region-map-office').length; }) === 11);
        await page.locator('#beaguRegionMapChips button', { hasText: '중부' }).click();
        await page.waitForTimeout(300);
        ok(tag + 'chip 중부 → officeSelect 중부', await page.evaluate(() => document.getElementById('officeSelect').value) === '서울특별시중부교육지원청' && (await crumb()).includes('중부교육지원청'));
        await waitCount(page, '검색 결과 1개');

        // ── G. 지도에서 시도 선택 → 기본 전체(이미 시도 선택됨) · 초기화 버튼 ──────
        await page.evaluate(() => document.getElementById('beaguRegionReset').click());
        await page.waitForTimeout(400);
        ok(tag + 'reset button → national & selects cleared', (await mapState(page)).mode === 'national' && await page.evaluate(() => document.getElementById('regionSelect').value === '') && (await crumb()).trim() === '' && await page.evaluate(() => document.getElementById('beaguRegionMapBreadcrumb').hidden && getComputedStyle(document.querySelector('.beagu-region-map-toolbar')).display === 'none'));

        // ── H. 재외한국학교 (지도 밖) 안내 ─────────────────────────────────────
        await page.selectOption('#regionSelect', '재외한국학교');
        await page.waitForTimeout(300);
        const ext = await mapState(page);
        ok(tag + '재외한국학교 → external, national map stays', ext.mode === 'national' && ext.external === true && await visibleLayer(page, 'national') === 'national');
        ok(tag + '재외한국학교 status message', (await page.locator('#beaguRegionMapStatus').innerText()).includes('재외한국학교는 지도에 표시하지 않아요'));
        await page.selectOption('#regionSelect', '');
        await page.waitForTimeout(300);
        ok(tag + 'clearing region returns normal national message', (await page.locator('#beaguRegionMapStatus').innerText()).includes('전국 17개 시·도') && (await mapState(page)).external === false);

        // ── I. 접기/펴기 (details) ────────────────────────────────────────────
        await page.locator('#beaguRegionMapSection summary').click();
        ok(tag + 'summary collapses map', await page.evaluate(() => document.getElementById('beaguRegionMapSection').open === false) && await page.locator('#beaguRegionMapStage').isHidden());
        await page.locator('#beaguRegionMapSection summary').click();
        ok(tag + 'summary re-opens map', await page.evaluate(() => document.getElementById('beaguRegionMapSection').open === true) && await page.locator('#beaguRegionMapStage').isVisible());

        // ── J. 키보드 Space 로 시도 선택 ───────────────────────────────────────
        await page.locator('#beaguRegionMapSvg [data-map-sido="제주"]').focus();
        await page.keyboard.press(' ');
        await page.waitForTimeout(350);
        ok(tag + 'Space on 제주 → zoom 제주 · 2 offices', (await mapState(page)).sido === '제주' && await visibleLayer(page, 'office') === '제주' && await page.evaluate(() => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); return g.querySelectorAll('.beagu-region-map-office').length; }) === 2);
        ok(tag + 'focus moved to map container after zone change', await page.evaluate(() => document.activeElement && document.activeElement.id === 'beaguRegionMapSvg' && document.getElementById('beaguRegionMapSvg').getAttribute('aria-label').includes('제주특별자치도 교육지원청 지도')));
        ok(tag + 'no horizontal overflow (end)', await overflow(page) <= 0);

        // ── J2. 인셋: 경북 울릉도·독도 / 인천 서해5도 ─────────────────────────────────
        await page.selectOption('#regionSelect', '경북');
        await page.waitForTimeout(400);
        ok(tag + '경북 인셋 보임 + 라벨 울릉도·독도', await page.locator('#beaguRegionMapSvg [data-map-inset="ulleung"]').isVisible() && (await page.locator('#beaguRegionMapSvg [data-map-inset="ulleung"] .beagu-region-map-inset-label').textContent()) === '울릉도·독도');
        ok(tag + '경북 인셋 섬 3개(울릉도·독도 동도·서도)', await page.evaluate(() => [...document.querySelectorAll('#beaguRegionMapSvg [data-map-inset="ulleung"] [data-map-inset-island]')].map(p => p.dataset.mapInsetIsland).join(',') === '울릉도,독도 동도,독도 서도'));
        const dokRects = await page.evaluate(() => {
          const r = n => { const b = document.querySelector('#beaguRegionMapSvg [data-map-inset="ulleung"] [data-map-inset-island="' + n + '"]').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
          return { 울릉도: r('울릉도'), 서도: r('독도 서도'), 동도: r('독도 동도') };
        });
        const minDokPx = width >= 390 ? 8 : 6;
        ok(tag + '독도 확대: 서도·동도가 화면에서 충분히 큼(폭 ' + minDokPx + 'px 이상)', dokRects.서도.w >= minDokPx && dokRects.동도.w >= minDokPx, dokRects);
        ok(tag + '독도 확대: 두 섬이 뭉치지 않고 떨어져 구분됨', dokRects.동도.l - dokRects.서도.r >= 1.5, dokRects);
        ok(tag + '독도 확대: 울릉도와 화면에서 겹치지 않음', dokRects.서도.l > dokRects.울릉도.r, dokRects);
        ok(tag + '경북 인셋 hit role·tabindex·aria-label', await page.evaluate(() => { const h = document.querySelector('#beaguRegionMapSvg [data-map-inset-hit="ulleung"]'); return !!h && h.getAttribute('role') === 'button' && h.getAttribute('tabindex') === '0' && h.getAttribute('aria-label').includes('울릉도·독도') && h.getAttribute('aria-label').includes('울릉교육지원청') && h.getAttribute('aria-pressed') === 'false'; }));
        ok(tag + '경북 울릉 실제 위치 경로는 오프스크린(탭 순서 밖)', await page.evaluate(() => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); const p = [...g.querySelectorAll('.beagu-region-map-office')].find(x => x.dataset.mapOffice === '경상북도울릉교육지원청'); return !!p && p.classList.contains('is-offscreen') && getComputedStyle(p).display === 'none' && p.getAttribute('tabindex') === '-1'; }));
        if (!mobile) {
          await page.locator('#beaguRegionMapSvg [data-map-inset-hit="ulleung"]').hover();
          await page.waitForTimeout(60);
          const tip = await page.evaluate(() => { const t = document.getElementById('beaguRegionMapTip'); return { hidden: t.hidden, text: t.textContent }; });
          ok(tag + '경북 인셋 호버 툴팁', !tip.hidden && tip.text.includes('울릉도·독도') && tip.text.includes('경상북도'), tip);
          await page.mouse.move(5, 5);
        }
        await page.locator('#beaguRegionMapSvg [data-map-inset-hit="ulleung"]').click();
        await page.waitForTimeout(400);
        ok(tag + '울릉도·독도 인셋 클릭 → officeSelect 울릉', await page.evaluate(() => document.getElementById('officeSelect').value) === '경상북도울릉교육지원청', await page.evaluate(() => document.getElementById('officeSelect').value));
        ok(tag + '경북 인셋 is-selected · aria-pressed=true', await page.evaluate(() => { const g = document.querySelector('#beaguRegionMapSvg [data-map-inset="ulleung"]'); return g.classList.contains('is-selected') && g.querySelector('[data-map-inset-hit]').getAttribute('aria-pressed') === 'true'; }));
        ok(tag + '브레드크럼 › 울릉교육지원청', (await crumb()).replace(/\s+/g, '') === '전국›경상북도›울릉교육지원청', await crumb());
        ok(tag + '칩 울릉 pressed', await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '울릉');
        await waitCount(page, '검색 결과 1개');
        ok(tag + '결과 목록 울릉 1개', (await results(page)).count.includes('검색 결과 1개') && (await results(page)).cards === 1, await results(page));
        ok(tag + 'no horizontal overflow (경북 인셋)', await overflow(page) <= 0, await overflow(page));
        await page.selectOption('#officeSelect', '경상북도포항교육지원청');
        await page.waitForTimeout(300);
        ok(tag + '다른 지원청 선택 시 인셋 해제', await page.evaluate(() => !document.querySelector('#beaguRegionMapSvg [data-map-inset="ulleung"]').classList.contains('is-selected') && document.querySelector('#beaguRegionMapSvg [data-map-inset-hit="ulleung"]').getAttribute('aria-pressed') === 'false'));
        await page.selectOption('#officeSelect', '경상북도울릉교육지원청');
        await page.waitForTimeout(300);
        ok(tag + '드롭다운 울릉 → 인셋 강조', await page.evaluate(() => document.querySelector('#beaguRegionMapSvg [data-map-inset="ulleung"]').classList.contains('is-selected')));
        await page.selectOption('#officeSelect', '');
        await page.waitForTimeout(250);
        await page.locator('#beaguRegionMapSvg [data-map-inset-hit="ulleung"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(400);
        ok(tag + '인셋 키보드 Enter → 울릉 선택', await page.evaluate(() => document.getElementById('officeSelect').value) === '경상북도울릉교육지원청' && await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-map-inset-hit') === 'ulleung'));
        await page.locator('#beaguRegionMapBack').click();
        await page.waitForTimeout(350);
        await page.selectOption('#regionSelect', '경북');
        await page.waitForTimeout(400);
        ok(tag + '전국 갔다 재진입 시 이전 선택(인셋·지원청) 초기화', await page.evaluate(() => document.getElementById('officeSelect').value === '' && !document.querySelector('#beaguRegionMapSvg [data-map-inset="ulleung"]').classList.contains('is-selected') && document.querySelectorAll('#beaguRegionMapSvg [data-map-sido="경북"] .beagu-region-map-office.is-selected').length === 0));

        await page.selectOption('#regionSelect', '인천');
        await page.waitForTimeout(400);
        ok(tag + '인천 인셋 보임 + 라벨 서해5도', await page.locator('#beaguRegionMapSvg [data-map-inset="seohae5"]').isVisible() && (await page.locator('#beaguRegionMapSvg [data-map-inset="seohae5"] .beagu-region-map-inset-label').textContent()) === '서해5도');
        ok(tag + '인천 인셋 섬 3개(백령도·대청도·연평도)', await page.evaluate(() => [...document.querySelectorAll('#beaguRegionMapSvg [data-map-inset="seohae5"] [data-map-inset-island]')].map(p => p.dataset.mapInsetIsland).join(',') === '백령도,대청도,연평도'));
        await page.locator('#beaguRegionMapSvg [data-map-inset-hit="seohae5"]').click();
        await page.waitForTimeout(400);
        ok(tag + '서해5도 인셋 클릭 → officeSelect 남부', await page.evaluate(() => document.getElementById('officeSelect').value) === '인천광역시남부교육지원청');
        ok(tag + '서해5도 인셋 + 본토 남부 동시 강조', await page.evaluate(() => { const g = [...document.querySelectorAll('#beaguRegionMapSvg [data-map-layer="office"]')].find(x => getComputedStyle(x).display !== 'none'); const ins = g.querySelector('[data-map-inset="seohae5"]'); const p = [...g.querySelectorAll('.beagu-region-map-office')].find(x => x.dataset.mapOffice === '인천광역시남부교육지원청'); return !!p && getComputedStyle(p).display !== 'none' && p.classList.contains('is-selected') && p.getAttribute('aria-pressed') === 'true' && ins.classList.contains('is-selected') && ins.querySelector('[data-map-inset-hit]').getAttribute('aria-pressed') === 'true'; }));
        ok(tag + '브레드크럼 › 남부교육지원청', (await crumb()).replace(/\s+/g, '') === '전국›인천광역시›남부교육지원청', await crumb());
        ok(tag + '칩 남부 pressed', await page.locator('#beaguRegionMapChips button[aria-pressed="true"]').innerText() === '남부');
        await waitCount(page, '검색 결과 1개');
        ok(tag + '결과 목록 남부 1개', (await results(page)).count.includes('검색 결과 1개') && (await results(page)).cards === 1);
        ok(tag + 'no horizontal overflow (인천 인셋)', await overflow(page) <= 0, await overflow(page));
        await page.selectOption('#officeSelect', '인천광역시강화교육지원청');
        await page.waitForTimeout(250);
        ok(tag + '강화 선택 시 서해5도 인셋 해제', await page.evaluate(() => !document.querySelector('#beaguRegionMapSvg [data-map-inset="seohae5"]').classList.contains('is-selected')));
        await page.locator('#beaguRegionMapSvg .beagu-region-map-office[data-map-office="인천광역시남부교육지원청"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(350);
        ok(tag + '본토 남부 경로로 선택해도 인셋 함께 강조', await page.evaluate(() => document.getElementById('officeSelect').value === '인천광역시남부교육지원청' && document.querySelector('#beaguRegionMapSvg [data-map-inset="seohae5"]').classList.contains('is-selected')));
        ok(tag + 'no horizontal overflow (인셋 후)', await overflow(page) <= 0, await overflow(page));

        // 터치 높이 (모바일)
        if (mobile) {
          const chipH = await page.evaluate(() => Math.min(...[...document.querySelectorAll('#beaguRegionMapChips button')].map(b => b.getBoundingClientRect().height)));
          ok(tag + 'touch chip min-height >= 36px', chipH >= 36, chipH);
        }
        ok(tag + 'console/page errors = 0', errors.length === 0, errors.slice(0, 4));
      } finally {
        await context.close();
      }
    }

    // ── K. viewBox 확대 애니메이션(모션 허용 환경) ───────────────────────────────
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 1000, reducedMotion: false });
      try {
        await page.locator('#beaguRegionMapSvg [data-map-sido="강원"]').click();
        await page.waitForTimeout(70);
        const mid = await viewBox(page);
        ok('animation: viewBox is transitioning (not yet target at 70ms)', !near(mid, zoomBoxOf('강원'), 1), mid);
        await page.waitForFunction(() => { const vb = document.getElementById('beaguRegionMapSvg').getAttribute('viewBox').trim().split(/\s+/).map(Number); const t = window.BeaguRegionMap.state(); return t.mode === 'zoom' && vb[0] > 300; }, null, { timeout: 3000 });
        await page.waitForTimeout(450);
        ok('animation: viewBox settles on 강원 zoomBox', near(await viewBox(page), zoomBoxOf('강원'), 0.02), await viewBox(page));
        ok('animation: no errors', errors.length === 0, errors.slice(0, 4));
      } finally { await context.close(); }
    }

    console.log('PASS v2.02.42 region-map browser — ' + total + ' browser assertions');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
