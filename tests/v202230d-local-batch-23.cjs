/* v2.02.30d 로컬 배치 23차 — Lv.2 전용 게임 「볼리 토스」 (석담님 지시 2026-12-27 23:26 KST)
 *  「4시에 실웹에서 레벨2전용 게임이 메뉴 플레이에 표시되게 해. 다른 게임과 표지 형식을 동일하게」
 * 1) 플레이 메뉴(games.html) «지금 플레이» 그리드에 다른 게임과 같은 표지 형식의 새 카드 1장
 *    - playground-card playground-bollytoss · data-game="bollytoss" · data-status="available"
 *    - 장르 스포츠 · 토스 · playground-level level2 「Lv.2 이상」 · 인증 필요 · 제목 「볼리 토스」
 *    - ▶️ PLAY → teacher-bolly-toss.html
 * 2) 독립 게임 페이지 teacher-bolly-toss.html — 엔진(BeaguBollyToss.mount)·CSS 재사용, 헤더·레벨 배지·공통 스크립트는 게임 페이지와 동일
 *    - 바닥 라벨은 채팅창이 아니므로 「바닥」(opts.floorLabel) · 「다시 하기」 · 「플레이로 돌아가기」
 * 3) Lv.2 잠금 js/beagu-game-lv2-gate-v1.js — 서버 verify 결과 level >= 2(provisional 아님)일 때만 게임 마운트 이벤트
 * 4) levels.html 「Lv.2 전용 게임 이용」 문구 유지 · 위젯은 게임 화면에서 띄우지 않음(teacher-bolly-toss 포함)
 * 5) 게임 엔진 opts.floorLabel(기본 「하단 채팅창」 유지) · 캐시 키 20261227-v202230d
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };

const games = read('games.html');
const page = read('teacher-bolly-toss.html');
const gate = read('js/beagu-game-lv2-gate-v1.js');
const engine = read('js/beagu-bolly-toss-v1.js');
const widget = read('js/beagu-bolly-widget-v1.js');
const css = read('styles/beagu-playground-v1.css');
const full = read('js/beagu-bolly-toss-full-v1.js');
const levels = read('levels.html');

// ── 1) games.html 카드 ────────────────────────────────────────────────
const cardMatch = games.match(/<article[^>]*data-game="bollytoss"[\s\S]*?<\/article>/);
check('games.html: 볼리 토스 카드 1장', !!cardMatch && (games.match(/data-game="bollytoss"/g) || []).length === 1);
const card = cardMatch ? cardMatch[0] : '';
check('카드: 다른 게임과 같은 playground-card 형식 + available', card.startsWith('<article class="playground-card playground-bollytoss" data-game="bollytoss" data-status="available" data-required-level="2">'));
check('카드: 표지 구성(art → content → tags → h3 → p → actions)', /^<article[^>]*><div class="playground-art" aria-hidden="true"(?: data-bolly-art="idle")?>[^<]*<\/div><div class="playground-content"><div class="playground-tags">/.test(card) && /<\/div><h3>볼리 토스<\/h3><p>[^<]+<\/p><div class="playground-actions">/.test(card) && card.endsWith('</div></div></article>'));
check('카드: 장르 「스포츠 · 토스」', card.includes('<span class="playground-genre">스포츠 · 토스</span>'));
check('카드: Lv.2 배지(playground-level level2 「Lv.2 이상」) + 인증 필요', card.includes('<span class="playground-level level2">Lv.2 이상</span><span>인증 필요</span>'));
check('카드: 설명 문구', card.includes('<p>떨어지는 볼리를 쳐서 계속 띄워요. 볼리를 누르면 토스!</p>'));
check('카드: ▶️ PLAY → teacher-bolly-toss.html', card.includes('<a class="playground-primary" aria-label="볼리 토스 시작하기 (Lv.2 인증 필요)" href="teacher-bolly-toss.html">▶️ PLAY</a>'));
check('카드: 지금 플레이 그리드 안(준비 중 섹션 밖), 생존 게임 다음', games.indexOf('data-game="survival"') < games.indexOf('data-game="bollytoss"') && games.indexOf('data-game="bollytoss"') < games.indexOf('id="upcoming-title"'));
check('카드: 표지 형식 비교 — survival 카드와 같은 구조(장르·배지·제목·설명·버튼만 다름)', (() => {
  const surv = (games.match(/<article[^>]*data-game="survival"[\s\S]*?<\/article>/) || [''])[0];
  const skeleton = s => s
    .replace(/^<article[^>]*>/, '<article>')
    .replace(/playground-card playground-(?:run|bollytoss)/, 'playground-card playground-X')
    .replace(/<div class="playground-art"[^>]*>[^<]*<\/div>/, 'ART')
    .replace(/<div class="playground-tags">[\s\S]*?<\/div>/, 'TAGS')
    .replace(/<h3>[^<]*<\/h3><p>[^<]*<\/p>/, 'TEXT')
    .replace(/<div class="playground-actions">[\s\S]*?<\/div>/, 'ACTIONS');
  return surv && skeleton(surv) === skeleton(card);
})());
check('CSS: level2 배지 스타일 존재 · 볼리 토스 PLAY 2칸(PLAY + 명예의 전당)', css.includes('.level2{background:#f0e8ff;color:#6339a6}') && css.includes('.playground-bollytoss .playground-actions{grid-template-columns:repeat(2,minmax(0,1fr))}'));
check('games.html: playground css 캐시 키 갱신 20261228-v202232(배치 30차)', games.includes('styles/beagu-playground-v1.css?v=20261228-v202232') && !games.includes('beagu-playground-v1.css?v=1290708'));
check('levels.html: 「Lv.2 전용 게임 이용」 문구 그대로', levels.includes('<li>Lv.2 전용 게임 이용</li>'));

// ── 2) teacher-bolly-toss.html 페이지 ────────────────────────────────
check('페이지 존재 · 문법 기본(doctype/html/head/body 닫힘)', fs.existsSync(path.join(ROOT, 'teacher-bolly-toss.html')) && page.startsWith('<!doctype html>\n<html lang="ko" data-beagu-theme="light" data-beagu-theme-preference="light" data-court-layout="arcade">\n<head><meta name="color-scheme" content="only light">') && page.includes('</body>\n</html>'));
check('페이지: 제목·설명', /<title>볼리 토스[^<]*\| 배구지수<\/title>/.test(page) && page.includes('<meta name="description" content="'));
check('페이지: 헤더·주 메뉴 게임 페이지와 동일(aria-current=플레이)', page.includes('<header class="beagu-unified-header">') && page.includes('<nav id="beagu-primary-nav" class="beagu-unified-nav beagu-core-nav" aria-label="주요 메뉴">') && page.includes('<a href="games.html" aria-current="page">플레이</a>'));
check('페이지: 레벨 상태 배지 + 스크립트', page.includes('id="beaguLevelState"') && page.includes('js/beagu-level-state-v1.js?v=20261230-v202238p'));
check('페이지: 공통 스크립트(참여 인증·메뉴·위젯·방문통계·크리스마스)', page.includes('js/beagu-participation-auth-v2.js?v=20261230-v202238p') && page.includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m') && page.includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l') && page.includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p') && page.includes('js/visit-stats.js?v=20261220-owner1') && page.includes('js/beagu-christmas-brand-v1.js?v=20261225-xmas1'));
check('페이지: 토스 CSS·엔진·스킨 로드', page.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && page.includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && page.includes('js/beagu-bolly-skins-v1.js?v=20261230-v202238p'));
check('페이지: Lv.2 안내 블록 — 제목·문구·levels.html 링크', page.includes('id="teacher-bolly-toss-lv2-gate"') && page.includes('Lv.2 인증이 필요합니다') && page.includes('data-lv2-gate-message role="status">Lv.2 인증 후 이용할 수 있습니다.') && /<a class="bolly-toss-levels" href="levels\.html">/.test(page));
check('페이지: 인라인 회원번호 폼(데이터 속성 4종) + 자동완성 끔', ['data-game-lv2-form', 'data-game-lv2-code', 'data-game-lv2-submit', 'data-game-lv2-message', 'type="password"', 'autocomplete="off"'].every(k => page.includes(k)));
const gateBlock = page.slice(page.indexOf('id="teacher-bolly-toss-lv2-gate"'), page.indexOf('<main id="teacher-bolly-toss-protected"'));
check('잠금 블록: 기본 표시(숨김 아님) · protected/main은 hidden', !/<section id="teacher-bolly-toss-lv2-gate"[^>]*hidden/.test(page) && page.includes('<main id="teacher-bolly-toss-protected" class="bolly-toss-shell btf" hidden>') && gateBlock.includes('Lv.2 인증 후 이용할 수 있습니다.'));
check('페이지: 게임 무대 마운트 칸 + 페이지 전체(셸) 스타일', page.includes('id="teacher-bolly-toss-mount" class="bolly-toss-mount btf-mount"') && read('styles/beagu-bolly-toss-full-v1.css').includes('.btf-mount .toss-arena {') && read('styles/beagu-bolly-toss-full-v1.css').includes('height: 100%;'));
check('페이지: 「다시 하기」 버튼 + 「플레이로 돌아가기」 링크', page.includes('id="btfRestart" aria-label="다시 하기"') && page.includes('id="btfAgain"') && /<a class="btf-ico" href="games\.html" aria-label="플레이로 돌아가기">/.test(page) && /<a href="games\.html">← 플레이<\/a>/.test(page));
check('페이지: 다시 하기 = stop 후 새로 mount · 게임 종료는 게임 안에서 처리(자동 재시작 없음)', full.includes('function restartGame() {') && full.includes('      stop();\n      start();') && full.includes('autoRestart: false') && page.includes('href="games.html"'));
check('페이지: 독립 페이지 바닥 이름은 「바닥」·엔진은 풀세트 모듈이 마운트(overlay 아님, 컴팩트 아님)', full.includes("floorLabel: '바닥'") && full.includes("engine.mount(host, {") && full.includes('difficulty,') && !full.includes('overlay: true') && !page.includes('overlay: true') && !full.includes("variant: 'overlay'"));
check('페이지: Lv.2 미만이면 마운트하지 않는다 — 게이트 이벤트 unlocked일 때만 start()', full.includes('window.addEventListener("beagu:bolly-toss-gate", (event) => {') && full.includes('const unlocked = !!(event && event.detail && event.detail.unlocked);') && full.includes('if (unlocked) {') && full.includes('} else {') && !/^\s*start\(\);\s*$/m.test(page));
check('페이지: 게이트 스크립트 defer 로드', page.includes('<script defer src="js/beagu-game-lv2-gate-v1.js?v=20261227-v202230d"></script>'));
check('페이지: 마크업 기본 짝 — article/section/main/form/script 수 일치', (() => {
  const count = re => (page.match(re) || []).length;
  return count(/<section\b/g) === count(/<\/section>/g) && count(/<main\b/g) === count(/<\/main>/g) && count(/<form\b/g) === count(/<\/form>/g) && count(/<script\b/g) === count(/<\/script>/g) && count(/<div\b/g) === count(/<\/div>/g);
})());

// ── 3) Lv.2 게이트 스크립트 ─────────────────────────────────────────
check('게이트: 두 블록(잠금·보호) 없으면 종료', gate.includes("const game = document.getElementById('teacher-bolly-toss-protected');") && gate.includes("const gate = document.getElementById('teacher-bolly-toss-lv2-gate');") && gate.includes('if (!game || !gate) return;'));
check('게이트: 서버 verify(BeaguVerifyLevelSession · X-Beagu-Session · action verify) 그대로 사용', gate.includes("typeof window.BeaguVerifyLevelSession === 'function'") && gate.includes("'X-Beagu-Session': token") && gate.includes("action: 'verify'") && gate.includes("action: 'login', code"));
check('게이트: level >= 2 이고 provisional !== true 일 때만 연다', gate.includes('Number.isInteger(level) && level >= 2 && result?.provisional !== true') && gate.includes('Number(data.level) < 2 || data.provisional === true'));
check('게이트: 미달·만료·실패 문구', gate.includes("'Lv.2 인증 후 이용할 수 있습니다.'") && gate.includes("'Lv.2 인증이 만료되었습니다. 다시 인증해 주세요.'") && gate.includes("'인증 상태를 확인할 수 없습니다. 연결 상태를 확인해 주세요.'"));
check('게이트: 401/403 → 토큰 제거 + 레벨 상태 변경 이벤트', gate.includes('response.status === 401 || response.status === 403') && gate.includes('localStorage.removeItem(sessionKey)') && gate.includes("window.dispatchEvent(new Event('beagu:level-state-change'));"));
check('게이트: 화면 전환 + 트랙터 이벤트 beagu:bolly-toss-gate', gate.includes('game.hidden = !open;') && gate.includes('gate.hidden = open;') && gate.includes("new CustomEvent('beagu:bolly-toss-gate', { detail: { unlocked: open } })"));
check('게이트: 레벨 변경·인증·로그아웃·뒤로가기 이벤트 구독', ["beagu:level-state-change", "beagu:participation-authenticated", "beagu:participation-logged-out", "beagu:challenge-access-granted", "beagu:challenge-access-revoked", "pageshow", "visibilitychange"].every(k => gate.includes(k)));
check('게이트: 잠금 시 게임을 직접 불러오지 않는다(iframe·mount 없음)', !gate.replace(/\/\*[\s\S]*?\*\//g, '').includes('BeaguBollyToss') && !gate.includes('iframe'));

// ── 4) 위젯 · 엔진 ──────────────────────────────────────────────────
check('위젯: 게임 화면 목록에 teacher-bolly-toss 추가(FAB 미표시)', /\(index\|school-qa\|admin\|admin-updates\|admin-enroll\|games\|teacher-run\|teacher-volleyball-duel\|teacher-volleyball\|teacher-bolly-toss\)\\\.html\$/.test(widget));
check('엔진: opts.floorLabel(기본 「하단 채팅창」 유지)', engine.includes('const floorWord = typeof opts.floorLabel === "string" && opts.floorLabel ? opts.floorLabel : "하단 채팅창";') && engine.includes('floorLabel.textContent = "하단 채팅창";\n    if (opts.floorLabel) floorLabel.textContent = opts.floorLabel;') && engine.includes('+ floorWord +') && engine.includes('if (opts.floorLabel) status.textContent = status.textContent.replace("하단 채팅창", floorWord);'));
check('엔진: 10초 생존 배구공·다시 도전·종료하기 그대로', engine.includes('TOSS_SURVIVE_MS = 10000') && engine.includes('action: "toss_award"') && engine.includes('restartBtn.textContent = "다시 도전"') && engine.includes('endBtn.textContent = "종료하기"'));
check('엔진: 3쪽(index·school-qa·teacher-bolly-toss) 모두 새 키 20261227-v202230d', read('index.html').includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && read('school-qa.html').includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && page.includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && widget.includes("beagu-bolly-toss-v1.js?v=20270101-gamefun1"));

console.log('PASS v202230d local batch 23 — 레벨2 전용 게임 볼리 토스 (' + pass + ' checks, fail ' + fail + ')');
if (fail) process.exit(1);
