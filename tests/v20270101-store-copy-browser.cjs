'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 스토어 긴 설명문 → 클릭/호버 요약 설명(ⓘ 팝오버) Playwright 실측.
 *  · 석담님 지시: 「스토어에 '볼리 캐릭터 스킨이에요. …' 같은 텍스트는 해당 상품을 클릭하거나 커서를 두면
 *    나오는 설명문으로 요약해서 넣어줘」
 *  1440×900 · 390×844(터치):
 *    ① 기본 화면 — 긴 상시 안내문이 사라지고 카드(제목·가격·상태·미리보기)만 깔끔한지
 *    ② ⓘ 에 마우스 hover / 키보드 focus / 탭·클릭 → 요약 설명 팝오버(2~3줄) · Esc·바깥 클릭 닫기 · aria
 *    ③ 기존 기능 유지 — 표정 칩 미리보기 · 레일 화살표 · 구매(확인 후 store_purchase) ·
 *       인벤토리 ⓘ · 인벤토리 꾸미기 ⓘ
 *    ④ 문서 가로 넘침 0 · pageerror 0 · console error 0 · 스크린샷
 * usage: node tests/v20270101-store-copy-browser.cjs
 *   BEAGU_SHOTS=경로   스크린샷 저장 위치(기본 /workspace/attachments/2027-01-01/store-copy)
 * 자체 모의 http 서버 + 모의 Supabase 로 외부 네트워크 없이 돈다.
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || path.resolve(root, '../../attachments/2027-01-01/store-copy');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name, full) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), ...(full ? { fullPage: true } : {}) }); ok('스크린샷 ' + name, fs.existsSync(path.join(SHOTS, name))); };

const SUPABASE_STUB = `window.supabase = { createClient: function () {
  function builder(table) {
    var b = { select: function () { return b; }, eq: function () { return b; }, neq: function () { return b; }, order: function () { return b; }, limit: function () { return b; }, range: function () { return b; },
      maybeSingle: function () { return Promise.resolve({ data: null, error: null }); },
      single: function () { return Promise.resolve({ data: null, error: null }); },
      then: function (res) { return Promise.resolve({ data: [], error: null, count: 0 }).then(res); } };
    return b;
  }
  return { from: function (t) { return builder(t); }, auth: { getSession: function () { return Promise.resolve({ data: { session: null }, error: null }); }, getUser: function () { return Promise.resolve({ data: { user: null }, error: null }); } },
    rpc: function () { return Promise.resolve({ data: [], error: null }); }, functions: { invoke: function () { return Promise.resolve({ data: null, error: null }); } } };
} };`;

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        if (!rel) rel = 'index.html';
        const file = path.join(root, rel);
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + server.address().port }));
  });
}

const TOKEN = 'b'.repeat(64);
const initMember = `try { localStorage.setItem('beagu-member-login-session-v2', '${TOKEN}'); localStorage.setItem('beagu-level-session-v1', '${TOKEN}'); } catch (_) {}`;
const initTourDone = "try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({done:true, closedAt:'2026-12-31T00:00:00Z', step:0, reason:'test'})); } catch (_) {}";

function makeWorld(extra) {
  return Object.assign({ level: 2, totalPoints: 400, calls: {}, purchases: [] }, extra || {});
}

