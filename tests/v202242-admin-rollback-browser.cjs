'use strict';
/*
 * v2.02.42 관리자 화면 롤백 브라우저 검증 (2026-12-31 · 로컬 전용, 실제 API·DB 호출 없음)
 * 1440px · 390px: 이력 목록/뱃지 → 되돌리기 클릭 → 확인 모달(비교·사유·접근성) → 취소/ESC →
 *   409 오류 → 네트워크 오류 → 중복 클릭 방지(지연 응답) → 성공 상태 → 게시 완료 반영 → 403 인증 만료.
 * 실서버 대신 https://fixture.invalid 로 실제 파일을 제공하고 Supabase 응답만 mock 한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const CURRENT = 'd8844e3b191bd3a2e735249eb474e5f087d7c708';
const PREV = 'e9458ad524dfa863ceb6a64fe64cb756680ba678';
const OLDER = 'f3ed34c2817519e79ea2aa4257b051ed35cf4ed6';
const OLDER2 = '9405902f827dcd94c797b30523ce59d90506a728';
const REASON = '설문 링크 오류가 확인되어 직전 버전으로 되돌립니다';

function createMock() {
  return {
    liveSha: CURRENT,
    mode: 'ok',
    calls: [],
    job: null,
    recent: [],
    state: { production_sha: CURRENT, production_version: 'v2.02.42', draft_sha: CURRENT, draft_version: 'v2.02.42', draft_summary: '설문으로 이어 주는 코트' },
    history: [
      { id: 407, target: 'production', action: 'data_refresh', version: 'v2.02.42', summary: '공개 학교 목록 자동 갱신', from_sha: CURRENT, to_sha: CURRENT, deployed_at: '2026-12-31T04:30:00Z' },
      { id: 406, target: 'production', action: 'prod_apply', version: 'v2.02.42', summary: '설문으로 이어 주는 코트 · 공지사항의 첫 번째 안내를 참여 안내로 바꿨습니다.', from_sha: PREV, to_sha: CURRENT, deployed_at: '2026-12-31T04:11:31Z' },
      { id: 405, target: 'production', action: 'prod_apply', version: 'v2.02.41', summary: '응원이 오가는 코트 · 안내 맨 아래에 제작자 응원하기 부록을 더했습니다.', from_sha: OLDER, to_sha: PREV, deployed_at: '2026-12-31T03:43:03Z' },
      { id: 404, target: 'production', action: 'prod_apply', version: 'v2.02.40', summary: '지역을 다시 찾고 읽는 코트 · 메뉴와 지역찾기를 정리했습니다.', from_sha: OLDER2, to_sha: OLDER, deployed_at: '2026-12-31T01:57:06Z' },
      { id: 403, target: 'production', action: 'prod_apply', version: 'v2.02.39', summary: '출석하고 순번을 잇는 코트 · 1일 1회 출석 체크를 더했습니다.', from_sha: '0572da91ab000000000000000000000000000000', to_sha: OLDER2, deployed_at: '2026-12-30T15:45:54Z' },
    ],
  };
}

function json(route, status, body) {
  return route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
}

async function handleApi(route, mock, body) {
  mock.calls.push(body);
  const action = body.action;
  if (action === 'verify') return json(route, 200, { permitted: true, mfa_verified: true, role: 'owner' });
  if (action === 'status') return json(route, 200, {
    direct_release_v1: true, quick_apply_v1: true, dispatch_configured: true,
    direct_candidate_ready: false, direct_candidate_reason: null,
    state: { ...mock.state }, job: mock.job ? { ...mock.job } : null, recent_jobs: mock.recent,
    production_history: mock.history, staging_history: [],
  });
  if (action === 'prod_rollback') {
    if (mock.mode === 'slow') await new Promise((resolve) => setTimeout(resolve, 400));
    if (mock.mode === 'fail409') return json(route, 409, { error: 'release_in_progress' });
    if (mock.mode === 'fail403') return json(route, 403, { error: 'admin_mfa_required' });
    if (mock.mode === 'fail503') return json(route, 503, { error: 'release_service_unavailable' });
    const jobId = '11111111-2222-3333-4444-555555555555';
    mock.job = { id: jobId, action: 'prod_rollback', target: 'production', status: 'queued', version: 'v2.02.41', from_sha: mock.state.production_sha, to_sha: PREV, created_at: new Date().toISOString(), error_code: null };
    mock.recent = [{ ...mock.job }];
    return json(route, 202, { queued: true, job_id: jobId, action: 'prod_rollback', dispatch: 'dispatched', service: 'GitHub Actions' });
  }
  return json(route, 400, { error: 'invalid_action' });
}

async function attachRoutes(page, mock) {
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === 'cdn.jsdelivr.net') return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* fixture: supabase stub loaded below */' });
    if (url.origin !== 'https://fixture.invalid') return route.abort();
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    if (url.pathname === '/js/supabase-config.js') return route.fulfill({
      status: 200, contentType: 'application/javascript; charset=utf-8',
      body: 'window.SUPABASE_URL="https://fixture.invalid";window.SUPABASE_PUBLISHABLE_KEY="fixture";window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:"fixture-token"}}})}};',
    });
    if (url.pathname === '/release-info.json') return json(route, 200, { environment: 'production', commit: mock.liveSha, version: 'fixture' });
    if (url.pathname === '/functions/v1/beagu-admin-access') return json(route, 200, { permitted: true, mfa_verified: true, role: 'owner' });
    if (url.pathname === '/functions/v1/beagu-release-manager-v1') return handleApi(route, mock, req.postDataJSON());
    const file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    return route.fulfill({ status: 200, contentType: MIME[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
}

async function overflow(page, label) {
  const m = await page.evaluate(() => ({ width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  assert.ok(m.content <= m.width + 1, label + ' horizontal overflow ' + (m.content - m.width) + 'px ' + JSON.stringify(m));
}

async function openModal(page) {
  await page.locator('#releaseProdRollback').click();
  await page.waitForFunction(() => document.querySelector('#rollbackModal') && !document.querySelector('#rollbackModal').hidden);
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const vp of [{ name: 'desktop', width: 1440, height: 1000 }, { name: 'mobile', width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      const errors = [], expectedHttpLogs = [];
      page.on('console', (msg) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (/Failed to load resource: the server responded with a status of (403|409|503)/.test(text)) expectedHttpLogs.push(text);
        else errors.push('console: ' + text);
      });
      page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
      const mock = createMock();
      await attachRoutes(page, mock);
      await page.goto('https://fixture.invalid/admin-updates.html', { waitUntil: 'load' });
      await page.waitForFunction(() => {
        const d = document.querySelector('#releaseDashboard');
        return d && !d.hidden && !document.querySelector('#releaseProdRollback').disabled && document.querySelector('#releaseLiveProof').textContent.includes('일치');
      });
      const label = vp.name + ' ' + vp.width + 'px';

      // 1) 기본 화면 — 현재 웹 / 되돌리기 대상 미리보기 / 이력 뱃지 / 가로 넘침
      assert.equal((await page.locator('#releaseProdVersion').textContent()).trim(), 'v2.02.42', label + ' prod version');
      assert.ok((await page.locator('#releaseProdSha').textContent()).includes('d8844e3b'), label + ' prod sha');
      assert.equal(await page.locator('#releaseRollbackPanel').isVisible(), true);
      assert.equal((await page.locator('#releaseRollbackTargetVersion').textContent()).trim(), 'v2.02.41');
      assert.equal((await page.locator('#releaseRollbackTargetSha').textContent()).trim(), PREV);
      const targetDate = await page.locator('#releaseRollbackTargetDate').textContent();
      assert.ok(targetDate.includes('배포') && targetDate.includes('v2.02.42') && targetDate.includes('d8844e3b'), label + ' target date: ' + targetDate);
      const hint = await page.locator('#releaseRollbackHint').textContent();
      assert.ok(hint.includes('확인 창'), label + ' hint: ' + hint);
      const items = page.locator('#releaseProdHistory .release-history-item');
      assert.ok((await items.count()) >= 5, label + ' history items');
      assert.equal(await page.locator('#releaseProdHistory [data-rollback-target="true"]').count(), 1, label + ' single rollback target badge');
      const targetItem = page.locator('#releaseProdHistory [data-rollback-target="true"]');
      assert.ok((await targetItem.textContent()).includes('v2.02.41') && (await targetItem.textContent()).includes('되돌릴 대상'), label + ' target item text');
      const currentItem = page.locator('#releaseProdHistory .release-history-item').filter({ hasText: '현재 실제 웹' });
      assert.equal(await currentItem.count(), 1, label + ' current badge once');
      assert.ok((await currentItem.textContent()).includes('v2.02.42') && (await currentItem.textContent()).includes('설문으로 이어 주는 코트'), label + ' current item text');
      await overflow(page, label + ' dashboard');

      // 2) 1차 클릭 → 2단계 확인 모달 (비교·사유·접근성·포커스 트랩·ESC)
      await openModal(page);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rollbackCancel', label + ' initial focus cancel');
      const dialogAttrs = await page.locator('.release-modal').evaluate((el) => ({
        role: el.getAttribute('role'), modal: el.getAttribute('aria-modal'), labelled: el.getAttribute('aria-labelledby'), described: el.getAttribute('aria-describedby'), tabindex: el.getAttribute('tabindex'),
      }));
      assert.deepEqual(dialogAttrs, { role: 'dialog', modal: 'true', labelled: 'rollbackModalTitle', described: 'rollbackModalDesc', tabindex: '-1' }, label + ' dialog attrs');
      assert.equal((await page.locator('#rollbackCurrentVersion').textContent()).trim(), 'v2.02.42');
      assert.equal((await page.locator('#rollbackCurrentSha').textContent()).trim(), CURRENT);
      assert.ok((await page.locator('#rollbackCurrentAt').textContent()).includes('배포 시각'));
      assert.equal((await page.locator('#rollbackTargetVersion').textContent()).trim(), 'v2.02.41');
      assert.equal((await page.locator('#rollbackTargetSha').textContent()).trim(), PREV);
      assert.ok((await page.locator('#rollbackTargetAt').textContent()).includes('배포 시각'));
      assert.ok((await page.locator('#rollbackTargetSummary').textContent()).includes('응원이 오가는 코트'));
      assert.equal(await page.locator('#rollbackTargetSummary').isVisible(), true);
      assert.equal((await page.locator('#rollbackConfirm').textContent()).trim(), 'v2.02.41로 되돌리기');
      assert.equal(await page.evaluate(() => document.body.classList.contains('release-modal-open')), true, label + ' scroll lock');
      const modalBox = await page.locator('.release-modal').boundingBox();
      assert.ok(modalBox.x >= -1 && modalBox.x + modalBox.width <= vp.width + 1, label + ' modal within viewport ' + JSON.stringify(modalBox));
      for (const id of ['rollbackClose', 'rollbackCancel', 'rollbackConfirm']) {
        const h = await page.locator('#' + id).evaluate((el) => el.getBoundingClientRect().height);
        assert.ok(h >= 44, label + ' 44px target ' + id + ' h=' + h);
      }
      await overflow(page, label + ' modal');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rollbackConfirm', label + ' tab → confirm');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rollbackClose', label + ' tab wraps → close');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rollbackConfirm', label + ' shift-tab wraps → confirm');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('#rollbackModal').hidden);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'releaseProdRollback', label + ' focus restored');
      assert.equal(await page.evaluate(() => document.body.classList.contains('release-modal-open')), false, label + ' scroll unlock');
      assert.equal(mock.calls.filter((c) => c.action === 'prod_rollback').length, 0, label + ' ESC sends nothing');

      // 3) 취소 버튼
      await openModal(page);
      await page.locator('#rollbackCancel').click();
      await page.waitForFunction(() => document.querySelector('#rollbackModal').hidden);
      assert.equal(mock.calls.filter((c) => c.action === 'prod_rollback').length, 0, label + ' cancel sends nothing');

      // 4) 409 오류 — 모달 유지 · 오류 안내 · 재시도 가능
      await openModal(page);
      await page.locator('#rollbackReason').fill(REASON);
      mock.mode = 'fail409';
      await page.locator('#rollbackConfirm').click();
      await page.waitForFunction(() => { const e = document.querySelector('#rollbackModalError'); return e && !e.hidden && e.textContent.includes('다른 배포가 진행 중입니다'); });
      assert.equal(await page.locator('#rollbackModal').isVisible(), true, label + ' modal stays on 409');
      assert.equal(await page.locator('#rollbackConfirm').isDisabled(), false, label + ' retry enabled');
      assert.equal((await page.locator('#rollbackConfirm').textContent()).trim(), 'v2.02.41로 되돌리기');
      assert.equal(mock.calls.filter((c) => c.action === 'prod_rollback').length, 1, label + ' one 409 call');
      const failedCall = mock.calls.filter((c) => c.action === 'prod_rollback')[0];
      assert.equal(failedCall.expected_production_sha, CURRENT);
      assert.equal(failedCall.expected_rollback_sha, PREV);
      assert.equal(failedCall.confirmed_direct, true);
      assert.equal(failedCall.reason, REASON);
      await overflow(page, label + ' modal error 409');

      // 5) 네트워크 오류 — 친절한 안내 · 모달 유지 · 입력 보존
      await page.evaluate(() => { window.__origFetch = window.fetch; window.__throwNet = true; window.fetch = (...args) => { if (window.__throwNet) { window.__throwNet = false; return Promise.reject(new TypeError('Failed to fetch')); } return window.__origFetch(...args); }; });
      await page.locator('#rollbackConfirm').click();
      await page.waitForFunction(() => { const e = document.querySelector('#rollbackModalError'); return e && !e.hidden && e.textContent.includes('네트워크에 연결할 수 없습니다'); });
      assert.equal(await page.locator('#rollbackModalError').isVisible(), true, label + ' network error shown');
      assert.equal(await page.locator('#rollbackReason').inputValue(), REASON, label + ' reason kept after error');
      assert.equal(mock.calls.filter((c) => c.action === 'prod_rollback').length, 1, label + ' network failure did not reach server');
      await page.evaluate(() => { window.fetch = window.__origFetch; });

      // 6) 성공 — 중복 클릭 방지(지연 응답) · ESC/백드롭 무시 · 성공 상태 전이
      mock.mode = 'slow';
      await page.locator('#rollbackConfirm').click();
      await page.waitForFunction(() => document.querySelector('#rollbackConfirm').disabled === true);
      const busyState = await page.evaluate(() => ({ text: document.querySelector('#rollbackConfirm').textContent, aria: document.querySelector('#rollbackModal').getAttribute('aria-busy'), cancelDisabled: document.querySelector('#rollbackCancel').disabled, closeDisabled: document.querySelector('#rollbackClose').disabled }));
      assert.equal(busyState.text, '되돌리는 중…', label + ' busy text');
      assert.equal(busyState.aria, 'true', label + ' aria-busy');
      assert.equal(busyState.cancelDisabled, true, label + ' cancel disabled while busy');
      assert.equal(busyState.closeDisabled, true, label + ' close disabled while busy');
      await page.evaluate(() => { document.querySelector('#rollbackConfirm').click(); document.querySelector('#rollbackCancel').click(); document.querySelector('#rollbackClose').click(); });
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#rollbackModal').isVisible(), true, label + ' ESC ignored while busy');
      await page.waitForFunction(() => document.querySelector('#rollbackModal').hidden === true);
      await page.waitForFunction(() => document.querySelector('#releaseQueueText').textContent.includes('되돌리기 배포 대기'));
      assert.equal(mock.calls.filter((c) => c.action === 'prod_rollback').length, 2, label + ' exactly one success call (no duplicate)');
      const successCall = mock.calls.filter((c) => c.action === 'prod_rollback')[1];
      assert.equal(successCall.expected_production_sha, CURRENT);
      assert.equal(successCall.expected_rollback_sha, PREV);
      assert.equal(successCall.confirmed_direct, true);
      assert.equal(successCall.reason, REASON);
      const statusText = await page.locator('#releaseStatus').textContent();
      assert.ok(statusText.includes('되돌리기 승인 등록 완료'), label + ' success status: ' + statusText);
      assert.ok((await page.locator('#releaseQueueText').textContent()).includes('v2.02.41'));
      assert.equal(await page.locator('#releaseProdRollback').isDisabled(), true, label + ' rollback disabled while job active');
      assert.ok((await page.locator('#releaseRollbackHint').textContent()).includes('진행 중인 배포가 끝난 뒤'), label + ' active hint');
      assert.ok((await page.locator('#releaseRecentJobs').textContent()).includes('되돌리기'), label + ' recent job marked rollback');
      await overflow(page, label + ' success state');

      // 7) 게시 완료 반영 — 현재 v2.02.41, 되돌리기 대상은 다시 v2.02.42
      mock.job = { ...mock.job, status: 'deployed', finished_at: new Date().toISOString() };
      mock.recent = [{ ...mock.job }];
      mock.state = { ...mock.state, production_sha: PREV, production_version: 'v2.02.41', draft_sha: PREV, draft_version: 'v2.02.41' };
      mock.liveSha = PREV;
      mock.history.unshift({ id: 408, target: 'production', action: 'prod_rollback', version: 'v2.02.41', summary: '관리자 요청에 따라 직전 운영 배포 복원 · 사유: ' + REASON, from_sha: CURRENT, to_sha: PREV, deployed_at: new Date().toISOString() });
      mock.job = null;
      await page.locator('#releaseRefresh').click();
      await page.waitForFunction(() => document.querySelector('#releaseProdVersion').textContent.trim() === 'v2.02.41' && document.querySelector('#releaseLiveProof').textContent.includes('일치') && document.querySelector('#releaseQueueText').textContent.includes('현재 진행 중인 배포가 없습니다'));
      assert.equal((await page.locator('#releaseRollbackTargetVersion').textContent()).trim(), 'v2.02.42', label + ' rollback target becomes previous version after rollback');
      assert.equal((await page.locator('#releaseRollbackTargetSha').textContent()).trim(), CURRENT);
      assert.equal(await page.locator('#releaseProdRollback').isDisabled(), false, label + ' rollback enabled again');
      const firstHistory = page.locator('#releaseProdHistory .release-history-item').first();
      assert.ok((await firstHistory.textContent()).includes('v2.02.41') && (await firstHistory.textContent()).includes('현재 실제 웹'), label + ' rollback row marked current');
      await overflow(page, label + ' after rollback');

      // 8) 403 인증 만료 — 대시보드 숨기고 로그인 안내 + 모달 닫힘
      await openModal(page);
      mock.mode = 'fail403';
      await page.locator('#rollbackConfirm').click();
      await page.waitForFunction(() => !document.querySelector('#releaseLogin').hidden && document.querySelector('#releaseDashboard').hidden && document.querySelector('#rollbackModal').hidden);
      assert.ok((await page.locator('#releaseStatus').textContent()).includes('관리자 인증 필요'), label + ' auth denied message');
      assert.equal(await page.evaluate(() => document.body.classList.contains('release-modal-open')), false, label + ' scroll unlocked after denied');
      await overflow(page, label + ' denied');
      assert.equal(errors.length, 0, label + ' console/page errors: ' + JSON.stringify(errors));
      console.log('PASS v2.02.42 admin rollback ' + label + ' (expected HTTP logs: ' + expectedHttpLogs.length + ')');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
