/* v2.02.32 로컬 배치 30차 — 석담님 지시(2026-12-28 11:46~11:56)
 * ① 모바일 위젯: 동그란 볼리 이미지만, 하단 HUD(Lv·배구공·회원번호·EXP·인벤토리)는 숨김 (데스크탑 유지)
 * ② 볼리 토스 명예의 전당(이 기기 최고 기록 TOP 10)+트로피(20·40·70·100회) · 카드 트로피 축소·숫자 칸 제거(추천·기본·상세)
 * ③ games.html 상단 「레벨이 높을수록, 함께할수록 배구공과 학교 게임점수를 모으기 쉬워져요.」 안내
 * ④ 「회원번호 찾기」 전용 창(적립코드 바로 로그인 / 참여 학교·시기 볼리 연결 / 옛 초대링크+UUID) + 공지 하이퍼링크 + home 첫 팝업 개편 + 정오 공지 SQL
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };

// ── 1. 모바일 위젯 HUD 숨김 ───────────────────────────────────────────────
{
  const css = read('styles/beagu-bolly-widget-v1.css');
  const w = read('js/beagu-bolly-widget-v1.js');
  check('CSS: @media (max-width:640px) .beagu-bw-hud display:none!important', /@media \(max-width:640px\)\{\s*\.beagu-bw-hud\{display:none!important\}\s*\}/.test(css));
  check('JS: HUD_MOBILE_MEDIA 640 · hudHiddenOnMobile · show 에서 모바일 제외', w.includes("const HUD_MOBILE_MEDIA = '(max-width: 640px)';") && w.includes('function hudHiddenOnMobile()') && w.includes('const show = !!(points.loaded && points.token) && !hudHiddenOnMobile();'));
  check('JS: hudState().mobile 노출', w.includes('mobile: hudHiddenOnMobile(),'));
  check('CSS: 데스크탑 has-hud 패널 규칙 유지', css.includes('.beagu-bw-root.has-hud .beagu-bw-panel{bottom:calc(86px + var(--beagu-bw-hud-h,0px))'));
  check('위젯 CSS/JS 로더 키 20261228-v202232', w.includes('styles/beagu-bolly-widget-v1.css?v=20261230-v202238p') && read('home.html').includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p'));
}

// ── 2. 볼리 토스 명예의 전당 + 트로피 + 카드 트로피 축소 ─────────────────────
{
  const engine = read('js/beagu-bolly-toss-v1.js');
  check('엔진: 명예의 전당 키·상한·트로피 4단계', engine.includes('const TOSS_HALL_KEY = "beagu-bolly-toss-hall-v1";') && engine.includes('const TOSS_HALL_LIMIT = 10;') && engine.includes('{ at: 20, key: "bronze"') && engine.includes('{ at: 100, key: "legend"'));
  check('엔진: recordTossRound · lose 에서 기록·이벤트', engine.includes('function recordTossRound(hits, at)') && engine.includes('const result = recordTossRound(hits);') && engine.includes("new CustomEvent(\"beagu:bolly-toss-record\", { detail: result })"));
  // VM: localStorage 가짜로 recordTossRound·tossTrophy 검증
  const store = new Map();
  const sandbox = {
    window: {}, document: {}, localStorage: { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, String(v)) },
    CustomEvent: function (n, o) { this.type = n; this.detail = o && o.detail; }, performance: { now: () => 0 }, Math, Number, JSON, Date, isFinite, parseInt, Array, Object, String, Uint8Array, setTimeout, clearTimeout,
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  // 엔진 파일은 window.BeaguBollyToss 를 설정한다. DOM 이 없어 mount 전까지만 실행된다.
  vm.runInNewContext(engine, sandbox);
  const api = sandbox.window.BeaguBollyToss;
  check('VM: export (tossTrophy·readTossHall·recordTossRound)', api && typeof api.tossTrophy === 'function' && typeof api.readTossHall === 'function' && typeof api.recordTossRound === 'function');
  check('VM: tossTrophy 경계값', api.tossTrophy(19) === null && api.tossTrophy(20).key === 'bronze' && api.tossTrophy(40).key === 'silver' && api.tossTrophy(70).key === 'gold' && api.tossTrophy(100).key === 'legend');
  const r1 = api.recordTossRound(12, '2026-12-28T03:00:00Z');
  const r2 = api.recordTossRound(31, '2026-12-28T03:05:00Z');
  const hall = api.readTossHall();
  check('VM: 기록 저장·내림차순 정렬·최고/순위', r1 && r1.rank === 1 && r2.rank === 1 && r2.isBest === true && r2.trophy && r2.trophy.key === 'bronze' && hall.length === 2 && hall[0].hits === 31 && hall[1].hits === 12);
  for (let i = 0; i < 15; i++) api.recordTossRound(5 + i, '2026-12-28T04:00:0' + (i % 10) + 'Z');
  check('VM: 명예의 전당은 TOP 10만 유지', (()=>{const h=api.readTossHall();return h.length===10&&h[0].hits===31&&h[8].hits===12&&h[9].hits===12&&h.every((x,i)=>i===0||h[i-1].hits>=x.hits);})());
  check('VM: 1회 미만은 저장하지 않음', api.recordTossRound(0) === null);

  const teacher = read('teacher-bolly-toss.html');
  const fullToss = read('js/beagu-bolly-toss-full-v1.js');
  check('teacher-bolly-toss: 보관함 시트(트로피·학교 순위표) · 트로피 목록', teacher.includes('id="btfHallDlg"') && teacher.includes('id="btfTrophyGrid"') && teacher.includes('data-btf-tab="rank"'));
  check('teacher-bolly-toss: 트로피 20·40·70·100 · beagu:bolly-toss-record 재렌더', fullToss.includes('{ id: "bronze", icon: "🥉", name: "동메달", how: "20토스"') && fullToss.includes('{ id: "legend", icon: "🏆", name: "전설", how: "100토스"') && fullToss.includes('addEventListener("beagu:bolly-toss-record"'));
  check('teacher-bolly-toss: 토스 엔진 키 20261228-v202232', teacher.includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && read('index.html').includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && read('school-qa.html').includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1'));

  const hist = read('arcade-history.html'), histJs = read('js/arcade-history-v1.js');
  // v20270101: 게임 탭·난이도 카드·페이저·장문 안내 삭제, 학교별 TOP 10 상시 펼침, 볼리 토스 최고기록 축은 공용 순위 패널에 붙는다.
  check('arcade-history.html: 학교별 TOP 10 상시 펼침 · 볼리 토스 기록 축 스크립트', hist.includes('<section id="schoolRankPanel"') && hist.includes('js/arcade-bolly-toss-history-v1.js?v=20270101-gamefun1') && !hist.includes('class="history-tabs"') && !hist.includes('class="history-pages"'));
  check('arcade-history-v1: GAMES bolly_toss · ?game= 분야 자동 선택 · 기기 기록 카드 없음', histJs.includes('bolly_toss:"🐱 볼리 토스 최고 기록"') && histJs.includes('teacher_run_retirement:"runScore"') && histJs.includes('bolly_toss:"bollyToss"') && !histJs.includes('loadTossHall') && !histJs.includes('beagu-bolly-toss-hall-v1'));

  const games = read('games.html');
  check('games.html: 볼리 토스 카드에 🏆 명예의 전당(arcade-history.html?game=bolly_toss)', /data-game="bollytoss"[\s\S]*?<a class="playground-secondary" aria-label="볼리 토스 명예의 전당" href="arcade-history\.html\?game=bolly_toss">🏆 명예의 전당<\/a>/.test(games));

  // 카드 트로피 축소·숫자 칸 제거 CSS (추천·기본·상세 공통)
  const medals = read('styles/beagu-game-medals-v12304.css');
  check('CSS: 추천 피드 카드 트로피만(숫자 strong 숨김·라벨 font-size 0·트로피 14px)', medals.includes('.beagu-feed-card .feed-game-points strong') && medals.includes('display:none!important') && medals.includes('.feed-game-points > span:first-child') && medals.includes('font-size:14px!important'));
  check('CSS: 기본 카드 숫자 칸 숨김·트로피 14px', medals.includes('.school-card.school-glory-card .glory-points > .glory-points-value{display:none!important}') && medals.includes('.glory-points > .glory-points-label{font-size:0!important'));
  check('CSS: 상세 트로피만(#reportGamePoints 숨김·라벨 텍스트 숨김·트로피 15px)', medals.includes('#reportGameBasics') === false && medals.includes('body.beagu-page-report #reportSchoolBasics #reportGamePoints{display:none!important}') && medals.includes('.beagu-report-game-label-text{display:none!important}') && medals.includes('.beagu-report-game-trophy{font-size:15px!important'));
  for (const [p, key] of [['home.html', '20261228-v202232'], ['search.html', '20261228-v202232'], ['search-lv1.html', '20261228-v202232'], ['school-report.html', '20261228-v202232'], ['recent-schools.html', '20261228-v202232']]) {
    check(p + ' 게임기록 CSS 키 ' + key, read(p).includes('styles/beagu-game-medals-v12304.css?v=' + key));
  }
  check('school-report.html: 🏆 를 trophy span 으로 감싸고 라벨 텍스트 분리', read('school-report.html').includes('<span class="beagu-report-game-label"><span class="beagu-report-game-trophy" aria-hidden="true">🏆</span><span class="beagu-report-game-label-text">게임포인트</span></span>'));
  // 기본 카드·피드 카드 DOM 계약은 그대로(숫자 hook 유지)
  check('숫자 hook 유지: data-school-game-points · data-region-game-points', read('js/beagu-home-feed-card-v1.js').includes("total.dataset.schoolGamePoints=id;") && read('js/school-search-card-v1.js').includes("amount.dataset.schoolGamePoints=String(school.school_id);"));
}

// ── 3. games.html 상단 안내 문구 ──────────────────────────────────────────
{
  const games = read('games.html');
  const tip = '<p id="playgroundLevelTip" class="playground-level-tip" role="note"><span class="playground-tip-icon" aria-hidden="true">🏐</span>레벨이 높을수록, 함께할수록 배구공과 학교 게임점수를 모으기 쉬워져요.</p>';
  check('games.html: 안내 문구 정확히 1회', games.split(tip).length === 2);
  check('게임 목록(지금 플레이)보다 위, 인트로 바로 아래', games.indexOf('playground-intro') < games.indexOf('id="playgroundLevelTip"') && games.indexOf('id="playgroundLevelTip"') < games.indexOf('available-title'));
  check('playground CSS: .playground-level-tip 스타일', read('styles/beagu-playground-v1.css').includes('.playground-level-tip{'));
  check('playground CSS 키 20261228-v202232', games.includes('styles/beagu-playground-v1.css?v=20261228-v202232'));
}

// ── 4. 회원번호 찾기 전용 창 · 공지 하이퍼링크 · home 팝업 · SQL ──────────────
{
  const finder = read('js/beagu-member-finder-v1.js');
  check('finder: 3갈래 탭(① 적립코드·② 옛 초대링크·③ 새 회원번호)', finder.includes('① 적립코드') && finder.includes('② 옛 초대링크') && finder.includes('③ 새 회원번호') && finder.includes('같은 기기에서만 기존 번호') && finder.includes('새 발급'));
  check('finder①: 적립코드(2로 시작) → login → 개인 회원번호 발급·자동 로그인', finder.includes('적립코드로 바로 로그인') && finder.includes("action: 'login', code: code") && finder.includes('data.coupon.personal_code') && finder.includes('storeSession(token, level)'));
  check('finder②: 참여 학교·시기 → 볼리 대화창(beagu:bolly-open-lost · 위젯 없으면 index.html?q=&auto=1)', finder.includes('볼리에게 물어보기') && finder.includes("beagu:bolly-open-lost") && finder.includes("'index.html?q=' + encodeURIComponent(question) + '&auto=1'"));
  check('finder③: 옛 초대링크 + visitor UUID(beagu-visitor-v1) → legacy_recover', finder.includes("action: 'legacy_recover', ref: ref, visitor_id: visitor") && finder.includes("root.localStorage.getItem('beagu-visitor-v1')"));
  check('finder③: 기기 기록 없음/불일치 → 「설문에 응했던 기기와 브라우저로 접속해 주세요.」', finder.includes("DEVICE_MISMATCH = '설문에 응했던 기기와 브라우저로 접속해 주세요.'") && finder.includes('if (!visitor) { setStatus(els.legacyStatus, DEVICE_MISMATCH, true); return; }') && finder.includes('setStatus(els.legacyStatus, DEVICE_MISMATCH, true);'));
  check('finder: 전용 창 BeaguMemberFinder.open · CSS 자체 주입 · 닫기/배경/Esc', finder.includes('root.BeaguMemberFinder = Object.freeze({ open: open, close: close') && finder.includes("dialog.classList") === false && finder.includes("beagu-mf-backdrop") && finder.includes("if (e.key === 'Escape'"));

  const notice = read('js/beagu-home-notice-public-v1.js');
  check('공지 스크립트: 안전한 링크 토큰 렌더(paintNotice · createElement button · textContent) + 링크 없으면 기존 textContent', notice.includes('function paintNotice(node,text)') && notice.includes('beagu-notice-link') && notice.includes('beagu:[a-z-]+') && notice.includes('node.textContent=text;return;'));
  check('공지 스크립트: 클릭 → 회원번호 찾기 스크립트 지연 로드 후 open()', notice.includes('function openMemberFinder()') && notice.includes('js/beagu-member-finder-v1.js?v=20261230-v202238p') && notice.includes("if(act===\"beagu:member-finder\")openMemberFinder();"));
  check('공지 스크립트 키 20270101-v202244n(41쪽)', read('index.html').includes('js/beagu-home-notice-public-v1.js?v=20270101-v202244n') && read('school-report.html').includes('js/beagu-home-notice-public-v1.js?v=20270101-v202244n'));
  check('공지 스크립트: beagu:participate → participate.html 이동(v2.02.42)', notice.includes('else if(act==="beagu:participate")location.href="participate.html";'));
  check('공지 스크립트: beagu:search → search.html 이동', notice.includes('else if(act==="beagu:search")location.href="search.html";'));
  check('공지 스크립트: beagu:compare → statistics.html 이동', notice.includes('else if(act==="beagu:compare")location.href="statistics.html";'));
  check('공지 스크립트: beagu:schools → home.html 이동', notice.includes('else if(act==="beagu:schools")location.href="home.html";'));
  check('공지 스크립트: 41쪽 모두 새 키 20270101-v202244n · 옛 키 20261231-v202242n 없음', require('node:fs').readdirSync('.').filter(f => f.endsWith('.html') && read(f).includes('js/beagu-home-notice-public-v1.js?v=20270101-v202244n')).length === 41 && !require('node:fs').readdirSync('.').filter(f => f.endsWith('.html')).some(f => read(f).includes('js/beagu-home-notice-public-v1.js?v=20261231-v202242n"')));

  const popup = read('js/beagu-member-fix-popup-v1.js');
  const home = read('home.html');
  check('home 팝업 스크립트: 기존 긴 목록 안내 제거 · 「회원번호 찾기 →」 버튼으로 전용 창 열기', !popup.includes('회원증이 안 보이던 문제') && popup.includes('회원번호를 잊으셨나요?') && popup.includes('id="beaguMemberFixPopupFind"') && popup.includes('openFinder()'));
  check('home.html: 팝업 스크립트 키 20261228-v202233 (dialog 정적 마크업은 유지)', home.includes('js/beagu-member-fix-popup-v1.js?v=20261230-v202238p') && home.includes('<dialog id="beaguMemberFixPopup"'));
  check('v2.02.33: 팝업 「회원번호 찾기 →」는 guide popup을 겹쳐 띄우지 않는다(openingFinder 플래그)', popup.includes('let finished = false, openingFinder = false;') && popup.includes('if (openingFinder) return;') && popup.includes('find?.addEventListener(\'click\', () => { openingFinder = true; shut(); openFinder(); });'));

  const widget = read('js/beagu-bolly-widget-v1.js');
  check('위젯: beagu:bolly-open-lost 수신 → 재발급 카드에 학교·시기 미리 채움', widget.includes("addEventListener('beagu:bolly-open-lost'") && widget.includes('function openLostFlow(prefillSchool, prefillDate)') && widget.includes("date: prefillDate || ''"));

  // 정오 공지 SQL (워크스페이스 작업 파일)
  const sqlPath = '/workspace/work/promo_web_20261228/notice_update_v202232_noon.sql';
  const sql = fs.existsSync(sqlPath) ? fs.readFileSync(sqlPath, 'utf8') : '';
  check('SQL 존재: notice_update_v202232_noon.sql', sql.length > 0);
  const bodyMatch = sql.match(/\$body\$([\s\S]*?)\$body\$/);
  const body = bodyMatch ? bodyMatch[1] : '';
  check('SQL: 1·2번에 [회원번호 찾기 →](beagu:member-finder) 링크 토큰 2개 · 5번 승진가산점 포함', (body.match(/\[회원번호 찾기 →\]\(beagu:member-finder\)/g) || []).length === 2 && body.includes('5. 승진가산점 대상 학교 정보가 넓어졌어요'));
  check('SQL: 새 본문 1000자 이하 · 5개 항목 · 멱등(is distinct from)', body.length > 0 && body.length <= 1000 && (body.match(/^\d\. /gm) || []).length === 5 && sql.includes('and body is distinct from $body$'));
  check('SQL: audience=\'all\' · published=true · revision+1', sql.includes("where audience = 'all'") && sql.includes('and published = true') && sql.includes('revision = revision + 1'));
  const backupPath = '/workspace/work/promo_web_20261228/notice_live_before_20261228_noon.json';
  check('SQL 백업 파일(되돌리기용) 존재', fs.existsSync(backupPath));
}

// ── 5. (추가 지시) 위젯 볼리 레벨 혼잣말 · 설문 그리드 제출 실패 스크롤·안내 배너 ──────
{
  const w = read('js/beagu-bolly-widget-v1.js');
  const linesBlock = w.slice(w.indexOf('const PROACTIVE_LINES = ['), w.indexOf('];', w.indexOf('const PROACTIVE_LINES = [')));
  check('위젯 볼리 혼잣말: 레벨=똑똑 3줄 추가', linesBlock.includes("'레벨이 높을수록 저도 더 똑똑해져요!'") && linesBlock.includes("'레벨이 오르면 제가 더 깊고 정확하게 답해 드려요 ✨'") && linesBlock.includes('레벨이 높을수록 제 답도 깊어져요!') && (linesBlock.match(/\(\) => /g) || []).length === 11);
  const sv = read('js/beagu-self-survey-v1.js'), svCss = read('styles/beagu-self-survey-v1.css'), part = read('participate.html');
  check('설문: 제출 실패 finally 가 attention 일 때 맨 위로 되돌리지 않음(스크롤 취소 버그 수정)', sv.includes('if (attention) applyAttention();\n      else window.scrollTo({ top: 0, behavior: "auto" });'));
  check('설문: applyAttention 이 requestAnimationFrame 두 번 뒤 scrollIntoView(center) + 초점', sv.includes('requestAnimationFrame(() => requestAnimationFrame(run));') && sv.includes('target.scrollIntoView({ behavior: "smooth", block: firstRow ? "center" : "start" })'));
  check('설문: jumpToCheckFailure·handleSubmitError 가 빠진 행 전체(rows)와 첫 누락 행(rowIndex)을 기억', sv.includes('attention = { qKey: check.qKey, rowIndex: rows.length ? rows[0] : null, rows };') && sv.includes('if (rowIndex == null && rows.length) rowIndex = rows[0];') && sv.includes('attention = { qKey, rowIndex, rows };'));
  check('설문: 카드 맨 위 안내 배너(role=alert · 첫 누락 행으로 이동 버튼)', sv.includes('class="bss-attention-banner" id="bssAttentionBanner" role="alert"') && sv.includes('id="bssAttentionJump"') && sv.includes('답하지 않은 행이 ${attention.rows.length}개 있어요. ${attention.rows[0] + 1}번째 행부터 답을 골라 주세요.'));
  check('설문: 강조 행 집합이 attention.rows·rowIndex·누락 행을 모두 포함(배타 열 충돌 행까지)', sv.includes('...(Array.isArray(attention.rows) ? attention.rows : []),') && sv.includes('...(attention.rowIndex != null ? [attention.rowIndex] : []),'));
  check('설문 CSS: .bss-attention-banner·.bss-attention-jump + 누락 행 번호 강조', svCss.includes('.bss-attention-banner {') && svCss.includes('.bss-attention-jump {') && svCss.includes('.bss-grid-row.is-missing .bss-row-num {'));
  check('participate.html: 자체설문 JS·CSS 키 20261228-v202232', part.includes('js/beagu-self-survey-v1.js?v=20261230-v202238p') && part.includes('styles/beagu-self-survey-v1.css?v=20261228-v202232'));
}

console.log('PASS v202232 local batch 30 — 모바일 위젯 HUD 숨김 · 볼리 토스 명예의 전당/트로피 · 카드 트로피 축소 · 플레이 안내 · 회원번호 찾기 (' + pass + ' checks, fail ' + fail + ')');
process.exit(fail ? 1 : 0);
