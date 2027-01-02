'use strict';
/*
 * 2027-01-03 로컬 — 회원증 「카톡 나에게 저장」 실측 (Playwright, 로컬 모의 서버·모의 API)
 *  ① 데스크탑 1440: 버튼 노출(높이 ≥44px, 회원번호 상자 바로 아래·카드 안), 클릭 시 클립보드 복사 + 안내 토스트.
 *     복사 글에 회원번호·https://baeguindex.com/·보관 안내 포함, 토큰·추천/초대 코드 없음. 공유 시트는 부르지 않음.
 *  ② 모바일 390: navigator.share({ title, text, url })로 공유 → 실패하면 클립보드 + 토스트 → 취소(AbortError)는 복사 안 함.
 *  ③ 빈 회원번호 가드: 비회원(빈 회원증 미리보기 잠금) · 회원번호 발급 전(버튼 숨김)에서는 공유/복사 0건.
 *  ④ Lv.0 레거시 회원증이 쓰는 공용 저장 동작(window.BeaguMemberKakaoSave)도 같은 글을 복사한다.
 * usage: BEAGU_SHOTS=경로 node tests/v20270103-kakao-save-browser.cjs
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-03/kakao-save';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
const TOKEN = 'b'.repeat(64);
const MEMBER_ID = '11111111-1111-4111-8111-111111111111';
const CODE = 'K7M9Q2X4T8';
const REFERRAL = 'R2X9K4M7Q1';
const SITE_INVITE = 'BCDFGHJKLM';
const SITE_URL = 'https://baeguindex.com/';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); ok('스크린샷 ' + name, fs.existsSync(path.join(SHOTS, name))); };

const SUPABASE_STUB = `window.supabase = { createClient: function () {
  function builder() { var b = { select: function () { return b; }, eq: function () { return b; }, neq: function () { return b; }, order: function () { return b; }, limit: function () { return b; }, range: function () { return b; },
      maybeSingle: function () { return Promise.resolve({ data: null, error: null }); },
      single: function () { return Promise.resolve({ data: null, error: null }); },
      then: function (res) { return Promise.resolve({ data: [], error: null, count: 0 }).then(res); } }; return b; }
  return { from: function () { return builder(); }, auth: { getSession: function () { return Promise.resolve({ data: { session: null }, error: null }); }, getUser: function () { return Promise.resolve({ data: { user: null }, error: null }); } },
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

const initMember = `try { localStorage.setItem('beagu-member-login-session-v2', '${TOKEN}'); localStorage.setItem('beagu-level-session-v1', '${TOKEN}'); localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({done:true, closedAt:'2027-01-03T00:00:00Z', step:0, reason:'test'})); } catch (_) {}`;
const initGuest = `try { localStorage.removeItem('beagu-member-login-session-v2'); localStorage.removeItem('beagu-level-session-v1'); localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({done:true, closedAt:'2027-01-03T00:00:00Z', step:0, reason:'test'})); } catch (_) {}`;

function pointsSummary(w) {
  return {
    ok: true, level: w.level, effective_level: w.level, exp_points: w.level >= 1 ? 100 : 0, earned_points: w.level >= 1 ? 100 : 0, total_points: w.level >= 1 ? 100 : 0,
    personal_code: w.code, referral_code: w.level >= 1 ? REFERRAL : null, next_level: w.level < 2 ? w.level + 1 : null, points_to_next: 100,
    policy: { lv1_threshold: 100, lv2_threshold: 200 }, stages: [],
    ledger: w.level >= 1 ? [{ reason_code: 'SURVEY_STAGE1', points: 100, exp_points: 100, created_at: '2027-01-02T02:00:00Z' }] : [], entries: [],
    referrals: { code: w.level >= 1 ? REFERRAL : null, valid_count: 0 },
  };
}

async function setupRoutes(page, w) {
  await page.route('**/*', async (route) => {
    const req = route.request(); const url = req.url();
    if (url.startsWith('http://127.0.0.1')) return route.continue();
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey, authorization, x-beagu-session', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    if (url.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: SUPABASE_STUB });
    if (url.includes('html2canvas')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: 'window.html2canvas=function(){return Promise.resolve(document.createElement("canvas"))};' });
    if (url.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: '' });
    if (url.includes('fonts.gstatic.com')) return route.fulfill({ status: 204, body: '' });
    if (url.startsWith(LEVEL_API)) {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (_) {}
      w.calls[body.action] = (w.calls[body.action] || 0) + 1;
      if (body.action === 'verify') return json({ level: w.level, expLevel: w.level, accountLevel: w.level, authKind: 'personal', memberId: MEMBER_ID, provisional: false });
      if (body.action === 'points_summary') return json(pointsSummary(w));
      if (body.action === 'member_number') {
        if (w.issueFail) return json({ error: 'MEMBER_NUMBER_UNAVAILABLE' }, 503);
        return json({ ok: true, member_id: MEMBER_ID, personal_code: w.issueCode, earned_points: 100, level: w.level });
      }
      if (body.action === 'referral_code') return json({ ok: true, code: REFERRAL });
      if (body.action === 'site_invite') return json({ ok: true, code: SITE_INVITE });
      if (body.action === 'store_summary') return json({ ok: true, level: w.level, total_points: 100, items: [], equipped_item_id: '', equipped_bolly_skin: 'bolly_base', compare_slots: 2, compare_slot_unlocks: 0, question_tickets: 0, feed_card_decoration_placements: [] });
      if (body.action === 'daily_attendance') return json({ ok: true, awarded: false, outcome: 'already_attended', day: '2027-01-03', delta: 0, exp: 0, total_points: 100 });
      return json({ ok: true, schools: [], total: 0, rows: [], items: [] });
    }
    if (url.includes('/functions/v1/')) return json({ ok: true, status: 'ok', items: [], notices: [], level: 0, rows: [], schools: [], total: 0, message: '', answer_links: [], follow_ups: [], question: null });
    if (url.includes('supabase.co/rest/v1/')) return json([]);
    return route.abort();
  });
}

