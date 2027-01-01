/* v2.02.43(2026-12-31) · 볼리 토스 풀세트 — teacher-bolly-toss.html 전용 컨트롤러
 *  ① 학교 선택  — 다른 게임과 같은 공용 학교 선택기(ArcadeSchoolPicker: 학교 검색·?school_id=·세션 저장)를 시트 안에 그대로 쓴다.
 *  ② 난이도     — 쉬움·보통·어려움 3단계. 엔진(BeaguBollyToss.mount)에 difficulty 를 넘겨 중력·속도·바람·판정 폭이 실제로 달라진다.
 *                 학교를 고르면 그 학교의 게임 난이도(조사 자료 기준 EASY~EXTREME)에 맞춰 3단계 중 하나를 추천해 고른다.
 *  ③ 학교 순위표 — 학교별 최고 토스·참여 판 수를 난이도 필터와 함께 보여 주고 내 학교를 강조한다.
 *                 공식 서버(arcade-leaderboard?game=bolly_toss)가 열려 있으면 그 기록을 쓰고, 아직 없으면 이 기기 기록으로 보여 준다.
 *                 (서버 연동 초안은 sql/drafts/20261231_bolly_toss_arcade_v1.sql · docs/bolly-toss-arcade-edge-draft.md — 실DB 미적용)
 *  ④ 트로피     — 9종. 한 판이 끝날 때 조건을 확인해 새로 얻은 트로피를 토스트와 종료 화면에 띄우고 보관함에 남긴다.
 *  ⑤ 화면        — 상단 한 줄 HUD 외에는 글이 없다. 플레이 영역은 사이트 머리글 아래 화면 전체를 차지한다.
 */
