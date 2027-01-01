'use strict';
/*
 * 2027-01-01 로컬 후보 — 지역·교육지원청 비교 하단 「✨ 맞춤형 AI 상담사」 (#regionCompareAiPanel, Lv.2 제한) Playwright 실측.
 *   - 비로그인·Lv.1: 잠금 표시(🔒 AI 지역 비교하기 · data-locked · aria-disabled · 🔒 Lv.2부터)와 Lv.2 안내, 클릭 시 참여 대화상자
 *   - Lv.2: 지역 2개 이상 → 버튼 활성 → 클릭 → 클립보드(스텁)로 프롬프트 전달 · 지역명·값·「아래에 알고 싶은 점을 적어 주세요」 포함 · NaN/undefined 없음
 *   - 클립보드 실패 → textarea 폴백 노출·상태 안내, 문항별 상세 불러오면 프롬프트에 문항 포함(연도 탭 전환 반영)
 *   - 선택 변화(제거·추가)·레벨 변화(로그아웃)로 상태 초기화·버튼/힌트 갱신, 자료 없는 지역은 「자료 없음」(0 아님)
 *   - 390×844 · 1440×900 가로 넘침 0 · console error 0 · pageerror 0
 * usage: node tests/v20270101-region-compare-ai-browser.cjs   (BEAGU_SHOTS=/경로 를 주면 전·후 스크린샷 저장)
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const SHOTS = process.env.BEAGU_SHOTS || '';
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };
const shotEl = async (page, sel, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.locator(sel).screenshot({ path: path.join(SHOTS, name) }); };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};

const TOKEN_LV2 = 'a'.repeat(64);const TOKEN_LV1 = 'b'.repeat(64);
const LEVEL_BY_TOKEN = { [TOKEN_LV2]: 2, [TOKEN_LV1]: 1 };

const FAKE_SUPABASE = `
window.supabase = { createClient: function () {
  return {
    auth: { getSession: async function () { return { data: { session: null } }; }, onAuthStateChange: function(){ return { data:{ subscription:{ unsubscribe(){} } } }; } },
    from: function () { return { select: function(){ return this; }, eq: function(){ return this; }, in: function(){ return this; }, limit: function(){ return this; }, order: function(){ return this; }, range: function(){ return this; }, then: function(r){ return Promise.resolve({data:[],error:null}).then(r); } }; },
    functions: { invoke: async function(){ return { data: {}, error: null }; } },
    rpc: async function(){ return { data: [], error: null }; },
    channel: function(){ return { on: function(){ return this; }, subscribe: function(){ return this; } }; },
    removeChannel: function(){}, removeAllChannels: function(){},
    storage: { from: function(){ return { getPublicUrl: function(){ return { data: { publicUrl: '' } }; } }; } }
  };
} };`;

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

// 공개 학교 명부 정적 파일은 7일이 지나면 DB 복구 경로로 간다 — 시험에서는 생성 시각만 지금으로 맞춰 그대로 쓴다(내용은 실제 파일).
const SCHOOL_DIRECTORY = JSON.parse(fs.readFileSync(path.join(root, 'data/public-compare-school-directory-v1.json'), 'utf8'));
SCHOOL_DIRECTORY.generated_at = new Date().toISOString();

async function openPage(browser, origin, opts) {
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height || 844 },
    hasTouch: !!opts.mobile, isMobile: !!opts.mobile, reducedMotion: 'reduce'
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true }));
      localStorage.setItem('beagu-bolly-quiet-v1', '1');
    } catch (e) { /* noop */ }
  });
  if (opts.token) await context.addInitScript(t => {
    try { localStorage.setItem('beagu-level-session-v1', t); localStorage.setItem('beagu-member-login-session-v2', t); } catch (e) { /* noop */ }
  }, opts.token);
  await context.addInitScript({ content: FAKE_SUPABASE });
  // 클립보드 스텁: 성공/실패를 시험에서 바꿔 가며 지역 AI 복사 경로를 결정적으로 확인한다.
  await context.addInitScript(() => {
    window.__regionAiClipboard = { mode: 'ok', text: '', calls: 0 };
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        get() {
          return {
            writeText(text) {
              window.__regionAiClipboard.calls += 1;
              if (window.__regionAiClipboard.mode === 'fail') return Promise.reject(new Error('denied'));
              window.__regionAiClipboard.text = String(text);
              return Promise.resolve();
            }
          };
        }
      });
    } catch (e) { /* noop */ }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 300)); });
  page.setDefaultTimeout(25000);
  const slots = opts.slots || 2;
  await page.route('**/*', route => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) {
      if (u.pathname === '/data/public-compare-school-directory-v1.json') return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(SCHOOL_DIRECTORY) });
      return route.continue();
    }
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.hostname.endsWith('.supabase.co')) {
      const token = String(request.headers()['x-beagu-session'] || '').trim();
      const level = LEVEL_BY_TOKEN[token] || 0;
      let body = null; try { body = JSON.parse(request.postData() || '{}'); } catch (e) { /* noop */ }
      const action = body && body.action;
      const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
      if (action === 'verify') return json({ ok: true, level, provisional: false, authKind: 'legacy', memberId: null, expLevel: level, accountLevel: level });
      if (action === 'store_summary') return json({ ok: true, compare_slots: slots, compare_slot_unlocks: Math.max(0, slots - 2) });
      if (action === 'points_summary') return json({ ok: true, level, exp: 200, exp_points: 200, balls: 100, total_points: 100, member_number: '6HH5R7NEKQ' });
      if (action === 'stay_ball_award') return json({ ok: true, awarded: false });
      return json({ ok: true });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  const url = origin + '/statistics.html?mode=region&regions=' + encodeURIComponent(opts.regions.join(','));
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  return { context, page, errors };
}

