'use strict';
/*
 * v2.02.28q 로컬 배치 16차 계약 검증 (브라우저·네트워크 없음)
 *  1) 위젯 볼리 하단 HUD — 로그인 회원 전용(비회원 미노출), Lv.X · 🏐 보유 배구공 · 회원번호(복사)
 *     + 구간별 EXP 바 + 인벤토리 안내 링크(store.html#inventory)
 *  2) EXP 바 1안 — 누적 100 / 200 / 400 / 1,000, 구간별 0부터 표시
 *     · Lv.0 0/100 (설문 1단계 미통과로 exp >= 100 Lv.0이면 100/100 · 설문 1단계 완료 시 Lv.1)
 *     · Lv.1 0/100 (exp-100) · Lv.2 0/200 (exp-200)
 *     · Lv.3(v2.02.31a 오픈) 0/600 (400 → 1,000) — HUD_LV3_OPEN=true, 「Lv.3 준비 중」 제거
 *  3) 스토어 하단 인벤토리(#storeInventorySection · 앵커 #inventory) — 보유 회원증 디자인(card_*)·볼리 스킨(bolly_*)
 *     구분 표시 · 바로 적용(store_equip / store_equip_bolly) · 적용 중 배지 · 비회원 로그인 안내
 *     · 상단/카드 영역 앵커 링크 · 입력창 포커스 중이 아닐 때 단축키 I → 인벤토리 스크롤·포커스
 *  4) 비서 볼리 말풍선 인벤토리 안내 문구
 *  5) 캐시 키 20261227-v202228q (위젯 44쪽 · 위젯 CSS · 스토어 JS/CSS)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));

const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const storeHtml = stripComments(read('store.html'));
const storeJs = read('js/beagu-store-v1.js');
const storeCss = read('styles/beagu-store-v1.css');

function extractFunction(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return '';
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let j = brace; j < src.length; j++) {
    if (src[j] === '{') depth += 1;
    else if (src[j] === '}') { depth -= 1; if (depth === 0) return src.slice(start, j + 1); }
  }
  return '';
}

// ── 1. 위젯 하단 HUD (마크업 · 로그인 전용 · 회원번호 → 별칭 전환 대비) ──────────
{
  check('HUD 마크업: 기본 hidden · Lv · 🏐 보유 배구공 · 회원번호(복사) · EXP 바 · 인벤토리 링크',
    widget.includes('id="beaguBwHud" hidden aria-label="회원 HUD"') &&
    widget.includes('id="beaguBwHudLevel">Lv.0</span>') &&
    widget.includes('id="beaguBwHudBalls" title="보유 배구공" aria-label="보유 배구공">🏐 <strong id="beaguBwHudBallsValue">0</strong></span>') &&
    widget.includes('id="beaguBwHudMember"') &&
    widget.includes('data-hud-field="identity-label" id="beaguBwHudMemberLabel" hidden>회원번호</span>') &&
    widget.includes('data-hud-field="identity-value" id="beaguBwHudMemberValue">—</strong>') &&
    widget.includes('role="progressbar" aria-label="경험치" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"') &&
    widget.includes('id="beaguBwHudExpFill"') &&
    widget.includes('id="beaguBwHudInventory" href="store.html#inventory" aria-label="스토어에서 산 아이템을 보는 인벤토리로 이동">🎒 인벤토리</a>'));
  check('HUD는 FAB 아래(fabbox → hud) · 패널보다 밖(root)에 있다',
    widget.indexOf('class="beagu-bw-fabbox"') > 0 &&
    widget.indexOf('id="beaguBwHud"') > widget.indexOf('class="beagu-bw-fabbox"') &&
    widget.indexOf('id="beaguBwHud"') > widget.indexOf('</section>'));
  check('HUD 회원 전용: points.loaded && points.token 일 때만 표시 · 아니면 hidden + has-hud 제거',
    (widget.includes('const show = !!(points.loaded && points.token) && !hudHiddenOnMobile();') && widget.includes("const HUD_MOBILE_MEDIA = '(max-width: 640px)';") && widget.includes('function hudHiddenOnMobile()')) &&
    widget.includes('hud.hidden = true;') && widget.includes("root.classList.remove('has-hud');") &&
    widget.includes("root.classList.add('has-hud');") && widget.includes('hud.hidden = false;'));
  check('HUD 데이터 바인딩: points_summary 의 personal_code(호환 member_number) · 실패/로그아웃 시 초기화',
    widget.includes("memberNumber: String(d.personal_code ?? d.member_number ?? '').trim(),") &&
    widget.includes("memberNumber: '', loaded: false") &&
    widget.includes("points.memberNumber = ''; renderHud();"));
  check('회원번호 → 별칭 전환 대비: HUD_IDENTITY_LABEL 상수 + data-hud-field 분리 + 주석',
    widget.includes("const HUD_IDENTITY_LABEL = '회원번호';") &&
    widget.includes('회원번호 → 별칭(닉네임)') &&
    widget.includes('hudMemberLabel.textContent = HUD_IDENTITY_LABEL;') &&
    widget.includes('identityLabel: HUD_IDENTITY_LABEL'));
  check('회원번호 복사 버튼: clipboard.writeText + 복사했어요/복사하지 못했어요 상태',
    widget.includes("hudMember.addEventListener('click'") &&
    widget.includes('navigator.clipboard.writeText(memberId)') &&
    widget.includes("HUD_IDENTITY_LABEL + '를 복사했어요'") && widget.includes("'복사하지 못했어요'") &&
    widget.includes('id="beaguBwHudCopyStatus" role="status" aria-live="polite"'));
  check('HUD CSS: fabwrap 세로 배치 · fabbox · HUD 카드 · EXP 트랙/필 · has-hud 패널 위로',
    widgetCss.includes('.beagu-bw-fabwrap{position:absolute;right:14px;bottom:14px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none}') &&
    widgetCss.includes('.beagu-bw-fabbox{position:relative;display:inline-flex;align-items:center}') &&
    widgetCss.includes('.beagu-bw-hud{pointer-events:auto;') && widgetCss.includes('.beagu-bw-hud-lv{') &&
    widgetCss.includes('.beagu-bw-hud-member{') && widgetCss.includes('.beagu-bw-hud-exp-track{') &&
    widgetCss.includes('.beagu-bw-hud-exp-fill{') && widgetCss.includes('.beagu-bw-hud-inv{') &&
    widgetCss.includes('.beagu-bw-root.has-hud .beagu-bw-panel{bottom:calc(86px + var(--beagu-bw-hud-h,0px))') &&
    widgetCss.includes('bottom:calc(78px + var(--beagu-bw-hud-h,0px))'));
  check('HUD 높이 반영: --beagu-bw-hud-h · resize 재계산 · mount 에서 renderHud',
    widget.includes("root.style.setProperty('--beagu-bw-hud-h'") &&
    widget.includes("window.addEventListener('resize', () => { if (points.loaded) renderHud(); });") &&
    widget.includes('renderHud();\n    window.addEventListener(\'resize\''));
  check('HUD 시험용 export: hudExpBar · hudState',
    widget.includes('hudExpBar: (exp, level) => hudExpBar(exp, level),') &&
    widget.includes('hudState: () => ({') && widget.includes('visible: !!(hud && !hud.hidden)'));
}

// ── 2. EXP 바 1안(누적 100 / 200 / 400 / 1,000 · 구간별 0부터) ──────────────────
{
  check('EXP 구간 상수 1안 [0, 100, 200, 400, 1000] · v2.02.31a Lv.3 오픈(HUD_LV3_OPEN=true)',
    widget.includes('const HUD_EXP_TIERS = [0, 100, 200, 400, 1000];') &&
    widget.includes('const HUD_LV3_OPEN = true;'));
  const tiersMatch = widget.match(/const HUD_EXP_TIERS = \[([^\]]+)\];/);
  const tiers = tiersMatch[1].split(',').map((x) => Number(x.trim()));
  const fnSrc = extractFunction(widget, 'hudExpBar');
  check('hudExpBar 함수 추출 가능', fnSrc.includes('const span = end - start;') && fnSrc.includes('Math.max(0, Math.min(span, within))'));
  const fmt = (n) => Number(n).toLocaleString('ko-KR');
  const bar = new Function('fmtNum', 'HUD_EXP_TIERS', 'HUD_LV3_OPEN', fnSrc + '; return hudExpBar;')(fmt, tiers, true);
  const barLv3 = bar;

  const b0 = bar(40, 0);
  check('Lv.0: 구간 0/100 · 40 → 40 / 100 EXP (40%)', b0.level === 0 && b0.span === 100 && b0.shown === 40 && b0.pct === 40 && b0.text === '40 / 100 EXP', b0);
  const b0g = bar(130, 0);
  check('Lv.0 설문 1단계 미통과(exp>=100): 100 / 100 EXP · 설문 1단계 완료 시 Lv.1', b0g.level === 0 && b0g.shown === 100 && b0g.pct === 100 && b0g.text === '100 / 100 EXP · 설문 1단계 완료 시 Lv.1', b0g);
  const b1 = bar(130, 1);
  check('Lv.1: 구간 0/100 = clamp(exp-100) · 130 → 30 / 100 EXP (30%)', b1.level === 1 && b1.start === 100 && b1.span === 100 && b1.shown === 30 && b1.pct === 30 && b1.text === '30 / 100 EXP', b1);
  const b1m = bar(200, 1);
  check('Lv.1 MAX: 200 → 100 / 100 EXP (100%)', b1m.shown === 100 && b1m.pct === 100 && b1m.text === '100 / 100 EXP', b1m);
  const b2 = bar(250, 2);
  check('Lv.2: 구간 0/200 = clamp(exp-200) · 250 → 50 / 200 EXP (25%)', b2.level === 2 && b2.start === 200 && b2.span === 200 && b2.shown === 50 && b2.pct === 25 && b2.text === '50 / 200 EXP', b2);
  const b2f = bar(450, 2);
  check('Lv.2 400+ 초과: Lv.2 유지 · 200 / 200 EXP · 「Lv.3 준비 중」 없음', b2f.level === 2 && b2f.shown === 200 && b2f.pct === 100 && b2f.text === '200 / 200 EXP', b2f);
  const b3c = bar(450, 3);
  check('Lv.3(exp 450): 구간 0/600 (400→1,000) · 450 → 50 / 600 EXP (8%)', b3c.level === 3 && b3c.start === 400 && b3c.span === 600 && b3c.shown === 50 && b3c.pct === 8 && b3c.text === '50 / 600 EXP', b3c);
  const b3 = barLv3(500, 3);
  check('Lv.3: 구간 0/600 (400→1,000) · 500 → 100 / 600 EXP (17%)', b3.level === 3 && b3.start === 400 && b3.end === 1000 && b3.span === 600 && b3.shown === 100 && b3.pct === 17 && b3.text === '100 / 600 EXP', b3);
  const b3f = barLv3(1500, 3);
  check('Lv.3 MAX: clamp 600 / 600 EXP (100%)', b3f.shown === 600 && b3f.pct === 100, b3f);
  const b2l = bar(120, 2);
  check('하위 exp(구간 미만)는 0으로 clamp', b2l.shown === 0 && b2l.pct === 0 && b2l.text === '0 / 200 EXP', b2l);
}

// ── 3. 비서 볼리 말풍선 인벤토리 안내 ─────────────────────────────────────────
{
  check('PROACTIVE_LINES 에 인벤토리 안내 한 줄 추가(🎒) · 번역투 개선 8건 반영',
    widget.includes("() => '스토어에서 산 아이템은 인벤토리에서 볼 수 있어요 🎒',") &&
    widget.includes("'선생님 곁에서 돕는 비서, 볼리예요!'") &&
    widget.includes("'메뉴에서 챌린지를 열면 동료를 초대하고 미션을 할 수 있어요!'") &&
    widget.includes("'가끔 페이지를 떠도는 배구공을 잡아 모아 보세요!'") &&
    widget.includes("'스토어에서 전자책도 곧 만나요 📚'"));
  const linesBlock = widget.slice(widget.indexOf('const PROACTIVE_LINES = ['), widget.indexOf('];', widget.indexOf('const PROACTIVE_LINES = [')));
  check('PROACTIVE_LINES 11줄(6 + 스몰토크 pickSmallTalk + 배치 30차 레벨 혼잣말 3줄 + #126 회원번호 안내 1줄, #53813)', (linesBlock.match(/\(\) => /g) || []).length === 11);
}

// ── 4. 스토어 하단 인벤토리 메뉴/섹션 ─────────────────────────────────────────
{
  check('store.html: 인벤토리 섹션 #storeInventorySection + 앵커 #inventory + tabindex -1 + 제목 연결',
    storeHtml.includes('id="storeInventorySection"') && storeHtml.includes('aria-labelledby="storeInventoryTitle"') &&
    storeHtml.includes('id="inventory"') && storeHtml.includes('tabindex="-1"') &&
    storeHtml.includes('<h2 id="storeInventoryTitle">🎒 인벤토리</h2>'));
  check('store.html: 두 목록 그리드(회원증·볼리) + 비회원 안내 + 빈 목록 + 전용 피드백',
    storeHtml.includes('id="storeInventoryCardGroup"') && storeHtml.includes('id="storeInventoryCardGrid"') &&
    storeHtml.includes('id="storeInventoryBollyGroup"') && storeHtml.includes('id="storeInventoryBollyGrid"') &&
    storeHtml.includes('id="storeInventoryGuest"') && storeHtml.includes('href="member-card.html"') &&
    storeHtml.includes('id="storeInventoryEmpty"') && storeHtml.includes('id="storeInventoryFeedback"'));
  const jumpLinks = (storeHtml.match(/href="#inventory"/g) || []).length;
  check('store.html: 상단·카드 영역 → 인벤토리 앵커 링크 3개 이상(히어로 · 보유 디자인 두 곳) — v2.02.30d 지갑 버튼 삭제',
    storeHtml.includes('id="storeInventoryJump" href="#inventory"') && jumpLinks >= 3 &&
    (storeHtml.match(/class="beagu-store-section-jump" href="#inventory"/g) || []).length >= 2 &&
    storeHtml.includes('🎒 내 인벤토리</a>') && !storeHtml.includes('내 인벤토리 <kbd>'));
  check('store JS: 보유 아이템 분류 — 회원증 디자인(kind member_card_design / card_*) · 볼리 스킨(kind bolly_skin / bolly_*)',
    storeJs.includes("const INVENTORY_CARD_KIND = 'member_card_design';") &&
    storeJs.includes("const INVENTORY_BOLLY_KIND = 'bolly_skin';") &&
    storeJs.includes('return item.kind === INVENTORY_CARD_KIND || /^card_/.test(String(item.item_id || \'\'));') &&
    storeJs.includes('return item.kind === INVENTORY_BOLLY_KIND || /^bolly_/.test(String(item.item_id || \'\'));') &&
    storeJs.includes('x.owned === true'));
  check('store JS: 바로 적용 — 회원증 store_equip / 볼리 store_equip_bolly · 적용 중 배지 · 보유 중 배지',
    storeJs.includes("btn.dataset.inventoryAction = equipped ? 'equipped' : (isBolly ? 'equip-bolly' : 'equip-card');") &&
    storeJs.includes("if (act === 'equip-card') void equip(itemId);") &&
    storeJs.includes("if (act === 'equip-bolly') void equipBolly(itemId);") &&
    storeJs.includes("api('store_equip', { item_id: itemId })") &&
    storeJs.includes("api('store_equip_bolly', { item_id: itemId === 'bolly_base' ? null : itemId })") &&
    storeJs.includes("el('span', 'beagu-store-badge equipped', '적용 중')") &&
    storeJs.includes("el('span', 'beagu-store-badge owned', '보유 중')") &&
    storeJs.includes("article.dataset.equipped = String(equipped);"));
  check('store JS: 비회원 로그인 안내 · 보유 수 요약 · 기본 볼리 포함 · 빈 목록 안내',
    storeJs.includes("inventoryGuest.hidden = token;") &&
    storeJs.includes("inventoryCount.textContent = '보유 회원증 디자인 ' + fmt(cards.length) + '개 · 보유 볼리 스킨 ' + fmt(Math.max(0, bolly.length - 1)) + '개';") &&
    storeJs.includes("const INVENTORY_BASE_BOLLY = { item_id: 'bolly_base'") &&
    storeJs.includes("inventoryEmpty.hidden = cards.length > 0 || bolly.length > 1 || compareSlotUnlocks() > 0 || questionTicketCount() > 0 || ownedDecoIds().length > 0;"));
  check('store JS: 단축키 I — 입력창 포커스 중 아닐 때만 · 수정키·조합·dialog 열림 무시 → 스크롤·포커스',
    storeJs.includes('function focusInventory()') && storeJs.includes('function isTypingTarget(target)') &&
    storeJs.includes("if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;") &&
    storeJs.includes("if (event.key !== 'i' && event.key !== 'I') return;") &&
    storeJs.includes('if (isTypingTarget(event.target) || isTypingTarget(document.activeElement)) return;') &&
    storeJs.includes("if (document.querySelector('dialog[open]')) return;") &&
    storeJs.includes('inventorySection.scrollIntoView({ behavior: reduce ? \'auto\' : \'smooth\', block: \'start\' });') &&
    storeJs.includes('inventorySection.focus({ preventScroll: true });') &&
    storeJs.includes("if (location.hash === '#inventory') setTimeout(focusInventory, 80);") &&
    storeJs.includes("window.addEventListener('hashchange', () => { if (location.hash === '#inventory') focusInventory(); });"));
  check('store JS: 타자 입력 대상 판별(INPUT·TEXTAREA·SELECT·contenteditable)',
    storeJs.includes("if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;") &&
    storeJs.includes('if (target.isContentEditable) return true;') &&
    storeJs.includes("target.closest('input,textarea,select,[contenteditable=\"true\"],[contenteditable=\"\"]')"));
  check('store JS: load·busy 전환에서 인벤토리 재렌더 · 피드백 인벤토리에도 표시',
    (storeJs.match(/renderInventory\(\)/g) || []).length >= 8 &&
    storeJs.includes('if (inventoryFeedback) {') && storeJs.includes('inventoryFeedback.textContent = text || \'\';'));
  check('store CSS: 인벤토리 타일·그리드·적용 중 강조·앵커 스크롤 여백 · 점프 링크',
    storeCss.includes('.beagu-store-inventory-item{') && storeCss.includes('.beagu-store-inventory-item[data-equipped="true"]{') &&
    storeCss.includes('.beagu-store-inventory-grid{') && storeCss.includes('.beagu-store-inventory-preview{') &&
    storeCss.includes('.beagu-store-anchor{display:block;height:0;scroll-margin-top:84px}') &&
    storeCss.includes('.beagu-store-inventory{scroll-margin-top:84px;outline:none}') &&
    storeCss.includes('.beagu-store-inv-jump{') && storeCss.includes('.beagu-store-section-jump{'));
}

// ── 5. 캐시 키 — 위젯 20261227-v202230a(배치 19차) · 스토어 20261227-v202228q ─────────────────────────────────────────────
{
  const widgetQ = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p')).length;
  const widgetP = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261227-v202228p')).length;
  check('위젯 스크립트 키 202230a (45쪽) · p 잔존 0', widgetQ === 45 && widgetP === 0, { widgetQ, widgetP });
  check('위젯 내 CSS 키 202230a (2곳) · p 잔존 0',
    widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261230-v202238p') &&
    widget.includes("'styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'") &&
    !widget.includes('beagu-bolly-widget-v1.css?v=20261227-v202228p'));
  // v2.02.45(2027-01-01): 스토어 JS·CSS 키만 20270101-storecopy1 로 올렸다(위젯은 v202233b 유지).
  check('store.html: 스토어 JS·CSS 키 v202233c · 위젯 키 v202233b',
    storeHtml.includes('js/beagu-store-v1.js?v=20270101-storecopy1') &&
    storeHtml.includes('styles/beagu-store-v1.css?v=20270101-storecopy1') &&
    storeHtml.includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p') &&
    !storeHtml.includes('beagu-store-v1.js?v=20261227-v202228q') &&
    !storeHtml.includes('beagu-store-v1.css?v=20261227-v202228o'));
  // v2.02.30a 로컬 배치 19차: 위젯 키 20261227-v202230a · 회원증 CSS 키 20261227-v202230a(보상 +N 배지).
  check('store.html: 다른 로더(참여 인증 모달 p · 회원증 CSS v202230a)는 그대로',
    storeHtml.includes('js/beagu-participation-auth-v2.js?v=20261230-v202238p') &&
    storeHtml.includes('styles/beagu-member-card-v1.css?v=20261230-v202238p'));
}

console.log('PASS v202228q local batch 16 (' + passed + ' checks)');
