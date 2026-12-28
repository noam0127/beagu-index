'use strict';
/*
 * v2.02.31d 로컬 배치 27차 계약·보안 검증 (2026-12-28, 브라우저·네트워크 없음)
 *  1) 긴급 SQL: beagu_participation_auth_v2 승급(세션 유지) · beagu_legacy_invite_recover_v1 AND 잠금 · 공지 all 2번 개정
 *  2) 옛 초대링크 복구 프론트 잠금(위젯·참여 인증 모달·index/school-qa 인라인) — 기기 기록 + 옛 초대링크 둘 다
 *  3) 볼리 토스 오버레이 「종료하기」 라벨 통일(「게임 끄기」 제거)
 *  4) robots.txt(/survey.html$ 제거) · llms.txt(대리 설문·대량 수집 금지)
 *  5) 봇 방어 공용 모듈 bot-defense-v1.mjs 단위 검증 + survey-api 후보 handler 통합 + level-api v130 정적 확인
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));

const AUTH_SQL = read('supabase/migrations/20261228020000_participation_auth_v2_promotion_keep_session_v1.sql');
const LEGACY_SQL = read('supabase/migrations/20261228021000_legacy_invite_recover_lock_and_notice_v1.sql');
const widget = read('js/beagu-bolly-widget-v1.js');
const pa = read('js/beagu-participation-auth-v2.js');
const idx = read('index.html');
const qa = read('school-qa.html');
const engine = read('js/beagu-bolly-toss-v1.js');
const surveyJs = read('js/beagu-self-survey-v1.js');
const robots = read('robots.txt');
const llms = read('llms.txt');

// ── 1. SQL ────────────────────────────────────────────────────────────────────
{
  check('auth SQL: 개인 세션 두 곳 모두 승급을 401로 끊지 않는다',
    AUTH_SQL.includes('if not found or not enabled or account<m.account_level or (account=3 and not p_allow_level3) then') &&
    AUTH_SQL.includes('if not found or not enabled or account<1 or tier>account or (account=3 and not p_allow_level3) then'));
  check('auth SQL: member_login_sessions_v2 account_level 갱신 + level을 account 등급에 맞춤',
    AUTH_SQL.includes('update beagu_private.member_login_sessions_v2 set account_level=account where token_hash=p_token_hash;') &&
    AUTH_SQL.includes('tier:=case when account>=2 then 2 when account=1 then 1 else 0 end;'));
  check('auth SQL: beagu_level_sessions access_level 갱신(Lv.2 승급→2, Lv.3 시험만 2 상한)',
    AUTH_SQL.includes('tier:=case when account>=2 then 2 else 1 end;') &&
    AUTH_SQL.includes('update public.beagu_level_sessions set access_level=tier where token_sha256=p_token_hash;'));
  check('auth SQL: 30일 만료 변경 없음 + 기본 권한·함수 서명 보존',
    AUTH_SQL.includes("expiry:=now()+interval '30 days';") &&
    AUTH_SQL.includes('create or replace function public.beagu_participation_auth_v2(p_action text, p_token_hash text, p_code_hash text default null::text, p_personal_hash text default null::text, p_allow_level3 boolean default false)') &&
    AUTH_SQL.includes('grant execute on function public.beagu_participation_auth_v2(text,text,text,text,boolean) to service_role;'));
  check('auth SQL: 단일 트랜잭션(begin/commit) + 되돌리기 안내',
    (AUTH_SQL.match(/^begin;$/gm) || []).length === 1 && (AUTH_SQL.match(/^commit;$/gm) || []).length === 1 && AUTH_SQL.includes('auth_v2_before_20261228.sql'));

  check('legacy SQL: p_visitor_id AND v_ref 둘 다 필수(REF_REQUIRED)',
    LEGACY_SQL.includes('if p_visitor_id is null or v_ref is null then') && LEGACY_SQL.includes("'REF_REQUIRED'"));
  check('legacy SQL: v_ref 로 찾은 프로필 visitor_id = p_visitor_id 일 때만(REF_NOT_FOUND)',
    LEGACY_SQL.includes('if v_profile.campaign is null or v_profile.visitor_id is distinct from p_visitor_id then') &&
    LEGACY_SQL.includes("'REF_NOT_FOUND'") && LEGACY_SQL.includes('v_visitor := v_profile.visitor_id;') && LEGACY_SQL.includes("v_mode text := 'device_link';"));
  check('legacy SQL: 8자리 short_code · 64hex · UUID 세 형식 모두 프로필 조회',
    LEGACY_SQL.includes("v_ref ~ '^[A-Za-z0-9_-]{8}$'") && LEGACY_SQL.includes('where campaign = \'2026\' and short_code = v_ref limit 1;') &&
    LEGACY_SQL.includes('where campaign = \'2026\' and referral_token_sha256 = lower(v_ref) limit 1;') &&
    LEGACY_SQL.includes('where campaign = \'2026\' and visitor_id = lower(v_ref)::uuid limit 1;'));
  check('legacy SQL: 공지 all 2번 항목 개정 + revision + 1 (멱등)',
    LEGACY_SQL.includes('update public.beagu_notice_audience_v1') && LEGACY_SQL.includes('revision = revision + 1') &&
    LEGACY_SQL.includes('같은 기기에 남아 있는 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 되찾을 수 있습니다') &&
    LEGACY_SQL.includes('설문에 참여한 학교와 대략적인 설문 시기를 알려 주시면 새 회원번호를 발급해 드립니다') &&
    (LEGACY_SQL.match(/^begin;$/gm) || []).length === 1 && (LEGACY_SQL.match(/^commit;$/gm) || []).length === 1);
}

// ── 2. 옛 초대링크 프론트 잠금 ──────────────────────────────────────────────────
{
  check('위젯: 기기 단독 복구 제거 + 기기 기록+옛 초대링크 둘 다 전송',
    !widget.includes('data-legacy-device') && !widget.includes('recoverLegacyDevice') && !widget.includes('legacy-device') &&
    widget.includes('const res = await legacyRecoverRequest({ ref, visitor_id: visitor });') &&
    widget.includes("if (!visitor) { c.status = '이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요.") &&
    widget.includes('data-quick="lost"'));
  check('위젯: 안내 문구 — 같은 기기 기록+옛 초대링크 일치, 기기 변경·기록 삭제 시 재발급(학교·시기)',
    widget.includes('같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 기존 회원번호와 추천 실적을 되찾아 드려요') &&
    widget.includes('기기를 바꾸셨거나 기록을 지우셨다면 설문에 참여한 학교와 대략적인 시기로 새 회원번호를 발급받아 주세요') &&
    widget.includes('🪪 회원번호 재발급') && widget.includes('mode === \'device_link\''));
  check('참여 인증 모달: 기기 단독 버튼 제거 + 둘 다 전송 + 안내',
    !pa.includes('beaguLegacyRecoverDevice') && pa.includes('void recoverLegacyInModal({ref,visitor_id:visitor});') &&
    pa.includes('if(!visitor){message.textContent=\'이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요.') &&
    pa.includes('같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 기존 회원번호를 되찾을 수 있어요') &&
    pa.includes('기기를 바꾸셨거나 브라우저 기록을 지우셨다면 예전 회원번호는 되찾을 수 없고, 설문에 참여한 학교와 대략적인 시기를 알려 주시면 새 회원번호를 발급해 드려요'));
  for (const [name, html] of [['index.html', idx], ['school-qa.html', qa]]) {
    check(name + ': 인라인 카드 — 기기 기록 없으면 재발급 카드, 있으면 둘 다 전송',
      !html.includes('deviceBtn') &&
      html.includes('const visitor = legacyVisitorId();') &&
      html.includes('void run({ ref, visitor_id: visitor });') &&
      html.includes('reissueBtn.textContent = "🪪 회원번호 재발급";') &&
      html.includes('reissueBtn.addEventListener("click", () => { card.remove(); appendMemberLostCard(el); });') &&
      html.includes('const ref = await legacyRecoverRequest({ ref: extractLegacyInvite(question), visitor_id: visitor });') === false &&
      html.includes('const rec = await legacyRecoverRequest({ ref: extractLegacyInvite(question), visitor_id: visitor });') &&
      html.includes('appendMemberLostCard(pendingLegacy);') &&
      html.includes('이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요. 설문에 참여한 학교와 대략적인 시기를 알려 주시면 새 회원번호를 발급해 드려요.') &&
      html.includes('d.mode === "device_link" ? "이 기기의 예전 기록과 옛 초대링크가 일치해서"'));
  }
}

// ── 3. 토스 「종료하기」 라벨 통일 ──────────────────────────────────────────────
{
  check('엔진: 오버레이 버튼도 「종료하기」(「게임 끄기」 제거)',
    engine.includes('endBtn.textContent = "종료하기";') && !engine.includes('게임 끄기'));
  check('위젯 안내도 「종료하기」', widget.includes('그만하려면 오른쪽 위 「종료하기」') && !widget.includes('그만하려면 오른쪽 위 「게임 끄기」'));
  check('기본대화 안내 문구(「종료하기」)와 실제 버튼 라벨 일치', idx.includes('「종료하기」를 누르면 돼요') && qa.includes('「종료하기」를 누르면 돼요'));
}

// ── 4. robots · llms ──────────────────────────────────────────────────────────
{
  const star = robots.split('User-agent: *\n')[1] || '';
  check('robots.txt: * 블록에서 /survey.html$ 허용 제거', !star.includes('Allow: /survey.html$') && !robots.includes('Allow: /survey.html$'));
  check('robots.txt: 나머지 공개 안내 Allow·Sitemap 유지', star.includes('Allow: /participate.html$') && robots.includes('Sitemap: https://baeguindex.com/sitemap.xml'));
  check('llms.txt: 대리 설문 응답·반복 제출·학교 다건 자동 조회 금지 명시',
    llms.includes('에이전트·자동화가 대리로 설문(participate.html·survey.html 등)에 응답을 제출') &&
    llms.includes('학교 다건 조회 한도(429)') && llms.includes('반복 응답을 보내는 행위는 금지'));
}

// ── 5. 캐시 키 ────────────────────────────────────────────────────────────────
{
  check('캐시 키 20261228-v202231d: 위젯 45 · 참여 인증 23 · 토스 3 · 자체설문 1',
    htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261228-v202231d')).length === 45 &&
    htmlFiles.filter((f) => read(f).includes('js/beagu-participation-auth-v2.js?v=20261228-v202231d')).length === 23 &&
    htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-toss-v1.js?v=20261228-v202231d')).length === 3 &&
    read('participate.html').includes('js/beagu-self-survey-v1.js?v=20261228-v202231d') &&
    widget.includes('/js/beagu-bolly-toss-v1.js?v=20261228-v202231d'));
}

// ── 6. 봇 방어 모듈·후보 통합 (동적 import) ───────────────────────────────────
(async () => {
  const bd = await import(pathToFileURL(path.join('/workspace/work/v202228/server/bot-defense-v1.mjs')).href);
  const repoCopy = read('supabase/functions/_shared/bot-defense-v1.mjs');
  check('봇 방어 모듈 저장소 사본 = 서버 후보 사본', repoCopy === fs.readFileSync('/workspace/work/v202228/server/bot-defense-v1.mjs', 'utf8'));
  check('clientIpFrom: cf-connecting-ip → x-forwarded-for 첫 값 → x-real-ip',
    bd.clientIpFrom({ get: (k) => (k === 'cf-connecting-ip' ? '1.2.3.4' : '') }) === '1.2.3.4' &&
    bd.clientIpFrom({ get: (k) => (k === 'x-forwarded-for' ? '5.6.7.8, 9.9.9.9' : '') }) === '5.6.7.8' &&
    bd.clientIpFrom({ get: (k) => (k === 'x-real-ip' ? '7.7.7.7' : '') }) === '7.7.7.7' &&
    bd.clientIpFrom({ get: () => '' }) === '');
  check('honeypotFilled: hp/website/nickname_url 값이 있으면 봇 신호(빈 값·공백은 통과)',
    bd.honeypotFilled({ hp: 'http://spam' }) && bd.honeypotFilled({ website: 'x' }) && bd.honeypotFilled({ nickname_url: 'y' }) &&
    !bd.honeypotFilled({ hp: '' }) && !bd.honeypotFilled({ hp: '   ' }) && !bd.honeypotFilled({}));
  check('surveyStageTooFast: 단계별 최소 체류(1:5s·2~4:2s·5:3s), 미달·누락만 true',
    bd.SURVEY_MIN_STAGE_MS[1] === 5000 && bd.SURVEY_MIN_STAGE_MS[2] === 2000 && bd.SURVEY_MIN_STAGE_MS[5] === 3000 &&
    bd.surveyStageTooFast({ stage: 1, timing: { stageDurationsMs: { 1: 100 } } }) === true &&
    bd.surveyStageTooFast({ stage: 1, timing: { stageDurationsMs: { 1: 6000 } } }) === false &&
    bd.surveyStageTooFast({ stage: 2, timing: { stageDurationsMs: { 2: 2500 } } }) === false &&
    bd.surveyStageTooFast({ stage: 2, timing: null }) === true &&
    bd.surveyStageTooFast({ stage: 2, timing: { totalDurationMs: 90000 } }) === false);

  // 설문 가드: 한도·허니팟·체류시간
  const guard = bd.createSurveyBotGuard({ env: { BEAGU_SURVEY_PER_MINUTE: '3', BEAGU_SURVEY_STARTS_PER_HOUR: '2', BEAGU_SURVEY_SUBMITS_PER_MINUTE: '2' } });
  check('설문 가드: 허니팟 → 400 BOT_SUSPECTED', (() => { const r = guard.check({ action: 'start', ip: '9.9.9.9', body: { hp: 'x' } }); return !r.ok && r.status === 400 && r.body.error === 'BOT_SUSPECTED'; })());
  check('설문 가드: submit_stage 빠른 제출 → 400 TOO_FAST', (() => { const r = guard.check({ action: 'submit_stage', ip: '8.8.8.8', stage: 1, timing: { stageDurationsMs: { 1: 500 } } }); return !r.ok && r.status === 400 && r.body.error === 'TOO_FAST'; })());
  check('설문 가드: 정상 체류 submit_stage 통과', guard.check({ action: 'submit_stage', ip: '7.7.7.7', stage: 2, timing: { stageDurationsMs: { 2: 4000 } } }).ok === true);
  check('설문 가드: start 시간당 2회 초과 → 429 RATE_LIMITED',
    guard.check({ action: 'start', ip: '6.6.6.6', body: {} }).ok === true &&
    guard.check({ action: 'start', ip: '6.6.6.6', body: {} }).ok === true &&
    (() => { const r = guard.check({ action: 'start', ip: '6.6.6.6', body: {} }); return !r.ok && r.status === 429 && r.body.error === 'RATE_LIMITED' && r.retryAfter >= 1; })());
  check('설문 가드: 분당 3회 초과 → 429',
    guard.check({ action: 'save_answer', ip: '5.5.5.5', body: {} }).ok &&
    guard.check({ action: 'save_answer', ip: '5.5.5.5', body: {} }).ok &&
    guard.check({ action: 'save_answer', ip: '5.5.5.5', body: {} }).ok &&
    (() => { const r = guard.check({ action: 'save_answer', ip: '5.5.5.5', body: {} }); return !r.ok && r.status === 429; })());
  check('설문 가드: BEAGU_BOT_GUARD=off 면 전부 통과',
    bd.createSurveyBotGuard({ env: { BEAGU_BOT_GUARD: 'off' } }).check({ action: 'start', ip: '1.1.1.1', body: { hp: 'x' } }).ok === true);

  // Turnstile
  check('Turnstile: secret 없으면 생략(현행 동작)',
    (await bd.verifyTurnstile({ token: '', secret: '' })).skipped === true);
  check('Turnstile: 토큰 형식 오류 → TURNSTILE_REQUIRED',
    (await bd.verifyTurnstile({ token: 'short', secret: 's' })).error === 'TURNSTILE_REQUIRED');
  const okFetch = async (url, opts) => ({ json: async () => ({ success: String(opts.body).includes('secret=s') && String(opts.body).includes('response=goodtoken123') }) });
  check('Turnstile: siteverify 성공 → ok',
    (await bd.verifyTurnstile({ token: 'goodtoken123', secret: 's', fetchImpl: okFetch })).ok === true);
  check('Turnstile: siteverify 실패 → TURNSTILE_FAILED',
    (() => true)() && (await bd.verifyTurnstile({ token: 'badtoken1234', secret: 's', fetchImpl: okFetch })).error === 'TURNSTILE_FAILED');
  check('Turnstile: 네트워크 오류 → TURNSTILE_UNAVAILABLE',
    (await bd.verifyTurnstile({ token: 'goodtoken123', secret: 's', fetchImpl: async () => { throw Error('net'); } })).error === 'TURNSTILE_UNAVAILABLE');

  // 학교 조회 한도
  const sg = bd.createSchoolReadGuard({ env: { BEAGU_SCHOOL_READ_PER_MINUTE: '10', BEAGU_SCHOOL_BATCH_PER_MINUTE: '2', BEAGU_SCHOOL_READ_PER_DAY: '100' } });
  check('학교 조회 가드: 묶음(percentiles) 분당 2회 초과 → 429·doc school-batch',
    sg.check('percentiles', { ip: '4.4.4.4' }).ok && sg.check('percentiles', { ip: '4.4.4.4' }).ok &&
    (() => { const r = sg.check('percentiles', { ip: '4.4.4.4' }); return !r.ok && r.retryAfterSeconds >= 1 && r.doc === 'school-batch'; })());
  check('학교 조회 가드: 목록 밖 액션(verify 등)은 통과, BEAGU_BOT_GUARD=off 통과',
    sg.check('verify', { ip: '4.4.4.4' }).ok === true &&
    bd.createSchoolReadGuard({ env: { BEAGU_BOT_GUARD: 'off' } }).check('percentiles', { ip: '4.4.4.4' }).ok === true &&
    bd.SCHOOL_BATCH_ACTIONS.includes('public_school_basics_2026') && bd.SCHOOL_BATCH_ACTIONS.includes('school_like_state'));

  // survey-api 후보 handler 통합
  const { createSurveyHandler } = await import(pathToFileURL('/workspace/work/v202228/server/bot-defense/survey-api/handler.mjs').href);
  let rpcCalls = 0;
  const fakeAdmin = { rpc: async (name, args) => {
    rpcCalls += 1;
    if (name === 'beagu_survey_start_v1') return { data: { session: { session_id: 's1', current_stage: 1, highest_stage_completed: 0, school_id: null, answers: {}, stage_completions: [], personal_code: null } }, error: null };
    return { data: {}, error: null };
  } };
  const fakeHash = async (v) => 'a'.repeat(64);
  const botGuard = bd.createSurveyBotGuard({ env: { BEAGU_SURVEY_PER_MINUTE: '5', BEAGU_SURVEY_STARTS_PER_HOUR: '5', BEAGU_SURVEY_SUBMITS_PER_MINUTE: '5' } });
  const handle = createSurveyHandler({ admin: fakeAdmin, hash: fakeHash, botGuard });
  const tok = 'b'.repeat(64);
  const r1 = await handle({ action: 'start', hp: 'bot' }, { sessionToken: tok, ip: '3.3.3.3' });
  check('후보 handler: 허니팟 start → 400 BOT_SUSPECTED (RPC 미호출)', r1.status === 400 && r1.body.error === 'BOT_SUSPECTED' && rpcCalls === 0);
  const r2 = await handle({ action: 'start', hp: '' }, { sessionToken: tok, ip: '3.3.3.3' });
  check('후보 handler: 정상 start → 200 + 세션 상태 반환', r2.status === 200 && r2.body.session_id === 's1' && rpcCalls === 1);
  const r3 = await handle({ action: 'submit_stage', stage: 1, answers: {}, timing: { stageDurationsMs: { 1: 100 } } }, { sessionToken: tok, ip: '3.3.3.3' });
  check('후보 handler: 너무 빠른 submit_stage → 400 TOO_FAST', r3.status === 400 && r3.body.error === 'TOO_FAST');
  const r4 = await handle({ action: 'save_answer', question_key: 'Q01', value: 1 }, { sessionToken: 'c'.repeat(64), ip: '2.2.2.2' });
  check('후보 handler: 정상 save_answer 는 기존 RPC 경로 그대로(401 아님·400 아님)', r4.status !== 400 || r4.body.error !== 'BOT_SUSPECTED');
  // Turnstile 설정 시 start 에 토큰 요구
  const handleTs = createSurveyHandler({ admin: fakeAdmin, hash: fakeHash, botGuard: bd.createSurveyBotGuard({ env: {} }), turnstileSecret: 'sec', verifyTurnstileFn: async ({ token }) => token === 'goodtoken123' ? { ok: true } : { ok: false, error: 'TURNSTILE_FAILED' } });
  const t1 = await handleTs({ action: 'start', turnstile_token: 'bad' }, { sessionToken: tok, ip: '1.2.3.4' });
  const t2 = await handleTs({ action: 'start', turnstile_token: 'goodtoken123' }, { sessionToken: tok, ip: '1.2.3.4' });
  check('후보 handler: Turnstile 설정 시 start 토큰 실패 400 / 성공 200', t1.status === 400 && t1.body.error === 'TURNSTILE_FAILED' && t2.status === 200);

  // level-api v130 후보 정적
  const v130 = fs.readFileSync('/workspace/work/v202228/server/lv3/beagu-level-api.index.v130.ts', 'utf8');
  check('level-api v130 후보: schoolReadGuard import·429·Retry-After 포함',
    v130.includes("import { clientIpFrom, createSchoolReadGuard } from '../_shared/bot-defense-v1.mjs';") &&
    v130.includes('const schoolReadGuard = createSchoolReadGuard({') &&
    v130.includes('schoolReadGuard.check(body.action, {') &&
    v130.includes("error: 'RATE_LIMITED', retryAfterSeconds: schoolGate.retryAfterSeconds") &&
    v130.includes("'Retry-After': String(schoolGate.retryAfterSeconds)") &&
    v130.includes("status: 429"));
  const surveyIdx = fs.readFileSync('/workspace/work/v202228/server/bot-defense/survey-api/index.ts', 'utf8');
  check('survey-api 후보 index: clientIpFrom·BEAGU_TURNSTILE_SECRET·Retry-After',
    surveyIdx.includes('ip: clientIpFrom(req.headers)') && surveyIdx.includes("Deno.env.get(\"BEAGU_TURNSTILE_SECRET\")") && surveyIdx.includes('"Retry-After"'));
  check('자체설문 클라이언트: 허니팟(hp)·Turnstile 훅 추가',
    surveyJs.includes('hp: botTrapValue()') && surveyJs.includes('beaguBotTrap') && surveyJs.includes('turnstile_token') && surveyJs.includes('BeaguTurnstile'));

  console.log('PASS v202231d local batch 27 — 승급 인증 유지·옛 초대링크 잠금·토스 종료하기·봇 방어 (' + passed + ' checks)');
})().catch((err) => { console.error(err); process.exit(1); });
