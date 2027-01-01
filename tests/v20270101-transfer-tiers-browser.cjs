'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 전보 급지 표시 UI · 3단계 열람 규칙 브라우저 실측.
 *   로컬 정적 서버 없이 context.route 로 worktree 파일을 그대로 서빙하고,
 *   Supabase(beagu-level-api 포함)만 고정 응답으로 바꾼다. 실제 서비스·DB·실사용자 없음.
 *
 *   Lv.0 (비회원) : 전보 급지·승진가산점 모두 잠금 표시만, 데이터 요청 없음
 *   Lv.1          : 전보 급지만 표시(📍 가급지 · 2025 + 전보 규정 →) · 승진가산점은 🔒 LV.2
 *   Lv.2          : 둘 다 표시(승진 확장 🔬27 연구는 승진 행 안에만, 전보 급지는 별도 행)
 *   대상 화면     : 기본카드(search.html · search-lv1.html 검색 결과) · 상세조회(school-report.html 참고정보)
 *                   · 교육지원청 피드(search-lv1.html 지역 검색 결과)
 *   검증          : 390·1440 스크린샷 /workspace/attachments/2027-01-01/tiers · 가로 넘침 0 · 콘솔 오류 0 · 로그아웃 즉시 제거
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('/workspace/tmp/pw/node_modules/playwright');

const root = path.join(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-01/tiers';
const TT = JSON.parse(fs.readFileSync(path.join(root, 'data/transfer-tiers-v1.json'), 'utf8'));
const EXT = JSON.parse(fs.readFileSync(path.join(root, 'data/promotion-designation-extended-v1.json'), 'utf8'));
const TOKEN = 'a'.repeat(64);
const origin = 'http://tiers.invalid';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };

// 부산 2025 별표3 — 서부교육지원청 4교(가·나·다·라). 낙동초는 승진 확장 🔬27 연구도 함께 갖는다(Lv.2 전용 확인용).
const FIXTURE = [
  ['7171048', '낙동초등학교', '가'],
  ['7171045', '괴정초등학교', '나'],
  ['7171044', '감천초등학교', '다'],
  ['7171085', '태종대초등학교', '라'],
].map(([id, name, tier], i) => ({
  school_id: id, school_name: name, name, sido: '부산', sido_standard: '부산', region: '부산',
  support_office: '부산광역시서부교육지원청', office: '부산광역시서부교육지원청',
  address: '부산광역시 사하구 검증로 ' + (i + 1), establishment: '공립', status: '운영',
  visitors: 10 + i, growth: 0, housing_price_won: 123000000, student_count: 300 + i,
  teacher_total: 20, male_teacher_ratio: 10 + i, second_grade_teacher_ratio: 20 + i,
  _tier: tier,
}));
const byId = Object.fromEntries(FIXTURE.map((f) => [f.school_id, f]));

const fakeSupabaseJs = `window.supabase={createClient:()=>{
 const rows=${JSON.stringify(FIXTURE)};
 function builder(table){
  const st={filters:[],range:null,single:false,count:false};
  const p={};
  const tableRows=()=>{if(table!=='schools')return [];let r=rows.slice();for(const f of st.filters){if(f.k==='eq')r=r.filter(x=>String(x[f.c]??'')===String(f.v));else if(f.k==='ilike'){const raw=String(f.v).replace(/%/g,'').replace(/\\\\/g,'').toLowerCase();r=r.filter(x=>String(x[f.c]??'').toLowerCase().includes(raw));}else if(f.k==='in')r=r.filter(x=>f.v.map(String).includes(String(x[f.c])));}return r;};
  for(const m of ['select','order','limit','gte','lte','not','or','neq','is','match','filter','contains'])p[m]=()=>p;
  p.eq=(c,v)=>{st.filters.push({k:'eq',c,v});return p;};
  p.ilike=(c,v)=>{st.filters.push({k:'ilike',c,v});return p;};
  p.in=(c,v)=>{st.filters.push({k:'in',c,v});return p;};
  p.range=(a,b)=>{st.range=[a,b];return p;};
  p.maybeSingle=()=>{const r=tableRows();return Promise.resolve({data:r[0]||null,error:null});};
  p.single=()=>p.maybeSingle();
  p.then=(res,rej)=>{let r=tableRows();const total=r.length;if(st.range)r=r.slice(st.range[0],st.range[1]+1);return Promise.resolve({data:r,count:total,error:null}).then(res,rej);};
  return p;
 }
 const api={from:builder,rpc:()=>Promise.resolve({data:null,error:null}),channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel(){},auth:{getSession:()=>Promise.resolve({data:{session:null}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}}};
 return api;
}};`;

