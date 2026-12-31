'use strict';
/*
 * v2.02.42 관리자 화면 롤백 버튼 완성 계약 검증 (2026-12-31 · 로컬 커밋만, 실웹 배포 없음)
 *  ① admin-updates.html / js / css — 2단계 확인 모달 · 대상 비교 · 사유 입력 · 접근성 · 캐시 키
 *  ② rollbackInfo 계산 — 직전 운영 버전/버전명/배포 시각 (data_refresh 제외, rollback 뒤 대상)
 *  ③ Edge beagu-release-manager-v1 — prod_rollback 사유 기록(기존 호출과 호환) · 권한 경계 유지
 *  ④ SQL beagu_release_transition_v2 — 직전 from_sha 검증 그대로 (SQL 변경 없음)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) {
    console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400)));
    assert.ok(cond, name);
  }
  passed += 1;
};

const html = read('admin-updates.html');
const js = read('js/beagu-admin-updates-v1.js');
const css = read('styles/beagu-admin-updates-v1.css');
const edge = read('supabase/functions/beagu-release-manager-v1/index.ts');
const sql = read('supabase/release-transition-v2.sql');
const KEY = '20261231-admin-rollback';

// ── ① 프런트 계약 ────────────────────────────────────────────────────────────
check('캐시 키 css/js ' + KEY, html.includes('styles/beagu-admin-updates-v1.css?v=' + KEY) && html.includes('js/beagu-admin-updates-v1.js?v=' + KEY) && !html.includes('dispatch-auth-20261211'));
for (const id of [
  'releaseProdRollback', 'releaseRollbackPanel', 'releaseRollbackTargetVersion', 'releaseRollbackTargetSha',
  'releaseRollbackTargetDate', 'releaseRollbackHint', 'rollbackModal', 'rollbackModalTitle', 'rollbackModalDesc',
  'rollbackClose', 'rollbackCurrentVersion', 'rollbackCurrentSha', 'rollbackCurrentAt',
  'rollbackTargetVersion', 'rollbackTargetSha', 'rollbackTargetAt', 'rollbackTargetSummary',
  'rollbackReason', 'rollbackModalError', 'rollbackCancel', 'rollbackConfirm',
]) check('HTML id ' + id, html.includes('id="' + id + '"'));
check('접근성: role=dialog · aria-modal · aria-labelledby · aria-describedby · tabindex=-1',
  /id="rollbackModal"[\s\S]*role="dialog"[\s\S]*aria-modal="true"[\s\S]*aria-labelledby="rollbackModalTitle"[\s\S]*aria-describedby="rollbackModalDesc"[\s\S]*tabindex="-1"/.test(html));
check('되돌리기 버튼이 안내 문구와 연결(aria-describedby)', /id="releaseProdRollback"[^>]*aria-describedby="releaseRollbackHint"/.test(html));
check('오류 영역 role=alert', /id="rollbackModalError"[^>]*role="alert"/.test(html));
check('사유 입력 maxlength=200 · 선택 표기', /<label for="rollbackReason">되돌리는 사유 \(선택\)<\/label>/.test(html) && /id="rollbackReason"[^>]*maxlength="200"/.test(html));
check('모달 숨김 규칙([hidden]) ', css.includes('.release-modal-backdrop[hidden]{display:none!important}'));
check('44px 터치 영역: 모달 버튼/닫기', css.includes('.release-modal-close{flex:0 0 auto;width:44px;height:44px') && css.includes('.release-modal-actions button{min-height:44px'));
check('모바일 비교 카드 1열 + 화살표 회전', css.includes('@media(max-width:560px)') && css.includes('.release-compare{grid-template-columns:1fr;gap:8px}') && css.includes('.release-compare-arrow{transform:rotate(90deg)'));
check('innerHTML 미사용', !/innerHTML\s*=/.test(js));
check('기존 window.confirm 롤백 문구 제거', !js.includes('복원하시겠습니까? 모든 방문자에게 적용됩니다.'));
check('window.confirm 은 기존 적용/등록 3곳만 유지', (js.match(/window\.confirm\(/g) || []).length === 3);
check('롤백 버튼은 모달만 연다(직접 요청 금지)', /function command\(action\)\{\s*if\(action==="prod_rollback"\)\{[^}]*openRollbackModal\(\);return;\}/.test(js));
for (const token of [
  'let rollbackOpen=false,rollbackBusy=false,rollbackSnapshot=null',
  'function rollbackInfo(data){',
  'function openRollbackModal(){',
  'function closeRollbackModal(){',
  'function syncRollbackModal(){',
  'async function confirmRollback(){',
  'document.addEventListener("keydown",rollbackKeydown)',
  'event.key==="Escape"',
  'event.key!=="Tab"',
  'root.contains(active)',
  'rollbackReason").value.replace(/\\s+/g," ").trim().slice(0,200)',
  'expected_rollback_sha:rollback',
  'confirmed_direct:true',
  'reason?{reason}:{}',
  '"되돌리는 중…"',
  'aria-busy',
  'if(err.status===401||err.status===403)',
  'err.code=timeout?"timeout":"network_error"',
  'err.status=401;err.code="session_expired"',
  'network_error',
  'syncRollbackModal();',
  'const rollbackBlocked=busy||draftEditing||active||mismatch||!rb.available;',
  'renderHistory("releaseProdHistory",prodHist,{targetSha:rb.available?rb.targetSha:null,currentSha:s.production_sha})',
  'release-badge-target',
  'release-badge-current',
  '되돌릴 대상',
  '현재 실제 웹',
  '(job.action==="prod_rollback"?"되돌리기 ":"")',
]) check('JS ' + token.slice(0, 70), js.includes(token));
check('실패 시 모달 유지 + 오류 안내 + 재시도 가능', js.includes('showRollbackError(err?.message||"되돌리기 요청에 실패했습니다.");') && js.includes('resetRollbackButtons();'));
check('상태 변경 감지 시 대상 재확인 경고', js.includes('배포 상태가 바뀌어 대상을 다시 불러왔습니다. 내용을 확인한 뒤 다시 눌러 주세요.'));
check('no_production_rollback · release_in_progress 안내 유지', js.includes('no_production_rollback:"되돌릴 수 있는 이전 운영 버전이 없습니다."') && js.includes('release_in_progress:"다른 배포가 진행 중입니다. 완료 후 다시 시도하세요."'));
check('confirmRollback 안에서 liveIsCurrent 재확인', /async function confirmRollback\(\)\{[\s\S]*if\(!liveIsCurrent\(snap\.production_sha\)\)/.test(js));

// ── ② rollbackInfo 계산 ─────────────────────────────────────────────────────
const rbStart = js.indexOf(' function rollbackInfo(data){');
const rbEnd = js.indexOf(' function message(', rbStart);
const rollbackInfo = new Function(js.slice(rbStart, rbEnd) + ';return rollbackInfo;')();
const CURRENT = 'd8844e3b191bd3a2e735249eb474e5f087d7c708';
const PREV = 'e9458ad524dfa863ceb6a64fe64cb756680ba678';
const OLDER = 'f3ed34c2817519e79ea2aa4257b051ed35cf4ed6';
const history = [
  { id: 407, target: 'production', action: 'data_refresh', version: 'v2.02.42', summary: '공개 학교 목록 자동 갱신', from_sha: CURRENT, to_sha: CURRENT, deployed_at: '2026-12-31T05:00:00Z' },
  { id: 406, target: 'production', action: 'prod_apply', version: 'v2.02.42', summary: '설문으로 이어 주는 코트', from_sha: PREV, to_sha: CURRENT, deployed_at: '2026-12-31T04:11:31Z' },
  { id: 405, target: 'production', action: 'prod_apply', version: 'v2.02.41', summary: '응원이 오가는 코트', from_sha: OLDER, to_sha: PREV, deployed_at: '2026-12-31T03:43:03Z' },
  { id: 404, target: 'production', action: 'prod_apply', version: 'v2.02.40', summary: '지역을 다시 찾고 읽는 코트', from_sha: '9405902f827dcd94c797b30523ce59d90506a728', to_sha: OLDER, deployed_at: '2026-12-31T01:57:06Z' },
];
{
  const info = rollbackInfo({ state: { production_sha: CURRENT, production_version: 'v2.02.42' }, production_history: history });
  check('rollbackInfo: data_refresh 를 건너뛰고 직전 non-data_refresh 행의 from_sha 를 대상으로', info.available === true && info.targetSha === PREV && info.currentSha === CURRENT);
  check('rollbackInfo: 현재 버전·배포 시각', info.currentVersion === 'v2.02.42' && info.currentDeployedAt === '2026-12-31T04:11:31Z');
  check('rollbackInfo: 대상 버전명·배포 시각·요약', info.targetVersion === 'v2.02.41' && info.targetDeployedAt === '2026-12-31T03:43:03Z' && info.targetSummary === '응원이 오가는 코트');
}
{
  const info = rollbackInfo({ state: { production_sha: CURRENT, production_version: 'v2.02.42' }, production_history: [] });
  check('rollbackInfo: 이력 없으면 사용 불가', info.available === false && info.targetSha === '');
  const same = rollbackInfo({ state: { production_sha: CURRENT, production_version: 'v2.02.42' }, production_history: [{ action: 'prod_apply', version: 'v2.02.42', from_sha: CURRENT, to_sha: CURRENT, deployed_at: '2026-12-31T04:11:31Z' }] });
  check('rollbackInfo: from_sha === production_sha 면 사용 불가', same.available === false);
}
{
  // 직전 배포가 되돌리기(rollback)였던 경우: 서버와 같이 그 rollback 행의 from_sha 가 다음 대상.
  const rbHistory = [
    { id: 408, action: 'prod_rollback', version: 'v2.02.41', summary: '관리자 요청에 따라 직전 운영 배포 복원 · 사유: 오류', from_sha: CURRENT, to_sha: PREV, deployed_at: '2026-12-31T06:00:00Z' },
    history[1], history[2],
  ];
  const info = rollbackInfo({ state: { production_sha: PREV, production_version: 'v2.02.41' }, production_history: rbHistory });
  check('rollbackInfo: 되돌리기 직후에는 되돌리기 전 버전(v2.02.42)이 대상', info.available === true && info.targetSha === CURRENT && info.targetVersion === 'v2.02.42' && info.currentVersion === 'v2.02.41' && info.targetDeployedAt === '2026-12-31T04:11:31Z');
}
{
  const info = rollbackInfo({ state: { production_sha: CURRENT, production_version: 'v2.02.42' }, production_history: [{ action: 'prod_apply', version: 'v2.02.42', summary: 'x', from_sha: PREV, to_sha: CURRENT, deployed_at: '2026-12-31T04:11:31Z' }] });
  check('rollbackInfo: 대상 배포 행이 없으면 버전명은 비고 해시는 표시', info.available === true && info.targetSha === PREV && info.targetVersion === '' && info.targetDeployedAt === null);
}

// ── ③ Edge prod_rollback 사유 기록 (격리 mock) ──────────────────────────────
const PREV2 = PREV;
const BASE = CURRENT;
let stateRow = { id: 1, production_sha: BASE, production_version: 'v2.02.42', draft_sha: BASE, draft_version: 'v2.02.42', draft_summary: 'fixture' };
let historyRows = [{ target: 'production', action: 'prod_apply', from_sha: PREV2, to_sha: BASE, deployed_at: '2026-12-31T04:11:31Z' }];
const jobs = [], audit = [], enqueued = [];
let handler;
function query(table) {
  let operation = 'select', value = null, filters = [];
  const all = () => table === 'beagu_site_release_state_v1' ? [stateRow]
    : table === 'beagu_site_release_jobs_v1' ? jobs
    : table === 'beagu_site_release_history_v1' ? historyRows
    : table === 'beagu_admin_accounts' ? [{ user_id: 'owner', role: 'owner', enabled: true }]
    : [];
  const matches = (r) => filters.every((f) => f(r));
  const execute = () => {
    let found = all().filter(matches);
    if (operation === 'insert') {
      if (table === 'beagu_site_release_jobs_v1') { const j = { id: '00000000-0000-0000-0000-000000000042', status: 'queued', ...value }; jobs.push(j); found = [j]; }
      else if (table === 'beagu_admin_audit_events') { audit.push(value); found = [value]; }
    }
    if (operation === 'update') found.forEach((r) => Object.assign(r, value));
    return { data: found, error: null };
  };
  const q = {
    select() { return q; },
    eq(k, v) { filters.push((r) => r[k] === v); return q; },
    neq(k, v) { filters.push((r) => r[k] !== v); return q; },
    in(k, v) { filters.push((r) => v.includes(r[k])); return q; },
    order() { return q; },
    limit() { return q; },
    insert(v) { operation = 'insert'; value = v; return q; },
    update(v) { operation = 'update'; value = v; return q; },
    async single() { const r = execute(); return { ...r, data: r.data[0] || null }; },
    async maybeSingle() { return q.single(); },
    then(resolve, reject) { return Promise.resolve(execute()).then(resolve, reject); },
  };
  return q;
}
const db = {
  from: query,
  auth: { getUser: async () => ({ data: { user: { id: 'owner' } }, error: null }) },
  rpc: async (name, args) => {
    if (name === 'beagu_admin_active_mfa_session') return { data: true, error: null };
    if (name !== 'beagu_release_transition_v2') throw Error('unexpected rpc ' + name);
    if (args.p_action === 'enqueue') {
      const p = args.p_payload;
      enqueued.push(p);
      if (p.action !== 'prod_rollback' || p.target !== 'production' || p.from_sha !== stateRow.production_sha || p.to_sha !== PREV2) return { data: { error: 'direct_confirmation_required' }, error: null };
      return { data: { id: '00000000-0000-0000-0000-000000000042' }, error: null };
    }
    throw Error('unexpected transition ' + args.p_action);
  },
};
const mockFetch = async (url) => {
  const u = String(url);
  if (u.includes('/contents/release-info.json?ref=' + PREV2)) {
    return new Response(JSON.stringify({ content: Buffer.from(JSON.stringify({ version: 'v2.02.41' })).toString('base64') }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw Error('unexpected network ' + u);
};
const context = {
  createClient: () => db, createRemoteJWKSet: () => ({}), jwtVerify: async () => ({ payload: {} }),
  Deno: { env: { get: () => '' }, serve: (fn) => { handler = fn; } },
  URL, Request, Response, TextDecoder, Uint8Array, AbortSignal, atob, console, fetch: mockFetch,
};
vm.runInNewContext(stripTypeScriptTypes(edge.replace(/^import .*;$/gm, ''), { mode: 'strip' }), context);
const jwt = 'stub.' + Buffer.from(JSON.stringify({ sub: 'owner', aal: 'aal2', session_id: 'session' })).toString('base64url') + '.stub';
async function call(action, fields = {}, token = jwt) {
  const headers = { 'Content-Type': 'application/json', Origin: 'https://baeguindex.com' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await handler(new Request('https://example.test', { method: 'POST', headers, body: JSON.stringify({ action, ...fields }) }));
  return { status: res.status, body: await res.json() };
}
(async () => {
  assert.equal((await call('prod_rollback', {}, null)).status, 401);
  const original = historyRows;
  historyRows = [];
  assert.equal((await call('prod_rollback', {})).body.error, 'no_production_rollback');
  historyRows = original;
  assert.equal((await call('prod_rollback', { expected_production_sha: BASE, expected_rollback_sha: 'f'.repeat(40), confirmed_direct: true })).body.error, 'direct_confirmation_required');
  assert.equal((await call('prod_rollback', { expected_production_sha: BASE, expected_rollback_sha: PREV2, confirmed_direct: false })).body.error, 'direct_confirmation_required');
  assert.equal(jobs.length, 0);

  const rawReason = '  설문\t링크\n오류가\u0007 확인되어\r\n직전 버전으로 되돌립니다 ' + '가'.repeat(260);
  const expectedReason = ('설문 링크 오류가 확인되어 직전 버전으로 되돌립니다 ' + '가'.repeat(260)).slice(0, 200);
  const saved = await call('prod_rollback', { expected_production_sha: BASE, expected_rollback_sha: PREV2, confirmed_direct: true, reason: rawReason });
  check('Edge: 사유 포함 prod_rollback 202 접수', saved.status === 202 && saved.body.queued === true && saved.body.action === 'prod_rollback' && saved.body.job_id === '00000000-0000-0000-0000-000000000042', saved);
  check('Edge: 사유 정리(제어문자·공백 정리, 200자 제한)', enqueued.length === 1 && enqueued[0].summary === '관리자 요청에 따라 직전 운영 배포 복원 · 사유: ' + expectedReason, enqueued[0] && enqueued[0].summary.slice(0, 80));
  check('Edge: job.version 은 release-info.json 의 복원 버전(v2.02.41)', enqueued[0].version === 'v2.02.41' && enqueued[0].to_sha === PREV2 && enqueued[0].from_sha === BASE);
  check('Edge: 감사 기록에 job·sha·version·reason', audit.length === 1 && audit[0].event_type === 'site_release_prod_rollback' && audit[0].outcome === 'success' && audit[0].details.reason === expectedReason && audit[0].details.to_sha === PREV2 && audit[0].details.version === 'v2.02.41');

  jobs.length = 0; audit.length = 0; enqueued.length = 0;
  const noReason = await call('prod_rollback', { expected_production_sha: BASE, expected_rollback_sha: PREV2, confirmed_direct: true });
  check('Edge: 사유 없는 기존 호출과 호환', noReason.status === 202 && enqueued[0].summary === '관리자 요청에 따라 직전 운영 배포 복원' && !('reason' in audit[0].details));
  check('Edge: 관리자 권한 경계 유지(owner()+aal2+active mfa 검사, 무토큰 401)', edge.includes('if(!userId)return error("admin_mfa_required",403,origin)') && edge.includes('if(err||account?.enabled!==true||account.role!=="owner")return null;') && edge.includes('c?.aal!=="aal2"') && edge.includes('beagu_admin_active_mfa_session'));
  check('Edge: 응답 본문 크기 제한(14000) 유지', edge.includes('if(raw.length>14000)return error("body_too_large",413,origin)'));
  check('SQL: prod_rollback 은 최신 non-data_refresh 이력의 from_sha 만 허용(변경 없음)', sql.includes("elsif p_payload->>'action'='prod_rollback' then") && sql.includes("where target='production' and action<>'data_refresh' order by deployed_at desc,id desc limit 1") && sql.includes('if prev is null or prev is distinct from dest or dest=s.production_sha then return jsonb_build_object(\'error\',\'direct_confirmation_required\'); end if;'));
  check('워크플로: admin-updates 변경 시 배포 컨트롤러 트리거 경로 유지', /^\s*-\s*['"]?admin-updates\.html['"]?\s*$/m.test(read('.github/workflows/beagu-release-controller.yml')) && /^\s*-\s*['"]?js\/beagu-admin-updates-v1\.js['"]?\s*$/m.test(read('.github/workflows/beagu-release-controller.yml')));

  console.log('PASS: admin rollback modal contract · rollbackInfo · Edge reason audit · SQL/auth boundary (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
