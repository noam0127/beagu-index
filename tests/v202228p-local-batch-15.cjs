'use strict';
/*
 * v2.02.28p 로컬 배치 15차 계약 검증 (브라우저·네트워크 없음)
 *  1) 배구공(재화)·경험치(EXP, 레벨 기준) 이원화(A안) — SQL 마이그레이션 + Edge 후보 + UI 전면 전환
 *  2) 우측 하단 비서 볼리 — 살아있는 단문 말풍선 · 조용히 보기 · 보상 획득 말풍선(+N 🏐 / +N EXP)
 *  3) 말풍선 형태 웹 개선·불편 접수 (기능 동일, 입력 폼 → 말풍선 대화)
 *  4) 위젯 볼리 회원 이전 대화 자동 불러오기 (history 액션 · 본인 대화만)
 *  5) 체류 배구공 잡기 — 10분 뒤 5분마다 상자 경계를 따라 굴러가는 배구공 · +1 🏐 (EXP 0, STAY_CATCH)
 *  6) 옛 초대링크·같은 기기 visitor_id 로 회원 복구 (메인 볼리·위젯 볼리·회원증 모달 · 채팅창 URL 붙여넣기 즉시 복구)
 *  7) 기존 설문 초대 실적 소급 적립(valid_referrals × 20, points·exp_points 양쪽) + 공지사항 5번
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const readServer = (p) => fs.readFileSync(path.join('/workspace/work/v202228/server', p), 'utf8');
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));

const MIG = 'supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql';
const sql = read(MIG);
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const ps = readServer('points-system-v1.mjs');

// ── 1. 경험치 이원화 (SQL) ───────────────────────────────────────────────────
{
  check('migration file exists + header notes operating DB not applied', sql.includes('v2.02.28p 로컬 배치 15차') && sql.includes('운영 미적용 후보') && sql.trim().startsWith('-- ===='));
  check('ledger reason/source CHECK 확장', sql.includes("'STAY_CATCH'") && sql.includes("'SITE_INVITE'") && sql.includes("'ARCADE_PLAY'") && sql.includes("'stay','legacy_referral_backfill'") && sql.includes('point_ledger_v1_reason_code_check') && sql.includes('point_ledger_v1_source_type_check'));
  check('exp_points 컬럼 + CHECK + 기존 양(+) 1:1 이관', sql.includes('add column if not exists exp_points integer not null default 0') && sql.includes('check (exp_points >= 0 and exp_points <= 1000)') && sql.includes('disable trigger point_ledger_no_update_delete') && sql.includes('update beagu_private.point_ledger_v1 set exp_points = points where points > 0 and exp_points = 0;') && sql.includes('enable trigger point_ledger_no_update_delete'));
  check('point_exp_v1 + point_earned_v1 = 경험치', /create or replace function beagu_private\.point_exp_v1\(p_member uuid\)[\s\S]*?sum\(exp_points\)/.test(sql.toLowerCase()) && /create or replace function beagu_private\.point_earned_v1\(p_member uuid\)[\s\S]*?select beagu_private\.point_exp_v1\(p_member\)/.test(sql.toLowerCase()));
  check('point_award_v1: EXP 사유 목록 + exp_points 기록', sql.includes("v_is_exp := p_reason in ('SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',") && sql.includes("'COUPON_LV1','INVITE_VALID','SITE_INVITE','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE',") && sql.includes("'ADMIN_ADJUST','REISSUE_LV2');") && sql.includes('v_exp := case when v_is_exp then v_grant else 0 end;') && sql.includes('(member_id, points, exp_points, reason_code, survey_year, source_type, source_id, note, created_by)'));
  check('point_award_v1: 게임·체류는 EXP 0 (Lv.0 99 상한 제거)', !sql.includes('Lv.0 상한 99개 적용') && !sql.includes('v_grant := least(p_points, 99)') && !/'ARCADE_PLAY','GAME_BALL','STAY_CATCH'\]/.test(sql.split("v_is_exp := p_reason in")[1].split(');')[0]));
  check('point_spend_v1 / points_summary / store: exp_points 병기', sql.includes("'exp_points', beagu_private.point_exp_v1(p_member)") && sql.includes("'exp_points', v_exp,") && sql.includes('select id, points, exp_points, reason_code, reason_code as reason') && sql.includes("'exp_points', (v_spend->>'earned_points')::int"));
  check('point_spend_v1: STORE_SPEND 행은 exp_points 기본 0(EXP 불변)', /insert into beagu_private\.point_ledger_v1[\s\S]{0,300}STORE_SPEND/.test(sql) && /\(p_member, -p_points, 'STORE_SPEND', p_source_type, p_source_id, coalesce\(p_note, ''\), 'system'\)/.test(sql));
  // 체류 배구공
  check('beagu_stay_ball_award_v1: 정책 12/270/600/300 + STAY_CATCH(stay) + EXP 0', sql.includes('create or replace function public.beagu_stay_ball_award_v1(') && sql.includes("('stay_ball_daily_limit', 12,") && sql.includes("('stay_ball_min_interval_seconds', 270,") && sql.includes("('stay_ball_first_spawn_seconds', 600,") && sql.includes("('stay_ball_interval_seconds', 300,") && sql.includes("'STAY_CATCH', 1, 'stay'") && sql.includes("'exp', 0,"));
  check('stay ball: 쿨다운·하루 상한·멱등 source_id + grant service_role', sql.includes("'outcome', 'too_soon'") && sql.includes("'outcome', 'daily_limit_reached'") && sql.includes("v_source := 'stay:' || v_member::text || ':' || v_day || ':' || p_round_id;") && sql.includes('grant execute on function public.beagu_stay_ball_award_v1(uuid, text, text) to service_role;'));
  // 초대 실적 소급
  check('legacy referral backfill: valid_referrals × 20 → points·exp_points 양쪽, INVITE_VALID, legacy_referral_backfill', sql.includes("least(p.valid_referrals * 20 - (chunk.i - 1) * 1000, 1000),") && sql.includes("'INVITE_VALID', 2026, 'legacy_referral_backfill',") && sql.includes('join beagu_private.member_legacy_identities_v2 m') && sql.includes('cross join lateral generate_series(1, ceil(p.valid_referrals * 20 / 1000.0)::int) as chunk(i)') && sql.includes('on conflict (reason_code, source_type, source_id) do nothing') && sql.includes('not p.disabled'));
  check('legacy referral backfill: 1,000 초과 chunk 접미사 + NOT EXISTS 멱등', sql.includes("case when chunk.i = 1 then p.visitor_id::text else p.visitor_id::text || ':' || chunk.i::text end") && sql.includes('and not exists ('));
  // 옛 초대링크 복구 (학교명·시기·참여코드 없음)
  {
    const fn = (sql.match(/create or replace function public\.beagu_legacy_invite_recover_v1\(([\s\S]*?)\)\s*returns jsonb/) || [])[1] || '';
    check('legacy recover signature: ref·visitor_id·token_hash 만 (학교·시기·참여코드 없음)', /p_ref text default null/.test(fn) && /p_visitor_id uuid default null/.test(fn) && /p_token_hash text default null/.test(fn) && !/school|date|code_input|window/i.test(fn));
    check('legacy recover: 8자리 short_code · 64hex 토큰 · UUID 해석 + visitor → member_legacy_identities_v2', sql.includes("v_ref ~ '^[A-Za-z0-9_-]{8}$'") && sql.includes('and short_code = v_ref') && sql.includes("v_ref ~ '^[a-f0-9]{64}$'") && sql.includes('and referral_token_sha256 = v_ref') && sql.includes('from beagu_private.member_legacy_identities_v2 li') && sql.includes("where li.campaign = '2026' and li.visitor_id = v_visitor"));
    check('legacy recover: members_v1 보장 → 새 10자리 회원번호 → 30일 세션', sql.includes('insert into beagu_private.members_v1(member_id, participation_code, credential_hash)') && sql.includes('on conflict (member_id) do nothing;') && sql.includes('v_code := beagu_private.member_short_code_v2(v_member);') && sql.includes("insert into beagu_private.member_login_sessions_v2(token_hash, member_id, account_level, expires_at)") && sql.includes("interval '30 days'"));
    check('legacy recover: mode device/invite_link · member_number·level·exp_points·total_points 반환 · 계정 등급 올리기만', sql.includes("v_mode := case when p_visitor_id is not null and p_visitor_id = v_visitor then 'device' else 'invite_link' end;") && sql.includes("'member_number', v_code") && sql.includes("'exp_points', beagu_private.point_exp_v1(v_member)") && sql.includes('set account_level = 2 where member_id = v_member and not disabled') && sql.includes("'MEMBER_DISABLED'") && sql.includes('grant execute on function public.beagu_legacy_invite_recover_v1(text, uuid, text) to service_role;'));
  }
  check('notice item 5 appended idempotently (audience all)', sql.includes('update public.beagu_notice_audience_v1') && sql.includes("where audience = 'all'") && sql.includes('5. 예전에 동료에게 보냈던 초대링크로 회원번호를 되찾을 수 있습니다.') && sql.includes("and body not like '%5. 예전에 동료에게 보냈던 초대링크%'") && sql.includes('revision = revision + 1'));
  check('migration wrapped in single transaction', (sql.match(/^begin;$/m) || []).length === 1 && (sql.match(/^commit;$/m) || []).length === 1);
}

// ── 2. Edge 후보(_shared points-system + v126 index) ─────────────────────────
{
  check('POINTS_ACTIONS: stay_ball_award · history · legacy_recover', ps.includes('"stay_ball_award", "history", "legacy_recover"'));
  check('reason labels: STAY_CATCH · SITE_INVITE · REISSUE_LV2', ps.includes("STAY_CATCH: \"체류 배구공 잡기 (+1개)\"") && ps.includes("SITE_INVITE: \"사이트 입장 초대 (1명당 +10개)\"") && ps.includes("REISSUE_LV2: \"회원번호 재발급 (설문 참여 확인)\""));
  check('stay_ball_award handler: round_id 규칙 + rpc + 403 MEMBER_REQUIRED', ps.includes('if (action === "stay_ball_award") {') && ps.includes('/^[a-z0-9-]{8,64}$/.test(roundId)') && ps.includes('admin.rpc("beagu_stay_ball_award_v1"') && ps.includes('"MEMBER_REQUIRED"'));
  check('history handler: 세션 member_id → personalChatOwner → qa_chat_threads/qa_chat_messages 최근 20건', ps.includes('if (action === "history") {') && ps.includes('function personalChatOwner') && ps.includes('"beagu-qa-personal-v1:" + String(memberId).toLowerCase()') && ps.includes('hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16), "a" + hex.slice(17, 20), hex.slice(20, 32)') && ps.includes('.from("qa_chat_threads")') && ps.includes('.from("qa_chat_messages")') && ps.includes('.limit(20)') && ps.includes('p.answer_links') && ps.includes('p.follow_ups'));
  check('history handler: 비회원·공용 세션은 빈 목록, 남의 대화 조회 없음(본문 member_id 무시)', ps.includes('return { status: 200, body: { ok: true, member: false, thread_id: null, thread_title: null, items: [] } };') && ps.includes('.eq("user_id", owner)') && /if \(action === "history"\) \{[\s\S]{0,900}body\.member_id/.test(ps) === false && /if \(action === "history"\) \{[\s\S]{0,300}Object\.keys\(body\)\.some/.test(ps));
  check('legacy_recover handler: ref 정규화 + visitor_id 화이트리스트 + 새 64hex 토큰 해시 + rpc', ps.includes('if (action === "legacy_recover") {') && ps.includes('["action", "ref", "visitor_id"].includes(k)') && ps.includes('function extractLegacyRef') && ps.includes('admin.rpc("beagu_legacy_invite_recover_v1"') && ps.includes('p_token_hash: await sha256hex(freshToken)') && ps.includes('token: freshToken') && ps.includes('"REF_REQUIRED"') && ps.includes('"LEGACY_RECOVER_UNAVAILABLE"'));
  check('buildPointsSummaryView: exp_points + earned_points 호환 + level은 경험치 기준', ps.includes('exp_points: exp,') && ps.includes('earned_points: earned,') && ps.includes('const earned = exp;') && ps.includes('pointsToNext = nextThreshold === null ? 0 : Math.max(0, nextThreshold - exp);'));
  const v125 = readServer('beagu-level-api.index.v125.ts');
  const v126 = readServer('beagu-level-api.index.v126.ts');
  check('v126 후보 = v125 인덱스 그대로(이번 배치는 _shared 만 변경)', v126 === v125 && v126.length > 10000);
}

// ── 3. 위젯: 비서 볼리·말풍선 웹접수·대화 복원·체류 배구공·옛 초대링크 ────────
{
  check('비서 볼리 표기 + 조용히 보기 + 보상 말풍선 DOM', widget.includes('비서 볼리') && widget.includes('id="beaguBwBubble"') && widget.includes('id="beaguBwBubbleText"') && !widget.includes('beaguBwBubbleMute') && widget.includes('id="beaguBwQuietToggle"') && widget.includes('id="beaguBwGain"') && widget.includes('aria-live="polite"'));
  check('단문 말풍선 풀(5줄) + 동적 경험치·배구공 + 전자책 예정 한 줄', widget.includes('const PROACTIVE_LINES = [') && widget.includes("'선생님 곁에서 돕는 비서, 볼리예요!'") && widget.includes("'지금 경험치는 ' + points.exp.toLocaleString('ko-KR') + ' EXP, 배구공은 ' + points.balls.toLocaleString('ko-KR') + '개예요 🏐'") && widget.includes("'메뉴에서 챌린지를 열면 동료를 초대하고 미션을 할 수 있어요!'") && widget.includes("'가끔 페이지를 떠도는 배구공을 잡아 모아 보세요!'") && widget.includes("'스토어에서 전자책도 곧 만나요 📚'"));
  check('말풍선 간격 12~16초 · 표시 4.6초 · 조용히 보기 localStorage', widget.includes('scheduleProactive(12000 + Math.floor(Math.random() * 4000))') && widget.includes('bubbleHideTimer = setTimeout(() => { bubble.classList.remove(\'is-show\'); bubble.hidden = true; }, 4600);') && widget.includes("const QUIET_KEY = 'beagu-bolly-quiet-v1';") && widget.includes('setQuiet') && widget.includes('isQuiet: () => quiet'));
  check('보상 획득 말풍선: announceGain + CustomEvent(beagu:reward-gain) + points_summary 증가분 감지', widget.includes('window.BeaguBollyWidget = {') && widget.includes('announceGain,') && widget.includes("window.addEventListener('beagu:reward-gain'") && widget.includes("parts.push('+ ' + exp.toLocaleString('ko-KR') + ' EXP')") && widget.includes("parts.push('+ ' + balls.toLocaleString('ko-KR') + ' 🏐')") && widget.includes('async function syncPoints(announce)') && widget.includes('if (announce && prev && (expGain > 0 || ballGain > 0)) announceGain({ balls: ballGain, exp: expGain });'));
  check('보상 말풍선 CSS: 떠오르는 +N·note 모드·reduced-motion', widgetCss.includes('.beagu-bw-gain{') && widgetCss.includes('.beagu-bw-gain.is-show{') && widgetCss.includes('@keyframes beaguBwGainFloat') && widgetCss.includes('.beagu-bw-gain.is-note{') && widgetCss.includes('.beagu-bw-bubble.is-show{') && widgetCss.includes('.beagu-bw-quiet-toggle{'));
  check('살아있는 볼리: 숨쉬기/둥실 CSS + reduced-motion', widgetCss.includes('beaguBwBreathe') && widgetCss.includes('.beagu-bw-anim{animation:beaguBwFloat 2.8s ease-in-out infinite,beaguBwBreathe 3.6s ease-in-out infinite}') && /\.beagu-bw-anim\{animation:none\}/.test(widgetCss));

  // 말풍선 웹 불편 접수
  check('말풍선 웹접수: 입력 폼 제거 + 칩·대화 단계(describe/detail/confirm)', !widget.includes('data-issue-text') && !widget.includes('beagu-bw-textarea') && widget.includes('const ISSUE_TYPE_CHIPS = [') && widget.includes("act: 'issue-pick'") && widget.includes("act: 'issue-submit'") && widget.includes('async function submitIssueFlow()') && widget.includes("state.issue = { step: 'describe'") && widget.includes("step: 'detail'"));
  check('말풍선 웹접수: 기존 기능(beagu-web-feedback-v1 submit · kind web_issue · 완료 안내) 유지', widget.includes("const res = await api({ action: 'submit', device_id: deviceId(), kind: 'web_issue', page: pageLabel().slice(0, 200), body: bodyText });") && widget.includes("'접수됐어요 ✅ 웹 불편 #' + res.data.id + '번으로 받았어요. 확인해서 고치면 「📋 내 접수 상태」에서 알려 드릴게요.'") && widget.includes('function issueBodyFromText(text) {') && widget.includes('openIssueFlow(issueBodyFromText(text) || previousUserText());'));

  // 회원 이전 대화 복원
  check('위젯 대화 복원: history 호출 + 이전 대화 표시 + save_history/thread_id 유지', widget.includes('async function loadHistoryIntoChat(gen)') && widget.includes("body: JSON.stringify({ action: 'history' })") && widget.includes('state.historyMember = d.member === true;') && widget.includes('state.threadId =') && widget.includes('restored: true') && widget.includes("beagu-bw-restored-tag") && widget.includes("const historyMember = state.historyMember === true && !!token && !testSource;") && widget.includes('payload.save_history = true;') && widget.includes('if (state.threadId) payload.thread_id = state.threadId;') && widget.includes('void loadHistoryIntoChat(chatGen);'));
  check('위젯 대화 복원: 비회원·시험 질문은 저장 없음 + 닫으면 대화 비움', widget.includes("if (testSource) { payload.is_test = true; payload.source_kind = testSource; }") && widget.includes('state.historyLoaded = false;') && widget.includes('state.chat = [];'));

  // 체류 배구공
  check('체류 배구공: 600초 뒤 300초마다 · 상자 경계 굴러가기 · 클릭 +1 (EXP 0)', widget.includes('const STAY_FIRST_MS = 600 * 1000;') && widget.includes('const STAY_EVERY_MS = 300 * 1000;') && widget.includes("ball.className = 'beagu-sb-ball';") && widget.includes('function stayTrackRect()') && widget.includes('place(s, speed * t * 1.8);') && widget.includes("ball.dataset.track =") && widget.includes("body: JSON.stringify({ action: 'stay_ball_award', round_id: roundId })") && widget.includes('announceGain({ balls: 1, exp: 0 });') && widget.includes("ball.addEventListener('click'") && widget.includes('function initStayBall()') && widget.includes('stayTickTimer = setInterval(stayTick, 15000);'));
  check('체류 배구공: 비회원 안내 · 결과별 안내(too_soon/daily_limit/401) · 시험 훅', widget.includes("announceNote('회원번호로 로그인하면 체류 배구공을 모을 수 있어요 🏐 (회원증에서 로그인)')") && widget.includes("d.outcome === 'daily_limit_reached'") && widget.includes("d.outcome === 'too_soon'") && widget.includes('res.status === 401') && widget.includes('window.__beaguStayBallTest = {') && widget.includes('spawn: (opts) => spawnStayBall(opts || {}),'));
  check('체류 배구공 CSS: fixed·34px·z-index·is-caught pop', widgetCss.includes('.beagu-sb-ball{position:fixed;') && widgetCss.includes('.beagu-sb-ball.is-caught{') && widgetCss.includes('@keyframes beaguSbPop'));

  // 옛 초대링크 복구(위젯)
  check('위젯 옛 초대링크: 칩·카드·URL 붙여넣기 즉시 복구·자동 로그인', widget.includes("{ label: '🔗 옛 초대링크로 찾기', act: 'legacy' }") && widget.includes('function openLegacyFlow(prefillRef)') && widget.includes("data-card=\"legacy\"") && widget.includes("data-legacy-ref=") && widget.includes('function legacyInviteIntent(text)') && widget.includes('function extractLegacyInvite(text)') && widget.includes("if (kind === 'legacy_invite') {") && widget.includes('async function recoverLegacyFrom(payload, botMsg, gen)') && widget.includes('function storeRecoveredSession(data)') && widget.includes("action: 'legacy_recover'") && widget.includes("localStorage.setItem('beagu-level-session-v1', token)") && widget.includes("new Event('beagu:level-state-change')") && widget.includes('function legacyVisitorId()') && !widget.includes('data-legacy-device=') && !widget.includes('recoverLegacyDevice') && widget.includes('visitor_id: visitor') && widget.includes('data-quick=\"lost\"'));
  check('위젯 옛 초대링크: 잠금(같은 기기 기록+옛 초대링크) 뒤에도 학교명·참여코드 입력란 없음 + classify 순서 유지', widget.includes('참여코드·학교 이름은 묻지 않아요') && widget.includes('같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만') && !widget.includes('data-lost-school-skip') && widget.indexOf("if (legacyInviteIntent(t)) return 'legacy_invite';") > 0 && widget.indexOf("if (legacyInviteIntent(t)) return 'legacy_invite';") < widget.indexOf("if (memberLostText(t)) return 'member_lost';"));
  check('위젯 캐시 키 20270101-copy1 (47쪽) + 위젯 내 CSS 키', htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20270101-copy1')).length === 47 && widget.includes('beagu-bolly-widget-v1.css?v=20270101-copy1'));
}

// ── 4. 메인 볼리(index.html / school-qa.html) + 회원증 모달 ───────────────────
{
  const idx = read('index.html'), qa = read('school-qa.html');
  for (const [name, html] of [['index.html', idx], ['school-qa.html', qa]]) {
    check(name + ': 옛 초대링크 URL 채팅창 붙여넣기 즉시 복구', html.includes('function legacyInviteIntent(text)') && html.includes('function extractLegacyInvite(text)') && html.includes('async function legacyRecoverRequest(payload)') && html.includes('const res = await fetch(MEMBER_LOOKUP_API, { method: "POST"') && html.includes('action: "legacy_recover"') && html.includes('if (legacyInviteIntent(question)) {') && html.includes('fillLegacyRecoverResult(pendingLegacy, rec);') && html.includes('function storeRecoveredSession(data, messageText)') && html.includes('window.__memberCodeResultPending = String(messageText)') && html.includes('"beagu:level-state-change"') && html.includes('function appendLegacyRecoverCard(el)') && html.includes('legacyBtn.textContent = "🔗 옛 초대링크로 찾기";') && html.includes('function legacyVisitorId()') && html.includes('data-legacy') === false);
    check(name + ': 복구 안내 문구(회원번호·경험치·배구공·참여코드 안 물음)', html.includes('경험치 " + Number(d.exp_points ?? 0).toLocaleString("ko-KR") + " EXP · 배구공 " + Number(d.total_points ?? 0).toLocaleString("ko-KR") + "개 · Lv."') && html.includes('참여코드·학교 이름은 묻지 않았어요.') && html.includes('새 회원번호 '));
    check(name + ': 붙여넣기 복구는 질문 한도 차감 없음(ask 앞에서 반환)', html.indexOf('if (legacyInviteIntent(question)) {') < html.indexOf('const pending = addMessage("bot", "볼리가 생각하는 중이에요…");'));
    check(name + ': 누적 배구공 문구 제거 → 경험치 200 EXP 안내', html.includes(' · 경험치 200 EXP · 배구공 200개 · Lv.2') && !html.includes(' · 누적 배구공 200개 · Lv.2'));
  }
  const noComment = (s) => s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  check('index.html / school-qa.html 인라인 앱 동일(주석 한 줄 차이만)', noComment((idx.match(/<script>\n"use strict";([\s\S]*?)<\/script>/) || [])[1] || '') === noComment((qa.match(/<script>\n"use strict";([\s\S]*?)<\/script>/) || [])[1] || ''));
  const pa = read('js/beagu-participation-auth-v2.js');
  check('회원증 모달: 옛 초대링크 찾기 토글·입력·되찾기 + 기기 기록 필수 잠금(v2.02.31d)', pa.includes('id="beaguLegacyRecoverToggle"') && pa.includes('id="beaguLegacyRef"') && pa.includes('id="beaguLegacyRecoverSubmit"') && pa.includes('beaguLegacyRecoverDevice') === false && pa.includes('async function recoverLegacyInModal(payload)') && pa.includes("action:'legacy_recover'") && pa.includes("storeRecoveredSession") === false && pa.includes("localStorage.setItem(KEY,data.token);localStorage.removeItem(MEMBER_KEY);") && pa.includes('recoveredLegacy:true') && pa.includes('visitor_id:visitor') && pa.includes('같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만'));
  check('회원증 모달 캐시 키 v202238p (25쪽)', htmlFiles.filter((f) => read(f).includes('js/beagu-participation-auth-v2.js?v=20261230-v202238p')).length === 25);
}

// ── 5. UI 전면 전환: 경험치(EXP) / 보유 배구공 ────────────────────────────────
{
  const member = stripComments(read('member-card.html')), mcJs = read('js/beagu-member-card-v1.js');
  check('회원증: 보유 배구공 + ✨ 경험치(EXP) + 안내문 + 수직 막대 EXP', member.includes('🏐 보유 배구공 <strong id="memberCardBalls">0개</strong>') && member.includes('✨ 경험치(EXP) <strong id="memberCardEarned">0 EXP</strong>') && !member.includes('memberCardBallsNote') && member.includes('<span>0 EXP · Lv.0</span>') && member.includes('<span>100 EXP · Lv.1</span>') && member.includes('<span>200 EXP · Lv.2</span>') && member.includes('<span>400 EXP · Lv.3</span>') && member.includes('설문·적립코드 100 EXP') && !member.includes('Lv.3(400 EXP)은 준비 중') && member.includes('네온 회원증 디자인(네온 스매시)'));
  check('회원증 JS: EXP 표시·남은 EXP 힌트·원장 EXP/🏐·PNG 경험치', mcJs.includes("earnedEl.textContent = fmt(earned) + ' EXP'") && mcJs.includes("'지금 Lv.' + lv + ' · 경험치(EXP) ' + fmt(earned) + ' · ' + nextNote") && mcJs.includes("'Lv.' + (lv + 1) + '까지 ' + fmt(Math.max(0, nextThreshold - earned)) + ' EXP 남았어요.'") && mcJs.includes('lv === 0 ? 100 : lv === 1 ? 200 : 400') && mcJs.includes("'+' + fmt(expPts) + ' EXP · +' + fmt(pts) + ' 🏐'") && mcJs.includes("'경험치(EXP): 레벨 기준 · 스토어에서 써도 줄지 않음'") && mcJs.includes('STAY_CATCH: \'체류 배구공 잡기 (배구공만)\'') && mcJs.includes("Number.isFinite(Number(summary.exp_points)) ? Number(summary.exp_points)"));
  const store = stripComments(read('store.html')), storeJs = read('js/beagu-store-v1.js');
  check('스토어(v2.02.30d 지시로 경험치(EXP) 표시 제거): 보유 배구공만 · 보상 배지 · 게임/체류 문구', store.includes('id="storeBallCount"') && !store.includes('storeBallEarned') && !store.includes('✨ 경험치(EXP)</span>') && !store.includes('storeBallNote') && store.includes('1,000점당 +1 🏐</span>') && store.includes('체류 90초 누적 뒤 5분마다 +1개</span>') && store.includes('beagu-reward-badge">1명당 +100 🏐</b>') && store.includes('beagu-reward-badge">1명당 +10 🏐</b>') && store.includes('beagu-reward-badge">🏐 최대 +320</b> · 기수별 1회') && !storeJs.includes('function summaryExp()') && storeJs.includes('accountText.hidden = true;')); // v2.02.33c(배치 34차 #121): Lv.X · 보유 배구공 줄 삭제
  const levels = read('levels.html'), pw = read('js/beagu-points-widget-v1.js');
  check('levels: 경험치 totals·note·체류 배구공 규칙', levels.includes('✨ 경험치(EXP)</span>') && levels.includes('<small>EXP</small>') && levels.includes('경험치(EXP)는 레벨을 정하는 기준이라 스토어에서 사용해도 줄지 않고') && levels.includes('<span>0 EXP · Lv.0</span>') && levels.includes('체류 배구공 · +1 🏐 (경험치 없음)') && levels.includes('게임 적립 · 1,000점당 배구공 +1 🏐 (경험치 없음)') && levels.includes('설문 1스테이지 없이 게임·체류 배구공만 모으면 Lv.1은 열리지 않아요'));
  check('포인트 위젯 JS: 경험치 기준 setPoints·힌트·원장 EXP·STAY_CATCH 라벨', pw.includes('경험치(EXP) ${earned} (Lv.2 기준 200 EXP 중 ${pct}%)') && pw.includes('expPts > 0 ? `+${expPts} EXP · +${pts} 🏐` : `+${pts} 🏐`') && pw.includes('STAY_CATCH: \'체류 배구공 잡기 (배구공만)\'') && pw.includes('경험치 ${remain} EXP 남았어요') && pw.includes('const earnedPoints = Number.isFinite(Number(data.exp_points)) ? Number(data.exp_points)'));
  const survey = read('js/beagu-self-survey-v1.js');
  check('자체설문: 경험치(EXP) 표시', survey.includes('경험치(EXP) ${earnedPoints}') && survey.includes('경험치(EXP) <strong>${earnedPoints}</strong>') && !survey.includes('누적 배구공'));
  check('안내문 전면 전환: 누적 배구공 제거 + 경험치(EXP)/체류 배구공 문구', ['challenge.html', 'faq.html', 'about.html', 'guide-levels.html', 'release-policy.html', 'terms.html'].every((f) => !stripComments(read(f)).includes('누적 배구공')) && read('faq.html').includes('<strong>✨ 경험치(EXP)</strong>는 레벨 기준이에요.') && read('challenge.html').includes('게임·체류 배구공은 경험치 없이 배구공만') && read('terms.html').includes('경험치(EXP)로 정해지는 열람 범위'));
  check('faq JSON-LD 도 경험치 문구로 갱신', (read('faq.html').match(/경험치\(EXP\)는 레벨 기준/g) || []).length >= 1 && read('faq.html').includes('보유 배구공은 스토어에서 쓸 수 있는 현재 잔액이고, 경험치(EXP)는 레벨 기준이에요.'));
  check('agents 안내 재생성: levels/faq/about/release-policy 에 경험치 문구', read('agents/levels.md').includes('경험치(EXP)') && read('agents/faq.md').includes('경험치(EXP)') && read('agents/about.md').includes('경험치(EXP)') && read('agents/release-policy.md').includes('경험치(EXP)'));
  check('school-qa-core FAQ: 누적 획득 배구공 제거', !read('js/school-qa-core.mjs').includes('누적 획득 배구공'));
}

// ── 6. Edge 후보 동작 시험 (동적 import) ──────────────────────────────────────
(async () => {
  const mod = await import(pathToFileURL('/workspace/work/v202228/server/points-system-v1.mjs').href);
  check('Edge extractLegacyRef: URL/코드/토큰/UUID 추출', mod.extractLegacyRef('https://baeguindex.com/r/#AbC12dEf') === 'AbC12dEf' && mod.extractLegacyRef('https://baeguindex.com/participate.html?ref=AbC12dEf&x=1') === 'AbC12dEf' && mod.extractLegacyRef('AbC12dEf') === 'AbC12dEf' && mod.extractLegacyRef('링크는 https://baeguindex.com/r/#Zz9_-aBc 였어요') === 'Zz9_-aBc' && mod.extractLegacyRef('11111111-1111-4111-8111-111111111111') === '11111111-1111-4111-8111-111111111111' && mod.extractLegacyRef('안녕하세요') === '');
  const view = mod.buildPointsSummaryView({ total_points: 80, exp_points: 130, earned_points: 130, level: 1, policy: { lv1_threshold: 100, lv2_threshold: 200 } });
  check('Edge buildPointsSummaryView: exp_points=경험치 · total_points=보유 배구공 · points_to_next 경험치 기준', view.exp_points === 130 && view.earned_points === 130 && view.total_points === 80 && view.points_to_next === 70 && view.level === 1);
  const legacyView = mod.buildPointsSummaryView({ total_points: 80, earned_points: 130, level: 1 });
  check('Edge buildPointsSummaryView: exp_points 없는 옛 응답도 호환', legacyView.exp_points === 130);
  check('Edge POINTS_ACTIONS 에 새 액션 3개', ['stay_ball_award', 'history', 'legacy_recover'].every((a) => mod.POINTS_ACTIONS.includes(a)));
  console.log('PASS v202228p local batch 15 (' + passed + ' checks)');
})().catch((err) => { console.error(err); process.exit(1); });