function serveStatic(urlPath) {
  const clean = decodeURIComponent(urlPath).replace(/^\/+/, '');
  if (!clean || clean.includes('..')) return null;
  const file = path.join(root, clean);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return null;
  return { body: fs.readFileSync(file), mime: MIME[path.extname(file)] || 'application/octet-stream' };
}

async function run(browser, width) {
  const results = { bad: [] };
  for (const tier of [0, 1, 2]) {
    const context = await browser.newContext({ viewport: { width, height: width <= 500 ? 844 : 900 }, ...(width <= 500 ? { hasTouch: true, isMobile: true } : {}) });
    await context.addInitScript(({ origin, tier, token }) => {
      if (location.origin !== origin) return;
      try {
        if (tier) localStorage.setItem('beagu-level-session-v1', token);
        localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' }));
        localStorage.setItem('beagu-visitor-v1', '11111111-1111-4111-8111-111111111111');
      } catch (_) {}
    }, { origin, tier, token: TOKEN });
    const apiLog = [];
    const consoleErrors = [];
    await context.route('**/*', async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ contentType: 'application/javascript', body: fakeSupabaseJs });
      if (u.hostname.endsWith('.supabase.co')) {
        const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' };
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (u.pathname.endsWith('/beagu-level-api') && req.method() === 'POST') {
          const body = req.postDataJSON() || {};
          const action = String(body.action || '');
          const token = req.headers()['x-beagu-session'] || '';
          apiLog.push({ action, tier, token: !!token, body });
          const json = (status, data) => route.fulfill({ status, headers: cors, body: JSON.stringify(data) });
          const authed = token === TOKEN;
          if (action === 'verify') {
            if (!authed) return json(401, { error: 'AUTH_REQUIRED' });
            return json(200, { level: tier, provisional: false, expires_at: '2099-01-01T00:00:00Z', ok: true });
          }
          if (action === 'transfer_tiers') {
            // 패치 초안 beagu-level-api v133: access_level < 1 → 403.
            if (!authed || tier < 1) return json(!authed ? 401 : 403, { error: 'ACCESS_DENIED' });
            return json(200, { schools: TT.schools, regulations: TT.regulations, coverage: TT.coverage, count: TT.count, years: TT.years });
          }
          if (action === 'promotion_extended') {
            // 패치 초안 beagu-level-api v133: access_level < 2 → 403.
            if (!authed || tier < 2) return json(!authed ? 401 : 403, { error: 'ACCESS_DENIED' });
            return json(200, { schools: EXT.schools, count: EXT.count, badgeLegend: EXT.badgeLegend });
          }
          if (action === 'ranked_schools') {
            if (!authed || tier < 1) return json(authed ? 403 : 401, { error: 'ACCESS_DENIED' });
            const sort = String(body.sort || 'school_name'), direction = String(body.direction || 'asc'), page = Number(body.page || 0);
            const rows = FIXTURE.map((f) => ({ ...f, ...(tier === 2 ? { housing_price_won: 123000000 } : {}) }));
            return json(200, { scope: body.scope || 'region', sort, direction, page, total: rows.length, valid: rows.length, schools: rows.slice(page * 20, page * 20 + 20) });
          }
          if (action === 'percentiles') {
            if (!authed || tier < 1) return json(authed ? 403 : 401, { error: 'ACCESS_DENIED' });
            const ids = Array.isArray(body.schoolIds) ? body.schoolIds.map(String) : [];
            const remote = tier >= 2 ? Object.fromEntries(ids.filter((id) => false).map((id) => [id, '벽지'])) : {};
            const base = { values: Object.fromEntries(ids.map((id) => [id, { 2023: 50, 2024: 55, 2025: 60, 2026: 65 }])), remoteSchoolDesignations2026: remote };
            if (tier >= 2) return json(200, { ...base, housingPricesStatus: 'OK', housingPrices: Object.fromEntries(ids.map((id) => [id, 123000000])), septemberParticipationStatus: 'OK', septemberParticipationRate2023: Object.fromEntries(ids.map((id) => [id, 55.5])) });
            return json(200, base);
          }
          if (action === 'offices') return json(200, { offices: ['부산광역시서부교육지원청'] });
          if (action === 'school') {
            if (!authed) return json(401, { error: 'AUTH_REQUIRED' });
            const id = String(body.schoolId || ''), scope = String(body.scope || 'full');
            return json(200, { school_id: id, level: tier, scope, ...(scope !== 'latest' ? { rows: [], schoolQuestionModes: [], schoolQuestionSelections: [], participationYears: [], historyStatus: 'OK', historyErrors: {} } : {}), ...(scope !== 'history' ? { edited2026: true, editedPercentile: 72.5, schoolQuestionResults2026: [], schoolGeography2026: null } : {}) });
          }
          if (action === 'survey_comparisons') return json(200, { year: body.year, region: body.region, items: {} });
          if (action === 'school_like_state') return json(200, { canLike: false, schools: (body.schoolIds || []).map((id) => ({ school_id: id, likes: 0, liked: false })) });
          if (action === 'school_subscription_list') return json(authed ? 200 : 401, authed ? { ok: true, schools: [] } : { error: 'AUTH_REQUIRED' });
          if (action === 'points_summary') return json(authed ? 200 : 401, authed ? { ok: true, level: tier, effective_level: tier, total_points: 100, earned_points: 100, exp_points: 100, personal_code: 'K7M9Q2X4T8', ledger: [], referral_code: null } : { error: 'AUTH_REQUIRED' });
          if (action === 'store_summary') return json(200, { ok: true, total_points: 0, earned_points: 0, level: tier, equipped_item_id: null, equipped_bolly_skin: 'bolly_base', items: [] });
          if (action === 'daily_attendance') return json(200, { ok: true, awarded: false, outcome: 'already_attended', day: '2027-01-01', delta: 0, points_per_day: 5, exp: 0 });
          if (action === 'public_feed_card_decos') return json(200, { ok: true, decos: [] });
          if (action === 'vice_principals_2026') return json(200, { schools: {} });
          if (action === 'logout') return json(200, { ok: true });
          return json(200, {});
        }
        return route.fulfill({ status: 200, headers: cors, body: '{}' });
      }
      if (u.origin !== origin) {
        // 외부 CDN·폰트·분석 요청은 빈 응답으로 조용히 막는다(네트워크 오류 문구가 콘솔에 남지 않게).
        const rt = req.resourceType();
        if (rt === 'script') return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        if (rt === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
        if (rt === 'image') return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') });
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      const f = serveStatic(u.pathname);
      if (!f) {
        const rt = req.resourceType();
        if (rt === 'script') return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        if (rt === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
        if (rt === 'image') return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') });
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({ status: 200, contentType: f.mime, body: f.body });
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => { pageErrors.push(String(e)); consoleErrors.push('pageerror: ' + String(e)); });
    // 브라우저가 자동으로 찍는 네트워크 안내(고정 401/403 게이트 응답 등)는 스크립트 오류가 아니므로 JS 오류만 센다.
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) { pageErrors.push(m.text()); consoleErrors.push('console: ' + m.text()); } });

    const check = (name, cond, extra) => { if (!cond) results.bad.push(`[w${width} Lv.${tier}] ${name} :: ${JSON.stringify(extra).slice(0, 400)}`); };
    const overflow = () => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));

    // ── ① 기본카드: 검색 결과 (가급지 낙동초 · 라급지 태종대초 포함 4교) ────────────────────────
    await page.goto(`${origin}/${tier === 0 ? 'search.html' : 'search-lv1.html'}?q=${encodeURIComponent('초등학교')}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length >= 4, null, { timeout: 20000 });
    if (tier >= 1) await page.waitForFunction(() => document.querySelectorAll('.beagu-transfer-tier-tag').length >= 2, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    const cards = await page.evaluate(() => [...document.querySelectorAll('#results .school-card')].map((c) => {
      const promo = c.querySelector('.beagu-promotion-meta');
      const tr = c.querySelector('.beagu-transfer-tier-meta');
      return {
        id: c.dataset.schoolId, level: c.dataset.accessLevel, text: c.textContent,
        transferRow: tr ? 1 : 0, transferRowText: tr ? tr.textContent : '', transferLabel: tr ? tr.querySelector('.glory-fact-label')?.textContent : '',
        transferTags: [...c.querySelectorAll('.beagu-transfer-tier-tag')].map((t) => ({ text: t.textContent, badge: t.dataset.beaguTransferTierBadge, title: t.title })),
        transferLinks: [...c.querySelectorAll('.beagu-transfer-tier-regulation')].map((a) => ({ text: a.textContent, href: a.href, rel: a.rel, target: a.target })),
        promoText: promo ? promo.textContent : '', promoExt: [...c.querySelectorAll('.beagu-promotion-extended-tag')].map((t) => t.dataset.beaguPromotionExtended),
        promoLock: promo ? [...promo.querySelectorAll('.glory-context-value')].map((v) => v.textContent) : [],
        remoteTags: [...c.querySelectorAll('[data-beagu-remote-designation]')].map((t) => t.textContent),
        pins: (c.textContent.match(/📍/g) || []).length,
      };
    }));
    const cardOf = (id) => cards.find((c) => c.id === id) || {};
    const URL_BUSAN = TT.regulations['부산'].transfer.url;
    if (tier === 0) {
      check('Lv.0 기본카드: 전보 급지 행 없음', cards.length === 4 && cards.every((c) => c.transferRow === 0 && c.pins === 0 && !c.text.includes('전보 급지')), cards.map((c) => [c.id, c.transferRow, c.pins]));
      check('Lv.0 기본카드: 승진 가산점·확장 배지 없음 · 🔒 LV.2 잠금만', cards.every((c) => c.promoExt.length === 0 && c.remoteTags.length === 0 && c.promoLock.includes('🔒 LV.2') && !/🔬|🎓|📍|급지/.test(c.text)), cards.map((c) => [c.id, c.promoLock, c.promoExt]));
    } else {
      const expected = { '7171048': '📍 가급지 · 2025', '7171045': '📍 나급지 · 2025', '7171044': '📍 다급지 · 2025', '7171085': '📍 라급지 · 2025' };
      for (const [id, label] of Object.entries(expected)) {
        const c = cardOf(id);
        check(`Lv.${tier} 기본카드 ${id}: 별도 「전보 급지」 행 + ${label}`, c.transferRow === 1 && c.transferLabel === '전보 급지' && c.transferTags.length === 1 && c.transferTags[0].text === label && c.transferTags[0].badge === label.replace('📍 ', '').replace('급지 · 2025', '') + '|2025', c);
        check(`Lv.${tier} 기본카드 ${id}: 툴팁에 학년도 기준·2027 현행 값 아님·별개 제도`, /2025학년도 기준이며 2027학년도 현행 값이 아님/.test(c.transferTags[0]?.title || '') && /도서·벽지·승진가산점과 별개의 전보 제도/.test(c.transferTags[0]?.title || '') && /제7조·별표3/.test(c.transferTags[0]?.title || ''), c.transferTags[0]?.title);
        check(`Lv.${tier} 기본카드 ${id}: 「전보 규정 →」 실제 URL 링크`, c.transferLinks.length === 1 && c.transferLinks[0].text === '전보 규정 →' && c.transferLinks[0].href === URL_BUSAN && c.transferLinks[0].target === '_blank', c.transferLinks);
        check(`Lv.${tier} 기본카드 ${id}: 승진 행과 분리 (승진 행 안에 📍·급지 없음)`, !/📍|급지/.test(c.promoText), c.promoText);
      }
      if (tier === 1) {
        check('Lv.1 기본카드: 승진 가산점은 🔒 LV.2 잠금만 · 🔬 확장 배지 0', cards.every((c) => c.promoExt.length === 0 && c.remoteTags.length === 0 && c.promoLock.includes('🔒 LV.2') && !/🔬|🎓/.test(c.text)), cards.map((c) => [c.id, c.promoLock, c.promoExt]));
        check('Lv.1: promotion_extended 요청 자체를 하지 않음', !apiLog.some((a) => a.action === 'promotion_extended'), apiLog.map((a) => a.action));
      } else {
        check('Lv.2 기본카드: 낙동초 승진 확장 🔬27 연구 표시 · 잠금 없음', JSON.stringify(cardOf('7171048').promoExt) === JSON.stringify(['🔬27 연구']) && !cardOf('7171048').promoLock.includes('🔒 LV.2'), cardOf('7171048'));
        check('Lv.2 기본카드: 다른 학교는 승진 확장 배지 없음(해당 없음/자료 미확인)', ['7171045', '7171044', '7171085'].every((id) => cardOf(id).promoExt.length === 0 && !cardOf(id).promoLock.includes('🔒 LV.2')));
        check('Lv.2: transfer_tiers·promotion_extended 모두 세션 토큰으로 요청', apiLog.some((a) => a.action === 'transfer_tiers' && a.token) && apiLog.some((a) => a.action === 'promotion_extended' && a.token));
        check('Lv.2 기본카드: 승진 행에 전보 배지 섞이지 않음', !/📍|급지/.test(cardOf('7171048').promoText) && cardOf('7171048').promoExt.includes('🔬27 연구'), cardOf('7171048').promoText);
      }
    }
    check('기본카드 가로 넘침 0', (await overflow()) <= 0, await overflow());
    // 서버 게이트 실측(모의): 권한보다 낮은 요청은 패치 초안대로 403
    const gate = await page.evaluate(async ({ origin, token, tier }) => {
      const call = async (action, withToken) => {
        const r = await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(withToken ? { 'X-Beagu-Session': token } : {}) }, body: JSON.stringify({ action }) });
        return r.status;
      };
      return { transferNoToken: await call('transfer_tiers', false), transferWithToken: await call('transfer_tiers', true), promotionWithToken: await call('promotion_extended', true), tier };
    }, { origin, token: TOKEN, tier });
    check('서버 게이트: 토큰 없으면 transfer_tiers 401 · Lv.0 은 403 · Lv.1 promotion_extended 403 · Lv.2 만 200', gate.transferNoToken === 401 && gate.transferWithToken === (tier >= 1 ? 200 : 403) && gate.promotionWithToken === (tier >= 2 ? 200 : 403), gate);
    await page.locator('#results .school-card .beagu-promotion-meta').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `basic-lv${tier}-${width}.png`), fullPage: false });

    // 로그아웃 즉시 DOM 제거 (Lv.1·Lv.2)
    if (tier >= 1) {
      const removed = await page.evaluate(({ token }) => {
        localStorage.removeItem('beagu-level-session-v1');
        window.dispatchEvent(new CustomEvent('beagu:participation-logged-out'));
        window.BeaguTransferTier?.clear?.();
        window.BeaguPromotionExtended?.clear?.();
        return { transfer: document.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]').length, ext: document.querySelectorAll('.beagu-promotion-extended-tag').length };
      }, { token: TOKEN });
      check('로그아웃 즉시 전보·승진 배지 DOM 제거', removed.transfer === 0 && removed.ext === 0, removed);
    }

    // ── ② 상세조회: school-report.html 참고정보 (가급지 낙동초 · 라급지 태종대초) ───────────────────
    for (const [sid, name, tierLabel] of [['7171048', '낙동초등학교', '가'], ['7171085', '태종대초등학교', '라']]) {
      await page.goto(`${origin}/school-report.html?school_id=${sid}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelectorAll('#reportReferenceFacts .report-reference-item').length >= 4, null, { timeout: 20000 });
      if (tier >= 1) await page.waitForFunction((label) => [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')].some((r) => r.querySelector('.report-reference-label')?.textContent === '전보 급지' && r.querySelector('.report-reference-value')?.textContent === label), `📍 ${tierLabel}급지 · 2025`, { timeout: 15000 });
      if (tier === 2) await page.waitForFunction((id) => { const rows = [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')]; const promo = rows.find((r) => r.querySelector('.report-reference-label')?.textContent === '승진 가산점 참고'); return id !== '7171048' || (promo && /🔬27 연구/.test(promo.querySelector('.report-reference-value')?.textContent || '')); }, sid, { timeout: 15000 });
      await page.waitForTimeout(400);
      const facts = await page.evaluate(() => [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')].map((r) => ({
        label: r.querySelector('.report-reference-label')?.textContent, value: r.querySelector('.report-reference-value')?.textContent,
        note: r.querySelector('.report-reference-caption')?.textContent || '', title: r.querySelector('.report-reference-value')?.title || '',
        link: r.querySelector('.report-reference-link') ? { text: r.querySelector('.report-reference-link').textContent, href: r.querySelector('.report-reference-link').href } : null,
      })));
      const f = Object.fromEntries(facts.map((x) => [x.label, x]));
      const sectionText = await page.locator('#reportReferenceFacts').textContent();
      if (tier === 0) {
        check(`Lv.0 상세 ${name}: 전보 급지 🔒 LV.1 · 승진 가산점 참고 🔒 LV.2 · 링크 0`, f['전보 급지']?.value === '🔒 LV.1' && f['승진 가산점 참고']?.value === '🔒 LV.2' && !f['전보 급지']?.link && !f['승진 가산점 참고']?.link && !/📍|🔬|🎓|급지 ·|규정 →/.test(sectionText), facts);
        check(`Lv.0 상세 ${name}: 0904 참여율·공시가격도 🔒 LV.2`, f['0904 참여율']?.value === '🔒 LV.2' && f['행정동 공시가격']?.value === '🔒 LV.2', facts);
      } else if (tier === 1) {
        check(`Lv.1 상세 ${name}: 전보 급지 = 📍 ${tierLabel}급지 · 2025 + 안내 + 전보 규정 링크`, f['전보 급지']?.value === `📍 ${tierLabel}급지 · 2025` && f['전보 급지']?.note === '2025학년도 기준 · 2027 현행 값 아님 · 승진가산점과 별개' && f['전보 급지']?.link?.text === '전보 규정 →' && f['전보 급지']?.link?.href === URL_BUSAN, f['전보 급지']);
        check(`Lv.1 상세 ${name}: 승진 가산점 참고·참여율·공시가격은 🔒 LV.2 · 링크 0 · 🔬 0`, f['승진 가산점 참고']?.value === '🔒 LV.2' && f['0904 참여율']?.value === '🔒 LV.2' && f['행정동 공시가격']?.value === '🔒 LV.2' && !f['승진 가산점 참고']?.link && !/🔬|🎓/.test(sectionText), facts);
      } else {
        check(`Lv.2 상세 ${name}: 전보 급지 값·링크`, f['전보 급지']?.value === `📍 ${tierLabel}급지 · 2025` && f['전보 급지']?.link?.href === URL_BUSAN, f['전보 급지']);
        if (sid === '7171048') check('Lv.2 상세 낙동초: 승진 가산점 참고에 🔬27 연구 · 전보와 별개 항목', /🔬27 연구/.test(f['승진 가산점 참고']?.value || '') && !/📍|급지/.test(f['승진 가산점 참고']?.value || '') && !f['승진 가산점 참고']?.link, f['승진 가산점 참고']);
        else check('Lv.2 상세 태종대초: 승진 확장 배지 없음 · 잠금 없음', f['승진 가산점 참고']?.value && !f['승진 가산점 참고'].value.includes('🔒') && !/🔬|🎓/.test(f['승진 가산점 참고'].value), f['승진 가산점 참고']);
        check('Lv.2 상세: 공시가격·참여율 실값(잠금 아님)', f['행정동 공시가격']?.value !== '🔒 LV.2' && f['0904 참여율']?.value !== '🔒 LV.2', facts);
      }
      check(`상세 ${name} 가로 넘침 0`, (await overflow()) <= 0, await overflow());
      await page.locator('#reportReferenceFacts').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `detail-lv${tier}-${width}${sid === '7171085' ? '-ra' : ''}.png`), fullPage: false });
    }

    // ── ③ 교육지원청 피드: 지역 검색 결과 (서부교육지원청 4교) ─────────────────────────────────────
    await page.goto(`${origin}/${tier === 0 ? 'search.html' : 'search-lv1.html'}`, { waitUntil: 'domcontentloaded' });
    if (tier >= 1) await page.waitForFunction(() => window.BeaguTransferTier || document.querySelector('#regionTab'), null, { timeout: 15000 });
    // 최신 지역 화면은 지역 피드가 먼저 뜨고, 옛 지역 선택 패널은 「지역 피드 설정 → 옛 지역 찾기」로 연다.
    const panelReady = await page.evaluate(() => {
      const tab = document.getElementById('regionTab');
      if (tab && tab.offsetParent !== null) { if (tab.getAttribute('aria-selected') !== 'true') tab.click(); return true; }
      const settings = document.querySelector('.region-feed-settings');
      if (settings && !settings.open) settings.querySelector('summary')?.click();
      const legacy = document.querySelector('[data-region-legacy]');
      if (legacy) { legacy.click(); return true; }
      return false;
    });
    if (!panelReady) {
      await page.waitForFunction(() => { const t = document.getElementById('regionTab'); return t && t.offsetParent !== null; }, null, { timeout: 15000 }).catch(() => {});
    }
    await page.selectOption('#regionSelect', '부산');
    await page.waitForFunction(() => { const s = document.getElementById('officeSelect'); return s && !s.disabled && [...s.options].some((o) => /서부/.test(o.textContent || o.value)); }, null, { timeout: 15000 });
    await page.evaluate(() => { const s = document.getElementById('officeSelect'); const o = [...s.options].find((o) => /서부/.test(o.textContent || o.value)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length >= 4, null, { timeout: 20000 });
    if (tier >= 1) await page.waitForFunction(() => document.querySelectorAll('.beagu-transfer-tier-tag').length >= 2, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    const feed = await page.evaluate(() => [...document.querySelectorAll('#results .school-card')].map((c) => ({
      id: c.dataset.schoolId, level: c.dataset.accessLevel, transfer: [...c.querySelectorAll('.beagu-transfer-tier-tag')].map((t) => t.textContent),
      links: [...c.querySelectorAll('.beagu-transfer-tier-regulation')].map((a) => a.href), ext: [...c.querySelectorAll('.beagu-promotion-extended-tag')].map((t) => t.dataset.beaguPromotionExtended),
      lock: [...c.querySelectorAll('.beagu-promotion-meta .glory-context-value')].map((v) => v.textContent), pins: (c.textContent.match(/📍/g) || []).length,
    })));
    if (tier === 0) check('Lv.0 교육지원청 피드: 전보·승진 배지 0 · 🔒 LV.2 잠금', feed.length === 4 && feed.every((c) => c.transfer.length === 0 && c.pins === 0 && c.ext.length === 0 && c.lock.includes('🔒 LV.2')), feed);
    else {
      check(`Lv.${tier} 교육지원청 피드: 4교 전보 급지 배지 표시`, feed.length === 4 && feed.every((c) => c.transfer.length === 1 && /^📍 [가나다라]급지 · 2025$/.test(c.transfer[0]) && c.links[0] === URL_BUSAN), feed);
      if (tier === 1) check('Lv.1 교육지원청 피드: 승진 확장 배지 0 · 잠금 유지', feed.every((c) => c.ext.length === 0 && c.lock.includes('🔒 LV.2')), feed);
      else check('Lv.2 교육지원청 피드: 낙동초 승진 확장 🔬27 연구만 표시', JSON.stringify(feed.find((c) => c.id === '7171048')?.ext) === JSON.stringify(['🔬27 연구']) && feed.filter((c) => c.id !== '7171048').every((c) => c.ext.length === 0), feed);
    }
    check('교육지원청 피드 가로 넘침 0', (await overflow()) <= 0, await overflow());
    await page.locator('#results .school-card .beagu-promotion-meta').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `office-feed-lv${tier}-${width}.png`), fullPage: false });

    check('콘솔 오류 0 (pageerror·console.error)', consoleErrors.length === 0, consoleErrors.slice(0, 6));
    await context.close();
  }
  return results.bad;
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  const bad = [];
  try {
    for (const width of [390, 1440]) bad.push(...await run(browser, width));
  } finally { await browser.close(); }
  if (bad.length) { console.error('FAIL ' + bad.length + '\n' + bad.join('\n')); process.exit(1); }
  console.log('PASS v20270101 transfer tiers browser — 3단계(0/1/2) × 390·1440 × 기본카드·상세·교육지원청 피드 · 스크린샷 ' + SHOTS);
})().catch((e) => { console.error(e); process.exit(1); });
