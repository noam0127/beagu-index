'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 스토어 긴 설명문 → 클릭/호버 요약 설명(ⓘ 팝오버) 계약 검증.
 *  · 석담님 지시: 「스토어에 '볼리 캐릭터 스킨이에요. …' 같은 텍스트는 해당 상품을 클릭하거나 커서를 두면
 *    나오는 설명문으로 요약해서 넣어줘」
 *  1) store.html — 긴 상시 안내문(볼리 스킨 · 회원증 Lv.3 한 줄 · 확장 3종 · 인벤토리 · 인벤토리 꾸미기)을
 *     화면에서 걷어내고, 요약 설명은 <template id="..."> 8개로 숨겨 둔다.
 *  2) 카드마다 ⓘ 버튼([data-store-info]) — js/beagu-store-v1.js 가 카드 이름 옆에 만든다(볼리 5 · 회원증 4 ·
 *     비교 칸 · 질문권 · 꾸미기 3). 인벤토리 제목·인벤토리 꾸미기 제목 옆 ⓘ 2개는 store.html 정적 마크업.
 *  3) js/beagu-store-info-v1.js — hover(pointerover) · 키보드 focusin · 클릭/탭(고정) → 요약 팝오버(role=tooltip,
 *     body 끝 fixed) · Esc/바깥 pointerdown/포커스 이탈/스크롤·리사이즈 닫기 · aria-expanded/aria-describedby.
 *  4) styles/beagu-store-v1.css — ⓘ 버튼·팝오버 스타일, 옛 .beagu-store-bolly-hint 규칙 제거.
 *  5) 새 캐시 키 20270101-storecopy1 · 기존 카드·구매·적용·레일 로직 유지.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const KEY = '20270101-storecopy1';

const html = read('store.html');
const htmlCode = html.replace(/<!--[\s\S]*?-->/g, '');
const css = read('styles/beagu-store-v1.css');
const cssCode = stripComments(css);
const storeJs = read('js/beagu-store-v1.js');
const storeCode = stripComments(storeJs);
const infoJs = read('js/beagu-store-info-v1.js');
const infoCode = stripComments(infoJs);