async function openPage(browser, origin, { width, height, mobile = false, member = true, w = {} } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, ...(mobile ? { userAgent: ANDROID_UA } : {}) });
  await context.addInitScript(member ? initMember : initGuest);
  await context.addInitScript(() => {
    window.__copied = [];
    window.__shared = [];
    window.__shareMode = 'resolve';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (v) => { window.__copied.push(String(v)); } } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data) => {
      window.__shared.push(Object.assign({}, data));
      if (window.__shareMode === 'abort') throw new DOMException('cancelled', 'AbortError');
      if (window.__shareMode === 'reject') throw new DOMException('denied', 'NotAllowedError');
    } });
    window.confirm = () => true;
  });
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const errors = [], consoleErrors = [];
  page.on('pageerror', (e) => { errors.push(e.message); if (process.env.DEBUG_ERR) console.log('PAGEERROR', e.message, e.stack); });
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  const state = Object.assign({ calls: {}, level: 1, code: CODE, issueFail: false, issueCode: 'NEWCODE1234' }, w);
  await setupRoutes(page, state);
  await page.goto(origin + '/member-card.html', { waitUntil: 'load' });
  return { context, page, errors, consoleErrors, w: state };
}

const assertCopiedText = (text, code, width) => {
  ok(`${width} 복사 글에 회원번호 포함`, text.includes('회원번호: ' + code) && text.includes(code), text);
  ok(`${width} 복사 글에 사이트 주소 포함`, text.includes(SITE_URL), text);
  ok(`${width} 복사 글에 보관 안내·공유 금지 포함`, text.includes('다른 기기에서 배구지수 회원증') && text.includes('남에게 공유하지 마세요'), text);
  ok(`${width} 복사 글에 토큰·세션 비밀값 없음`, !text.includes(TOKEN) && !text.includes('beagu-level-session') && !text.includes('beagu-member-login-session'), text);
  ok(`${width} 복사 글에 초대·추천 코드 없음`, !text.includes(REFERRAL) && !text.includes(SITE_INVITE) && !text.includes('ref=') && !text.includes('site_ref') && !text.includes(MEMBER_ID), text);
};

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ── ① 데스크탑 1440 — 회원(Lv.1) ────────────────────────────────────────────────────────
    {
      const width = 1440;
      const { context, page, errors, consoleErrors, w } = await openPage(browser, origin, { width, height: 900, mobile: false, member: true });
      await page.waitForFunction(() => { const app = document.getElementById('memberCardApp'); return app && !app.hidden && document.getElementById('memberCardNumber').textContent === 'K7M9Q2X4T8'; });
      const btn = page.locator('#saveMemberCardKakao');
      ok('1440 버튼 보임', await btn.isVisible(), await btn.count());
      ok('1440 버튼 글자 「카톡 나에게 저장」', (await btn.innerText()).includes('카톡 나에게 저장'), await btn.innerText());
      ok('1440 버튼이 카드 안(#memberCardCapture)', await page.locator('#memberCardCapture #saveMemberCardKakao').count() === 1);
      const geom = await page.evaluate(() => {
        const b = document.getElementById('saveMemberCardKakao').getBoundingClientRect();
        const n = document.getElementById('memberCardNumberBox').getBoundingClientRect();
        const c = document.getElementById('memberCardCapture').getBoundingClientRect();
        const row = document.getElementById('memberCardKakaoRow');
        return { bw: b.width, bh: b.height, bTop: b.top, bBottom: b.bottom, nBottom: n.bottom, cTop: c.top, cBottom: c.bottom, rowHidden: row.hidden, scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
      });
      ok('1440 버튼 높이 ≥44px · 너비 충분', geom.bh >= 44 && geom.bw >= 44, geom);
      ok('1440 버튼은 회원번호 상자 바로 아래(카드 안)', geom.bTop >= geom.nBottom - 1 && geom.bBottom <= geom.cBottom && geom.rowHidden === false, geom);
      ok('1440 가로 넘침 0', geom.scrollW <= geom.innerW + 1, geom);
      await shot(page, 'desktop-1440-member-card.png');
      await btn.click();
      await page.waitForFunction(() => { const t = document.getElementById('memberCardKakaoToast'); return t && !t.hidden && t.textContent.includes('회원번호를 복사했어요'); });
      const copied = await page.evaluate(() => window.__copied.slice());
      ok('1440 클릭 → 클립보드 1회 복사', copied.length === 1, copied);
      assertCopiedText(copied[0], CODE, '1440');
      ok('1440 데스크탑은 공유 시트를 부르지 않는다', await page.evaluate(() => window.__shared.length) === 0);
      const toast = await page.locator('#memberCardKakaoToast').innerText();
      ok('1440 토스트: 붙여 넣어 저장 안내', toast.includes("회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요!"), toast);
      ok('1440 토스트 화면 안·넘침 없음', await page.evaluate(() => { const r = document.getElementById('memberCardKakaoToast').getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 2; }));
      ok('1440 상태 문구도 복사 안내', (await page.locator('#memberCardStatus').innerText()).includes("회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요."), await page.locator('#memberCardStatus').innerText());
      ok('1440 console/page error 0', errors.length === 0 && consoleErrors.length === 0, { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });
      await context.close();
    }

    // ── ② 모바일 390 — 회원(Lv.1): 공유 → 실패 시 복사 → 취소 ─────────────────────────────────
    {
      const width = 390;
      const { context, page, errors, consoleErrors } = await openPage(browser, origin, { width, height: 844, mobile: true, member: true });
      await page.waitForFunction(() => { const app = document.getElementById('memberCardApp'); return app && !app.hidden && document.getElementById('memberCardNumber').textContent === 'K7M9Q2X4T8'; });
      const btn = page.locator('#saveMemberCardKakao');
      ok('390 버튼 보임', await btn.isVisible());
      const geom = await page.evaluate(() => {
        const b = document.getElementById('saveMemberCardKakao').getBoundingClientRect();
        const n = document.getElementById('memberCardNumberBox').getBoundingClientRect();
        return { bw: b.width, bh: b.height, bTop: b.top, nBottom: n.bottom, scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
      });
      ok('390 버튼 높이 ≥44px · 너비 충분', geom.bh >= 44 && geom.bw >= 44, geom);
      ok('390 버튼은 회원번호 상자 아래', geom.bTop >= geom.nBottom - 1, geom);
      ok('390 가로 넘침 0', geom.scrollW <= geom.innerW + 1, geom);
      await shot(page, 'mobile-390-member-card.png');

      // ②-a 공유 시트 성공
      await btn.click();
      await page.waitForFunction(() => window.__shared.length === 1 && document.getElementById('memberCardStatus').textContent.includes('보낼 곳으로 저장했어요'));
      const shared = await page.evaluate(() => window.__shared.slice());
      ok('390 공유 1회: title·text·url', shared.length === 1 && shared[0].title === '배구지수 내 회원번호 보관용' && shared[0].url === SITE_URL, shared[0]);
      ok('390 공유 text에 회원번호·보관 안내', shared[0].text.includes('회원번호: ' + CODE) && shared[0].text.includes('남에게 공유하지 마세요'), shared[0].text);
      ok('390 공유 text에 토큰·초대 코드 없음', !shared[0].text.includes(TOKEN) && !shared[0].text.includes(REFERRAL) && !shared[0].text.includes('ref=') && !shared[0].text.includes(MEMBER_ID), shared[0].text);
      ok('390 공유 성공 시 클립보드 복사 없음', await page.evaluate(() => window.__copied.length) === 0);
      await page.waitForFunction(() => !document.getElementById('saveMemberCardKakao').disabled);

      // ②-b 공유 실패 → 클립보드 + 토스트(스크린샷)
      await page.evaluate(() => { window.__shareMode = 'reject'; });
      await btn.click();
      await page.waitForFunction(() => { const t = document.getElementById('memberCardKakaoToast'); return t && !t.hidden && t.textContent.includes('회원번호를 복사했어요'); });
      const copied = await page.evaluate(() => window.__copied.slice());
      ok('390 공유 실패 → 클립보드 복사 1회', copied.length === 1, copied);
      assertCopiedText(copied[0], CODE, '390');
      ok('390 복사 토스트 노출', (await page.locator('#memberCardKakaoToast').innerText()).includes("회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요!"), await page.locator('#memberCardKakaoToast').innerText());
      ok('390 토스트 화면 안·넘침 없음', await page.evaluate(() => { const t = document.getElementById('memberCardKakaoToast'); const r = t.getBoundingClientRect(); return !t.hidden && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 2; }));
      await page.waitForTimeout(300);
      await shot(page, 'mobile-390-toast.png');
      await page.waitForFunction(() => !document.getElementById('saveMemberCardKakao').disabled);

      // ②-c 사용자가 공유를 취소(AbortError) → 복사하지 않고 취소 안내만
      await page.evaluate(() => { window.__shareMode = 'abort'; });
      await btn.click();
      await page.waitForFunction(() => document.getElementById('memberCardStatus').textContent.includes('저장을 취소했어요'));
      ok('390 공유 취소 → 클립보드 복사 안 함', await page.evaluate(() => window.__copied.length) === 1);
      ok('390 공유 취소 → 공유 호출은 3회째', await page.evaluate(() => window.__shared.length) === 3);
      await page.waitForFunction(() => !document.getElementById('saveMemberCardKakao').disabled);

      // ②-d 공유 미지원 → 클립보드 + 토스트
      await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); });
      await btn.click();
      await page.waitForFunction(() => window.__copied.length === 2 && document.getElementById('memberCardKakaoToast').textContent.includes('회원번호를 복사했어요'));
      assertCopiedText(await page.evaluate(() => window.__copied.at(-1)), CODE, '390');
      await page.waitForFunction(() => !document.getElementById('saveMemberCardKakao').disabled);

      ok('390 console/page error 0', errors.length === 0 && consoleErrors.length === 0, { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });
      await context.close();
    }

    // ── ③ 빈 회원번호 가드 — 비회원(빈 회원증 미리보기) ──────────────────────────────────────────
    {
      const { context, page, errors, consoleErrors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, member: false });
      await page.waitForFunction(() => !document.getElementById('memberCardGuest').hidden);
      ok('비회원: 빈 회원증 미리보기 보임', await page.locator('#memberCardEmptyPreview').isVisible());
      ok('비회원: 실제 「카톡 나에게 저장」 버튼은 숨김', await page.locator('#saveMemberCardKakao').isHidden() && await page.locator('#memberCardKakaoRow').isHidden());
      const locked = page.locator('#memberCardEmptyPreview .beagu-mc-kakao-btn.is-disabled');
      ok('비회원: 빈 회원증에 잠긴 버튼 표시', await locked.count() === 1 && await locked.isVisible() && (await locked.innerText()).includes('카톡 나에게 저장'));
      ok('비회원: 잠긴 버튼 안내 문구', (await page.locator('#memberCardEmptyPreview .beagu-mc-kakao-note').innerText()).includes('회원번호를 만들면 열려요'));
      await locked.click({ force: true }).catch(() => {});
      ok('비회원: 잠긴 버튼 눌러도 공유·복사 0건', await page.evaluate(() => window.__shared.length === 0 && window.__copied.length === 0));
      const helperEmpty = await page.evaluate(async () => {
        const results = [];
        results.push(await window.BeaguMemberKakaoSave({ code: '' }));
        results.push(await window.BeaguMemberKakaoSave({ code: '—' }));
        results.push(await window.BeaguMemberKakaoSave({ code: '회원번호 확인 중' }));
        return results;
      });
      ok('빈 회원번호 공용 저장 → 모두 false·부작용 0', helperEmpty.every((r) => r === false) && await page.evaluate(() => window.__shared.length === 0 && window.__copied.length === 0), helperEmpty);
      ok('비회원 console/page error 0', errors.length === 0 && consoleErrors.length === 0, { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });
      await context.close();
    }

    // ── ④ 회원번호 발급 전(빈 코드·member_number 실패) — 버튼 숨김, 발급 뒤 열림 ──────────────────
    {
      const { context, page, errors, consoleErrors, w } = await openPage(browser, origin, { width: 1440, height: 900, mobile: false, member: true, w: { code: '', issueFail: true } });
      await page.waitForFunction(() => { const b = document.getElementById('memberNumberIssueBtn'); return b && !b.hidden; });
      ok('빈 코드: 카드가 열렸지만 회원번호 없음', await page.locator('#memberCardApp').isVisible() && await page.locator('#memberCardNumber').isHidden());
      ok('빈 코드: 「카톡 나에게 저장」 줄 숨김·버튼 숨김', await page.locator('#memberCardKakaoRow').isHidden() && await page.locator('#saveMemberCardKakao').isHidden());
      await page.evaluate(() => { document.getElementById('saveMemberCardKakao').click(); });
      ok('빈 코드: 버튼 강제 클릭도 공유·복사 0건', await page.evaluate(() => window.__shared.length === 0 && window.__copied.length === 0));
      ok('빈 코드: 공용 저장도 false', await page.evaluate(async () => (await window.BeaguMemberKakaoSave({ code: '' })) === false));

      // 발급 성공 → 번호가 생기고 버튼이 열린다
      w.issueFail = false;
      await page.locator('#memberNumberIssueBtn').click();
      await page.waitForFunction(() => document.getElementById('memberCardNumber').textContent === 'NEWCODE1234');
      ok('발급 후: 버튼 줄 보임·버튼 활성', await page.locator('#memberCardKakaoRow').isVisible() && await page.locator('#saveMemberCardKakao').isEnabled());
      await page.locator('#saveMemberCardKakao').click();
      await page.waitForFunction(() => window.__copied.length === 1);
      assertCopiedText(await page.evaluate(() => window.__copied.at(-1)), 'NEWCODE1234', '발급 후');
      ok('발급 후 복사 글에 옛 빈 코드 없음', !(await page.evaluate(() => window.__copied.at(-1))).includes('회원번호: —'));
      ok('발급 후 page error 0 · 콘솔 오류는 모의 503(회원번호 발급 실패) 1건뿐', errors.length === 0 && consoleErrors.every((m) => /Failed to load resource/.test(m)), { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });

      // ④-b Lv.0 레거시 회원증이 쓰는 공용 저장 동작(같은 글을 복사한다)
      const legacy = await page.evaluate(async () => (await window.BeaguMemberKakaoSave({ code: 'ABCDEFGHJK' })));
      ok('공용 저장(레거시 Lv.0 경로): true·복사 1회 추가', legacy === true && await page.evaluate(() => window.__copied.length) === 2);
      assertCopiedText(await page.evaluate(() => window.__copied.at(-1)), 'ABCDEFGHJK', '공용 저장');
      await context.close();
    }

    console.log(`PASS v20270103 kakao save browser (${total} checks)`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
