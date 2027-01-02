'use strict';
/*
 * v2.02.44 로컬 후보(2027-01-01) — 석담님 실폰(안드로이드 390px) UI 지시 3건 정적 계약.
 *   A. 떠도는 배구공(체류 배구공) 모바일 터치 잡기 — 누르는 순간(pointerdown)에 잡기 · 페이지 클릭 삼킴 · z-index 1900 · 바닥 여백 · 🧺·남은 공 안내
 *   B. 볼리 말풍선·패널이 페이지 버튼·카드 뒤로 가리지 않음 — 위젯 z-index 2000(페이지 881~1100 위 · 모달 2100+ 아래)
 *   C. 첫 방문 둘러보기 — 실제 메뉴를 눌러 열어 메뉴 항목을 스포트라이트+화살표로 짚기 · 중지 안내 · 390px 한 줄 버튼 · 첫 접속에만
 * 브라우저 실측은 tests/v20270101-tourfix-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); assert.ok(cond, name); }
  passed += 1;
};

const TOUR_KEY = '20270102-menu2';
const DWELL_KEY = '20270103-dwell5';
const WIDGET_KEY = '20270102-menu2';
const SKINS_KEY = '20261231-v202243';

const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const tourTag = '<script defer src="js/beagu-first-visit-tour-v1.js?v=' + TOUR_KEY + '"></script>';
const tourCssTag = '<link rel="stylesheet" href="styles/beagu-first-visit-tour-v1.css?v=' + TOUR_KEY + '">';
const dwellTag = '<script defer src="js/beagu-dwell-ball-v1.js?v=' + DWELL_KEY + '"></script>';
const widgetTag = 'js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY;
const withTour = htmlFiles.filter((f) => read(f).includes(tourTag));
const withDwell = htmlFiles.filter((f) => read(f).includes(dwellTag));
const withWidget = htmlFiles.filter((f) => read(f).includes(widgetTag));

const tourJs = read('js/beagu-first-visit-tour-v1.js');
const tourCss = read('styles/beagu-first-visit-tour-v1.css');
const pocketCss = read('styles/beagu-pocket-court-v2.css');
const dwellJs = read('js/beagu-dwell-ball-v1.js');
const widgetJs = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const memberCss = read('styles/beagu-member-card-v1.css');

// ── 0. 캐시 키 ───────────────────────────────────────────────────────────────
{
  check('둘러보기 JS·CSS 새 키 ' + TOUR_KEY + ' — 48쪽 모두 정확히 1번', withTour.length === 48 && withTour.every((f) => read(f).split(tourTag).length === 2 && read(f).includes(tourCssTag)));
  check('옛 둘러보기 키(20261231-tour1) 잔존 0', !htmlFiles.some((f) => read(f).includes('20261231-tour1')));
  check('체류 배구공 새 키 ' + DWELL_KEY + ' — 48쪽, 둘러보기 태그 바로 뒤', withDwell.length === 48 && withDwell.every((f) => read(f).split(dwellTag).length === 2 && read(f).includes(tourTag + '\n' + dwellTag)));
  check('옛 체류 배구공 키(20261231-v202242d) 잔존 0', !htmlFiles.some((f) => read(f).includes('20261231-v202242d')));
  check('볼리 위젯 JS 새 키 ' + WIDGET_KEY + ' — 46쪽', withWidget.length === 46 && !htmlFiles.some((f) => read(f).includes('beagu-bolly-widget-v1.js?v=20261231-v202243')));
  check('위젯 JS 안의 CSS 로더 키도 ' + WIDGET_KEY + ' (2곳)', widgetJs.includes("/styles/beagu-bolly-widget-v1.css?v=" + WIDGET_KEY) && widgetJs.includes("'styles/beagu-bolly-widget-v1.css?v=" + WIDGET_KEY + "'"));
  check('스킨 JS 키는 그대로(파일 변경 없음) ' + SKINS_KEY, htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-skins-v1.js?v=' + SKINS_KEY)).length >= 3 && widgetJs.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + SKINS_KEY + "';"));
}

// ── B. 볼리 말풍선·패널이 페이지 콘텐츠 위에 ───────────────────────────────────
{
  const m = widgetCss.match(/\.beagu-bw-root\{[^}]*z-index:(\d+)/);
  check('위젯 루트 z-index 2000', !!m && Number(m[1]) === 2000, m && m[1]);
  check('옛 위젯 z-index 880 없음', !/\.beagu-bw-root\{[^}]*z-index:880\b/.test(widgetCss));
  const z = m ? Number(m[1]) : 0;
  const memberZ = Number((memberCss.match(/\.beagu-mc-primary-actions\{[^}]*z-index:(\d+)/) || [])[1] || 0);
  check('회원증 버튼(z ' + memberZ + ')·레벨 배지(900)·참여 바(1000)·피드 툴팁(1100) < 위젯 z ' + z, memberZ === 881 && z > 1100);
  check('모달류(챌린지 회원 인증 2100 · 레벨업 5000 · 참여 인증 6000) > 위젯 z', z < 2100 && z < 5000 && z < 6000);
  check('위젯 CSS 첫머리 주석에 새 계층 설명', widgetCss.includes('z-index 2000') && widgetCss.includes('v2.02.44'));
  check('말풍선·패널·HUD 는 모두 위젯 루트 안(같은 stacking context)', widgetJs.includes("root.className = 'beagu-bw-root';") && widgetCss.includes('.beagu-bw-bubble{') && widgetCss.includes('.beagu-bw-panel{') && widgetCss.includes('.beagu-bw-hud{'));
}

// ── A. 체류 배구공 모바일 터치 ────────────────────────────────────────────────
{
  check('누르는 순간 잡기: PointerEvent 있으면 pointerdown, 없으면 touchstart·mousedown', dwellJs.includes("if (typeof window.PointerEvent !== 'undefined') btn.addEventListener('pointerdown', onPress);") && dwellJs.includes("btn.addEventListener('touchstart', onPress, { passive: false }); btn.addEventListener('mousedown', onPress);"));
  check('키보드 활성화용 click 리스너는 그대로', dwellJs.includes("btn.addEventListener('click', onCatch);"));
  check('pointerdown·터치로 잡았을 때만 click 삼킴 가드 무장(ev.type !== click)', dwellJs.includes("if (ev && ev.type && ev.type !== 'click') armClickGuard();"));
  check('click 가드: 문서 캡처에서 preventDefault·stopPropagation·stopImmediatePropagation + pointerup/touchend 뒤 350ms', dwellJs.includes("document.addEventListener('click', onDocClickCapture, true);") && dwellJs.includes("window.addEventListener('pointerup', extend, { once: true, capture: true });") && dwellJs.includes("window.addEventListener('touchend', extend, { once: true, capture: true });") && dwellJs.includes('clickGuardUntil = now() + 350;') && dwellJs.includes('ev.stopImmediatePropagation()'));
  check('마우스 오른쪽·기타 버튼은 무시(왼쪽 버튼·터치만)', dwellJs.includes("if (ev && ev.type === 'mousedown' && ev.button !== 0) return;") && dwellJs.includes("if (ev && typeof ev.button === 'number' && ev.pointerType !== 'touch' && ev.button !== 0) return;"));
  check('z-index 1900: 페이지 콘텐츠(881~1100) 위 · 위젯 2000 아래 · 모달 2100+ 아래', dwellJs.includes('z-index:1900;pointer-events:auto;touch-action:none;') && dwellJs.includes('z-index:1900;max-width:min(430px') && dwellJs.includes('.beagu-db-pop{position:fixed;z-index:1900;') && dwellJs.includes('.beagu-db-spark{position:fixed;z-index:1899;') && !dwellJs.includes('z-index:870') && !dwellJs.includes('z-index:2147483000'));
  check('44×44 배구공 버튼·aria-label 유지', dwellJs.includes('const BALL = 44;') && dwellJs.includes("btn.setAttribute('aria-label', '배구공 잡기')"));
  check('휴대폰 바닥은 30px 여백(브라우저·제스처 바), 데스크탑은 10px', dwellJs.includes('top: vh - (vw < 600 ? 30 : 10), bottom: vh, floor: true') && dwellJs.includes("hasWidgetFab() ? 96 : 8"));
  check('잡힘 피드백: 위젯 🧺 바구니 연출 announceGain({balls:1, exp:0}) + 토스트 「배구공 획득!」 한 줄(#69323)', dwellJs.includes("window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 })") && dwellJs.includes("showToast('배구공 획득!', { holdMs: 3000 })") && !dwellJs.includes('오늘 남은 공') && dwellJs.includes('d.daily_limit'));
  check('기존 적립 규칙·주기 변경 없음(클라이언트)', dwellJs.includes('const FIRST_MS_DEFAULT = 90 * 1000;') && dwellJs.includes('const EVERY_MS_DEFAULT = 300 * 1000;') && dwellJs.includes('const RIDE_MS = 26000;') && dwellJs.includes('const ROLL_SPEED = 165;') && dwellJs.includes("action: 'stay_ball_award', round_id: roundId"));
  const sql = read('supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql');
  check('서버 정책 그대로: 하루 12 · 최소 270초 · STAY_CATCH · EXP 0', sql.includes("('stay_ball_daily_limit', 12,") && sql.includes("('stay_ball_min_interval_seconds', 270,") && sql.includes("'STAY_CATCH', 1, 'stay'") && sql.includes("'exp', 0,"));
  check('새 마이그레이션·운영 DB 변경 없음', !fs.readdirSync(path.join(root, 'supabase/migrations')).some((f) => /dwell_stay|stay_ball.*2027/.test(f)));
  check('reduced-motion 정지 공(.is-still)·모달 열면 접기 유지', dwellJs.includes("btn.classList.add('is-still');") && dwellJs.includes("document.querySelector('dialog[open]')"));
}

// ── C. 첫 방문 둘러보기 ────────────────────────────────────────────────────────
{
  check('레이어는 top layer <dialog> (모바일 메뉴 서랍 위로 올라간다)', tourJs.includes("var layer=document.createElement('dialog');layer.className='beagu-tour-layer';") && tourJs.includes('layer.showModal()') && tourCss.includes('.beagu-tour-layer::backdrop{background:transparent}'));
  check('모바일: 실제 「☰ 메뉴」 버튼(pocket toggle)을 눌러 서랍을 연 뒤 레이어를 다시 top layer 로', tourJs.includes("function openPocket(){") && tourJs.includes('try{t.click();}') && tourJs.includes("if(layer.open)layer.close();") && tourJs.includes('if(!openPocket())') && tourJs.includes('layer.showModal();'));
  check('열린 모바일 메뉴 안에서 대상 찾기',tourJs.includes('#beaguPocketDrawer[open] [data-school-menu]'));
  check('주소가 같은 브랜드 대신 경로 키 사용',tourJs.includes("nav.querySelector('[data-school-route="));
  check('일반 페이지 사이드바',tourJs.includes('#beagu-primary-nav[data-school-menu]'));
  check('볼리 메뉴를 직접 가리키기',tourJs.includes('#bollySideMenu[data-school-menu]')&&!tourJs.includes('findPageElement'));
  check('메뉴 안에서만 스크롤',tourJs.includes('scroll.scrollTop+=')&&!tourJs.includes('scrollIntoView('));
  check('스포트라이트 + 화살표(카드에서 대상을 향해 회전)', tourJs.includes("var arrow=document.createElement('div');arrow.className='beagu-tour-arrow';") && tourJs.includes('function placeArrow(r,cr)') && tourJs.includes("arrow.style.transform='rotate('+rot+'deg)'") && tourJs.includes('placeArrow(r,{l:cl') && tourCss.includes('.beagu-tour-arrow{') && tourCss.includes('@keyframes beaguTourArrowPulse'));
  check('메뉴 펼침과 스크롤 복원',tourJs.includes('saved.scroll.scrollTop=saved.top')&&tourJs.includes('closePocket();')&&tourJs.includes('state.openedDrawer&&dlg&&dlg.open'));
  check('안내창 바깥 탭과 Esc 안내',tourJs.includes('안내창 바깥을 누르면 안내가 끝나요')&&tourJs.includes('Esc를 누르거나 안내창 바깥을 클릭하면 끝나요'));
  check('매 단계 중지 안내를 카드 안에 표시(el.stop 를 build·paint)', tourJs.includes("var stop=document.createElement('p');stop.className='beagu-tour-stop';") && tourJs.includes('el.stop.textContent='));
  check('Esc·화면 탭(바깥 클릭)·×·건너뛰기 어느 것이든 즉시 닫고 기억', tourJs.includes("if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish('escape');return;}") && tourJs.includes("finish('backdrop')") && tourJs.includes("finish('close')") && tourJs.includes("finish('skip')") && tourJs.includes("remember(reason)"));
  check('첫 접속에만 자동 — localStorage 열쇠 그대로, 저장돼 있으면 자동 안 뜸, 「다시 보기」 수동 유지', tourJs.includes("var KEY='beagu_first_visit_tour_v1';") && tourJs.includes('if(stored())return;') && tourJs.includes("closest('button[data-beagu-tour-open]')") && read('guide.html').includes('data-beagu-tour-open'));
  check('핵심 동선과 전체 메뉴 다시 보기',tourJs.includes("['home','region','compare','chat','ask','stats','report']")&&tourJs.includes("keys.push('guide','more')")&&tourJs.includes('keys.push(...menu.extra)'));
  check('좌표를 재는 동안 서랍 이동 없음',read('styles/beagu-pocket-court-v2.css').includes('html[data-beagu-tour-open] #beaguPocketDrawer .beagu-pocket-panel{animation:none}'));
  check('하단 버튼 한 줄: 그리드 + 버튼 flex:0 0 auto·width:auto·white-space:nowrap (home.html 전역 button{width:100%} 차단)', tourCss.includes('.beagu-tour-foot{display:grid;grid-template-columns:auto minmax(0,1fr) auto;') && /\.beagu-tour-btn\{[^}]*flex:0 0 auto;width:auto;/.test(tourCss) && /\.beagu-tour-btn\{[^}]*white-space:nowrap;word-break:keep-all/.test(tourCss));
  check('대상 위치에 따라 위아래 전환과 동작 줄이기',tourJs.includes('var below=vh-r.bottom>=r.top')&&tourCss.includes('prefers-reduced-motion:reduce'));
  check('안내 멈춤 시 문서 표식 정리(data-beagu-tour-open) 유지', tourJs.includes("document.documentElement.removeAttribute('data-beagu-tour-open')"));
  check('데스크탑 카드는 모바일 배치로 떨어지지 않는다(모바일 판정 = 서랍 + 메뉴 모바일 배치, 대상이 오른쪽이면 왼쪽에)', tourJs.includes("if(!pocketDialog())return false;") && tourJs.includes("window.BeaguMobileLayout||window.matchMedia('(max-width: 768px)')") && tourJs.includes('var left=!side&&state.phase!==') && tourJs.includes("classList.toggle('is-mobile',!side&&!left)"));
  check('서랍 헤더: 브랜드·회원증·닫기 줄지도 늘지도 않음(「배구지수」가 회원증 밑에 깔리던 문제)', pocketCss.includes('.bsm-brand{flex:0 0 auto;') && /:is\([^)]*\) \.bsm-member\{\n flex:0 0 auto;/.test(pocketCss) && pocketCss.includes('.bsm-close{flex:0 0 44px;width:44px;max-width:44px;min-width:44px;'));
}

console.log('PASS: v2.02.44 tourfix contract (' + passed + ' checks)');
