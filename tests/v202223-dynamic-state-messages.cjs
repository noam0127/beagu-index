'use strict';
/*
 * v2.02.23 「때를 아는 코트」 계약 검증 (브라우저·네트워크 없음)
 *  · 공유 노트 26(닷 웹탐험 002) 2항 — 로봇 텍스트 추출에 실제 상태가 아닌 문구가 섞이지 않는다.
 *    - index.html·school-qa.html: 질문 한도 소진 카드·남은 질문 확인 배지 → 정적 HTML은 비워 두고,
 *      실제로 한도가 소진됐을 때(showLimitExceeded)만 스크립트가 문구를 만든다.
 *    - search.html: Lv.1 인증 성공 문구·'미인증' 배지 → 인증이 성립할 때 스크립트가 문구를 만든다.
 *    - 같은 패턴의 search-lv1.html·statistics.html 배지도 비워 두고 공유 레벨 스크립트가 채운다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. 정적 텍스트 추출(스크립트·스타일·svg 제외)에 상태 문구가 없다 ─────────
function staticText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<template[\s\S]*?<\/template>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
{
  for (const file of ['index.html', 'school-qa.html']) {
    const txt = staticText(read(file));
    check(file + ' static text has no limit-exhausted card copy', !txt.includes('오늘 질문 한도를 모두 사용했습니다') && !txt.includes('지역검색으로 가기') && !txt.includes('학교 비교로 가기'));
    check(file + ' static text has no quota-checking badge copy', !txt.includes('오늘 남은 질문 확인 중') && !txt.includes('오늘 남은 AI 질문 확인 중'));
    check(file + ' static text keeps neutral public guidance', txt.includes('JavaScript를 켜야 나타나요') && txt.includes('둘러보기'));
  }
  {
    const s = staticText(read('search.html'));
    check('search.html static text has no auth success message', !s.includes('Lv.1 인증됨') && !s.includes('인증됨 · 검색화면으로 이동 중'));
    check('search.html static text has no 미인증 badge claim', !s.includes('미인증'));
    check('search.html static text keeps neutral auth guidance', s.includes('회원번호는') && s.includes('2026 조사 참여') && s.includes('Lv.0 회원번호는 회원증에서 만들 수 있어요.'));
  }
  {
    const l = staticText(read('search-lv1.html'));
    check('search-lv1.html static text has no 미인증 / Lv.1 인증됨 claim', !l.includes('미인증') && !l.includes('Lv.1 인증됨'));
    const st = staticText(read('statistics.html'));
    check('statistics.html static text has no 미인증 claim', !st.includes('미인증'));
  }
}

// ── 2. 정적 HTML 구조 — 빈 상태 컨테이너 + 접근성 알림 + 중립 안내 ───────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' limit-view is an empty hidden live-status container', html.includes('<div id="limit-view" class="limit-card hidden" role="status" aria-live="polite"></div>'));
  check(file + ' limit-view static markup has no h2/links', !/<div id="limit-view"[^>]*>[^<]/.test(html));
  check(file + ' remaining-badge starts empty', html.includes('<span id="remaining-badge" class="remaining-pill" role="status"></span>'));
  check(file + ' init sets the checking text from script', html.includes('async function init() {\n  const revision = ++sessionRevision;\n  remainingBadge.textContent = "오늘 남은 AI 질문 확인 중…";'));
  check(file + ' clearSession still resets the checking text', html.includes('remainingBadge.textContent = "오늘 남은 AI 질문 확인 중…";\n  authKind = "";'));
  check(file + ' limit card is built by renderLimitCard inside showLimitExceeded', html.includes('function renderLimitCard() {') && html.includes('function showLimitExceeded(data) {') && html.includes('  renderLimitCard();\n  limitReached = true;\n  renderRemaining(data);\n  limitView.classList.remove("hidden");\n}'));
  check(file + ' limit card uses existing styles and accessible live region', html.includes('limitView.dataset.built = "1";') && html.includes('role="status" aria-live="polite"'));
}
{
  const html = read('search.html');
  check('search.html quick-auth badge starts empty', html.includes('<span id="lv1QuickBadge" class="beagu-auth-badge"></span>'));
  check('search.html authenticated block starts empty and hidden', html.includes('<div class="lv1-quick-authenticated" id="lv1QuickAuthenticated" hidden></div>'));
  check('search.html empty badge is not painted', html.includes('.beagu-auth-badge:empty{display:none!important}'));
  const fn = html.slice(html.indexOf('function showAuthenticated(){'), html.indexOf('toggle.addEventListener'));
  check('showAuthenticated creates the success span with role=status', fn.includes("const success=document.createElement('span');") && fn.includes("success.setAttribute('role','status');") && fn.includes("success.textContent='✓ Lv.1 인증됨 · 검색화면으로 이동 중…';"));
  check('showAuthenticated unhides only after building the message', fn.indexOf('authenticated.appendChild(success);') > 0 && fn.indexOf('authenticated.appendChild(success);') < fn.indexOf('authenticated.hidden=false;'));
  check('search.html keeps the server login verification flow', html.includes("action==='login'?{action,code}") && html.includes("localStorage.setItem(key,data.token)") && html.includes("message.textContent='인증에 실패했습니다. 회원번호나 인터넷 연결을 확인해 주세요.';"));
}
{
  const l = read('search-lv1.html');
  check('search-lv1.html login badge starts empty', l.includes('<span class="beagu-auth-badge"></span>'));
  check('search-lv1.html tier pill starts empty', l.includes('<span class="tier-pill beagu-auth-badge"></span>'));
  check('search-lv1.html empty badges are not painted', l.includes('.tier-pill:empty,.beagu-auth-badge:empty { display: none !important; }'));
  const s = read('statistics.html');
  check('statistics.html compare badge starts empty', s.includes('<span id="compareLv1Badge" class="compare-auth-badge beagu-auth-badge"></span>'));
  check('statistics.html empty badge is not painted', s.includes('<style>.beagu-auth-badge:empty{display:none!important}</style>'));
}

// ── 3. 한도 초과 카드는 실제로 한도가 소진됐을 때만 만들어진다 ───────────────
function makeEl(tag) {
  const el = {
    tagName: String(tag || '').toUpperCase(), tag, className: '', href: '', children: [], dataset: {}, _text: '',
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    append(...nodes) { for (const n of nodes) this.children.push(n); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this[k] = v; },
  };
  Object.defineProperty(el, 'textContent', { get() { return this._text + this.children.map((c) => c.textContent || '').join(''); }, set(v) { this._text = String(v); this.children = []; } });
  return el;
}
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  const start = html.indexOf('function renderLimitCard() {');
  const end = html.indexOf('/*\n * 집계 결과 렌더링.');
  assert.ok(start > 0 && end > start, file + ': limit card functions found');
  const src = html.slice(start, end);
  const fresh = makeEl('div'); fresh.classList.add('hidden');
  let composer = null;
  const api2 = new Function('limitView', 'document', 'renderRemaining', 'setComposerEnabled',
    'let limitReached = false;\n' + src + '\nreturn { showLimitExceeded };')(fresh, { createElement: makeEl }, () => {}, (v) => { composer = v; });
  check(file + ' limit card is empty before showLimitExceeded is called', fresh.children.length === 0 && fresh.classList.contains('hidden'));
  api2.showLimitExceeded({ remaining: 0, limit: 5 });
  const [h2, p, actions] = fresh.children;
  check(file + ' showLimitExceeded builds h2 + p + limit-actions', fresh.children.length === 3 && h2.tagName === 'H2' && p.tagName === 'P' && actions.tagName === 'DIV' && actions.className === 'limit-actions');
  check(file + ' limit card heading copy', h2.textContent === '오늘 AI 질문 한도를 모두 사용했습니다');
  check(file + ' limit card note copy', p.textContent.includes('볼리는 무료 웹 서비스의 한계 안에서 운영되어') && p.textContent.includes('AI가 해석해서 답하는 질문의 하루 한도가 있습니다.') && p.textContent.includes('한도는 한국 시간 자정에 초기화됩니다.') && p.textContent.includes('AI 해석이 필요 없는 질문과 배구지수 서비스 안내는 오늘도 계속 물어볼 수 있어요.') && p.textContent.includes('아래 지역검색과 학교 비교에서 공개 자료를 직접 확인할 수도 있습니다.'));
  check(file + ' limit card links use page names and paths', actions.children.length === 2 && actions.children[0].href === 'search.html' && actions.children[0].textContent === '지역검색으로 가기' && actions.children[0].className === '' && actions.children[1].href === 'statistics.html' && actions.children[1].textContent === '학교 비교로 가기' && actions.children[1].className === 'secondary');
  check(file + ' limit card unhides and keeps composer enabled (0회에도 입력창을 잠그지 않는다)', !fresh.classList.contains('hidden') && composer === null);
  api2.showLimitExceeded({ remaining: 0, limit: 5 });
  check(file + ' limit card is not duplicated on repeated calls', fresh.children.length === 3 && fresh.dataset.built === '1');
}

// ── 4. search.html 인라인 빠른 인증 스크립트 실제 실행 ────────────────────────
function runQuickAuth(searchHtml, fetchImpl) {
  const block = searchHtml.split('<script>').slice(1).map((x) => x.split('</script>')[0]).find((x) => x.includes('function showAuthenticated'));
  assert.ok(block, 'quick auth inline script found');
  const elements = {};
  const make = (id) => {
    const el = makeEl('div');
    el.id = id; el.hidden = false; el.disabled = false; el.value = ''; el.type = id === 'lv1QuickCode' ? 'password' : '';
    el.handlers = {};
    el.addEventListener = (t, fn) => { (el.handlers[t] = el.handlers[t] || []).push(fn); };
    el.focus = () => {};
    el.querySelector = () => null;
    return el;
  };
  for (const id of ['lv1QuickForm', 'lv1QuickCode', 'lv1QuickSubmit', 'lv1QuickToggle', 'lv1QuickMessage', 'lv1QuickAuthenticated', 'lv1QuickBadge', 'searchInput']) elements[id] = make(id);
  elements.lv1QuickAuthenticated.hidden = true;
  const store = {};
  let replaced = null;
  const document = { getElementById: (id) => elements[id] || null, createElement: makeEl };
  const window = { dispatchEvent() {}, location: { href: 'https://baeguindex.com/search.html', hash: '', replace(u) { replaced = u; } } };
  const context = {
    document, window, location: window.location, URL, URLSearchParams, Event: class { constructor(t) { this.type = t; } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    SUPABASE_URL: 'https://example.invalid', fetch: fetchImpl, setTimeout,
  };
  vm.runInNewContext(block, context);
  return { elements, store, replaced: () => replaced };
}
async function exerciseQuickAuth() {
  const html = read('search.html');
  // 성공: Lv.1 회원번호 로그인 → 배지·성공 문구를 스크립트가 만든다.
  {
    const r = runQuickAuth(html, async () => ({ ok: true, status: 200, json: async () => ({ level: 1, token: 't'.repeat(32) }) }));
    check('quick-auth: success message is absent before submit', r.elements.lv1QuickAuthenticated.children.length === 0 && r.elements.lv1QuickAuthenticated.hidden === true && r.elements.lv1QuickBadge.textContent === '');
    r.elements.lv1QuickCode.value = '12345678';
    let prevented = false;
    await r.elements.lv1QuickForm.handlers.submit[0]({ preventDefault() { prevented = true; } });
    check('quick-auth: submit is handled without navigation', prevented === true);
    check('quick-auth: verified code is stored and form hidden', r.store['beagu-level-session-v1'] === 't'.repeat(32) && r.elements.lv1QuickForm.hidden === true);
    const span = r.elements.lv1QuickAuthenticated.children[0];
    check('quick-auth: success message is created only now with role=status', r.elements.lv1QuickAuthenticated.hidden === false && r.elements.lv1QuickAuthenticated.children.length === 1 && span.tagName === 'SPAN' && span.role === 'status' && span.textContent === '✓ Lv.1 인증됨 · 검색화면으로 이동 중…');
    check('quick-auth: badge shows 인증됨 and redirects to Lv.1 search', r.elements.lv1QuickBadge.textContent === '인증됨' && r.elements.lv1QuickBadge.classList.contains('is-authenticated') && String(r.replaced()).startsWith('https://baeguindex.com/search-lv1.html?v='));
  }
  // 실패: 인증 실패 문구는 실패했을 때만 생긴다.
  {
    const r = runQuickAuth(html, async () => ({ ok: false, status: 401, json: async () => ({ error: 'invalid' }) }));
    check('quick-auth: no message before failure', r.elements.lv1QuickMessage.textContent === '' && r.elements.lv1QuickAuthenticated.hidden === true);
    r.elements.lv1QuickCode.value = 'wrongcode1';
    await r.elements.lv1QuickForm.handlers.submit[0]({ preventDefault() {} });
    check('quick-auth: failure message appears only after a failed attempt', r.elements.lv1QuickMessage.textContent === '인증에 실패했습니다. 회원번호나 인터넷 연결을 확인해 주세요.' && r.replaced() === null && r.elements.lv1QuickAuthenticated.hidden === true);
    check('quick-auth: badge untouched on failure', r.elements.lv1QuickBadge.textContent === '');
  }
}

// ── 5. 공유 레벨 스크립트가 빈 배지를 실제 상태로 채운다 ─────────────────────
{
  const level = read('js/beagu-level-state-v1.js');
  const begin = level.indexOf('  const syncLevelCards='), end = level.indexOf('  const setState=', begin);
  assert.ok(begin > 0 && end > begin, 'syncLevelCards found');
  const badges = {};
  const makeCard = (badge) => ({ dataset: {}, querySelector: () => badge });
  badges.lv1QuickBadge = makeEl('span'); badges.lv1QuickBadge.classList = { toggle() {} };
  badges.login = makeEl('span'); badges.login.classList = { toggle() {} };
  badges.compareLv1Badge = makeEl('span'); badges.compareLv1Badge.classList = { toggle() {} };
  badges.tierPill = makeEl('span'); badges.tierPill.classList = { toggle() {} };
  const cards = {
    lv1QuickAuth: makeCard(badges.lv1QuickBadge),
    loginPanel: makeCard(badges.login),
    compareLv1AuthPanel: makeCard(badges.compareLv1Badge),
    '.beagu-levelup-status': makeCard(badges.tierPill),
    signed: makeCard(makeEl('span')),
  };
  const document = {
    getElementById: (id) => (id === 'lv1QuickBadge' ? badges.lv1QuickBadge : id === 'compareLv1Badge' ? badges.compareLv1Badge : cards[id] || null),
    querySelector: (sel) => (sel === '.beagu-levelup-status' ? cards['.beagu-levelup-status'] : null),
  };
  const sync = vm.runInNewContext('(()=>{' + level.slice(begin, end) + 'return syncLevelCards})()', { document });
  sync('0', false);
  check('shared level script fills empty badges with 미인증 at tier 0', badges.lv1QuickBadge.textContent === '미인증' && badges.login.textContent === '미인증' && badges.compareLv1Badge.textContent === '미인증' && badges.tierPill.textContent === '미인증');
  sync('1', false);
  check('shared level script fills verified badges at tier 1', badges.lv1QuickBadge.textContent === '✓ Lv1 · 설문 참여 완료' && badges.login.textContent === '✓ Lv1 · 설문 참여 완료' && badges.compareLv1Badge.textContent === '✓ Lv1 · 설문 참여 완료' && badges.tierPill.textContent === '✓ Lv1 · 설문 참여 완료');
  sync('checking', false);
  check('shared level script fills checking text while verifying', badges.lv1QuickBadge.textContent === '확인 중' && badges.compareLv1Badge.textContent === '확인 중');
}

// ── 6. 개인 학교명 노출 금지 ─────────────────────────────────────────────────
for (const file of ['index.html', 'school-qa.html', 'search.html', 'search-lv1.html', 'statistics.html']) {
  check(file + ' has no personal school names', !read(file).includes('명주초') && !read(file).includes('유천초'));
}

(async () => {
  await exerciseQuickAuth();
  console.log('PASS: v2.02.23 dynamic state messages — static text neutral, state messages built by script (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
