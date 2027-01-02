'use strict';
/*
 * v2.02.45b 로컬 후보(2027-01-01) — 전보 급지 표시 UI · 3단계 열람 규칙 · 7가지 UI 수정 브라우저 실측.
 *   로컬 정적 서버 없이 context.route 로 worktree 파일을 그대로 서빙하고,
 *   Supabase(beagu-level-api 포함)만 고정 응답으로 바꾼다. 실제 서비스·DB·실사용자 없음.
 *
 *   Lv.0 (비회원) : 전보 급지·승진가산점 모두 잠금 표시만, 데이터 요청 없음
 *   Lv.1          : 전보 급지만 표시(📍 가급지 · 2027 버튼) · 승진가산점은 🔒 LV.2
 *   Lv.2          : 둘 다 표시(승진 확장 🔬27 연구는 승진 행 안에만, 전보 급지는 별도 행)
 *   대상 화면     : 기본카드(search.html · search-lv1.html 검색 결과) · 상세조회(school-report.html 참고정보)
 *                   · 교육지원청 피드(search-lv1.html 지역 검색 결과)
 *   v2.02.45b 7가지 수정 단언:
 *     ① 행정동 공시가격 바로 아래(하단)에 전보 급지·승진 가산점 배치(좌표 실측)
 *     ② 🔬/🎓 확정 배지가 있으면 「해당 없음」 숨김(배지·법정 지정 없는 학교만 해당 없음)
 *     ③ 「개인별 … 확인하세요」 문구 삭제  ④ 「전보 규정 →」 인라인 링크 삭제
 *     ⑤ 급지 상자 <button> → 팝오버(시도·기준학년도·등급명·현행 값 아님·별개 제도·규정 title·max_years_by_tier·URL)
 *        Esc · 바깥 클릭 · 닫기 버튼으로 닫힘, 로그아웃 시 닫고 DOM 제거
 *     ⑥ 「2026년 기준」 텍스트 삭제  ⑦ 최하단 공통 안내문
 *   검증          : 390·1440 스크린샷 /workspace/attachments/2027-01-01/tiers-v2 · 가로 넘침 0 · 콘솔 오류 0
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('/workspace/tmp/pw/node_modules/playwright');

const root = path.join(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-01/tiers-v2';
const TT = JSON.parse(fs.readFileSync(path.join(root, 'data/transfer-tiers-v1.json'), 'utf8'));
const EXT = JSON.parse(fs.readFileSync(path.join(root, 'data/promotion-designation-extended-v1.json'), 'utf8'));
// v2.02.45b(추가 예방): 감천초(7171044)만 대량 후보 모양(관외 먼저·관내 나중 + tier_text + scope_label)으로 바꿔 실측한다.
const TT_API = JSON.parse(JSON.stringify(TT));
{
  const orig = TT_API.schools['7171044'].entries[0];
  TT_API.schools['7171044'].entries = [
    { ...orig, tier: '관외', tier_text: '관외구역', scope: 'province', scope_label: '관외 전보용' },
    { ...orig, tier: '다', tier_text: '다급지', scope: 'local', scope_label: '관내 전보용' },
  ];
}
const TOKEN = 'a'.repeat(64);
const origin = 'http://tiers.invalid';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const NOTICE = '내용이 잘못되었을 수도 있으니 정확한 내용은 해당 교육청에서 확인하세요.';

// 부산 2027 별표3 — 서부교육지원청 4교(가·나·다·라). 낙동초는 승진 확장 🔬27 연구도 함께 갖는다(Lv.2 전용 확인용).
const FIXTURE = [
  ['7171048', '낙동초등학교', '가'],
  ['7171045', '괴정초등학교', '나'],
  ['7171044', '감천초등학교', '다'],
  ['7171085', '태종대초등학교', '라'],
  // v2.02.45c: 전보 급지 자료가 없는 학교(서울 사립 경기초 7031110과 같은 경우) — 「확인된 자료 없음」 행 실측용.
  ['7171099', '가상초등학교', null],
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
  const tableRows=()=>{if(table!=='schools')return [];let r=rows.slice();for(const f of st.filters){if(f.k==='eq')r=r.filter(x=>String(x[f.c]??'')===String(f.v));else if(f.k==='ilike'){const raw=String(f.v).replace(/%/g,'').replace(/\\\\\\\\/g,'').toLowerCase();r=r.filter(x=>String(x[f.c]??'').toLowerCase().includes(raw));}else if(f.k==='in')r=r.filter(x=>f.v.map(String).includes(String(x[f.c])));}return r;};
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
            return json(200, { schools: TT_API.schools, regulations: TT.regulations, coverage: TT.coverage, count: TT.count, years: TT.years });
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
    const popoverCount = () => page.locator('.beagu-transfer-popover').count();
    // 로그아웃 직후 뒤따르는 리디렉션이 다음 page.goto 와 겹치지 않게 한 번 더 기다린다.
    const goto=async(url)=>{await page.waitForLoadState('domcontentloaded').catch(()=>{});for(let i=0;i<3;i++){try{await page.goto(url,{waitUntil:'domcontentloaded'});return;}catch(e){if(i===2)throw e;await page.waitForTimeout(500);}}};
    const URL_BUSAN = TT.regulations['부산'].transfer.url;
    const REG_TITLE = TT.regulations['부산'].transfer.title;
    const REG_YEARS = '급지별 최대 근무연한: 가 4년 · 나 4년 · 다 3년 · 라 3년';

    // ── ① 기본카드: 검색 결과 (가급지 낙동초 · 라급지 태종대초 포함 4교) ────────────────────────
    await goto(`${origin}/${tier === 0 ? 'search.html' : 'search-lv1.html'}?q=${encodeURIComponent('초등학교')}`);
    await page.waitForFunction(() => document.querySelectorAll('#results .school-card').length >= 4, null, { timeout: 20000 });
    if (tier >= 1) await page.waitForFunction(() => document.querySelectorAll('.beagu-transfer-tier-tag').length >= 2, null, { timeout: 15000 });
    await page.waitForTimeout(800);
    const cards = await page.evaluate(() => {
      const visible = (n) => n && !n.hidden && getComputedStyle(n).display !== 'none' && n.getClientRects().length > 0;
      const rect = (n) => { if (!n) return null; const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      return [...document.querySelectorAll('#results .school-card')].map((c) => {
        const promo = c.querySelector('.beagu-promotion-meta');
        const tr = c.querySelector('.beagu-transfer-tier-meta');
        const price = c.querySelector('[data-fact-key="housing_price_won"],.glory-price-locked');
        const ph = promo ? promo.querySelector('.glory-context-value') : null;
        const note = promo ? promo.querySelector('.glory-context-note') : null;
        const notice = c.querySelector('.beagu-card-common-notice');
        const tagBtn = tr ? tr.querySelector('.beagu-transfer-tier-tag') : null;
        return {
          id: c.dataset.schoolId, level: c.dataset.accessLevel, text: c.textContent,
          transferRow: tr ? 1 : 0, transferRowText: tr ? tr.textContent : '', transferLabel: tr ? tr.querySelector('.glory-fact-label')?.textContent : '',
          transferEmpty: tr ? tr.dataset.beaguTransferTierEmpty === '1' : false,
          transferEmptyText: tr ? (tr.querySelector('.beagu-transfer-tier-empty')?.textContent || '') : '',
          transferEmptyTitle: tr ? (tr.querySelector('.beagu-transfer-tier-empty')?.title || '') : '',
          transferEmptyTag: tr ? (tr.querySelector('.beagu-transfer-tier-empty')?.tagName || '') : '',
          transferTags: [...c.querySelectorAll('.beagu-transfer-tier-tag')].map((t) => ({ text: t.textContent, badge: t.dataset.beaguTransferTierBadge, title: t.title, tag: t.tagName, haspopup: t.getAttribute('aria-haspopup'), expanded: t.getAttribute('aria-expanded'), school: t.dataset.beaguTransferTierSchool })),
          transferLinks: [...c.querySelectorAll('.beagu-transfer-tier-regulation')].map((a) => ({ text: a.textContent, href: a.href })),
          promoText: promo ? promo.textContent : '',
          promoExt: [...c.querySelectorAll('.beagu-promotion-extended-tag')].map((t) => t.dataset.beaguPromotionExtended),
          promoLock: promo ? [...promo.querySelectorAll('.glory-context-value')].map((v) => v.textContent) : [],
          promoPlaceholder: ph ? { text: ph.textContent, visible: visible(ph), hidden: !!ph.hidden } : null,
          promoNote: note ? note.textContent : '',
          remoteTags: [...c.querySelectorAll('[data-beagu-remote-designation]')].map((t) => t.textContent),
          pins: (c.textContent.match(/📍/g) || []).length,
          prices: rect(price), transferRect: rect(tr), promoRect: rect(promo),
          notice: notice ? { text: notice.textContent, last: c.lastElementChild === notice, fontSize: parseFloat(getComputedStyle(notice).fontSize), visible: visible(notice) } : null,
          has2026: /2026년 기준|2026 기준/.test(c.textContent),
          hasPersonal: /개인별/.test(c.textContent),
          tagBtn: tagBtn ? tagBtn.tagName : '',
        };
      });
    });
    const cardOf = (id) => cards.find((c) => c.id === id) || {};
    if (tier === 0) {
      check('Lv.0 기본카드: 전보 급지 행 없음', cards.length === 5 && cards.every((c) => c.transferRow === 0 && c.pins === 0 && !c.text.includes('전보 급지')), cards.map((c) => [c.id, c.transferRow, c.pins]));
      check('Lv.0 기본카드: 승진 가산점·확장 배지 없음 · 🔒 LV.2 잠금만', cards.every((c) => c.promoExt.length === 0 && c.remoteTags.length === 0 && c.promoLock.includes('🔒 LV.2') && !/🔬|🎓|📍|급지/.test(c.text)), cards.map((c) => [c.id, c.promoLock, c.promoExt]));
    } else {
      const expected = { '7171048': '📍 가급지 · 2027', '7171045': '📍 나급지 · 2027', '7171044': '📍 다급지 · 2027', '7171085': '📍 라급지 · 2027' };
      for (const [id, label] of Object.entries(expected)) {
        const c = cardOf(id);
        check(`Lv.${tier} 기본카드 ${id}: 별도 「전보 급지」 행 + ${label}`, c.transferRow === 1 && c.transferLabel === '전보 급지' && c.transferTags.length === 1 && c.transferTags[0].text === label && c.transferTags[0].badge === label.replace('📍 ', '').replace('급지 · 2027', '') + '|2027', c);
        check(`Lv.${tier} 기본카드 ${id}: 급지 상자는 <button> · aria-haspopup=dialog · aria-expanded=false · 학교 id`, c.transferTags[0]?.tag === 'BUTTON' && c.transferTags[0]?.haspopup === 'dialog' && c.transferTags[0]?.expanded === 'false' && c.transferTags[0]?.school === id, c.transferTags[0]);
        check(`Lv.${tier} 기본카드 ${id}: 툴팁에 학년도 기준·2027 현행 값 아님·별개 제도`, /2027학년도 기준이며 2027학년도 현행 값이 아님/.test(c.transferTags[0]?.title || '') && /도서·벽지·승진가산점과 별개의 전보 제도/.test(c.transferTags[0]?.title || '') && /제7조.*별표3/.test(c.transferTags[0]?.title || ''), c.transferTags[0]?.title);
        // ④ 급지 상자 아래 「전보 규정 →」 인라인 링크 삭제
        check(`Lv.${tier} 기본카드 ${id} ④: 「전보 규정 →」 인라인 링크 없음`, c.transferLinks.length === 0 && !c.transferRowText.includes('전보 규정'), c.transferLinks);
        check(`Lv.${tier} 기본카드 ${id}: 승진 행과 분리 (승진 행 안에 📍·급지 없음)`, !/📍|급지/.test(c.promoText), c.promoText);
        // ① 행정동 공시가격 바로 아래(하단)에 전보 급지·승진 가산점
        check(`Lv.${tier} 기본카드 ${id} ①: 전보 급지·승진 가산점이 행정동 공시가격 아래 같은 줄`, !!c.prices && !!c.transferRect && !!c.promoRect && c.transferRect.top >= c.prices.bottom - 1 && Math.abs(c.transferRect.top - c.promoRect.top) <= 4 && c.transferRect.top > 0, { prices: c.prices, transfer: c.transferRect, promo: c.promoRect });
        // ③ 개인별 문구 삭제
        check(`Lv.${tier} 기본카드 ${id} ③: 「개인별」 문구 없음`, c.promoNote === '' && !c.hasPersonal, c.promoNote);
      }
      // v2.02.45c: 급지 자료가 없는 학교도 「전보 급지 · 확인된 자료 없음」 행을 명시한다(버튼·핀 없음).
      {
        const c = cardOf('7171099');
        check(`Lv.${tier} 기본카드 7171099(급지 자료 없음): 「전보 급지」 행 + 「확인된 자료 없음」 · 버튼·핀 없음`,
          cards.length === 5 && c.transferRow === 1 && c.transferLabel === '전보 급지' && c.transferEmpty === true && c.transferEmptyText === '확인된 자료 없음' && c.transferEmptyTag === 'STRONG' &&
          c.transferTags.length === 0 && c.pins === 0 && c.tagBtn === '', c);
        check(`Lv.${tier} 기본카드 7171099: 승진 가산점 행과 분리 · 행정동 공시가격 아래 같은 줄`,
          !/📍|급지/.test(c.promoText) && !!c.prices && !!c.transferRect && !!c.promoRect && c.transferRect.top >= c.prices.bottom - 1 && Math.abs(c.transferRect.top - c.promoRect.top) <= 4, { prices: c.prices, transfer: c.transferRect, promo: c.promoRect });
        check(`Lv.${tier} 기본카드 7171099: 「확인된 자료 없음」 안내 툴팁(title)`, /공개된 전보 급지 자료가 없는 학교/.test(c.transferEmptyTitle) && /도서·벽지·승진가산점과 별개의 전보 제도/.test(c.transferEmptyTitle), c.transferEmptyTitle);
      }
      if (tier === 1) {
        check('Lv.1 기본카드: 승진 가산점은 🔒 LV.2 잠금만 · 🔬 확장 배지 0', cards.every((c) => c.promoExt.length === 0 && c.remoteTags.length === 0 && c.promoLock.includes('🔒 LV.2') && !/🔬|🎓/.test(c.text)), cards.map((c) => [c.id, c.promoLock, c.promoExt]));
        check('Lv.1: promotion_extended 요청 자체를 하지 않음', !apiLog.some((a) => a.action === 'promotion_extended'), apiLog.map((a) => a.action));
      } else {
        check('Lv.2 기본카드: 낙동초 승진 확장 🔬27 연구 표시 · 잠금 없음', JSON.stringify(cardOf('7171048').promoExt) === JSON.stringify(['🔬27 연구']) && !cardOf('7171048').promoLock.includes('🔒 LV.2'), cardOf('7171048'));
        // ② 확정 배지가 있으면 「해당 없음」 숨김 — 배지·법정 지정 없는 학교만 「해당 없음」
        check('Lv.2 기본카드 ②: 🔬27 연구가 있는 낙동초는 「해당 없음」 표시하지 않음', cardOf('7171048').promoPlaceholder && cardOf('7171048').promoPlaceholder.visible === false, cardOf('7171048').promoPlaceholder);
        check('Lv.2 기본카드 ②: 배지도 법정 지정도 없는 학교는 「해당 없음」 표시', ['7171045', '7171044', '7171085', '7171099'].every((id) => cardOf(id).promoExt.length === 0 && cardOf(id).promoPlaceholder?.visible === true && cardOf(id).promoPlaceholder?.text === '해당 없음'), ['7171045', '7171044', '7171085', '7171099'].map((id) => [id, cardOf(id).promoPlaceholder]));
        check('Lv.2: transfer_tiers·promotion_extended 모두 세션 토큰으로 요청', apiLog.some((a) => a.action === 'transfer_tiers' && a.token) && apiLog.some((a) => a.action === 'promotion_extended' && a.token));
        check('Lv.2 기본카드: 승진 행에 전보 배지 섞이지 않음', !/📍|급지/.test(cardOf('7171048').promoText) && cardOf('7171048').promoExt.includes('🔬27 연구'), cardOf('7171048').promoText);
      }
    }
    // v2.02.45c 스크린샷: 급지 자료가 없는 학교 카드(7171099)의 「전보 급지 확인된 자료 없음」 행
    if (tier >= 1) {
      await page.locator('#results .school-card[data-school-id="7171099"] .beagu-transfer-tier-meta').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, `basic-nodata-lv${tier}-${width}.png`), fullPage: false });
      await page.locator('#results .school-card[data-school-id="7171048"] .beagu-transfer-tier-meta').scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, `basic-data-lv${tier}-${width}.png`), fullPage: false });
    }
    // ⑥ 2026년 기준 텍스트 삭제 · ⑦ 최하단 공통 안내문 (전 레벨)
    check('기본카드 ⑥: 「2026년 기준」·「2026 기준」 텍스트 0', cards.every((c) => !c.has2026), cards.map((c) => c.id));
    check('기본카드 ⑦: 최하단 공통 안내문 — 마지막 요소·작은 글씨·정확한 문구', cards.every((c) => c.notice && c.notice.text === NOTICE && c.notice.last === true && c.notice.visible === true && c.notice.fontSize <= 13), cards.map((c) => c.notice));
    check('기본카드 가로 넘침 0', (await overflow()) <= 0, await overflow());

    // ⑤ 급지 상자 클릭 → 팝오버 (Lv.1+ 전용 · Esc·바깥 클릭·닫기 버튼)
    if (tier === 0) {
      check('Lv.0: 급지 상자·팝오버 없음', (await page.locator('.beagu-transfer-tier-tag').count()) === 0 && (await popoverCount()) === 0);
    } else {
      const badge = page.locator('#results .school-card[data-school-id="7171048"] .beagu-transfer-tier-tag');
      await badge.scrollIntoViewIfNeeded();
      await badge.click();
      await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
      const pop = await page.evaluate(() => {
        const dialog = document.querySelector('.beagu-transfer-popover');
        const backdrop = document.querySelector('.beagu-transfer-popover-backdrop');
        const pairs = dialog ? [...dialog.querySelectorAll('.beagu-transfer-popover-facts div')].map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]) : [];
        const link = dialog?.querySelector('.beagu-transfer-popover-link');
        const badgeEl = document.querySelector('#results .school-card[data-school-id="7171048"] .beagu-transfer-tier-tag');
        return {
          role: dialog?.getAttribute('role'), modal: dialog?.getAttribute('aria-modal'), text: dialog?.textContent || '',
          pairs, link: link ? { text: link.textContent, href: link.href, target: link.target, rel: link.rel } : null,
          backdrop: !!backdrop, expanded: badgeEl?.getAttribute('aria-expanded'),
        };
      });
      check('Lv.' + tier + ' ⑤ 팝오버: role=dialog · 배경 · aria-expanded=true', pop.role === 'dialog' && pop.modal === 'true' && pop.backdrop === true && pop.expanded === 'true', pop);
      check('Lv.' + tier + ' ⑤ 팝오버: 시도·기준학년도·등급명', JSON.stringify(pop.pairs) === JSON.stringify([['시도', '부산'], ['기준학년도', '2027학년도'], ['급지', '가급지']]), pop.pairs);
      check('Lv.' + tier + ' ⑤ 팝오버: 2027 현행 값 아님·도서벽지/승진가산점과 별개 제도 안내', /2027학년도 현행 값이 아닙니다\./.test(pop.text) && /도서·벽지·승진가산점과 별개의 전보 제도입니다\./.test(pop.text) && /2027학년도 기준이며/.test(pop.text), pop.text);
      check('Lv.' + tier + ' ⑤ 팝오버: 규정 title·max_years_by_tier·근거', pop.text.includes(REG_TITLE) && pop.text.includes(REG_YEARS) && /근거: .*제7조.*별표3/.test(pop.text), pop.text);
      check('Lv.' + tier + ' ⑤ 팝오버: 실제 URL 일 때만 전보 규정 원문 링크(새 탭)', pop.link && pop.link.text === '전보 규정 원문 보기 →' && pop.link.href === URL_BUSAN && pop.link.target === '_blank' && /noopener/.test(pop.link.rel || ''), pop.link);
      if (tier === 2 && width === 390) await page.screenshot({ path: path.join(SHOTS, 'basic-lv2-popover-390.png'), fullPage: false });
      if (tier === 2 && width === 1440) await page.screenshot({ path: path.join(SHOTS, 'basic-lv2-popover-1440.png'), fullPage: false });
      // Esc 닫힘
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.beagu-transfer-popover-backdrop'), null, { timeout: 3000 }).catch(() => {});
      check('Lv.' + tier + ' ⑤ 팝오버: Esc 로 닫힘·aria-expanded=false', (await popoverCount()) === 0 && (await badge.getAttribute('aria-expanded')) === 'false');
      // 다시 열고 닫기 버튼
      await badge.click();
      await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
      await page.locator('.beagu-transfer-popover-close').click();
      check('Lv.' + tier + ' ⑤ 팝오버: 닫기 버튼으로 닫힘', (await popoverCount()) === 0);
      // 다시 열고 바깥(배경) 클릭
      await badge.click();
      await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
      await page.locator('.beagu-transfer-popover-backdrop').click({ position: { x: 4, y: 4 } });
      check('Lv.' + tier + ' ⑤ 팝오버: 바깥 클릭으로 닫힘', (await popoverCount()) === 0);
      // 추가 예방: 관내·관외 2 entry 학교(감천초) — 대표 라벨은 local(tier_text 다급지), 팝오버는 scope_label 별로 모두
      const multiBadge = page.locator('#results .school-card[data-school-id="7171044"] .beagu-transfer-tier-tag');
      await multiBadge.scrollIntoViewIfNeeded();
      await multiBadge.click();
      await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
      const scoped = await page.evaluate(() => {
        const dialog = document.querySelector('.beagu-transfer-popover');
        return {
          title: dialog?.querySelector('.beagu-transfer-popover-title')?.textContent || '',
          scopes: [...(dialog?.querySelectorAll('.beagu-transfer-popover-scope') || [])].map((c) => ({ scope: c.dataset.scope, label: c.querySelector('.beagu-transfer-popover-scope-label')?.textContent || '', value: c.querySelector('.beagu-transfer-popover-scope-value')?.textContent || '' })),
          facts: [...(dialog?.querySelectorAll('.beagu-transfer-popover-facts div') || [])].map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]),
        };
      });
      check('Lv.' + tier + ' 추가 예방: 관외가 먼저 온 데이터라도 상자 대표는 관내(local) tier_text — 📍 다급지 · 2027', scoped.title === '📍 다급지 · 2027' && JSON.stringify(scoped.facts) === JSON.stringify([['시도', '부산'], ['기준학년도', '2027학년도'], ['급지', '다급지']]), scoped);
      check('Lv.' + tier + ' 추가 예방: 팝오버가 scope_label 별 2 entry 모두 표시(관내→관외)', JSON.stringify(scoped.scopes) === JSON.stringify([{ scope: 'local', label: '관내 전보용', value: '다급지' }, { scope: 'province', label: '관외 전보용', value: '관외구역' }]), scoped.scopes);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.beagu-transfer-popover-backdrop'), null, { timeout: 3000 }).catch(() => {});
      check('Lv.' + tier + ' 추가 예방: Esc 닫힘', (await popoverCount()) === 0);
    }

    // 서버 게이트 실측(모의): 권한보다 낮은 요청은 패치 초안대로 403
    const gate = await page.evaluate(async ({ origin, token, tier }) => {
      const call = async (action, withToken) => {
        const r = await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(withToken ? { 'X-Beagu-Session': token } : {}) }, body: JSON.stringify({ action }) });
        return r.status;
      };
      return { transferNoToken: await call('transfer_tiers', false), transferWithToken: await call('transfer_tiers', true), promotionWithToken: await call('promotion_extended', true), tier };
    }, { origin, token: TOKEN, tier });
    check('서버 게이트: 토큰 없으면 transfer_tiers 401 · Lv.0 은 403 · Lv.1 promotion_extended 403 · Lv.2 만 200', gate.transferNoToken === 401 && gate.transferWithToken === (tier >= 1 ? 200 : 403) && gate.promotionWithToken === (tier >= 2 ? 200 : 403), gate);
    await page.locator('#results .school-card .beagu-card-common-notice').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `basic-lv${tier}-${width}.png`), fullPage: false });

    // 로그아웃 즉시 DOM 제거 (Lv.1·Lv.2) — 팝오버가 열린 상태에서 로그아웃하면 닫고 함께 제거
    if (tier >= 1) {
      const badge = page.locator('#results .school-card[data-school-id="7171048"] .beagu-transfer-tier-tag');
      await badge.scrollIntoViewIfNeeded();
      await badge.click();
      await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
      const removed = await page.evaluate(() => {
        localStorage.removeItem('beagu-level-session-v1');
        window.dispatchEvent(new CustomEvent('beagu:participation-logged-out'));
        return {
          transfer: document.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]').length,
          ext: document.querySelectorAll('.beagu-promotion-extended-tag').length,
          popover: document.querySelectorAll('.beagu-transfer-popover,.beagu-transfer-popover-backdrop').length,
          tags: document.querySelectorAll('.beagu-transfer-tier-tag').length,
        };
      });
      check('로그아웃 즉시 전보·승진 배지·열린 팝오버 DOM 제거', removed.transfer === 0 && removed.ext === 0 && removed.popover === 0 && removed.tags === 0, removed);
    }

    // ── ② 상세조회: school-report.html 참고정보 (가급지 낙동초 · 라급지 태종대초) ───────────────────
    for (const [sid, name, tierLabel] of [['7171048', '낙동초등학교', '가'], ['7171085', '태종대초등학교', '라']]) {
      await goto(`${origin}/school-report.html?school_id=${sid}`);
      await page.waitForFunction(() => document.querySelectorAll('#reportReferenceFacts .report-reference-item').length >= 4, null, { timeout: 20000 });
      if (tier >= 1) await page.waitForFunction((label) => [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')].some((r) => r.querySelector('.report-reference-label')?.textContent === '전보 급지' && r.querySelector('.report-reference-value')?.textContent === label), `📍 ${tierLabel}급지 · 2027`, { timeout: 15000 });
      if (tier === 2) await page.waitForFunction((id) => { const rows = [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')]; const promo = rows.find((r) => r.querySelector('.report-reference-label')?.textContent === '승진 가산점 참고'); return id !== '7171048' || (promo && /🔬27 연구/.test(promo.querySelector('.report-reference-value')?.textContent || '')); }, sid, { timeout: 15000 });
      await page.waitForTimeout(400);
      const facts = await page.evaluate(() => [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')].map((r) => {
        const val = r.querySelector('.report-reference-value');
        return {
          label: r.querySelector('.report-reference-label')?.textContent, value: val?.textContent, tag: val?.tagName,
          haspopup: val?.getAttribute('aria-haspopup'), expanded: val?.getAttribute('aria-expanded'), badge: val?.dataset?.beaguTransferTierBadge, school: val?.dataset?.beaguTransferTierSchool,
          note: r.querySelector('.report-reference-caption')?.textContent || '', title: val?.title || '',
          top: Math.round(r.getBoundingClientRect().top), bottom: Math.round(r.getBoundingClientRect().bottom),
          link: r.querySelector('.report-reference-link') ? { text: r.querySelector('.report-reference-link').textContent, href: r.querySelector('.report-reference-link').href } : null,
        };
      }));
      const f = Object.fromEntries(facts.map((x) => [x.label, x]));
      const labels = facts.map((x) => x.label);
      const sectionText = await page.locator('#reportReferenceFacts').textContent();
      const cardInfo = await page.evaluate(() => {
        const card = document.getElementById('reportSchoolBasics');
        const notice = document.getElementById('reportCommonNotice');
        return {
          notice: notice ? { text: notice.textContent, inCard: card?.contains(notice), last: card?.lastElementChild === notice, fontSize: parseFloat(getComputedStyle(notice).fontSize), visible: notice.getBoundingClientRect().height > 0 } : null,
          cardText: card?.textContent || '',
          links: card ? document.querySelectorAll('#reportReferenceFacts .report-reference-link').length : 0,
          triggerCount: card ? document.querySelectorAll('#reportReferenceFacts .beagu-transfer-tier-trigger').length : 0,
        };
      });
      check(`상세 ${name} ①: 참고정보 순서 0904 참여율 → 행정동 공시가격 → 전보 급지 → 승진 가산점 참고`, JSON.stringify(labels) === JSON.stringify(['0904 참여율', '행정동 공시가격', '전보 급지', '승진 가산점 참고']), labels);
      check(`상세 ${name} ①: 전보 급지·승진 가산점 참고가 행정동 공시가격 아래 같은 줄`, f['전보 급지'] && f['행정동 공시가격'] && f['승진 가산점 참고'] && f['전보 급지'].top >= f['행정동 공시가격'].bottom - 1 && Math.abs(f['전보 급지'].top - f['승진 가산점 참고'].top) <= 4, { transfer: f['전보 급지'], price: f['행정동 공시가격'], promo: f['승진 가산점 참고'] });
      // v2.02.45b: 전보 규정 인라인 링크는 없고, 승진 규정(공식 원문 확정) 링크만 있을 수 있다.
      check(`상세 ${name} ③④: 「개인별」 문구·「전보 규정 →」 인라인 링크 없음(승진 규정 링크만 허용)`, !/개인별/.test(sectionText) && !/전보 규정/.test(sectionText) && cardInfo.links === (f['승진 가산점 참고']?.link ? 1 : 0) && (!f['승진 가산점 참고']?.link || /승진 규정/.test(f['승진 가산점 참고'].link.text)), { sectionText, links: cardInfo.links, promoLink: f['승진 가산점 참고']?.link });
      check(`상세 ${name} ⑥: 「2026년 기준」·「2026 기준」 텍스트 0`, !/2026년 기준|2026 기준/.test(cardInfo.cardText), (cardInfo.cardText.match(/.{0,20}2026.{0,20}기준.{0,10}/g) || []).slice(0, 3));
      check(`상세 ${name} ⑦: 카드 가장 하단 공통 안내문`, cardInfo.notice && cardInfo.notice.text === NOTICE && cardInfo.notice.inCard === true && cardInfo.notice.last === true && cardInfo.notice.visible === true && cardInfo.notice.fontSize <= 13, cardInfo.notice);
      if (tier === 0) {
        check(`Lv.0 상세 ${name}: 전보 급지 🔒 LV.1 · 승진 가산점 참고 🔒 LV.2 · 링크 0 · 버튼 0`, f['전보 급지']?.value === '🔒 LV.1' && f['승진 가산점 참고']?.value === '🔒 LV.2' && !f['전보 급지']?.link && !f['승진 가산점 참고']?.link && f['전보 급지']?.tag === 'STRONG' && cardInfo.triggerCount === 0 && !/📍|🔬|🎓|급지 ·|규정 →/.test(sectionText), facts);
        check(`Lv.0 상세 ${name}: 0904 참여율·공시가격도 🔒 LV.2`, f['0904 참여율']?.value === '🔒 LV.2' && f['행정동 공시가격']?.value === '🔒 LV.2', facts);
      } else if (tier === 1) {
        check(`Lv.1 상세 ${name}: 전보 급지 = 📍 ${tierLabel}급지 · 2027 · <button> · 안내`, f['전보 급지']?.value === `📍 ${tierLabel}급지 · 2027` && f['전보 급지']?.tag === 'BUTTON' && f['전보 급지']?.haspopup === 'dialog' && f['전보 급지']?.badge === `${tierLabel}|2027` && f['전보 급지']?.school === sid && f['전보 급지']?.note === '2027학년도 기준 · 2027 현행 값 아님 · 승진가산점과 별개' && /2027학년도 현행 값이 아님/.test(f['전보 급지']?.title || ''), f['전보 급지']);
        check(`Lv.1 상세 ${name}: 승진 가산점 참고·참여율·공시가격은 🔒 LV.2 · 🔬 0`, f['승진 가산점 참고']?.value === '🔒 LV.2' && f['0904 참여율']?.value === '🔒 LV.2' && f['행정동 공시가격']?.value === '🔒 LV.2' && !/🔬|🎓/.test(sectionText), facts);
      } else {
        check(`Lv.2 상세 ${name}: 전보 급지 값·<button> 트리거`, f['전보 급지']?.value === `📍 ${tierLabel}급지 · 2027` && f['전보 급지']?.tag === 'BUTTON' && f['전보 급지']?.haspopup === 'dialog' && f['전보 급지']?.badge === `${tierLabel}|2027`, f['전보 급지']);
        if (sid === '7171048') check('Lv.2 상세 낙동초 ②: 승진 가산점 참고에 🔬27 연구 · 「해당 없음」 없음 · 전보와 별개 항목', /🔬27 연구/.test(f['승진 가산점 참고']?.value || '') && !/해당 없음|📍|급지/.test(f['승진 가산점 참고']?.value || '') && f['승진 가산점 참고']?.note === '' && (!f['승진 가산점 참고']?.link || /승진 규정/.test(f['승진 가산점 참고'].link.text)), f['승진 가산점 참고']);
        else check('Lv.2 상세 태종대초: 승진 확장 배지 없음 · 잠금 없음', f['승진 가산점 참고']?.value && !f['승진 가산점 참고'].value.includes('🔒') && !/🔬|🎓/.test(f['승진 가산점 참고'].value), f['승진 가산점 참고']);
        check('Lv.2 상세: 공시가격·참여율 실값(잠금 아님)', f['행정동 공시가격']?.value !== '🔒 LV.2' && f['0904 참여율']?.value !== '🔒 LV.2', facts);
      }
      // ⑤ 상세조회 전보 급지 버튼 → 같은 팝오버 (Lv.1+)
      if (tier >= 1) {
        await page.locator('#reportReferenceFacts .beagu-transfer-tier-trigger').click();
        await page.waitForSelector('.beagu-transfer-popover', { state: 'visible', timeout: 5000 });
        const dPop = await page.evaluate(() => {
          const dialog = document.querySelector('.beagu-transfer-popover');
          const link = dialog?.querySelector('.beagu-transfer-popover-link');
          return { text: dialog?.textContent || '', linkHref: link?.href || '', triggerExpanded: document.querySelector('#reportReferenceFacts .beagu-transfer-tier-trigger')?.getAttribute('aria-expanded') };
        });
        check(`Lv.${tier} 상세 ${name} ⑤: 급지 상자 클릭 → 팝오버(시도·연도·규정·링크)`, dPop.text.includes('부산') && dPop.text.includes('2027학년도') && dPop.text.includes(`${tierLabel}급지`) && dPop.text.includes(REG_TITLE) && dPop.text.includes(REG_YEARS) && dPop.linkHref === URL_BUSAN && dPop.triggerExpanded === 'true', dPop);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('.beagu-transfer-popover-backdrop'), null, { timeout: 3000 }).catch(() => {});
        check(`Lv.${tier} 상세 ${name} ⑤: Esc 로 팝오버 닫힘`, (await popoverCount()) === 0);
      }
      check(`상세 ${name} 가로 넘침 0`, (await overflow()) <= 0, await overflow());
      await page.locator('#reportCommonNotice').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `detail-lv${tier}-${width}${sid === '7171085' ? '-ra' : ''}.png`), fullPage: false });
    }

    // ── ②-b 상세조회: 급지 자료가 없는 학교(7171099)도 「전보 급지 확인된 자료 없음」을 명시(390만) ──
    if (width === 390 && tier >= 1) {
      await goto(`${origin}/school-report.html?school_id=7171099`);
      await page.waitForFunction(() => document.querySelectorAll('#reportReferenceFacts .report-reference-item').length >= 4, null, { timeout: 20000 });
      await page.waitForFunction(() => [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')].some((r) => r.querySelector('.report-reference-label')?.textContent === '전보 급지' && r.querySelector('.report-reference-value')?.textContent === '확인된 자료 없음'), null, { timeout: 15000 });
      const noTier = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#reportReferenceFacts .report-reference-item')];
        const r = rows.find((x) => x.querySelector('.report-reference-label')?.textContent === '전보 급지');
        const val = r?.querySelector('.report-reference-value');
        return { value: val?.textContent, tag: val?.tagName, haspopup: val?.getAttribute('aria-haspopup') || null, trigger: document.querySelectorAll('#reportReferenceFacts .beagu-transfer-tier-trigger').length, pins: (document.querySelector('#reportReferenceFacts').textContent.match(/📍/g) || []).length, labels: rows.map((x) => x.querySelector('.report-reference-label')?.textContent) };
      });
      check(`Lv.${tier} 상세 7171099(급지 자료 없음): 전보 급지 = 확인된 자료 없음 · STRONG · 버튼·핀 0 · 행 순서 유지`,
        noTier.value === '확인된 자료 없음' && noTier.tag === 'STRONG' && noTier.haspopup === null && noTier.trigger === 0 && noTier.pins === 0 &&
        JSON.stringify(noTier.labels) === JSON.stringify(['0904 참여율', '행정동 공시가격', '전보 급지', '승진 가산점 참고']), noTier);
      check('상세 7171099 가로 넘침 0', (await overflow()) <= 0, await overflow());
    }

    // ── ③ 교육지원청 피드: 지역 검색 결과 (서부교육지원청 4교) ─────────────────────────────
    await goto(`${origin}/${tier === 0 ? 'search.html' : 'search-lv1.html'}`);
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
    const feed = await page.evaluate(() => [...document.querySelectorAll('#results .school-card')].map((c) => {
      const promo = c.querySelector('.beagu-promotion-meta');
      const ph = promo ? promo.querySelector('.glory-context-value') : null;
      const notice = c.querySelector('.beagu-card-common-notice');
      return {
        id: c.dataset.schoolId, level: c.dataset.accessLevel, transfer: [...c.querySelectorAll('.beagu-transfer-tier-tag')].map((t) => t.textContent),
        links: [...c.querySelectorAll('.beagu-transfer-tier-regulation')].map((a) => a.href), ext: [...c.querySelectorAll('.beagu-promotion-extended-tag')].map((t) => t.dataset.beaguPromotionExtended),
        lock: [...c.querySelectorAll('.beagu-promotion-meta .glory-context-value')].map((v) => v.textContent), pins: (c.textContent.match(/📍/g) || []).length,
        placeholderVisible: ph ? (!ph.hidden && getComputedStyle(ph).display !== 'none') : false,
        notice: notice ? notice.textContent : '', has2026: /2026년 기준|2026 기준/.test(c.textContent),
      };
    }));
    if (tier === 0) check('Lv.0 교육지원청 피드: 전보·승진 배지 0 · 🔒 LV.2 잠금', feed.length === 5 && feed.every((c) => c.transfer.length === 0 && c.pins === 0 && c.ext.length === 0 && c.lock.includes('🔒 LV.2')), feed);
    else {
      check(`Lv.${tier} 교육지원청 피드: 급지 있는 4교 전보 급지 버튼 배지 · 자료 없는 1교는 배지 0 · 인라인 규정 링크 0`, feed.length === 5 &&
        feed.filter((c) => c.id !== '7171099').every((c) => c.transfer.length === 1 && /^📍 [가나다라]급지 · 2027$/.test(c.transfer[0]) && c.links.length === 0) &&
        feed.find((c) => c.id === '7171099')?.transfer.length === 0, feed);
      if (tier === 1) check('Lv.1 교육지원청 피드: 승진 확장 배지 0 · 잠금 유지', feed.every((c) => c.ext.length === 0 && c.lock.includes('🔒 LV.2')), feed);
      else check('Lv.2 교육지원청 피드 ②: 낙동초 승진 확장 🔬27 연구만 표시 · 「해당 없음」 숨김', JSON.stringify(feed.find((c) => c.id === '7171048')?.ext) === JSON.stringify(['🔬27 연구']) && feed.find((c) => c.id === '7171048')?.placeholderVisible === false && feed.filter((c) => c.id !== '7171048').every((c) => c.ext.length === 0 && c.placeholderVisible === true), feed);
    }
    check('교육지원청 피드 ⑥⑦: 「2026년 기준」 0 · 최하단 공통 안내문', feed.every((c) => !c.has2026 && c.notice === NOTICE), feed.map((c) => [c.id, c.notice]));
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
  console.log('PASS v20270101 transfer tiers browser — 7가지 UI 수정 · 3단계(0/1/2) × 390·1440 × 기본카드·상세·교육지원청 피드 · 스크린샷 ' + SHOTS);
})().catch((e) => { console.error(e); process.exit(1); });