// ── 1. 기본 화면: 긴 상시 안내문 제거 · 요약 설명은 <template> ─────────────────────────────
{
  check('store.html: 옛 긴 안내 <p> 제거 — .beagu-store-bolly-hint 0개 · #storeExtrasHint 없음',
    !html.includes('class="beagu-store-bolly-hint"') && !html.includes('id="storeExtrasHint"'));
  check('store.html: 인벤토리 정적 안내 <p> 제거 — #storeInventorySection 직속 · 꾸미기 그룹 안 hint 없음',
    !html.includes('<p class="beagu-store-inventory-hint">스토어에서 구입한') && !html.includes('<p class="beagu-store-inventory-hint">「모두의 피드」는'));
  check('store.html: 화면에 보이던 옛 긴 문구가 그대로 남아 있지 않다(볼리·확장 3종·인벤토리)',
    !html.includes('볼리 캐릭터 스킨이에요. 표정을 누르면 그 표정으로 미리 볼 수 있고') &&
    !html.includes('비교 칸 확장권은 학교 비교와 지역 비교에 함께(공용) 적용돼요. 피드카드 꾸미기는') &&
    !html.includes('보유한 꾸미기를 고른 뒤 넣고 싶은 학교를 검색해 적용하면, 그 학교 카드가 모두의 피드에서 7일간 은은하게 꾸며져 눈에 띄어요'));
  const tplIds = ['storeBollyHint', 'storeDesignHint', 'storeDesignNeonHint', 'storeCompareSlotHint', 'storeTicketHint', 'storeDecoHint', 'storeInventoryHint', 'storeDecoInventoryHint'];
  check('store.html: 요약 설명 <template> 8개 — ' + tplIds.join(' · '),
    tplIds.every((id) => html.includes('<template id="' + id + '">')) && (html.match(/<template id="store[A-Za-z]+Hint">/g) || []).length === 8);
  const tplBody = (id) => { const m = html.match(new RegExp('<template id="' + id + '">([\\s\\S]*?)</template>')); return m ? m[1] : ''; };
  const bolly = tplBody('storeBollyHint');
  check('storeBollyHint: 3줄 요약 — 표정 미리보기 · 생각 중 노트북 · 위젯 안경 전용/홈 두 번 눌러 교체',
    (bolly.match(/<li>/g) || []).length === 3 &&
    bolly.includes('표정을 누르면 그 표정으로 미리 볼 수 있어요.') &&
    bolly.includes('생각 중(고민·집중)에는 왼쪽 앞 노트북 뒤로 눈이 빼꼼히 내다봐요.') &&
    bolly.includes('안경은 화면 우측 하단 비서 볼리 위젯 전용') &&
    bolly.includes('홈에서 볼리를 두 번 누르면(더블 클릭·더블 터치) 보유 디자인을 골라 바꿔요.') &&
    bolly.includes('class="beagu-store-info-title"') && bolly.includes('class="beagu-store-info-list"'));
  check('storeBollyHint: 옛 문단(175자)보다 짧은 요약(3줄, 150자 미만)',
    bolly.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().length < 150, bolly.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().length);
  const design = tplBody('storeDesignHint');
  const neon = tplBody('storeDesignNeonHint');
  check('storeDesignHint(일반): 구매하면 회원증에 바로 적용 · PNG 색', design.includes('회원증에 바로 적용돼요') && design.includes('회원증 PNG') && !design.includes('Lv.3'));
  check('storeDesignNeonHint(네온 스매시): Lv.3(경험치 400 EXP)부터 구매·적용 + 회원증 바로 적용', neon.includes('네온 스매시') && neon.includes('Lv.3(경험치 400 EXP)부터 구매·적용할 수 있어요') && neon.includes('회원증에 바로 적용돼요'));
  check('storeCompareSlotHint: 학교 비교·지역 비교 공용 + 1칸 80개 · 최대 5칸', tplBody('storeCompareSlotHint').includes('학교 비교와 지역 비교에 함께(공용) 적용돼요') && tplBody('storeCompareSlotHint').includes('최대 5칸'));
  check('storeTicketHint: 보관형 · 사용하기 → 오늘(한국 시간 자정까지) 볼리 질문 한도 +5회', tplBody('storeTicketHint').includes('보관형이에요') && tplBody('storeTicketHint').includes('오늘(한국 시간 자정까지) 볼리 질문 한도가 +5회 늘어나요'));
  check('storeDecoHint: 「모두의 피드」 공개 학교 카드 · 고른 학교 카드를 7일간 은은하게', tplBody('storeDecoHint').includes('「모두의 피드」') && tplBody('storeDecoHint').includes('공개 학교 카드') && tplBody('storeDecoHint').includes('7일간 은은하게 꾸며요'));
  check('storeInventoryHint: 확인·바로 적용 + 입력창 타이핑 중이 아닐 때 <kbd>I</kbd> 키', tplBody('storeInventoryHint').includes('여기에서 확인하고 바로 적용할 수 있어요') && tplBody('storeInventoryHint').includes('<kbd>I</kbd> 키를 눌러도 이곳으로 올 수 있어요'));
  check('storeDecoInventoryHint: 「모두의 피드」 설명 + 학교를 검색해 적용하면 7일간 은은하게', tplBody('storeDecoInventoryHint').includes('「모두의 피드」는 홈 피드·지역 목록·학교 검색에서 모든 선생님에게 함께 보이는 공개 학교 카드예요') && tplBody('storeDecoInventoryHint').includes('7일간 은은하게 꾸며져요'));
}

