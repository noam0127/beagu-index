/* v2.02.43(2027-01-01) · 볼리 토스 명예의 전당 — 「학교별 TOP 10」의 「볼리 토스 최고기록」 축
 *  - 공식 학교 순위 스냅샷에 categories.bollyToss 가 있으면 그 공식 기록을 보여 준다.
 *    (서버 초안: sql/drafts/20261231_bolly_toss_arcade_v1.sql · docs/bolly-toss-arcade-edge-draft.md — 실DB 미적용)
 *  - 아직 없으면 이 기기에 저장된 학교별 최고 토스(beagu-bolly-toss-scores-v1)로 TOP 10 을 채운다.
 *    teacher-bolly-toss.html 의 「🏆 보관함 → 학교 순위표」와 같은 저장소를 읽는다.
 *  - 행 구성(순위 번호·학교명·점수)은 다른 분야와 같다 — 그리기는 공용 순위 패널(BeaguGameRankPanel)이 맡는다.
 */
(function (root) {
  "use strict";
  if (!root || root.BeaguBollyTossHistory) return;
  var DIFF = { easy: "EASY", normal: "NORMAL", hard: "HARD" };
  var SCORES_KEY = "beagu-bolly-toss-scores-v1";
  var SCHOOL_ID = /^[A-Z0-9]{7}$/;
  function number(n) { return Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))).toLocaleString("ko-KR") : "—"; }
  function readScores() {
    try {
      var a = JSON.parse(root.localStorage.getItem(SCORES_KEY) || "[]");
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) {
        return x && typeof x.school_id === "string" && SCHOOL_ID.test(x.school_id) &&
          Number.isSafeInteger(x.hits) && x.hits >= 1 && DIFF[x.difficulty];
      });
    } catch (_) { return []; }
  }
  function localRows() {
    var map = new Map();
    var scores = readScores();
    for (var i = 0; i < scores.length; i++) {
      var s = scores[i];
      var cur = map.get(s.school_id) || { schoolId: s.school_id, schoolName: String(s.school_name || "학교"), value: 0, plays: 0 };
      if (s.hits > cur.value) cur.value = s.hits;
      cur.plays += 1;
      if (s.school_name) cur.schoolName = String(s.school_name);
      map.set(s.school_id, cur);
    }
    return Array.from(map.values())
      .sort(function (a, b) { return b.value - a.value || b.plays - a.plays || a.schoolName.localeCompare(b.schoolName, "ko"); })
      .slice(0, 10)
      .map(function (r, idx) { return { rank: idx + 1, schoolId: r.schoolId, schoolName: r.schoolName, value: r.value }; });
  }
  function officialRows(raw) {
    var rows = raw && raw.scope === "verified_complete" && raw.categories && Array.isArray(raw.categories.bollyToss) ? raw.categories.bollyToss : [];
    var out = [];
    for (var i = 0; i < rows.length && out.length < 10; i++) {
      var r = rows[i];
      if (!r || typeof r.schoolId !== "string" || !SCHOOL_ID.test(r.schoolId) || typeof r.schoolName !== "string" || !r.schoolName.trim() ||
        !Number.isSafeInteger(r.value) || r.value < 1) continue;
      out.push({ rank: out.length + 1, schoolId: r.schoolId, schoolName: r.schoolName.trim().slice(0, 100), value: r.value });
    }
    return out;
  }
  function board(raw) {
    var official = officialRows(raw);
    if (official.length) return { rows: official, scope: "볼리 토스 최고기록 · 공식 기록 · 익명" };
    return { rows: localRows(), scope: "볼리 토스 최고기록 · 이 기기 기록" };
  }
  function extraCategory(readSnapshot) {
    return {
      key: "bollyToss",
      label: "볼리 토스 최고기록",
      color: "rose",
      format: function (value) { return number(value) + "회"; },
      emptyText: "아직 학교를 고르고 마친 기록이 없어요. 볼리 토스에서 🏫 학교를 고르고 한 판 끝내면 여기에 쌓여요.",
      errorText: "볼리 토스 학교 기록을 불러오지 못했어요.",
      read: async function () {
        var raw = null;
        try { if (typeof readSnapshot === "function") raw = await readSnapshot(); } catch (_) {}
        return board(raw);
      }
    };
  }
  root.BeaguBollyTossHistory = Object.freeze({ extraCategory: extraCategory, board: board, localRows: localRows, officialRows: officialRows, SCORES_KEY: SCORES_KEY });
})(window);