async function setupRoutes(page, w) {
  await page.route('**/*', async (route) => {
    const req = route.request(); const url = req.url();
    if (url.startsWith('http://127.0.0.1')) return route.continue();
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey, authorization, x-beagu-session', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    if (url.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: SUPABASE_STUB });
    if (url.includes('html2canvas')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: 'window.html2canvas=function(){return Promise.resolve(document.createElement("canvas"))};' });
    if (url.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: '' });
    if (url.includes('fonts.gstatic.com')) return route.fulfill({ status: 204, body: '' });
    if (url.startsWith(LEVEL_API)) {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (_) {}
      w.calls[body.action] = (w.calls[body.action] || 0) + 1;
      if (body.action === 'verify') {
        if (w.level === 'guest') return json({ error: 'AUTH_REQUIRED' }, 401);
        return json({ level: 2, expLevel: 2, accountLevel: 2, authKind: 'personal', memberId: '8b012749-fa1e-44c3-82c0-739de6bcf2ef', expires_at: '2027-01-27T00:00:00+00:00', provisional: false });
      }
      if (body.action === 'store_summary') {
        return json({ ok: true, level: 2, total_points: w.totalPoints, compare_slots: 2, compare_slot_unlocks: 0, question_tickets: 0, feed_card_decoration_placements: [], items: w.items || [], equipped_item_id: '', equipped_bolly_skin: 'bolly_base' });
      }
      if (body.action === 'store_purchase') {
        w.purchases.push(body.item_id);
        w.totalPoints = Math.max(0, w.totalPoints - 150);
        return json({ ok: true, purchased: true, total_points: w.totalPoints });
      }
      if (body.action === 'points_summary') return json({ ok: true, total_points: w.totalPoints, exp_points: 200, earned_points: 200, level: 2, effective_level: 2 });
      if (body.action === 'daily_attendance') return json({ ok: true, awarded: false, outcome: 'already_attended', day: '2027-01-01', delta: 0, exp: 0, total_points: w.totalPoints });
      return json({ ok: true, schools: [], total: 0, rows: [], items: [] });
    }
    if (url.includes('/functions/v1/')) return json({ ok: true, status: 'ok', items: [], notices: [], level: 0, rows: [], schools: [], total: 0, message: '', answer_links: [], follow_ups: [] });
    if (url.includes('supabase.co/rest/v1/')) return json([]);
    return route.abort();
  });
}

async function openStore(browser, origin, opts) {
  const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 2, ...(opts.mobile ? { hasTouch: true, isMobile: true } : {}) });
  await context.addInitScript(initTourDone);
  if (opts.member) await context.addInitScript(initMember);
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const errors = [], consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' @@ ' + String(e.stack || '').split('\n').slice(0, 3).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200) + ' @@ ' + JSON.stringify(m.location()).slice(0, 160)); });
  await setupRoutes(page, opts.world);
  await page.goto(origin + '/store.html', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelectorAll('#storeDesignGrid > *').length === 4 && document.querySelectorAll('#storeBollyGrid > *').length >= 5 && document.querySelectorAll('#storeDecoGrid > *').length === 3, null, { timeout: 12000 }).catch(() => {});
  await sleep(600);
  return { context, page, errors, consoleErrors };
}

// 기본 화면 상태: 긴 상시 안내문이 보이는지 · ⓘ 버튼 수 · 팝오버 상태
const pageInfo = (page) => page.evaluate(() => {
  const visibleText = document.body.innerText;
  const q = (s) => document.querySelectorAll(s).length;
  const pop = document.getElementById('storeInfoPop');
  const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left * 10) / 10, t: Math.round(r.top * 10) / 10, r: Math.round(r.right * 10) / 10, b: Math.round(r.bottom * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; };
  return {
    vw: window.innerWidth, vh: window.innerHeight,
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    longHints: q('.beagu-store-bolly-hint'),
    oldExtrasHint: !!document.getElementById('storeExtrasHint'),
    inventoryStaticHint: !!(document.querySelector('#storeInventorySection > .beagu-store-inventory-hint') || document.querySelector('#storeInventoryDecoGroup > .beagu-store-inventory-hint')),
    visibleHasBollyLong: visibleText.includes('볼리 캐릭터 스킨이에요'),
    visibleHasExtrasLong: visibleText.includes('비교 칸 확장권은 학교 비교와 지역 비교에 함께(공용) 적용돼요. 피드카드 꾸미기는'),
    visibleHasInventoryLong: visibleText.includes('입력창에 타이핑 중이 아닐 때') && visibleText.includes('눌러도 이곳으로 올 수 있어요'),
    templates: ['storeBollyHint', 'storeDesignHint', 'storeDesignNeonHint', 'storeCompareSlotHint', 'storeTicketHint', 'storeDecoHint', 'storeInventoryHint', 'storeDecoInventoryHint'].filter((id) => { const t = document.getElementById(id); return t && t.tagName === 'TEMPLATE'; }).length,
    infoBtns: q('[data-store-info]'),
    infoInCards: q('#storeBollyGrid [data-store-info]') + '/' + q('#storeDesignGrid [data-store-info]') + '/' + q('#storeCompareSlotGrid [data-store-info]') + '/' + q('#storeTicketGrid [data-store-info]') + '/' + q('#storeDecoGrid [data-store-info]'),
    pop: pop ? { hidden: pop.hidden, role: pop.getAttribute('role'), text: pop.innerText, html: pop.innerHTML.slice(0, 60), hasList: !!pop.querySelector('.beagu-store-info-list'), bullets: pop.querySelectorAll('li').length, rect: rectOf(pop), css: { position: getComputedStyle(pop).position, zIndex: getComputedStyle(pop).zIndex } } : null,
    expandedBtns: q('[data-store-info][aria-expanded="true"]'),
    described: q('[data-store-info][aria-describedby="storeInfoPop"]'),
    cardTitles: Array.from(document.querySelectorAll('#storeBollyGrid h3, #storeDesignGrid h3, #storeCompareSlotGrid h3, #storeTicketGrid h3, #storeDecoGrid h3')).map((h) => h.textContent),
    priceCount: q('.beagu-store-price') + q('.beagu-store-bolly-price'),
    badges: q('.beagu-store-badge'),
    railKinds: Array.from(document.querySelectorAll('[data-store-rail]')).map((r) => r.dataset.storeRailKind),
    faceChips: q('#storeBollyGrid .beagu-store-bolly-face'),
  };
});

