'use strict';
/* v2.02.33a 로컬 배치 32차 — 2026-12-28 (브라우저·네트워크 없음)
 *  ① 볼리 토스 상단 안내 문구 — 「볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요」
 *  ② 데스크탑 위젯 HUD — 배구공을 EXP 와 인벤토리 사이로(EXP NN% · 🏐 N · 🎒 인벤토리) · EXP 소수점 제거(정수 %)
 *  ③ 「회원번호 찾기」 전용 창 — 닫기 ✕ 정중앙 · 2·3번 탭 활성 강조 · 1번 탭 구글폼즈 적립코드 설명
 *     + 홈 볼리(index.html·school-qa.html) 회원번호 찾기 질문 → 답변 카드에서 3갈래 전용 창(beagu:member-finder) 연결
 *  ④ 설문 시작 자동 Lv.0 발급(issue_lv0) · 회원번호 기준 다른 브라우저 설문 이어받기(클라이언트 + SQL 후보)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };
const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
const NEW = '20261228-v202233b';

// ── ① 볼리 토스 상단 안내 문구 ─────────────────────────────────────────────
{
  const label = '볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요';
  for (const page of ['index.html', 'school-qa.html']) {
    const h = read(page);
    check(page + ': 토스 대기(wait) 라벨 = 새 문구', h.includes('tossGameOpen({ mode: "wait", label: "' + label + '" });') && !h.includes('답이 도착할 때까지 볼리 토스! 「종료하기」로 닫을 수 있어요'));
  }
  const w = read('js/beagu-bolly-widget-v1.js');
  check('위젯: 토스 대기(wait) 라벨 = 새 문구', w.includes("widgetTossOpen({ mode: 'wait', label: '" + label + "' });") && !w.includes("widgetTossOpen({ mode: 'wait', label: '볼리가 답을 찾고 있어요' })"));
  const toss = read('js/beagu-bolly-toss-v1.js');
  check('토스 엔진: 상단 말풍선 = 「볼리」 배지 + 「가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요」', toss.includes('bubble.append(who, document.createTextNode("가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요"));') && !toss.includes('떨어지는 볼리를 쳐서 계속 띄워요!'));
  const teacher = read('teacher-bolly-toss.html');
  check('teacher-bolly-toss.html: 상단 안내 <p> 에 새 문구', teacher.includes('<p>' + label + '. 화면을 눌러/터치해 볼리를 칠 때마다 토스 횟수가 쌓여요.</p>'));
  check('토스 엔진 키 ' + NEW + ' — index·school-qa·teacher-bolly-toss 3쪽 + 위젯 지연 로더', ['index.html', 'school-qa.html', 'teacher-bolly-toss.html'].every(p => read(p).includes('js/beagu-bolly-toss-v1.js?v=' + NEW)) && w.includes("'/js/beagu-bolly-toss-v1.js?v=" + NEW + "'") && w.includes("'js/beagu-bolly-toss-v1.js?v=" + NEW + "'"));
  check('토스 CSS 키는 그대로(무변경 20261228-v202231c)', w.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
}

// ── ② 데스크탑 위젯 HUD 배치 & EXP 소수점 제거 ──────────────────────────────
{
  const w = read('js/beagu-bolly-widget-v1.js');
  const css = read('styles/beagu-bolly-widget-v1.css');
  const hud = w.slice(w.indexOf('<div class="beagu-bw-hud" id="beaguBwHud"'), w.indexOf('<div class="beagu-bw-hud-exp-track"'));
  const top = hud.slice(hud.indexOf('beagu-bw-hud-top'), hud.indexOf('beagu-bw-hud-exp"'));
  check('HUD 윗줄(top): Lv + 회원번호만 — 배구공 없음', hud.length > 0 && top.includes('id="beaguBwHudLevel"') && top.includes('id="beaguBwHudMember"') && !top.includes('beaguBwHudBalls'));
  check('HUD 아랫줄(exp): EXP · 배구공 · 인벤토리 순서', hud.indexOf('id="beaguBwHudExpText"') > 0 && hud.indexOf('id="beaguBwHudExpText"') < hud.indexOf('id="beaguBwHudBalls"') && hud.indexOf('id="beaguBwHudBalls"') < hud.indexOf('id="beaguBwHudInventory"'));
  check('HUD 아랫줄 span 구조: EXP 텍스트 · 배구공 · 인벤토리 링크가 모두 .beagu-bw-hud-exp 안', /<div class="beagu-bw-hud-exp">\s*<span class="beagu-bw-hud-exp-text" id="beaguBwHudExpText">EXP 0%<\/span>\s*<span class="beagu-bw-hud-balls" id="beaguBwHudBalls" title="보유 배구공" aria-label="보유 배구공">🏐 <strong id="beaguBwHudBallsValue">0<\/strong><\/span>\s*<a class="beagu-bw-hud-inv" id="beaguBwHudInventory" href="store\.html#inventory"/.test(hud));
  check('HUD 기본 EXP 표기 = 정수 「EXP 0%」 (소수점 없음)', hud.includes('id="beaguBwHudExpText">EXP 0%</span>') && !w.includes('EXP 0.00%'));
  check('HUD 경험치 계산 = Math.round 정수 % · toFixed(2) 제거', w.includes("const short = 'EXP ' + Math.round((shown / span) * 100) + '%';") && !w.includes('toFixed(2)'));
  check('위젯 CSS: .beagu-bw-hud-exp 3항목 space-between · gap 5px', css.includes('.beagu-bw-hud-exp{display:flex;flex-direction:row;justify-content:space-between;align-items:center;gap:5px;margin-top:1px}'));
  check('위젯 CSS: width:max-content 유지(내용 폭만큼 줄어듦) · max-width 200px', css.includes('.beagu-bw-hud{pointer-events:auto;width:max-content;max-width:min(200px,calc(100vw - 28px));') && css.includes('배구공을 EXP 와 인벤토리 사이로 옮기고 EXP 소수점을 없애 가로 폭을 줄였다.'));
  check('위젯 CSS/JS 캐시 키 ' + NEW, w.includes('styles/beagu-bolly-widget-v1.css?v=' + NEW) && w.includes("'/styles/beagu-bolly-widget-v1.css?v=" + NEW + "'") && !w.includes('beagu-bolly-widget-v1.css?v=20261228-v202232b'));
}

// ── ③ 「회원번호 찾기」 전용 창 UI + 구글폼즈 설명 ───────────────────────────
{
  const f = read('js/beagu-member-finder-v1.js');
  check('전용 창 닫기 ✕: padding:0 · box-sizing:border-box · inline-flex 정중앙(페이지 전역 button padding 16px 차단)', f.includes("'.beagu-mf-close{flex:none;width:32px;height:32px;box-sizing:border-box;padding:0;border-radius:50%;border:1.5px solid #17325c;background:#fff;color:#17325c;font-size:15px;font-weight:800;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;appearance:none}'") && !f.includes('.beagu-mf-close{flex:none;width:32px;height:32px;border-radius:50%;'));
  check('전용 창 탭: transition:none!important (탭 전환 0.18s 흐림 제거)', f.includes("'.beagu-mf-tab{min-height:44px;padding:6px 4px;border-radius:11px;border:1.5px solid #c9d9f5;background:#fff;color:#1d3f72;font:inherit;font-size:12px;font-weight:800;line-height:1.25;cursor:pointer;word-break:keep-all;transition:none!important}'"));
  check('전용 창 활성 탭 강조(모든 탭 동일 · !important): #18499b 배경 · #17325c 테두리 · #fff 글자 · 그림자', f.includes("'.beagu-mf-tab[aria-selected=\"true\"]{background:#18499b!important;border-color:#17325c!important;color:#fff!important;box-shadow:2px 2px 0 rgba(23,50,92,.22)}'") && f.includes("'.beagu-mf-tab[aria-selected=\"true\"] small{opacity:.92}'"));
  check('1번 탭(적립코드 로그인): 구글폼즈 설문 참여 후 받은 적립코드(2로 시작하는 번호) 설명', f.includes('구글폼즈로 설문에 참여한 뒤 받은 적립코드(2로 시작하는 번호)') && f.includes('입력하면 바로 로그인되고, 내 회원번호를 확인할 수 있어요.') && f.includes('(배구지수웹 설문에서 받은 적립코드도 사용할 수 있어요.)'));
  check('전용 창 로더 키 ' + NEW + ' — 위젯·공지 스크립트·home 팝업·홈 볼리', read('js/beagu-bolly-widget-v1.js').includes("beagu-member-finder-v1.js?v=" + NEW) && read('js/beagu-home-notice-public-v1.js').includes('js/beagu-member-finder-v1.js?v=' + NEW) && read('js/beagu-member-fix-popup-v1.js').includes("const FINDER_SRC = 'js/beagu-member-finder-v1.js?v=" + NEW + "';") && !read('js/beagu-bolly-widget-v1.js').includes('beagu-member-finder-v1.js?v=20261228-v202232b'));
}

// ── ③-b 홈 볼리: 회원번호 찾기 질문 → 3갈래 전용 창 연결 ───────────────────────
for (const page of ['index.html', 'school-qa.html']) {
  const h = read(page);
  const m = h.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  const js = m ? m[1] : '';
  check(page + ': 홈 볼리 회원번호 찾기 로더·카드 함수', js.includes('const MEMBER_FINDER_SRC = "js/beagu-member-finder-v1.js?v=' + NEW + '";') && js.includes('function ensureMemberFinderScript()') && js.includes('function openHomeMemberFinder(tab)') && js.includes('function memberFinderQuestion(text)') && js.includes('function appendMemberFinderCard(el)'));
  check(page + ': 카드 3갈래(① 적립코드 ② 옛 초대링크 ③ 참여 학교·시기) · 각 버튼이 「회원번호 찾기」 창의 해당 탭 열기', js.includes('{ tab: "code", label: "① 🔑 적립코드로 로그인", hint: "구글폼즈 설문 후 받은 적립코드(2로 시작하는 번호)" }') && js.includes('{ tab: "legacy", label: "② 🔗 옛 초대링크로 기존 번호 찾기", hint: "같은 기기·브라우저에서만" }') && js.includes('{ tab: "school", label: "③ 🪪 참여 학교·시기로 새 Lv.2 회원번호 발급", hint: "기존 번호를 찾는 것이 아니라 새로 발급" }') && js.includes('btn.addEventListener("click", () => openHomeMemberFinder(opt.tab));') && js.includes('window.BeaguMemberFinder.open(name)'));
  check(page + ': 답변 직후 카드 부착 순서(회원번호 찾기 → 코드 카드 → 재발급 카드)', js.includes('if (memberFinderQuestion(question)) {\n      const lastBotEl = messagesEl.children[messagesEl.children.length - 1];\n      if (lastBotEl && lastBotEl.classList.contains("bot")) appendMemberFinderCard(lastBotEl);\n    }\n    // v2.02.05 참여코드를 아는데') && js.includes('appendBeforeFeedback(el, card);\n  try { card.scrollIntoView({ block: "nearest" }); } catch (_) {}\n}\n\n/* ------------------------------------------------------------------ *\n * v2.02.10 기본대화 안 회원번호 재발급'));
  check(page + ': 공개 페이지에 운영자 이름(석담) 없음', !h.includes('석담'));
  // 분류 동작 — 함수 본문만 떼어 내 vm 으로 실행
  const fnNames = ['feedbackStatusQuestion', 'memberLostQuestion', 'memberCodeLookupQuestion', 'memberFinderQuestion'];
  const blocks = [];
  for (const name of fnNames) {
    const start = js.indexOf('function ' + name + '(text) {');
    if (start < 0) { blocks.length = 0; break; }
    let i = js.indexOf('{', start), depth = 0, end = -1;
    for (; i < js.length; i++) { if (js[i] === '{') depth++; else if (js[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
    blocks.push(js.slice(start, end));
  }
  let cls = null;
  try {
    const box = {};
    vm.runInNewContext(blocks.join('\n') + '\nthis.classify = (arr) => arr.map(memberFinderQuestion);', box);
    cls = box.classify(['회원번호 잊어버렸어', '회원번호 찾기', '적립코드 로그인', '회원번호 재발급', '설문 후 받은 회원번호를 잊어버렸어', '예전 참여코드는 아는데 회원번호를 모르겠어', '서울답십리초는 어떤 학교야?', '전보 전에 꼭 봐야 할 지표가 뭐야?']);
  } catch (e) { cls = null; }
  check(page + ': memberFinderQuestion 분류 — 회원번호 찾기·잊음·적립코드 로그인·재발급·참여코드 질문 모두 true · 일반 학교/전보 질문 false', Array.isArray(cls) && cls.slice(0, 6).every(Boolean) && cls[6] === false && cls[7] === false, cls);
}

// ── ④ 설문 시작 자동 Lv.0 + 회원번호 기준 다른 브라우저 이어받기 ──────────────────
{
  const s = read('js/beagu-self-survey-v1.js');
  const part = read('participate.html');
  check('자체설문: 비회원 자동 Lv.0 발급 함수(issue_lv0 → MEMBER_SESSION_KEY 저장 · LEVEL_SESSION_KEY 제거)', s.includes('async function ensureSurveyLv0Member()') && s.includes('body: JSON.stringify({ action: "issue_lv0" })') && s.includes('localStorage.setItem(MEMBER_SESSION_KEY, token);') && s.includes('localStorage.removeItem(LEVEL_SESSION_KEY);'));
  check('자체설문: issue_lv0 응답 검증(level 0 · 64hex 토큰 · 10자리 회원번호) · 다른 세션 생기면 덮어쓰지 않음', s.includes('if (!res.ok || data?.error || data?.level !== 0 || !/^[a-f0-9]{64}$/.test(token) || !/^[A-HJ-NP-Z2-9]{10}$/.test(code))') && s.includes('if (hasLocalLevelSession()) return { ok: false, superseded: true };'));
  check('자체설문: 발급 후 beagu:level-state-change · beagu:participation-authenticated(createdLv0:true) 이벤트', s.includes('window.dispatchEvent(new Event("beagu:level-state-change"));') && s.includes('window.dispatchEvent(new CustomEvent("beagu:participation-authenticated", { detail: { token, level: 0, authKind: "personal", accountLevel: 0, provisional: false, memberNumber: code, createdLv0: true } }));'));
  check('자체설문: 「설문 시작」 클릭 시 비회원이면 발급 먼저 → 안내 · personalCode · persist', s.includes('if (!hasLocalLevelSession()) {\n        setSaveState("Lv.0 회원번호를 준비하고 있어요…");\n        const issued = await ensureSurveyLv0Member();') && s.includes('state.personalCode = issued.memberNumber;\n          state.lv0Notice = `Lv.0 회원번호 ${issued.memberNumber}로 시작해요. 설문에서 얻는 경험치와 배구공이 이 번호에 쌓여요.`;') && s.includes('if (startClickBusy) return;'));
  check('자체설문: Lv.0 안내는 noticeHtml(🪪) · 1단계 완료 때 지움 · noticeHtml 에 state.notice(↩) 유지', s.includes('if (lv0Line) parts.push(`<p class="bss-resume-notice" role="status">🪪 ${escapeHtmlText(lv0Line)}</p>`);') && s.includes('state.lv0Notice = "";') && s.includes('if (state.notice) parts.push(`<p class="bss-resume-notice" role="status">↩ ${escapeHtmlText(state.notice)}</p>`);'));
  check('participate.html: 자동 Lv.0 안내 문구 + 자체설문 JS 키 ' + NEW, part.includes('id="beaguSelfSurveyLv0Note" class="tc-privacy-note">회원번호 없이 설문을 시작해도 Lv.0 회원번호가 자동으로 만들어져요. 설문에서 얻는 경험치와 배구공은 그 회원번호에 쌓여요.</p>') && part.includes('js/beagu-self-survey-v1.js?v=' + NEW) && !part.includes('js/beagu-self-survey-v1.js?v=20261228-v202232'));
  check('participate.html: 자체설문 CSS 키는 유지(무변경 20261228-v202232)', part.includes('styles/beagu-self-survey-v1.css?v=20261228-v202232'));

  // SQL 후보 마이그레이션
  const sqlPath = path.join(ROOT, 'supabase/migrations/20261228120000_survey_lv0_member_resume_v1.sql');
  const sql = fs.existsSync(sqlPath) ? fs.readFileSync(sqlPath, 'utf8') : '';
  check('SQL 후보 존재 · 트랜잭션(begin/commit) · security definer · search_path \'\'', sql.length > 0 && sql.includes('begin;') && sql.includes('commit;') && sql.includes('security definer') && sql.includes("set search_path to ''"));
  check('SQL 후보 ①: member_for_level_session_v1 이 Lv.0 개인 세션(member_login_sessions_v2 · expires_at > now())도 회원으로 해석', sql.includes('create or replace function beagu_private.member_for_level_session_v1(p_token_hash text)') && sql.includes('from beagu_private.member_login_sessions_v2 m') && sql.includes('where m.token_hash = p_token_hash and m.expires_at > now();') && sql.includes('from public.beagu_level_sessions') && sql.includes('member_legacy_identities_v2'));
  check('SQL 후보 ②: beagu_survey_resolve_session_token_v1(token, level, year) — 토큰 세션 우선 · 없으면 로그인 회원(member_id)의 세션 토큰 해시 반환', sql.includes('create or replace function public.beagu_survey_resolve_session_token_v1(') && sql.includes('where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash;') && sql.includes("jsonb_build_object('ok', true, 'matched', 'member', 'session_id', v_sid, 'token_hash', v_hash)") && sql.includes('where s2.survey_year = p_survey_year and s2.member_id = v_member'));
  check('SQL 후보 ②: 익명 세션 결속(claim) 가드 — 회원의 기존 세션 있으면 결속 안 함(survey_sessions_member_year_key) · 자기초대 credited 차단 · member_id is null 조건', sql.includes('where x.survey_year = p_survey_year and x.member_id = v_member') && sql.includes("from beagu_private.survey_invite_attributions_v1 a") && sql.includes("a.decision = 'credited' and a.inviter_member_id = v_member") && sql.includes('where session_id = s.session_id and member_id is null;'));
  check('SQL 후보 ②: service_role 전용 권한(revoke all from public, anon, authenticated · grant execute to service_role)', sql.includes('revoke all on function public.beagu_survey_resolve_session_token_v1(text, text, integer) from public, anon, authenticated;') && sql.includes('grant execute on function public.beagu_survey_resolve_session_token_v1(text, text, integer) to service_role;'));
  check('SQL 후보: 되돌리기용 이전 정의 주석 포함', sql.includes('-- (되돌리기용 이전 정의 — 실행하지 않는다)'));
}

// ── 캐시 키 ───────────────────────────────────────────────────────────────
{
  const withWidget = htmlFiles.filter(f => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + NEW));
  const withNotice = htmlFiles.filter(f => read(f).includes('js/beagu-home-notice-public-v1.js?v=' + NEW));
  const withPopup = htmlFiles.filter(f => read(f).includes('js/beagu-member-fix-popup-v1.js?v=' + NEW));
  check('캐시 키 ' + NEW + ': 위젯 JS 45쪽 · 공지 스크립트 40쪽 · home 팝업 1쪽', withWidget.length === 45 && withNotice.length === 40 && withPopup.length === 1 && withPopup[0] === 'home.html', { widget: withWidget.length, notice: withNotice.length, popup: withPopup });
  check('옛 키(위젯·공지·팝업·토스·자체설문) 남지 않음', !htmlFiles.some(f => ['js/beagu-bolly-widget-v1.js?v=20261228-v202232b', 'js/beagu-bolly-widget-v1.js?v=20261228-v202232', 'js/beagu-home-notice-public-v1.js?v=20261228-v202232b', 'js/beagu-home-notice-public-v1.js?v=20261228-v202232', 'js/beagu-member-fix-popup-v1.js?v=20261228-v202233', 'js/beagu-bolly-toss-v1.js?v=20261228-v202232', 'js/beagu-self-survey-v1.js?v=20261228-v202232'].some(k => read(f).includes(k + '"') || read(f).includes(k + "'"))));
}

console.log('PASS v202233a local batch 32 — 토스 문구 · 위젯 HUD · 회원번호 찾기 창 · 설문 자동 Lv.0/이어받기 (' + pass + ' checks, fail ' + fail + ')');
process.exit(fail ? 1 : 0);
