'use strict';
/* v2.02.32b 로컬 배치 31차 — 2026-12-28 (브라우저·네트워크 없음)
 *  ① 볼리 눈 깜빡임 + 생각 중 노트북(타이핑) 애니메이션 — school-qa.html·index.html 기본 대화창 + 위젯 FAB/패널
 *  ② 볼리 바로 하단 1줄 상태 요약(생각 중에만) — school-qa.html·index.html + 위젯
 *  ③ 모바일 위젯 대화창 만화화(굵은 테두리·말풍선 꼬리·크림 톤)
 *  ④ 전송 버튼 종이비행기 인라인 SVG 정중앙 정렬
 *  ⑤ (steer) 위젯 「회원번호 찾기」 → 3갈래 안내 + #beaguMemberFinder 전용 창(② 옛 초대링크+같은 기기만 기존 번호 · ③ 참여 학교·시기는 새 Lv.2 발급)
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };
const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));

// ── ① 눈 깜빡임 + 생각 중 노트북 (위젯 CSS·JS) ─────────────────────────────
{
  const css = read('styles/beagu-bolly-widget-v1.css');
  const w = read('js/beagu-bolly-widget-v1.js');
  check('위젯 CSS: 눈 깜빡임 .bw-eye/.bolly-eye + @keyframes beaguBwBlink', css.includes('.bw-eye,.bolly-eye{transform-box:fill-box;transform-origin:center;animation:beaguBwBlink 4.2s ease-in-out infinite}') && css.includes('@keyframes beaguBwBlink{0%,91%,100%{transform:scaleY(1)}94%{transform:scaleY(.12)}96.5%{transform:scaleY(1)}}'));
  check('위젯 CSS: .bolly-laptop 기본 숨김 · FAB 는 늘 · 머리 아바타는 is-thinking 일 때 펼침(배치 44차: 피클식 노트북)', css.includes('.bolly-laptop{display:none}') && css.includes('.beagu-bw-fabbox .bolly-laptop,') && css.includes('.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop,') && css.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}'));
  check('위젯 CSS: 노트북 흔들림·타이핑 미세 애니메이션', css.includes('@keyframes beaguBwLaptopBob') && css.includes('.beagu-bw-laptop-inner{transform-box:fill-box;transform-origin:50% 100%}') && css.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .beagu-bw-laptop-inner,') && css.includes('{animation:beaguBwLaptopBob .5s ease-in-out infinite}') && css.includes('@keyframes beaguBwTyping') && css.includes('.beagu-bw-root.is-thinking .beagu-bw-code-line{animation:beaguBwTyping .6s steps(1) infinite}'));
  check('위젯 JS: MASCOT·MASCOT_MINI 에 눈 그룹(.bw-eye/.bolly-eye) — 배치 44차 MASCOT 은 스킨과 같은 .bolly-eye', (w.match(/<g class="(bw-eye|bolly-eye)">/g) || []).length >= 2);
  check('위젯 JS: MASCOT·MASCOT_MINI 에 피클식 노트북(LAPTOP_SVG: bolly-laptop + beagu-bw-laptop-inner bolly-laptop-inner + 키보드 줄 3개)', w.includes('const LAPTOP_SVG = `<g class="bolly-laptop"') && w.includes('class="beagu-bw-laptop-inner bolly-laptop-inner"') && w.includes('beagu-bw-code-line bolly-code-line b1') && w.includes('${LAPTOP_SVG}'));
}

// ── ①·② 기본 AI 대화창 school-qa.html · index.html ──────────────────────────
for (const page of ['school-qa.html', 'index.html']) {
  const h = read(page);
  check(page + ': face-hello·face-think 에 .bolly-eye 그룹 + 안경(배치 44차)', h.includes('<g id="face-hello">') && h.includes('<g id="face-think">') && h.includes('class="bolly-eye"') && h.includes('class="bolly-glasses"'));
  check(page + ': @keyframes bolly-blink + .bolly-eye 애니메이션', h.includes('@keyframes bolly-blink') && h.includes('.bolly-eye { transform-box: fill-box; transform-origin: center; animation: bolly-blink 4.4s ease-in-out infinite; }'));
  check(page + ': 아바타 SVG 에 bolly-laptop 그룹 + is-thinking/bolly-thinking 표시 규칙', h.includes('<use id="bolly-face" href="#face-hello"/><g class="bolly-laptop" aria-hidden="true">') && h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }') && h.includes('@keyframes bolly-laptop-bob') && h.includes('@keyframes bolly-typing'));
  check(page + ': 볼리 바로 아래 1줄 상태 요약 #bolly-status (role=status · 기본 숨김)', h.includes('<div class="bolly-role">배구지수 AI</div>\n        <div class="bolly-status" id="bolly-status" role="status" aria-live="polite" hidden></div>') && h.includes('.bolly-status::before { content: "💭"') && h.includes('.bolly-status[hidden] { display: none; }'));
  check(page + ': setBollyFace 가 is-thinking 토글 + 상태 요약 표시/숨김', h.includes('bollyTopbar.classList.toggle("is-thinking", !!thinking);') && h.includes('setBollyStatusLine(thinking ? "생각 중이에요" : "");'));
  check(page + ': 단계별 상태 요약 문구(생각 중 · 학교 기록 · 사실과 예상 구별)', h.includes('["생각 중이에요", "학교 기록을 찾고 있어요", "사실과 예상을 구별하고 있어요", "조금 더 걸리고 있어요"]') && h.includes('["생각 중이에요", "답을 고르고 있어요", "조금만 더 기다려 주세요"]'));
  check(page + ': 단계 전환·재시도 때 상태 요약 갱신', h.includes('setBollyStatusLine(statusLines[i + 1] || text);') && h.includes('setBollyStatusLine(/연결/.test(text) ? "연결을 다시 확인하고 있어요" : "다시 찾고 있어요");'));
  check(page + ': prefers-reduced-motion 에 새 애니메이션 포함', h.includes('.bolly-eye, .bolly-laptop-inner, .bolly-code-line, .bolly-status,'));
  check(page + ': 공개 페이지에 운영자 이름(석담) 없음', !h.includes('석담'));
}

// ── ②③④⑤ 위젯 JS·CSS ─────────────────────────────────────────────────────
{
  const css = read('styles/beagu-bolly-widget-v1.css');
  const w = read('js/beagu-bolly-widget-v1.js');
  check('위젯 JS: 스킨 모듈 키 20261228-v202232b 로더 + 회원번호 찾기 스크립트 지연 로더', w.includes("const FINDER_JS_SRC = SCRIPT_SRC") && w.includes("beagu-member-finder-v1.js?v=20261230-v202237c") && w.includes('function ensureMemberFinderScript()') && w.includes('function openMemberFinderWindow(tab)'));
  check('위젯 CSS/JS 캐시 키 20261230-v202237g(배치 44차)', w.includes("styles/beagu-bolly-widget-v1.css?v=20261230-v202237g") && w.includes("'/styles/beagu-bolly-widget-v1.css?v=20261230-v202237g'") && !w.includes('beagu-bolly-widget-v1.css?v=20261228-v202232b\'') && !w.includes('beagu-bolly-widget-v1.css?v=20261228-v202232b"'));

  check('② 위젯: 패널 머리 바로 아래 .beagu-bw-status-line (role=status · 기본 숨김)', w.includes('<div class="beagu-bw-status-line" id="beaguBwStatusLine" role="status" aria-live="polite" hidden></div>\n      <div class="beagu-bw-body"') && css.includes('.beagu-bw-status-line{') && css.includes('.beagu-bw-status-line::before{content:"💭"') && css.includes('.beagu-bw-status-line[hidden]{display:none!important}'));
  check('② 위젯: THINK_STAGES 4단계 + startWidgetThinking/stopWidgetThinking', w.includes("const THINK_STAGES = [['생각 중이에요', 0], ['학교 기록을 찾고 있어요', 1500], ['사실과 예상을 구별하고 있어요', 4200], ['조금 더 걸리고 있어요', 9000]];") && w.includes('function startWidgetThinking(stages)') && w.includes('function stopWidgetThinking()') && w.includes("root.classList.add('is-thinking');") && w.includes("panel.classList.add('is-thinking');"));
  check('② 위젯: 질문 답변 대기에서 시작·종료(답이 끝나면 숨김) + close 에서 정리', w.includes('        startWidgetThinking();\n        try {\n          await askBolly(text, botMsg, gen);\n        } finally {\n          stopWidgetThinking();\n        }') && w.includes('    stopWidgetThinking();\n    state.open = false;'));

  check('③ CSS: 만화 말풍선 꼬리 — 봇 왼쪽 ::before · 사용자 오른쪽 ::after', css.includes('.beagu-bw-msg.bot::before{content:"";position:absolute;left:-8px;bottom:7px;') && css.includes('.beagu-bw-msg.user::after{content:"";position:absolute;right:-8px;bottom:7px;'));
  check('③ CSS: @media (max-width:640px) 만화 창 — 3px 잉크 테두리·26px·#fffdf4·하드 그림자', /@media \(max-width:640px\)\{\s*\.beagu-bw-panel\{border:3px solid #17325c;border-radius:26px;background:#fffdf4;box-shadow:5px 7px 0 rgba\(23,50,92,\.24\)\}/.test(css));
  check('③ CSS: 모바일 봇/사용자 말풍선 굵은 테두리·꼬리·따뜻한 몸통(점무늬 cream)', css.includes('.beagu-bw-msg.bot{background:#fff;border:2.5px solid #17325c;border-bottom-left-radius:18px;box-shadow:3px 4px 0 rgba(23,50,92,.18);margin-left:4px}') && css.includes('.beagu-bw-msg.bot::before{left:-9px;bottom:8px;width:16px;height:16px;') && css.includes('.beagu-bw-msg.user{border:2.5px solid #17325c;border-bottom-right-radius:18px;') && css.includes('.beagu-bw-msg.user::after{right:-9px;bottom:8px;width:16px;height:16px;') && css.includes('background-color:#fff8e6;background-image:radial-gradient('));

  check('④ 위젯 JS: 전송 버튼 = 인라인 SVG 종이비행기(ICON_SEND), ➤ 제거', w.includes('const ICON_SEND = \'<svg viewBox="0 0 24 24" width="19" height="19"') && w.includes('>${ICON_SEND}</button>') && !w.includes('>➤</button>'));
  check('④ 위젯 CSS: .beagu-bw-send inline-flex 정중앙·padding 0·line-height 0 + SVG display:block', css.includes('.beagu-bw-send{flex:none;width:42px;height:42px;border-radius:50%;border:0;background:#18499b;color:#fff;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;line-height:0;overflow:hidden}') && css.includes('.beagu-bw-send svg{display:block;width:19px;height:19px;margin:0}'));

  // ⑤ 회원번호 찾기 3갈래
  check('⑤ 위젯: 「회원번호 찾기」 칩(code) → 단순 코드 카드 대신 3갈래 안내 + 전용 창', w.includes("if (act === 'code') {\n      pushUser('회원번호 찾기');\n      openMemberFindGuide();\n      render();\n      openMemberFinderWindow('code');\n      return;\n    }") && !w.includes("codeAsk: true, codeStatus: '', codeError: false, codeDraft: '' }"));
  check('⑤ 위젯: 3갈래 안내 문구 — ① 적립코드 ② 옛 초대링크+같은 기기만 ③ 참여 학교·시기 새 Lv.2 발급', w.includes("① 적립코드(2로 시작하는 번호)를 알고 있다면 → 적립코드로 바로 로그인하고 내 회원번호를 확인해요.") && w.includes("② 예전 회원번호를 되찾는다면 → 그때 보낸 옛 초대링크를 같은 기기·브라우저에서 입력할 때만 기존 번호를 찾을 수 있어요.") && w.includes("③ 번호를 기억하지 못해 새로 받는다면 → 설문에 참여한 학교·시기를 확인한 뒤 새 Lv.2 회원번호를 발급해 드려요."));
  check('⑤ 위젯: 갈래별 칩(find-code · find-legacy · find-school) · 흐름 연결', w.includes("{ label: '① 🔑 적립코드로 로그인', act: 'find-code' }") && w.includes("{ label: '② 🔗 옛 초대링크로 기존 번호 찾기', act: 'find-legacy' }") && w.includes("{ label: '③ 🪪 참여 학교·시기로 새 발급', act: 'find-school' }") && w.includes("if (act === 'find-code') { openMemberFinderWindow('code'); return; }") && w.includes("if (act === 'find-legacy') { openMemberFinderWindow('legacy'); return; }") && w.includes("if (act === 'find-school') { pushUser('참여 학교·시기로 새 회원번호 발급'); openLostFlow(''); render(); return; }"));
  check('⑤ 위젯: 질문 「회원번호 찾기」도 member_find 로 분류 → 같은 안내+전용 창', w.includes('function memberFindText(text)') && w.includes("if (memberFindText(t)) return 'member_find';") && w.includes("} else if (kind === 'member_find') {\n        openMemberFindGuide();\n        render();\n        openMemberFinderWindow('code');"));
  check('⑤ 위젯: 재발급 흐름 문구가 새 Lv.2 회원번호 발급임을 명시', w.includes('확인해서 새 Lv.2 회원번호를 발급해 드려요.'));
  check('⑤ 위젯: 전용 창 클릭·Esc 가 위젯 패널을 닫지 않는다', w.includes("if (finder && finder.contains(event.target)) return;") && w.includes("if (finder && !finder.hidden) return; // v2.02.32b: 「회원번호 찾기」 창이 열려 있으면 그 창만 닫는다") && w.includes("typeof document.getElementById === 'function' ? document.getElementById('beaguMemberFinder') : null"));

  const finder = read('js/beagu-member-finder-v1.js');
  check('⑤ 전용 창: 3탭 ① 적립코드 ② 옛 초대링크(같은 기기에서만 기존 번호) ③ 새 회원번호(참여 학교·시기 · 새 발급)', finder.includes('① 적립코드<small>확인·로그인</small>') && finder.includes('② 옛 초대링크<small>같은 기기에서만 기존 번호</small>') && finder.includes('③ 새 회원번호<small>참여 학교·시기 · 새 발급</small>'));
  check('⑤ 전용 창 ②: 기존 회원번호 찾기는 옛 초대링크+같은 기기일 때만', finder.includes('② 옛 초대링크 + 같은 기기 — 기존 회원번호 찾기') && finder.includes('설문에 응했던 이 기기·브라우저</b>에서, 그때 보냈던 옛 초대링크를 함께 입력할 때만 되찾을 수 있어요.') && finder.includes("DEVICE_MISMATCH = '설문에 응했던 기기와 브라우저로 접속해 주세요.'"));
  check('⑤ 전용 창 ③: 참여 학교·시기는 새 Lv.2 회원번호 발급임을 명확히', finder.includes('③ 참여 학교·시기 — 새 Lv.2 회원번호 발급') && finder.includes('확인해서 <b>새 Lv.2 회원번호를 발급</b>해 드려요. (기존 번호를 찾는 것이 아니라 새로 발급해요.)'));
  check('⑤ 전용 창 탭 순서 DOM: Code → Legacy → School', finder.indexOf('id="beaguMfTabCode"') < finder.indexOf('id="beaguMfTabLegacy"') && finder.indexOf('id="beaguMfTabLegacy"') < finder.indexOf('id="beaguMfTabSchool"'));
  check('⑤ 로더 키: 공지 스크립트·home 팝업·위젯 모두 finder v=20261228-v202232b', read('js/beagu-home-notice-public-v1.js').includes('js/beagu-member-finder-v1.js?v=20261230-v202237c') && read('js/beagu-member-fix-popup-v1.js').includes("const FINDER_SRC = 'js/beagu-member-finder-v1.js?v=20261230-v202237c';"));
}

// ── 스킨 모듈(비기본 스킨도 깜빡임·노트북) ─────────────────────────────────
{
  const skins = read('js/beagu-bolly-skins-v1.js');
  check('스킨: 눈 .bolly-eye 그룹 + 안경 + 피클식 노트북(배치 44차)', skins.includes("return '<g class=\"bolly-eye\"><circle cx=\"47\" cy=\"54\" r=\"3.8\"") && skins.includes('function glasses(skin)') && skins.includes('function laptopSvg(lidFill, wrap)') && skins.includes("ornament(s) + laptopSvg('url(#bs-lid-' + s.id + ')')"));
  for (const p of ['school-qa.html', 'index.html', 'store.html', 'teacher-bolly-toss.html']) {
    check(p + ': 스킨 로더 키 20261230-v202237g(배치 44차)', read(p).includes('js/beagu-bolly-skins-v1.js?v=20261230-v202237g') && !read(p).includes('beagu-bolly-skins-v1.js?v=20261226-v202228'));
  }
}

// ── 캐시 키 ───────────────────────────────────────────────────────────────
{
  const withWidget = htmlFiles.filter(f => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202237c'));
  const withNotice = htmlFiles.filter(f => read(f).includes('js/beagu-home-notice-public-v1.js?v=20261230-v202237c'));
  check('캐시 키: 위젯 JS 로더 45쪽 · 공지 스크립트 40쪽 · home 팝업 1쪽(v202233 핫픽스)', withWidget.length === 45 && withNotice.length === 40 && read('home.html').includes('js/beagu-member-fix-popup-v1.js?v=20261230-v202237c'), { withWidget: withWidget.length, withNotice: withNotice.length });
  check('캐시 키: 옛 키(위젯 JS·공지·팝업) 남지 않음', !htmlFiles.some(f => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261228-v202232b"') || read(f).includes('js/beagu-home-notice-public-v1.js?v=20261228-v202232b"') || read(f).includes('js/beagu-member-fix-popup-v1.js?v=20261228-v202233"') || read(f).includes('js/beagu-member-fix-popup-v1.js?v=20261228-v202232b"')));
}

console.log('PASS v202232b local batch 31 — 볼리 깜빡임·노트북·상태 요약·모바일 만화 대화창·종이비행기·회원번호 찾기 3갈래 (' + pass + ' checks, fail ' + fail + ')');
process.exit(fail ? 1 : 0);
