'use strict';
/*
 * v2.02.33c 로컬 배치 34차 계약 검증 — web_feedback #117·#118·#119·#120·#121·#122
 *  #118·#122 승급 로그인 세션(member_login_sessions_v2) → beagu_level_sessions 브리지(SQL 후보) + 두 저장 키 읽기
 *  #117·#120 챌린지 참여 순번/전용 조사 링크/전용 초대 링크 복구 · 초대 한도·조건·확산 방지 철회
 *  #119 Lv.3 명칭 「내게 맞는 배구지수」 통일 (+ 개발 예정 문구 정리)
 *  #121 스토어 「내 배구공」 상자 제목·「Lv.X · 보유 배구공 N개」 문구 삭제
 *  (정적 계약만 — 네트워크·브라우저 없음)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const challengeHtml = read('challenge.html');
const challengeJs = read('js/challenge.js');
const challengeAccess = read('js/challenge-access-v1.js');
const challengeReferral = read('js/challenge-referral-v1.js');
const challengeInvite = read('js/challenge-invite-v1.js');
const siteVisit = read('js/beagu-site-visit-v1.js');
const storeHtml = read('store.html');
const storeJs = read('js/beagu-store-v1.js');
const storeCss = read('styles/beagu-store-v1.css');
const memberCardHtml = read('member-card.html');
const memberCardJs = read('js/beagu-member-card-v1.js');
const indexHtml = read('index.html');
const levelsHtml = read('levels.html');
const guideLevels = read('guide-levels.html');
const guideInvite = read('guide-invite.html');
const aboutHtml = read('about.html');
const releasePolicy = read('release-policy.html');
const qaCore = read('js/school-qa-core.mjs');
const sql = read('supabase/migrations/20261228230000_batch34_promoted_sessions_and_invite_open_v1.sql');
const edgeQaCore = fs.readFileSync('/workspace/work/v202228/server/batch33/school-qa/core.mjs', 'utf8');

// ── 1. SQL 후보 — 승급 로그인 세션 브리지 (#117·#118·#120·#122) ───────────────────────────────
check('SQL: 승급 세션 이동 헬퍼 promote_login_sessions_v1(uuid) + service_role 전용', sql.includes('create or replace function beagu_private.promote_login_sessions_v1(p_member uuid)') && sql.includes('grant execute on function beagu_private.promote_login_sessions_v1(uuid) to service_role') && !/grant execute on function beagu_private\.promote_login_sessions_v1\(uuid\) to (anon|authenticated)/.test(sql));
check('SQL: 헬퍼가 mls → beagu_level_sessions 이관 후 mls 행 삭제 (access_level 1/2 · on conflict update)', sql.includes('insert into public.beagu_level_sessions as s(token_sha256, access_level, expires_at, like_actor_id, member_id)') && sql.includes('on conflict (token_sha256) do update') && sql.includes('delete from beagu_private.member_login_sessions_v2 where token_hash = r.token_hash'));
check('SQL: 트리거 2종 — 계정 승급(account_level 1·2) · 승급 회원의 Lv.0 로그인 세션 insert', sql.includes('create trigger member_short_codes_promote_sessions_v1') && sql.includes('create trigger member_login_sessions_promote_sessions_v1') && sql.includes('after insert or update of account_level on beagu_private.member_short_codes_v2') && sql.includes('after insert on beagu_private.member_login_sessions_v2'));
check('SQL: beagu_participation_auth_v2 login — account in (1,2) 는 level-session 표로 바로 넣는다', sql.includes('if account in (1,2) then') && sql.includes('values(p_token_hash,case when account>=2 then 2 else 1 end,expiry,member,member);') && sql.includes('tier:=case when account>=2 then 2 else 1 end;'));
check('SQL: beagu_participation_auth_v2 verify — mls 승급 세션을 promote_login_sessions_v1 로 옮긴다', sql.includes('perform beagu_private.promote_login_sessions_v1(member);'));
check('SQL: 기존 실패 중 세션 backfill + mls 정리 (1,2 등급 · 활성 · !disabled)', sql.includes('insert into public.beagu_level_sessions as s(token_sha256, access_level, expires_at, like_actor_id, member_id)\nselect m.token_hash') && sql.includes('delete from beagu_private.member_login_sessions_v2 m') && sql.includes('c.account_level in (1, 2)'));
check('SQL: 되돌리기 근거·위험 주석 포함 (운영 미적용 후보)', sql.includes('운영 DB 미적용 후보') && sql.includes('위험: 방문마다 적립') && sql.includes('되돌리기'));

// ── 2. SQL 후보 — 초대 한도·조건·확산 방지 철회 (#117·#120) ───────────────────────────────────
check('SQL: beagu_site_invite_v1 — LV1_REQUIRED 조건 삭제 (Lv.0부터 발급)', sql.includes('create or replace function public.beagu_site_invite_v1(p_member_id uuid)') && !sql.includes("'error', 'LV1_REQUIRED'") && sql.includes('Lv.0부터 누구나 사이트 입장 초대 링크를 만들 수 있다'));
check('SQL: beagu_site_invite_visit_v1 — 자기 초대·방문자 중복 차단 삭제', sql.includes('create or replace function public.beagu_site_invite_visit_v1(p_code text, p_visitor_hash text, p_visitor_member_id uuid default null::uuid)') && !sql.includes("'outcome', 'self_invite'") && !sql.includes("'outcome', 'duplicate_visitor'") && !sql.includes("where visitor_hash = p_visitor_hash and outcome = 'credited'"));
check('SQL: 방문마다 적립 — visit UUID 를 source_id 에 넣는다', sql.includes('v_visit_id := pg_catalog.gen_random_uuid();') && sql.includes("v_source_id := 'site:' || inv.code || ':' || p_visitor_hash || ':' || v_visit_id::text;") && sql.includes("v_outcome := case when v_awarded then 'credited' else 'cap_reached' end;"));
check('SQL: 방문 기록 unique index 2개 제거(중복 차단용)', sql.includes('drop index if exists beagu_private.site_invite_visits_credited_once_v1;') && sql.includes('drop index if exists beagu_private.site_invite_visits_code_visitor_v1;'));
check('SQL: beagu_referral_code_v1 — LEVEL1_REQUIRED 조건 삭제', sql.includes('create or replace function public.beagu_referral_code_v1(p_member_id uuid default null::uuid, p_visitor_id text default null::text, p_issue boolean default false)') && !sql.includes("'error', 'LEVEL1_REQUIRED'"));

// ── 3. 웹 — 두 저장 키 읽기 (#117·#118·#120·#122) ────────────────────────────────────────────
check('challenge-invite-v1: 두 저장 키(LEVEL · MEMBER_KEY)를 모두 읽는다', challengeInvite.includes("const MEMBER_KEY = 'beagu-member-login-session-v2';") && challengeInvite.includes("localStorage.getItem(KEY) || localStorage.getItem(MEMBER_KEY) || ''"));
check('challenge-invite-v1: 초대 링크 Lv.1 제한 안내 삭제', !challengeInvite.includes('초대 링크는 Lv.1부터 만들 수 있어요') && !challengeInvite.includes("'LV1_REQUIRED'"));
check('challenge-referral-v1: tokenNow() 로 두 저장 키를 읽는다', challengeReferral.includes("const memberSessionKey = 'beagu-member-login-session-v2';") && challengeReferral.includes('const tokenNow = () =>') && !challengeReferral.includes('localStorage.getItem(sessionKey)!=='));
check('challenge-access-v1: MEMBER_SESSION_KEY 읽기 · 확인한 토큰의 키만 지운다', challengeAccess.includes("const MEMBER_SESSION_KEY='beagu-member-login-session-v2';") && challengeAccess.includes("localStorage.getItem(SESSION_KEY)||localStorage.getItem(MEMBER_SESSION_KEY)") && challengeAccess.includes("const clearSaved=(tok='')=>"));
check('challenge.js: currentSession·prepare 가 두 저장 키를 읽는다', challengeJs.includes("const memberSessionKey = 'beagu-member-login-session-v2';") && challengeJs.includes('localStorage.getItem(levelSessionKey)||localStorage.getItem(memberSessionKey)'));

// ── 4. 웹 — 전용 조사 링크 회원번호 기반 보완 (#117·#120) ────────────────────────────────────
check('challenge-referral-v1: 2026 챌린지 기록이 없는 개인 회원은 level-api referral_code 로 전용 조사 링크를 받는다', challengeReferral.includes('async function loadMemberInvite(token)') && challengeReferral.includes("action: 'referral_code', issue: true") && challengeReferral.includes("currentLink = 'https://baeguindex.com/participate.html?ref=' + encodeURIComponent(code);") && challengeReferral.includes('function showMemberInvite(code)'));
check('challenge-referral-v1: identity-unavailable 에서 회원 링크를 먼저 시도', challengeReferral.includes('const token = tokenNow();') && challengeReferral.includes('void loadMemberInvite(token).then((code) => {') && challengeReferral.includes('if (code) { showMemberInvite(code); return; }'));

// ── 5. 웹 — 초대 한도·조건·기기 중복 철회 (#117·#120) ─────────────────────────────────────────
check('challenge.html: 초대 한도 문구·inviteLimit 삭제 · 초대 안내 방문 기준', !challengeHtml.includes('inviteLimit') && !challengeHtml.includes('초대 한도') && challengeHtml.includes('초대받은 동료가 이 링크로 들어오면'));
check('challenge-referral-v1: inviteLimit 표시 코드 삭제', !challengeReferral.includes("get('inviteLimit')") && !challengeReferral.includes("['없음','3회','15회','30회']"));
check('beagu-site-visit-v1: 기기 중복 전송 차단(localStorage sent list) 삭제 — 방문마다 전송', !siteVisit.includes('sentList') && !siteVisit.includes('markSent') && !siteVisit.includes('beagu-site-ref-sent-v1') && siteVisit.includes("body: JSON.stringify({ action: 'site_visit', code, visitor: visitorToken() })"));
check('store.js: 초대 버튼 Lv.1 게이트 삭제 · 비로그인 안내만', !storeJs.includes("Number(state.summary.level ?? 0) < 1") && !storeJs.includes("err === 'LV1_REQUIRED'") && storeJs.includes("const INVITE_LOGIN_NEEDED = '회원증에서 회원번호를 만들거나 로그인하면 만들 수 있어요.';"));
check('member-card.js: 초대 링크 만들기 버튼이 모든 회원 레벨에 열림(Lv.1 게이트 삭제)', !memberCardJs.includes('} else if (level >= 1) {') && memberCardJs.includes("copyInviteBtn.textContent = '설문 초대 링크 만들기';") && memberCardJs.includes("copySiteInviteBtn.textContent = '사이트 초대 링크 만들기';") && !memberCardJs.includes('Lv.1(배구공 100개)부터 만들 수 있어요'));
check('guide-invite.html · release-policy.html: 초대 한도(3회·15회·30회) 안내 철회', !guideInvite.includes('3회 · Lv.2 15회') && guideInvite.includes('초대 링크에는 횟수 제한이 없어요') && !releasePolicy.includes('Lv.1 3회 · Lv.2 15회 · Lv.3 30회') && releasePolicy.includes('횟수 제한 없이'));

// ── 6. #119 — Lv.3 명칭 「내게 맞는 배구지수」 통일 ───────────────────────────────────────────
check('challenge.html: Lv.3 「내게 맞는 배구지수」 · (개발 예정) 삭제 · Lv.0~2 명칭 유지', challengeHtml.includes('<li>Lv.3 내게 맞는 배구지수<span></span></li>') && !challengeHtml.includes('내게 맞는 배구지수 (개발 예정)') && challengeHtml.includes('Lv.0 둘러보기') && challengeHtml.includes('Lv.1 깊이 보기') && challengeHtml.includes('Lv.2 함께 넓히기'));
check('member-card.html: Lv.3 · 내게 맞는 배구지수', memberCardHtml.includes('<h3>Lv.3 · 내게 맞는 배구지수</h3>') && !memberCardHtml.includes('네온과 현장의 기록'));
check('levels.html: Lv.3 카드 제목 내게 맞는 배구지수 · 메타 설명 갱신', levelsHtml.includes('<h2>내게 맞는 배구지수</h2>') && !levelsHtml.includes('네온과 현장의 기록') && !levelsHtml.includes('개발 중인 Lv.3'));
check('guide-levels.html: Lv.3 이름 칸 내게 맞는 배구지수', guideLevels.includes('<tr><td>Lv.3</td><td>내게 맞는 배구지수</td>'));
check('about.html · release-policy.html: Lv.3 「개발 예정」 표기 정리', !aboutHtml.includes('개발 예정(운영 배포 전)') && aboutHtml.includes('<tr><td>Lv.3</td><td>내게 맞는 배구지수</td>') && !releasePolicy.includes('개발 예정. 지금은 운영 배포하지 않아요.') && releasePolicy.includes('<tr><td>Lv.3</td><td>내게 맞는 배구지수</td>'));
check('볼리 FAQ(school-qa-core · Edge 후보 core): Lv.3 명칭·경험치 400 반영, 개발 예정 문구 없음', qaCore.includes('400=Lv.3(내게 맞는 배구지수)') && !qaCore.includes('Lv.3은 개발 예정이에요') && edgeQaCore.includes('「내게 맞는 배구지수」') && !edgeQaCore.includes('Lv.3은 개발 예정이에요'));
check('공개 에이전트 안내(agents): levels·about·release-policy 에 내게 맞는 배구지수 · 옛 이름 없음', read('agents/levels.md').includes('내게 맞는 배구지수') && !read('agents/levels.md').includes('네온과 현장의 기록') && !read('agents/about.md').includes('개발 예정(운영 배포 전)') && !read('agents/release-policy.md').includes('개발 예정. 지금은 운영 배포하지 않아요.'));

// ── 7. #121 — 스토어 「내 배구공」 상자 문구 삭제 ──────────────────────────────────────────────
check('store.html: 「내 배구공」 제목 삭제 · aria-label 보유 배구공 · is-titleless', !storeHtml.includes('id="storeAccountTitle"') && !storeHtml.includes('>내 배구공<') && storeHtml.includes('aria-label="보유 배구공"') && storeHtml.includes('beagu-store-wallet-head is-titleless'));
check('store.js: 로그인 회원의 「Lv.X · 보유 배구공 N개」 줄 삭제(accountText 숨김)', !storeJs.includes("'Lv.' + level + ' · 보유 배구공 '") && storeJs.includes('accountText.hidden = true;') && storeJs.includes('accountText.hidden = false;'));
check('store css: 제목 없는 상자 머리(🏐 오른쪽)', storeCss.includes('.beagu-store-wallet-head.is-titleless{justify-content:flex-end}'));

// ── 8. 캐시 키 — 바뀐 파일은 20261230-v202238p ───────────────────────────────────────────────
check('캐시 키: challenge.html — challenge.js·referral·invite·access 모두 v20261230-v202238p', ['js/challenge.js?v=20261230-v202238p', 'js/challenge-referral-v1.js?v=20261230-v202238p', 'js/challenge-invite-v1.js?v=20261230-v202238p', 'js/challenge-access-v1.js?v=20261230-v202238p'].every((s) => challengeHtml.includes(s)));
check('캐시 키: store.html — beagu-store-v1.js·css v20270101-storecopy1', storeHtml.includes('js/beagu-store-v1.js?v=20270101-storecopy1') && storeHtml.includes('styles/beagu-store-v1.css?v=20270101-storecopy1'));
check('캐시 키: member-card.html — beagu-member-card-v1.js v20261230-v202238p (CSS v202233b 유지)', memberCardHtml.includes('js/beagu-member-card-v1.js?v=20261230-v202238p') && memberCardHtml.includes('styles/beagu-member-card-v1.css?v=20261230-v202238p'));
check('캐시 키: index.html — beagu-site-visit-v1.js v20261230-v202238p', indexHtml.includes('js/beagu-site-visit-v1.js?v=20261230-v202238p'));

// ── 9. JS 구문 ───────────────────────────────────────────────────────────────────────────────
for (const f of ['js/challenge.js', 'js/challenge-access-v1.js', 'js/challenge-referral-v1.js', 'js/challenge-invite-v1.js', 'js/beagu-site-visit-v1.js', 'js/beagu-store-v1.js', 'js/beagu-member-card-v1.js']) {
  check('JS 구문: ' + f, (() => { new vm.Script(read(f)); return true; })());
}

// ── 10. 재현·검증 산출물 ──────────────────────────────────────────────────────────────────────
check('실웹 재현 산출물: repro_live.json · verify 스크립트 존재', fs.existsSync('/workspace/work/v202228/batch34/repro_live.json') && fs.existsSync('/workspace/work/v202228/verify_batch34.cjs'));

console.log(`PASS v202233c local batch 34 — #117~#122 세션 브리지 · 초대 철회 · Lv.3 명칭 · 스토어 문구 (${passed} checks)`);
