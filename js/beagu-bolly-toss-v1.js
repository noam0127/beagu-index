/* v2.02.19 · 볼리 토스 미니게임 — 떨어지는 볼리 한 마리를 쳐서 계속 띄우는 한-공 토스 (v2.02.21: 모바일 보조 입력)
 * v2.02.30d: opts.floorLabel — 독립 게임 페이지(teacher-bolly-toss.html)처럼 채팅창이 없는 화면에서는 바닥 이름을 바꿔 쓴다(기본 "하단 채팅창").
 * v2.02.31c: 손맛 얇은 업그레이드 — 조작(터치/클릭 한 번)·규칙·적립 계약은 그대로 두고 연출만 얹는다.
 *   · 아슬아슬 세이브: 바닥 경계 코앞에서 받아내면 볼리 위에 「나이스 세이브!」 한 줄이 잠깐 떴다 사라진다.
 *   · 템포: 랠리 타수(토스 10타마다 +4%, 최대 +20% 상한)가 오를수록 중력·가로 속도가 완만하게 빨라진다.
 *   · 찌부·표정: 칠 때마다 눌렸다 튕기는 squash & stretch 와 표정(idle → happy, 세이브는 놀란 toss)이 바뀐다
 *     (BeaguBollySkins 스킨이 적용돼 있으면 같은 스킨의 svgString(id, 표정)으로 그린다).
 *   · 빛 테두리: 10초 생존(배구공 기준) 또는 20타 이상이면 볼리 둘레에 옅은 글로우가 돈다.
 *   · 최고 기록: HUD에 「최고 N회」를 한 줄로 작게 보여 주고 localStorage에 저장, 기존 최고(1회 이상)를 처음 넘으면 「신기록!」 배지.
 *
 * - 석담님 지시(2026-12-25, qa 1157·1161):
 *   "배구토스게임에서 공을 하나로 줄여줘. 그 공은 상단의 볼리 이미지가 떨어져서 볼리를 때리는 걸로 하면 재밌을 것 같아.
 *    볼리를 때리면 좌, 우, 상단으로 불규칙하게 튀고, 하단 채팅창에 닿으면 지는 식으로 하면 좋을 것 같아.
 *    학생 두명 캐릭터는 삭제해줘."
 *   "여러 대화에서 대기가 걸리니 배구토스게임이 여러개가 나오는구나. 한 질문이 끝나도 채팅창이 살아있어서
 *    후속 질문을 할 수 있되 배구토스게임은 하나로 통일해서 계속 이어가는 걸로 해"
 * - v2.02.19: 공은 하나 — 위쪽의 볼리 이미지(둥근 볼리 얼굴) 한 마리가 떨어지고, 그 볼리를 치면 좌·우·상단으로
 *   불규칙하게 튕긴다. 학생 두 명(장갑 양손) 캐릭터는 없앴다.
 *     · ready  처음 열면 볼리가 위쪽에 떠서 첫 타격을 기다린다(가만히 있어도 지지 않는다).
 *     · live   볼리를 치면 시작 — 좌·우 벽과 위쪽 천장에 튕기며 떨어지고, 놓치면 계속 내려간다.
 *     · lost   볼리가 게임 영역 바닥(하단 채팅창 경계)에 닿으면 패배. 「다시 도전」 버튼으로 한 판 더.
 * - 제목줄 오른쪽 「종료하기」 버튼(.toss-end)은 모든 게임 창에 있다. 누르면 공이 날아가며 닫히고 opts.onEnd를 부른다.
 *   게임 창을 하나만 쓸지(단일 인스턴스)는 부르는 쪽(채팅 페이지·위젯)이 관리한다.
 * - 입력 엄격 분리: 데스크탑(마우스·키보드)은 click만, 모바일(터치 기기)은 pointerdown(터치)만. hover/mousemove 없음.
 * - v2.02.21: 모바일(터치 기기)에서도 외장 키보드·보조기기의 Enter/Space와 접근성 합성 click(detail=0)은
 *   토스 1회로 받는다. 터치 1회가 뒤따르는 호환 click은 포인터 종류·click detail·터치 시각(700ms)으로 걸러
 *   두 번 세지 않는다. 데스크탑 클릭·터치 전용 정책과 점수·한도·보상은 그대로다.
 * - 10초 이상 공을 놓치지 않고 버티면 배구공 1개 적립(beagu-level-api action=toss_award).
 *   하루 5개·최소 간격·Lv.0 상한(99개) 등 자격·한도 판단은 전부 서버가 한다. 이 화면은 서버가 준 결과만 보여 준다.
 * - 이 엔진은 화면만 그린다. 넘겨받은 container 안에만 게임판을 붙인다(전체 화면·좌측 메뉴를 덮지 않는다).
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.BeaguBollyToss && window.BeaguBollyToss.version === "v2.02.28") return;

  const NS = "http://www.w3.org/2000/svg";
  // v2.02.28i #1718: 발사 높이를 크게 올리고 체공 시간을 주기 위해 중력 900 → 430.
  const TOSS_GRAVITY = 430;
  const TOSS_SURVIVE_MS = 10000;
  // v2.02.31c: 손맛 업그레이드 상수 — 모두 상한이 있는 완만한 값(모바일에서 억울하지 않게).
  const TOSS_TEMPO_STEP_HITS = 10; // 토스 10타마다
  const TOSS_TEMPO_STEP = 0.04; // 4%씩
  const TOSS_TEMPO_MAX_STEPS = 5; // 최대 +20% 상한
  const TOSS_SAVE_RATIO = 0.28; // 바닥 경계까지 남은 틈이 볼 지름의 28% 이내면 아슬아슬 세이브
  const TOSS_GLOW_HITS = 20; // 20타 이상(또는 10초 생존)이면 빛 테두리
  const TOSS_BEST_KEY = "beagu-bolly-toss-best-v1"; // 기기별 내 최고 기록(토스 횟수)
  // v2.02.43(2026-12-31): 볼리 토스 풀세트 — 난이도별 물리 프리셋.
  //   gravity(중력) · speed(좌우 속도) · wind(가로 바람 흔들림 진폭) · saveRatio(아슬아슬 세이브 판정 폭) ·
  //   tempoStep/tempoMaxSteps(랠리 가속) · ceiling(천장 반발) · riseMin/riseMax(위로 솟는 비율).
  //   classic 은 지금까지 위젯·오버레이가 쓰던 물리 그대로다(opts.difficulty 를 주지 않으면 classic).
  const TOSS_DIFFICULTY = {
    classic: { key: "classic", label: "", gravity: 430, speed: 1, wind: 0, windFreq: 0.55, saveRatio: TOSS_SAVE_RATIO, tempoStep: TOSS_TEMPO_STEP, tempoMaxSteps: TOSS_TEMPO_MAX_STEPS, ceiling: 0.45, riseScale: 1 },
    easy: { key: "easy", label: "쉬움", gravity: 340, speed: 0.8, wind: 0, windFreq: 0.5, saveRatio: 0.36, tempoStep: 0.03, tempoMaxSteps: 4, ceiling: 0.52, riseScale: 1.06 },
    normal: { key: "normal", label: "보통", gravity: 430, speed: 1, wind: 60, windFreq: 0.55, saveRatio: 0.28, tempoStep: 0.04, tempoMaxSteps: 5, ceiling: 0.45, riseScale: 1 },
    hard: { key: "hard", label: "어려움", gravity: 530, speed: 1.18, wind: 140, windFreq: 0.75, saveRatio: 0.22, tempoStep: 0.05, tempoMaxSteps: 5, ceiling: 0.4, riseScale: 0.95 }
  };
  function resolveTossDifficulty(value) {
    if (value && typeof value === "object" && TOSS_DIFFICULTY[value.key]) return TOSS_DIFFICULTY[value.key];
    return TOSS_DIFFICULTY[String(value || "classic")] || TOSS_DIFFICULTY.classic;
  }
  // v20270101-gamefun: 손맛 업그레이드 — 완벽 타이밍(PERFECT/GOOD) 판정 · 콤보 · 마일스톤 · 합성 효과음.
  //   점수(토스 횟수)·기록·명예의 전당·적립 계약은 그대로 두고 연출과 피드백만 더한다.
  const TOSS_PERFECT_RATIO = 0.56; // 천장~바닥 사이에서 이 비율 아래로 내려온 볼리를 치면 PERFECT
  const TOSS_MILESTONES = {
    10: { title: "10토스 돌파!", praise: "손 풀렸어요" },
    20: { title: "20토스! 🥉 동메달 페이스", praise: "교무실 에이스!" },
    40: { title: "40토스! 🥈 은메달 페이스", praise: "손끝이 예술이에요!" },
    70: { title: "70토스! 🥇 금메달 페이스", praise: "오늘 결재는 다 했다!" },
    100: { title: "100토스! 🏆 전설 등반!", praise: "정년까지 거뜬해요!" }
  };
  function tossMilestone(hits) {
    if (TOSS_MILESTONES[hits]) return TOSS_MILESTONES[hits];
    if (hits > 100 && hits % 50 === 0) return { title: hits + "토스!", praise: "꺾이지 않는 손!" };
    return null;
  }
  // v2.02.32(석담님 2026-12-28 11:49): 볼리 토스 명예의 전당 + 트로피 — 이 기기의 최고 토스 기록 TOP 10 을 저장하고
  // 기록에 따라 트로피(20·40·70·100회)를 준다. 같은 화면(teacher-bolly-toss.html)과 기록 페이지(arcade-history.html?game=bolly_toss)가 이 키를 읽는다.
  const TOSS_HALL_KEY = "beagu-bolly-toss-hall-v1";
  const TOSS_HALL_LIMIT = 10;
  const TOSS_TROPHIES = [
    { at: 20, key: "bronze", icon: "🥉", name: "동메달 트로피" },
    { at: 40, key: "silver", icon: "🥈", name: "은메달 트로피" },
    { at: 70, key: "gold", icon: "🥇", name: "금메달 트로피" },
    { at: 100, key: "legend", icon: "🏆", name: "전설의 트로피" }
  ];
  function tossTrophy(hits) {
    const n = Math.max(0, Math.floor(Number(hits) || 0));
    let earned = null;
    for (const t of TOSS_TROPHIES) if (n >= t.at) earned = t;
    return earned;
  }
  function readTossHall() {
    try {
      const list = JSON.parse(localStorage.getItem(TOSS_HALL_KEY) || "[]");
      if (!Array.isArray(list)) return [];
      return list.filter((x) => x && Number.isSafeInteger(x.hits) && x.hits >= 1)
        .map((x) => ({ hits: x.hits, at: typeof x.at === "string" ? x.at : "" }))
        .sort((a, b) => b.hits - a.hits || String(a.at).localeCompare(String(b.at)))
        .slice(0, TOSS_HALL_LIMIT);
    } catch (_) { return []; }
  }
  // 한 판이 끝(바닥에 닿음)났을 때 그 판의 토스 횟수를 이 기기의 명예의 전당 TOP 10 에 남긴다.
  // 1회 미만은 남기지 않고, 순위권 밖이면 저장하지 않는다(저장된 기록은 최고 기록의 내림차순).
  function recordTossRound(hits, at) {
    const n = Math.floor(Number(hits) || 0);
    if (n < 1) return null;
    const hall = readTossHall();
    const entry = { hits: n, at: typeof at === "string" && at ? at : new Date().toISOString() };
    const next = hall.concat(entry).sort((a, b) => b.hits - a.hits || String(a.at).localeCompare(String(b.at))).slice(0, TOSS_HALL_LIMIT);
    const rank = next.findIndex((x) => x === entry) + 1;
    if (!rank) return null;
    try { localStorage.setItem(TOSS_HALL_KEY, JSON.stringify(next)); } catch (_) {}
    return { rank, best: next[0].hits, isBest: rank === 1 && next[0].hits === n, trophy: tossTrophy(next[0].hits), hall: next };
  }
  const TOSS_LEVEL_API = "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api";
  const TOSS_EXIT_AWARD_WAIT_MS = 1400;
  const TOSS_EXIT_ANIM_MS = 360;
  const TOSS_TOUCH_CLICK_GUARD_MS = 700; // v2.02.21: 터치 직후 따라오는 호환 click을 같은 토스로 보고 무시하는 시간
  const DEFAULT_STAGE_LABEL = "볼리가 답을 찾고 있어요";

  function svgNode(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    if (attrs) {
      for (const key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) node.setAttribute(key, String(attrs[key]));
      }
    }
    return node;
  }

  /* 둥근 볼리 이미지 — 채팅 상단의 볼리와 같은 얼굴(크림색 몸통·발그레한 볼·작은 미소)에 배구공 실밥을 옅게 넣었다.
     "상단의 볼리 이미지가 떨어져서 볼리를 때리는" 그 한 마리가 바로 이 볼리다. */
  let bollySeq = 0;
  function bollySvg(mood) {
    // v2.02.31c: 표정 — idle(가만히 웃는 얼굴) · happy(윙크+활짝, 타격 순간) · toss(동그란 눈+입 벌림, 아슬아슬 세이브 순간).
    // v2.02.28: 적용한 볼리 캐릭터 스킨이 있으면 토스 게임 볼리도 같은 스킨·표정으로 그린다.
    const expr = mood === "happy" ? "happy" : (mood === "toss" ? "toss" : "idle");
    try {
      const skins = window.BeaguBollySkins;
      if (skins && typeof skins.current === "function" && typeof skins.svgString === "function" && document.createElement) {
        const id = skins.current();
        if (id && id !== "bolly_base") {
          const wrap = document.createElement("span");
          wrap.className = "toss-bolly-skin";
          wrap.innerHTML = skins.svgString(id, expr);
          return wrap;
        }
      }
    } catch (_) {}
    bollySeq += 1;
    const gid = "toss-bolly-body-" + bollySeq;
    const root = svgNode("svg", { viewBox: "0 0 120 120", "aria-hidden": "true", focusable: "false" });
    const defs = svgNode("defs", {});
    const grad = svgNode("radialGradient", { id: gid, cx: "38%", cy: "30%", r: "80%" });
    grad.append(
      svgNode("stop", { offset: "0%", "stop-color": "#fffaf0" }),
      svgNode("stop", { offset: "55%", "stop-color": "#f7ecd9" }),
      svgNode("stop", { offset: "100%", "stop-color": "#ecdcc0" })
    );
    defs.append(grad);
    // v2.02.31c: 표정 3종 — 기본 볼리도 스킨(skins.svgString)의 idle/happy/toss 와 같은 얼굴로 그린다.
    let face;
    if (expr === "happy") {
      face = [
        svgNode("circle", { cx: 47, cy: 59, r: 4, fill: "#4a3f30" }),
        svgNode("circle", { cx: 48.6, cy: 57.4, r: 1.4, fill: "#ffffff" }),
        svgNode("path", { d: "M65 60 Q73 52 81 60", fill: "none", stroke: "#4a3f30", "stroke-width": 3.4, "stroke-linecap": "round" }),
        svgNode("path", { d: "M50 70 Q60 83 70 70 Q60 74 50 70Z", fill: "#4a3f30" })
      ];
    } else if (expr === "toss") {
      face = [
        svgNode("circle", { cx: 46, cy: 58, r: 5.2, fill: "#4a3f30" }),
        svgNode("circle", { cx: 74, cy: 58, r: 5.2, fill: "#4a3f30" }),
        svgNode("circle", { cx: 48, cy: 56, r: 1.6, fill: "#ffffff" }),
        svgNode("circle", { cx: 76, cy: 56, r: 1.6, fill: "#ffffff" }),
        svgNode("ellipse", { cx: 60, cy: 73, rx: 5, ry: 6, fill: "#4a3f30" })
      ];
    } else {
      face = [
        svgNode("circle", { cx: 47, cy: 59, r: 3.6, fill: "#4a3f30" }),
        svgNode("circle", { cx: 73, cy: 59, r: 3.6, fill: "#4a3f30" }),
        svgNode("circle", { cx: 48.3, cy: 57.7, r: 1.2, fill: "#ffffff" }),
        svgNode("circle", { cx: 74.3, cy: 57.7, r: 1.2, fill: "#ffffff" }),
        svgNode("path", { d: "M54 70 Q60 75.5 66 70", fill: "none", stroke: "#4a3f30", "stroke-width": 2.8, "stroke-linecap": "round" })
      ];
    }
    root.append(
      defs,
      svgNode("circle", { cx: 60, cy: 60, r: 52, fill: "url(#" + gid + ")" }),
      svgNode("path", { d: "M12 42 Q46 58 42 114", fill: "none", stroke: "#d9c8a6", "stroke-width": 2.4, "stroke-linecap": "round", opacity: ".55" }),
      svgNode("path", { d: "M46 8 Q64 34 108 28", fill: "none", stroke: "#d9c8a6", "stroke-width": 2.4, "stroke-linecap": "round", opacity: ".55" }),
      svgNode("ellipse", { cx: 40, cy: 34, rx: 17, ry: 10, fill: "#ffffff", opacity: ".55", transform: "rotate(-24 40 34)" }),
      svgNode("circle", { cx: 60, cy: 60, r: 52, fill: "none", stroke: "#e3d3b4", "stroke-width": 2 }),
      ...face,
      svgNode("ellipse", { cx: 37, cy: 68, rx: 6, ry: 4, fill: "#f4b8c4", opacity: ".8" }),
      svgNode("ellipse", { cx: 83, cy: 68, rx: 6, ry: 4, fill: "#f4b8c4", opacity: ".8" })
    );
    return root;
  }

  function tossToken() {
    try {
      const t = localStorage.getItem("beagu-level-session-v1") || localStorage.getItem("beagu-member-login-session-v2") || "";
      return /^[a-f0-9]{64}$/.test(t) ? t : "";
    } catch (_) { return ""; }
  }
  function tossRoundId() {
    let rand = "";
    try {
      rand = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join("");
    } catch (_) { rand = Math.floor(Math.random() * 1e10).toString(36); }
    return "tr-" + Date.now().toString(36) + "-" + rand;
  }
  function prefersReducedMotion() {
    try {
      return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (_) { return false; }
  }
  /* 입력 방식 엄격 분리: 터치 기기(모바일)는 터치로만, 데스크탑은 클릭(마우스·키보드)으로만. */
  function isTouchDevice() {
    try {
      if (typeof window.matchMedia !== "function") return false;
      return !!(window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches);
    } catch (_) { return false; }
  }
  function nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
  }

  function mount(container, options) {
    const opts = options || {};
    if (!container || typeof document.createElementNS !== "function") return null;
    const reduced = prefersReducedMotion();
    const touchMode = isTouchDevice();
    const overlay = opts.overlay === true;
    // v2.02.30d: 채팅창이 없는 독립 게임 페이지는 opts.floorLabel로 바닥 이름을 바꾼다(기본은 "하단 채팅창").
    const floorWord = typeof opts.floorLabel === "string" && opts.floorLabel ? opts.floorLabel : "하단 채팅창";
    // v2.02.43: 난이도 프리셋(기본 classic = 기존 위젯 물리 그대로) · autoRestart:false 면 한 판이 끝나고 멈춘다.
    const diff = resolveTossDifficulty(opts.difficulty);
    const allowAutoRestart = opts.autoRestart !== false;

    /* --- 게임 창 --- */
    const arena = document.createElement("div");
    arena.className = "toss-arena" + (opts.variant === "compact" ? " toss-arena--compact" : "") + (overlay ? " toss-arena--overlay" : "");
    arena.dataset.tossArena = "1";
    arena.setAttribute("role", "group");
    arena.setAttribute("aria-label", "볼리 토스 미니게임");

    const titlebar = document.createElement("div");
    titlebar.className = "toss-titlebar";
    const dots = document.createElement("span");
    dots.className = "toss-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
    const title = document.createElement("span");
    title.className = "toss-title";
    title.textContent = "볼리 토스";
    const titleSub = document.createElement("span");
    titleSub.className = "toss-title-sub";
    titleSub.textContent = touchMode ? "터치로 토스" : "클릭으로 토스";
    // v2.02.19: 게임 창마다 제목줄 오른쪽에 「종료하기」 버튼이 있다. 누르면 게임 창을 닫는다.
    const endBtn = document.createElement("button");
    endBtn.type = "button";
    endBtn.className = "toss-end";
    endBtn.dataset.tossEnd = "1";
    endBtn.setAttribute("aria-label", "토스 게임 종료하기");
    // v2.02.31d(2026-12-28): 오버레이(기본대화·AI대화)에서도 다른 안내 문구와 같은 「종료하기」로 통일한다.
    endBtn.textContent = "종료하기";
    titlebar.append(dots, title, titleSub, endBtn);

    const top = document.createElement("div");
    top.className = "toss-top";
    const bubble = document.createElement("p");
    bubble.className = "toss-bubble";
    const who = document.createElement("span");
    who.className = "toss-bubble-who";
    who.textContent = "볼리";
    // v2.02.33a(석담님 2026-12-28 13:00): 토스 게임 상단 안내 문구 — 「볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요」
    bubble.append(who, document.createTextNode("가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요"));
    top.append(bubble);

    /* 진행 문구 — 대기 중이면 점(…)을 함께 보여 준다. 부르는 쪽이 만든 stageLine이 있으면 그걸 쓴다. */
    let stageLine = opts.stageLine || null;
    let labelEl = null;
    let dotsEl = null;
    if (!stageLine) {
      stageLine = document.createElement("div");
      stageLine.className = "pending-line";
      labelEl = document.createElement("span");
      labelEl.className = "pending-stage";
      labelEl.textContent = opts.stageLabel || DEFAULT_STAGE_LABEL;
      dotsEl = document.createElement("span");
      dotsEl.className = "pending-dots";
      dotsEl.setAttribute("aria-hidden", "true");
      dotsEl.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
      stageLine.append(labelEl, dotsEl);
    } else {
      labelEl = typeof stageLine.querySelector === "function" ? stageLine.querySelector(".pending-stage") : null;
      dotsEl = typeof stageLine.querySelector === "function" ? stageLine.querySelector(".pending-dots") : null;
    }
    let waiting = opts.waiting === true;
    if (dotsEl && dotsEl.style) dotsEl.style.display = waiting ? "" : "none";
    top.append(stageLine);

    const stage = document.createElement("div");
    stage.className = "toss-stage";
    stage.dataset.tossStage = "1";
    // 게임 영역 바닥 = 하단 채팅창 경계. 볼리가 여기에 닿으면 패배.
    const floor = document.createElement("div");
    floor.className = "toss-floor";
    floor.setAttribute("aria-hidden", "true");
    const floorLabel = document.createElement("span");
    floorLabel.className = "toss-floor-label";
    floorLabel.textContent = "하단 채팅창";
    if (opts.floorLabel) floorLabel.textContent = opts.floorLabel;
    floor.append(floorLabel);
    stage.append(floor);
    // v2.02.31c: 아슬아슬 세이브 한 줄 — 바닥 경계 코앞에서 받아낼 때만 볼리 위에 잠깐 뜬다.
    const saveEl = document.createElement("span");
    saveEl.className = "toss-save";
    saveEl.setAttribute("aria-hidden", "true");
    saveEl.textContent = "나이스 세이브!";
    stage.append(saveEl);
    // v20270101-gamefun: 판정·콤보·마일스톤·파티클 레이어 (모두 장식용, aria-hidden).
    const comboEl = document.createElement("span");
    comboEl.className = "toss-combo";
    comboEl.setAttribute("aria-hidden", "true");
    const judgeEl = document.createElement("span");
    judgeEl.className = "toss-judge";
    judgeEl.setAttribute("aria-hidden", "true");
    const milestoneEl = document.createElement("span");
    milestoneEl.className = "toss-milestone";
    milestoneEl.setAttribute("aria-hidden", "true");
    const burstEl = document.createElement("span");
    burstEl.className = "toss-burst";
    burstEl.setAttribute("aria-hidden", "true");
    stage.append(comboEl, judgeEl, milestoneEl, burstEl);

    const bottom = document.createElement("div");
    bottom.className = "toss-bottom";
    const hud = document.createElement("p");
    hud.className = "toss-hud";
    const timeEl = document.createElement("span");
    timeEl.className = "toss-time";
    timeEl.textContent = "0.0초";
    const hitsEl = document.createElement("span");
    hitsEl.className = "toss-hits";
    hitsEl.textContent = "토스 0회";
    // v2.02.31c: 내 최고 기록(토스 횟수) 한 줄 — localStorage에 저장, 기존 최고를 넘으면 「신기록!」 배지.
    const bestEl = document.createElement("span");
    bestEl.className = "toss-best";
    bestEl.textContent = "최고 0회";
    const goalEl = document.createElement("span");
    goalEl.className = "toss-goal";
    goalEl.textContent = "· 10초 넘기면 배구공 +1";
    hud.append(timeEl, document.createTextNode(" / 10초 · "), hitsEl, document.createTextNode(" · "), bestEl, document.createTextNode(" "), goalEl);
    const recordEl = document.createElement("span");
    recordEl.className = "toss-record";
    recordEl.setAttribute("aria-hidden", "true");
    recordEl.textContent = "신기록!";
    const status = document.createElement("p");
    status.className = "toss-status is-plain";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = touchMode ? "볼리를 톡톡 터치해서 시작하세요." : "볼리를 클릭해서 시작하세요.";
    const restartBtn = document.createElement("button");
    restartBtn.type = "button";
    restartBtn.className = "toss-restart";
    restartBtn.dataset.tossRestart = "1";
    restartBtn.textContent = "다시 도전";
    restartBtn.style.display = "none";
    bottom.append(hud, status, restartBtn);
    stage.append(recordEl);

    arena.append(titlebar, top, stage, bottom);
    container.appendChild(arena);

    /* --- 상태 --- */
    const doll = { el: null, x: 0, y: 0, vx: 0, vy: 0 };
    let stageW = 300;
    let stageH = 200;
    let floorY = 110;
    let ballSize = 84;
    let raf = 0;
    let stopped = false;
    let exiting = false;
    let exitPromise = null;
    let last = 0;
    let state = "ready"; /* ready → live → lost */
    let hits = 0;
    let surviveFrom = 0;
    let awardedThisStretch = false;
    let dailyExhausted = false;
    let awardInFlight = null;
    let awardCount = 0;
    let bumpTimer = 0;
    let resizeObserver = null;
    let endRequested = false;
    let autoRestartTimer = 0;
    let returning = false;
    // v2.02.31c: 손맛 업그레이드 상태 — 최고 기록 · 신기록 배지(한 판에 한 번) · 글로우 · 세이브 수
    let best = 0;
    try {
      const saved = parseInt(localStorage.getItem(TOSS_BEST_KEY), 10);
      if (isFinite(saved) && saved > 0) best = saved;
    } catch (_) {}
    bestEl.textContent = "최고 " + best + "회";
    let recordShown = false;
    let glowLit = false;
    let saves = 0;
    let saveTimer = 0;
    let recordTimer = 0;
    let currentMood = "idle";
    // v20270101-gamefun: 판정·콤보 상태 + 합성 효과음(파일 없음, 첫 사용자 조작 뒤에만 생성)
    let combo = 0, bestCombo = 0, perfects = 0, judgment = "";
    let judgeTimer = 0, milestoneTimer = 0;
    let soundOn = opts.sound !== false;
    let audioCtx = null;
    function ensureAudio() {
      if (!soundOn) return null;
      if (audioCtx) {
        if (audioCtx.state === "suspended") { try { const p = audioCtx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
        return audioCtx;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        if (audioCtx.state === "suspended") { const p = audioCtx.resume(); if (p && p.catch) p.catch(() => {}); }
      } catch (_) { audioCtx = null; }
      return audioCtx;
    }
    function sfxNote(freq, dur, type, vol, delay, slide) {
      if (!soundOn || document.hidden) return;
      const ctx = ensureAudio();
      if (!ctx) return;
      try {
        const t = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, t);
        if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
        gain.gain.setValueAtTime(.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol || .04, t + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + dur + .03);
      } catch (_) {}
    }
    function sfxChord(freqs, gap, dur, vol) {
      for (let i = 0; i < freqs.length; i++) sfxNote(freqs[i], dur, "triangle", vol, i * gap);
    }
    function showCombo() {
      if (!comboEl) return;
      if (combo >= 2) {
        comboEl.textContent = "🔥 " + combo + "콤보";
        comboEl.classList.add("is-show");
        if (comboEl.dataset) comboEl.dataset.tier = combo >= 30 ? "3" : combo >= 15 ? "2" : "1";
      } else comboEl.classList.remove("is-show");
    }
    function showJudge(grade, text, cx, cy) {
      if (!judgeEl) return;
      judgeEl.textContent = text;
      judgeEl.dataset.kind = grade;
      judgeEl.style.left = Math.round(Math.max(30, Math.min(stageW - 30, cx))) + "px";
      judgeEl.style.top = Math.round(Math.max(24, cy)) + "px";
      judgeEl.classList.remove("is-show");
      void judgeEl.offsetWidth;
      judgeEl.classList.add("is-show");
      clearTimeout(judgeTimer);
      judgeTimer = setTimeout(() => { if (judgeEl) judgeEl.classList.remove("is-show"); }, 560);
    }
    function showMilestone(stone) {
      if (!milestoneEl) return;
      milestoneEl.textContent = stone.title + " · " + stone.praise;
      milestoneEl.classList.remove("is-show");
      void milestoneEl.offsetWidth;
      milestoneEl.classList.add("is-show");
      clearTimeout(milestoneTimer);
      milestoneTimer = setTimeout(() => { if (milestoneEl) milestoneEl.classList.remove("is-show"); }, 1560);
      if (stage && stage.classList) {
        stage.classList.remove("is-shake");
        void stage.offsetWidth;
        stage.classList.add("is-shake");
      }
    }
    function tossBurst(cx, cy, n) {
      if (!burstEl) return;
      burstEl.textContent = "";
      const colors = ["#ffd76a", "#7be3ca", "#ff9d7a", "#9fd7ff", "#ffffff"];
      for (let i = 0; i < n; i++) {
        const dot = document.createElement("i");
        const a = (Math.PI * 2 * i) / n + Math.random() * .4;
        const d = 34 + Math.random() * 46;
        dot.style.left = Math.round(cx) + "px";
        dot.style.top = Math.round(cy) + "px";
        dot.style.background = colors[i % colors.length];
        if (dot.style.setProperty) {
          dot.style.setProperty("--dx", (Math.cos(a) * d).toFixed(1) + "px");
          dot.style.setProperty("--dy", (Math.sin(a) * d - 14).toFixed(1) + "px");
        }
        dot.style.animationDelay = (i % 4) * 18 + "ms";
        burstEl.append(dot);
      }
    }
    // v2.02.43: 가로 바람 — 난이도 normal·hard 에서만 좌우로 완만하게 흔든다(classic·easy 는 0).
    let windPhase = 0;
    let windNow = 0;

    function tempoScale() {
      const steps = Math.min(diff.tempoMaxSteps, Math.floor(hits / TOSS_TEMPO_STEP_HITS));
      return 1 + steps * diff.tempoStep;
    }
    function saveZone() {
      return Math.max(18, Math.round(ballSize * diff.saveRatio));
    }
    function setGlow(on) {
      glowLit = on === true;
      if (!doll.el) return;
      if (glowLit) doll.el.classList.add("is-glow");
      else doll.el.classList.remove("is-glow");
    }
    /* v2.02.31c: 표정 바꿈 — 볼리를 다시 그리지 않고 같은 버튼 안의 얼굴만 갈아 끼운다(스킨 호환). */
    function setMood(mood) {
      if (!doll.el) return;
      currentMood = mood === "happy" ? "happy" : (mood === "toss" ? "toss" : "idle");
      doll.el.textContent = "";
      doll.el.append(bollySvg(mood));
    }
    function showSave(cx) {
      saves += 1;
      if (saveEl) {
        const left = Math.min(stageW - 48, Math.max(48, Math.round(cx)));
        saveEl.style.left = left + "px";
        saveEl.style.top = Math.round(Math.max(26, doll.y - 4)) + "px";
        saveEl.classList.remove("is-show");
        void saveEl.offsetWidth;
        saveEl.classList.add("is-show");
      }
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { if (saveEl) saveEl.classList.remove("is-show"); }, 1000);
    }
    function showRecord() {
      if (!recordEl) return;
      recordEl.classList.remove("is-show");
      void recordEl.offsetWidth;
      recordEl.classList.add("is-show");
      clearTimeout(recordTimer);
      recordTimer = setTimeout(() => { if (recordEl) recordEl.classList.remove("is-show"); }, 1600);
    }

    function readBallSize() {
      let px = 0;
      try { px = parseFloat(getComputedStyle(stage).getPropertyValue("--toss-ball")); } catch (_) { px = 0; }
      if (!px || !isFinite(px)) px = 84;
      return px;
    }
    function maxX() { return Math.max(0, stageW - ballSize); }
    function measure() {
      if (stopped) return;
      stageW = Math.max(220, Math.round(stage.clientWidth || stageW || 300));
      stageH = Math.max(140, Math.round(stage.clientHeight || stageH || 200));
      ballSize = readBallSize();
      const floorTop = floor.offsetTop || (stageH - 24);
      floorY = Math.max(40, Math.min(stageH - ballSize, floorTop - ballSize));
      if (doll.el) {
        doll.x = Math.min(maxX(), Math.max(0, doll.x));
        doll.y = Math.min(floorY, Math.max(0, doll.y));
        place();
      }
    }
    function place() {
      if (!doll.el || exiting) return;
      doll.el.style.transform = "translate(" + Math.round(doll.x) + "px," + Math.round(doll.y) + "px)";
    }
    function setReadyStatus() {
      status.classList.add("is-plain");
      status.classList.remove("is-lost");
      status.textContent = touchMode
        ? "볼리를 톡톡 터치해서 시작! " + floorWord + "에 닿으면 져요."
        : "볼리를 클릭해서 시작! " + floorWord + "에 닿으면 져요.";
    }
    /* ready: 볼리가 위쪽에 떠서 첫 타격을 기다린다 — 가만히 있어도 지지 않는다. */
    let serveKeepHits = false;
    function serve() {
      if (!doll.el) return;
      const keepHits = serveKeepHits === true;
      serveKeepHits = false;
      state = "ready";
      if (!keepHits) {
        hits = 0;
        hitsEl.textContent = "토스 0회";
        recordShown = false;
      }
      // v20270101-gamefun: 새 판/다시 시작 때 판정·콤보 연출 초기화(기록·적립은 그대로)
      combo = 0;
      if (comboEl) comboEl.classList.remove("is-show");
      if (judgeEl) judgeEl.classList.remove("is-show");
      if (milestoneEl) milestoneEl.classList.remove("is-show");
      if (burstEl) burstEl.textContent = "";
      if (!keepHits) { bestCombo = 0; perfects = 0; judgment = ""; }
      surviveFrom = 0;
      awardedThisStretch = false;
      setGlow(false);
      setMood("idle");
      clearTimeout(saveTimer);
      if (saveEl) saveEl.classList.remove("is-show");
      doll.vx = 0;
      doll.vy = 0;
      windPhase = Math.random() * Math.PI * 2;
      windNow = 0;
      doll.x = Math.round(maxX() * (0.3 + Math.random() * 0.4));
      doll.y = 0;
      last = 0;
      doll.el.classList.remove("is-lost", "is-bumped");
      doll.el.classList.add("is-ready");
      restartBtn.style.display = "none";
      restartBtn.disabled = false;
      setReadyStatus();
      timeEl.textContent = "0.0초";
      place();
    }
    /* v2.02.28: 놓쳐도 잠깐 뒤 자동으로 다시 시작한다 — 누적 토스 횟수는 이어 간다. */
    function softRestart() {
      if (stopped || exiting || returning) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      serveKeepHits = true;
      serve();
      doll.el && doll.el.classList.remove("is-ready");
      state = "live";
      surviveFrom = nowMs();
      awardedThisStretch = false;
      doll.vx = (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 100);
      doll.vy = 140;
      doll.x = Math.round(maxX() * (0.25 + Math.random() * 0.5));
      doll.y = 0;
      last = 0;
      status.classList.remove("is-lost");
      status.classList.add("is-plain");
      status.textContent = "다시 시작! 떨어지는 볼리를 쳐서 띄워요.";
      timeEl.textContent = "0.0초";
      place();
      if (!reduced && !raf) raf = requestAnimationFrame(frame);
    }
    function startLive(now) {
      if (state !== "ready") return;
      state = "live";
      surviveFrom = now;
      awardedThisStretch = false;
      last = 0;
      if (doll.el) doll.el.classList.remove("is-ready");
      if (!reduced && !raf) raf = requestAnimationFrame(frame);
    }
    function bump() {
      if (stopped || exiting || state === "lost") return;
      const wasLive = state === "live";
      if (state === "ready") startLive(nowMs());
      hits += 1;
      hitsEl.textContent = "토스 " + hits + "회";
      // v2.02.31c: 최고 기록 — 기존 최고(1회 이상)를 처음 넘어선 순간에만 「신기록!」 배지를 잠깐 띄운다.
      if (hits > best) {
        if (best >= 1 && !recordShown) { recordShown = true; showRecord(); }
        best = hits;
        bestEl.textContent = "최고 " + best + "회";
        try { localStorage.setItem(TOSS_BEST_KEY, String(best)); } catch (_) {}
      }
      // v2.02.31c: 20타 이상(또는 10초 생존, frame에서)이면 볼리 둘레에 옅은 빛 테두리
      if (hits >= TOSS_GLOW_HITS && !glowLit) setGlow(true);
      // v20270101-gamefun: 콤보·판정·마일스톤 — 토스 횟수·물리·기록은 그대로, 연출만 더한다.
      combo += 1;
      if (combo > bestCombo) bestCombo = combo;
      showCombo();
      if (wasLive) {
        const frac = floorY > 0 ? doll.y / floorY : 0;
        const nearFloor = (floorY - doll.y) <= saveZone();
        const grade = nearFloor || frac >= TOSS_PERFECT_RATIO ? "perfect" : "good";
        judgment = grade;
        if (grade === "perfect") perfects += 1;
        showJudge(grade, grade === "perfect" ? "PERFECT!" : "GOOD", doll.x + ballSize / 2, doll.y);
        if (grade === "perfect") {
          sfxNote(760 + Math.min(12, combo) * 22, .09, "triangle", .05);
          sfxNote(1140 + Math.min(12, combo) * 22, .1, "sine", .035, .045);
        } else sfxNote(520 + Math.min(12, combo) * 12, .06, "sine", .04);
      } else sfxNote(520, .07, "sine", .04);
      const stone = tossMilestone(hits);
      if (stone) {
        showMilestone(stone);
        tossBurst(doll.x + ballSize / 2, Math.max(40, doll.y + ballSize / 2), 14);
        sfxChord([523, 659, 784, 1047], .06, .16, .05);
      }
      // v2.02.31c: 바닥 경계 코앞에서 받아내면 「나이스 세이브!」 (첫 타격·대기 상태는 제외)
      const isSave = wasLive && (floorY - doll.y) <= saveZone();
      // 상·좌·우로 불규칙하게 튕긴다 — 좌우 방향과 위로 솟는 힘을 매번 다르게.
      // v2.02.28i #1718: 위로 상당히 많이 — 천장까지 남은 거리의 82%~122%를 노려 매번 높이·상승 속도가 다르다.
      // (천장에 닿으면 남은 속도만큼 살짝 튀고 다시 떠오를 시간을 준다.)
      const dir = Math.random() < 0.5 ? -1 : 1;
      doll.vx = dir * (70 + Math.random() * 180);
      const headroom = Math.max(24, doll.y - 1);
      const rise = Math.max(24, headroom * (0.82 + Math.random() * 0.4));
      doll.vy = -Math.sqrt(2 * TOSS_GRAVITY * Math.max(24, rise));
      // v2.02.43: 난이도 보정 — classic(모두 1)이면 위 세 줄이 곧 기존 물리 그대로다.
      //   easy/hard 만 좌우 속도(diff.speed) · 중력(diff.gravity) · 솟는 높이(diff.riseScale)가 달라진다.
      if (diff.speed !== 1) doll.vx *= diff.speed;
      if (diff.gravity !== TOSS_GRAVITY) doll.vy *= Math.sqrt(diff.gravity / TOSS_GRAVITY);
      if (diff.riseScale !== 1) doll.vy *= Math.sqrt(diff.riseScale);
      // v2.02.31c: 랠리 타수가 오를수록 완만하게 빨라진다(+4%/10타 · 최대 +20%). 포물선 높이는 유지하도록 상승 속도만 √배.
      const tempo = tempoScale();
      if (tempo > 1) {
        doll.vx *= tempo;
        doll.vy *= Math.sqrt(tempo);
      }
      if (doll.y < 1) doll.y = 1;
      if (doll.el) {
        // v2.02.31c: 타격 순간 표정(세이브는 놀란 얼굴) + 짧게 눌렸다 튕기는 찌부·늘임
        if (isSave) { showSave(doll.x + ballSize / 2); setMood("toss"); }
        else setMood("happy");
        if (!reduced) {
          doll.el.classList.remove("is-bumped");
          void doll.el.offsetWidth;
          doll.el.classList.add("is-bumped");
        }
        clearTimeout(bumpTimer);
        bumpTimer = setTimeout(() => {
          if (doll.el) doll.el.classList.remove("is-bumped");
          setMood("idle");
        }, isSave ? 520 : 300);
      }
      place();
    }
    function resetSurvival(now) {
      surviveFrom = now;
      awardedThisStretch = false;
    }
    function lose() {
      if (stopped || exiting || state === "lost") return;
      state = "lost";
      // v20270101-gamefun: 콤보 연출 정리 + 떨어질 때 낮은 효과음
      combo = 0; judgment = "";
      if (comboEl) comboEl.classList.remove("is-show");
      if (judgeEl) judgeEl.classList.remove("is-show");
      sfxNote(220, .26, "triangle", .055, 0, 82);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      setGlow(false);
      doll.vx = 0;
      doll.vy = 0;
      if (doll.el) {
        doll.el.classList.remove("is-bumped", "is-ready");
        doll.el.classList.add("is-lost");
      }
      status.classList.remove("is-plain");
      status.classList.add("is-lost");
      status.textContent = "패배! 볼리가 하단 채팅창에 닿았어요. 「다시 도전」을 눌러 한 판 더! 잠시 뒤 자동으로 다시 시작해요…";
      if (opts.floorLabel) status.textContent = status.textContent.replace("하단 채팅창", floorWord);
      restartBtn.style.display = "";
      restartBtn.disabled = false;
      // v2.02.32: 그 판의 토스 횟수를 이 기기의 볼리 토스 명예의 전당(TOP 10)에 남기고 화면에 알린다.
      let recordedResult = null;
      try {
        const result = recordTossRound(hits);
        recordedResult = result;
        if (result) {
          try { window.dispatchEvent(new CustomEvent("beagu:bolly-toss-record", { detail: result })); } catch (_) {}
        }
      } catch (_) {}
      // v2.02.43: 한 판 결과(명예의 전당 결과 포함)를 부르는 쪽에 넘긴다 — 독립 게임 페이지의 종료 화면이 이걸 받는다.
      if (typeof opts.onLose === "function") { try { opts.onLose(recordedResult); } catch (_) {} }
      // v2.02.43: autoRestart:false(독립 게임 페이지)면 자동으로 다시 시작하지 않고 종료 화면을 기다린다.
      if (!allowAutoRestart) return;
      // v2.02.28: 실패해도 버튼을 기다리지 않고 0.85초 뒤 자동으로 다시 시작한다.
      clearTimeout(autoRestartTimer);
      autoRestartTimer = setTimeout(() => {
        autoRestartTimer = 0;
        if (!stopped && !exiting && !returning && state === "lost") softRestart();
      }, 850);
    }
    function restart() {
      if (stopped || exiting || state !== "lost") return;
      clearTimeout(autoRestartTimer); autoRestartTimer = 0;
      // 「다시 도전」 버튼은 새 판으로 토스 횟수를 0에서 다시 센다(자동 재시작만 누적을 이어 간다).
      serve();
      if (!reduced && !raf) raf = requestAnimationFrame(frame);
    }
    function award() {
      if (dailyExhausted || stopped || exiting || state === "lost") return Promise.resolve();
      const token = tossToken();
      if (!token) {
        if (state !== "lost") {
          status.classList.remove("is-plain");
          status.textContent = "🎉 10초 성공! 회원번호로 로그인하면 성공 배구공을 받을 수 있어요.";
        }
        return Promise.resolve();
      }
      status.classList.add("is-plain");
      status.textContent = "🎉 10초 성공! 배구공을 적립하고 있어요…";
      const request = fetch(TOSS_LEVEL_API, {
        method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Beagu-Session": token },
        body: JSON.stringify({ action: "toss_award", round_id: tossRoundId() }),
      }).then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (state === "lost") {
          if (res.ok && data && data.ok !== false && data.awarded) {
            awardCount += 1;
            status.dataset.awarded = "1";
            try { window.dispatchEvent(new CustomEvent("beagu:level-state-change")); } catch (_) {}
          }
          return;
        }
        if (res.ok && data && data.ok !== false && data.awarded) {
          awardCount += 1;
          status.classList.remove("is-plain");
          status.textContent = "🏐 10초 성공! 배구공 +1개 적립! (오늘 " + (Number(data.daily_used) || 1) + "/" + (Number(data.daily_limit) || 5) + ")";
          status.dataset.awarded = "1";
          try { window.dispatchEvent(new CustomEvent("beagu:level-state-change")); } catch (_) {}
        } else if (data && data.outcome === "daily_limit_reached") {
          dailyExhausted = true;
          status.classList.remove("is-plain");
          status.textContent = "오늘 토스 성공 배구공(" + (Number(data.daily_limit) || 5) + "개)을 모두 받았어요. 내일 또 받을 수 있어요.";
        } else if (data && data.outcome === "too_soon") {
          status.classList.remove("is-plain");
          status.textContent = "10초 성공! 조금 뒤에 다시 10초를 넘기면 또 받을 수 있어요.";
        } else if (data && data.outcome === "lv0_cap_reached") {
          status.classList.remove("is-plain");
          status.textContent = "10초 성공! Lv.0은 설문·적립코드 외 적립이 99개까지라 지금은 더 쌓이지 않아요.";
        } else if (res.status === 401) {
          status.classList.add("is-plain");
          status.textContent = "10초 성공! 로그인 상태가 만료되어 적립하지 못했어요. 회원증에서 다시 로그인해 주세요.";
        } else {
          status.classList.add("is-plain");
          status.textContent = "10초 성공! 지금은 적립하지 못했어요. 잠시 후 다시 10초를 넘기면 받을 수 있어요.";
        }
      }).catch(() => {
        if (state === "lost") return;
        status.classList.add("is-plain");
        status.textContent = "10초 성공! 연결이 잠시 불안해 적립하지 못했어요.";
      });
      awardInFlight = request;
      request.finally(() => { if (awardInFlight === request) awardInFlight = null; });
      return request;
    }
    function autoStop() {
      if (stopped) return;
      stopped = true;
      exiting = true;
      clearTimeout(autoRestartTimer); autoRestartTimer = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      window.removeEventListener("resize", measure);
      if (resizeObserver) { try { resizeObserver.disconnect(); } catch (_) {} resizeObserver = null; }
    }
    function frame(now) {
      if (stopped || exiting) return;
      if (typeof arena.isConnected === "boolean" && !arena.isConnected) { autoStop(); return; }
      if (!last) last = now;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (state === "live") {
        doll.vy += TOSS_GRAVITY * tempoScale() * dt;
        // v2.02.43: 난이도별 중력 — classic 이면 위 한 줄과 합쳐 기존 물리 그대로다.
        if (diff.gravity !== TOSS_GRAVITY) doll.vy += (diff.gravity - TOSS_GRAVITY) * tempoScale() * dt;
        // v2.02.43: 난이도별 가로 바람 — normal·hard 에서만 볼리가 좌우로 완만하게 흔들린다.
        if (diff.wind > 0) {
          windPhase += dt * diff.windFreq * Math.PI;
          windNow = Math.sin(windPhase) * diff.wind;
          doll.vx += windNow * dt;
          const capVx = 520 * diff.speed;
          if (doll.vx > capVx) doll.vx = capVx; else if (doll.vx < -capVx) doll.vx = -capVx;
        } else { windNow = 0; }
        doll.x += doll.vx * dt;
        doll.y += doll.vy * dt;
        // 좌·우 벽: 튕겨 돌아온다
        if (doll.x <= 0) { doll.x = 0; if (doll.vx < 0) doll.vx = -doll.vx * 0.82; }
        if (doll.x >= maxX()) { doll.x = maxX(); if (doll.vx > 0) doll.vx = -doll.vx * 0.82; }
        // 위쪽 천장: 부딪히면 튕겨 내려온다 (난이도별 천장 반발 diff.ceiling — classic 0.45)
        if (doll.y <= 0) { doll.y = 0; if (doll.vy < 0) { doll.vy = -doll.vy * 0.45; if (diff.ceiling !== 0.45) doll.vy *= diff.ceiling / 0.45; } }
        // 하단 채팅창 경계: 닿으면 패배
        if (doll.y >= floorY) { doll.y = floorY; place(); lose(); return; }
        place();
        const survive = Math.max(0, now - surviveFrom);
        timeEl.textContent = (survive / 1000).toFixed(1) + "초";
        // v2.02.31c: 10초 생존(배구공 기준) 또는 20타 이상이면 빛 테두리
        if (!glowLit && (hits >= TOSS_GLOW_HITS || survive >= TOSS_SURVIVE_MS)) setGlow(true);
        if (survive >= TOSS_SURVIVE_MS && !awardedThisStretch) {
          awardedThisStretch = true;
          resetSurvival(now);
          void award();
        }
      }
      raf = requestAnimationFrame(frame);
    }

    function createDoll() {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "toss-ball toss-bolly";
      el.dataset.tossBall = "1";
      el.setAttribute("aria-label", "떨어지는 볼리를 쳐서 띄우기");
      el.append(bollySvg());
      if (touchMode) {
        // 모바일: 터치(pointerdown)로 토스한다. 다만 외장 키보드·보조기기의 Enter/Space와 접근성 합성 click(detail=0)은 받는다(v2.02.21).
        // 일반 터치 1회가 뒤따르는 호환 click이 두 번 세지 않도록 포인터 종류·click detail·터치 시각으로 가른다.
        let lastTouchDownAt = -1e9;
        el.addEventListener("pointerdown", (event) => {
          if (event.pointerType === "mouse") return;
          event.preventDefault();
          lastTouchDownAt = nowMs();
          bump();
        }, { passive: false });
        if (typeof window.PointerEvent === "undefined") {
          el.addEventListener("touchstart", (event) => { event.preventDefault(); lastTouchDownAt = nowMs(); bump(); }, { passive: false });
        }
        el.addEventListener("click", (event) => {
          if (event.pointerType === "touch") return; // 터치가 만든 click — pointerdown·touchstart가 이미 셌다
          if (typeof event.detail === "number" && event.detail > 0) return; // 실제 포인터 클릭(마우스·터치 호환 click)은 받지 않는다
          if (nowMs() - lastTouchDownAt < TOSS_TOUCH_CLICK_GUARD_MS) return; // 터치 직후 합성 click 이중 카운트 방지
          event.preventDefault();
          bump();
        });
      } else {
        // v2.02.33d(석담님 지시 #131): 데스크탑은 마우스로 누르는 순간(pointerdown) 토스한다.
        //   click 은 누르는 동안 공이 움직여 mousedown·mouseup 이 다른 요소에서 나면 아예 발생하지 않아
        //   노트북에서 빠르게 떨어지는 공을 눌러도 토스가 안 되는 일이 생겼다.
        //   키보드 Enter/Space·보조기기의 합성 click(detail=0)만 따로 받고, hover/mousemove 는 쓰지 않는다.
        let lastMouseDownAt = -1e9;
        el.addEventListener("pointerdown", (event) => {
          if (event.pointerType === "touch") return;
          if (event.pointerType === "mouse" && typeof event.button === "number" && event.button !== 0) return;
          event.preventDefault();
          lastMouseDownAt = nowMs();
          bump();
        }, { passive: false });
        el.addEventListener("click", (event) => {
          if (event.pointerType === "touch") return;
          if (typeof event.detail === "number" && event.detail > 0) return; // 마우스·펜 포인터 클릭은 pointerdown 이 이미 셌다
          if (nowMs() - lastMouseDownAt < TOSS_TOUCH_CLICK_GUARD_MS) return;
          event.preventDefault();
          bump();
        });
      }
      stage.appendChild(el);
      doll.el = el;
    }

    createDoll();
    measure();
    serve();
    // v2.02.28: 대기 중 자동 시작 — 모바일 키보드를 내리고 바로 떨어지는 볼리로 시작한다.
    if (opts.autoStart === true) {
      try {
        const active = document.activeElement;
        if (active && active !== endBtn && typeof active.blur === "function" && /^(INPUT|TEXTAREA)$/.test(active.tagName || "")) active.blur();
      } catch (_) {}
      const now0 = nowMs();
      serveKeepHits = true;
      serve();
      if (doll.el) doll.el.classList.remove("is-ready");
      state = "live";
      surviveFrom = now0;
      awardedThisStretch = false;
      last = 0;
      doll.vx = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 90);
      doll.vy = 120;
      doll.x = Math.round(maxX() * (0.3 + Math.random() * 0.4));
      doll.y = 0;
      status.classList.remove("is-lost");
      status.classList.add("is-plain");
      status.textContent = touchMode ? "볼리를 톡톡 터치해 띄워요!" : "볼리를 클릭해 띄워요!";
      timeEl.textContent = "0.0초";
      place();
    }
    restartBtn.addEventListener("click", (event) => {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      restart();
    });
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "function") {
      try {
        resizeObserver = new ResizeObserver(() => measure());
        resizeObserver.observe(stage);
      } catch (_) { resizeObserver = null; }
    }
    if (!reduced) raf = requestAnimationFrame(frame);

    /* 「종료하기」: 물리·적립을 멈추고, 보내 둔 적립 요청은 최대 1.4초 기다린 뒤 볼리가 창 밖으로 날아가며 닫힌다. */
    function exit() {
      if (stopped) return Promise.resolve();
      if (exiting) return exitPromise || Promise.resolve();
      exiting = true;
      clearTimeout(autoRestartTimer); autoRestartTimer = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      try {
        if (!status.dataset.awarded) {
          status.classList.add("is-plain");
          status.classList.remove("is-lost");
          status.textContent = "토스 게임을 마쳤어요!";
        }
      } catch (_) {}
      const waitAward = awardInFlight
        ? Promise.race([awardInFlight.catch(() => {}), new Promise((resolve) => setTimeout(resolve, TOSS_EXIT_AWARD_WAIT_MS))])
        : Promise.resolve();
      exitPromise = waitAward.then(() => new Promise((resolve) => {
        if (stopped) { resolve(); return; }
        if (reduced) { resolve(); return; }
        arena.classList.add("is-exiting");
        if (doll.el) {
          doll.el.classList.remove("is-bumped", "is-ready");
          doll.el.style.transition = "none";
          void doll.el.offsetWidth;
          doll.el.style.transition = "";
          const dir = doll.x < maxX() / 2 ? -1 : 1;
          const tx = Math.round(doll.x + dir * (stageW * 0.2 + 60));
          const ty = Math.round(doll.y - (stageH * 0.5 + 80));
          doll.el.classList.add("is-exiting");
          doll.el.style.transform = "translate(" + tx + "px," + ty + "px) rotate(" + Math.round(dir * 180) + "deg) scale(.75)";
        }
        setTimeout(resolve, TOSS_EXIT_ANIM_MS);
      }));
      return exitPromise;
    }
    /* v2.02.28: 답이 도착하면 볼리가 갑자기 사라지지 않고 제자리(대화창 헤더 볼리·미니볼리 아이콘)로
       부드럽게 날아가 안착한 뒤 오버레이가 닫힌다. opts.returnTarget()이 그 자리 요소를 돌려준다. */
    function finish(targetEl) {
      if (stopped) return Promise.resolve();
      if (exiting) return exitPromise || Promise.resolve();
      exiting = true;
      returning = true;
      clearTimeout(autoRestartTimer); autoRestartTimer = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      try {
        if (!status.dataset.awarded) { status.classList.add("is-plain"); status.classList.remove("is-lost"); status.textContent = "답이 도착했어요!"; }
      } catch (_) {}
      const waitAward = awardInFlight
        ? Promise.race([awardInFlight.catch(() => {}), new Promise((resolve) => setTimeout(resolve, TOSS_EXIT_AWARD_WAIT_MS))])
        : Promise.resolve();
      exitPromise = waitAward.then(() => new Promise((resolve) => {
        if (stopped) { resolve(); return; }
        let target = targetEl || null;
        if (!target && typeof opts.returnTarget === "function") { try { target = opts.returnTarget(); } catch (_) { target = null; } }
        let moved = false;
        if (doll.el && target && typeof target.getBoundingClientRect === "function" && typeof arena.getBoundingClientRect === "function") {
          try {
            const ar = arena.getBoundingClientRect(), tr = target.getBoundingClientRect();
            if (tr.width > 0 && tr.height > 0 && ar.width > 0 && ar.height > 0) {
              const tx = Math.round(tr.left + tr.width / 2 - ar.left - ballSize / 2);
              const ty = Math.round(tr.top + tr.height / 2 - ar.top - ballSize / 2);
              const scale = Math.max(0.22, Math.min(0.6, Math.round((Math.min(tr.width, tr.height) / Math.max(1, ballSize)) * 100) / 100));
              doll.el.classList.remove("is-bumped", "is-ready", "is-lost");
              doll.el.style.transition = reduced ? "none" : "transform .48s cubic-bezier(.35,.05,.2,1), opacity .48s ease-in";
              void doll.el.offsetWidth;
              doll.el.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
              doll.el.style.opacity = "0";
              doll.el.style.pointerEvents = "none";
              moved = !reduced;
            }
          } catch (_) { moved = false; }
        }
        if (moved) setTimeout(resolve, 480); else resolve();
      }));
      return exitPromise;
    }
    function stop() {
      autoStop();
      clearTimeout(bumpTimer);
      clearTimeout(saveTimer);
      clearTimeout(recordTimer);
      clearTimeout(judgeTimer);
      clearTimeout(milestoneTimer);
      if (arena.parentNode) arena.parentNode.removeChild(arena);
    }
    function endManual() {
      if (endRequested || stopped) return;
      endRequested = true;
      if (endBtn) endBtn.disabled = true;
      exit().then(() => {
        stop();
        if (typeof opts.onEnd === "function") { try { opts.onEnd(); } catch (_) {} }
      });
    }
    endBtn.addEventListener("click", (event) => {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      endManual();
    });
    function setLabel(text) {
      if (labelEl && typeof text === "string") labelEl.textContent = text;
    }
    function setWaiting(value) {
      waiting = value === true;
      if (dotsEl && dotsEl.style) dotsEl.style.display = waiting ? "" : "none";
    }
    function getState() {
      const now = nowMs();
      return {
        mode: touchMode ? "touch" : "click",
        reduced, stopped, exiting, returning, ended: endRequested,
        state, lost: state === "lost", hits, waiting,
        stageW, stageH, floorY, ballSize: Math.round(ballSize),
        balls: doll.el ? [{ x: Math.round(doll.x), y: Math.round(doll.y), vx: Math.round(doll.vx), vy: Math.round(doll.vy) }] : [],
        surviveMs: state === "live" && surviveFrom ? Math.max(0, Math.round(now - surviveFrom)) : 0,
        awards: awardCount, awardedThisStretch, dailyExhausted,
        // v2.02.31c: 손맛 업그레이드 상태(추가 필드 — 기존 필드는 그대로)
        best, recordShown, saves, glow: glowLit, tempo: Math.round(tempoScale() * 100) / 100, saveZone: saveZone(), mood: currentMood,
        // v2.02.43: 현재 난이도와 가로 바람(px/s²)
        difficulty: diff.key, gravity: diff.gravity, speed: diff.speed, wind: Math.round(windNow),
        // v20270101-gamefun: 판정·콤보·효과음 상태(추가 필드 — 기존 필드는 그대로)
        combo, bestCombo, perfects, judgment, sound: soundOn,
        label: labelEl ? labelEl.textContent : "",
        connected: typeof arena.isConnected === "boolean" ? arena.isConnected : true,
      };
    }

    function setSound(on) {
      soundOn = on !== false;
      if (soundOn) ensureAudio();
      return soundOn;
    }

    const controller = { node: arena, exit, finish, stop, setLabel, setWaiting, getState, endManual, restart, setSound };
    arena.beaguToss = controller;
    return controller;
  }

  window.BeaguBollyToss = { version: "v2.02.28", mount, tossTrophy, readTossHall, recordTossRound, TOSS_HALL_KEY, TOSS_HALL_LIMIT, TOSS_TROPHIES, TOSS_DIFFICULTY, resolveTossDifficulty };
})();
