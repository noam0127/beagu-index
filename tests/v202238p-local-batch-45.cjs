'use strict';
/*
 * v2.02.38p 로컬 배치 45차 계약 검증 (2026-12-30 · 로컬 커밋만, 자정 통합 배포 대기)
 *
 *  ① 신규 개인회원 챌린지 참여 순번 949번~ — SQL 후보 + Edge beagu-challenge-identity + challenge.js·challenge-referral-v1.js
 *  ② 1일 1회 출석 체크 배구공 +5 (EXP 0) — SQL 후보 + Edge points-system-v1(스테이징) + level-state/participation-auth 토스트
 *  ③ 볼리 UI — 안경은 우측 하단 위젯만 · 노트북은 생각 중일 때만 · 왼쪽 앞 비스듬한 입체 노트북
 *  ④ 학교 상세 승진가산점(Lv.2·Lv.3) · 회원증 개인정보 안내 상자 겹침 · 스토어 「모두의 피드」 설명
 *  ⑤ 피드카드 꾸미기 503 — 배치33 3개 테이블 member_id FK → point_accounts_v1 교체
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const SQL_PATH = 'supabase/migrations/20261230150000_batch45_challenge_seq_and_attendance_v1.sql';
const sql = read(SQL_PATH);
const challengeJs = read('js/challenge.js');
const referralJs = read('js/challenge-referral-v1.js');
const levelState = read('js/beagu-level-state-v1.js');
const participation = read('js/beagu-participation-auth-v2.js');
const widget = read('js/beagu-bolly-widget-v1.js');
const skins = read('js/beagu-bolly-skins-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const memberCardJs = read('js/beagu-member-card-v1.js');
const memberCardCss = read('styles/beagu-member-card-v1.css');
const memberCardHtml = read('member-card.html');
const schoolReport = read('school-report.html');
const storeHtml = read('store.html');
const indexHtml = read('index.html');
const schoolQaHtml = read('school-qa.html');
const ci = read('supabase/functions/beagu-challenge-identity/index.ts');
const KEY = '20261230-v202238p';

// ── ① 챌린지 순번 949번~ ────────────────────────────────────────────────────
check('SQL: 949 하한 · 다음 번호 = max(participants)+1 · advisory lock 2026,2601', sql.includes('if v_no < 949 then v_no := 949; end if;') && sql.includes('greatest(coalesce(max(participant_no), 0), 948) + 1') && sql.includes('pg_advisory_xact_lock(2026, 2601)'));
check('SQL: 1인 1순번 — 레거시 member_legacy_identities_v2 순번 우선 반환 + 개인회원 순번 재조회 멱등', sql.includes('from beagu_private.member_legacy_identities_v2 li') && sql.includes("where campaign = '2026' and visitor_id = p_member;") && sql.includes("'existing', true"));
check('SQL: Lv.1 미만(Lv.0) 거절 LV1_REQUIRED · 비활성/비회원 MEMBER_NOT_FOUND', sql.includes("return jsonb_build_object('ok', false, 'error', 'LV1_REQUIRED');") && sql.includes("return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');"));
check('SQL: 10자리 Base32(0·1·I·O 제외) · challenge_identity_codes.member_bound = true', sql.includes("v_symbols constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'") && sql.includes('values (\'2026\', p_member, v_no, v_candidate, true);') && sql.includes('add column if not exists member_bound boolean not null default false'));
check('SQL: 레거시 identity_code 로그인 판정에서 member_bound 제외(beagu_issued_challenge_code_level_v1)', sql.includes('AND c.member_bound = false'));
check('SQL: beagu_survey_submit_stage_v1 1스테이지 완료 시 자동 발급(perform …(v_member))', sql.includes('perform beagu_private.beagu_issue_member_challenge_identity_v1(v_member);'));
check('SQL: public.beagu_issue_member_challenge_identity_v1(p_digest) — 세션 토큰 해시 검증 · service_role 전용', sql.includes('create or replace function public.beagu_issue_member_challenge_identity_v1(p_digest text)') && sql.includes('revoke all on function public.beagu_issue_member_challenge_identity_v1(text) from public, anon, authenticated;') && sql.includes('grant execute on function public.beagu_issue_member_challenge_identity_v1(text) to service_role;'));

check('Edge challenge-identity: 세션 select 에 member_id · 개인회원 세션 분기', ci.includes("'access_level,expires_at,identity_visitor_id,identity_campaign,member_id'") && ci.includes('if (sessionMember) {') && ci.includes("admin.rpc('beagu_issue_member_challenge_identity_v1', {") && ci.includes('p_digest: sessionDigest'));
check('Edge challenge-identity: 응답 memberBound:true · 레거시 경로(lv2Access:Boolean(boundVisitor)) 유지', ci.includes('memberBound: memberBound === true') && ci.includes('lv2Access: Boolean(boundVisitor)') && ci.includes("admin.rpc('beagu_member_legacy_v1'"));
check('Edge challenge-identity: Lv.1 미달은 403 PERSONAL_PROOF_REQUIRED', ci.includes("if (d.ok !== true) return respond({ error: 'PERSONAL_PROOF_REQUIRED' }, 403, origin);"));

check('challenge.js: memberIdentity 플래그 · data.memberBound · resetIdentity 초기화', challengeJs.includes('let memberIdentity=false;') && challengeJs.includes('memberIdentity=data.memberBound===true;') && challengeJs.includes('boundIdentity=false;memberIdentity=false;'));
check('challenge.js: Lv.2·Lv.3 개인회원도 memberIdentity 면 인증서(이미지) 저장 허용', (challengeJs.match(/requiresPersonal\(\)&&!memberIdentity&&\(!boundIdentity\|\|!referralVerified\)/g) || []).length === 3);
check('challenge.js: identity-ready detail 에 memberBound 포함', challengeJs.includes('detail: { visitor, code: personalCode, bound: boundIdentity, memberBound: memberIdentity }'));
check('challenge.js: refreshBoundIdentity·access-granted 비교에 !memberIdentity', challengeJs.includes('(requiresPersonal()&&!boundIdentity&&!memberIdentity)||(!requiresPersonal()&&boundIdentity)'));
check('challenge-referral-v1: memberBound 는 회원번호 기반 설문 초대 링크(level-api referral_code)로', referralJs.includes("if (d.memberBound===true) { if (!active) return; showMemberIdentityInvite(tokenNow()); return; }") && referralJs.includes('function showMemberIdentityInvite(token)') && referralJs.includes('void loadMemberInvite(token)') && referralJs.includes("'https://baeguindex.com/participate.html?ref='"));
check('challenge.html 캐시 키 ' + KEY, read('challenge.html').includes('js/challenge.js?v=' + KEY) && read('challenge.html').includes('js/challenge-referral-v1.js?v=' + KEY));

// ── ② 1일 1회 출석 +5 (EXP 0) ───────────────────────────────────────────────
check('SQL: reason_code CHECK 에 ATTENDANCE · source_type CHECK 에 attendance', sql.includes("'SUBJECTIVE_COMMENT','ATTENDANCE'") && sql.includes("'school_note','attendance'") && sql.includes("'ATTENDANCE', v_points, 'attendance', v_source"));
check('SQL: point_award_v1(v_is_exp) 를 건드리지 않는다(ATTENDANCE 는 EXP 0)', !sql.includes('create or replace function beagu_private.point_award_v1') && !sql.includes('v_is_exp := p_reason in'));
check('SQL: 정책 attendance_daily_points = 5 · KST 하루 1회 source_id YYYY-MM-DD:<member_id>', sql.includes("('attendance_daily_points', 5,") && sql.includes("to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')") && sql.includes("v_source := v_day || ':' || v_member::text;"));
check('SQL: 같은 날 재호출은 already_attended(delta 0) · 멱등 키 (reason_code, source_type, source_id)', sql.includes("'outcome', 'already_attended'") && sql.includes("where reason_code = 'ATTENDANCE' and source_type = 'attendance' and source_id = v_source"));
check('SQL: 비회원 MEMBER_NOT_FOUND · service_role 전용', sql.includes('create or replace function public.beagu_daily_attendance_v1(') && sql.includes('revoke all on function public.beagu_daily_attendance_v1(uuid, text) from public, anon, authenticated;') && sql.includes('grant execute on function public.beagu_daily_attendance_v1(uuid, text) to service_role;'));

for (const [name, src, tokenGetter] of [['level-state', levelState, 'getToken()'], ['participation-auth', participation, 'stored()']]) {
  check(name + ': daily_attendance 호출 · KST 하루 캐시 · 개인회원만', src.includes("body:JSON.stringify({action:'daily_attendance'})") && src.includes("const ATTENDANCE_DAY_KEY='beagu-attendance-day-v1';") && src.includes('new Date(Date.now()+9*3600*1000).toISOString().slice(0,10)') && src.includes("if(data&&data.ok===true)") && src.includes("if(data.awarded===true){"));
  check(name + ': 토스트 문구 「오늘 첫 출석! 🏐 배구공 +N개 받았어요」 + 이벤트', src.includes("el.textContent='오늘 첫 출석! 🏐 배구공 +'+(Number(count)||5)+'개 받았어요';") && src.includes("window.dispatchEvent(new CustomEvent('beagu:attendance-awarded',{detail:data}));") && src.includes(tokenGetter + '!==token'));
}
check('level-state: verify 성공(authKind personal + memberId) 뒤 호출', levelState.includes("if(result.authKind==='personal'&&/^[-a-f0-9]{36}$/i.test(String(result.memberId||'')))void claimDailyAttendance(token);"));
check('participation-auth: verify 성공 뒤 호출(index·school-qa 포함)', participation.includes("if(verifiedKind==='personal'&&/^[-a-f0-9]{36}$/i.test(String(result.memberId||'')))void claimDailyAttendance(token);"));
check('member-card: attendance-awarded → 회원증 잔액 다시 불러오기', memberCardJs.includes("window.addEventListener('beagu:attendance-awarded', () => { void load(); });"));
check('widget: attendance-awarded → HUD 잔액 조용히 갱신(중복 말풍선 없음)', widget.includes("window.addEventListener('beagu:attendance-awarded', () => queuePointsSync(false));"));
check('level-state/participation-auth 캐시 키 ' + KEY, read('index.html').includes('js/beagu-participation-auth-v2.js?v=' + KEY) && read('home.html').includes('js/beagu-level-state-v1.js?v=' + KEY));

// ── ③ 볼리 UI — 위젯만 안경 · 생각 중일 때만 입체 노트북 ──────────────────────
{
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(skins, sandbox, { filename: 'beagu-bolly-skins-v1.js' });
  const B = sandbox.BeaguBollySkins;
  let plainGlasses = 0, plainLaptop = 0, thinkLaptop = 0, thinkOn = 0, widgetGlasses = 0, widgetLaptop = 0, widgetLaptopOn = 0, n = 0;
  for (const s of B.SKINS) for (const e of B.EXPRESSIONS) {
    n += 1;
    const h = B.svgString(s.id, e);
    if (h.includes('bolly-glasses')) plainGlasses += 1;
    if (h.includes('class="bolly-laptop')) plainLaptop += 1;
    if (e === 'thinking' && h.includes('class="bolly-laptop bolly-laptop--on"')) thinkOn += 1;
    if (e === 'thinking' && h.includes('bolly-laptop')) thinkLaptop += 1;
    const w = B.widgetSvgString(s.id, e);
    if (w.includes('bolly-glasses')) widgetGlasses += 1;
    if (w.includes('class="bolly-laptop" aria-hidden="true"')) widgetLaptop += 1;
    if (w.includes('bolly-laptop--on')) widgetLaptopOn += 1;
  }
  check('VM 스킨 5종×5표정: 일반 스킨 그림에 안경 0 · 노트북은 thinking(5개)만', n === 25 && plainGlasses === 0 && thinkLaptop === 5 && thinkOn === 5, { plainGlasses, thinkLaptop, thinkOn });
  check('VM 스킨: 위젯 위젯용 widgetSvgString 은 25개 모두 안경 + 노트북 요소(thought 전용, --on 없음)', widgetGlasses === 25 && widgetLaptop === 25 && widgetLaptopOn === 0);
  const h = B.svgString('bolly_base', 'thinking');
  check('VM: 입체 노트북 — 왼쪽 앞 비스듬한 뚜껑(3/4 원근) + 배구공 로고 + 오른쪽 키보드 덱·옆면 두께·그림자', h.includes('<path d="M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z"') && h.includes('translate(41 85.5) rotate(-7)') && h.includes('M75.2 98.6 L103.6 100.6') && h.includes('M78.2 108.8 L109 108.2') && h.includes('<ellipse cx="54" cy="113.6" rx="42" ry="3.8"') && !h.includes('#e6f4ff'));
  check('VM: thinking 표정에 입·눈이 뚜껑 위(눈 cy 55.4 · 뚜껑 윗선 62.5~69) → 눈만 빼꼼', h.includes('<circle cx="49" cy="55.4" r="3.8"') && 55.4 + 3.8 < 62.5);
  check('VM: applyToDocument FAB 는 widgetSvgString(안경 + 노트북 요소)', skins.includes("fabAnim.innerHTML = widgetSvgString(skin === 'bolly_base' ? 'bolly_base' : skin, 'idle')"));
}
check('위젯 CSS: 노트북은 .bolly-laptop--on · is-thinking FAB/머리 아바타에만 표시 · FAB 대기엔 숨김', widgetCss.includes('.bolly-laptop{display:none}') && widgetCss.includes('.bolly-laptop--on,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-laptop,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop{display:block}') && !/(?:^|\n)\.beagu-bw-fabbox \.bolly-laptop,/.test(widgetCss) && !widgetCss.includes('.beagu-store-bolly-preview .bolly-laptop') && widgetCss.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}'));
check('위젯: MASCOT · MASCOT_MINI 안경 유지 + 새 LAPTOP_SVG(입체 노트북)', widget.includes('const LAPTOP_SVG = `<g class="bolly-laptop" aria-hidden="true">') && widget.includes('M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z') && widget.includes('translate(41 85.5) rotate(-7)') && widget.includes('class="bolly-glasses"'));
for (const [p, h] of [['index.html', indexHtml], ['school-qa.html', schoolQaHtml]]) {
  check(p + ': 스프라이트 얼굴 3종에서 안경 제거(bolly-glasses 0)', !h.includes('bolly-glasses'));
  check(p + ': 본문 아바타 노트북 = 새 입체 노트북 · 생각 중일 때만 표시 규칙 유지', h.includes('M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z') && h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }') && h.includes('.bolly-laptop { display: none; }'));
  check(p + ': 스킨 키 ' + KEY, h.includes('js/beagu-bolly-skins-v1.js?v=' + KEY));
}
check('스토어 미리보기: 스킨 tagline 에서 안경 제거 · 카탈로그 v2.02.38p · 안내문 갱신', !skins.includes('초승달과 우아한 안경') && read('js/beagu-store-catalog-v1.js').includes("version: 'v2.02.38p'") && !read('js/beagu-store-catalog-v1.js').includes('초승달과 우아한 안경') && storeHtml.includes('안경은 화면 우측 하단의 비서 볼리 위젯이 쓰고 있어요'));
check('위젯 JS·CSS 키 ' + KEY + ' · 45쪽 일괄', widget.includes("'/styles/beagu-bolly-widget-v1.css?v=" + KEY + "'") && widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + KEY + "'") && widget.includes("'styles/beagu-bolly-widget-v1.css?v=" + KEY + "'"));

// ── ④ 학교평가 승진가산점 · 회원증 겹침 · 모두의 피드 설명 ─────────────────────
check('school-report: valid(Lv.2·Lv.3) 경로에서도 extHelper.load(state.authToken) 호출', schoolReport.includes("const extHelper=window.BeaguPromotionExtended;\n    if(state.tier>=1&&state.authToken&&extHelper&&!extHelper.isLoaded?.()){\n      void extHelper.load(state.authToken)"));
check('school-report: 표시용 배지 extHelper.badges(schoolId) 사용(원본 .badges 직접 접근 0)', !schoolReport.includes('?.get?.(schoolId)?.badges') && !schoolReport.includes('get(schoolId)?.badges') && (schoolReport.match(/BeaguPromotionExtended\?\.badges\?\.\(schoolId\)/g) || []).length >= 2);
check('school-report: Lv.1·Lv.2 모두 badges() 사용(ext.badges 직접 읽기 없음)', !schoolReport.includes('ext.badges'));
check('member-card: keep-note 음수 마진(-8px) 제거 → 아래 여백 6px', !memberCardCss.includes('.beagu-mc-keep-note{margin:-8px') && memberCardCss.includes('.beagu-mc-keep-note{margin:6px 2px 18px;'));
check('member-card: 경험치 카드 섹션 아래 여백 4px · CSS 키 ' + KEY, memberCardCss.includes('.beagu-mc-earn{display:flex;flex-direction:column;gap:6px;margin:10px 0 4px}') && memberCardHtml.includes('styles/beagu-member-card-v1.css?v=' + KEY));
check('store.html: 모두의 피드 설명 — 홈 피드·지역 목록·학교 검색에서 모든 선생님에게 함께 보이는 공개 학교 카드(카드 ⓘ 요약 설명 템플릿)', storeHtml.includes('<template id="storeDecoHint">') && storeHtml.includes('「모두의 피드」(홈 피드·지역 목록·학교 검색에서 모든 선생님에게 함께 보이는 공개 학교 카드)') && storeHtml.includes('7일간 은은하게 꾸며요') && storeHtml.includes('<template id="storeDecoInventoryHint">') && storeHtml.includes('「모두의 피드」는 홈 피드·지역 목록·학교 검색에서 모든 선생님에게 함께 보이는 공개 학교 카드예요.') && storeHtml.includes('7일간 은은하게 꾸며져요'));

// ── ⑤ 피드카드 꾸미기 503 — FK 교체 ───────────────────────────────────────────
check('SQL: batch33 3개 테이블 member_id FK 를 point_accounts_v1(member_id) on delete cascade 로 교체', sql.includes('alter table beagu_private.feed_card_deco_placements_v1 drop constraint if exists feed_card_deco_placements_v1_member_id_fkey;') && sql.includes('alter table beagu_private.member_compare_slots_v1 drop constraint if exists member_compare_slots_v1_member_id_fkey;') && sql.includes('alter table beagu_private.member_question_tickets_v1 drop constraint if exists member_question_tickets_v1_member_id_fkey;') && (sql.match(/references beagu_private\.point_accounts_v1\(member_id\) on delete cascade;/g) || []).length === 3);
check('SQL: 되돌리기 주석에 members_v1 로 되돌리는 FK 복원 포함', sql.includes('-- alter table beagu_private.feed_card_deco_placements_v1 add constraint feed_card_deco_placements_v1_member_id_fkey foreign key (member_id) references beagu_private.members_v1(member_id) on delete cascade;'));

console.log('PASS v202238p local batch 45 (' + passed + ' checks)');
