'use strict';
/*
 * v2.02.42d 체류 배구공(전 화면 공통) 계약 검증 — 브라우저·네트워크 없음
 *  1) 왜 안 나타났나: 첫 화면(index.html·school-qa.html)에는 볼리 위젯이 마운트되지 않아 옛 체류 배구공이
 *     아예 없었고, 위젯이 있는 46쪽도 페이지를 옮길 때마다 체류 시간이 0으로 돌아가 한 페이지에 10분을
 *     한 번도 쉬지 않고 머물러야만 떴다. → 공개 48쪽 공통 스크립트 js/beagu-dwell-ball-v1.js 로 통합.
 *  2) 누적 체류: sessionStorage 로 페이지 이동 뒤에도 이어지고, 탭이 숨겨지면 멈춘다.
 *  3) 물리·연출: 위에서 중력 낙하 → 바운스 → 상자 윗면 굴러가기(회전) → 모서리에서 떨어지기,
 *     44×44 터치, aria-label, reduced-motion, z-index(위젯 880 아래), 모달 열면 접기.
 *  4) 서버 정책: 기존 stay_ball_award 그대로(하루 12 · 최소 4분 30초 · EXP 0 · STAY_CATCH) — SQL/Edge 변경 없음.
 *  5) 비회원: 연출은 보이고 잡으면 회원증 로그인 안내만.
 *  6) 어뷰징: 공 1개 · 중복 탭 소유권 1탭 · 새로고침 시 지나간 등장 횟수 유지 · round_id 멱등 · 하루 한도 뒤 멈춤.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const KEY = '20270101-dwell4';
const TOUR_KEY = '20270101-tour2';
const WIDGET_KEY = '20270101-bollyfold1';
const SCRIPT = 'js/beagu-dwell-ball-v1.js';
const TAG = '<script defer src="js/beagu-dwell-ball-v1.js?v=' + KEY + '"></script>';
const js = read(SCRIPT);
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html')).sort();
const withTag = htmlFiles.filter((f) => read(f).includes(SCRIPT));
const withTour = htmlFiles.filter((f) => read(f).includes('js/beagu-first-visit-tour-v1.js'));
const withWidget = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js'));

// ── 1. 스크립트 계약 ────────────────────────────────────────────────────────────
{
  check('파일 존재 · IIFE 가드 · iframe 제외', js.includes('window.__beaguDwellBallV1 = true') && js.includes('if (window.self !== window.top) return;'));
  check('기본 체류 기준: 누적 90초 뒤 5분(300초)마다', js.includes('const FIRST_MS_DEFAULT = 90 * 1000;') && js.includes('const EVERY_MS_DEFAULT = 300 * 1000;'));
  check('server 최소 간격 270초보다 긴 주기(too_soon 예방)', /EVERY_MS_DEFAULT = 300 \* 1000;\s*\/\/[^\n]*270/.test(js) || js.includes('서버 최소 간격 270초보다 김'));
  check('주소 파라미터 즉시 재현 훅: dwell_first · dwell_every · dwell_now · dwell_off', js.includes("secParam('dwell_first', FIRST_MS_DEFAULT)") && js.includes("secParam('dwell_every', EVERY_MS_DEFAULT)") && js.includes("params.get('dwell_now') === '1'") && js.includes("params.get('dwell_off') === '1'"));
  check('시험 훅: __beaguDwellBall(spawn·catchBall·remove·addDwell·tick·reset·state) + 옛 이름 호환', js.includes('window.__beaguDwellBall = api') && js.includes('window.__beaguStayBallTest = api') && js.includes('addDwell:') && js.includes('reset:') && js.includes('trigger:'));

  // 누적 체류
  check('sessionStorage 누적 열쇠 + 읽기/쓰기', js.includes("const SESSION_KEY = 'beagu-dwell-ball-v1';") && js.includes('sessionStorage.getItem(SESSION_KEY)') && js.includes('sessionStorage.setItem(SESSION_KEY, JSON.stringify('));
  check('탭 숨김이면 멈춤: visibilitychange + document.hidden + pause/resume', js.includes("document.addEventListener('visibilitychange'") && js.includes('if (document.hidden) { pause(); persist(); }') && js.includes('function pause()') && js.includes('function resume()'));
  check('페이지 이동 이어쓰기: pagehide·beforeunload 저장 + pageshow 재개', js.includes("window.addEventListener('pagehide'") && js.includes("window.addEventListener('beforeunload'") && js.includes("window.addEventListener('pageshow'"));
  check('누적 시간 함수: accum + (since ? now - since)', js.includes('function dwellMs() { return accum + (since ? Math.max(0, Date.now() - since) : 0); }'));

  // 중복 탭·새로고침 방지
  check('중복 탭 소유권: localStorage TAB_KEY · 12초 stale · 4초 heartbeat · 탭 id 는 sessionStorage 로 페이지 이동 유지', js.includes("const TAB_KEY = 'beagu-dwell-ball-tab-v1';") && js.includes('const TAB_STALE_MS = 12000;') && js.includes('now - lastBeat > 4000') && js.includes('function refreshOwner()') && js.includes("sessionStorage.getItem(TAB_ID_KEY)") && js.includes('released: !!released') && js.includes('function canTake(cur, now)'));
  check('새로고침 중복 방지: spawns 를 저장하고 due = FIRST + EVERY * spawns', js.includes('spawns: mem.spawns') && js.includes('const due = FIRST_MS + EVERY_MS * mem.spawns;') && js.includes('mem.spawns += 1;'));
  check('한 번에 배구공 1개(activeBall)', js.includes('if (activeBall) return activeBall.el;') && js.includes('let activeBall = null;'));
  check('round_id 멱등 + crypto.randomUUID + 서버 stay_ball_award 호출', js.includes("action: 'stay_ball_award', round_id: roundId") && js.includes('crypto.randomUUID') && js.includes('/^(?:[a-z0-9-])/') === false);
  check('하루 한도 뒤에는 자동 등장 멈춤(dailyDone, KST 날짜)', js.includes("mem.dailyDone = kstDay();") && js.includes("const doneToday = mem.dailyDone && mem.dailyDone === kstDay();") && js.includes('+ 9 * 3600 * 1000'));

  // 서버 정책 정합(변경 없음)
  check('회원 세션 열쇠 두 가지(beagu-level-session-v1 · beagu-member-login-session-v2, 64hex)', js.includes("localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2')") && js.includes('/^[a-f0-9]{64}$/'));
  check('결과 처리: awarded · daily_limit_reached(하루 12) · too_soon · 401 · 연결 끊김', js.includes('d.awarded === true') && js.includes("d.outcome === 'daily_limit_reached'") && js.includes("d.outcome === 'too_soon'") && js.includes('res.status === 401') && js.includes('연결이 잠시 끊겼어요'));
  check('획득 토스트 한 줄(#69323): 「배구공 획득!」만(경험치·체류·+1·남은 공 없음) · 위젯 HUD 조용히 갱신', js.includes("showToast('배구공 획득!', { holdMs: 3000 })") && !js.includes('경험치 없음') && !js.includes('오늘 남은 공') && !js.includes('체류 배구공 +1') && js.includes('window.BeaguBollyWidget.syncPoints(false)'));
  check('비회원: 연출은 그대로, 잡으면 회원증 로그인 안내(적립 없음)', js.includes("if (!token) return { kind: 'noauth' };") && js.includes("if (r.kind === 'noauth')") && js.includes("회원번호로 로그인하면 배구공을 모을 수 있어요 🏐") && js.includes("link: { href: 'member-card.html', label: '회원증에서 로그인' }"));

  // 물리·시각
  check('SVG 배구공(원 + 패널 곡선) 버튼 44×44 · aria-label', js.includes('const BALL = 44;') && js.includes('<svg viewBox="0 0 48 48"') && js.includes("btn.setAttribute('aria-label', '배구공 잡기')") && js.includes('.beagu-db-ball{position:fixed;left:0;top:0;width:44px;height:44px;'));
  check('중력 낙하: 화면 위(y = -r - 10)에서 GRAVITY 가속', js.includes('const GRAVITY = 2400;') && js.includes('y = -r - 10;') && js.includes('vy += GRAVITY * dt;'));
  check('통통 바운스: 충돌 속도 430 이상이면 반발 0.42 (최대 3회)', js.includes('if (vy > 430 && bounces < 3)') && js.includes('vy = -vy * 0.42;'));
  check('상자(카드) 윗면 착지 → 테두리 굴러가기: 윗면 y = land.top - r · ROLL_SPEED · 회전(rot) ', js.includes('y = land.top - r;') && js.includes('const ROLL_SPEED = 165;') && js.includes('rot += (dx / ROLL_R) * (180 / Math.PI);') && js.includes("phase = 'roll'"));
  check('상자 고르기: 보이는 section/article/card 상자, 화면 안 윗면만, 가장 큰 상자 우선', js.includes("const CARD_SEL = [") && js.includes("'main section', 'main article'") && js.includes("'[class*=\"card\"]'") && js.includes('if (top < minTop || top > vh * 0.72) continue;') && js.includes('let primary = null, best = -1;'));
  check('상자 고르기: 메인 껍데기(MAIN·container/layout/workspace) 제외 · 상단 고정 바 아래(top>=72 모바일)에서만 · 같은 윗면은 카드 우선', js.includes('if (el.tagName === \'MAIN\') continue;') && js.includes('WRAPPER_RE') && js.includes('function fixedHeaderBottom(vw)') && js.includes('vw < 600 ? 72 : 56') && js.includes('if (s.card && !list[dup].card) list[dup] = s;'));
  check('굴러갈 때 화면 밖으로 나가지 않게 제한(rightLimit/leftLimit)', js.includes('const rightLimit = cur.floor ? cur.right - r : Math.min(cur.right - 2, vw - r - 2);') && js.includes('const leftLimit = cur.floor ? cur.left + r : Math.max(cur.left + 2, r + 2);'));
  check('모서리를 지나 아래로 톡 떨어지기 → 아래 상자·바닥에 다시 착지', js.includes("} else if (dir > 0 && x >= rightLimit) {") && js.includes("} else if (dir < 0 && x <= leftLimit) {") && js.includes("x = rightLimit; phase = 'drop'; skip = cur; vx = dir * 150; vy = 40;") && js.includes('const floor = { left: 4, right: vw - (hasWidgetFab() ? 96 : 8)'));
  check('위젯 FAB 자리(오른쪽 아래 96px) 비켜 굴러가기 — 겹침 최소', js.includes('hasWidgetFab() ? 96 : 8'));
  check('잡기: 클릭·터치(click) → 팡/반짝임(burst·popGain) + 토스트', js.includes("btn.addEventListener('click', onCatch);") && js.includes('function burst(cx, cy)') && js.includes('function popGain(cx, cy)') && js.includes("p.textContent = '+1 🏐';") && js.includes('showToast('));
  check('굴러다니는 시간 제한(26초) 뒤 사라짐', js.includes('const RIDE_MS = 26000;') && js.includes('if (elapsed >= RIDE_MS) { leaveBall(state); return; }'));
  check('prefers-reduced-motion: 떨어뜨리지 않고 카드 윗면 고정 등장(.is-still)', js.includes("matchMedia('(prefers-reduced-motion: reduce)')") && js.includes('if (REDUCED) {') && js.includes("btn.classList.add('is-still');") && js.includes("@media (prefers-reduced-motion:reduce)"));
  check('pointer-events: 배구공 버튼만 auto · 토스트/효과 none · z-index 1900(페이지 콘텐츠 위 · 위젯 2000 아래 · 모달 2100+ 아래)', js.includes('pointer-events:auto') && js.includes('pointer-events:none') && js.includes('z-index:1900') && !js.includes('z-index:2147483000'));
  check('모달(dialog[open])이 열리면 배구공을 접는다', js.includes("document.querySelector('dialog[open]')") && js.includes('removeBall(activeBall)'));
  check('옛 위젯 체류 배구공(.beagu-sb-ball) 대체: CSS 숨김 + 추가 즉시 제거(위젯 파일·캐시 키 변경 없음)', js.includes('.beagu-sb-ball{display:none!important}') && js.includes("n.classList.contains('beagu-sb-ball')") && js.includes('n.remove()'));
  check('스타일은 스크립트가 한 번만 주입(style[data-beagu-dwell-ball-css]) · 동적 값은 textContent/createElement', js.includes("st.setAttribute('data-beagu-dwell-ball-css', '1')") && js.includes('st.textContent = CSS_TEXT') && js.includes("document.createTextNode(String(text || ''))"));
  check('네트워크는 beagu-level-api 하나 · eval/쿠키 없음', (js.match(/fetch\(/g) || []).length === 1 && js.includes("const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';") && !/\beval\s*\(|document\.cookie/.test(js));
}

// ── 2. 전 화면 적용 ────────────────────────────────────────────────────────────
{
  check('공개 48쪽(첫 방문 둘러보기와 같은 쪽)에만 정확히 1번 실린다', withTag.length === withTour.length && withTag.length === 48 && withTour.every((f) => withTag.includes(f)));
  check('첫 화면(index.html)과 기본대화(school-qa.html)에 실린다 — 옛 위젯이 없던 쪽', withTag.includes('index.html') && withTag.includes('school-qa.html') && !withWidget.includes('index.html') && !withWidget.includes('school-qa.html'));
  check('관리자·게시·결과·학급일지 쪽은 제외', ['admin.html', 'admin-updates.html', 'admin-enroll.html', 'postit.html', 'result.html', 'school-link.html', 'teacher-class-diary.html'].every((f) => !withTag.includes(f)));
  check('모든 쪽에 캐시 키 ' + KEY + ' 태그가 정확히 1번 · 첫 방문 둘러보기 태그 바로 뒤', withTag.every((f) => { const s = read(f); return s.split(TAG).length === 2 && s.includes('<script defer src="js/beagu-first-visit-tour-v1.js?v=' + TOUR_KEY + '"></script>\n' + TAG); }));
  check('볼리 위젯 스크립트·캐시 키 ' + WIDGET_KEY + ' (v2.02.44 위젯 z-index 수정으로 재키잉)', withWidget.length === 46 && withWidget.every((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY)));
  check('옛 위젯 체류 배구공 코드는 위젯 파일에 남아 있되 새 모듈이 숨기고 걷어 낸다', read('js/beagu-bolly-widget-v1.js').includes("ball.className = 'beagu-sb-ball';") && js.includes('.beagu-sb-ball{display:none!important}'));
}

// ── 3. 서버 정책은 그대로(변경 없음) ───────────────────────────────────────────
{
  const sql = read('supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql');
  check('beagu_stay_ball_award_v1 정책: 하루 12 · 최소 270초 · STAY_CATCH · exp 0', sql.includes("('stay_ball_daily_limit', 12,") && sql.includes("('stay_ball_min_interval_seconds', 270,") && sql.includes("'STAY_CATCH', 1, 'stay'") && sql.includes("'exp', 0,"));
  check('beagu_stay_ball_award_v1 멱등 source_id + too_soon/daily_limit_reached', sql.includes("v_source := 'stay:' || v_member::text || ':' || v_day || ':' || p_round_id;") && sql.includes("'outcome', 'too_soon'") && sql.includes("'outcome', 'daily_limit_reached'"));
  const ps = path.join('/workspace/work/v202228/server/points-system-v1.mjs');
  if (fs.existsSync(ps)) {
    const s = fs.readFileSync(ps, 'utf8');
    check('Edge points-system: stay_ball_award 액션 유지(서버 배포 불요)', s.includes('"stay_ball_award"') && s.includes('admin.rpc("beagu_stay_ball_award_v1"') && s.includes('p_round_id: roundId'));
  }
  check('새 마이그레이션 파일을 만들지 않았다(운영 DB 변경 없음)', !fs.readdirSync(path.join(root, 'supabase/migrations')).some((f) => /dwell|stay_ball/.test(f) && !f.includes('20261227104000')));
}

// ── 4. 안내 문구(90초 누적) ────────────────────────────────────────────────────
{
  check('store.html 배구공 안내(2027-01-01 라벨 통일): 🏐 배구공 · 체류 90초 누적 뒤 5분마다 +1개', read('store.html').includes('<strong>🏐 배구공</strong><span>체류 90초 누적 뒤 5분마다 +1개</span>'));
  check('levels.html 규칙: 누적 90초 · 화면 위에서 떨어져 상자 테두리를 따라 · 하루 12개', read('levels.html').includes('배구지수 어느 화면에든 머문 시간이 누적 90초가 되면 배구공이 화면 위에서 떨어져 상자 테두리를 따라 굴러가요') && read('levels.html').includes('최소 4분 30초 간격 · 하루 12개'));
  check('옛 "페이지 10분" 문구 제거 · agents 안내 동기화', !read('store.html').includes('페이지 10분') && !read('levels.html').includes('페이지에 10분 이상') && read('agents/levels.md').includes('누적 90초') && JSON.parse(read('agents/levels.json')).content.includes('누적 90초'));
}

console.log('PASS: v2.02.42d dwell ball contract (' + passed + ' checks)');
