/* v2.02.43(2026-12-31) · 볼리 토스 풀세트 — 명예의 전당(arcade-history.html?game=bolly_toss)의 학교별 순위표
 *  - 고정된 공식 기록 스크립트(js/arcade-history-v1.js)는 손대지 않는다.
 *    이 파일은 그 뒤에 얹혀, 볼리 토스 탭일 때만 «이 기기의 학교별 순위표»를 기록 목록 맨 위에 더한다.
 *  - teacher-bolly-toss.html 의 「🏆 보관함 → 학교 순위표」와 같은 저장소(beagu-bolly-toss-scores-v1)를 읽는다.
 *  - 난이도 선택(#difficulty)이 바뀌면 그 난이도 기록만 다시 그린다(고정 스크립트가 목록을 비운 뒤에 돈다).
 */
(function () {
  "use strict";
  const params = new URLSearchParams(window.location.search);
  if (params.get("game") !== "bolly_toss") return;
  const DIFF = { easy: "EASY", normal: "NORMAL", hard: "HARD" };
  const $ = (id) => document.getElementById(id);
  const list = $("recordList");
  const selector = $("difficulty");
  if (!list) return;

  function readScores() {
    try {
      const a = JSON.parse(localStorage.getItem("beagu-bolly-toss-scores-v1") || "[]");
      if (!Array.isArray(a)) return [];
      return a.filter((x) => x && typeof x.school_id === "string" && /^[A-Z0-9]{7}$/.test(x.school_id) && Number.isSafeInteger(x.hits) && x.hits >= 1 && DIFF[x.difficulty]);
    } catch (_) { return []; }
  }
  function board(tier) {
    const map = new Map();
    for (const s of readScores()) {
      if (tier && s.difficulty !== tier) continue;
      const cur = map.get(s.school_id) || { school_id: s.school_id, school_name: String(s.school_name || "학교"), best: 0, plays: 0, difficulty: s.difficulty };
      if (s.hits > cur.best) { cur.best = s.hits; cur.difficulty = s.difficulty; }
      cur.plays += 1;
      if (s.school_name) cur.school_name = String(s.school_name);
      map.set(s.school_id, cur);
    }
    return [...map.values()].sort((a, b) => b.best - a.best || b.plays - a.plays || a.school_name.localeCompare(b.school_name, "ko")).slice(0, 10);
  }
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = String(text); return n; }

  function paint() {
    const old = list.querySelector(".toss-board");
    if (old) old.remove();
    const tier = selector && DIFF[selector.value] ? selector.value : "";
    const rows = board(tier);
    const sec = el("section", "history-record toss-board");
    sec.append(el("h2", "history-school", "🏫 학교 순위표"), el("p", "history-note", "이 기기 기록 · " + (tier ? "난이도 " + DIFF[tier] : "전체 난이도")));
    if (!rows.length) sec.append(el("p", "history-empty", "아직 학교를 고르고 마친 기록이 없어요. 「플레이 → 볼리 토스」에서 🏫 학교를 고르고 한 판 끝내면 여기에 쌓여요."));
    else {
      const ol = el("ol", "toss-board-list");
      rows.forEach((r, i) => {
        const li = el("li", "toss-board-row");
        const link = el("a", "history-school-link", r.school_name);
        link.href = "school-link.html?school_id=" + encodeURIComponent(r.school_id);
        li.append(el("span", "hall-rank", i + 1), link, el("span", "hall-hits", r.best.toLocaleString("ko-KR") + "회"), el("span", "hall-when", r.plays + "판"));
        ol.append(li);
      });
      sec.append(ol);
    }
    list.prepend(sec);
    const toolbar = selector && selector.closest ? selector.closest(".history-toolbar") : null;
    if (toolbar) toolbar.hidden = false;
    const scope = $("historyScope");
    if (scope) scope.textContent = "이 기기의 기록 · 높은 토스 순";
  }

  if (selector) selector.addEventListener("change", paint);
  paint();
})();