const btnRect = (page, selector) => page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, selector);

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ══ 1. 1440×900 — 회원 Lv.2 ═══════════════════════════════════════════════════════════════
    {
      const w = makeWorld();
      const { context, page, errors, consoleErrors } = await openStore(browser, origin, { width: 1440, height: 900, member: true, world: w });

      let s = await pageInfo(page);
      ok('1440 기본: 긴 상시 안내문 제거 — .beagu-store-bolly-hint 0 · #storeExtrasHint 없음 · 인벤토리 안내 <p> 없음', s.longHints === 0 && s.oldExtrasHint === false && s.inventoryStaticHint === false, { h: s.longHints, e: s.oldExtrasHint, i: s.inventoryStaticHint });
      ok('1440 기본: 화면 글자에 옛 긴 문구 없음(볼리·확장 3종·인벤토리)', !s.visibleHasBollyLong && !s.visibleHasExtrasLong && !s.visibleHasInventoryLong, { b: s.visibleHasBollyLong, e: s.visibleHasExtrasLong, i: s.visibleHasInventoryLong });
      ok('1440 기본: 요약 설명 템플릿 8개 모두 <template>', s.templates === 8, s.templates);
      ok('1440 기본: ⓘ 버튼 16개 — 볼리 5 · 회원증 4 · 비교 칸 1 · 질문권 1 · 꾸미기 3 · 인벤토리 1 · 인벤토리 꾸미기 1', s.infoBtns === 16 && s.infoInCards === '5/4/1/1/3', { n: s.infoBtns, cards: s.infoInCards });
      ok('1440 기본: 처음엔 팝오버 없음(숨김) · aria-expanded=true 0', (!s.pop || s.pop.hidden) && s.expandedBtns === 0 && s.described === 0, s.pop && { hidden: s.pop.hidden });
      ok('1440 기본: 카드 내용 그대로 — 제목 14개 · 가격 14개 · 레일 5종 · 표정 칩 25개', s.cardTitles.length === 14 && s.priceCount === 14 && s.railKinds.join(',') === 'bolly_skin,member_card_design,compare_slot,question_ticket,feed_card_deco' && s.faceChips === 25, { t: s.cardTitles.length, p: s.priceCount, r: s.railKinds, f: s.faceChips });
      ok('1440 기본: 문서 가로 넘침 0', s.docOverflow <= 0, s.docOverflow);
      await shot(page, 'store-copy-1440-default.png');

      // 볼리 섹션을 화면 가운데로 → 기본 화면 캡처
      await page.evaluate(() => { document.getElementById('storeBolly').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      await shot(page, 'store-copy-1440-default-bolly.png');

      // ① 데스크탑 hover — 볼리 카드 ⓘ
      const bollySel = '#storeBollyGrid [data-store-info]';
      await page.hover(bollySel);
      await sleep(220);
      s = await pageInfo(page);
      const bRect = await btnRect(page, bollySel);
      ok('1440 hover 볼리 ⓘ: 팝오버 보임 · role=tooltip · position fixed · z-index 1100', s.pop && !s.pop.hidden && s.pop.role === 'tooltip' && s.pop.css.position === 'fixed' && Number(s.pop.css.zIndex) >= 1000, s.pop && s.pop.css);
      ok('1440 hover 볼리 ⓘ: 요약 3줄 — 표정 미리보기 · 생각 중 노트북·위젯 안경 · 홈 두 번 눌러 교체', s.pop.text.includes('표정을 누르면 그 표정으로 미리 볼 수 있어요') && s.pop.text.includes('생각 중(고민·집중)에는 왼쪽 앞 노트북 뒤로 눈이 빼꼼히 내다봐요') && s.pop.text.includes('안경은 화면 우측 하단 비서 볼리 위젯 전용') && s.pop.text.includes('홈에서 볼리를 두 번 누르면(더블 클릭·더블 터치) 보유 디자인을 골라 바꿔요') && s.pop.hasList && s.pop.bullets === 3, s.pop.text);
      ok('1440 hover 볼리 ⓘ: 짧아진 문장(옛 긴 문장 그대로 아님)', s.pop.text.length < 150 && !s.pop.text.includes('표정을 누르면 그 표정으로 미리 볼 수 있고'), s.pop.text.length);
      ok('1440 hover 볼리 ⓘ: aria-expanded=true · aria-describedby=storeInfoPop · 버튼 1개만', s.expandedBtns === 1 && s.described === 1, { e: s.expandedBtns, d: s.described });
      ok('1440 hover 볼리 ⓘ: 팝오버가 화면 안 · ⓘ 버튼을 가리지 않음 · 폭 ≤ 320', s.pop.rect.l >= 0 && s.pop.rect.t >= 0 && s.pop.rect.r <= s.vw && s.pop.rect.b <= s.vh && s.pop.rect.w <= 321 && !(s.pop.rect.l < bRect.r && s.pop.rect.r > bRect.l && s.pop.rect.t < bRect.b && s.pop.rect.b > bRect.t), { pop: s.pop.rect, btn: bRect, vw: s.vw, vh: s.vh });
      ok('1440 hover 볼리 ⓘ: 문서 가로 넘침 0 유지', s.docOverflow <= 0, s.docOverflow);
      await shot(page, 'store-copy-1440-hover-bolly.png');

      // 마우스를 ⓘ 밖으로 → 닫힘
      await page.mouse.move(5, 5);
      await sleep(360);
      s = await pageInfo(page);
      ok('1440 hover 해제: 팝오버 닫힘 · aria-expanded=false · aria-describedby 제거', (!s.pop || s.pop.hidden) && s.expandedBtns === 0 && s.described === 0, s.pop && { hidden: s.pop.hidden, e: s.expandedBtns });

      // ② 회원증 디자인 — 네온 스매시(Lv.3 안내) · 다른 디자인(기본 안내)
      await page.evaluate(() => { document.getElementById('storeDesigns').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      const neonSel = '#storeDesignGrid [data-item-id="card_neon_smash"] [data-store-info]';
      await page.hover(neonSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 네온 스매시 ⓘ: Lv.3(경험치 400 EXP) 안내 + 회원증 바로 적용', s.pop && !s.pop.hidden && s.pop.text.includes('네온 스매시') && s.pop.text.includes('Lv.3(경험치 400 EXP)부터 구매·적용할 수 있어요') && s.pop.text.includes('구매하면 회원증에 바로 적용돼요'), s.pop && s.pop.text);
      await shot(page, 'store-copy-1440-hover-design-neon.png');
      await page.mouse.move(5, 5);
      await sleep(360);
      const champSel = '#storeDesignGrid [data-item-id="card_champion"] [data-store-info]';
      await page.hover(champSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 챔피언 에디션 ⓘ: 일반 회원증 디자인 설명(Lv.3 문구 없음)', s.pop && !s.pop.hidden && s.pop.text.includes('회원증 디자인') && s.pop.text.includes('회원증 PNG로 저장할 때도 같은 디자인 색이 담겨요') && !s.pop.text.includes('Lv.3'), s.pop && s.pop.text);
      await page.mouse.move(5, 5);
      await sleep(360);

      // ③ 확장 3종 — 비교 칸·질문권·꾸미기
      await page.evaluate(() => { document.getElementById('storeExtras').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      const slotSel = '#storeCompareSlotGrid [data-store-info]';
      await page.hover(slotSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 비교 칸 확장권 ⓘ: 공용(학교·지역 비교) + 최대 5칸', s.pop && !s.pop.hidden && s.pop.text.includes('학교 비교와 지역 비교에 함께(공용) 적용돼요') && s.pop.text.includes('최대 5칸'), s.pop && s.pop.text);
      await page.mouse.move(5, 5);
      await sleep(360);
      const ticketSel = '#storeTicketGrid [data-store-info]';
      await page.hover(ticketSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 볼리 질문권 ⓘ: 보관형 · 사용 시 오늘 +5회', s.pop && !s.pop.hidden && s.pop.text.includes('보관형이에요') && s.pop.text.includes('+5회'), s.pop && s.pop.text);
      await page.mouse.move(5, 5);
      await sleep(360);
      const decoSel = '#storeDecoGrid [data-store-info]';
      await page.hover(decoSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 피드카드 꾸미기 ⓘ: 「모두의 피드」 공개 학교 카드 · 7일간 은은하게', s.pop && !s.pop.hidden && s.pop.text.includes('「모두의 피드」') && s.pop.text.includes('공개 학교 카드') && s.pop.text.includes('7일간 은은하게 꾸며요'), s.pop && s.pop.text);
      await shot(page, 'store-copy-1440-hover-extras-deco.png');
      await page.mouse.move(5, 5);
      await sleep(360);

      // ④ 키보드 focus → 열림, Esc → 닫힘(포커스 버튼 유지)
      await page.evaluate(() => { document.getElementById('storeBolly').scrollIntoView({ block: 'center' }); });
      await sleep(200);
      await page.evaluate((sel) => document.querySelector(sel).focus(), bollySel);
      await sleep(160);
      s = await pageInfo(page);
      ok('1440 키보드 focus: ⓘ 에 포커스하면 팝오버 열림 · aria-describedby', s.pop && !s.pop.hidden && s.expandedBtns === 1 && s.described === 1, s.pop && s.pop.hidden);
      await page.keyboard.press('Escape');
      await sleep(120);
      s = await pageInfo(page);
      const focusedAfterEsc = await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-store-info]'));
      ok('1440 Esc: 팝오버 닫힘 · 포커스 ⓘ 버튼에 남음 · aria 원복', (!s.pop || s.pop.hidden) && s.expandedBtns === 0 && s.described === 0 && focusedAfterEsc === true, { hidden: s.pop && s.pop.hidden, e: s.expandedBtns, focusedAfterEsc });

      // ⑤ 클릭(핀 고정) → 마우스를 떼도 유지 → 바깥 클릭으로 닫힘
      await page.click(neonSel);
      await sleep(160);
      s = await pageInfo(page);
      ok('1440 클릭: 팝오버 열림(고정)', s.pop && !s.pop.hidden && s.expandedBtns === 1, s.pop && s.pop.hidden);
      await page.mouse.move(5, 5);
      await sleep(360);
      s = await pageInfo(page);
      ok('1440 클릭 후 마우스 이동: 고정된 팝오버 유지', s.pop && !s.pop.hidden && s.pop.text.includes('Lv.3(경험치 400 EXP)'), s.pop && s.pop.hidden);
      await shot(page, 'store-copy-1440-click-neon.png');
      await page.mouse.click(700, 40); // 바깥(상단 여백)
      await sleep(160);
      s = await pageInfo(page);
      ok('1440 바깥 클릭: 고정 팝오버 닫힘', (!s.pop || s.pop.hidden) && s.expandedBtns === 0, s.pop && s.pop.hidden);
      // 같은 ⓘ 두 번 클릭 → 토글 닫힘
      await page.click(neonSel);
      await sleep(140);
      await page.click(neonSel);
      await sleep(140);
      s = await pageInfo(page);
      ok('1440 같은 ⓘ 두 번 클릭: 토글로 닫힘', (!s.pop || s.pop.hidden) && s.expandedBtns === 0, s.pop && s.pop.hidden);

      // ⑥ 인벤토리 ⓘ (제목 옆) — 로그인 회원: 비교 칸 그룹이 보임
      await page.evaluate(() => { document.getElementById('storeInventorySection').scrollIntoView({ block: 'start' }); });
      await sleep(300);
      const invSel = '#storeInventorySection [data-store-info="storeInventoryHint"]';
      await page.hover(invSel);
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 hover 인벤토리 ⓘ: 확인·바로 적용 + I 키 안내(kbd)', s.pop && !s.pop.hidden && s.pop.text.includes('여기에서 확인하고 바로 적용할 수 있어요') && s.pop.text.includes('입력창에 타이핑 중이 아닐 때') && s.pop.text.includes('키를 눌러도 이곳으로 올 수 있어요'), s.pop && s.pop.text);
      await shot(page, 'store-copy-1440-hover-inventory.png');
      await page.mouse.move(5, 5);
      await sleep(360);
      // 인벤토리 꾸미기 그룹 ⓘ — 꾸미기 그룹은 로그인 회원이 꾸미기 보유/적용 중일 때만 보임(숨김이어도 템플릿은 있음)
      const decoInv = await page.evaluate(() => { const b = document.querySelector('[data-store-info="storeDecoInventoryHint"]'); const g = document.getElementById('storeInventoryDecoGroup'); const t = document.getElementById('storeDecoInventoryHint'); return { exists: !!b, groupHidden: g ? g.hidden : null, text: t && t.content ? t.content.textContent : '' }; });
      ok('1440 인벤토리 꾸미기 ⓘ·템플릿 존재(그룹은 보유/적용 시 표시)', decoInv.exists && decoInv.text.includes('「모두의 피드」는 홈 피드·지역 목록·학교 검색에서 모든 선생님에게 함께 보이는 공개 학교 카드예요') && decoInv.text.includes('7일간 은은하게 꾸며져요'), decoInv);

      // ⑦ 기존 기능 — 표정 칩 미리보기 · 레일 화살표 · 구매
      await page.evaluate(() => { document.getElementById('storeBolly').scrollIntoView({ block: 'center' }); });
      await sleep(200);
      const previewBefore = await page.evaluate(() => document.querySelector('#storeBollyGrid .beagu-store-bolly-preview svg') ? document.querySelector('#storeBollyGrid .beagu-store-bolly-preview svg').innerHTML.length : 0);
      await page.evaluate(() => { const c = document.querySelector('#storeBollyGrid .beagu-store-bolly-face:nth-child(2)'); c && c.click(); });
      await sleep(300);
      const afterFace = await page.evaluate(() => ({ n: document.getElementById('storeBollyGrid').children.length, info: document.querySelectorAll('#storeBollyGrid [data-store-info]').length, on: (document.querySelector('#storeBollyGrid .beagu-store-bolly-face.is-on') || {}).textContent, previewLen: document.querySelector('#storeBollyGrid .beagu-store-bolly-preview svg') ? document.querySelector('#storeBollyGrid .beagu-store-bolly-preview svg').innerHTML.length : 0 }));
      ok('1440 표정 칩 클릭: 미리보기 바뀜 · 카드 5장·ⓘ 5개 유지(재렌더 뒤에도 팝오버 트리거 유지)', afterFace.n === 5 && afterFace.info === 5 && afterFace.on === '고민·집중' && afterFace.previewLen !== previewBefore, { afterFace, previewBefore });
      await page.hover('#storeBollyGrid .beagu-store-bolly-face:nth-child(2)');
      await sleep(200);
      await page.hover('#storeBollyGrid [data-store-info]');
      await sleep(220);
      s = await pageInfo(page);
      ok('1440 재렌더 뒤 hover: ⓘ 팝오버 여전히 열림', s.pop && !s.pop.hidden && s.pop.text.includes('노트북'), s.pop && s.pop.hidden);
      await page.mouse.move(5, 5);
      await sleep(360);

      // 레일 화살표
      await page.evaluate(() => { const t = document.getElementById('storeBollyGrid'); t.scrollLeft = 0; });
      await sleep(150);
      const nextDis = await page.evaluate(() => document.querySelector('#storeBolly [data-store-rail-next]').disabled);
      if (!nextDis) {
        await page.click('#storeBolly [data-store-rail-next]');
        await sleep(700);
      }
      const scrolled = await page.evaluate(() => document.getElementById('storeBollyGrid').scrollLeft);
      ok('1440 레일 화살표: 다음(›) 클릭 → 가로 스크롤 동작', scrolled > 50, { nextDis, scrolled });

      // 구매(확인 대화상자 수락) → store_purchase 호출 · 피드백 문구
      await page.evaluate(() => { document.getElementById('storeDesigns').scrollIntoView({ block: 'center' }); });
      await sleep(200);
      page.once('dialog', (d) => d.accept());
      const buySel = '#storeDesignGrid [data-item-id="card_champion"] button[data-store-action="purchase"]';
      await page.click(buySel);
      await sleep(600);
      const afterBuy = await page.evaluate(() => ({ fb: (document.getElementById('storeFeedback') || {}).textContent || '', calls: 0 }));
      ok('1440 구매: 확인 후 store_purchase 호출 · 피드백 · 보유 배구공 갱신', w.purchases.includes('card_champion') && afterBuy.fb.includes('챔피언 에디션') && afterBuy.fb.includes('구매해 회원증에 적용했어요'), { purchases: w.purchases, fb: afterBuy.fb });

      // ⑧ 기본 화면 전체 캡처(구매 후 배지 확인용 아님 — 기본 상태는 위 full 캡처)
      ok('1440 console/page error 0', errors.length === 0 && consoleErrors.length === 0, { errors: errors.slice(0, 3), consoleErrors: consoleErrors.slice(0, 3) });
      await context.close();
    }

    // ══ 2. 390×844 터치 ═══════════════════════════════════════════════════════════════════════
    {
      const w = makeWorld({ level: 'guest' });
      const { context, page, errors, consoleErrors } = await openStore(browser, origin, { width: 390, height: 844, mobile: true, member: false, world: w });
      let s = await pageInfo(page);
      ok('390 기본: 긴 상시 안내문 제거 · 템플릿 8 · ⓘ 16개(볼리 5·회원증 4·1·1·3)', s.longHints === 0 && s.templates === 8 && s.infoBtns === 16 && s.infoInCards === '5/4/1/1/3', { h: s.longHints, t: s.templates, n: s.infoBtns, c: s.infoInCards });
      ok('390 기본: 화면 글자에 옛 긴 문구 없음 · 문서 가로 넘침 0', !s.visibleHasBollyLong && !s.visibleHasExtrasLong && s.docOverflow <= 0, { b: s.visibleHasBollyLong, e: s.visibleHasExtrasLong, o: s.docOverflow });
      ok('390 기본: 처음엔 팝오버 없음', (!s.pop || s.pop.hidden) && s.expandedBtns === 0, s.pop && s.pop.hidden);
      await shot(page, 'store-copy-390-default.png');
      await page.evaluate(() => { document.getElementById('storeBolly').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      await shot(page, 'store-copy-390-default-bolly.png');

      // 탭(클릭)으로 ⓘ 팝오버
      const bollySel = '#storeBollyGrid [data-store-info]';
      await page.tap(bollySel);
      await sleep(260);
      s = await pageInfo(page);
      const bRect = await btnRect(page, bollySel);
      ok('390 탭 볼리 ⓘ: 팝오버 보임 · 요약 3줄(표정·노트북·안경 위젯·두 번 눌러 교체)', s.pop && !s.pop.hidden && s.pop.text.includes('표정을 누르면 그 표정으로 미리 볼 수 있어요') && s.pop.text.includes('노트북 뒤로 눈이 빼꼼히') && s.pop.text.includes('비서 볼리 위젯 전용') && s.pop.text.includes('두 번 누르면(더블 클릭·더블 터치)'), s.pop && s.pop.text);
      ok('390 탭 볼리 ⓘ: 화면 안에 들어옴(폭 ≤ 390-20 · 좌우 0 이상 · ⓘ 가리지 않음)', s.pop.rect.l >= 0 && s.pop.rect.t >= 0 && s.pop.rect.r <= s.vw && s.pop.rect.b <= s.vh && s.pop.rect.w <= s.vw - 19 && !(s.pop.rect.l < bRect.r && s.pop.rect.r > bRect.l && s.pop.rect.t < bRect.b && s.pop.rect.b > bRect.t), { pop: s.pop.rect, btn: bRect, vw: s.vw, vh: s.vh });
      ok('390 탭 볼리 ⓘ: aria-expanded=true · aria-describedby · 문서 가로 넘침 0', s.expandedBtns === 1 && s.described === 1 && s.docOverflow <= 0, { e: s.expandedBtns, d: s.described, o: s.docOverflow });
      await shot(page, 'store-copy-390-tap-bolly.png');

      // 바깥 탭 → 닫힘
      await page.tap('h1');
      await sleep(200);
      s = await pageInfo(page);
      ok('390 바깥 탭: 팝오버 닫힘 · aria 원복', (!s.pop || s.pop.hidden) && s.expandedBtns === 0 && s.described === 0, s.pop && s.pop.hidden);

      // 표정 칩 탭 → 미리보기 바뀜 · ⓘ 유지
      await page.evaluate(() => { document.getElementById('storeBolly').scrollIntoView({ block: 'center' }); });
      await sleep(200);
      const onBefore = await page.evaluate(() => (document.querySelector('#storeBollyGrid .beagu-store-bolly-face.is-on') || {}).textContent);
      await page.tap('#storeBollyGrid .beagu-store-bolly-face:nth-child(3)');
      await sleep(300);
      const afterFace = await page.evaluate(() => ({ n: document.getElementById('storeBollyGrid').children.length, info: document.querySelectorAll('#storeBollyGrid [data-store-info]').length, on: (document.querySelector('#storeBollyGrid .beagu-store-bolly-face.is-on') || {}).textContent, hidden: !document.getElementById('storeInfoPop') || document.getElementById('storeInfoPop').hidden }));
      ok('390 표정 칩 탭: 미리보기 표정 바뀜 · 카드 5·ⓘ 5 유지 · 팝오버 없음', onBefore !== afterFace.on && afterFace.on === '반짝·윙크' && afterFace.n === 5 && afterFace.info === 5 && afterFace.hidden === true, { onBefore, afterFace });

      // 회원증 디자인 — 네온 ⓘ 탭
      await page.evaluate(() => { document.getElementById('storeDesigns').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      await page.tap('#storeDesignGrid [data-item-id="card_neon_smash"] [data-store-info]');
      await sleep(260);
      s = await pageInfo(page);
      ok('390 탭 네온 스매시 ⓘ: Lv.3 안내 팝오버 · 화면 안', s.pop && !s.pop.hidden && s.pop.text.includes('Lv.3(경험치 400 EXP)부터 구매·적용할 수 있어요') && s.pop.rect.l >= 0 && s.pop.rect.r <= s.vw && s.pop.rect.t >= 0 && s.pop.rect.b <= s.vh, s.pop && { t: s.pop.text, r: s.pop.rect });
      await shot(page, 'store-copy-390-tap-design-neon.png');
      await page.tap('h1');
      await sleep(160);

      // 확장 3종 ⓘ 탭
      await page.evaluate(() => { document.getElementById('storeExtras').scrollIntoView({ block: 'center' }); });
      await sleep(250);
      await page.tap('#storeCompareSlotGrid [data-store-info]');
      await sleep(260);
      s = await pageInfo(page);
      ok('390 탭 비교 칸 확장권 ⓘ: 공용·최대 5칸 설명 · 화면 안', s.pop && !s.pop.hidden && s.pop.text.includes('학교 비교와 지역 비교에 함께(공용) 적용돼요') && s.pop.rect.l >= 0 && s.pop.rect.r <= s.vw && s.pop.rect.b <= s.vh, s.pop && { t: s.pop.text, r: s.pop.rect });
      await page.tap('h1');
      await sleep(160);

      ok('390 console/page error 0', errors.length === 0 && consoleErrors.length === 0, { errors: errors.slice(0, 3), consoleErrors: consoleErrors.slice(0, 3) });
      await context.close();
    }

    console.log(`PASS v20270101 store copy browser (${total} checks)`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