(function () {
  "use strict";

  const API = "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/arcade-leaderboard";
  const KEYS = {
    difficulty: "beagu-bolly-toss-difficulty-v1",
    scores: "beagu-bolly-toss-scores-v1",
    trophies: "beagu-bolly-toss-trophies-v1",
    hint: "beagu-bolly-toss-hint-v1",
    sound: "beagu-bolly-toss-sound-v1",
    last: "beagu-bolly-toss-last-v1"
  };
  const DIFFS = [
    { key: "easy", label: "쉬움", note: "느린 공 · 넓은 세이브 판정 · 바람 없음" },
    { key: "normal", label: "보통", note: "기본 속도 · 약한 바람" },
    { key: "hard", label: "어려움", note: "빠른 공 · 강한 바람 · 좁은 세이브 판정" }
  ];
  const DIFF_LABEL = { easy: "쉬움", normal: "보통", hard: "어려움" };
  const SCHOOL_TIER_TO_DIFF = { easy: "easy", normal: "normal", hard: "hard", very_hard: "hard", extreme: "hard" };
  // 트로피 9종 — 엔진의 메달 기준(20·40·70·100토스)을 그대로 잇는다.
  const TROPHIES = [
    { id: "first", icon: "🎉", name: "첫 토스", how: "한 판 마치기", test: (f) => f.hits >= 1 },
    { id: "bronze", icon: "🥉", name: "동메달", how: "20토스", test: (f) => f.hits >= 20 },
    { id: "silver", icon: "🥈", name: "은메달", how: "40토스", test: (f) => f.hits >= 40 },
    { id: "gold", icon: "🥇", name: "금메달", how: "70토스", test: (f) => f.hits >= 70 },
    { id: "legend", icon: "🏆", name: "전설", how: "100토스", test: (f) => f.hits >= 100 },
    { id: "save5", icon: "🤾", name: "세이브왕", how: "한 판 나이스 세이브 5번", test: (f) => f.saves >= 5 },
    { id: "stay10", icon: "⏱️", name: "10초 생존", how: "10초 버티기", test: (f) => f.seconds >= 10 },
    { id: "hard30", icon: "🔥", name: "불꽃 토스", how: "어려움에서 30토스", test: (f) => f.difficulty === "hard" && f.hits >= 30 },
    { id: "school1", icon: "👑", name: "우리 학교 1위", how: "내 학교가 순위표 1위", test: (f) => f.schoolRank === 1 }
  ];
  const SCORES_LIMIT = 400;
  const RANK_LIMIT = 30;

  /* ── 저장소 ───────────────────────────────────────────────────── */
  function readJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); if (!raw) return fallback; const v = JSON.parse(raw); return v == null ? fallback : v; }
    catch (_) { return fallback; }
  }
  function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  function readFlag(key) { try { return localStorage.getItem(key) === "1"; } catch (_) { return false; } }
  function writeFlag(key) { try { localStorage.setItem(key, "1"); } catch (_) {} }

  function readDifficulty() {
    let saved = "";
    try { saved = localStorage.getItem(KEYS.difficulty) || ""; } catch (_) {}
    return DIFF_LABEL[saved] ? saved : "normal";
  }
  function saveDifficulty(key) { try { localStorage.setItem(KEYS.difficulty, key); } catch (_) {} }

  /* ── 학교 순위표 데이터(이 기기 기록 + 서버가 열려 있으면 서버) ── */
  function readScores() {
    const list = readJSON(KEYS.scores, []);
    if (!Array.isArray(list)) return [];
    return list.filter((x) => x && typeof x.school_id === "string" && /^[A-Z0-9]{7}$/.test(x.school_id) &&
      Number.isSafeInteger(x.hits) && x.hits >= 1 && DIFF_LABEL[x.difficulty]);
  }
  function recordScore(entry) {
    const list = readScores();
    list.push({
      school_id: entry.school_id, school_name: String(entry.school_name || "").slice(0, 60),
      difficulty: entry.difficulty, hits: entry.hits, seconds: entry.seconds | 0, saves: entry.saves | 0,
      at: entry.at
    });
    while (list.length > SCORES_LIMIT) list.shift();
    writeJSON(KEYS.scores, list);
  }
  function schoolBoard(difficulty) {
    const map = new Map();
    for (const s of readScores()) {
      if (difficulty && s.difficulty !== difficulty) continue;
      const cur = map.get(s.school_id) || { school_id: s.school_id, school_name: s.school_name, best: 0, plays: 0, at: "", difficulty: s.difficulty };
      if (s.hits > cur.best) { cur.best = s.hits; cur.difficulty = s.difficulty; }
      cur.plays += 1;
      if (String(s.at || "") > cur.at) cur.at = String(s.at || "");
      if (s.school_name) cur.school_name = s.school_name;
      map.set(s.school_id, cur);
    }
    return [...map.values()].sort((a, b) => b.best - a.best || b.plays - a.plays || a.school_name.localeCompare(b.school_name, "ko")).slice(0, RANK_LIMIT);
  }

  // 공식 서버(arcade-leaderboard)가 bolly_toss 를 아직 모르면(400 invalid_game) 이 값은 false 로 남고,
  // 화면은 이 기기 기록만 보여 준다. 서버가 열리면 같은 화면이 자동으로 서버 기록으로 바뀐다.
  //  - 서버가 게임을 아는지는 GET ?school_rank_snapshot=1 의 categories.bollyToss 로만 확인한다(볼리 토스를 모르는 서버여도 200 응답 → 콘솔 오류 없음).
  //  - 확인 결과는 6시간 동안 기억한다.
  const REMOTE_KEY = "beagu-bolly-toss-remote-v1";
  let remoteReady = false;
  async function serverSupportsBollyToss() {
    const cached = readJSON(REMOTE_KEY, null);
    if (cached && typeof cached.at === "number" && Date.now() - cached.at < 6 * 3600 * 1000) { remoteReady = cached.ok === true; return remoteReady; }
    try {
      const res = await fetch(API + "?school_rank_snapshot=1", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      const ok = !!(data && data.categories && data.categories.bollyToss);
      writeJSON(REMOTE_KEY, { ok, at: Date.now() });
      remoteReady = ok;
      return ok;
    } catch (_) { return false; }
  }
  async function fetchRemote(difficulty) {
    try {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 3500) : 0;
      const q = "?game=bolly_toss" + (difficulty ? "&difficulty=" + encodeURIComponent(difficulty) : "");
      const res = await fetch(API + q, { cache: "no-store", headers: { Accept: "application/json" }, ...(ctrl ? { signal: ctrl.signal } : {}) });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data || !Array.isArray(data.top10)) return null;
      remoteReady = true;
      return data.top10
        .filter((x) => x && Number.isFinite(Number(x.score)) && Number(x.score) >= 0)
        .map((x) => ({
          school_id: typeof x.school_id === "string" && /^[A-Z0-9]{7}$/.test(x.school_id) ? x.school_id : null,
          school_name: String(x.school_name || "학교 미등록").slice(0, 60),
          difficulty: DIFF_LABEL[x.difficulty] ? x.difficulty : null,
          best: Math.floor(Number(x.score)), plays: null
        }))
        .sort((a, b) => b.best - a.best)
        .slice(0, RANK_LIMIT);
    } catch (_) { return null; }
  }
  async function submitRemote(school, difficulty, round) {
    if (!remoteReady || !school || !/^[A-Z0-9]{7}$/.test(String(school.school_id || ""))) return false;
    try {
      const startRes = await fetch(API, {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", game: "bolly_toss", school_id: school.school_id })
      });
      if (!startRes.ok) return false;
      const start = await startRes.json().catch(() => null);
      if (!start || typeof start.session !== "string") return false;
      const res = await fetch(API, {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", game: "bolly_toss", session: start.session, difficulty, stats: { hits: round.hits, seconds: round.seconds, saves: round.saves } })
      });
      return res.ok;
    } catch (_) { return false; }
  }

  /* ── 트로피 ───────────────────────────────────────────────────── */
  function readTrophies() {
    const got = readJSON(KEYS.trophies, {});
    return got && typeof got === "object" && !Array.isArray(got) ? got : {};
  }
  function awardTrophies(facts) {
    const have = readTrophies();
    const unlocked = [];
    for (const t of TROPHIES) {
      if (have[t.id]) continue;
      let ok = false;
      try { ok = t.test(facts) === true; } catch (_) { ok = false; }
      if (ok) { have[t.id] = new Date().toISOString(); unlocked.push(t); }
    }
    if (unlocked.length) writeJSON(KEYS.trophies, have);
    return unlocked;
  }

  function init() {
    const host = document.getElementById("teacher-bolly-toss-mount");
    const main = document.getElementById("teacher-bolly-toss-protected");
    if (!host || !main) return;

    const $ = (id) => document.getElementById(id);
    const timeEl = $("btfTime"), hitsEl = $("btfHits"), bestEl = $("btfBest");
    const diffBtn = $("btfDiffBtn"), schoolBtn = $("btfSchoolBtn"), schoolNameEl = $("btfSchoolName");
    const trophyBtn = $("btfTrophyBtn"), restartTop = $("btfRestart");
    const schoolDlg = $("btfSchoolDlg"), diffDlg = $("btfDiffDlg"), hallDlg = $("btfHallDlg"), endDlg = $("btfEndDlg");
    const diffNote = $("btfDiffNote"), toastEl = $("btfToast");
    // 2027-01-01 입장 통일: 게임 전 화면(학교 선택 → 「▶ 이 학교로 시작」)과 게임 화면을 나눈다.
    const startScreen = $("btfStart"), gameWrap = $("btfGame"), startBtn = $("btfStartBtn"), practiceBtn = $("btfStartPractice"), startDetail = $("btfStartDetail"), pickerHome = $("btfStartPickerHome"), schoolMount = $("btfSchoolMount");

    let ctrl = null;
    let roundMs = 0;
    let lastTick = 0;
    let rafId = 0;
    let roundStartBest = 0;
    let roundOpen = false;
    let difficulty = readDifficulty();
    let school = null;
    let hintEl = null;
    let hintDone = false;
    let soundOn = true;
    try { if (localStorage.getItem(KEYS.sound) === "0") soundOn = false; } catch (_) {}
    let lastHits = -1;
    let rankFilter = "";
    let hallTab = "trophy";
    let pendingToast = []; // 종료 화면을 닫고 다음 판을 시작할 때 새 트로피를 토스트로도 알려 준다(시트와 겹치지 않게).

    /* ── 레이아웃: 사이트 머리글(데스크탑 좌측 메뉴 포함) 아래 오른쪽 화면 전체를 게임이 쓴다 ───── */
    function syncTop() {
      const head = document.querySelector(".beagu-unified-header");
      let top = 0, left = 0, right = 0;
      if (head && typeof head.getBoundingClientRect === "function") {
        const r = head.getBoundingClientRect();
        top = Math.max(0, Math.round(r.bottom));
        left = Math.max(0, Math.round(r.left));
        right = Math.max(0, Math.round(window.innerWidth - r.right));
      }
      main.style.setProperty("--btf-top", top + "px");
      main.style.setProperty("--btf-left", left + "px");
      main.style.setProperty("--btf-right", right + "px");
    }

    /* ── 난이도 ─────────────────────────────────────────────────── */
    function paintDifficulty() {
      if (diffBtn) {
        diffBtn.textContent = DIFF_LABEL[difficulty];
        diffBtn.dataset.diff = difficulty;
        diffBtn.setAttribute("aria-label", "난이도 " + DIFF_LABEL[difficulty]);
      }
      for (const b of document.querySelectorAll("[data-btf-diff]")) {
        const on = b.getAttribute("data-btf-diff") === difficulty;
        b.setAttribute("aria-pressed", String(on));
      }
      if (diffNote) {
        const d = DIFFS.find((x) => x.key === difficulty);
        diffNote.textContent = d ? d.note : "";
      }
    }
    function setDifficulty(key) {
      if (!DIFF_LABEL[key]) return;
      const changed = difficulty !== key;
      difficulty = key;
      saveDifficulty(key);
      paintDifficulty();
      if (changed && ctrl && roundOpen) restartGame();
    }

    /* ── 학교 ───────────────────────────────────────────────────── */
    function paintSchool() {
      if (schoolNameEl) schoolNameEl.textContent = school && school.school_name ? school.school_name : "학교";
      if (schoolBtn) {
        schoolBtn.classList.toggle("has-school", !!(school && school.school_id));
        schoolBtn.setAttribute("aria-label", school && school.school_name ? "선택한 학교 " + school.school_name : "학교 선택");
      }
    }
    function onSchoolChange(next) {
      school = next && next.school_id ? next : null;
      paintSchool();
      // 학교를 고르면 그 학교의 게임 난이도(조사 자료 기준)에 맞춰 3단계 중 하나를 추천해 고른다 — 그 뒤에 칩으로 바꾸면 그 선택을 따른다.
      if (school && school.eligible !== false) {
        const suggested = SCHOOL_TIER_TO_DIFF[school.difficulty] || "normal";
        if (suggested !== difficulty) setDifficulty(suggested);
      }
    }

    /* ── HUD ────────────────────────────────────────────────────── */
    function paintHud(state) {
      if (timeEl) timeEl.textContent = (Math.max(0, roundMs) / 1000).toFixed(1);
      if (hitsEl && state) {
        const next = String(state.hits | 0);
        if (hitsEl.textContent !== next) {
          hitsEl.textContent = next;
          if (state.state === "live") {
            hitsEl.classList.remove("is-pop");
            void hitsEl.offsetWidth;
            hitsEl.classList.add("is-pop");
          }
        }
      }
      if (bestEl && state) bestEl.textContent = String(Math.max(0, state.best | 0));
    }
    function paintSound() {
      const b = $("btfSound");
      if (!b) return;
      b.textContent = soundOn ? "🔊" : "🔇";
      b.setAttribute("aria-pressed", String(soundOn));
      b.setAttribute("aria-label", soundOn ? "효과음 끄기" : "효과음 켜기");
    }
    function toggleSound() {
      soundOn = !soundOn;
      try { localStorage.setItem(KEYS.sound, soundOn ? "1" : "0"); } catch (_) {}
      if (ctrl && typeof ctrl.setSound === "function") { try { ctrl.setSound(soundOn); } catch (_) {} }
      paintSound();
    }
    // 경기장 바닥·코트 라인 장식(페이지 전용, 입력을 가로막지 않는 aria-hidden 레이어)
    function decorate(stageEl) {
      if (!stageEl || stageEl.querySelector(".btf-court")) return;
      const deco = document.createElement("div");
      deco.className = "btf-court";
      deco.setAttribute("aria-hidden", "true");
      deco.innerHTML = '<svg viewBox="0 0 360 520" preserveAspectRatio="xMidYMid slice" focusable="false">' +
        '<defs><radialGradient id="btfCourtGlow" cx="50%" cy="8%" r="85%"><stop offset="0%" stop-color="#ffffff" stop-opacity=".75"/><stop offset="70%" stop-color="#ffffff" stop-opacity=".08"/></radialGradient></defs>' +
        '<rect width="360" height="520" fill="url(#btfCourtGlow)"/>' +
        '<g fill="none" stroke="#5b8be0" stroke-opacity=".22" stroke-width="1.4">' +
        '<path d="M-20 520 L120 236 L240 236 L380 520 Z"/>' +
        '<path d="M40 330 L320 330"/>' +
        '<path d="M62 520 L132 236"/><path d="M298 520 L228 236"/>' +
        '<ellipse cx="180" cy="418" rx="92" ry="30"/>' +
        '<ellipse cx="180" cy="418" rx="44" ry="14"/>' +
        '</g>' +
        '<g fill="#7fa7ea" fill-opacity=".24">' +
        '<circle cx="44" cy="96" r="2.4"/><circle cx="312" cy="132" r="2"/><circle cx="88" cy="188" r="2.2"/><circle cx="292" cy="208" r="1.8"/><circle cx="130" cy="64" r="1.8"/><circle cx="238" cy="82" r="2.2"/><circle cx="196" cy="150" r="1.6"/>' +
        '</g>' +
        '</svg>';
      stageEl.insertBefore(deco, stageEl.firstChild);
    }
    function hideHint() {
      if (hintEl) hintEl.hidden = true;
      hintDone = true;
    }
    function paintHint(state) {
      if (!hintEl || hintDone) return;
      const ball = state && state.balls && state.balls[0];
      if (!ball) { hintEl.hidden = true; return; }
      hintEl.hidden = false;
      hintEl.style.left = Math.round(ball.x + state.ballSize / 2) + "px";
      hintEl.style.top = Math.round(ball.y + state.ballSize / 2) + "px";
    }
    function loop(now) {
      rafId = requestAnimationFrame(loop);
      if (!ctrl) return;
      let state = null;
      try { state = ctrl.getState(); } catch (_) { state = null; }
      if (!state) return;
      if (state.state === "live") {
        if (lastTick) roundMs += Math.max(0, Math.min(100, now - lastTick));
        if (!hintDone) hideHint();
      }
      lastTick = now;
      paintHud(state);
      if (state.state === "ready") paintHint(state);
    }
    function startLoop() {
      if (rafId) return;
      lastTick = 0;
      rafId = requestAnimationFrame(loop);
    }
    function stopLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

    /* ── 엔진 시작·정지 ─────────────────────────────────────────── */
    function stop() {
      stopLoop();
      if (ctrl) { try { ctrl.stop(); } catch (_) {} ctrl = null; }
      roundOpen = false;
    }
    function start() {
      if (ctrl) return;
      const engine = window.BeaguBollyToss;
      if (!engine || typeof engine.mount !== "function") return;
      try {
        ctrl = engine.mount(host, {
          floorLabel: '바닥',
          difficulty,
          autoRestart: false,
          waiting: false,
          sound: soundOn,
          onLose: () => { window.setTimeout(handleLose, 0); }
        });
      } catch (_) { ctrl = null; return; }
      // 힌트는 무대(.toss-stage) 안에 붙여 볼리 좌표 그대로 쓴다(무대가 다시 만들어지면 다시 붙인다).
      const stageEl = host.querySelector(".toss-stage");
      if (hintEl && stageEl && hintEl.parentNode !== stageEl) stageEl.append(hintEl);
      decorate(stageEl);
      roundMs = 0;
      lastTick = 0;
      lastHits = -1;
      roundOpen = true;
      try { roundStartBest = ctrl.getState().best | 0; } catch (_) { roundStartBest = 0; }
      const state = (() => { try { return ctrl.getState(); } catch (_) { return null; } })();
      paintHud(state);
      startLoop();
    }
    function restartGame() {
      stop();
      start();
      if (pendingToast.length) { toastTrophies(pendingToast); pendingToast = []; }
    }

    /* ── 한 판 끝 ───────────────────────────────────────────────── */
    function handleLose() {
      if (!roundOpen || !ctrl) return;
      roundOpen = false;
      let state = null;
      try { state = ctrl.getState(); } catch (_) { state = null; }
      const hits = state ? state.hits | 0 : 0;
      const saves = state ? state.saves | 0 : 0;
      const bestCombo = state ? state.bestCombo | 0 : 0;
      const perfects = state ? state.perfects | 0 : 0;
      const seconds = Math.round(Math.max(0, roundMs) / 100) / 10;
      const at = new Date().toISOString();
      const isRecord = roundStartBest >= 1 && hits > roundStartBest;
      const isFirst = roundStartBest === 0 && hits >= 1;
      const prevRound = readJSON(KEYS.last, null);
      const prevHits = prevRound && Number.isFinite(prevRound.hits) ? prevRound.hits | 0 : null;
      writeJSON(KEYS.last, { hits, at });
      let schoolRank = 0;
      if (school && school.school_id && hits >= 1) {
        recordScore({ school_id: school.school_id, school_name: school.school_name, difficulty, hits, seconds, saves, at });
        const board = schoolBoard(difficulty);
        const idx = board.findIndex((r) => r.school_id === school.school_id);
        if (idx >= 0) schoolRank = idx + 1;
        void submitRemote(school, difficulty, { hits, seconds, saves });
      }
      const fresh = awardTrophies({ hits, seconds, saves, difficulty, schoolRank });
      pendingToast = fresh || [];
      showEnd({ hits, isRecord, isFirst, fresh, bestCombo, perfects, prevHits });
    }
    function toastTrophies(fresh) {
      if (!toastEl || !fresh || !fresh.length) return;
      const t = fresh[0];
      toastEl.textContent = t.icon + " " + t.name + (fresh.length > 1 ? " 외 " + (fresh.length - 1) : "");
      toastEl.classList.add("is-show");
      window.setTimeout(() => toastEl.classList.remove("is-show"), 1900);
    }
    function showEnd(info) {
      const score = $("btfEndScore"), badge = $("btfEndBadge"), freshBox = $("btfEndNew"), meta = $("btfEndMeta");
      if (score) score.textContent = String(info.hits);
      if (badge) {
        badge.hidden = !(info.isRecord || info.isFirst);
        badge.className = "btf-end-badge " + (info.isRecord ? "is-record" : "is-first");
        badge.textContent = info.isRecord ? "✨ 신기록" : (info.isFirst ? "첫 기록" : "");
      }
      if (freshBox) {
        freshBox.replaceChildren();
        for (const t of info.fresh || []) {
          const s = document.createElement("span");
          s.textContent = t.icon + " " + t.name;
          freshBox.append(s);
        }
      }
      if (meta) {
        const parts = [DIFF_LABEL[difficulty]];
        if (school && school.school_name) parts.push(school.school_name);
        if (info.bestCombo >= 2) parts.push("최고 콤보 " + info.bestCombo);
        if (info.perfects >= 1) parts.push("PERFECT " + info.perfects);
        meta.textContent = parts.join(" · ");
      }
      const tipEl = $("btfEndTip");
      if (tipEl) {
        const steps = [{ at: 20, icon: "🥉", name: "동메달" }, { at: 40, icon: "🥈", name: "은메달" }, { at: 70, icon: "🥇", name: "금메달" }, { at: 100, icon: "🏆", name: "전설" }];
        const next = steps.find((x) => info.hits < x.at);
        const bits = [];
        if (info.prevHits !== null && info.prevHits !== info.hits) {
          const d = info.hits - info.prevHits;
          bits.push(d > 0 ? "지난 판보다 +" + d + "토스!" : "지난 판보다 " + (-d) + "토스 아쉬워요");
        }
        if (next) bits.push("다음 목표: " + next.icon + " " + next.name + "까지 " + (next.at - info.hits) + "토스");
        else bits.push("전설 달성! 한 번 더 도전해 보세요");
        tipEl.textContent = bits.join(" · ");
      }
      openDialog(endDlg);
    }

    /* ── dialog helpers ─────────────────────────────────────────── */
    function openDialog(dlg) { if (dlg && !dlg.open) { try { dlg.showModal(); } catch (_) { dlg.setAttribute("open", ""); } } }
    function closeDialog(dlg) { if (dlg && dlg.open) { try { dlg.close(); } catch (_) { dlg.removeAttribute("open"); } } }

    /* ── 트로피 보관함 · 순위표 ─────────────────────────────────── */
    function paintTrophies() {
      const grid = $("btfTrophyGrid"), count = $("btfTrophyCount");
      if (!grid) return;
      const have = readTrophies();
      grid.replaceChildren();
      let got = 0;
      for (const t of TROPHIES) {
        const li = document.createElement("li");
        const on = !!have[t.id];
        if (on) got += 1;
        li.className = on ? "is-on" : "";
        li.title = t.name + " · " + t.how;
        const b = document.createElement("b"); b.setAttribute("aria-hidden", "true"); b.textContent = t.icon;
        const span = document.createElement("span"); span.textContent = t.name;
        const small = document.createElement("small"); small.textContent = t.how;
        li.append(b, span, small);
        li.setAttribute("aria-label", t.name + " · " + t.how + (on ? " · 획득" : " · 미획득"));
        grid.append(li);
      }
      if (count) count.textContent = "🏆 " + got + " / " + TROPHIES.length;
    }
    let rankToken = 0;
    async function paintRank() {
      const list = $("btfRankList"), note = $("btfRankNote");
      if (!list) return;
      const token = ++rankToken;
      const board = schoolBoard(rankFilter);
      const mineId = school && school.school_id ? school.school_id : "";
      const draw = (rows, fromServer) => {
        if (token !== rankToken) return;
        list.replaceChildren();
        if (!rows.length) {
          const p = document.createElement("p");
          p.className = "btf-rank-empty";
          p.textContent = fromServer ? "아직 등록된 학교 기록이 없어요." : "🏫 학교를 고르고 한 판 끝내면 여기에 쌓여요.";
          list.append(p);
        } else {
          const head = document.createElement("div");
          head.className = "btf-rank-head";
          for (const h of ["#", "학교", "최고", "판"]) { const s = document.createElement("span"); s.textContent = h; head.append(s); }
          list.append(head);
          const ol = document.createElement("ol");
          ol.className = "btf-rank-list";
          rows.forEach((r, i) => {
            const li = document.createElement("li");
            li.className = "btf-rank-row" + (mineId && r.school_id === mineId ? " is-mine" : "");
            const no = document.createElement("span"); no.className = "r-no"; no.textContent = String(i + 1);
            const sc = document.createElement("span"); sc.className = "r-school";
            if (r.school_id) {
              const a = document.createElement("a");
              a.href = "school-link.html?school_id=" + encodeURIComponent(r.school_id);
              a.textContent = r.school_name || "학교";
              sc.append(a);
            } else {
              const n = document.createElement("span"); n.textContent = r.school_name || "학교 미등록"; sc.append(n);
            }
            if (r.difficulty) {
              const d = document.createElement("em"); d.className = "r-diff " + r.difficulty; d.textContent = DIFF_LABEL[r.difficulty] || "";
              sc.append(d);
            }
            const best = document.createElement("span"); best.className = "r-best"; best.textContent = r.best + "회";
            const plays = document.createElement("span"); plays.className = "r-plays"; plays.textContent = r.plays === null || r.plays === undefined ? "" : r.plays + "판";
            li.append(no, sc, best, plays);
            ol.append(li);
          });
          list.append(ol);
        }
        if (note) note.textContent = fromServer ? "공식 기록 · 익명" : "이 기기 기록";
      };
      draw(board, false);
      if (await serverSupportsBollyToss()) {
        const remote = await fetchRemote(rankFilter);
        if (remote) draw(remote, true);
      }
    }
    function showHall(tab) {
      hallTab = tab === "rank" ? "rank" : "trophy";
      for (const b of document.querySelectorAll("[data-btf-tab]")) b.setAttribute("aria-selected", String(b.getAttribute("data-btf-tab") === hallTab));
      const tp = $("btfTrophyPanel"), rp = $("btfRankPanel");
      if (tp) tp.hidden = hallTab !== "trophy";
      if (rp) rp.hidden = hallTab !== "rank";
      if (hallTab === "trophy") paintTrophies(); else void paintRank();
      openDialog(hallDlg);
    }
    function paintRankFilter() {
      for (const b of document.querySelectorAll("[data-btf-rank-filter]")) {
        const v = b.getAttribute("data-btf-rank-filter") || "";
        b.setAttribute("aria-pressed", String(v === rankFilter));
      }
    }

    /* ── 이벤트 연결 ────────────────────────────────────────────── */
    if (diffBtn) diffBtn.addEventListener("click", () => { paintDifficulty(); openDialog(diffDlg); });
    for (const b of document.querySelectorAll("[data-btf-diff]")) {
      b.addEventListener("click", () => { setDifficulty(b.getAttribute("data-btf-diff")); closeDialog(diffDlg); });
    }
    if (schoolBtn) schoolBtn.addEventListener("click", () => { ensurePicker(); movePickerTo(schoolMount); openDialog(schoolDlg); });
    window.addEventListener("load", () => { ensurePicker(); syncTop(); });
    window.addEventListener("load", paintStart);
    if (startBtn) startBtn.addEventListener("click", () => {
      const chosen = picker && typeof picker.get === "function" ? picker.get() : null;
      if (chosen && chosen.eligible === true) { beginFromStart(true); return; }
      if (chosen && picker && typeof picker.resetForChange === "function") picker.resetForChange();
      else if (picker && typeof picker.focus === "function") picker.focus();
    });
    if (practiceBtn) practiceBtn.addEventListener("click", () => beginFromStart(false));
    if (trophyBtn) trophyBtn.addEventListener("click", () => showHall("trophy"));
    const soundBtn = $("btfSound");
    if (soundBtn) soundBtn.addEventListener("click", () => { toggleSound(); });
    paintSound();
    if (restartTop) restartTop.addEventListener("click", () => { closeDialog(endDlg); restartGame(); });
    for (const b of document.querySelectorAll("[data-btf-tab]")) {
      b.addEventListener("click", () => {
        hallTab = b.getAttribute("data-btf-tab") === "rank" ? "rank" : "trophy";
        for (const other of document.querySelectorAll("[data-btf-tab]")) other.setAttribute("aria-selected", String(other === b));
        const tp = $("btfTrophyPanel"), rp = $("btfRankPanel");
        if (tp) tp.hidden = hallTab !== "trophy";
        if (rp) rp.hidden = hallTab !== "rank";
        if (hallTab === "trophy") paintTrophies(); else void paintRank();
      });
    }
    for (const b of document.querySelectorAll("[data-btf-rank-filter]")) {
      b.addEventListener("click", () => { rankFilter = b.getAttribute("data-btf-rank-filter") || ""; paintRankFilter(); void paintRank(); });
    }
    for (const dlg of [schoolDlg, diffDlg, hallDlg, endDlg]) {
      if (!dlg) continue;
      dlg.addEventListener("click", (event) => { if (event.target === dlg) closeDialog(dlg); });
    }
    // 학교 시트를 닫으면 선택기를 제자리(게임 전 화면)로 돌려놓는다. 학교를 고르지 않고 닫으면 한 번만 안내한다.
    if (schoolDlg) schoolDlg.addEventListener("close", () => {
      movePickerTo(pickerHome);
      const chosen = picker && typeof picker.get === "function" ? picker.get() : school;
      if (chosen && chosen.school_id) return;
      if (schoolDismissToastShown) return;
      schoolDismissToastShown = true;
      notify("학교를 고르면 기록이 순위표에 쌓여요");
    });
    const againBtn = $("btfAgain"), endRankBtn = $("btfEndRank");
    if (againBtn) againBtn.addEventListener("click", () => { closeDialog(endDlg); restartGame(); });
    if (endRankBtn) endRankBtn.addEventListener("click", () => { closeDialog(endDlg); showHall("rank"); });

    // 점수 저장 뒤 순위표가 열려 있으면 다시 그린다.
    window.addEventListener("beagu:bolly-toss-record", () => { if (hallDlg && hallDlg.open && hallTab === "rank") void paintRank(); });

    /* ── 게이트(Lv.2) ───────────────────────────────────────────── */
    window.addEventListener("beagu:bolly-toss-gate", (event) => {
      const unlocked = !!(event && event.detail && event.detail.unlocked);
      if (unlocked) {
        main.hidden = false;
        document.body.classList.add("btf-open");
        try { window.scrollTo(0, 0); } catch (_) {}
        syncTop();
        window.setTimeout(syncTop, 400);
        window.setTimeout(syncTop, 1400);
        showStart();
      } else {
        stop();
        if (endDlg && endDlg.open) closeDialog(endDlg);
        document.body.classList.remove("btf-open");
        main.hidden = true;
        showStartScreenOnly();
      }
    });
    window.addEventListener("resize", syncTop);
    window.addEventListener("pagehide", stop);
    // 스킨이 바뀌면(스토어 적용·서버 스킨 동기화) 아직 첫 타격 전인 판은 새 스킨 볼리로 다시 그린다.
    window.addEventListener("beagu:bolly-skin-change", () => {
      try {
        const st = ctrl ? ctrl.getState() : null;
        if (st && st.state === "ready" && (st.hits | 0) === 0) restartGame();
      } catch (_) {}
    });

    /* ── 공용 학교 선택기(다른 게임과 같은 부품) ────────────────── */
    // 이 모듈은 곧바로 돌고 arcade-school-picker 는 defer 로 늦게 오므로, 처음 필요한 때(또는 load 뒤) 만든다.
    let picker = null;
    let schoolDismissToastShown = false;
    function ensurePicker() {
      if (picker) return picker;
      if (typeof window.ArcadeSchoolPicker !== "function" || !$("btfSchoolPicker")) return null;
      try {
        picker = new window.ArcadeSchoolPicker("#btfSchoolPicker");
        picker.onChange = (next) => {
          onSchoolChange(next);
          paintStart();
          if (next && next.school_id && schoolDlg && schoolDlg.open) window.setTimeout(() => closeDialog(schoolDlg), 350);
        };
        if (picker.get && picker.get()) onSchoolChange(picker.get());
      } catch (_) { picker = null; }
      return picker;
    }
    function notify(text) {
      if (!toastEl || !text) return;
      toastEl.textContent = text;
      toastEl.classList.add("is-show");
      window.setTimeout(() => toastEl.classList.remove("is-show"), 2200);
    }
    // 선택기 노드를 게임 전 화면과 학교 시트 사이에서 옮긴다(같은 선택기 하나만 쓴다).
    function movePickerTo(target) {
      const node = $("btfSchoolPicker");
      if (!node || !target || node.parentNode === target) return;
      target.append(node);
    }

    /* ── 게임 전 화면(입장 통일): 학교 선택 → 「▶ 이 학교로 시작」 ─────── */
    // 게이트를 통과하면 바로 게임을 시작하지 않고, 게임 전 화면에서 학교를 고른 뒤 시작한다.
    // ?school_id= 나 이 탭 세션에 이미 고른 학교가 있으면 선택기가 복원해 시작 버튼을 바로 켠다.
    // 「🏫 학교 없이 연습하기」로 학교 없이도 바로 시작할 수 있다. 시작 전에는 타이머도 공도 없다.
    function paintStart() {
      const p = ensurePicker();
      const chosen = p && typeof p.get === "function" ? p.get() : null;
      const entry = window.ArcadeGameEntry;
      if (entry) {
        entry.applyButton(startBtn, chosen);
        if (startDetail) { startDetail.textContent = entry.detail(chosen); startDetail.hidden = !startDetail.textContent; }
      } else if (startBtn) {
        startBtn.textContent = chosen && chosen.eligible === true ? "▶ 이 학교로 시작" : chosen ? "🏫 다른 학교 검색" : "🏫 학교 선택하기";
        if (startDetail) { startDetail.textContent = chosen ? (chosen.eligible === true ? "" : "2026년 조사 참여 후 시작 가능") : "게임 난이도는 고른 학교가 정합니다."; startDetail.hidden = !startDetail.textContent; }
      }
      if (startBtn) startBtn.disabled = false;
    }
    function showStartScreenOnly() {
      if (startScreen) startScreen.hidden = false;
      if (gameWrap) gameWrap.hidden = true;
      movePickerTo(pickerHome);
    }
    function showStart() {
      stop();
      showStartScreenOnly();
      paintStart();
      syncTop();
      // 선택기의 ?school_id=·세션 복원은 비동기라 복원이 끝난 뒤 한 번 더 그린다(onChange→paintStart).
      window.setTimeout(paintStart, 400);
    }
    function beginFromStart(withSchool) {
      if (!startScreen || startScreen.hidden) return;
      const p = ensurePicker();
      const chosen = p && typeof p.get === "function" ? p.get() : null;
      if (withSchool && (!chosen || chosen.eligible !== true)) {
        if (chosen && p && typeof p.resetForChange === "function") p.resetForChange();
        else if (p && typeof p.focus === "function") p.focus();
        return;
      }
      if (withSchool) onSchoolChange(chosen);
      else { school = null; paintSchool(); }
      if (startScreen) startScreen.hidden = true;
      if (gameWrap) gameWrap.hidden = false;
      syncTop();
      start();
      window.setTimeout(syncTop, 120);
    }

    // 첫 한 번만 보이는 탭 힌트 — 볼리 옆에 반투명 손가락
    if (!hintDone) {
      hintEl = document.createElement("span");
      hintEl.className = "btf-hint";
      hintEl.setAttribute("aria-hidden", "true");
      hintEl.textContent = "👆";
      hintEl.hidden = true;
      host.append(hintEl);
    }
    paintDifficulty();
    paintSchool();
    paintRankFilter();
    // 게이트가 이미 열어 둔 뒤에 이 스크립트가 돌았을 때(재방문·뒤로가기)도 게임 전 화면을 보여 준다.
    if (!main.hidden) { document.body.classList.add("btf-open"); syncTop(); showStart(); }
  }

  if (document.getElementById("teacher-bolly-toss-mount")) init();
  else document.addEventListener("DOMContentLoaded", init);

  window.BeaguBollyTossFull = { TROPHIES, DIFFS, KEYS, readScores, schoolBoard, awardTrophies };
})();
