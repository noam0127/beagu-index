/* v2.02.43 · 볼리 토스 풀세트(학교 선택 · 난이도 · 학교 순위표 · 트로피) 브라우저 검증
 * 실제 Chromium · 후보 파일 그대로 · 네트워크는 가로채 fixture 만 굽는다(배포 서버 안 씀).
 *   - 390px·1440px: 한 줄 HUD · 플레이 영역 ≥ 65%(390)·60%(1440) · 가로 넘침 0 · 콘솔/페이지 오류 0
 *   - 설명 문구·가짜 제목줄·하단 안내·「다시 하기」 큰 버튼이 화면에 없음(위젯 모드와 분리)
 *   - 난이도 3단계가 엔진 물리(중력·속도·바람)를 실제로 바꿈
 *   - 한 판 종료 → 종료 화면·트로피 · 학교 선택 → 칩·난이도 추천 · 학교 순위표(내 학교 강조) · 트로피 보관함
 * BT_FULL_SHOTS=/경로 를 주면 주요 화면 스크린샷을 그 경로에 저장한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = 'http://btfull.invalid';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json' };
const SHOTS = process.env.BT_FULL_SHOTS || '';
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) {
      const touch = width <= 600;
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1, hasTouch: touch, isMobile: touch });
      try {
        await context.addInitScript(({ origin, touch }) => {
          if (location.origin !== origin) return;
          localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
          try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' })); } catch (e) {}
        }, { origin, touch });
        await context.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname.endsWith('supabase.co')) {
            const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type,x-beagu-session', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' };
            if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
            if (url.pathname.endsWith('/beagu-level-api')) {
              const body = route.request().postDataJSON?.() || {};
              if (body.action === 'verify') return route.fulfill({ status: 200, headers, body: JSON.stringify({ level: 2, provisional: false }) });
              return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
            }
            if (url.pathname.endsWith('/arcade-leaderboard')) {
              if (url.searchParams.get('school_rank_snapshot') === '1') return route.fulfill({ status: 200, headers, body: JSON.stringify({ scope: 'verified_complete', basis: 'retained_official_records', categories: { total: [], volleyFastest: [], volleyScore: [], runScore: [] } }) });
              if (url.searchParams.has('schools')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ schools: [{ school_id: '7003915', school_name: '검증초등학교', sido_standard: '부산' }] }) });
              if (url.searchParams.has('school_id')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ school: { school_id: url.searchParams.get('school_id'), school_name: '검증초등학교', region: '부산', eligible: true, difficulty: 'hard', missing_years: [], available_years: [2025], source_year: 2025 } }) });
              return route.fulfill({ status: 400, headers, body: JSON.stringify({ error: 'invalid_game' }) });
            }
            return route.fulfill({ status: 404, headers, body: '{}' });
          }
          if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.includes('supabase')) return route.fulfill({ contentType: mime['.js'], body: `window.supabase={createClient(){return {functions:{invoke:async(name,{body}={})=>({data:body&&body.action==='visit'?{today:1,month:2,total:3}:{ok:true},error:null})},rpc:async()=>({data:[],error:null})}}};` });
          // 바깥 요청(웹폰트 등)은 빈 응답으로 막는다 — 브라우저 콘솔 오류를 만들지 않는다.
          if (url.origin !== origin) return route.fulfill({ status: 200, contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/plain', body: '' });
          const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
          if (!relative || relative.includes('..')) return route.abort();
          try { return route.fulfill({ status: 200, contentType: mime[path.extname(relative)] || 'application/octet-stream', body: await fs.readFile(path.join(process.cwd(), relative)) }); }
          catch { return route.fulfill({ status: 404, body: '' }); }
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
        const shot = async (name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

        await page.goto(origin + '/teacher-bolly-toss.html');
        await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) .toss-arena', { timeout: 15000 });
        // v20270101: 게이트 통과 뒤 학교 선택이 첫 팝업으로 먼저 뜬다.
        await page.waitForSelector('#btfSchoolDlg[open]', { timeout: 6000 });
        await sleep(350);
        const firstPopup = await page.evaluate(() => ({
          open: document.getElementById('btfSchoolDlg').open,
          inDialog: !!document.querySelector('#btfSchoolDlg #btfSchoolPicker.arcade-school-picker .arcade-school-input'),
          note: document.querySelector('#btfSchoolDlg #btfSchoolNote')?.textContent || '',
          text: document.getElementById('btfSchoolDlg').innerText,
        }));
        check('첫 팝업: 학교 선택 시트가 먼저 열림 · 공용 학교 선택기', firstPopup.open && firstPopup.inDialog);
        check('첫 팝업: 「학교를 고르면 기록이 순위표에 쌓여요」 안내', firstPopup.note === '학교를 고르면 기록이 순위표에 쌓여요' && firstPopup.text.includes('학교를 고르면 기록이 순위표에 쌓여요'));
        await shot(touch ? 'mobile-00-first-popup.png' : 'desktop-00-first-popup.png');
        // 고르지 않고 닫으면 학교 없이 바로 플레이 + 안내 한 번
        await page.locator('#btfSchoolDlg .btf-sheet-head button').click();
        await page.waitForSelector('#btfSchoolDlg', { state: 'hidden' });
        await sleep(300);
        const dismissed = await page.evaluate(() => ({
          toast: document.getElementById('btfToast').textContent,
          shown: document.getElementById('btfToast').classList.contains('is-show'),
          state: document.querySelector('.toss-arena').beaguToss.getState().state,
        }));
        check('첫 팝업을 닫으면 학교 없이 바로 플레이(ready) + 안내 토스트 한 번', dismissed.state === 'ready' && dismissed.shown && dismissed.toast === '학교를 고르면 기록이 순위표에 쌓여요', dismissed);
        await sleep(2300);
        await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) .toss-arena', { timeout: 15000 });
        await sleep(300);

        const layout = await page.evaluate(() => {
          const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
          const visible = (sel) => { const e = document.querySelector(sel); if (!e) return false; const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0; };
          return {
            vw: innerWidth, vh: innerHeight,
            scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
            bar: r('.btf-bar'), arena: r('.toss-arena'), stage: r('.toss-stage'), ball: r('.toss-ball'),
            text: document.body.innerText,
            titlebar: visible('.toss-titlebar'), top: visible('.toss-top'), bottom: visible('.toss-bottom'), floorLabel: visible('.toss-floor-label'),
            gateHidden: document.getElementById('teacher-bolly-toss-lv2-gate').hidden,
            hint: !!document.querySelector('.btf-hint') && !document.querySelector('.btf-hint').hidden,
          };
        });
        const stageShare = layout.stage.h / layout.vh;
        check('390/1440 레이아웃: 플레이 영역이 화면 대부분을 차지(' + (stageShare * 100).toFixed(1) + '%)', stageShare >= (touch ? 0.65 : 0.6));
        check('레이아웃: 가로 넘침 0', layout.scrollW <= layout.vw + 1);
        check('레이아웃: 상단 한 줄 HUD 높이 ≤ 60', layout.bar.h <= 60 && layout.bar.y < layout.vh * 0.2);
        check('레이아웃: 무대가 화면 안에 들어옴', layout.stage.y >= 0 && layout.stage.y + layout.stage.h <= layout.vh + 1 && layout.stage.w >= layout.vw - (touch ? 20 : 300));
        check('설명 문구 제거: 말풍선·제목줄·하단 HUD·바닥 글자 안 보임', !layout.titlebar && !layout.top && !layout.bottom && !layout.floorLabel);
        for (const gone of ['볼리가 생각하는 동안', '터치로 토스', '클릭으로 토스', '다시 시작!', '볼리가 바닥에 닿으면', '10초를 넘기면', '종료하기', '다시 도전', '볼리를 쳐서 띄워 보세요']) {
          check('설명 문구 제거: 「' + gone + '」 없음', !layout.text.includes(gone));
        }
        check('첫 방문: 볼리 옆 탭 힌트 표시', layout.hint === true);
        await shot(touch ? 'mobile-01-start.png' : 'desktop-01-start.png');

        // ── 난이도 3단계가 실제 물리(중력·속도·바람)를 바꾼다 ──
        const state = () => page.evaluate(() => document.querySelector('.toss-arena').beaguToss.getState());
        let st = await state();
        check('기본 난이도 보통(normal) · 중력 430', st.difficulty === 'normal' && st.gravity === 430 && st.speed === 1);
        await page.locator('#btfDiffBtn').click();
        await page.waitForSelector('#btfDiffDlg[open]');
        await page.locator('[data-btf-diff="hard"]').click();
        await page.waitForSelector('#btfDiffDlg', { state: 'hidden' });
        st = await state();
        check('어려움: 중력 530 · 속도 1.18 · 바람 있음', st.difficulty === 'hard' && st.gravity === 530 && st.speed === 1.18 && Number.isFinite(st.wind));
        const hardSave = st.saveZone;
        await page.locator('#btfDiffBtn').click();
        await page.waitForSelector('#btfDiffDlg[open]');
        await page.locator('[data-btf-diff="easy"]').click();
        await page.waitForSelector('#btfDiffDlg', { state: 'hidden' });
        st = await state();
        check('쉬움: 중력 340 · 속도 0.8 · 세이브 판정이 어려움보다 넓음', st.difficulty === 'easy' && st.gravity === 340 && st.speed === 0.8 && st.saveZone > hardSave);
        await page.locator('#btfDiffBtn').click();
        await page.waitForSelector('#btfDiffDlg[open]');
        await sleep(300);
        await shot(touch ? 'mobile-02-difficulty.png' : 'desktop-02-difficulty.png');
        await page.locator('[data-btf-diff="normal"]').click();
        await page.waitForSelector('#btfDiffDlg', { state: 'hidden' });

        // ── 한 판 하기: 볼리 치기 → 떨어뜨리기 ──
        const bump = async () => {
          const b = await page.locator('.toss-ball').boundingBox();
          if (touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
          else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        };
        await bump();
        await sleep(450);
        st = await state();
        check('볼리를 치면 토스 1회 · live', st.hits === 1 && st.state === 'live');
        const hud = await page.evaluate(() => ({ time: document.getElementById('btfTime').textContent, hits: document.getElementById('btfHits').textContent, best: document.getElementById('btfBest').textContent }));
        check('HUD: 숫자로 토스 횟수·시간·최고 기록 표시', hud.hits === '1' && Number(hud.time) > 0 && hud.best === '1');
        const hintGone = await page.evaluate(() => !document.querySelector('.btf-hint') || document.querySelector('.btf-hint').hidden);
        check('첫 타격 뒤 탭 힌트 사라짐', hintGone === true);
        await shot(touch ? 'mobile-03-ingame.png' : 'desktop-03-ingame.png');
        // 놓쳐서 한 판 종료 (자동 재시작 없음 → 종료 화면)
        await page.waitForSelector('#btfEndDlg[open]', { timeout: 20000 });
        check('놓치면 종료 화면(자동 재시작 없음)', await page.locator('#btfEndDlg').evaluate((d) => d.open));
        check('종료 화면 점수 = 이번 판 토스', (await page.locator('#btfEndScore').innerText()).trim() === '1');
        const trophies = await page.evaluate(() => JSON.parse(localStorage.getItem('beagu-bolly-toss-trophies-v1') || '{}'));
        check('트로피: 첫 토스 획득', typeof trophies.first === 'string');
        await shot(touch ? 'mobile-04-end.png' : 'desktop-04-end.png');
        await page.locator('#btfAgain').click();
        await page.waitForSelector('#btfEndDlg', { state: 'hidden' });
        await sleep(300);
        st = await state();
        check('다시 하기: 새 판(ready · 토스 0)', st.hits === 0 && st.state === 'ready');

        // ── 학교 선택 → 칩 · 난이도 추천(hard) ──
        await page.locator('#btfSchoolBtn').click();
        await page.waitForSelector('#btfSchoolDlg[open]');
        await page.locator('#btfSchoolDlg .arcade-school-input').fill('검증');
        await page.waitForSelector('#btfSchoolDlg .arcade-school-option');
        await shot(touch ? 'mobile-05-school.png' : 'desktop-05-school.png');
        await page.locator('#btfSchoolDlg .arcade-school-option').first().click();
        await page.waitForSelector('#btfSchoolDlg', { state: 'hidden', timeout: 5000 });
        await sleep(500);
        check('학교 선택: 칩에 학교 이름', (await page.locator('#btfSchoolName').innerText()).trim() === '검증초등학교');
        st = await state();
        check('학교 난이도(HARD)에 맞춰 어려움 자동 선택', st.difficulty === 'hard' && (await page.locator('#btfDiffBtn').innerText()).trim() === '어려움');

        // ── 학교 고른 채 한 판 더 → 순위표에 내 학교 ──
        await bump();
        await sleep(400);
        await page.waitForSelector('#btfEndDlg[open]', { timeout: 20000 });
        const scores = await page.evaluate(() => JSON.parse(localStorage.getItem('beagu-bolly-toss-scores-v1') || '[]'));
        check('학교 고른 판은 학교·난이도와 함께 저장', scores.length === 1 && scores[0].school_id === '7003915' && scores[0].difficulty === 'hard' && scores[0].hits === 1);
        await page.locator('#btfEndRank').click();
        await page.waitForSelector('#btfHallDlg[open]');
        await page.waitForSelector('#btfRankList .btf-rank-row.is-mine', { timeout: 8000 });
        const rankRow = await page.locator('#btfRankList .btf-rank-row.is-mine').innerText();
        check('학교 순위표: 내 학교 행 강조 · 이름·최고 기록', rankRow.includes('검증초등학교') && rankRow.includes('1회'));
        check('학교 순위표: 이 기기 기록 안내', (await page.locator('#btfRankNote').innerText()).includes('이 기기 기록'));
        await shot(touch ? 'mobile-06-rank.png' : 'desktop-06-rank.png');
        // 난이도 필터: 보통만 보면 내 학교(hard) 행이 사라진다
        await page.locator('#btfRankPanel [data-btf-rank-filter="normal"]').click();
        await sleep(250);
        check('학교 순위표: 난이도 필터(보통)에서 어려움 기록 숨김', (await page.locator('#btfRankList .btf-rank-row').count()) === 0);
        await page.locator('#btfRankPanel [data-btf-rank-filter=""]').click();
        await sleep(250);
        check('학교 순위표: 전체 필터에서 다시 보임', (await page.locator('#btfRankList .btf-rank-row.is-mine').count()) === 1);
        // 트로피 탭
        await page.locator('[data-btf-tab="trophy"]').click();
        await sleep(200);
        const trophyUi = await page.evaluate(() => ({ total: document.querySelectorAll('#btfTrophyGrid li').length, on: document.querySelectorAll('#btfTrophyGrid li.is-on').length }));
        check('트로피 보관함: 9종 중 획득 표시', trophyUi.total === 9 && trophyUi.on >= 2);
        await shot(touch ? 'mobile-07-trophies.png' : 'desktop-07-trophies.png');
        await page.keyboard.press('Escape');
        await page.waitForSelector('#btfHallDlg', { state: 'hidden' });

        // ── 학교 바꾸기(다른 난이도) → 종료 화면의 「✨ 신기록」 ──
        await page.locator('#btfRestart').click();
        await sleep(250);
        st = await state();
        check('상단 ↻: 새 판 시작', st.state === 'ready' && st.hits === 0);

        if (errors.length) console.log('ERRORS', JSON.stringify(errors, null, 1).slice(0, 2000));
        check('콘솔/페이지 오류 0', errors.length === 0);

        // ── 명예의 전당(arcade-history.html?game=bolly_toss): 학교별 TOP 10 상시 펼침 · 볼리 토스 축 자동 선택 ──
        await page.goto(origin + '/arcade-history.html?game=bolly_toss');
        await page.waitForSelector('#schoolRankPanel .beagu-rank-board .beagu-rank-row', { timeout: 15000 });
        const hall = await page.evaluate(() => {
          const panel = document.getElementById('schoolRankPanel');
          const activeTab = panel.querySelector('.beagu-rank-tab[aria-pressed="true"]');
          const link = panel.querySelector('.beagu-rank-board .history-school-link');
          return {
            tag: panel.tagName, openDetails: !!document.querySelector('details#schoolRankPanel'),
            tabs: [...panel.querySelectorAll('.beagu-rank-tab')].map((b) => b.textContent),
            active: activeTab ? activeTab.textContent : '',
            scope: document.getElementById('schoolRankScope').textContent,
            rowsText: panel.querySelector('.beagu-rank-board').innerText,
            underline: link ? getComputedStyle(link).textDecorationLine : null,
            meter: !!panel.querySelector('.beagu-rank-meter'), awards: !!panel.querySelector('.beagu-rank-awards'),
            clutter: ['.history-head', '.history-tabs', '#difficulty', '.history-pages', '.history-privacy'].filter((s) => document.querySelector(s)),
            recordHidden: document.getElementById('recordList').hidden,
            scrollW: document.documentElement.scrollWidth, vw: innerWidth,
          };
        });
        check('명예의 전당: 학교별 TOP 10 은 details 없이 항상 펼쳐진 section', hall.tag === 'SECTION' && hall.openDetails === false);
        check('명예의 전당: 볼리 토스 페이지에는 볼리 토스 최고기록 축이 있고 자동 선택', hall.tabs.length === 5 && hall.tabs[4] === '볼리 토스 최고기록' && hall.active === '볼리 토스 최고기록', hall.tabs);
        check('명예의 전당 볼리 토스: 이 기기 학교 기록이 TOP10 에 보인다(검증초등학교 · 1회)', hall.scope.includes('이 기기 기록') && hall.rowsText.includes('검증초등학교') && hall.rowsText.includes('1회'));
        check('명예의 전당: TOP10 행은 순위 번호·학교명·점수만(밑줄·막대·트로피/메달 줄 없음)', hall.underline === 'none' && !hall.meter && !hall.awards);
        check('명예의 전당: 제목·부제·게임 탭·난이도 카드·페이저·장문 안내·기기 기록 목록 없음', hall.clutter.length === 0 && hall.recordHidden === true);
        check('명예의 전당: 가로 넘침 0', hall.scrollW <= hall.vw + 1);
        await shot(touch ? 'mobile-08-hall-bolly.png' : 'desktop-08-hall-bolly.png');
        // 다른 게임: ?game= 으로 들어오면 그 게임의 TOP 10 분야가 자동 선택된다(탭·필터 없음).
        for (const [g, label] of [['volleyball_25', '배구 최고포인트'], ['teacher_run_retirement', '교직생활 최고포인트']]) {
          await page.goto(origin + '/arcade-history.html?game=' + g);
          await page.waitForSelector('#schoolRankPanel .beagu-rank-tab[aria-pressed="true"]', { timeout: 15000 });
          await sleep(350);
          const active = await page.locator('#schoolRankPanel .beagu-rank-tab[aria-pressed="true"]').innerText();
          check('명예의 전당 ?game=' + g + ': ' + label + ' 분야가 자동 선택', active.trim() === label, active);
          const clutter = await page.evaluate(() => ['.history-head', '.history-tabs', '#difficulty', '.history-pages', '.history-privacy'].filter((s) => document.querySelector(s)));
          check('명예의 전당 ?game=' + g + ': 군더더기 없음', clutter.length === 0);
        }
        await shot(touch ? 'mobile-09-hall-run.png' : 'desktop-09-hall-run.png');
        // 게임 카드(볼리 토스) 그림은 배구 이모지가 아니라 볼리 캐릭터 SVG
        await page.goto(origin + '/games.html');
        await page.waitForSelector('.playground-bollytoss .playground-art svg', { timeout: 8000 });
        await sleep(300);
        const cardArt = await page.evaluate(() => {
          const art = document.querySelector('.playground-bollytoss .playground-art');
          const svg = art.querySelector('svg');
          return { text: art.textContent.trim(), grad: svg ? svg.querySelector('radialGradient')?.id : '', hasFace: !!svg?.querySelector('circle') };
        });
        check('플레이 카드: 볼리 토스 그림이 배구 이모지 🏐 가 아니라 기본 볼리 캐릭터 SVG', cardArt.text === '' && cardArt.hasFace && cardArt.grad === 'bs-bolly_base', cardArt);
        await shot(touch ? 'mobile-10-games-card.png' : 'desktop-10-games-card.png');
        console.log('PASS viewport=' + width + ' · stage ' + (stageShare * 100).toFixed(1) + '%');
      } finally { await context.close(); }
    }
    console.log('PASS bolly-toss-full browser (' + passed + ' checks)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
