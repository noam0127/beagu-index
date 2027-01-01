'use strict';
// 2027-01-01 로컬 후보 Playwright 검증 — 공지 6건(rev 44 본문) 링크 토큰 6개 → 실제 화면 이동 (로컬 전용 · 네트워크 없음)
// usage: node tests/v20270101-notice-links-browser.cjs [screenshotDir]
// 실제 index.html 공지 영역 + 실제 공지 렌더러(js/beagu-home-notice-public-v1.js)를 쓰고,
// 공지 API 응답만 rev 44 새 본문(6건 모두 링크 토큰)으로 돌려준다.
// 회원번호 찾기 스크립트는 open() 호출 횟수만 세는 스텁으로 바꾼다.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { chromium } = require('playwright');
// 로컬 캐시에 다른 리비전의 chromium만 있을 때를 위해 실행 파일 경로를 찾아 준다(없으면 playwright 기본값).
const exeCandidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell'),
  path.join(os.homedir(), '.cache/ms-playwright/chromium-1234/chrome-linux64/chrome'),
].filter(Boolean);
const exe = exeCandidates.find((p) => fs.existsSync(p));
const root = path.resolve(__dirname, '..'), origin = 'https://preview.invalid';
const outDir = process.argv[2] || '';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let total = 0;
const ok = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); throw new Error(name); } total += 1; };

const BODY = [
  '1. 「2026 교직문화 조사」가 2월 15일까지 열려 있어요(최대 🏐 +320). [설문 참여하기 →](beagu:participate)',
  '2. 적립코드(2로 시작)로 바로 로그인해 개인 회원번호를 받을 수 있어요. 잊으셨다면 [회원번호 찾기 →](beagu:member-finder)',
  '3. 예전 회원번호는 설문한 같은 기기·브라우저와 옛 초대링크가 함께 있을 때만 복구돼요. 없으면 [새로 발급받기 →](beagu:member-finder)',
  '4. 학교 상세조회에 「학교규모」 비교가 추가됐어요(Lv.1+). [학교 검색하기 →](beagu:search)',
  '5. 학교뿐 아니라 지역·교육지원청 단위도 함께 비교할 수 있어요. [지역·학교비교 열기 →](beagu:compare)',
  '6. 연구학교(🔬26·27)·교육실습학교(🎓)·추가 지역가산점 9개 시·도 정보가 반영됐어요(Lv.1+). [대상 학교 찾기 →](beagu:schools)',
].join('\n\n');
const LABELS = ['설문 참여하기 →', '회원번호 찾기 →', '새로 발급받기 →', '학교 검색하기 →', '지역·학교비교 열기 →', '대상 학교 찾기 →'];
const TARGETS = { '설문 참여하기 →': ['/participate.html', '설문참여'], '학교 검색하기 →': ['/search.html', '지역검색'], '지역·학교비교 열기 →': ['/statistics.html', '학교 비교'], '대상 학교 찾기 →': ['/home.html', '둘러보기'] };

function prepare(htmlFile) {
  let h = read(htmlFile);
  h = h.replace(/<link\b[^>]*href="(styles\/[.\w-]+\.css)[^"]*"[^>]*>/gi, (m, css) => '<style>' + read(css) + '</style>');
  h = h.replace(/<link\b[^>]*>/gi, '');
  h = h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  return h;
}

let htmlCache = null;
function pages() {
  if (!htmlCache) htmlCache = { 'index.html': prepare('index.html'), 'participate.html': prepare('participate.html'), 'search.html': prepare('search.html'), 'statistics.html': prepare('statistics.html'), 'home.html': prepare('home.html') };
  return htmlCache;
}

