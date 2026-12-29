// v2.02.33e 로컬 배치 36차 계약 테스트 — 관리자 지시 #134 · #2608 (로컬 수정·정오 통합 배포 대기)
//  #134  회원증 「🎮 게임 · 체류는 경험치가 없어요.」 안내 삭제
//  #2608 ① 노트북(기기) 클릭=pointerdown 토스 유지 · 토스 중 생각 중 볼리(노트북) 클릭은 무시(공이 튕기지도, 상태를 방해하지도 않게)
//         ② 토스 게임 중 채팅방의 추천·후속 질문 칩 잠금(disabled + pointer-events none), 게임이 닫히면 해제
//         ③ 응답 대기 중 채팅 말풍선은 점(…) 애니메이션만 — 말은 볼리 상태 요약이 한다 (위젯 포함)
//         ④ 볼리가 노트북을 들여다보는(노트북 뒤에서 빼꼼히 내다보는) 구도로 노트북 그림 교체 — 페이지·스킨·위젯
'use strict';
const fs = require('fs'), path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; } else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 300) : '')); } };
const KEY = '20261228-v202233e';
const SKIN_KEY = '20261229-v202234a';

const pages = ['school-qa.html', 'index.html'];
const mc = read('member-card.html');
const mcCss = read('styles/beagu-member-card-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const skins = read('js/beagu-bolly-skins-v1.js');
const toss = read('js/beagu-bolly-toss-v1.js');

// ── #134 회원증 안내 문구 삭제 ───────────────────────────────────────────────
check('#134 member-card 에서 「🎮 게임 · 체류는 경험치가 없어요.」 삭제', !mc.includes('게임 · 체류는 경험치가 없어요') && !mc.includes('beagu-mc-earn-note'));
check('#134 회원증 CSS 의 .beagu-mc-earn-note 규칙 삭제', !mcCss.includes('.beagu-mc-earn-note'));
check('#134 경험치 모으는 방법 4버튼은 그대로', mc.includes('id="memberCardExpEarn"') && mc.includes('설문 1~6스테이지') && mc.includes('동료 설문 초대') && mc.includes('동료 사이트 초대') && mc.includes('적립코드') && mc.includes('최대 +320 EXP'));

// ── #2608 ① 노트북(기기) 클릭 토스 유지 · 토스 중 노트북 그림 클릭 무시 ─────────
check('#2608① 데스크탑(노트북) pointerdown 토스 유지(배치35 #131) — touch 분기 그대로',
  toss.includes('el.addEventListener("pointerdown", (event) => {\n          if (event.pointerType === "touch") return;\n          if (event.pointerType === "mouse" && typeof event.button === "number" && event.button !== 0) return;') &&
  toss.includes('if (touchMode) {') && toss.includes('event.preventDefault();\n          lastMouseDownAt = nowMs();\n          bump();'));
for (const page of pages) {
  const h = read(page);
  check(page + ': 토스 중 #bolly-avatar(노트북 그림) 클릭은 인사 웃음·생각 중 해제를 하지 않고 무시',
    h.includes('if (bollyAvatarButton) bollyAvatarButton.addEventListener("click", () => {\n  // v2.02.33e(관리자 지시 #2608): 토스 게임 중에는 생각 중인 볼리(노트북)를 눌러도 공이 튕기지 않고 게임·생각 중 상태를 방해하지 않는다.\n  if (tossGameActive()) return;\n  bollyLaughBriefly();\n});'));
  check(page + ': 공개 페이지에 운영자 이름(석담) 없음', !h.includes('석담'));
}

// ── #2608 ② 토스 중 채팅방 칩 잠금 ───────────────────────────────────────────
for (const page of pages) {
  const h = read(page);
  check(page + ': CSS — .chat.toss-active 칩 비활성(pointer-events none · 흐림)',
    h.includes('.chat.toss-active .examples button,\n  .chat.toss-active .follow-up-chip,\n  .chat.toss-active #today-ask { pointer-events: none; opacity: .45; filter: grayscale(.35); }'));
  check(page + ': setChatChipsTossLocked — 칩 disabled + aria-disabled + chat.toss-active 토글',
    h.includes('function setChatChipsTossLocked(locked) {\n  const on = locked === true;\n  chatChipsTossLocked = on;\n  if (chatView) chatView.classList.toggle("toss-active", on);') &&
    h.includes('const chips = document.querySelectorAll("#chat-view .examples button, #chat-view .follow-up-chip, #chat-view #today-ask");') &&
    h.includes('if (on) { chips[i].disabled = true; chips[i].setAttribute("aria-disabled", "true"); }\n      else { chips[i].disabled = false; chips[i].removeAttribute("aria-disabled"); }'));
  check(page + ': 게임을 열 때 잠그고(tossGameOpen), 닫을 때(remove·ended) 푼다',
    h.includes('  setChatChipsTossLocked(true);\n  if (tossGameActive()) {') &&
    h.includes('  if (!tossCtrl) { tossGameRemove(); return null; }\n  setChatChipsTossLocked(true);\n  return tossCtrl;\n}') &&
    h.includes('  tossHost = null;\n  setChatChipsTossLocked(false);\n}\nfunction tossGameEnded()') &&
    h.includes('  setChatChipsTossLocked(false);\n}\nfunction tossGameLabel'));
  check(page + ': 게임 중 새로 그려진 칩(후속 질문·예시 칩)에도 잠금 적용 + 클릭 가드',
    h.includes('      btn.addEventListener("click", () => {\n        if (chatChipsTossLocked) return;\n        if (meta) trackFollowupClick(meta, item.question.trim());') &&
    h.includes('      applyChatChipTossLock(btn);\n      wrap.appendChild(btn);') &&
    h.includes('  button.appendChild(label);\n  applyChatChipTossLock(button);\n  return button;\n}'));
}
check('위젯: 토스 중 root.is-toss-on + .beagu-bw-chip 잠금(CSS·클릭 가드)',
  widget.includes("try { root.classList.add('is-toss-on'); } catch (_) {}") &&
  widget.includes("if (widgetTossActive() && event.target.closest('.beagu-bw-chip')) return;") &&
  widgetCss.includes('.beagu-bw-root.is-toss-on .beagu-bw-chip{pointer-events:none;opacity:.45;filter:grayscale(.35)}'));

// ── #2608 ③ 대기 중 채팅 말풍선은 점(…) 애니메이션만 ─────────────────────────
for (const page of pages) {
  const h = read(page);
  check(page + ': startPendingStages — 말풍선에 pending-stage 글자 없이 점(pending-dots)만',
    h.includes('function startPendingStages(pending, question) {') &&
    !h.includes('label.textContent = stages[0];') &&
    !h.includes('"질문을 읽고 있어요"') && !h.includes('"공개된 조사 자료에서 관련 항목을 찾고 있어요"') &&
    h.includes('  const dots = document.createElement("span");\n  dots.className = "pending-dots";\n  dots.setAttribute("aria-hidden", "true");\n  dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));\n  line.append(dots);\n  pending.append(line);'));
  check(page + ': 단계 말은 볼리 상태 요약(setBollyStatusLine)이 계속 맡는다 · sr-only 라벨 유지',
    h.includes('srLabel.textContent = "볼리가 답변을 준비하고 있어요";') &&
    h.includes('setBollyStatusLine(statusLines[i + 1] || text);') &&
    h.includes('setBollyStatusLine(/연결/.test(text) ? "연결을 다시 확인하고 있어요" : "다시 찾고 있어요");') &&
    h.includes('["생각 중이에요", "학교 기록을 찾고 있어요", "사실과 예상을 구별하고 있어요", "조금 더 걸리고 있어요"]') &&
    h.includes('["생각 중이에요", "답을 고르고 있어요", "조금만 더 기다려 주세요"]'));
}
check('위젯: 대기 말풍선 thinking 도트(점 3개) + sr-only, ask 대기 메시지에 thinking: true',
  widget.includes('const botMsg = pushBot({ text: \'볼리가 생각하는 중이에요…\', pending: true, thinking: true });') &&
  widget.includes("const botText = m.pending && m.thinking\n      ? '<span class=\"beagu-bw-typing\" aria-hidden=\"true\"><i></i><i></i><i></i></span><span class=\"beagu-bw-sr-only\">볼리가 답변을 준비하고 있어요</span>'") &&
  widgetCss.includes('.beagu-bw-typing{display:inline-flex;align-items:center;gap:4px;padding:2px 0}') &&
  widgetCss.includes('@keyframes beaguBwTypingDot'));

// ── #2608 ④ 볼리가 노트북을 보고 있다(노트북 뒤에서 내다보는 구도) ─────────────
const PAGE_LAPTOP = '<g class="bolly-laptop" aria-hidden="true"><g class="bolly-laptop-inner"><path d="M36.5 66h47a5 5 0 0 1 4.9 4.3l5.6 26.1a4 4 0 0 1-3.9 4.9H31.9a4 4 0 0 1-3.9-4.9l5.6-26.1A5 5 0 0 1 36.5 66z" fill="#3b5578" stroke="#17325c" stroke-width="2.2" stroke-linejoin="round"/>';
for (const page of pages) {
  const h = read(page);
  check(page + ': 아바타 노트북 = 노트북 뒤판(위가 좁은 사다리꼴) + 배구공 로고 + 받침 — 화면(e6f4ff)·코드 줄이 앞을 향하지 않는다',
    h.includes('<use id="bolly-face" href="#face-hello"/><g class="bolly-laptop" aria-hidden="true">') &&
    h.includes(PAGE_LAPTOP) &&
    h.includes('<circle cx="65" cy="91" r="5.2" fill="#eef3fa" stroke="#17325c" stroke-width="1.4"/>') &&
    h.includes('<path class="bolly-code-line b1" d="M45 72.5h11"/><path class="bolly-code-line b2" d="M45 76.5h18"/><path class="bolly-code-line b3" d="M45 80.5h7"/>') &&
    !h.includes('<rect x="46.8" y="81.8" width="26.4" height="12.4" rx="1.8" fill="#e6f4ff"/>') &&
    h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }'));
}
check('스킨(svgString) 노트북도 같은 구도 — bolly-laptop-inner + 코드 줄 3개',
  skins.includes('<g class="bolly-laptop" aria-hidden="true"><g class="beagu-bw-laptop-inner bolly-laptop-inner"><path d="M36.5 66h47a5 5 0 0 1 4.9 4.3l5.6 26.1a4 4 0 0 1-3.9 4.9H31.9a4 4 0 0 1-3.9-4.9l5.6-26.1A5 5 0 0 1 36.5 66z"') &&
  skins.includes('<path class="beagu-bw-code-line bolly-code-line b1" d="M45 72.5h11"/><path class="beagu-bw-code-line bolly-code-line b2" d="M45 76.5h18"/><path class="beagu-bw-code-line bolly-code-line b3" d="M45 80.5h7"/>') &&
  !skins.includes('<rect x="46.8" y="81.8" width="26.4" height="12.4" rx="1.8" fill="#e6f4ff"/>'));
check('위젯 LAPTOP_SVG 도 같은 구도(MASCOT·MASCOT_MINI 공용)',
  widget.includes('const LAPTOP_SVG = `<g class="bolly-laptop" aria-hidden="true"><g class="beagu-bw-laptop-inner"><path d="M38 70h40a5 5 0 0 1 4.9 4.3l4.6 22.4a4 4 0 0 1-3.9 4.9H32.4a4 4 0 0 1-3.9-4.9l4.6-22.4A5 5 0 0 1 38 70z"') &&
  widget.includes('<path class="beagu-bw-code-line b1" d="M44.5 75.8h10"/><path class="beagu-bw-code-line b2" d="M44.5 79.4h16"/><path class="beagu-bw-code-line b3" d="M44.5 83h7"/>') &&
  !widget.includes('<rect x="46.4" y="79.4" width="23.2" height="11.2" rx="1.6" fill="#e6f4ff"/>') &&
  (widget.match(/\$\{LAPTOP_SVG\}/g) || []).length === 2);

// ── 캐시 키 ────────────────────────────────────────────────────────────────
const htmlFiles = fs.readdirSync(path.join(__dirname, '..')).filter((f) => f.endsWith('.html'));
check('캐시 키: 위젯 JS 20261230-v202237c — 45쪽', htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202237c')).length === 45);
check('캐시 키: 위젯 CSS ' + KEY + ' — 위젯 JS 안 2곳(절대·상대 경로)', widget.includes('/styles/beagu-bolly-widget-v1.css?v=' + KEY) && widget.includes("'styles/beagu-bolly-widget-v1.css?v=" + KEY + "'"));
check('캐시 키: 회원증 CSS ' + KEY + ' — member-card.html·store.html', mc.includes('styles/beagu-member-card-v1.css?v=' + KEY) && read('store.html').includes('styles/beagu-member-card-v1.css?v=' + KEY));
check('캐시 키: 스킨 JS ' + KEY + ' — index·school-qa·store·teacher-bolly-toss + 위젯 지연 로더',
  ['index.html', 'school-qa.html', 'store.html', 'teacher-bolly-toss.html'].every((p) => read(p).includes('js/beagu-bolly-skins-v1.js?v=' + SKIN_KEY)) &&
  widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + KEY + "'") &&
  !widget.includes('beagu-bolly-skins-v1.js?v=20261226-v202228'));
check('캐시 키: 토스 엔진·CSS 는 변경 없음(20261228-v202233d / 20261228-v202231c)',
  read('index.html').includes('js/beagu-bolly-toss-v1.js?v=20261228-v202233d') &&
  read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') &&
  widget.includes('/js/beagu-bolly-toss-v1.js?v=20261228-v202233d'));
check('옛 키(33d 위젯·33b 위젯 CSS·33b 회원증 CSS·32b 스킨) 남지 않음',
  !htmlFiles.some((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261228-v202233d') || read(f).includes('js/beagu-bolly-skins-v1.js?v=20261228-v202232b')) &&
  !widget.includes('beagu-bolly-widget-v1.css?v=20261228-v202233b') &&
  !mc.includes('beagu-member-card-v1.css?v=20261228-v202233b') && !read('store.html').includes('beagu-member-card-v1.css?v=20261228-v202233b'));

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS: v2.02.33e local batch 36 contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
