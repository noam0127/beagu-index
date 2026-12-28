'use strict';
/*
 * v2.02.31b 로컬 배치 25차 계약 검증 (브라우저·네트워크 없음)
 *  1) 플레이 허브(games.html) 레벨별 자물쇠 잠금
 *     - 카드마다 data-required-level(0/1/2/3) · 자신의 레벨보다 높으면 🔒 비활성
 *     - 잠긴 PLAY: 「🔒 Lv.N 필요」 · aria-disabled="true" · tabindex="-1" · 클릭·키 입력 차단(이동 없음)
 *     - 잠금 안내(레벨 올리는 법 + levels.html 링크) · 표지 흐림 + 🔒 아이콘 · 잠긴 PLAY 흐림
 *     - 레벨 변경 이벤트(beagu:level-state-updated) 때 잠금/해제를 다시 계산
 *  2) Lv.3 전용 「나의 학급일지」 개발 중 비활성 카드 (지금 플레이 목록)
 *     - playground-classdiary · data-game="classdiary" · data-status="coming-soon" · data-required-level="3"
 *     - playground-level level3 「Lv.3 이상」 · 비주얼 노벨 · 교직 시뮬레이션 · 개발 중
 *     - 입장 버튼(button disabled) 「🔒 개발 중 · 입장 불가」 · 링크 없음
 *  3) 캐시 키 20261228-v202231b (playground CSS · 새 잠금 스크립트)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); passed += 1; };

const html = read('games.html');
const css = read('styles/beagu-playground-v1.css');
const lockJs = read('js/beagu-playground-level-lock-v1.js');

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

// ── 1. games.html 카드 계약 ────────────────────────────────────────────────────
{
  check('허브: data-game 5장(활성 3 · 개발/준비 중 2)', (html.match(/data-game=/g) || []).length === 5 && (html.match(/data-status="available"/g) || []).length === 3 && (html.match(/data-status="coming-soon"/g) || []).length === 2);
  const cardOf = (game) => (html.match(new RegExp('<article[^>]*data-game="' + game + '"[\\s\\S]*?</article>')) || [''])[0];
  for (const [game, req, cls, tag] of [['volleyball', 0, 'playground-volley', 'level0'], ['survival', 1, 'playground-run', 'level1'], ['bollytoss', 2, 'playground-bollytoss', 'level2']]) {
    const card = cardOf(game);
    check(`카드 ${game}: data-required-level="${req}" · data-status="available" · ${cls}`, card.includes(`class="playground-card ${cls}" data-game="${game}" data-status="available" data-required-level="${req}"`));
    check(`카드 ${game}: 레벨 배지 playground-level ${tag}`, new RegExp(`class="playground-level ${tag}">Lv\\.${req} 이상</span>`).test(card));
  }
  check('레벨 잠금 스크립트: beagu-level-state-v1.js 다음에 한 번 로드 · 새 캐시 키 20261228-v202231b',
    html.includes('<script defer src="js/beagu-playground-level-lock-v1.js?v=20261228-v202231b"></script>') &&
    html.indexOf('js/beagu-level-state-v1.js') < html.indexOf('js/beagu-playground-level-lock-v1.js') &&
    (html.match(/beagu-playground-level-lock-v1\.js/g) || []).length === 1);
  check('playground CSS 캐시 키 20261228-v202231b(이전 키 없음)', html.includes('styles/beagu-playground-v1.css?v=20261228-v202231b') && !html.includes('beagu-playground-v1.css?v=20261227-v202230d'));
  check('playground CSS: level3 배지 · 학급일지 표지 · 잠금(자물쇠·흐림·안내·비활성 PLAY) 스타일',
    css.includes('.level3{background:#fff2ce;color:#7a5200}') &&
    css.includes('.playground-classdiary .playground-art{background:linear-gradient(145deg,#ffe9ef,#ffd1de)}') &&
    css.includes('.playground-content button.playground-pending{width:100%;min-height:44px;border:0;font-family:inherit;font-size:14px;font-weight:700;cursor:not-allowed}') &&
    css.includes('.playground-card.is-level-locked .playground-art{position:relative;opacity:.62;filter:grayscale(.45)}') &&
    css.includes('.playground-lock-icon{position:absolute;inset:0;display:grid;place-items:center;font-size:46px;line-height:1;filter:none;opacity:.95}') &&
    css.includes('.playground-content .playground-lock-hint{') &&
    css.includes('.playground-actions .playground-primary[aria-disabled="true"]{background:#dfe6ef;color:#5b6b80;cursor:not-allowed}'));
}

// ── 2. 「나의 학급일지」 Lv.3 전용 · 개발 중 비활성 카드 ───────────────────────
{
  const card = (html.match(/<article[^>]*data-game="classdiary"[\s\S]*?<\/article>/) || [''])[0];
  check('학급일지: 지금 플레이 그리드 안(볼리 토스 다음, 준비 중 섹션 전)', card.length > 0 &&
    html.indexOf('data-game="bollytoss"') < html.indexOf('data-game="classdiary"') && html.indexOf('data-game="classdiary"') < html.indexOf('id="upcoming-title"'));
  check('학급일지: 다른 게임과 같은 카드 골격(art → content → tags → h3 → p → 버튼)', card.startsWith('<article class="playground-card playground-classdiary" data-game="classdiary" data-status="coming-soon" data-required-level="3"><div class="playground-art" aria-hidden="true">📓</div><div class="playground-content"><div class="playground-tags">') && card.endsWith('</div></article>'));
  check('학급일지: 장르 「비주얼 노벨 · 교직 시뮬레이션」 · Lv.3 이상(level3) · 개발 중',
    card.includes('<span class="playground-genre">비주얼 노벨 · 교직 시뮬레이션</span>') &&
    card.includes('<span class="playground-level level3">Lv.3 이상</span><span>개발 중</span>'));
  check('학급일지: 제목 「나의 학급일지」 · 설명 문구', card.includes('<h3>나의 학급일지</h3>') &&
    card.includes('<p>학교 현장의 선택과 이야기를 일지에 차곡차곡 기록해 가는 인터랙티브 학급일지입니다.</p>'));
  check('학급일지: 입장 버튼 비활성(disabled · aria-disabled · 🔒 개발 중 · 입장 불가)',
    card.includes('<button type="button" class="playground-pending" disabled aria-disabled="true" aria-label="나의 학급일지 · 개발 중이라 입장할 수 없습니다"><span aria-hidden="true">🔒</span> 개발 중 · 입장 불가</button>'));
  check('학급일지: 링크 없음 · 종료된 학급일지 페이지 연결 없음', !/<a\b|href=|teacher-class-diary/.test(card) && !/teacher-class-diary/.test(html));
  check('학급일지: 옛 게임 키 data-game="diary"·playground-diary 없음', !/data-game="diary"|playground-diary/.test(html));
}

// ── 3. 잠금 스크립트 — 레벨 계산(currentLevel) VM ─────────────────────────────
{
  const src = extractFunction(lockJs, 'currentLevel');
  check('잠금 스크립트: currentLevel 함수 존재', src.length > 0);
  const currentLevel = new Function('indicator', 'return (' + src + ')()');
  const at = (dataset) => currentLevel({ dataset });
  check('currentLevel: 확인 중·확인 불가 → 0(Lv.1 이상 잠금, Lv.0 게임은 그대로)', at({ level: 'checking' }) === 0 && at({ level: 'error' }) === 0 && at({}) === 0);
  check('currentLevel: 비회원(level 0) → 0', at({ level: '0', accountLevel: '0', expLevel: '0' }) === 0);
  check('currentLevel: Lv.1 → 1 · Lv.2 → 2', at({ level: '1', accountLevel: '1', expLevel: '0' }) === 1 && at({ level: '2', accountLevel: '2', expLevel: '0' }) === 2);
  check('currentLevel: expLevel 3 → 3(비표시 accountLevel 2여도 Lv.3) · accountLevel 3 → 3', at({ level: '2', accountLevel: '2', expLevel: '3' }) === 3 && at({ level: '2', accountLevel: '3', expLevel: '3' }) === 3);
  check('currentLevel: 임시(provisional) Lv.2는 Lv.1로 보아 Lv.2 게임을 열지 않는다', at({ level: '2', accountLevel: '2', expLevel: '2', provisional: 'true' }) === 1 && at({ level: '2', accountLevel: '2', expLevel: '2', provisional: 'false' }) === 2);
  check('잠금 스크립트: 상태 이벤트 구독·잠금/해제·안내 문구·levels.html·클릭/보조클릭/키 차단',
    lockJs.includes("window.addEventListener('beagu:level-state-updated', apply);") &&
    lockJs.includes("document.querySelectorAll('.playground-card[data-status=\"available\"][data-required-level]')") &&
    lockJs.includes('if (required > level) lock(card, required);') && lockJs.includes('else unlock(card);') &&
    lockJs.includes("primary.textContent = '🔒 Lv.' + required + ' 필요';") &&
    lockJs.includes("primary.setAttribute('aria-disabled', 'true');") && lockJs.includes("primary.setAttribute('tabindex', '-1');") &&
    lockJs.includes("primary.setAttribute('aria-describedby', hint.id);") &&
    lockJs.includes("link.href = 'levels.html';") && lockJs.includes("link.textContent = '레벨 안내';") &&
    lockJs.includes("for (const type of ['click', 'auxclick'])") && lockJs.includes("event.key !== 'Enter' && event.key !== ' '") &&
    lockJs.includes("closest('.playground-primary[aria-disabled=\"true\"]')"));
  check('잠금 스크립트: href는 지우지 않는다 — beagu-court-tidy-v1110.js의 school_id 부착과 공존', !lockJs.includes("removeAttribute('href')") && lockJs.includes('beagu-court-tidy-v1110.js') && html.includes('js/beagu-court-tidy-v1110.js?v=1110'));
  check('잠금 안내: Lv.1 설문 1스테이지·적립코드 · Lv.2 200 EXP·동료 초대 · Lv.3 400 EXP',
    lockJs.includes('Lv.1은 설문 1스테이지 참여(경험치 100 EXP)나 적립코드 등록으로 열려요.') &&
    lockJs.includes('Lv.2는 경험치 200 EXP를 모으면 열려요. 설문 2~5스테이지 참여·동료 초대·적립코드로 올릴 수 있어요.') &&
    lockJs.includes('Lv.3은 경험치 400 EXP를 모으면 열려요.'));
}

// ── 4. 잠금 스크립트 — 가짜 DOM으로 잠금/해제 동작 ────────────────────────────
{
  const makeId = () => {
    const el = { _text: '', children: [], attrs: {}, dataset: {}, classList: null, parentNode: null, id: '', className: '' };
    const own = new Set();
    el.classList = { add: (...c) => c.forEach((x) => own.add(x)), remove: (...c) => c.forEach((x) => own.delete(x)), contains: (c) => own.has(c) };
    Object.defineProperty(el, 'textContent', {
      get() { return el.children.length ? el.children.map((c) => c.textContent ?? '').join('') : el._text; },
      set(v) { el.children = []; el._text = String(v); }
    });
    Object.defineProperty(el, 'href', { get() { return el.attrs.href ?? ''; }, set(v) { el.attrs.href = String(v); } });
    el.getAttribute = (n) => (Object.prototype.hasOwnProperty.call(el.attrs, n) ? el.attrs[n] : null);
    el.setAttribute = (n, v) => { el.attrs[n] = String(v); if (n === 'id') el.id = String(v); };
    el.removeAttribute = (n) => { delete el.attrs[n]; };
    el.appendChild = (c) => { if (c.parentNode) c.remove(); c.parentNode = el; el.children.push(c); return c; };
    el.insertBefore = (c, ref) => { if (c.parentNode) c.remove(); c.parentNode = el; const i = el.children.indexOf(ref); if (i < 0) el.children.push(c); else el.children.splice(i, 0, c); return c; };
    el.remove = () => { if (!el.parentNode) return; const a = el.parentNode.children, i = a.indexOf(el); if (i >= 0) a.splice(i, 1); el.parentNode = null; };
    const classesOf = (node) => (node.className || '').split(/\s+/).filter(Boolean).concat([...own]);
    const matches = (node, sel) => {
      const m = sel.match(/^([a-z0-9]*)((?:\.[A-Za-z0-9_-]+)*)(?:\[([a-z-]+)="([^"]*)"\])?$/i);
      if (!m) return false;
      if (m[1] && node.tagName.toLowerCase() !== m[1].toLowerCase()) return false;
      if (m[2] && !m[2].slice(1).split('.').every((c) => classesOf(node).includes(c) || node.classList.contains(c))) return false;
      if (m[3] && node.getAttribute(m[3]) !== m[4]) return false;
      return true;
    };
    el.matches = (sel) => matches(el, sel);
    el.querySelectorAll = (sel) => { const out = []; const walk = (n) => { for (const c of n.children || []) { if (c.tagName && matches(c, sel)) out.push(c); walk(c); } }; walk(el); return out; };
    el.querySelector = (sel) => el.querySelectorAll(sel)[0] || null;
    el.closest = (sel) => { let n = el; while (n) { if (n.matches && n.matches(sel)) return n; n = n.parentNode; } return null; };
    return el;
  };
  const mk = (tag) => { const el = makeId(); el.tagName = tag.toUpperCase(); return el; };
  const makeCard = (game, required, title, href) => {
    const card = mk('article');
    card.className = 'playground-card';
    card.dataset = { game, status: 'available', requiredLevel: String(required) };
    const art = mk('div'); art.className = 'playground-art';
    const content = mk('div'); content.className = 'playground-content';
    const h3 = mk('h3'); h3.textContent = title;
    const actions = mk('div'); actions.className = 'playground-actions';
    const primary = mk('a'); primary.className = 'playground-primary'; primary.textContent = '▶️ PLAY';
    primary.setAttribute('href', href); primary.setAttribute('aria-label', title + ' 시작하기');
    actions.appendChild(primary); content.appendChild(h3); content.appendChild(actions);
    card.appendChild(art); card.appendChild(content);
    return { card, art, content, primary, actions };
  };
  const indicator = mk('a');
  indicator.dataset = { level: '0', accountLevel: '0', expLevel: '0', provisional: 'false' };
  const cards = [
    makeCard('volleyball', 0, '선생님배구 1.0', 'teacher-volleyball-duel.html'),
    makeCard('survival', 1, '험난한 교직생활', 'teacher-run.html'),
    makeCard('bollytoss', 2, '볼리 토스', 'teacher-bolly-toss.html'),
  ];
  const docListeners = {};
  const winListeners = {};
  const document = {
    getElementById: (id) => (id === 'beaguLevelState' ? indicator : null),
    querySelectorAll: () => cards.map((c) => c.card),
    createElement: (tag) => mk(tag),
    createTextNode: (t) => ({ textContent: String(t), parentNode: null, remove() {} }),
    addEventListener: (type, fn) => { (docListeners[type] = docListeners[type] || []).push(fn); }
  };
  const window = { addEventListener: (type, fn) => { (winListeners[type] = winListeners[type] || []).push(fn); } };
  vm.runInNewContext(lockJs, { window, document, console });
  const fire = () => (winListeners['beagu:level-state-updated'] || []).forEach((fn) => fn({ detail: {} }));
  const [volley, survival, bolly] = cards;

  // 비회원(Lv.0): 선생님배구만 활성
  check('VM 비회원: 선생님배구는 그대로 ▶️ PLAY · href 유지', volley.primary.textContent === '▶️ PLAY' && volley.primary.getAttribute('href') === 'teacher-volleyball-duel.html' && volley.primary.getAttribute('aria-disabled') === null && !volley.card.dataset.locked);
  check('VM 비회원: 험난한 교직생활 잠김(🔒 Lv.1 필요 · aria-disabled · tabindex -1 · 🔒 아이콘 · 흐림 클래스)',
    survival.card.dataset.locked === 'true' && survival.card.classList.contains('is-level-locked') &&
    survival.primary.textContent === '🔒 Lv.1 필요' && survival.primary.getAttribute('aria-disabled') === 'true' && survival.primary.getAttribute('tabindex') === '-1' &&
    survival.primary.getAttribute('href') === 'teacher-run.html' && survival.art.querySelector('.playground-lock-icon')?.textContent === '🔒');
  const hint1 = survival.content.querySelector('.playground-lock-hint');
  check('VM 비회원: 잠금 안내(Lv.1 · levels.html 링크 · aria-describedby 연결)', !!hint1 &&
    hint1.textContent.includes('Lv.1은 설문 1스테이지 참여(경험치 100 EXP)나 적립코드 등록으로 열려요.') &&
    hint1.querySelector('a')?.getAttribute('href') === 'levels.html' && hint1.querySelector('a')?.textContent === '레벨 안내' &&
    survival.primary.getAttribute('aria-describedby') === hint1.id && hint1.id === 'playgroundLockHint-survival');
  const hint2 = bolly.content.querySelector('.playground-lock-hint');
  check('VM 비회원: 볼리 토스 잠김(🔒 Lv.2 필요 · 안내에 동료 초대·적립코드)', bolly.primary.textContent === '🔒 Lv.2 필요' && !!hint2 && hint2.textContent.includes('Lv.2는 경험치 200 EXP') && hint2.textContent.includes('동료 초대'));
  check('VM 문서 이벤트: click·auxclick·keydown 차단 리스너 등록', (docListeners.click || []).length === 1 && (docListeners.auxclick || []).length === 1 && (docListeners.keydown || []).length === 1);

  // Lv.1: 교직생활 해제 · 볼리 토스는 잠김 유지
  indicator.dataset = { level: '1', accountLevel: '1', expLevel: '0', provisional: 'false' }; fire();
  check('VM Lv.1: 험난한 교직생활 해제(▶️ PLAY·aria 원복·안내·아이콘 제거)',
    !survival.card.dataset.locked && !survival.card.classList.contains('is-level-locked') && survival.primary.textContent === '▶️ PLAY' &&
    survival.primary.getAttribute('aria-disabled') === null && survival.primary.getAttribute('tabindex') === null && survival.primary.getAttribute('aria-describedby') === null &&
    survival.primary.getAttribute('aria-label') === '험난한 교직생활 시작하기' && survival.content.querySelector('.playground-lock-hint') === null && survival.art.querySelector('.playground-lock-icon') === null);
  check('VM Lv.1: 볼리 토스는 잠김 유지', bolly.primary.textContent === '🔒 Lv.2 필요' && bolly.card.dataset.locked === 'true');

  // Lv.2: 모두 활성
  indicator.dataset = { level: '2', accountLevel: '2', expLevel: '2', provisional: 'false' }; fire();
  check('VM Lv.2: 볼리 토스 해제 — 세 게임 모두 ▶️ PLAY', [volley, survival, bolly].every((g) => g.primary.textContent === '▶️ PLAY' && g.primary.getAttribute('aria-disabled') === null && !g.card.dataset.locked && g.content.querySelector('.playground-lock-hint') === null));

  // 임시 Lv.2: 볼리 토스 잠김
  indicator.dataset = { level: '2', accountLevel: '2', expLevel: '2', provisional: 'true' }; fire();
  check('VM 임시 Lv.2: 볼리 토스 다시 잠김(Lv.2 게이트와 동일)', bolly.primary.textContent === '🔒 Lv.2 필요' && bolly.card.dataset.locked === 'true' && survival.primary.textContent === '▶️ PLAY');

  // Lv.3: 모두 활성
  indicator.dataset = { level: '2', accountLevel: '3', expLevel: '3', provisional: 'false' }; fire();
  check('VM Lv.3: 세 게임 모두 활성', [volley, survival, bolly].every((g) => g.primary.textContent === '▶️ PLAY' && g.primary.getAttribute('aria-disabled') === null));

  // 확인 중: Lv.1 이상 잠금 · Lv.0 게임은 활성
  indicator.dataset = { level: 'checking' }; fire();
  check('VM 확인 중: 선생님배구만 활성 · 나머지 잠금', volley.primary.textContent === '▶️ PLAY' && survival.card.dataset.locked === 'true' && bolly.card.dataset.locked === 'true');
}

console.log('PASS v202231b local batch 25 — 게임 레벨 잠금 · 학급일지 개발 중 카드 (' + passed + ' checks)');
