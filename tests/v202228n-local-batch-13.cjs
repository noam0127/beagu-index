'use strict';
/*
 * v2.02.28n 로컬 배치 13차 — 계약 검증 (정적 + 작은 VM, 네트워크·브라우저 없음)
 *  1. 사이트 입장 초대(?site_ref=): SQL(site_invite_codes_v1·site_invite_visits_v1·SITE_INVITE 원장·RPC 2),
 *     Edge v124 병합 패치(issue_lv0 + site_invite + site_visit), index.html site_visit 스크립트 + VM 동작
 *  2. 설문 참여 초대(?ref=): start 요청 invite_code + 레거시 8자리/64hex 추천 링크 호환(오류 배너 없음)
 *  3. 적립코드 → Lv.2(200개): coupon_lv2_v1 SQL + 홈 팝업·회원증·레벨 안내·FAQ 문구
 *  4. 비회원 vs Lv.0 구분 · Lv.2 조건(설문 참여 우선, 초대 필수 아님) · levels/guide-levels 재정비
 *  5. 회원증 빈 카드 미리보기(#memberCardEmptyPreview)
 *  6. 볼리 캐릭터 스토어(bolly_skins_store_v1 SQL · store_equip_bolly · store 안내)
 *  7. 스토어 초대 버튼 바로 복사(동료 설문 초대 · 동료 사이트 초대)
 *  8. 홈 볼리 아바타 더블 클릭/더블 터치 → 보유 볼리 디자인 선택 시트
 *  9. 배치 12차 브라우저 테스트 현행화(#issueLv0Btn)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. 사이트 입장 초대 SQL ─────────────────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227101000_site_invite_v1.sql');
  check('sql: site_invite_codes_v1 one code per member (10자리)', sql.includes('create table if not exists beagu_private.site_invite_codes_v1') && sql.includes('member_id      uuid not null unique') && sql.includes("check (code ~ '^[A-HJ-NP-Z2-9]{10}$')"));
  check('sql: site_invite_visits_v1 visitor hash dedupe', sql.includes('create table if not exists beagu_private.site_invite_visits_v1') && sql.includes("visitor_hash      text not null check (visitor_hash ~ '^[a-f0-9]{64}$')") && sql.includes('site_invite_visits_credited_once_v1') && sql.includes("where outcome = 'credited'"));
  check('sql: ledger reason_code adds SITE_INVITE over live list', sql.includes("'GAME_BALL','STORE_SPEND','REISSUE_LV2','SITE_INVITE'") && !sql.includes("'ARCADE_PLAY'"));
  check('sql: site_invite RPC requires LV1_REQUIRED', sql.includes('create or replace function public.beagu_site_invite_v1(p_member_id uuid)') && sql.includes("'LV1_REQUIRED'") && sql.includes("point_policy_int_v1('lv1_threshold')"));
  check('sql: site_visit RPC blocks self/duplicate and awards +10 SITE_INVITE idempotently', sql.includes('create or replace function public.beagu_site_invite_visit_v1(') && sql.includes("'self_invite'") && sql.includes("'duplicate_visitor'") && sql.includes("'SITE_INVITE', v_points, 'invite_attribution', v_source_id") && sql.includes("'site:' || inv.code || ':' || p_visitor_hash"));
  check('sql: site_visit grants only service_role', sql.includes('revoke all on function public.beagu_site_invite_v1(uuid) from public, anon, authenticated') && sql.includes('grant execute on function public.beagu_site_invite_visit_v1(text, text, uuid) to service_role'));
}

// ── 1-1. Edge v124 병합 패치 ────────────────────────────────────────────────
{
  // 정오 배포용 병합 파일(work/v202228/server/)은 작업공간 산출물이라 저장소에는 없다 — 있을 때만 검사한다.
  const w = (p) => { const f = path.join(root, 'work/v202228/server', p); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
  const v124 = w('beagu-level-api.index.v124.ts');
  if (v124) for (const needle of ["body.action === 'issue_lv0'", "admin.rpc('beagu_member_issue_lv0_v1'", "body.action === 'site_invite'", "admin.rpc('beagu_site_invite_v1'", "body.action === 'site_visit'", "admin.rpc('beagu_site_invite_visit_v1'", "body.action === 'member_number'", "body.action === 'shared_to_member'", 'createPointsHandler(', 'store_equip_bolly']) {
    check('v124 merged source has ' + needle, v124.includes(needle));
  }
  const patch = w('apply_level_api_v124_patch.py');
  if (patch) check('patch script merges only from live v123 anchors', patch.includes("ISSUE_LV0_ANCHOR") && patch.includes("SITE_ANCHOR") && patch.includes("'site_invite'") && patch.includes("'site_visit'"));
  const repoIndex = read('supabase/functions/beagu-level-api/index.ts');
  check('repo pinned index.ts carries site_invite + site_visit', repoIndex.includes("if(body.action==='site_invite'){") && repoIndex.includes("if(body.action==='site_visit'){") && repoIndex.includes("admin.rpc('beagu_site_invite_visit_v1'"));
  const pts = w('points-system-v1.mjs');
  if (pts) check('points-system patch adds store_equip_bolly', pts.includes('"store_equip_bolly"') && pts.includes('beagu_store_equip_bolly_v1') && pts.includes('"arcade_award"'));
}

// ── 1-2. index.html site_ref 스크립트 + VM 동작 ─────────────────────────────
{
  const idx = read('index.html');
  check('index.html loads site-visit script (n key)', idx.includes('<script defer src="js/beagu-site-visit-v1.js?v=20261227-v202228n"></script>'));
  const src = read('js/beagu-site-visit-v1.js');
  check('site-visit: automation guard + code format + localStorage dedupe key', src.includes('navigator.webdriver === true') && src.includes("const CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/") && src.includes("const SEEN_KEY = 'beagu-site-ref-sent-v1'") && src.includes("action: 'site_visit'"));
  function run({ search, webdriver = false, store = {} }) {
    const calls = [];
    const ls = { ...store };
    const sandbox = {
      navigator: { webdriver }, location: { search },
      localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
      URLSearchParams, crypto: { getRandomValues: (arr) => { for (let i = 0; i < arr.length; i++) arr[i] = (i * 7 + 3) % 256; return arr; } },
      fetch: (url, opts) => { calls.push({ url, body: JSON.parse(opts.body), headers: opts.headers }); return Promise.resolve({ ok: true }); },
      Uint8Array, Array, JSON, String, Math, Date,
    };
    sandbox.window = sandbox;
    vm.runInNewContext(src, sandbox, { filename: 'beagu-site-visit-v1.js' });
    return { calls, ls };
  }
  let r = run({ search: '?site_ref=abcd2345ef' });
  check('site-visit VM: valid code calls site_visit once with upper code + visitor hash', r.calls.length === 1 && r.calls[0].body.action === 'site_visit' && r.calls[0].body.code === 'ABCD2345EF' && /^[a-f0-9]{64}$/.test(r.calls[0].body.visitor) && r.calls[0].url.endsWith('/beagu-level-api'));
  const again = run({ search: '?site_ref=ABCD2345EF', store: r.ls });
  check('site-visit VM: same device + same code is not sent again', again.calls.length === 0);
  r = run({ search: '?site_ref=ABCD2345EF', webdriver: true });
  check('site-visit VM: automation browser is ignored', r.calls.length === 0);
  r = run({ search: '?site_ref=bad-code' });
  check('site-visit VM: invalid code is ignored silently', r.calls.length === 0);
  r = run({ search: '' });
  check('site-visit VM: no site_ref does nothing', r.calls.length === 0);
}

// ── 2. 설문 참여 초대(?ref=) + 레거시 호환 ──────────────────────────────────
{
  const survey = read('js/beagu-self-survey-v1.js');
  check('self-survey: invite regex 8~12 + invite_code on start', survey.includes('const SURVEY_INVITE_RE = /^[A-Za-z0-9_-]{8,12}$/') && survey.includes('...(inviteCode ? { invite_code: inviteCode } : {})') && survey.includes('sessionStorage.setItem(SURVEY_INVITE_KEY, fromUrl)'));
  const participate = read('participate.html');
  check('participate: self-survey + referral form n keys', participate.includes('js/beagu-self-survey-v1.js?v=20261227-v202228n') && participate.includes('js/beagu-referral-form-v1.js?v=20261227-v202228n'));
  check('participate: pending class only for legacy ref (8자리/64hex)', participate.includes("if(/^(?:[a-f0-9]{64}|[A-Za-z0-9_-]{8})$/.test(r))document.documentElement.classList.add('beagu-referral-pending')"));
  const rform = read('js/beagu-referral-form-v1.js');
  check('referral form: 8자리/64hex 만 레거시 checkin 경로', rform.includes("const legacyRef = /^(?:[a-f0-9]{64}|[A-Za-z0-9_-]{8})$/.test(rawRef);") && rform.includes('const validRef = legacyRef;'));
  check('referral form: non-legacy(ref) has no invalid-link error banner', !rform.includes("failure('올바르지 않은 추천 링크입니다") && rform.includes("document.documentElement.classList.remove('beagu-referral-pending');"));
  check('referral form: legacy short link /r/#<8자리> still supported', rform.includes("const isShortLink = /\\/r\\/(?:index\\.html)?$/.test(location.pathname);") && rform.includes("location.hash.slice(1)"));
  const surveyHtml = read('survey.html');
  check('survey.html still redirects ?ref= to participate.html', surveyHtml.includes('q.has("ref")') && surveyHtml.includes('location.replace("participate.html"+location.search+location.hash)'));
  const rIndex = read('r/index.html');
  check('r/index.html uses n key for referral form', rIndex.includes('../js/beagu-referral-form-v1.js?v=20261227-v202228n'));
}

// ── 3. 적립코드 → Lv.2(200개) ───────────────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227101100_coupon_lv2_v1.sql');
  check('coupon sql: redeem targets lv2_threshold(200) and already_lv2', sql.includes("point_policy_int_v1('lv2_threshold'), 200") && sql.includes("v_outcome := 'already_lv2'") && sql.includes('v_needed := v_target - v_before;'));
  check('coupon sql: account_level to 2 for Lv.2 members', sql.includes('set account_level = 2') && sql.includes("account_level in (0, 1)"));
  check('coupon sql: shared_to_member same target 200', sql.includes("point_policy_int_v1('lv2_threshold'), 200); -- v2.02.28n") && sql.includes('부족분만 최대 Lv.2 기준(200)'));
  check('coupon sql: keeps COUPON_LV1 reason and service_role grants', sql.includes("'COUPON_LV1'") && sql.includes('revoke all on function public.beagu_coupon_redeem_v1(text,text,text,text) from public, anon, authenticated') && sql.includes('grant execute on function public.beagu_coupon_redeem_v1(text,text,text,text) to service_role'));
  const home = read('home.html');
  check('home popup: Lv.2까지 부족한 배구공 + 레벨2 회원증 문장', home.includes('적립코드를 등록하면 Lv.2까지 부족한 배구공을 채울 수 있어요. 만약 회원번호가 없다면 구글폼즈 설문에 응하고 받은 적립코드를 입력하면 자동으로 레벨2 회원증이 발급돼요.'));
  check('home popup: removed 「(회원당 1회, 이미 Lv.1 이상은 중복 적립 없음).」', !home.includes('이미 Lv.1 이상은 중복 적립 없음') && !home.includes('등록할 때 자동으로 만들어져요'));
  for (const f of ['levels.html', 'faq.html', 'member-card.html', 'release-policy.html']) {
    const h = read(f);
    check(f + ': 적립코드 Lv.2(200) 부족분 문구', h.includes('누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족한 만큼만 적립돼요') && !h.includes('누적 획득 배구공이 100개 미만이면 Lv.1 기준 100개까지 부족한 만큼만 적립돼요'));
  }
  const widget = read('js/beagu-points-widget-v1.js');
  check('points widget: COUPON_LV1 label + 200/Lv.2 hint', widget.includes("COUPON_LV1: '적립코드 등록 (Lv.2 배구공)'") && widget.includes('200개 미만이면 Lv.2 기준 200개까지 부족분만 적립돼요'));
  const qa = read('js/school-qa-core.mjs');
  check('bolly FAQ: coupon up to 200 (Lv.2), no old 100(Lv.1) coupon promise', qa.includes('최대 200개(Lv.2)까지 받을 수 있어요(회원당 1회)') && !qa.includes('최대 100개(Lv.1)까지 받을 수 있어요'));
}

// ── 4. 비회원 vs Lv.0 · Lv.2 조건 · levels/guide-levels ────────────────────
{
  const levels = read('levels.html');
  const guide = read('guide-levels.html');
  const faq = read('faq.html');
  check('levels: 비회원 vs Lv.0 구분 카드 문장', levels.includes('비회원은 회원증이 없어 기본 공개 정보만 볼 수 있어요. 회원번호가 든 회원증(Lv.0)이 있으면 학교 구독·내 대화 저장 같은 개인화 기능을 Lv.0부터 쓸 수 있어요.'));
  check('levels: Lv.2 조건은 설문 참여 우선 + 초대는 필수 아님', levels.includes('설문 참여(2~5스테이지 누적·5스테이지 주관식 최대 +120개)나 유효 초대 1명(+100개)으로 배구공 200개를 모으면 Lv.2예요.') && levels.includes('초대는 꼭 필요한 조건이 아니에요.'));
  check('levels: no invitation-only Lv.2 wording', !levels.includes('동료 1명 참여 시 즉시 Lv.2'));
  check('guide-levels: 비회원 row + Lv.0/Lv.1/Lv.2 rows', guide.includes('<tr><td>비회원</td><td>회원증 없음</td>') && guide.includes('<td>설문 1스테이지(13문항) 완료 — 배구공 100개 (설문 1스테이지 참여 또는 적립코드 등록이 필요)</td>') && guide.includes('설문 참여(2~5스테이지 누적) 또는 동료 초대(1명당 +100개) 등으로 <strong>배구공 200개</strong> 달성') && guide.includes('초대 필수 아님'));
  check('guide-levels: Lv.2 heading says survey first, invitation not required', guide.includes('Lv.2는 배구공 200개를 모으면 열려요 — 설문 참여가 먼저예요') && guide.includes('초대는 Lv.2의 필수 조건이 아니에요.'));
  check('faq: 비회원 설명 + Lv.0 회원증 + Lv.2 조건', faq.includes('비회원은 회원증 없이 기본 공개 정보만 볼 수 있어요. 회원증의 「회원번호 즉시 만들기 (Lv.0)」로 회원번호가 든 회원증(Lv.0)을 만들면') && faq.includes('초대는 Lv.2의 필수 조건이 아니에요.') && !faq.includes('Lv.0은 누구나예요'));
  const qa = read('js/school-qa-core.mjs');
  check('bolly: no 비회원(Lv.0) conflation', !qa.includes('비회원(Lv.0)') && qa.includes('지금은 비회원으로 보고 계세요. 회원번호가 든 회원증(Lv.0)을 만들면'));
  check('level-state badge: guest label 비회원 keeps authKind guest', read('js/beagu-level-state-v1.js').includes("setState('0','비회원','비회원 · 회원번호 입력')"));
  const mc = read('member-card.html');
  check('member-card: Lv.2 axis key 설문·초대 200 + 설문 priority desc', mc.includes('<span class="beagu-mc-axis-key">설문·초대 200</span>') && mc.includes('설문 2~5스테이지 누적 또는 동료 초대 1명(+100개) · 배구공 200개') && !mc.includes('<span class="beagu-mc-axis-key">초대 200</span>'));
  check('member-card benefits: 비회원·Lv.0 vs Lv.1/Lv.2 texts', mc.includes('<h3>비회원 · Lv.0</h3>') && mc.includes('배구공 200개(설문 2~5스테이지 누적, 동료 초대 1명 +100개, 적립코드로 부족분을 200개까지)'));
  const about = read('about.html');
  check('about: 비회원 row + Lv.2 not invite-only', about.includes('<tr><td>비회원</td><td>회원증 없음</td>') && about.includes('설문 참여(2~5스테이지 누적) 또는 동료 초대(+100개/명) 등으로 배구공 200개'));
  const rel = read('release-policy.html');
  check('release-policy: 비회원 row + coupon 200 + Lv.2 survey-first', rel.includes('<tr><td>비회원</td><td>회원증 없음</td>') && rel.includes('적립코드를 등록해 부족한 배구공을 <strong>200개(Lv.2)</strong>까지 채워도 돼요') && rel.includes('초대는 Lv.2의 필수 조건이 아니에요'));
  const agentsLevels = read('agents/levels.md');
  check('agents/levels.md regenerated with new wording', agentsLevels.includes('비회원은 회원증이 없어 기본 공개 정보만 볼 수 있어요.') && !agentsLevels.includes('인증 없이 누구나 시작할 수 있고'));
}

// ── 5. 회원증 빈 카드 미리보기 ──────────────────────────────────────────────
{
  const mc = read('member-card.html');
  const preview = mc.slice(mc.indexOf('<section class="beagu-mc-empty" id="memberCardEmptyPreview"'), mc.indexOf('<section class="beagu-mc-guest" id="memberCardGuest"'));
  check('member-card: #memberCardEmptyPreview sits right before #memberCardGuest', mc.indexOf('id="memberCardEmptyPreview"') > 0 && mc.indexOf('id="memberCardEmptyPreview"') < mc.indexOf('id="memberCardGuest"') && preview.includes('아직 발급 전') && preview.includes('비회원') && preview.includes('---- ---- --'));
  check('member-card: preview hidden by default', preview.includes('id="memberCardEmptyPreview" aria-label="내 배구지수 회원증 (아직 발급 전)" hidden'));
  const css = read('styles/beagu-member-card-v1.css');
  check('member-card css: empty preview styles + hide when app open', css.includes('.beagu-mc-empty{') && css.includes('body.beagu-page-member-card:has(#memberCardApp:not([hidden])) #memberCardEmptyPreview{display:none!important}'));
  const js = read('js/beagu-member-card-v1.js');
  check('member-card js: showGuest shows preview, showApp hides preview', js.includes("if (emptyPreview) emptyPreview.hidden = false;") && js.includes("if (emptyPreview) emptyPreview.hidden = true;"));
  check('member-card keys n (css/js)', mc.includes('styles/beagu-member-card-v1.css?v=20261227-v202228o') && mc.includes('js/beagu-member-card-v1.js?v=20261227-v202228o'));
}

// ── 6. 볼리 캐릭터 스토어 ───────────────────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227102000_bolly_skins_store_v1.sql');
  check('bolly sql: kind check + 4 paid skins insert on conflict update', sql.includes("check (kind = any (array['member_card_design','bolly_skin']::text[]))") && sql.includes("('bolly_rose',     'bolly_skin', '리본 로즈 볼리'") && sql.includes('on conflict (item_id) do update') && sql.includes("('bolly_gold',     'bolly_skin', '골드 문라이트 볼리'"));
  check('bolly sql: purchase branches by kind (card only equips member card)', sql.includes("if v_item.kind = 'member_card_design' then") && sql.includes('v2.02.28n: 회원증 디자인만 즉시 회원증에 적용한다'));
  check('bolly sql: equip restricts to member_card_design; equip_bolly + summary field', sql.includes("i.kind = 'member_card_design'") && sql.includes('create or replace function public.beagu_store_equip_bolly_v1(') && sql.includes("'equipped_bolly_skin', coalesce("));
  const skins = read('js/beagu-bolly-skins-v1.js');
  check('bolly skins catalog: 4 paid ids match sql prices', skins.includes("id: 'bolly_rose'") && skins.includes("price_points: 60") && skins.includes("id: 'bolly_lavender'") && skins.includes("price_points: 90") && skins.includes("id: 'bolly_sage'") && skins.includes("price_points: 120") && skins.includes("id: 'bolly_gold'") && skins.includes("price_points: 150"));
  const store = read('js/beagu-store-v1.js');
  check('store js: bolly purchase/equip calls store_purchase/store_equip_bolly', store.includes("api('store_purchase', { item_id: itemId })") && store.includes("api('store_equip_bolly', { item_id: itemId === 'bolly_base' ? null : itemId })") && store.includes('equipped_bolly_skin'));
  const storeHtml = read('store.html');
  check('store.html: bolly hint about double-click/double-tap', storeHtml.includes('홈 화면에서 볼리를 두 번 누르면(더블 클릭·더블 터치) 보유한 디자인을 골라 바꿀 수 있어요.'));
  check('store keys n (js/css)', storeHtml.includes('js/beagu-store-v1.js?v=20261227-v202228o') && storeHtml.includes('styles/beagu-store-v1.css?v=20261227-v202228o'));
}

// ── 7. 스토어 초대 버튼 바로 복사 ───────────────────────────────────────────
{
  const storeHtml = read('store.html');
  check('store.html: both invite buttons are in-place buttons (no navigation)', storeHtml.includes('<button type="button" class="beagu-store-earn-btn" id="storeSurveyInviteBtn" data-store-survey-invite><strong>👥 동료 설문 초대</strong><span>+100개/명</span></button>') && storeHtml.includes('<button type="button" class="beagu-store-earn-btn" id="storeSiteInviteBtn" data-store-site-invite><strong>🔗 동료 사이트 초대</strong><span>+10개/명</span></button>') && !storeHtml.includes('href="member-card.html#memberCardInvitePanel"'));
  const js = read('js/beagu-store-v1.js');
  check('store js: survey invite copies participate.html?ref= via referral_code', js.includes("await api('referral_code', { issue: true })") && js.includes("'https://baeguindex.com/participate.html?ref='"));
  check('store js: site invite copies ?site_ref= via site_invite', js.includes("await api('site_invite', {})") && js.includes("'https://baeguindex.com/?site_ref='"));
  check('store js: login/Lv.0 guidance message', js.includes("const INVITE_LOGIN_NEEDED = 'Lv.1 이상 회원번호로 로그인하면 만들 수 있어요.';") && js.includes("setFeedback(INVITE_LOGIN_NEEDED, true)") && js.includes("err === 'LV1_REQUIRED' || err === 'LEVEL1_REQUIRED'"));
  check('store js: clipboard copy feedback for both invites', js.includes('동료 사이트 초대 링크를 복사했어요.') && js.includes('동료 설문 초대 링크를 복사했어요.'));
}

// ── 8. 홈 볼리 아바타 더블 클릭/더블 터치 → 보유 디자인 선택 시트 ─────────────
{
  const picker = read('js/beagu-bolly-avatar-picker-v1.js');
  check('picker: dblclick + double-tap(350ms) on #bolly-avatar', picker.includes("document.getElementById('bolly-avatar')") && picker.includes("addEventListener('dblclick'") && picker.includes('now - lastTapAt <= 350'));
  check('picker: owned skins from store_summary (bolly_base + owned bolly_*)', picker.includes("action: 'store_summary'") && picker.includes("i.owned === true && /^bolly_[a-z0-9_]+$/") && picker.includes("['bolly_base', ...items"));
  check('picker: apply = setSkin + store_equip_bolly + toast', picker.includes('skins()?.setSkin') && picker.includes("action: 'store_equip_bolly', item_id: id === 'bolly_base' ? null : id") && picker.includes("'」로 바꿨어요.'"));
  check('picker: 적용 중 badge, store link, close by ESC/backdrop/×', picker.includes("badge.textContent = isCurrent ? '적용 중' : '적용하기'") && picker.includes('href = \'store.html#storeBolly\'') && picker.includes("event.key === 'Escape'") && picker.includes('event.target === backdrop') && picker.includes("close.setAttribute('aria-label', '닫기')"));
  check('picker: guidance for base-only / guest', picker.includes('스토어에서 다른 캐릭터를 구매하면 여기서 바로 바꿔 입힐 수 있어요'));
  for (const page of ['index.html', 'school-qa.html']) {
    const h = read(page);
    check(page + ': picker script + style', h.includes('<script defer src="js/beagu-bolly-avatar-picker-v1.js?v=20261227-v202228n"></script>') && h.includes('<style id="beagu-bolly-picker-style">') && h.includes('.beagu-bolly-pick-card.is-current'));
  }
}

// ── 9. 배치 12차 브라우저 테스트 현행화 ─────────────────────────────────────
{
  const s1 = read('tests/member-stage1-browser.cjs');
  check('stage1 browser: uses #issueLv0Btn generator + empty preview + Lv.0 app open', s1.includes("locator('#issueLv0Btn')") && s1.includes('#memberCardEmptyPreview') && s1.includes("locator('#memberCardApp').waitFor({state:'visible'})") && !s1.includes("locator('#createMemberCode').click()"));
  const s2 = read('tests/member-stage2-browser.cjs');
  check('stage2 browser: no old #createMemberCode click / #lv0MemberCard assumptions', !s2.includes("locator('#createMemberCode')") && !s2.includes('#lv0MemberCode') && s2.includes("locator('#issueLv0Btn')") && s2.includes('Lv0 personal login opens the member card app'));
  const prev = read('tests/helpers/member-stage2-preview.cjs');
  check('stage2 preview: serves issue_lv0 via beagu_member_issue_lv0_v1 + summaries', prev.includes("action==='issue_lv0'") && prev.includes('beagu_member_issue_lv0_v1') && prev.includes("action==='points_summary'") && prev.includes("action==='store_summary'"));
}

console.log('PASS v202228n local batch 13 (' + passed + ' checks)');
