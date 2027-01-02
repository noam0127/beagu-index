'use strict';
/*
 * v2.02.28i 로컬 배치 8차 — 관리자 직접 지시 web_feedback_v1 #108~#114 + qa #1717·#1718 계약 검증
 * (브라우저·네트워크 없음, 정적 + VM)
 *  #108 member-card 비회원 안내: 상단 안내문 삭제 · 3단계 · 설명 우측 버튼(설문 참여/회원번호 로그인/회원번호 만들기) · 하단 회원 만들기 상자 삭제
 *  #109 레벨업 축하 화면: 버튼은 하단 「회원증 확인」 하나만 (✕·Esc 닫기 유지, 안내 모드는 그대로)
 *  #110 내 훈장·회원증 제목 오른쪽 · 내 훈장 상자 삭제 · 디자인 5개 한 줄 + 스토어 아이콘 · 이름/설명 툴팁 · 상태는 테두리/상자 모양
 *       · 회원증 저장·회원번호 복사 가운데 · 내 초대 링크 두 개(설문 참여 / 사이트 입장)
 *  #111 survey 첫 화면 텍스트 세로 가운데 · #112 「종료 후 차기 조사까지 레벨업 불가」 삭제
 *  #113 survey 과거 참여통계 연도 선택: 회전(스크롤) 대신 가운데 정렬한 선택 버튼
 *  #114 honor-hall 최상단 「대한민국 역대참여율훈장」 집단 요약 상자 삭제
 *  #1717 좌측 메뉴 구독 잠금: 긴 안내문 삭제 → 「🔒 Lv.1」 잠금 항목(누르면 기존 회원번호 입력 창)
 *  #1718 배구 토스: 공을 위로 상당히 많이 · 올라가는 정도 랜덤
 *  캐시 키: 20261226-v202228i
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const REV = '20261226-v202228i';

const memberHtml = read('member-card.html');
const memberCss = read('styles/beagu-member-card-v1.css');
const memberJs = read('js/beagu-member-card-v1.js');
const stage1 = read('js/beagu-member-stage1-v1.js');
const levelup = read('js/beagu-levelup-celebration-v1.js');
const survey = read('survey.html');
const participate = read('participate.html');
const desktopCss = read('styles/beagu-survey-desktop-v1.css');
const historyJs = read('js/beagu-history-participation-v12802.js');
const honorJs = read('js/beagu-honor-explorer-v1.js');
const comm = read('js/beagu-communication-court-v11406.js');
const sub = read('js/beagu-school-subscription-v1.js');
const toss = read('js/beagu-bolly-toss-v1.js');
const widget = read('js/beagu-bolly-widget-v1.js');

// ── 0. 구문 ────────────────────────────────────────────────────────────────
for (const [name, src] of [['member-card', memberJs], ['stage1', stage1], ['levelup', levelup], ['history', historyJs], ['honor', honorJs], ['comm', comm], ['sub', sub], ['toss', toss], ['widget', widget]]) {
  assert.doesNotThrow(() => new Script(src, { filename: name }), name);
}
check('changed scripts parse', true);

// ── 1. #108 비회원 회원증 만들기 안내 ──────────────────────────────────────
{
  const guest = (memberHtml.match(/<section class="beagu-mc-guest" id="memberCardGuest"[\s\S]*?<\/section>\s*<\/section>|<section class="beagu-mc-guest" id="memberCardGuest"[\s\S]*?<\/section>/) || [''])[0];
  check('#108 guest box exists', memberHtml.includes('id="memberCardGuest"'));
  check('#108 lead sentence removed from html', !memberHtml.includes('회원번호만 받으면 회원증이 자동으로 열려요') && !memberHtml.includes('아래 두 단계만 보면 돼요'));
  check('#108 lead paragraph empty + hidden', memberHtml.includes('<p id="memberCardGuestText" hidden></p>'));
  check('#108 old guest foot removed', !memberHtml.includes('memberCardGuestFoot') && !memberHtml.includes('「회원 만들기」에서 회원번호를 만들 수 있어요'));
  check('#108 old 회원 만들기 box deleted', !memberHtml.includes('id="memberStatusPanel"') && !memberHtml.includes('id="memberEnrollment"') && !memberHtml.includes('memberGuestNotice') && !memberHtml.includes('회원번호 생성</button>'));
  const titles = [...memberHtml.matchAll(/class="beagu-mc-guest-step-title">([^<]+)</g)].map((m) => m[1]);
  check('#108 exactly 3 steps with requested titles', titles.length === 3 && titles.join('|') === '1. 회원번호 받기|2. 받은 회원번호로 회원증 열기|3. 회원번호 즉시 만들기');
  check('#108 step 1 button 설문 참여 → participate.html', /id="memberCardStepGet"[\s\S]*?<a class="beagu-mc-btn[^"]*" id="memberCardSurveyBtn" href="participate\.html">설문 참여<\/a>/.test(memberHtml));
  check('#108 step 2 button 회원번호 로그인', /id="memberCardStepOpen"[\s\S]*?<button[^>]*id="memberCardLoginBtn">회원번호 로그인<\/button>/.test(memberHtml));
  // v2.02.28m: 3번 단계는 버튼 한 번으로 Lv.0 회원번호를 만드는 회원번호 생성기(issue_lv0)다.
  check('#108 step 3 hint sentence', memberHtml.includes('버튼 한 번으로 Lv.0 회원번호와 회원증이 바로 만들어지고 로그인돼요. 학교 구독 같은 개인 기능을 Lv.0부터 쓸 수 있어요. 설문 1스테이지(13문항)를 마치면 배구공 100개와 Lv.1 열람 권한이 함께 열려요.'));
  check('#108 step 3 button 회원번호 즉시 만들기 (Lv.0)', /id="memberCardStepCreate"[\s\S]*?<button id="issueLv0Btn" class="beagu-mc-btn[^"]*" type="button">회원번호 즉시 만들기 \(Lv\.0\)<\/button>/.test(memberHtml));
  check('#108 bot check + feedback live inside step 3', /id="memberCardStepCreate"[\s\S]*?id="memberBotCheck"[\s\S]*?id="memberEnrollmentFeedback"/.test(memberHtml));
  check('#108 lv0 card stays inside guest box for issuance result', memberHtml.includes('id="lv0MemberCard"') && memberHtml.includes('id="copyLv0MemberCode"') && memberHtml.includes('id="saveLv0MemberCard"'));
  check('#108 CSS step row: title left, button right', memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-row { display: flex; align-items: center; justify-content: space-between;') && memberCss.includes('.beagu-mc-guest-steps { margin: 0 0 10px; padding-left: 0; list-style: none;'));
  check('#108 JS guide text emptied + hidden when empty', memberJs.includes("const GUEST_GUIDE_TEXT = '';") && memberJs.includes('guestText.hidden = !message;'));
  check('#108 stage1 no memberStatusPanel/memberEnrollment/enrollment panel refs', !stage1.includes('memberStatusPanel') && !stage1.includes('memberEnrollment\'') && !stage1.includes('memberGuestNotice') && stage1.includes("byId('memberCardGuest')"));
  check('#108 stage1 still creates via createMemberCode + turnstile in memberBotCheck', stage1.includes("byId('createMemberCode')") && stage1.includes("render('#memberBotCheck'") && stage1.includes("request('create'"));
  // 회원증이 떠 있을 때는 비회원 상자를 감춘다
  check('#108 CSS hides guest box once member card app shows', memberHtml.includes('body.beagu-page-member-card:has(#memberCardApp:not([hidden])) #memberCardGuest{display:none!important}'));
}

// ── 2. #109 레벨업 축하 화면 버튼 ──────────────────────────────────────────
{
  const start = levelup.indexOf('const actions = levelUp && info');
  const mid = levelup.indexOf(': `<div class="blv-actions">');
  const levelupBranch = levelup.slice(start, mid);
  const noticeBranch = levelup.slice(mid, mid + 420);
  check('#109 levelup branch has 회원증 확인 only', levelupBranch.includes('id="beaguLevelUpMemberCardLink" href="${MEMBER_CARD_URL}">회원증 확인</a>'));
  check('#109 levelup branch has no other buttons', !levelupBranch.includes('beaguLevelUpGo') && !levelupBranch.includes('blv-secondary') && !levelupBranch.includes('blv-close') && !levelupBranch.includes('blv-row') && !levelupBranch.includes('닫기'));
  check('#109 go CTA removed from script', !levelup.includes('beaguLevelUpGo'));
  check('#109 LEVEL_UNLOCKS cta fields removed', !levelup.includes('ctaHref') && !levelup.includes('ctaLabel'));
  check('#109 notice branch unchanged (회원증 확인 + 닫기)', noticeBranch.includes('id="beaguLevelUpMemberCardLink"') && noticeBranch.includes('id="beaguLevelUpClose"'));
  check('#109 X close + Escape + focus trap kept', levelup.includes('id="beaguLevelUpCloseX"') && levelup.includes('aria-label="닫기"') && levelup.includes("event.key === 'Escape'") && levelup.includes("overlay.querySelectorAll('a[href], button:not([disabled])')"));
  check('#109 focus still lands on primary', levelup.includes('(primary || closeBtn || closeX)?.focus({ preventScroll: true })'));
  check('#109 celebration cache key i in script + 4 pages', levelup.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`) && ['participate.html', 'member-card.html', 'levels.html', 'challenge.html'].every((p) => read(p).includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`)));
  check('#109 auth loader key i', read('js/beagu-participation-auth-v2.js').includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
}

// ── 3. #110 회원증 · 훈장 · 디자인 한 줄 · 초대 링크 둘 ──────────────────────
{
  const capture = (memberHtml.match(/<section class="beagu-mc-card" id="memberCardCapture"[\s\S]*?<\/section>/) || [''])[0];
  check('#110 내 훈장 box deleted', !memberHtml.includes('memberCardHonorsPanel') && !memberHtml.includes('memberCardHonorsTitle'));
  check('#110 honors inside card, right-aligned with 내 훈장 label', capture.includes('id="memberCardHonorsWrap"') && capture.includes('<span class="beagu-mc-honors-label">내 훈장</span>') && capture.includes('id="memberHonors"'));
  check('#110 honors wrap right aligned CSS', memberCss.includes('.beagu-mc-honors-wrap { position: relative; z-index: 1; display: flex; align-items: center; justify-content: flex-end;'));
  check('#110 card title moved right (justify-content:flex-end)', memberCss.includes('.beagu-mc-card-head { justify-content: flex-end; }'));
  check('#110 JS toggles honors wrap when empty', memberJs.includes('if (honorsWrap) honorsWrap.hidden = honors.length === 0;'));
  check('#110 old 회원증 디자인 details deleted', !memberHtml.includes('id="memberCardDesigns"') && !memberHtml.includes('memberCardDesignsTitle') && !memberHtml.includes('beagu-mc-design-grid'));
  const wrapIdx = memberHtml.indexOf('class="beagu-mc-card-wrap"');
  const rowIdx = memberHtml.indexOf('id="memberCardDesignRow"');
  const statusIdx = memberHtml.indexOf('id="memberCardStatus"');
  check('#110 design row sits right under card', wrapIdx > 0 && rowIdx > wrapIdx && rowIdx < statusIdx && memberHtml.slice(wrapIdx, rowIdx).includes('</section>'));
  check('#110 design row has list + store icon link to store.html', memberHtml.includes('id="memberCardDesignList"') && /<a class="beagu-mc-design-store" id="memberCardDesignStore" href="store\.html"/.test(memberHtml) && memberHtml.indexOf('id="memberCardDesignList"') < memberHtml.indexOf('id="memberCardDesignStore"'));
  check('#110 tooltip element present', memberHtml.includes('<p class="beagu-mc-design-tip" id="memberCardDesignTip" role="tooltip" hidden></p>'));
  check('#110 design row CSS single line 5 boxes + store', memberCss.includes('.beagu-mc-design-row { position: relative; display: flex; align-items: center; gap: 8px;') && memberCss.includes('.beagu-mc-design-option { flex: 1 1 0; min-width: 0; max-width: 96px; height: 44px;'));
  check('#110 JS builds base + sortedDesigns (5 options), swatch only', memberJs.includes("catalog.sortedDesigns().map(") && memberJs.includes("id: '', name: '기본 디자인'") && memberJs.includes('btn.append(swatch);') && !memberJs.includes('beagu-mc-design-state') && !memberJs.includes("document.createElement('strong'); name.textContent = d.name"));
  check('#110 JS no visible text inside option (tooltip via data-tip)', memberJs.includes('btn.dataset.tip = name + ' + "' · '" + ' + tip;') && memberJs.includes('designTip.textContent = text;'));
  check('#110 tooltip shown on hover/focus/touch', memberJs.includes("designList?.addEventListener('pointerover'") && memberJs.includes("designList?.addEventListener('focusin'") && memberJs.includes("designList?.addEventListener('pointerdown'") && memberJs.includes('function hideDesignTip()'));
  check('#110 state via data-state equipped/owned/unowned', memberJs.includes("stateKey: equipped ? 'equipped' : owned ? 'owned' : 'unowned'") && memberJs.includes("stateKey: !design ? 'equipped' : 'owned'"));
  check('#110 CSS equipped border / owned active / unowned inactive', memberCss.includes('.beagu-mc-design-option[data-state="equipped"] { border: 2px solid #1d4ed8;') && memberCss.includes('.beagu-mc-design-option[data-state="owned"] {') && memberCss.includes('.beagu-mc-design-option[data-state="unowned"] { opacity: .42;'));
  check('#110 no 「적용 중/미보유」 visible label nodes created', !/document\.createElement\('(?:small|span)'\);\s*\w+\.className\s*=\s*'beagu-mc-design-state'/.test(memberJs) && !/small\.textContent\s*=/.test(memberJs));
  check('#110 save/copy buttons centered', memberHtml.includes('class="beagu-mc-primary-actions beagu-mc-primary-actions--center" id="memberCardActions"') && memberCss.includes('.beagu-mc-primary-actions--center { justify-content: center; }'));
  check('#110 invite split into survey + site blocks', memberHtml.includes('id="memberCardSurveyInvite"') && memberHtml.includes('id="memberCardSiteInvite"') && memberHtml.includes('>설문 참여 초대 링크</h3>') && memberHtml.includes('>사이트 입장 초대 링크</h3>'));
  check('#110 survey invite keeps referral flow', memberHtml.includes('id="memberCardInviteLink" type="text" readonly aria-label="설문 참여 초대 링크"') && memberJs.includes("api('referral_code', { issue: true })") && memberJs.includes("'/participate.html?ref='"));
  check('#110 site invite uses site_invite + ?site_ref=', memberHtml.includes('id="memberCardSiteInviteLink" type="text" readonly aria-label="사이트 입장 초대 링크"') && memberHtml.includes('id="copyMemberSiteInvite"') && memberJs.includes("api('site_invite', {})") && memberJs.includes("'https://baeguindex.com/?site_ref='"));
  check('#110 both invites Lv.1 gated', memberJs.includes("copyInviteBtn.textContent = '설문 초대 링크 만들기';") && memberJs.includes("copySiteInviteBtn.textContent = '사이트 초대 링크 만들기';") && memberJs.includes('LV1_REQUIRED'));
  // v2.02.28m: 회원증 CSS·JS 로더 키를 m 으로 올렸다(회원번호 생성기·구독 Lv.0 문구).
  check('#110 member card keys o (v2.02.28o)', memberHtml.includes('styles/beagu-member-card-v1.css?v=20261227-v202228o') && memberHtml.includes('js/beagu-member-card-v1.js?v=20261227-v202228o') && read('store.html').includes('styles/beagu-member-card-v1.css?v=20261227-v202228o'));
}

// ── 4. #111·#112·#113 survey ───────────────────────────────────────────────
{
  const block = desktopCss.slice(desktopCss.indexOf('.beagu-page-survey .tc-hero {') >= 0 ? 0 : 0);
  check('#111 desktop hero rows center text block vertically', desktopCss.includes('grid-template-rows: minmax(0, 1fr) auto auto auto minmax(0, 1fr);') && /\.tc-hero > \.tc-kicker \{[^}]*grid-row: 2;/s.test(desktopCss) && /\.tc-hero > #tc-title \{[^}]*grid-row: 3;/s.test(desktopCss) && /\.tc-hero > #tc-intro \{[^}]*grid-row: 4;/s.test(desktopCss));
  check('#111 actions column spans all rows', /\.tc-hero > \.tc-actions \{[^}]*grid-row: 1 \/ 6;/s.test(desktopCss));
  check('#111 hero text center alignment kept', desktopCss.includes('text-align: center;') && desktopCss.includes('text-wrap: balance;'));
  check('#111 survey desktop css key i', survey.includes(`styles/beagu-survey-desktop-v1.css?v=${REV}`));
  check('#112 deadline note deleted', !survey.includes('tc-deadline-note') && !survey.includes('종료 후 차기 조사까지 레벨업 불가') && !historyJs.includes('레벨업 불가'));
  check('#113 no rotary year select in survey history', !historyJs.includes('BeaguRotary?.attachSelect(select)') && !historyJs.includes("select.id='tc-ha-year'"));
  check('#113 year filter is centered button group', historyJs.includes("make('div','tc-ha-years')") && historyJs.includes("group.setAttribute('role','group')") && historyJs.includes("b.setAttribute('aria-pressed'") && historyJs.includes('years=d.years.slice().reverse()'));
  check('#113 filter/tabs centered CSS', survey.includes('.tc-ha-filter{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;font-size:13px}') && survey.includes('.tc-ha-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:4px;margin-inline:auto;') && survey.includes('.tc-ha-years{display:inline-flex;flex-wrap:wrap;justify-content:center;gap:6px}'));
  check('#113 year buttons selected style', survey.includes('.tc-ha-years button[aria-pressed="true"]{color:#fff;background:#3458c8;border-color:#3458c8}'));
  check('#113 survey history i / participate self-survey l keys', survey.includes(`js/beagu-history-participation-v12802.js?v=${REV}`) && participate.includes('js/beagu-self-survey-v1.js?v=20261227-v202228n'));
}

// ── 5. #114 honor-hall 최상단 집단 요약 상자 삭제 ─────────────────────────────
{
  check('#114 honor explorer no scope summary', !honorJs.includes('scopeBadge') && !honorJs.includes('hex-scope-summary') && !honorJs.includes('mountScopeSummary'));
  check('#114 host order: nav → heading', honorJs.includes('host.append(nav,heading,status,el("h3","","역대참여율훈장"),mg,md,el("h3","","게임기록훈장")'));
  check('#114 honor hall page has no scope summary markup', !read('honor-hall.html').includes('hex-scope-summary'));
  check('#114 explorer cache key i', read('honor-hall.html').includes('js/beagu-honor-explorer-v1.js?v=20270102-redundant1'));
}

// ── 6. #1717 구독 잠금 표시 ─────────────────────────────────────────────────
{
  const longText = '구독은 Lv.1 이상 회원번호로 로그인한 회원만 이용할 수 있어요. 적립코드나 Lv.0 코드로는 구독할 수 없으니, 회원번호로 다시 로그인해 주세요.';
  check('#1717 long text gone from menu render', !comm.includes('적립코드나 Lv.0 코드로는') && !sub.slice(0, sub.indexOf('async function toggle')).includes('적립코드나 Lv.0 코드로는') && !read('index.html').includes('적립코드나 Lv.0 코드로는') && !read('school-qa.html').includes('적립코드나 Lv.0 코드로는'));
  check('#1717 no 레벨 안내 보기 link in subscription section', !comm.includes('레벨 안내 보기') && !sub.includes('레벨 안내 보기'));
  // v2.02.28m: 구독 잠금은 「🔒 Lv.0」 — 회원증(회원번호)이 있으면 Lv.0부터 구독한다.
  check('#1717 comm lock node Lv.0', comm.includes("elem('a','beagu-home-service-link beagu-sub-lock','🔒 Lv.0')") && comm.includes("a.dataset.subscriptionLock='1'") && comm.includes("openSubscriptionLock()"));
  check('#1717 lock opens existing participation dialog at Lv.0', comm.includes("document.getElementById('beaguParticipationOverlay')") && comm.includes("new CustomEvent('beagu:participation-open',{detail:{targetLevel:0}})") && comm.includes("window.location.href='member-card.html'"));
  check('#1717 comm subscribes module key m', comm.includes('js/beagu-school-subscription-v1.js?v=20261227-v202228m'));
  check('#1717 subscription module locked → lock item', sub.includes("if(status==='locked'||(status==='idle'&&!getToken())){") && sub.includes('node.append(lockItem(node));') && sub.includes("a.className=bolly?'item bolly-sub-lock':'beagu-home-service-link beagu-sub-lock';") && sub.includes("element('a','🔒 Lv.0')"));
  check('#1717 subscription module resets at startup (guest is locked, idle = signed-in loading)', sub.includes(' reset();\n})();'));
  check('#1717 index/school-qa static lock markup Lv.0', ['index.html', 'school-qa.html'].every((p) => read(p).includes('<div id="bollySubscription"><a class="item bolly-sub-lock" href="#subscription-lv0" role="button" aria-label="구독 · Lv.0 잠금 · 눌러서 회원번호 입력"') && read(p).includes('data-subscription-lock="1">🔒 Lv.0</a></div>')));
  check('#1717 index/school-qa click opens dialog via existing event', ['index.html', 'school-qa.html'].every((p) => read(p).includes('new CustomEvent("beagu:participation-open",{detail:{targetLevel:0}})') && read(p).includes('document.getElementById("beaguParticipationOverlay")')));
  check('#1717 subscription loader key m on index/school-qa', ['index.html', 'school-qa.html'].every((p) => read(p).includes('js/beagu-school-subscription-v1.js?v=20261227-v202228m')));
  check('#1717 other 40+ pages subscription key m', ['home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html'].every((p) => read(p).includes('js/beagu-school-subscription-v1.js?v=20261227-v202228m')));
  check('#1717 menu lock a11y label + role', comm.includes("a.setAttribute('aria-label','구독 · Lv.0 잠금 · 눌러서 회원번호 입력')") && comm.includes("a.setAttribute('role','button')"));
}

// ── 7. #1718 배구 토스: 높이 크게 + 랜덤 ─────────────────────────────────────
{
  check('#1718 gravity lowered for higher/longer toss', toss.includes('const TOSS_GRAVITY = 430;'));
  check('#1718 rise = random 82%~122% of headroom (capped at ceiling)', toss.includes('const headroom = Math.max(24, doll.y - 1);') && toss.includes('const rise = Math.max(24, headroom * (0.82 + Math.random() * 0.4));'));
  check('#1718 upward speed formula kept', toss.includes('doll.vy = -Math.sqrt(2 * TOSS_GRAVITY * Math.max(24, rise));'));
  check('#1718 horizontal random kept', toss.includes('const dir = Math.random() < 0.5 ? -1 : 1;') && toss.includes('doll.vx = dir * (70 + Math.random() * 180);'));
  check('#1718 ceiling bounce damped not killed', toss.includes('doll.vy = -doll.vy * 0.45;'));
  check('#1718 toss script/css key i in pages + widget loader', read('index.html').includes(`js/beagu-bolly-toss-v1.js?v=${REV}`) && read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261227-v202228o') && widget.includes(`'/js/beagu-bolly-toss-v1.js?v=${REV}'`) && widget.includes(`'js/beagu-bolly-toss-v1.js?v=${REV}'`) && widget.includes('styles/beagu-bolly-toss-v1.css?v=20261227-v202228o'));
  check('#1718 widget key i in pages', read('home.html').includes(`js/beagu-bolly-widget-v1.js?v=${REV}`) && read('survey.html').includes(`js/beagu-bolly-widget-v1.js?v=${REV}`));
  check('#1718 menu key m / pocket key l on 44 pages', fs.readdirSync(root).filter((f) => f.endsWith('.html')).filter((f) => read(f).includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m')).length === 44 && fs.readdirSync(root).filter((f) => f.endsWith('.html')).filter((f) => read(f).includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l')).length === 44);
  check('#1718 no stale c-key comm/pocket/toss in pages', fs.readdirSync(root).filter((f) => f.endsWith('.html')).every((f) => !read(f).includes('beagu-communication-court-v11406.js?v=20261226-v202228c') && !read(f).includes('beagu-pocket-court-v2.js?v=20261226-v202228c')));
}

console.log(`PASS v202228i admin feedback #108~#114 · #1717·#1718 (${passed} checks)`);
