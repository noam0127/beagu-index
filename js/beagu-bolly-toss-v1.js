/* v2.02.15 · 볼리 토스 미니게임 — 답을 기다리는 작은 창(대기 말풍선) 안에서 도는 토스 게임
 *
 * - 석담님 지시(2026-12-25): "기다리는 순간에도 배구 토스 게임하도록 해줘. 데스크탑은 클릭으로만, 모바일은 터치로만."
 *   "배구 토스 게임은 역시 작은 창 안이 게임창이 돼." "배구공 크기 거의 5배로, 손 모양도 자연스럽고 귀여운 토스 손동작으로."
 * - v2.02.15: 수동 실행 모드(opts.manual=true) — 「배구토스게임」「게임하고 싶어」·회원번호 재발급 대기에서
 *   바로 띄우는 인라인 게임 창. 제목줄 오른쪽에 「종료하기」 버튼이 생기고, 누르면 공들이 밖으로 날아가며 닫힌다.
 *   (수동 모드도 클릭/터치 분리·얼굴 있는 장갑·큰 공·10초 성공 배구공 적립은 그대로)
 * - 이 엔진은 화면만 그린다. 전체 화면·좌측 메뉴를 덮지 않고, 넘겨받은 작은 창(container) 안에만 게임판을 붙인다.
 * - 배구공: 기존 34px 이모지 → 지름 80~88px SVG 배구공(지름 2.3~2.6배 = 면적 약 5.6~6.7배). 창 너비에 맞춰 CSS 변수 --toss-ball로 정한다.
 * - 손: 둥글고 앙증맞은 양손(장갑) 캐릭터가 공 아래에서 받아 올린다. 토스할 때 살짝 굽혔다 펴지는 모션(.is-bumping).
 * - 입력 엄격 분리:
 *     · 데스크탑(마우스·키보드) → click(마우스 클릭·Enter/Space)만. pointerdown·touch를 무시하고 hover/mousemove는 아무 일도 하지 않는다.
 *     · 모바일(터치 기기) → pointerdown(터치)·touchstart만. click은 달지 않는다.
 * - 10초 이상 공을 떨어뜨리지 않으면 배구공 1개 적립(beagu-level-api action=toss_award).
 *   하루 5개·최소 간격·Lv.0 상한(99개) 등 자격·한도 판단은 전부 서버가 한다. 이 화면은 서버가 준 결과만 보여 준다.
 * - 답이 도착하면 exit(): 물리·새 적립을 멈추고, 이미 보낸 적립 요청은 최대 1.4초 기다려 결과를 잃지 않은 뒤 창을 접는다.
 *   창이 화면에서 떨어져 나가면(isConnected=false) 스스로 멈춘다.
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.BeaguBollyToss && window.BeaguBollyToss.version === "v2.02.15") return;

  const NS = "http://www.w3.org/2000/svg";
  const TOSS_GRAVITY = 980;
  const TOSS_SURVIVE_MS = 10000;
  const TOSS_EXTRA_MS = [6000, 12000, 18000];
  const TOSS_MAX_BALLS = 4;
  const TOSS_LEVEL_API = "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api";
  const TOSS_EXIT_AWARD_WAIT_MS = 1400;
  const TOSS_EXIT_ANIM_MS = 360;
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

  /* 선명한 SVG 배구공 — 흰 바탕에 파란 패널 띠 (띠는 공 둘레 안으로 잘라 그린다) */
  let ballSeq = 0;
  function ballSvg() {
    ballSeq += 1;
    const clipId = "toss-ball-clip-" + ballSeq;
    const root = svgNode("svg", { viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" });
    const defs = svgNode("defs", {});
    const clip = svgNode("clipPath", { id: clipId });
    clip.append(svgNode("circle", { cx: 32, cy: 32, r: 29.4 }));
    defs.append(clip);
    const seams = svgNode("g", { "clip-path": "url(#" + clipId + ")" });
    seams.append(
      svgNode("path", { d: "M31.2 2.6c-6.6 11.4-9.5 24.9-6.8 38.4 1.3 6.4 4.2 12.4 8.6 17.6", fill: "none", stroke: "#1d4ed8", "stroke-width": 2.4, "stroke-linecap": "round" }),
      svgNode("path", { d: "M57.2 6.2c-9.9 4.3-17.9 12.2-22.4 22.1-2.7 6-3.9 12.6-3.4 19.1.3 3.6 1.2 7.2 2.7 10.6", fill: "none", stroke: "#1d4ed8", "stroke-width": 2.4, "stroke-linecap": "round" }),
      svgNode("path", { d: "M3.1 30.8c8.5-5.5 18.6-8 28.5-7.1 9.2.8 17.9 4.6 24.6 10.9", fill: "none", stroke: "#1d4ed8", "stroke-width": 2.4, "stroke-linecap": "round" }),
      svgNode("path", { d: "M7.4 48.2c8.2-1.6 16.7-1.4 24.8.7 8.4 2.2 15.8 6.8 21.1 13", fill: "none", stroke: "#1d4ed8", "stroke-width": 2.4, "stroke-linecap": "round" }),
      svgNode("path", { d: "M4 14.5c8.6 3.6 15.4 10 19.2 18.4", fill: "none", stroke: "#1d4ed8", "stroke-width": 2.4, "stroke-linecap": "round", opacity: ".55" }),
      svgNode("ellipse", { cx: 20.5, cy: 15.5, rx: 8.2, ry: 3.8, fill: "#bfdbfe", opacity: ".8", transform: "rotate(-32 20.5 15.5)" })
    );
    root.append(
      defs,
      svgNode("circle", { cx: 32, cy: 32, r: 29.4, fill: "#ffffff" }),
      seams,
      svgNode("circle", { cx: 32, cy: 32, r: 29.4, fill: "none", stroke: "#1d4ed8", "stroke-width": 2.6 })
    );
    return root;
  }

  /* 귀여운 양손(장갑) — 볼리 저지 소매가 달린 둥근 장갑 두 개가 마주 모여 공을 받아 올린다 */
  function handsSvg() {
    const root = svgNode("svg", { viewBox: "18 21 144 67", "aria-hidden": "true", focusable: "false" });
    root.append(svgNode("ellipse", { cx: 90, cy: 84, rx: 58, ry: 4, fill: "#1d4ed8", opacity: ".10" }));
    const mitten = () => {
      const g = svgNode("g", {});
      // 소매(볼리 저지) — 장갑보다 먼저 그려 뒤에 둔다
      g.append(
        svgNode("rect", { x: -20, y: -19, width: 40, height: 20, rx: 9, fill: "#3b6fd4", stroke: "#1e4bb0", "stroke-width": 2.6 }),
        svgNode("path", { d: "M-12 -9 H 12", fill: "none", stroke: "#ffffff", "stroke-width": 3, "stroke-linecap": "round", opacity: ".9" }),
        // 엄지
        svgNode("ellipse", { cx: -23, cy: -30, rx: 7.5, ry: 12, fill: "#ffe6cc", stroke: "#d39864", "stroke-width": 2.8, transform: "rotate(-26 -23 -30)" }),
        // 둥근 장갑 손바닥
        svgNode("rect", { x: -23, y: -63, width: 46, height: 50, rx: 22, fill: "#ffe6cc", stroke: "#d39864", "stroke-width": 2.8 }),
        // 손가락 결 두 개
        svgNode("path", { d: "M-8 -57 Q -5 -50 -7 -43", fill: "none", stroke: "#e3ae82", "stroke-width": 2.2, "stroke-linecap": "round", opacity: ".9" }),
        svgNode("path", { d: "M8 -57 Q 5 -50 7 -43", fill: "none", stroke: "#e3ae82", "stroke-width": 2.2, "stroke-linecap": "round", opacity: ".9" }),
        // 귀여운 얼굴
        svgNode("circle", { cx: -9, cy: -33, r: 2.4, fill: "#7a4a2a" }),
        svgNode("circle", { cx: 9, cy: -33, r: 2.4, fill: "#7a4a2a" }),
        svgNode("path", { d: "M-5 -26 Q 0 -21.5 5 -26", fill: "none", stroke: "#7a4a2a", "stroke-width": 2.2, "stroke-linecap": "round" }),
        svgNode("ellipse", { cx: -14.5, cy: -27.5, rx: 4, ry: 2.6, fill: "#f7a9b3", opacity: ".75" }),
        svgNode("ellipse", { cx: 14.5, cy: -27.5, rx: 4, ry: 2.6, fill: "#f7a9b3", opacity: ".75" }),
        // 윤기
        svgNode("ellipse", { cx: -9, cy: -53, rx: 7, ry: 3, fill: "#ffffff", opacity: ".5", transform: "rotate(-16 -9 -53)" })
      );
      return g;
    };
    const left = mitten();
    left.setAttribute("transform", "translate(52 84) rotate(22)");
    const rightWrap = svgNode("g", { transform: "translate(180 0) scale(-1 1)" });
    const right = mitten();
    right.setAttribute("transform", "translate(52 84) rotate(22)");
    rightWrap.append(right);
    root.append(left, rightWrap);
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

  function mount(container, options) {
    const opts = options || {};
    if (!container || typeof document.createElementNS !== "function") return null;
    const reduced = prefersReducedMotion();
    const touchMode = isTouchDevice();
    const manual = opts.manual === true;

    /* --- 작은 창 --- */
    const arena = document.createElement("div");
    arena.className = "toss-arena" + (opts.variant === "compact" ? " toss-arena--compact" : "");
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
    // v2.02.15: 수동 실행 모드에서는 「종료하기」 버튼을 제목줄에 둔다.
    let endBtn = null;
    if (manual) {
      endBtn = document.createElement("button");
      endBtn.type = "button";
      endBtn.className = "toss-end";
      endBtn.dataset.tossEnd = "1";
      endBtn.setAttribute("aria-label", "토스 게임 종료하기");
      endBtn.textContent = "종료하기";
      titlebar.append(dots, title, titleSub, endBtn);
    } else {
      titlebar.append(dots, title, titleSub);
    }

    const top = document.createElement("div");
    top.className = "toss-top";
    const bubble = document.createElement("p");
    bubble.className = "toss-bubble";
    const who = document.createElement("span");
    who.className = "toss-bubble-who";
    who.textContent = "볼리";
    bubble.append(who, document.createTextNode(manual ? " 토스 연습하자! 10초 넘기면 배구공 +1" : " 기다리는 동안 토스 연습하자!"));
    top.append(bubble);

    let stageLine = opts.stageLine || null;
    let labelEl = null;
    if (!stageLine) {
      stageLine = document.createElement("div");
      stageLine.className = "pending-line";
      labelEl = document.createElement("span");
      labelEl.className = "pending-stage";
      labelEl.textContent = opts.stageLabel || (manual ? "끝내려면 오른쪽 위 「종료하기」를 눌러요" : DEFAULT_STAGE_LABEL);
      if (manual) {
        // 수동 실행 모드는 답을 기다리는 중이 아니므로 점(…) 표시를 두지 않는다.
        stageLine.append(labelEl);
      } else {
        const dots2 = document.createElement("span");
        dots2.className = "pending-dots";
        dots2.setAttribute("aria-hidden", "true");
        dots2.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
        stageLine.append(labelEl, dots2);
      }
    } else {
      labelEl = typeof stageLine.querySelector === "function" ? stageLine.querySelector(".pending-stage") : null;
    }
    top.append(stageLine);

    const stage = document.createElement("div");
    stage.className = "toss-stage";
    stage.dataset.tossStage = "1";
    const floor = document.createElement("div");
    floor.className = "toss-floor";
    floor.setAttribute("aria-hidden", "true");
    const hands = document.createElement("div");
    hands.className = "toss-hands";
    hands.setAttribute("aria-hidden", "true");
    hands.append(handsSvg());
    stage.append(floor, hands);

    const bottom = document.createElement("div");
    bottom.className = "toss-bottom";
    const hud = document.createElement("p");
    hud.className = "toss-hud";
    const timeEl = document.createElement("span");
    timeEl.className = "toss-time";
    timeEl.textContent = "0.0초";
    const countEl = document.createElement("span");
    countEl.textContent = "공 1개";
    const goalEl = document.createElement("span");
    goalEl.className = "toss-goal";
    goalEl.textContent = "· 10초 넘기면 배구공 +1";
    hud.append(timeEl, document.createTextNode(" / 10초 · "), countEl, document.createTextNode(" "), goalEl);
    const status = document.createElement("p");
    status.className = "toss-status is-plain";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = touchMode ? "공을 톡톡 터치해서 계속 띄워 보세요." : "공을 클릭해서 계속 띄워 보세요.";
    bottom.append(hud, status);

    arena.append(titlebar, top, stage, bottom);
    container.appendChild(arena);

    /* --- 상태 --- */
    const balls = [];
    let stageW = 300;
    let stageH = 200;
    let floorY = 110;
    let ballSize = 84;
    let impulse = 430;
    let raf = 0;
    let stopped = false;
    let exiting = false;
    let exitPromise = null;
    let last = 0;
    let startedAt = 0;
    let surviveFrom = 0;
    let nextExtra = 0;
    let awardedThisStretch = false;
    let dailyExhausted = false;
    let serving = false;
    let awardInFlight = null;
    let awardCount = 0;
    let bumpTimer = 0;
    let resizeObserver = null;
    let endRequested = false;

    function readBallSize() {
      let px = 0;
      try { px = parseFloat(getComputedStyle(stage).getPropertyValue("--toss-ball")); } catch (_) { px = 0; }
      if (!px || !isFinite(px)) px = 84;
      return px;
    }
    function measure() {
      if (stopped) return;
      stageW = Math.max(220, Math.round(stage.clientWidth || stageW || 300));
      stageH = Math.max(140, Math.round(stage.clientHeight || stageH || 200));
      ballSize = readBallSize();
      const floorTop = floor.offsetTop || (stageH - (hands.offsetHeight || 64));
      floorY = Math.max(40, Math.min(stageH - ballSize, floorTop - ballSize));
      // 창 높이에 맞춰 공이 천장에 닿지 않고 위쪽 가까이(12px 아래)까지 올라가도록 튕기는 힘을 정한다.
      impulse = Math.max(380, Math.sqrt(2 * TOSS_GRAVITY * Math.max(60, floorY - 12)));
    }
    function place(ball) {
      if (exiting) return;
      const maxX = Math.max(0, stageW - ballSize);
      ball.el.style.transform = "translate(" + Math.round(ball.x * maxX) + "px," + Math.round(ball.y) + "px)";
    }
    function bumpHands() {
      if (reduced) return;
      hands.classList.remove("is-bumping");
      void hands.offsetWidth;
      hands.classList.add("is-bumping");
      clearTimeout(bumpTimer);
      bumpTimer = setTimeout(() => hands.classList.remove("is-bumping"), 460);
    }
    function bump(ball) {
      if (stopped || exiting) return;
      // 지금 높이에서 창 위쪽(10px)까지 올라가도록만 튕긴다 — 작은 창 천장 너머로 사라지지 않고, 어느 높이에서 쳐도 창 안에서 공이 머문다.
      const rise = Math.max(10, Math.min(floorY, ball.y) - 10);
      ball.vy = -Math.sqrt(2 * TOSS_GRAVITY * rise);
      if (ball.y > floorY - 8) ball.y = floorY - 8;
      if (!reduced) {
        ball.el.classList.remove("is-bumped");
        void ball.el.offsetWidth;
        ball.el.classList.add("is-bumped");
        setTimeout(() => ball.el.classList.remove("is-bumped"), 230);
      }
      bumpHands();
    }
    function addBall(served) {
      if (balls.length >= TOSS_MAX_BALLS) return null;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "toss-ball";
      el.dataset.tossBall = "1";
      el.setAttribute("aria-label", "배구공을 위로 받아 띄우기");
      el.append(ballSvg());
      const index = balls.length;
      const spread = [0.06, 0.32, 0.56, 0.8];
      const jitter = served ? (Math.random() * 0.06 - 0.03) : (Math.random() * 0.1 - 0.05);
      const x = Math.min(0.9, Math.max(0.04, spread[index % spread.length] + jitter));
      const ball = { el, x, y: served ? Math.max(0, floorY - 2) : 0, vy: served ? -impulse * 0.92 : 40 };
      if (touchMode) {
        // 모바일: 터치(pointerdown)로만. click 핸들러는 달지 않는다.
        el.addEventListener("pointerdown", (event) => {
          if (event.pointerType === "mouse") return;
          event.preventDefault();
          bump(ball);
        }, { passive: false });
        if (typeof window.PointerEvent === "undefined") {
          el.addEventListener("touchstart", (event) => { event.preventDefault(); bump(ball); }, { passive: false });
        }
      } else {
        // 데스크탑: 클릭(마우스·Enter/Space)으로만. pointerdown·touch는 달지 않고 hover/mousemove도 쓰지 않는다.
        el.addEventListener("click", (event) => {
          if (event.pointerType === "touch") return;
          event.preventDefault();
          bump(ball);
        });
      }
      stage.appendChild(el);
      balls.push(ball);
      place(ball);
      if (served && !reduced) {
        el.classList.add("is-served");
        setTimeout(() => el.classList.remove("is-served"), 420);
      }
      countEl.textContent = "공 " + balls.length + "개";
      return ball;
    }
    function resetSurvival(now) {
      surviveFrom = now;
      awardedThisStretch = false;
    }
    function drop(ball, now) {
      // 공을 떨어뜨리면 10초 세기가 처음부터 다시 시작된다. 공은 다시 위에서 떨어진다(게임은 계속).
      resetSurvival(now || (typeof performance !== "undefined" ? performance.now() : Date.now()));
      ball.y = 0;
      ball.vy = 60;
      ball.x = Math.min(0.86, Math.max(0.08, 0.14 + Math.random() * 0.7));
      place(ball);
      if (!status.dataset.awarded) {
        status.classList.add("is-plain");
        status.textContent = "앗, 공을 떨어뜨렸어요. 10초를 다시 세어요!";
      }
    }
    function award() {
      if (dailyExhausted || stopped || exiting) return Promise.resolve();
      const token = tossToken();
      if (!token) {
        status.classList.remove("is-plain");
        status.textContent = "🎉 10초 성공! 회원번호로 로그인하면 성공 배구공을 받을 수 있어요.";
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
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      window.removeEventListener("resize", measure);
      if (resizeObserver) { try { resizeObserver.disconnect(); } catch (_) {} resizeObserver = null; }
    }
    function frame(now) {
      if (stopped || exiting) return;
      if (typeof arena.isConnected === "boolean" && !arena.isConnected) { autoStop(); return; }
      if (!last) { last = now; startedAt = now; surviveFrom = now; nextExtra = TOSS_EXTRA_MS[0]; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      for (const ball of balls) {
        ball.vy += TOSS_GRAVITY * dt;
        ball.y += ball.vy * dt;
        // 작은 창의 천장: 위로 붙어 화면 밖으로 사라지지 않게 창 위쪽에서 부드럽게 튕겨 내린다.
        if (ball.y <= 0) { ball.y = 0; if (ball.vy < 0) ball.vy = Math.max(120, -ball.vy * 0.8); }
        if (ball.y >= floorY) { ball.y = floorY; drop(ball, now); }
        place(ball);
      }
      while (nextExtra && now - startedAt >= nextExtra && balls.length < TOSS_MAX_BALLS && !serving) {
        serving = true;
        bumpHands();
        setTimeout(() => { if (!stopped && !exiting) { addBall(true); serving = false; } }, reduced ? 0 : 200);
        nextExtra = TOSS_EXTRA_MS[TOSS_EXTRA_MS.indexOf(nextExtra) + 1] || 0;
      }
      const survive = now - surviveFrom;
      timeEl.textContent = (survive / 1000).toFixed(1) + "초";
      if (survive >= TOSS_SURVIVE_MS && !awardedThisStretch) {
        awardedThisStretch = true;
        resetSurvival(now);
        void award();
      }
      raf = requestAnimationFrame(frame);
    }

    measure();
    addBall(true);
    bumpHands();
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "function") {
      try {
        resizeObserver = new ResizeObserver(() => measure());
        resizeObserver.observe(stage);
      } catch (_) { resizeObserver = null; }
    }
    if (!reduced) raf = requestAnimationFrame(frame);

    /* 답이 도착하면: 물리·새 적립을 멈추고, 보내 둔 적립 요청은 최대 1.4초 기다린 뒤 공들이 창 밖으로 튀어 오르며 닫힌다. */
    function exit() {
      if (stopped) return Promise.resolve();
      if (exiting) return exitPromise || Promise.resolve();
      exiting = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      try {
        if (!status.dataset.awarded && !awardInFlight) {
          status.classList.add("is-plain");
          status.textContent = manual ? "토스 게임을 마쳤어요!" : "답이 도착했어요! 토스는 여기까지.";
        }
      } catch (_) {}
      const waitAward = awardInFlight
        ? Promise.race([awardInFlight.catch(() => {}), new Promise((resolve) => setTimeout(resolve, TOSS_EXIT_AWARD_WAIT_MS))])
        : Promise.resolve();
      exitPromise = waitAward.then(() => new Promise((resolve) => {
        if (stopped) { resolve(); return; }
        if (reduced) { resolve(); return; }
        arena.classList.add("is-exiting");
        for (const ball of balls) {
          ball.el.classList.remove("is-bumped", "is-served");
          ball.el.style.transition = "none";
          void ball.el.offsetWidth;
          ball.el.style.transition = "";
          const dir = ball.x < 0.5 ? -1 : 1;
          const tx = Math.round(ball.x * Math.max(0, stageW - ballSize) + dir * (stageW * 0.2 + 60));
          const ty = Math.round(ball.y - (stageH * 0.5 + 80));
          ball.el.classList.add("is-exiting");
          ball.el.style.transform = "translate(" + tx + "px," + ty + "px) rotate(" + Math.round(dir * 180) + "deg) scale(.75)";
        }
        setTimeout(resolve, TOSS_EXIT_ANIM_MS);
      }));
      return exitPromise;
    }
    function stop() {
      autoStop();
      clearTimeout(bumpTimer);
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
    if (endBtn) endBtn.addEventListener("click", (event) => {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      endManual();
    });
    function setLabel(text) {
      if (labelEl && typeof text === "string") labelEl.textContent = text;
    }
    function getState() {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      return {
        mode: touchMode ? "touch" : "click",
        reduced, stopped, exiting, manual, ended: endRequested,
        stageW, stageH, floorY, ballSize: Math.round(ballSize), impulse: Math.round(impulse),
        balls: balls.map((b) => ({ x: Number(b.x.toFixed(3)), y: Math.round(b.y), vy: Math.round(b.vy) })),
        surviveMs: surviveFrom ? Math.max(0, Math.round(now - surviveFrom)) : 0,
        awards: awardCount, awardedThisStretch, dailyExhausted,
        label: labelEl ? labelEl.textContent : "",
        connected: typeof arena.isConnected === "boolean" ? arena.isConnected : true,
      };
    }

    const controller = { node: arena, exit, stop, setLabel, getState, endManual };
    arena.beaguToss = controller;
    return controller;
  }

  window.BeaguBollyToss = { version: "v2.02.15", mount };
})();
