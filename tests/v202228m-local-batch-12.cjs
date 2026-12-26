'use strict';
/*
 * v2.02.28m 로컬 배치 12차 계약 검증 — 정적, 네트워크·브라우저 없음.
 *  1) 학교 구독을 회원증(개인 회원번호) 보유자 Lv.0부터 허용 (SQL 마이그레이션 + Edge 확인)
 *  2) Lv.0 회원번호 생성기 (beagu_member_issue_lv0_v1 SQL + beagu-level-api issue_lv0 + 회원증 UI + 인증 모달)
 *  3) 구독 관련 메뉴·UI·문구를 Lv.1 → Lv.0(회원증 보유=개인화 가능)으로 전수 변경 · 구독 학교는 하이퍼링크 모양 금지
 *  4) 회원증 2번 안내의 12/25 날짜 기준 → 구글폼즈 설문 기준
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { if (!cond) { console.error('FAIL ' + name); assert.ok(cond, name); } passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const M = '20261227-v202228m';

// ── 0. 구문 ────────────────────────────────────────────────────────────────
for (const [name, src] of [
  ['communication-court', read('js/beagu-communication-court-v11406.js')],
  ['pocket-court', read('js/beagu-pocket-court-v2.js')],
  ['school-subscription', read('js/beagu-school-subscription-v1.js')],
  ['participation-auth', read('js/beagu-participation-auth-v2.js')],
  ['member-card', read('js/beagu-member-card-v1.js')],
  ['member-stage1', read('js/beagu-member-stage1-v1.js')],
  ['recent-views-ui', read('js/beagu-recent-views-ui-v1.js')],
]) {
  assert.doesNotThrow(() => new vm.Script(src, { filename: name + '.js' }), name);
  passed += 1;
}

// ── 1. 구독 권한 Lv.0 SQL 마이그레이션 ──────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227100000_school_subscription_lv0_v1.sql');
  check('subscription SQL is a transaction (begin; … commit;)', /^begin;$/m.test(sql) && /^commit;$/m.test(sql));
  check('subscription SQL replaces the existing function signature', sql.includes('create or replace function public.beagu_school_subscription_v1(p_action text,p_token_hash text,p_school_id text default null)'));
  check('subscription SQL requires personal authKind + memberId', sql.includes("identity->>'authKind' is distinct from 'personal' or identity->>'memberId' is null"));
  check('subscription SQL allows Lv.0·1·2 (not only 1·2)', sql.includes("identity->>'level' not in ('0','1','2')") && !sql.includes("identity->>'level' not in ('1','2')"));
  check('subscription SQL keeps list/add/remove, limits and owner lock', sql.includes("p_action not in ('list','add','remove')") && sql.includes(">=100") && sql.includes('pg_advisory_xact_lock') && sql.includes('SCHOOL_NOT_FOUND') && sql.includes('SUBSCRIPTION_LIMIT'));
  check('subscription SQL keeps service_role-only execute', sql.includes('revoke all on function public.beagu_school_subscription_v1(text,text,text) from public,anon,authenticated;') && sql.includes('grant execute on function public.beagu_school_subscription_v1(text,text,text) to service_role;'));
  check('subscription SQL shared (common code) stays blocked through authKind=personal', !/authKind'\s*=\s*'shared'/.test(sql) && sql.includes("return jsonb_build_object('error','PERSONAL_LEVEL_REQUIRED');"));
}

// ── 2. Lv.0 회원번호 즉시 발급 SQL ───────────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227100100_member_issue_lv0_v1.sql');
  check('issue_lv0 SQL is a transaction', /^begin;$/m.test(sql) && /^commit;$/m.test(sql));
  check('issue_lv0 SQL defines public.beagu_member_issue_lv0_v1(p_token_hash text) returns jsonb', sql.includes('create or replace function public.beagu_member_issue_lv0_v1(p_token_hash text)') && sql.includes('returns jsonb language plpgsql security definer set search_path=\'\''));
  check('issue_lv0 SQL validates 64-hex token hash', sql.includes("p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'") && sql.includes("'INVALID_REQUEST'"));
  check('issue_lv0 SQL uses the shared login budget rate limit', sql.includes('public.beagu_consume_login_budget()') && sql.includes("'RATE_LIMITED'"));
  check('issue_lv0 SQL serializes per token hash and is retry-idempotent', sql.includes('pg_advisory_xact_lock(hashtextextended(p_token_hash,2604))') && sql.includes('from beagu_private.member_login_sessions_v2 where token_hash=p_token_hash') && sql.includes("'member_number',code"));
  check('issue_lv0 SQL rejects hashes already used as credential or level session', sql.includes('from beagu_private.members_v1 where credential_hash=p_token_hash') && sql.includes('from public.beagu_level_sessions where token_sha256=p_token_hash'));
  check('issue_lv0 SQL creates members_v1 (M0- format) + short code + Lv.0 session', sql.includes("insert into beagu_private.members_v1(participation_code,credential_hash)") && sql.includes("'M0-'||upper(encode(extensions.gen_random_bytes(16),'hex'))") && sql.includes('beagu_private.member_short_code_v2(member)') && sql.includes('insert into beagu_private.member_login_sessions_v2(token_hash,member_id,account_level,expires_at)') && sql.includes('values(p_token_hash,member,0,expiry)'));
  check('issue_lv0 SQL session is 30 days', sql.includes("expiry:=now()+interval '30 days';"));
  check('issue_lv0 SQL returns member_number, level 0, expires_at, memberId', sql.includes("'available',true,'memberId',member,'member_number',code") && sql.includes("'level',0,'expires_at',expiry"));
  check('issue_lv0 SQL grants execute only to service_role', sql.includes('revoke all on function public.beagu_member_issue_lv0_v1(text) from public,anon,authenticated;') && sql.includes('grant execute on function public.beagu_member_issue_lv0_v1(text) to service_role;'));
  check('issue_lv0 SQL notes the fixed-test trigger has no conflict (random UUID)', sql.includes('lock_fixed_test_member_short_code_level_v1'));
  check('issue_lv0 SQL touches no points/ledger and no existing rows', !/point_ledger|update\s+beagu_private\.members_v1|update\s+beagu_private\.member_short_codes_v2/i.test(sql));
}

// ── 3. Edge beagu-level-api issue_lv0 ────────────────────────────────────────
{
  const edge = read('supabase/functions/beagu-level-api/index.ts');
  const at = edge.indexOf("if(body.action==='issue_lv0'){");
  check('level-api declares issue_lv0 action', at > 0 && edge.indexOf("if(body.action==='login'){") < at);
  const block = edge.slice(at, edge.indexOf("if(body.action==='claim_level2_welcome')", at));
  check('issue_lv0 accepts no extra fields', block.includes("Object.keys(body).some(k=>k!=='action')") && block.includes("'INVALID_REQUEST'"));
  check('issue_lv0 mints a fresh token and sends only its SHA-256 hash', block.includes('const session=token();') && block.includes("admin.rpc('beagu_member_issue_lv0_v1',{p_token_hash:await hash(session)})"));
  check('issue_lv0 maps RATE_LIMITED → 429 and backend failures → 503', block.includes("data.error==='RATE_LIMITED'?429") && block.includes("'MEMBER_ISSUE_UNAVAILABLE'},503"));
  check('issue_lv0 validates member_number/level/memberId/expires_at before returning', block.includes("data.level!==0") && block.includes("/^[A-HJ-NP-Z2-9]{10}$/.test(data.member_number)") && block.includes("typeof data.expires_at!=='string'"));
  check('issue_lv0 returns token + member_number + level 0 + expires_at', block.includes('return send({token:session,member_number:data.member_number,memberId:data.memberId,level:0,accountLevel:0,authKind:\'personal\',expires_at:data.expires_at},200,origin);'));
  check('issue_lv0 does not log or echo the raw token into RPC args', !block.includes('p_token:') && !block.includes('console.log'));
}

// ── 4. 구독 잠금 메뉴 · Lv.0 ────────────────────────────────────────────────
{
  const comm = read('js/beagu-communication-court-v11406.js');
  const sub = read('js/beagu-school-subscription-v1.js');
  check('comm lock node is 🔒 Lv.0 with #subscription-lv0', comm.includes("elem('a','beagu-home-service-link beagu-sub-lock','🔒 Lv.0')") && comm.includes("a.href='#subscription-lv0'"));
  check('comm lock aria/title Lv.0 wording', comm.includes("a.setAttribute('aria-label','구독 · Lv.0 잠금 · 눌러서 회원번호 입력')") && comm.includes('회원증(회원번호)이 있으면 Lv.0부터 학교를 구독할 수 있어요.'));
  check('comm lock opens the participation dialog at targetLevel 0', comm.includes("new CustomEvent('beagu:participation-open',{detail:{targetLevel:0}})"));
  check('comm lock node looks like a plain menu item (no blue underline link)', comm.includes("a.setAttribute('style','text-decoration:none;color:#222b36')"));
  check('comm signed-in check reads both session keys (Lv.0 member key included)', comm.includes("localStorage.getItem('beagu-level-session-v1')||localStorage.getItem('beagu-member-login-session-v2')"));
  check('comm dynamic subscription loader key m', comm.includes('js/beagu-school-subscription-v1.js?v=20261227-v202228m') && !comm.includes('js/beagu-school-subscription-v1.js?v=20261226-v202228i'));

  check('subscription module lock item is 🔒 Lv.0', sub.includes("element('a','🔒 Lv.0')") && sub.includes("a.href='#subscription-lv0'") && sub.includes("a.setAttribute('aria-label','구독 · Lv.0 잠금 · 눌러서 회원번호 입력')"));
  check('subscription module opens lock at targetLevel 0', sub.includes("new CustomEvent('beagu:participation-open',{detail:{targetLevel:0}})"));
  check('subscription module lock item is plain text (no underline, menu color)', sub.includes("a.setAttribute('style','text-decoration:none;color:#222b36')"));
  check('subscription school list items are plain text, not hyperlink style', sub.includes("a.className='beagu-sub-school-link'") && sub.includes('color:#222b36;text-decoration:none;border-radius:24px'));
  check('subscription lock message is Lv.0(회원증 보유) based, shared-code blocked', sub.includes('학교 구독은 회원증(회원번호)으로 로그인하면 Lv.0부터 쓸 수 있어요.') && sub.includes('「회원번호가 없나요? Lv.0 바로 만들기」') && !sub.includes('구독은 Lv.1 이상'));
  check('subscription toggle uses the lock message in all three guest/locked paths', (sub.match(/SUBSCRIPTION_LOCK_MESSAGE/g) || []).length >= 4);
  check('subscription ids comment updated (Lv.0 personal counts)', sub.includes("회원증(회원번호) 보유, Lv.0부터") && !sub.includes('personal Lv.1·2 list'));

  for (const page of ['index.html', 'school-qa.html']) {
    const h = read(page);
    check(page + ' static bolly lock is 🔒 Lv.0', h.includes('href="#subscription-lv0"') && h.includes('aria-label="구독 · Lv.0 잠금 · 눌러서 회원번호 입력"') && h.includes('data-subscription-lock="1">🔒 Lv.0</a>'));
    check(page + ' inline lock opens dialog at targetLevel 0', h.includes('{detail:{targetLevel:0}}'));
    check(page + ' inline signedIn reads the Lv.0 member session key too', h.includes('localStorage.getItem("beagu-level-session-v1")||localStorage.getItem("beagu-member-login-session-v2")'));
    check(page + ' inline subscription loader key m', h.includes('js/beagu-school-subscription-v1.js?v=20261227-v202228m'));
  }
}

// ── 5. 회원증 생성기 (member-card.html + JS) ─────────────────────────────────
{
  const html = read('member-card.html');
  const js = read('js/beagu-member-card-v1.js');
  const css = read('styles/beagu-member-card-v1.css');
  const s3 = html.slice(html.indexOf('id="memberCardStepCreate"'), html.indexOf('</li>', html.indexOf('id="memberCardStepCreate"')));
  check('member-card step 3 is the one-click generator', s3.includes('3. 회원번호 즉시 만들기') && s3.includes('<button id="issueLv0Btn" class="beagu-mc-btn beagu-mc-guest-step-btn" type="button">회원번호 즉시 만들기 (Lv.0)</button>'));
  check('member-card step 3 explains Lv.0 personalization + Lv.1 survey path', s3.includes('버튼 한 번으로 Lv.0 회원번호와 회원증이 바로 만들어지고 로그인돼요. 학교 구독 같은 개인 기능을 Lv.0부터 쓸 수 있어요. 설문 1스테이지(13문항)를 마치면 배구공 100개와 Lv.1 열람 권한이 함께 열려요.'));
  check('member-card old turnstile create button removed', !html.includes('id="createMemberCode"') && !html.includes('Lv.0 회원증만 필요하면'));
  check('member-card has generator feedback live region', s3.includes('id="issueLv0Feedback" role="status" aria-live="polite"'));
  check('member-card generator CSS widens the longer label', css.includes('.beagu-mc-guest-steps #issueLv0Btn { width: auto; max-width: 64%;'));
  check('member-card step 2 uses 구글폼즈 wording, not 12/25', html.includes('구글폼즈로 설문에 참여하시고 공용참여코드(2****)를 받으셨다면 아래 「적립코드 등록」에 입력해 주세요. 회원번호가 자동으로 발급되고 Lv.2 회원증이 열려요.') && !html.includes('12/25 이전에'));
  check('member-card benefits: Lv.0 names 학교 구독, Lv.1 no longer lists it', html.includes('<p>비회원은 회원증 없이 기본 공개 정보만 볼 수 있어요. 회원번호가 든 회원증(Lv.0)이 있으면 학교 구독·내 대화 저장 같은 개인화 기능을 쓸 수 있어요. 설문·적립코드 외의 적립은 99개까지.</p>') && html.includes('<p>배구공 100개(설문 1스테이지 완료). 2023~2025 공개 조사결과·역대자료·하트 보내기, 내 대화 저장. Lv.1은 설문 1스테이지 참여(또는 적립코드 등록)로 열려요.</p>'));
  check('member-card axis Lv.0 desc mentions personalization', html.includes('회원번호가 든 회원증 보유 · 학교 검색·기본 정보 · 구독·내 대화 저장 등 개인화'));
  check('member-card loads n keys (member-card JS, CSS) + m (stage1 JS)', html.includes('js/beagu-member-card-v1.js?v=20261227-v202228o') && html.includes(`js/beagu-member-stage1-v1.js?v=${M}`) && html.includes('styles/beagu-member-card-v1.css?v=20261227-v202228o') && read('store.html').includes('styles/beagu-member-card-v1.css?v=20261227-v202228o'));
  check('member-card JS posts issue_lv0 and stores the Lv.0 session', js.includes("body: JSON.stringify({ action: 'issue_lv0' })") && js.includes('setToken(issuedToken, 0);') && js.includes("issueLv0Btn?.addEventListener('click', () => { void issueLv0Member(); });"));
  check('member-card JS validates server-issued number/token/level', js.includes('data.level !== 0') && js.includes('/^[a-f0-9]{64}$/.test(data.token || \'\')') && js.includes('/^[A-HJ-NP-Z2-9]{10}$/.test(code)'));
  check('member-card JS shows issued number and announces login events', js.includes("'회원번호를 만들었어요. Lv.0 회원번호 ' + code") && js.includes("new CustomEvent('beagu:participation-authenticated', { detail: { token: issuedToken, level: 0, authKind: 'personal', accountLevel: 0, provisional: false, memberNumber: code, createdLv0: true } })"));
  check('member-card JS maps RATE_LIMITED / MEMBER_ISSUE_UNAVAILABLE messages', js.includes("res.status === 429 || err === 'RATE_LIMITED'") && js.includes("err === 'MEMBER_ISSUE_UNAVAILABLE'"));
  check('stage1 no longer shows 준비 중 message without a create button', read('js/beagu-member-stage1-v1.js').includes("(create&&config&&!config.creationReady)?'회원번호 생성 기능을 준비하고 있습니다.':''"));
}

// ── 6. 참여 인증 모달 — 「회원번호가 없나요? Lv.0 바로 만들기」 ────────────────
{
  const auth = read('js/beagu-participation-auth-v2.js');
  check('modal has Lv.0 create button with requested label', auth.includes('id="beaguParticipationCreateLv0"') && auth.includes('>회원번호가 없나요? Lv.0 바로 만들기</button>'));
  check('modal hint explains Lv.0 personalization + Lv.1 survey path', auth.includes('버튼 한 번으로 회원증(회원번호)이 만들어지고 바로 로그인돼요. 회원증이 있으면 Lv.0부터 학교 구독 같은 개인 기능을 쓸 수 있어요. 설문 1스테이지를 마치면 배구공 100개와 Lv.1이 열려요.'));
  check('modal shows create button to guests only (hidden for personal/shared/level≥1)', auth.includes('if(createLv0)createLv0.hidden=!(level===0&&!personal&&!shared);') && auth.includes('if(createLv0)createLv0.hidden=true;'));
  check('modal calls issue_lv0, verifies, stores in Lv.0 MEMBER_KEY and dispatches auth event', auth.includes("const result=await request('issue_lv0',{});") && auth.includes('localStorage.setItem(MEMBER_KEY,result.token);localStorage.removeItem(KEY);') && auth.includes('createdLv0:true'));
  check('modal guards optional createLv0 for VM/older DOM harnesses', auth.includes('if(createLv0)createLv0.addEventListener(\'click\',()=>{void createLv0Member();});') && auth.includes('const createLv0=modal.querySelector(\'#beaguParticipationCreateLv0\');'));
  check('no old Lv.1-only wording remains in modal', !auth.includes('Lv.1 이상 회원번호로 로그인한 회원만'));
}

// ── 7. 안내 문구 전수 (Lv.0 · 회원증 보유 = 개인화/구독) ──────────────────────
{
  const faq = read('faq.html');
  check('faq subscription answer is Lv.0 회원증 basis', faq.includes('<p>회원증(회원번호)만 있으면 Lv.0부터 학교를 구독할 수 있어요.') && faq.includes('적립코드(공용코드)로만 들어온 세션은 구독할 수 없어요. 회원번호가 없으면 회원증 화면에서 「회원번호 즉시 만들기 (Lv.0)」로 바로 만들 수 있어요.'));
  check('faq JSON-LD answer matches the visible Lv.0 wording', faq.includes('회원증(회원번호)만 있으면 Lv.0부터 학교를 구독할 수 있어요. 학교 카드나 상세에서 + 구독을 누르면 돼요.'));
  check('faq no old Lv.1-only subscription wording', !faq.includes('Lv.1 이상 회원번호로 로그인한 뒤') && !faq.includes('적립코드 세션이나 Lv.0 회원번호로는 구독할 수 없어요'));

  const gl = read('guide-levels.html');
  check('guide-levels table Lv.0 mentions 회원번호가 든 회원증 보유·구독 + 생성기', gl.includes('회원번호가 든 회원증 보유 · 학교 구독·내 대화 저장 등 개인화 가능') && gl.includes('「회원번호 즉시 만들기 (Lv.0)」'));
  check('guide-levels 구독 section rewritten to Lv.0', gl.includes('구독은 회원증(회원번호)으로 로그인한 회원이면 Lv.0부터 쓸 수 있어요.') && gl.includes('Lv.0부터 학교 카드·상세의 <strong>+ 구독</strong>으로 관심 학교를 모을 수 있어요.'));
  check('guide-levels old Lv.0-blocked wording removed', !gl.includes('공통비밀번호나 Lv.0 코드로는 구독할 수 없습니다') && !gl.includes('Lv.1부터 학교 카드'));

  const lv = read('levels.html');
  check('levels 회원번호 note mentions generator + Lv.0 subscription', lv.includes('회원증 화면에서 「회원번호 즉시 만들기 (Lv.0)」로 바로 만들 수도 있는 내 전용 번호예요. 학교를 구독하려면 회원번호로 로그인하면 돼요(Lv.0부터).'));
  check('levels LEVEL 0 card lists Lv.0 회원 개인화', lv.includes('Lv.0: 회원번호가 든 회원증 보유 · 학교 구독·내 대화 저장 등 개인화 가능'));

  check('methodology subscription hint Lv.0 (sort criteria stay Lv.1)', read('methodology.html').includes('마음에 드는 학교는 <strong>+ 구독</strong>으로 모아 두세요(Lv.0부터, 회원증 보유 시).') && read('methodology.html').includes('정렬할 수 있어요(Lv.1부터)'));
  check('guide-region-sort subscription hint Lv.0', read('guide-region-sort.html').includes('마음에 드는 학교는 <strong>+ 구독</strong>으로 모아 둘 수 있어요(Lv.0부터, 회원증 보유 시).'));
  check('guide-start table row: 관심 학교 모아 두기 Lv.0(회원번호)', read('guide-start.html').includes('<tr><td>관심 학교 모아 두기</td><td>카드·상세의 + 구독</td><td>Lv.0(회원번호)</td></tr>'));
  check('release-policy subscription is Lv.0 회원증 basis', read('release-policy.html').includes('구독은 <strong>회원증(회원번호)</strong>이 있으면 Lv.0부터 쓸 수 있어요.') && read('release-policy.html').includes('회원증(회원번호)으로 로그인하면 Lv.0부터 눌러서 관심 학교를 모아 둘 수 있어요.'));
  check('recent-schools note: 개인 회원(Lv.0부터)', read('recent-schools.html').includes('개인 회원(Lv.0부터)의 구독 목록만 표시하며, 이 기기에 저장하지 않아요.'));

  const core = read('js/school-qa-core.mjs');
  check('school-qa subscribe FAQ answer is Lv.0 회원증 basis', core.includes('회원증(회원번호)만 있으면 Lv.0부터 학교 카드나 상세에서 + 구독을 눌러 최대 100개 학교까지 모을 수 있어요.') && !core.includes('적립코드나 Lv.0 회원번호로는 구독할 수 없어요'));
  const rv = read('js/beagu-recent-views-ui-v1.js');
  check('recent-views locked guide uses Lv.0 회원증 message', rv.includes("const LOCKED_GUIDE = '학교 구독은 회원증(회원번호)으로 로그인하면 Lv.0부터 쓸 수 있어요. ' +") && !rv.includes('구독은 Lv.1 이상'));

  for (const [name, f] of [['faq', 'agents/faq.md'], ['methodology', 'agents/methodology.md'], ['release-policy', 'agents/release-policy.md'], ['levels', 'agents/levels.md']]) {
    const a = read(f);
    const ok = name === 'faq' ? a.includes('회원증(회원번호)만 있으면 Lv.0부터 학교를 구독할 수 있어요.')
      : name === 'methodology' ? a.includes('모아 두세요(Lv.0부터, 회원증 보유 시)')
      : name === 'release-policy' ? a.includes('구독은 회원증(회원번호)이 있으면 Lv.0부터 쓸 수 있어요.')
      : a.includes('비회원은 회원증이 없어 기본 공개 정보만 볼 수 있어요. 회원번호가 든 회원증(Lv.0)이 있으면 학교 구독·내 대화 저장 같은 개인화 기능을 Lv.0부터 쓸 수 있어요.');
    check('agent guide regenerated with Lv.0 wording: ' + f, ok);
  }
  check('agents JSON regenerated too', JSON.parse(read('agents/faq.json')).content.includes('회원증(회원번호)만 있으면 Lv.0부터 학교를 구독할 수 있어요.') && JSON.parse(read('agents/release-policy.json')).content.includes('구독은 회원증(회원번호)이 있으면 Lv.0부터 쓸 수 있어요.'));
}

// ── 8. 로더 캐시 키 m ───────────────────────────────────────────────────────
{
  check('44 HTML pages load communication-court m', htmlFiles.filter((f) => read(f).includes(`js/beagu-communication-court-v11406.js?v=${M}`)).length === 44);
  check('no page keeps the old l communication-court key', htmlFiles.every((f) => !read(f).includes('js/beagu-communication-court-v11406.js?v=20261227-v202228l')));
  check('pocket-court loader stays l (unchanged script)', htmlFiles.filter((f) => read(f).includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l')).length === 44);
  check('22 pages load participation-auth m', htmlFiles.filter((f) => read(f).includes(`js/beagu-participation-auth-v2.js?v=${M}`)).length === 22);
  check('no page keeps old participation-auth v20204 key', htmlFiles.every((f) => !read(f).includes('js/beagu-participation-auth-v2.js?v=20261225-v20204')));
  check('subscription module loader m on 5 pages + inline loaders', ['home.html', 'recent-schools.html', 'school-report.html', 'search.html', 'search-lv1.html'].every((p) => read(p).includes(`js/beagu-school-subscription-v1.js?v=${M}`)));
  check('recent-views-ui loader m on recent-schools.html', read('recent-schools.html').includes(`js/beagu-recent-views-ui-v1.js?v=${M}`));
}

// ── 9. VM: 구독 모듈 잠금 상태 ─────────────────────────────────────────────────
(async () => {
  // VM: subscription module locked state renders the plain-text lock and openLock dispatches targetLevel 0
  const listeners = {};
  const created = [];
  function node(tag) {
    const n = { tag, attrs: {}, dataset: {}, children: [], textContent: '', isConnected: true,
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
      addEventListener(k, f) { (this.handlers = this.handlers || {})[k] = f; },
      append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; },
      closest() { return null; } };
    created.push(n); return n;
  }
  const doc = {
    visibilityState: 'visible', body: node('body'),
    createElement: node, getElementById: () => null,
    addEventListener() {}, querySelectorAll: () => [],
  };
  const win = { addEventListener() {}, dispatchEvent(e) { (listeners[e.type] = listeners[e.type] || []).push(e); } };
  const ctx = {
    window: win, document: doc, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    Event: class { constructor(type) { this.type = type; } },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => { throw Error('no fetch in locked state'); }, AbortSignal: { timeout: () => undefined },
    queueMicrotask, setTimeout, clearTimeout, console,
  };
  vm.createContext(ctx);
  new vm.Script(read('js/beagu-school-subscription-v1.js'), { filename: 'beagu-school-subscription-v1.js' }).runInContext(ctx);
  const section = node('div');
  win.BeaguSchoolSubscription.mount(section);
  vm.runInContext('0', ctx);
  // render happens in queueMicrotask
  await new Promise((r) => setTimeout(r, 0));
  const lock = section.children[0];
  check('VM locked subscription renders 🔒 Lv.0 lock item', !!lock && lock.textContent === '🔒 Lv.0' && lock.href === '#subscription-lv0' && lock.attrs.style.includes('text-decoration:none') && lock.attrs.style.includes('color:#222b36'));
  check('VM locked lock has role=button + a11y label', lock.getAttribute('role') === 'button' && lock.getAttribute('aria-label') === '구독 · Lv.0 잠금 · 눌러서 회원번호 입력');
  // clicking the lock dispatches participation-open targetLevel 0 when an overlay exists
  doc.getElementById = () => node('div');
  lock.handlers.click({ preventDefault() {} });
  const open = (listeners['beagu:participation-open'] || [])[0];
  check('VM lock click dispatches beagu:participation-open targetLevel 0', !!open && open.detail.targetLevel === 0);
  console.log('PASS v202228m local batch 12 — Lv.0 구독 · 회원번호 생성기 · 구독 Lv.0 문구 · 구글폼즈 안내 (' + passed + ' checks)');
})().catch((error) => { console.error(error); process.exitCode = 1; });