async function openIndex(browser, width) {
  const mobile = width <= 768;
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1, hasTouch: mobile, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await ctx.addInitScript(() => { window.SUPABASE_URL = 'https://preview.invalid'; window.SUPABASE_PUBLISHABLE_KEY = 'fixture'; });
  const cache = pages();
  let noticeReads = 0;
  await ctx.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace(/^\//, '');
    if (u.origin !== origin) return route.fulfill({ status: 200, body: '', contentType: req.resourceType() === 'stylesheet' ? 'text/css' : req.resourceType() === 'script' ? 'application/javascript' : 'text/plain' });
    if (p === '' || p === 'index.html') return route.fulfill({ body: cache['index.html'], contentType: 'text/html; charset=utf-8' });
    if (Object.hasOwn(cache, p)) return route.fulfill({ body: cache[p], contentType: 'text/html; charset=utf-8' });
    if (p === 'js/beagu-home-notice-public-v1.js') return route.fulfill({ path: path.join(root, 'js/beagu-home-notice-public-v1.js'), contentType: 'application/javascript; charset=utf-8' });
    if (p === 'functions/v1/beagu-notice-audience-v1') {
      noticeReads += 1;
      const body = req.postDataJSON();
      if (body && body.action === 'public_read') return route.fulfill({ json: { level: 0, notices: [{ audience: 'all', body: BODY }] } });
      return route.fulfill({ status: 400, json: { error: 'unexpected' } });
    }
    if (p === 'js/beagu-member-finder-v1.js') return route.fulfill({ body: 'window.BeaguMemberFinder={open(){window.__mfOpenCalls=(window.__mfOpenCalls||0)+1;}};', contentType: 'application/javascript' });
    if (/^(styles|js)\/[.\w-]+\.(css|js)$/.test(p) && fs.existsSync(path.join(root, p))) return route.fulfill({ path: path.join(root, p) });
    return route.fulfill({ body: '', contentType: p.endsWith('.js') ? 'application/javascript' : p.endsWith('.css') ? 'text/css' : 'text/plain' });
  });
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.getElementById('chat-view')?.classList.remove('hidden'));
  await page.addScriptTag({ url: origin + '/js/beagu-home-notice-public-v1.js' });
  await page.waitForFunction(() => document.querySelector('section.beagu-home-notice')?.dataset.noticeState === 'published' && document.querySelectorAll('#beaguHomeNoticeBody .beagu-notice-link').length === 6);
  await page.waitForTimeout(150);
  return { ctx, page, errors, readCount: () => noticeReads };
}