const aiState = page => page.evaluate(() => {
  const q = id => document.getElementById(id);
  const panel = q('regionCompareAiPanel'), copy = q('regionCompareAiCopy'), hint = q('regionCompareAiCopyHint');
  const status = q('regionCompareAiStatus'), handoff = q('regionCompareAiHandoff'), fb = q('regionCompareAiFallback'), lvl = q('regionCompareAiLevel');
  const rect = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const vis = el => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const overlay = q('beaguParticipationOverlay');
  return {
    panelVisible: vis(panel), panelRect: rect(panel),
    tableRect: rect(q('regionCompareTable')), questionsPanelRect: rect(q('regionQuestionsPanel')), notesRect: rect(q('regionCompareNotes')),
    copyText: copy.textContent.trim(), locked: copy.dataset.locked, ariaDisabled: copy.getAttribute('aria-disabled'), disabled: copy.disabled,
    copyVisible: vis(copy), tabIndex: copy.tabIndex,
    level: lvl.textContent.trim(), hint: hint.textContent.trim(), status: status.textContent.trim(),
    statusRole: status.getAttribute('role'), statusLive: status.getAttribute('aria-live'), describedBy: copy.getAttribute('aria-describedby'),
    handoffVisible: vis(handoff), handoffLinks: [...handoff.querySelectorAll('a')].map(a => a.getAttribute('href')),
    fallbackVisible: vis(fb), fallbackLen: fb.value.length, fallbackAria: fb.getAttribute('aria-label'), fallbackReadonly: fb.readOnly,
    dialogOpen: !!overlay && !overlay.hidden,
    regions: (window.BeaguRegionCompare && window.BeaguRegionCompare.state.selected) || [],
    slots: (window.BeaguCompareSlots && window.BeaguCompareSlots.slots) || 0,
    tableRows: document.querySelectorAll('#regionCompareTable tbody tr').length,
    resultsVisible: vis(q('regionCompareResults')),
    access: window.BeaguStatisticsCompare && typeof window.BeaguStatisticsCompare.compareAiAccess === 'function' ? window.BeaguStatisticsCompare.compareAiAccess() : null,
    aiLoaded: !!window.BeaguRegionCompareAi,
    clipboard: { calls: window.__regionAiClipboard.calls, len: window.__regionAiClipboard.text.length },
    overflow: document.documentElement.scrollWidth - window.innerWidth
  };
});
const clipText = page => page.evaluate(() => window.__regionAiClipboard.text);
const payloadOf = text => {
  const start = text.indexOf('===== 비교 데이터');
  assert.ok(start >= 0, 'data marker');
  const jsonStart = text.indexOf('\n', start) + 1;
  const end = text.indexOf('\n\n===== 아래에 알고 싶은 점을 적어 주세요 =====');
  assert.ok(end > jsonStart, 'tail marker');
  return JSON.parse(text.slice(jsonStart, end));
};