// ── 2. ⓘ 버튼 — 카드 렌더(store-v1.js) + 인벤토리 정적 마크업 ──────────────────────────────
{
  check('store.html: 인벤토리 제목 옆 ⓘ 버튼(storeInventoryHint) · 꾸미기 제목 옆 ⓘ 버튼(storeDecoInventoryHint)',
    html.includes('<button type="button" class="beagu-store-info-btn" data-store-info="storeInventoryHint" aria-label="인벤토리 설명 보기" aria-expanded="false" aria-controls="storeInfoPop">ⓘ</button>') &&
    html.includes('<button type="button" class="beagu-store-info-btn" data-store-info="storeDecoInventoryHint" aria-label="피드카드 꾸미기 설명 보기" aria-expanded="false" aria-controls="storeInfoPop">ⓘ</button>'));
  check('store.html: 인벤토리 제목 구조 유지 — <h2 id="storeInventoryTitle">🎒 인벤토리</h2> · 제목 줄(.beagu-store-title-row) 안',
    html.includes('<div class="beagu-store-title-row">\n    <h2 id="storeInventoryTitle">🎒 인벤토리</h2>') && html.includes('<h3 class="beagu-store-inventory-group-title" id="storeInventoryDecoTitle">피드카드 꾸미기</h3>'));
  check('store-v1.js: ⓘ 버튼 헬퍼(infoButton · titleWithInfo) — type=button · data-store-info · aria-label/expanded/controls',
    storeCode.includes("const infoButton = (label, templateId) => {") && storeCode.includes("el('button', 'beagu-store-info-btn', 'ⓘ')") && storeCode.includes('btn.type = \'button\';') &&
    storeCode.includes('btn.dataset.storeInfo = templateId;') && storeCode.includes("btn.setAttribute('aria-label', label);") && storeCode.includes("btn.setAttribute('aria-expanded', 'false');") && storeCode.includes("btn.setAttribute('aria-controls', 'storeInfoPop');") &&
    storeCode.includes('const titleWithInfo = (titleEl, label, templateId) => {'));
  check('store-v1.js: 회원증 디자인 카드 — 네온 스매시만 storeDesignNeonHint · 나머지 storeDesignHint',
    storeCode.includes("design.id === NEON_ITEM_ID ? 'storeDesignNeonHint' : 'storeDesignHint'"));
  check('store-v1.js: 볼리 카드 — 이름 줄에 ⓘ(storeBollyHint) · 카드 순서 미리보기·칩·이름줄·태그라인·가격·버튼',
    storeCode.includes("nameRow.append(name, infoButton(skin.name + ' 설명 보기', 'storeBollyHint'));") && storeCode.includes('card.append(preview, chips, nameRow, tagline, price, btn);'));
  check('store-v1.js: 확장 3종 카드 ⓘ — 비교 칸 storeCompareSlotHint · 질문권 storeTicketHint · 꾸미기 storeDecoHint',
    storeCode.includes("'storeCompareSlotHint'") && storeCode.includes("'storeTicketHint'") && storeCode.includes("'storeDecoHint'") &&
    (storeCode.match(/titleWithInfo\(/g) || []).length === 4 && (storeCode.match(/infoButton\(/g) || []).length === 2);
  check('store-v1.js: 기존 카드·구매·적용·인벤토리 로직 유지(render·purchase·equip·renderInventory)',
    ['function renderDesigns()', 'function renderBolly()', 'function renderExtras()', 'function renderInventory()', 'async function purchase(', 'async function equip(', "dataset.storeAction = 'purchase'", "dataset.storeBollyAction"].every((s) => storeCode.includes(s)));
  check('store-v1.js: 구문 유효(vm.Script)', (() => { new vm.Script(storeJs); return true; })());
}

// ── 3. 팝오버 동작(js/beagu-store-info-v1.js) ────────────────────────────────────────────────
{
  check('info JS 구문 유효(vm.Script)', (() => { new vm.Script(infoJs); return true; })());
  check('info JS: 이벤트 위임 — 카드 재렌더 뒤에도 ⓘ([data-store-info]) 동작 · 문서에만 리스너',
    infoCode.includes("var BTN_SEL = '[data-store-info]';") && infoCode.includes("doc.addEventListener('pointerover'") && infoCode.includes("doc.addEventListener('pointerout'") && infoCode.includes("doc.addEventListener('focusin'") && infoCode.includes("doc.addEventListener('focusout'") && infoCode.includes("doc.addEventListener('click'") && infoCode.includes("doc.addEventListener('pointerdown'") && infoCode.includes("doc.addEventListener('keydown'"));
  check('info JS: 호버(데스크탑)는 pointerType=touch 무시 · relatedTarget 으로 버튼 내부 이동 무시',
    infoCode.includes("if (event.pointerType === 'touch') return;") && infoCode.includes('event.relatedTarget && btn.contains(event.relatedTarget)'));
  check('info JS: 템플릿(<template id="...">) 내용을 팝오버로 복사 · body 끝 fixed 팝오버(#storeInfoPop, role=tooltip)',
    infoCode.includes("return node && node.tagName === 'TEMPLATE' ? node : null;") && infoCode.includes('pop.replaceChildren(tpl.content.cloneNode(true));') &&
    infoCode.includes("pop.id = POP_ID;") && infoCode.includes("pop.setAttribute('role', 'tooltip');") && infoCode.includes('doc.body.appendChild(pop);'));
  check('info JS: 위치 — 버튼 오른쪽 정렬 · 위쪽 우선(카드 아래 구매 버튼을 가리지 않음) · 화면 안 클램프',
    infoCode.includes('var left = rect.right - box.width;') && infoCode.includes('var top = rect.top - box.height - gap;') && infoCode.includes('if (top < pad) top = rect.bottom + gap;') && infoCode.includes('Math.max(pad, vw - pad - box.width)'));
  check('info JS: 접근성 — aria-expanded=true/false · 열 때 aria-describedby=storeInfoPop · 닫을 때 제거',
    infoCode.includes("btn.setAttribute('aria-expanded', 'true');") && infoCode.includes("btn.setAttribute('aria-describedby', POP_ID);") && infoCode.includes("btn.setAttribute('aria-expanded', 'false');") && infoCode.includes("btn.removeAttribute('aria-describedby');"));
  check('info JS: 닫기 — Esc(포커스 ⓘ 로 복귀) · 바깥 pointerdown(캡처) · 바깥 click · 포커스 이탈 · 스크롤(150ms 유예) · 리사이즈 · pagehide',
    infoCode.includes("if (event.key !== 'Escape' && event.key !== 'Esc') return;") && infoCode.includes('btn.focus({ preventScroll: true })') &&
    infoCode.includes("}, true);") && infoCode.includes("doc.addEventListener('click'") && infoCode.includes("doc.addEventListener('focusout'") &&
    infoCode.includes("root.addEventListener('scroll'") && infoCode.includes('Date.now() - shownAt < 150') && infoCode.includes("root.addEventListener('resize'") && infoCode.includes("root.addEventListener('pagehide'"));
  check('info JS: 클릭/탭 고정 토글 · 마우스 호버 해제는 140ms 유예 뒤 닫힘 · 고정 중엔 유지',
    infoCode.includes('if (currentBtn === btn && pinned) { close(); return; }') && infoCode.includes('show(btn, true);') && infoCode.includes('hideSoon(140);') && infoCode.includes('if (!pinned) close();'));
  check('info JS: 전역 노출 BeaguStoreInfo(close/current/isPinned) · innerHTML 미사용',
    infoCode.includes('root.BeaguStoreInfo = Object.freeze({') && !infoCode.includes('innerHTML'));
}

// ── 4. CSS ──────────────────────────────────────────────────────────────────────────────────
{
  check('CSS: 옛 .beagu-store-bolly-hint 규칙 제거', !cssCode.includes('.beagu-store-bolly-hint'));
  check('CSS: ⓘ 버튼(.beagu-store-info-btn) 24px 원형 · hover · focus-visible · aria-expanded=true 강조',
    cssCode.includes('.beagu-store-info-btn {') && cssCode.includes('.beagu-store-info-btn:hover') && cssCode.includes('.beagu-store-info-btn:focus-visible') && cssCode.includes('.beagu-store-info-btn[aria-expanded="true"]'));
  check('CSS: 팝오버(.beagu-store-info-pop) — position:fixed · z-index 1100 · 폭 min(320px, 100vw-20px) · [hidden] display:none',
    cssCode.includes('.beagu-store-info-pop { position: fixed; z-index: 1100;') && cssCode.includes('width: min(320px, calc(100vw - 20px));') && cssCode.includes('.beagu-store-info-pop[hidden] { display: none !important; }'));
  check('CSS: 팝오버 제목·목록 · kbd 스타일 · forced-colors 대응',
    cssCode.includes('.beagu-store-info-title {') && cssCode.includes('.beagu-store-info-list {') && cssCode.includes('.beagu-store-inventory-hint kbd,.beagu-store-info-pop kbd{') && cssCode.includes('@media (forced-colors: active) { .beagu-store-info-pop'));
  check('CSS: 이름 줄 정렬(.beagu-store-name-wrap · .beagu-store-bolly-name-row) · 제목 줄(.beagu-store-title-row)',
    cssCode.includes('.beagu-store-name-wrap { display: inline-flex; align-items: center; gap: 6px;') && cssCode.includes('.beagu-store-bolly-name-row { display: flex; align-items: center; gap: 6px;') && cssCode.includes('.beagu-store-title-row { display: flex; align-items: center; gap: 6px;'));
}

// ── 5. 캐시 키 · 로더 ───────────────────────────────────────────────────────────────────────
{
  check('store.html: 새 캐시 키 ' + KEY + ' — 스토어 CSS·JS·설명 팝오버 JS',
    html.includes('styles/beagu-store-v1.css?v=' + KEY) && html.includes('js/beagu-store-v1.js?v=' + KEY) && html.includes('js/beagu-store-info-v1.js?v=' + KEY));
  check('store.html: 설명 팝오버 스크립트는 defer · store-v1 뒤 · 인라인 스크립트 없음',
    html.includes('<script defer src="js/beagu-store-info-v1.js?v=' + KEY + '"></script>') &&
    html.indexOf('js/beagu-store-v1.js?v=' + KEY) < html.indexOf('js/beagu-store-info-v1.js?v=' + KEY) &&
    (html.match(/<script\b[^>]*>/g) || []).every((t) => /\bsrc=/.test(t)));
  check('store.html: 옛 스토어 키 잔존 없음(20261231-store-rail1 CSS · 20261230-v202238p 스토어 JS) · 레일·카탈로그 키는 그대로',
    !html.includes('beagu-store-v1.css?v=20261231-store-rail1') && !html.includes('js/beagu-store-v1.js?v=20261230-v202238p') &&
    html.includes('js/beagu-store-rail-v1.js?v=20261231-store-rail1') && html.includes('js/beagu-store-catalog-v1.js?v=20261228-v202233b'));
}

console.log(`PASS v20270101 store copy contract (${passed} checks)`);