async function reopen(ctx) {
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.getElementById('chat-view')?.classList.remove('hidden'));
  await page.addScriptTag({ url: origin + '/js/beagu-home-notice-public-v1.js' });
  await page.waitForFunction(() => document.querySelectorAll('#beaguHomeNoticeBody .beagu-notice-link').length === 6);
  await page.waitForTimeout(120);
  return page;
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(exe ? { executablePath: exe } : {}) });
  try {
    if (outDir) fs.mkdirSync(outDir, { recursive: true });
    for (const width of [1440, 390]) {
      const { ctx, page, errors, readCount } = await openIndex(browser, width);
      const info = await page.evaluate(() => {
        const sec = document.querySelector('section.beagu-home-notice');
        const body = document.getElementById('beaguHomeNoticeBody');
        const btns = [...body.querySelectorAll('.beagu-notice-link')];
        const cs = getComputedStyle(btns[0]);
        const secR = sec.getBoundingClientRect();
        return {
          state: sec.dataset.noticeState, hidden: sec.hidden,
          text: body.textContent,
          labels: btns.map(b => b.textContent),
          allButton: btns.every(b => b.tagName === 'BUTTON' && b.type === 'button'),
          color: cs.color, weight: cs.fontWeight, deco: cs.textDecorationLine,
          inViewportX: btns.every(b => { const q = b.getBoundingClientRect(); return q.left >= -1 && q.right <= innerWidth + 1 && q.height > 0; }),
          secRect: [Math.round(secR.width), Math.round(secR.height)],
          scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
        };
      });
      ok(width + ': 공지 상태 published · 공지 영역 보임', info.state === 'published' && info.hidden === false && info.secRect[0] > 0 && info.secRect[1] > 0, info.secRect);
      ok(width + ': 링크 버튼 6개(승인 6건 순서 그대로)', JSON.stringify(info.labels) === JSON.stringify(LABELS), info.labels);
      ok(width + ': 모두 button[type=button] · 파랑(#1d4ed8) · 밑줄 · 굵게', info.allButton && info.color === 'rgb(29, 78, 216)' && /underline/.test(info.deco || '') && info.weight === '800', [info.color, info.deco, info.weight]);
      ok(width + ': 본문에 원문 토큰 대괄호·(beagu:…) 노출 없음', !info.text.includes('](') && !info.text.includes('beagu:') && !info.text.includes('['), info.text.slice(0, 120));
      ok(width + ': 본문에 6건 문장 모두', [1, 2, 3, 4, 5, 6].every(n => info.text.includes(n + '. ')) && info.text.includes('학교 상세조회에 「학교규모」 비교가 추가됐어요(Lv.1+).') && info.text.includes('연구학교(🔬26·27)'), info.text.slice(0, 200));
      ok(width + ': 링크 버튼 모두 뷰포트 가로 안 · 가로 넘침 0', info.inViewportX && info.scrollW <= info.innerW + 1, [info.scrollW, info.innerW]);
      ok(width + ': 공지 API public_read 1회', readCount() === 1, readCount());
      ok(width + ': pageerror 0', errors.length === 0, errors);

      const section = page.locator('section.beagu-home-notice');
      await section.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      if (outDir) {
        await section.screenshot({ path: path.join(outDir, `notice-links-${width}-index.png`) });
        await page.screenshot({ path: path.join(outDir, `notice-links-${width}-index-context.png`) });
      }

      // 회원번호 찾기 계열 2개: 페이지 이동 없이 회원번호 찾기 창 open() 호출.
      await page.locator('#beaguHomeNoticeBody .beagu-notice-link', { hasText: '회원번호 찾기 →' }).click();
      await page.waitForFunction(() => window.__mfOpenCalls === 1);
      ok(width + ': 2번 회원번호 찾기 클릭 → 찾기 창 open() 1회 · 페이지 유지', new URL(page.url()).pathname === '/index.html' && (await page.evaluate(() => window.__mfOpenCalls)) === 1);
      await page.locator('#beaguHomeNoticeBody .beagu-notice-link', { hasText: '새로 발급받기 →' }).click();
      await page.waitForFunction(() => window.__mfOpenCalls === 2);
      ok(width + ': 3번 새로 발급받기 클릭 → 찾기 창 open() 2회 · 페이지 유지', new URL(page.url()).pathname === '/index.html' && (await page.evaluate(() => window.__mfOpenCalls)) === 2);
      await ctx.close();

      // 4개 이동 링크는 각각 새 페이지에서 클릭 → 목적 화면 도착 확인.
      for (const [label, [target, titlePart]] of Object.entries(TARGETS)) {
        const t = await openIndex(browser, width);
        await t.page.locator('#beaguHomeNoticeBody .beagu-notice-link', { hasText: label }).click();
        await t.page.waitForURL('**' + target);
        await t.page.waitForLoadState('domcontentloaded');
        await t.page.waitForTimeout(120);
        const after = await t.page.evaluate(() => ({ path: location.pathname, title: document.title, text: document.body.textContent.slice(0, 4000) }));
        ok(width + ': 「' + label + '」 클릭 → ' + target, after.path === target && (after.title.includes(titlePart) || after.text.includes(titlePart)), { path: after.path, title: after.title });
        ok(width + ': 「' + label + '」 이동 뒤 pageerror 0', t.errors.length === 0, t.errors);
        if (outDir) await t.page.screenshot({ path: path.join(outDir, `notice-links-${width}-after-${label.replace(/[^가-힣A-Za-z0-9]/g, '')}.png`) });
        await t.ctx.close();
      }
    }
    console.log('PASS 2027-01-01 notice links browser — 6 links (participate·member-finder×2·search·compare·schools) ' + total + ' assertions (1440·390)');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