async function waitReady(page) {
  await page.waitForFunction(() => window.BeaguRegionCompare && window.BeaguRegionCompare.state.directoryStatus === 'ready' &&
    document.querySelectorAll('#regionCompareTable tbody tr').length > 3 && !!window.BeaguStatisticsCompare &&
    typeof window.BeaguStatisticsCompare.compareAiAccess === 'function' && !!window.BeaguRegionCompareAi, null, { timeout: 25000 });
  await page.waitForTimeout(200);
}

async function clickCopy(page) {
  await page.evaluate(() => document.getElementById('regionCompareAiCopy').click());
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) {
      const mobile = width <= 768;
      const tag = width + 'px ';

      /* ── A. 비로그인: 잠금 안내 · 비교 표는 그대로 공개 ───────────────────── */
      {
        const { context, page, errors } = await openPage(browser, origin, { width, height: mobile ? 844 : 900, mobile, regions: ['national', '부산'] });
        try {
          await waitReady(page);
          const s = await aiState(page);
          ok(tag + 'guest: 지역 2개 선택 · 비교 표 표시', JSON.stringify(s.regions) === JSON.stringify(['national', '부산']) && s.tableRows > 10 && s.resultsVisible, s);
          ok(tag + 'guest: AI 패널 표시 · 위치는 결과 표·문항 패널 아래', s.panelVisible && s.panelRect.t >= s.questionsPanelRect.b - 1 && s.panelRect.t >= s.tableRect.t && s.panelRect.b <= s.notesRect.t + 1, { panel: s.panelRect, q: s.questionsPanelRect, notes: s.notesRect });
          ok(tag + 'guest: 잠금 표시(🔒 · data-locked · aria-disabled · 🔒 Lv.2부터)', s.copyText === '🔒 AI 지역 비교하기' && s.locked === 'true' && s.ariaDisabled === 'true' && s.level === '🔒 Lv.2부터', s);
          ok(tag + 'guest: 힌트에 Lv.2 안내', s.hint.includes('Lv.2 인증 후 이용할 수 있습니다') && s.hint.includes('챌린지에서 Lv.2에 도전하세요'), s.hint);
          ok(tag + 'guest: handoff·fallback 숨김 · 접근성(role=status·aria-live·aria-describedby·aria-label)', !s.handoffVisible && !s.fallbackVisible && s.statusRole === 'status' && s.statusLive === 'polite' && s.describedBy === 'regionCompareAiCopyHint' && !!s.fallbackAria && s.fallbackReadonly === true, s);
          ok(tag + 'guest: compareAiAccess 허용 아님 · 레벨 0', s.access && s.access.allowed === false && s.access.level === 0, s.access);
          ok(tag + 'guest: 가로 넘침 0', s.overflow <= 0, s.overflow);
          await page.locator('#regionCompareAiPanel').scrollIntoViewIfNeeded();
          await shot(page, width + '-guest-locked.png');
          await shotEl(page, '#regionCompareAiPanel', width + '-guest-panel.png');
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.trim().length > 0);
          const after = await aiState(page);
          ok(tag + 'guest: 클릭 → Lv.2 인증 안내 문구', after.status === 'Lv.2 인증 후 이용할 수 있습니다. 챌린지에서 Lv.2에 도전하세요.', after.status);
          ok(tag + 'guest: 클릭 → 참여 대화상자 열림 · 클립보드 호출 없음', after.dialogOpen === true && after.clipboard.calls === 0 && after.fallbackLen === 0, { dialog: after.dialogOpen, clip: after.clipboard });
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.getElementById('beaguParticipationOverlay').hidden === true);
          ok(tag + 'guest: console error·pageerror 0', errors.length === 0, errors.slice(0, 4));
        } finally { await context.close(); }
      }

      /* ── B. Lv.1: 같은 잠금 · Lv.2 승급 카드 표시 ───────────────────────── */
      {
        const { context, page, errors } = await openPage(browser, origin, { width, height: mobile ? 844 : 900, mobile, token: TOKEN_LV1, regions: ['national', '부산'] });
        try {
          await waitReady(page);
          await page.waitForFunction(() => window.BeaguStatisticsCompare.compareAiAccess().level === 1, null, { timeout: 15000 });
          const s = await aiState(page);
          ok(tag + 'Lv.1: compareAiAccess level 1 · allowed false', s.access.level === 1 && s.access.allowed === false, s.access);
          ok(tag + 'Lv.1: 잠금 표시 유지', s.copyText === '🔒 AI 지역 비교하기' && s.locked === 'true' && s.ariaDisabled === 'true' && s.level === '🔒 Lv.2부터' && s.hint.includes('Lv.2 인증 후 이용할 수 있습니다') && !s.handoffVisible, s);
          ok(tag + 'Lv.1: 비교 표는 그대로 공개', s.tableRows > 10 && s.resultsVisible, s.tableRows);
          ok(tag + 'Lv.1: 가로 넘침 0', s.overflow <= 0, s.overflow);
          await page.locator('#regionCompareAiPanel').scrollIntoViewIfNeeded();
          await shot(page, width + '-lv1-locked.png');
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('Lv.2 인증 후'));
          ok(tag + 'Lv.1: 클릭 → Lv.2 안내', (await aiState(page)).status === 'Lv.2 인증 후 이용할 수 있습니다. 챌린지에서 Lv.2에 도전하세요.');
          await page.keyboard.press('Escape');
          await page.waitForTimeout(100);
          ok(tag + 'Lv.1: console error·pageerror 0', errors.length === 0, errors.slice(0, 4));
        } finally { await context.close(); }
      }

      /* ── C. Lv.2: 활성 → 복사 → 폴백 → 문항 상세 → 선택 변화 → 로그아웃 ───────── */
      {
        const { context, page, errors } = await openPage(browser, origin, { width, height: mobile ? 844 : 900, mobile, token: TOKEN_LV2, slots: 3, regions: ['national', '부산', '부산/부산광역시동래교육지원청'] });
        try {
          await waitReady(page);
          await page.waitForFunction(() => window.BeaguCompareSlots.slots === 3 && window.BeaguRegionCompare.state.selected.length === 3 && window.BeaguStatisticsCompare.compareAiAccess().allowed === true, null, { timeout: 15000 });
          await page.waitForTimeout(150);
          let s = await aiState(page);
          ok(tag + 'Lv.2: 3개 지역(전국·부산·동래교육지원청) · allowed true', s.access.allowed === true && s.access.level === 2 && s.regions.length === 3, { access: s.access, regions: s.regions });
          ok(tag + 'Lv.2: 버튼 활성(✨ AI 지역 비교하기 · data-locked=false · disabled=false · LV.2)', s.copyText === '✨ AI 지역 비교하기' && s.locked === 'false' && s.ariaDisabled === 'false' && s.disabled === false && s.level === 'LV.2', s);
          ok(tag + 'Lv.2: 힌트에 선택 3개 지역 반영', s.hint === '선택한 3개 지역의 정보와 비교 프롬프트가 복사됩니다. 복사 전에 값의 기준 연도와 유효 학교 수를 살펴보세요.', s.hint);
          ok(tag + 'Lv.2: handoff 표시(외부 AI 4종·privacy·ai-guide) · fallback 숨김', s.handoffVisible && s.handoffLinks.length === 4 && s.handoffLinks[0].includes('chatgpt.com') && s.handoffLinks[1].includes('claude.ai') && s.handoffLinks[2].includes('gemini.google.com') && s.handoffLinks[3].includes('copilot.microsoft.com') && !s.fallbackVisible, s.handoffLinks);
          ok(tag + 'Lv.2: 가로 넘침 0', s.overflow <= 0, s.overflow);
          await page.locator('#regionCompareAiPanel').scrollIntoViewIfNeeded();
          await shot(page, width + '-lv2-ready.png');

          // 복사(성공)
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('복사했습니다'));
          s = await aiState(page);
          const text = await clipText(page);
          ok(tag + 'Lv.2: 성공 상태 문구 · fallback 숨김 유지', s.status === '지역 정보와 비교 프롬프트를 복사했습니다. 아래 AI에 붙여넣으세요.' && !s.fallbackVisible && s.clipboard.calls === 1, { status: s.status, calls: s.clipboard.calls });
          ok(tag + 'Lv.2: 프롬프트 머리말·역할·해석 규칙', text.startsWith('===== 배구지수 맞춤형 AI 지역 비교 · 통합 분석 지시 =====') && text.includes('줄 세우지 마세요') && text.includes('자료 없음') && text.includes('연도 사이 평균을 직접 비교하거나 증감률을 계산하지 마세요') && text.includes('아래에 알고 싶은 점을 적어 주세요'), text.slice(0, 80));
          ok(tag + 'Lv.2: 지역명·범위·값 포함(전국/부산/동래)', ['대한민국', '부산광역시동래교육지원청', '"범위": "전국"', '"범위": "시·도"', '"범위": "교육지원청"', '563.6명 (유효 학교 n=3,350)', '582.4명 (유효 학교 n=45)', '36.6 (n_schools=1,085)', '66.6%'].every(x => text.includes(x)), text.slice(0, 200));
          ok(tag + 'Lv.2: NaN/undefined 없음 · 빈 질문 자리로 끝남', !/NaN|undefined/.test(text) && text.trimEnd().endsWith('===== 아래에 알고 싶은 점을 적어 주세요 ====='), text.slice(-120));
          const payload = payloadOf(text);
          ok(tag + 'Lv.2: 데이터 JSON — 비교대상 3 · 비교항목 30+ · 문항별_상세 포함 false 안내', payload.비교대상.length === 3 && payload.비교대상[2].지역명 === '부산광역시동래교육지원청' && payload.비교대상[2].시도 === '부산' && payload.비교항목.length > 30 && payload.문항별_상세.포함 === false && payload.문항별_상세.안내.includes('문항별 상세 불러오기') && payload.비교링크.includes('mode=region'), { n: payload.비교항목.length, q: payload.문항별_상세 });
          const rowOf = (단계, item, year) => payload.비교항목.find(r => r.단계 === 단계 && r.항목 === item && (year === undefined || r.연도 === year));
          ok(tag + 'Lv.2: 값 배열은 비교 대상 순서 · 공식 학교정보 값', JSON.stringify(rowOf('① 공식 학교 기본정보', '평균 학생 수').값) === JSON.stringify(['563.6명 (유효 학교 n=3,350)', '546.8명 (유효 학교 n=234)', '582.4명 (유효 학교 n=45)']), rowOf('① 공식 학교 기본정보', '평균 학생 수'));
          ok(tag + 'Lv.2: 2026 분야별 지수 8종 · n_schools·low_sample 표기', payload.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').length === 10 && rowOf('② 2026 분야별 지수 8종', '교직관행 (기존 관행을 따르라는 압력)').값[0] === '36.6 (n_schools=1,085)' && rowOf('② 2026 분야별 지수 8종', '교직관행 (기존 관행을 따르라는 압력)').값[2] === '44.1 (n_schools=19)', rowOf('② 2026 분야별 지수 8종', '교직관행 (기존 관행을 따르라는 압력)'));
          ok(tag + 'Lv.2: 2023~2025 대표 지표 — 연도 분리·연도별 값', (() => { const r = rowOf('③ 2023~2025 대표 지표', 'Q01 · 조퇴 구두보고 강제 여부', 2025); const r24 = rowOf('③ 2023~2025 대표 지표', 'Q02 · 조퇴 시 구두보고', 2024); return r && r.값[0].startsWith('66.6% · 「') && r.값[0].includes('n_schools=1,408') && r.값[1].startsWith('56.6%') && r24 && r24.연도 === 2024 && r24.값[0].startsWith('49.7%'); })() && payload.비교항목.some(x => x.단계 === '③ 2023~2025 대표 지표' && x.연도 === 2023), rowOf('③ 2023~2025 대표 지표', 'Q01 · 조퇴 구두보고 강제 여부', 2025));
          await shot(page, width + '-lv2-copied.png');

          // 클립보드 실패 → textarea 폴백
          await page.evaluate(() => { window.__regionAiClipboard.mode = 'fail'; window.__regionAiClipboard.text = ''; });
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('자동 복사가 제한되었습니다'));
          s = await aiState(page);
          const fallbackText = await page.evaluate(() => document.getElementById('regionCompareAiFallback').value);
          ok(tag + 'Lv.2: 실패 → textarea 노출·선택·상태 안내', s.fallbackVisible && s.fallbackLen > 8000 && s.status === '자동 복사가 제한되었습니다. 선택된 내용을 직접 복사해 주세요.' && fallbackText.startsWith('===== 배구지수 맞춤형 AI 지역 비교') && s.clipboard.len === 0 && s.overflow <= 0, { len: s.fallbackLen, status: s.status, visible: s.fallbackVisible, clip: s.clipboard, overflow: s.overflow, head: fallbackText.slice(0, 40) });
          await shot(page, width + '-lv2-fallback.png');
          await page.evaluate(() => { window.__regionAiClipboard.mode = 'ok'; });

          // 문항별 상세 불러오기 → 프롬프트에 문항 포함 · 상태 초기화
          await page.locator('#regionQuestionsLoad').click();
          await page.waitForFunction(() => window.BeaguRegionCompare.state.questionsStatus === 'ready' && document.querySelectorAll('#regionQuestionTable tbody tr').length > 10, null, { timeout: 30000 });
          await page.waitForTimeout(200);
          s = await aiState(page);
          ok(tag + 'Lv.2: 문항 상세 로드 후 상태 초기화·폴백 닫힘', s.status === '' && !s.fallbackVisible && s.fallbackLen === 0, s);
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('복사했습니다'));
          const qText = await clipText(page);
          const qPayload = payloadOf(qText);
          ok(tag + 'Lv.2: 문항별 상세 포함 — 2026 48문항 · ordinal/time/선택 표기', qPayload.문항별_상세.포함 === true && qPayload.문항별_상세.연도 === 2026 && qPayload.문항별_상세.문항.length === 48 && qText.includes('Q01 · ') && qText.includes('4.17 · 그렇다 (n_schools=1,150, n_answered=1,628)') && qText.includes('08:33') && qText.includes('n_answered=') && !/NaN|undefined/.test(qText), { q: qPayload.문항별_상세.문항.length, len: qText.length });
          const q27 = qPayload.문항별_상세.문항.find(q => q.문항.startsWith('Q27'));
          ok(tag + 'Lv.2: 복수·단일선택 보기와 인원 표기', !!q27 && q27.행[0].값[0].includes('(765명)') && q27.행[0].값[0].includes('n_schools=1,135'), q27 && q27.행[0]);
          // 연도 탭 2025 → 프롬프트 갱신
          await page.locator('#regionQuestionYearTabs button[data-region-year="2025"]').click();
          await page.waitForTimeout(200);
          ok(tag + 'Lv.2: 연도 탭 전환으로 상태 초기화', (await aiState(page)).status === '');
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('복사했습니다'));
          const y25 = payloadOf(await clipText(page));
          ok(tag + 'Lv.2: 2025 탭 — 48문항 · 보기별 학교 평균 비율 상위 5개', y25.문항별_상세.연도 === 2025 && y25.문항별_상세.문항.length === 48 && y25.문항별_상세.문항[0].측정.includes('상위 5개 보기') && y25.문항별_상세.문항[0].행[0].값[0].includes('66.6%') && y25.문항별_상세.문항[0].행[0].값[0].includes('전체 44개 보기 중 상위 5개') && y25.문항별_상세.문항[0].행[0].값[2].includes('n_schools=19') && y25.문항별_상세.문항[0].행[0].값[2].includes('전체 2개 보기 중 상위 2개'), y25.문항별_상세.문항[0].행[0].값);

          // 선택 변화: 3 → 2 → 1 → 다시 2(자료 없는 지역)
          await page.locator('#regionPicked .region-pick-remove').last().click();
          await page.waitForTimeout(150);
          s = await aiState(page);
          ok(tag + '선택 3→2: 상태 초기화 · 힌트 갱신 · 버튼 유지', JSON.stringify(s.regions) === JSON.stringify(['national', '부산']) && s.status === '' && s.hint === '선택한 2개 지역의 정보와 비교 프롬프트가 복사됩니다. 복사 전에 값의 기준 연도와 유효 학교 수를 살펴보세요.' && s.disabled === false && s.copyText === '✨ AI 지역 비교하기', s);
          await page.locator('#regionPicked .region-pick-remove').first().click();
          await page.waitForTimeout(150);
          s = await aiState(page);
          ok(tag + '선택 2→1: 버튼 비활성 · 2개 이상 안내', JSON.stringify(s.regions) === JSON.stringify(['부산']) && s.disabled === true && s.hint.includes('지역을 2개 이상 선택하면 선택한 지역의 정보와 비교 프롬프트가 복사됩니다') && s.status === '' && s.overflow <= 0, s);
          await page.locator('#regionSearchInput').fill('울릉');
          await page.waitForFunction(() => document.querySelectorAll('#regionSearchResults .region-result').length === 1);
          await page.locator('#regionSearchResults .region-result').first().click();
          await page.waitForTimeout(200);
          s = await aiState(page);
          ok(tag + '선택 1→2(울릉 추가): 버튼 다시 활성', JSON.stringify(s.regions) === JSON.stringify(['부산', '경북/경상북도울릉교육지원청']) && s.disabled === false && s.hint.includes('선택한 2개 지역') && s.overflow <= 0, s);
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('복사했습니다'));
          const uText = await clipText(page);
          const uPayload = payloadOf(uText);
          const ulleungRow = uPayload.비교항목.find(r => r.단계 === '① 공식 학교 기본정보' && r.항목 === '평균 학생 수');
          ok(tag + '자료 없는 지역(울릉): 값은 「자료 없음」 · 0으로 채우지 않음', uPayload.비교대상[1].지역명.includes('울릉') && ulleungRow.값[1] === '자료 없음' && uPayload.비교항목.filter(r => r.단계 === '① 공식 학교 기본정보').every(r => r.값[1] === '자료 없음') && uPayload.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').every(r => r.값[1] === '자료 없음') && uPayload.비교항목.filter(r => r.단계 === '③ 2023~2025 대표 지표').every(r => r.값[1] === '자료 없음') && uPayload.문항별_상세.문항.every(q => q.행.every(row => row.값[1] === '자료 없음')) && ulleungRow.값[0] !== '자료 없음', ulleungRow);

          // 비율 비공개(보호) 셀: 보은교육지원청 추가 → 「자료 없음 (비율 비공개 · n_schools=)」 · 대체 지표 표시
          await page.locator('#regionPicked .region-pick-remove').first().click();
          await page.waitForTimeout(150);
          await page.locator('#regionSearchInput').fill('보은');
          await page.waitForFunction(() => document.querySelectorAll('#regionSearchResults .region-result').length === 1);
          await page.locator('#regionSearchResults .region-result').first().click();
          await page.waitForTimeout(200);
          s = await aiState(page);
          ok(tag + '울릉 → 보은 교체(2개) · 버튼 활성 유지', JSON.stringify(s.regions) === JSON.stringify(['경북/경상북도울릉교육지원청', '충북/충청북도보은교육지원청']) && s.disabled === false, s.regions);
          await clickCopy(page);
          await page.waitForFunction(() => document.getElementById('regionCompareAiStatus').textContent.includes('복사했습니다'));
          const bPayload = payloadOf(await clipText(page));
          const protectedRow = bPayload.비교항목.find(r => r.단계 === '③ 2023~2025 대표 지표' && r.항목.startsWith('Q30 · 대체 지표') && r.연도 === 2025);
          ok(tag + '비율 비공개 셀은 「자료 없음 (비율 비공개 · n_schools=)」 · 대체 지표 행', !!protectedRow && protectedRow.값[1] === '자료 없음 (비율 비공개 · n_schools=1)' && protectedRow.값[0] === '자료 없음' && bPayload.비교항목.filter(r => r.연도 === 2023 && r.단계 === '③ 2023~2025 대표 지표' && r.항목.startsWith('Q0')).every(r => r.값[1] === '자료 없음 (비율 비공개 · n_schools=1)'), protectedRow);
          ok(tag + '공개된 2024 지표는 그대로 값 표시(보은)', bPayload.비교항목.some(r => r.연도 === 2024 && r.항목.startsWith('Q02 · ') && String(r.값[1]).startsWith('100.0% · 「')), bPayload.비교항목.filter(r => r.연도 === 2024 && r.항목.startsWith('Q02')).slice(0, 1));
          ok(tag + '분야별 지수 없는 지역(보은·울릉)은 자료 없음', bPayload.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').every(r => r.값[0] === '자료 없음' && r.값[1] === '자료 없음'), bPayload.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').slice(0, 2));

          // 레벨 변화(로그아웃) → 잠금 · 상태 초기화
          await page.evaluate(() => {
            try { localStorage.removeItem('beagu-level-session-v1'); localStorage.removeItem('beagu-member-login-session-v2'); } catch (e) { /* noop */ }
            window.dispatchEvent(new StorageEvent('storage', { key: 'beagu-level-session-v1', oldValue: 'a'.repeat(64), newValue: null }));
          });
          await page.waitForFunction(() => document.getElementById('regionCompareAiCopy').dataset.locked === 'true', null, { timeout: 10000 });
          s = await aiState(page);
          ok(tag + '레벨 변화: 즉시 잠금 · handoff 숨김 · 상태 초기화', s.copyText === '🔒 AI 지역 비교하기' && s.ariaDisabled === 'true' && s.access.allowed === false && !s.handoffVisible && s.status === '' && s.hint.includes('Lv.2 인증 후 이용할 수 있습니다'), s);
          ok(tag + '레벨 변화 후에도 비교 표는 그대로 공개 · 넘침 0', s.tableRows > 10 && s.resultsVisible && s.overflow <= 0, { rows: s.tableRows, overflow: s.overflow });
          ok(tag + 'Lv.2 시나리오 console error·pageerror 0', errors.length === 0, errors.slice(0, 4));
        } finally { await context.close(); }
      }
    }
    console.log('PASS: v20270101 region-compare AI panel — Lv.2 게이트(비로그인·Lv.1 잠금) · 프롬프트(지역·값·질문 자리) · 클립보드/폴백 · 문항 상세 · 선택/레벨 변화 · 390·1440 레이아웃 (' + total + ' checks)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
