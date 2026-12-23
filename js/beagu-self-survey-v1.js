import { SURVEY_CATALOG } from "./beagu-survey-catalog-v1.js";

export const STAGE1_QUESTIONS = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13"];
export const STAGE2_QUESTIONS = ["Q14", "Q15", "Q16", "Q17", "Q18", "Q19", "Q20", "Q21", "Q22", "Q23", "Q24", "Q25", "Q26", "Q27"];
export const STAGE3_QUESTIONS = ["Q28", "Q29", "Q30", "Q31", "Q32", "Q33", "Q34", "Q35", "Q36", "Q37"];
export const STAGE4_QUESTIONS = ["Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44", "Q45", "Q46", "Q47", "Q48", "Q49", "Q50", "Q51"];

export const STAGE_DEFS = Object.freeze({
  1: Object.freeze({ stage: 1, title: "1단계 · 필수 핵심 문항", points: 100, questions: STAGE1_QUESTIONS }),
  2: Object.freeze({ stage: 2, title: "2단계 · 근무시간 · 복무", points: 30, questions: STAGE2_QUESTIONS }),
  3: Object.freeze({ stage: 3, title: "3단계 · 교직원 · 업무분장", points: 35, questions: STAGE3_QUESTIONS }),
  4: Object.freeze({ stage: 4, title: "4단계 · 학교문화 · 자유의견", points: 35, questions: STAGE4_QUESTIONS }),
});

const Q51_SPEC = Object.freeze({
  kind: "textarea",
  question: "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요? (선택)",
  description: "이 항목은 비공개로 보관되며 외부에 그대로 노출되지 않습니다. 건너뛰고 바로 제출할 수도 있습니다.",
  optional: true,
});

const DRAFT_KEY = "beagu_self_survey_draft_v1";

export function getQuestionSpec(qKey) {
  if (qKey === "Q51") return Q51_SPEC;
  return SURVEY_CATALOG[qKey] || null;
}

export function isQuestionAnswered(qKey, val) {
  const spec = getQuestionSpec(qKey);
  if (!spec) return false;
  if (spec.optional) return true;
  if (spec.kind === "multi") return Array.isArray(val) && val.length > 0;
  if (spec.kind === "grid") {
    if (!val || typeof val !== "object") return false;
    return (spec.rows || []).every((row) => typeof val[row] === "string" && val[row].length > 0);
  }
  return typeof val === "string" && val.trim().length > 0;
}

export function computeEarnedPoints(completedStages) {
  if (!Array.isArray(completedStages)) return 0;
  const seen = new Set();
  let sum = 0;
  for (const s of completedStages) {
    const def = STAGE_DEFS[Number(s)];
    if (def && !seen.has(def.stage)) {
      seen.add(def.stage);
      sum += def.points;
    }
  }
  return sum;
}

function escapeAttr(str) {
  return String(str ?? "").replace(/"/g, "&quot;");
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function saveDraft(draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch (_) {
    // ignore quota errors
  }
}

async function callSurveyApi(action, payload) {
  const base = typeof window !== "undefined" && window.SUPABASE_URL
    ? `${window.SUPABASE_URL}/functions/v1/beagu-survey-api`
    : "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-survey-api";
  const headers = { "Content-Type": "application/json" };
  try {
    if (typeof supabaseClient !== "undefined" && supabaseClient?.auth) {
      const { data } = await supabaseClient.auth.getSession();
      if (data?.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    }
  } catch (_) {
    // proceed without bearer if unavailable
  }
  const res = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, ...payload }),
  });
  return res.json();
}

function mountSelfSurvey() {
  const root = document.getElementById("beagu-self-survey-app");
  const startBtn = document.getElementById("beaguSelfSurveyStart");
  if (!root || !startBtn) return;

  const state = Object.assign(
    {
      stage: 1,
      step: 0, // 0 = school (stage 1), 1..N = question index, -1 = stage complete screen
      sessionId: null,
      school: null,
      answers: {},
      completedStages: [],
      saving: false,
      statusText: "",
    },
    loadDraft() || {},
  );

  if (state.sessionId || Object.keys(state.answers || {}).length > 0 || state.school) {
    const pts = computeEarnedPoints(state.completedStages);
    startBtn.textContent = pts > 0
      ? `이어서 설문하기 (현재 ${pts}pt · ${state.stage}단계)`
      : `이어서 설문하기 (${state.stage}단계 진행 중)`;
  }

  function persist() {
    saveDraft({
      stage: state.stage,
      step: state.step,
      sessionId: state.sessionId,
      school: state.school,
      answers: state.answers,
      completedStages: state.completedStages,
    });
  }

  function render() {
    const stageDef = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    const questions = stageDef.questions;
    const totalSteps = questions.length;
    const answeredCount = questions.filter((q) => !getQuestionSpec(q)?.optional && isQuestionAnswered(q, state.answers[q])).length;
    const requiredCount = questions.filter((q) => !getQuestionSpec(q)?.optional).length || totalSteps;
    const pct = state.stage === 1 && state.step === 0 ? 0 : Math.min(100, Math.round((answeredCount / requiredCount) * 100));
    const earnedPoints = computeEarnedPoints(state.completedStages);

    if (state.step === -1) {
      const nextStage = state.stage < 4 ? state.stage + 1 : null;
      const nextDef = nextStage ? STAGE_DEFS[nextStage] : null;
      const reachedLv2 = earnedPoints >= 200;
      root.innerHTML = `
        <div class="bss-done-box">
          <span class="bss-reward-pill">🎉 ${state.stage}단계 완료 · +${stageDef.points}pt (누적 ${earnedPoints}pt)</span>
          <h2 class="bss-q-title">${reachedLv2 ? "Lv.2 (200pt) 달성을 축하합니다!" : `${stageDef.title} 응답을 마쳤습니다.`}</h2>
          <p class="bss-q-desc">${state.school ? `${state.school.school_name} 기록이 안전하게 저장되었습니다.` : "응답이 저장되었습니다."} ${nextDef ? `이어서 ${nextDef.title}(+${nextDef.points}pt)에 참여하실 수 있습니다.` : "모든 단계의 응답을 완료해 주셔서 감사합니다."}</p>
          <div class="bss-nav">
            <button type="button" class="bss-nav-btn" id="bssReviewBtn">이 단계 다시 보기</button>
            ${nextDef ? `<button type="button" class="bss-nav-btn primary" id="bssNextStageBtn">${nextDef.title} 시작 (+${nextDef.points}pt)</button>` : ""}
          </div>
        </div>
      `;
      root.querySelector("#bssReviewBtn")?.addEventListener("click", () => {
        state.step = 1;
        render();
      });
      root.querySelector("#bssNextStageBtn")?.addEventListener("click", () => {
        state.stage = nextStage;
        state.step = 1;
        persist();
        render();
      });
      return;
    }

    if (state.stage === 1 && state.step === 0) {
      root.innerHTML = `
        <div class="bss-header">
          <div class="bss-stage-row"><span>${stageDef.title}</span><span>누적 ${earnedPoints}pt</span></div>
          <div class="bss-progress-track"><div class="bss-progress-fill" style="width:0%"></div></div>
        </div>
        <div class="bss-card">
          <span class="bss-q-kicker">STEP 0 · 학교 선택</span>
          <h2 class="bss-q-title">어느 학교의 이야기를 들려주시나요?</h2>
          <p class="bss-q-desc">근무 중이거나 최근 근무한 초등학교를 선택해 주세요. 응답자 개인은 공개되지 않습니다.</p>
          <div class="bss-school-search">
            <input type="search" class="bss-school-input" id="bssSchoolInput" placeholder="학교 이름 검색 (예: 가나다초등학교)" autocomplete="off" value="${state.school ? escapeAttr(state.school.school_name) : ""}">
            <div class="bss-school-list" id="bssSchoolList"></div>
          </div>
          <p class="bss-status" id="bssStatus">${state.school ? `선택된 학교: ${state.school.school_name} (${state.school.sido_name || ""})` : state.statusText}</p>
          <div class="bss-nav">
            <button type="button" class="bss-nav-btn" id="bssCloseBtn">닫기</button>
            <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${state.school ? "" : "disabled"}>1번 문항 시작하기</button>
          </div>
        </div>
      `;

      const input = root.querySelector("#bssSchoolInput");
      const list = root.querySelector("#bssSchoolList");
      let timer = null;

      async function searchSchools(q) {
        if (!q || q.trim().length < 2 || typeof supabaseClient === "undefined") {
          list.innerHTML = "";
          return;
        }
        const { data } = await supabaseClient
          .from("schools")
          .select("school_id,school_name,sido_name,sigungu_name")
          .ilike("school_name", `%${q.trim()}%`)
          .limit(12);
        list.innerHTML = (data || [])
          .map(
            (s) => `
            <button type="button" class="bss-option-btn" data-school-id="${s.school_id}" aria-pressed="${state.school?.school_id === s.school_id}">
              <span>${s.school_name}</span>
              <span class="bss-school-meta">${s.sido_name || ""} ${s.sigungu_name || ""}</span>
            </button>`,
          )
          .join("");
        list.querySelectorAll("[data-school-id]").forEach((btn, idx) => {
          btn.addEventListener("click", async () => {
            state.school = data[idx];
            persist();
            if (state.sessionId) {
              callSurveyApi("set_school", { session_id: state.sessionId, school_id: state.school.school_id }).catch(() => {});
            }
            render();
          });
        });
      }

      input?.addEventListener("input", (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => void searchSchools(e.target.value), 220);
      });
      root.querySelector("#bssCloseBtn")?.addEventListener("click", () => {
        root.hidden = true;
      });
      root.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
        if (!state.school) return;
        if (!state.sessionId) {
          try {
            const started = await callSurveyApi("start", { school_id: state.school.school_id });
            if (started?.session?.id) state.sessionId = started.session.id;
          } catch (_) {
            // keep local draft even if offline
          }
        }
        state.step = 1;
        persist();
        render();
      });
      return;
    }

    const qKey = questions[state.step - 1];
    const spec = getQuestionSpec(qKey);
    const currentVal = state.answers[qKey];
    const canProceed = isQuestionAnswered(qKey, currentVal);

    let inputHtml = "";
    if (spec.kind === "time") {
      inputHtml = `<input type="time" class="bss-time-input" id="bssTimeInput" value="${escapeAttr(currentVal || "")}" aria-label="${qKey}">`;
    } else if (spec.kind === "textarea") {
      inputHtml = `<textarea class="bss-textarea" id="bssTextarea" placeholder="생각나시는 내용을 자유롭게 적어 주세요 (건너뛰기 가능)">${escapeAttr(currentVal || "")}</textarea>`;
    } else if (spec.kind === "multi") {
      const selected = Array.isArray(currentVal) ? currentVal : [];
      inputHtml = `<div class="bss-options" role="group" aria-label="${qKey}">${(spec.options || []).map((opt) => `
        <button type="button" class="bss-option-btn" data-multi-opt="${escapeAttr(opt)}" aria-pressed="${selected.includes(opt)}">
          <span>${opt}</span>
        </button>`).join("")}</div>`;
    } else if (spec.kind === "grid") {
      const mapVal = currentVal && typeof currentVal === "object" ? currentVal : {};
      inputHtml = `<div class="bss-grid">${(spec.rows || []).map((row) => `
        <div class="bss-grid-row">
          <div class="bss-grid-row-label">${row}</div>
          <div class="bss-grid-cols">${(spec.columns || []).map((col) => `
            <button type="button" class="bss-grid-col-btn" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(col)}" aria-pressed="${mapVal[row] === col}">${col}</button>`).join("")}
          </div>
        </div>`).join("")}</div>`;
    } else {
      inputHtml = `<div class="bss-options" role="radiogroup" aria-label="${qKey}">${(spec.options || []).map((opt) => `
        <button type="button" class="bss-option-btn" data-opt="${escapeAttr(opt)}" aria-pressed="${currentVal === opt}">
          <span>${opt}</span>
        </button>`).join("")}</div>`;
    }

    root.innerHTML = `
      <div class="bss-header">
        <div class="bss-stage-row">
          <span>${stageDef.title} (${state.step} / ${totalSteps})</span>
          <span>${pct}% · ${earnedPoints}pt</span>
        </div>
        <div class="bss-progress-track"><div class="bss-progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="bss-card">
        <span class="bss-q-kicker">${qKey} · ${state.school?.school_name || ""}</span>
        <h2 class="bss-q-title">${spec.question}</h2>
        ${spec.description ? `<p class="bss-q-desc">${spec.description}</p>` : ""}
        ${inputHtml}
        <p class="bss-status" id="bssStatus">${state.statusText}</p>
        <div class="bss-nav">
          <button type="button" class="bss-nav-btn" id="bssPrevBtn">이전</button>
          <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${canProceed ? "" : "disabled"}>
            ${state.step === totalSteps ? `${state.stage}단계 제출하기 (+${stageDef.points}pt)` : "다음 문항"}
          </button>
        </div>
      </div>
    `;

    function recordAnswer(val, rerender = true) {
      state.answers[qKey] = val;
      state.statusText = "";
      persist();
      if (state.sessionId) {
        callSurveyApi("save_answer", { session_id: state.sessionId, question_key: qKey, answer: val }).catch(() => {});
      }
      if (rerender) render();
    }

    root.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => recordAnswer(btn.getAttribute("data-opt"), true));
    });
    root.querySelectorAll("[data-multi-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const opt = btn.getAttribute("data-multi-opt");
        const prev = Array.isArray(state.answers[qKey]) ? [...state.answers[qKey]] : [];
        const next = prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt];
        recordAnswer(next, true);
      });
    });
    root.querySelectorAll("[data-grid-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = btn.getAttribute("data-grid-row");
        const col = btn.getAttribute("data-grid-col");
        const prev = state.answers[qKey] && typeof state.answers[qKey] === "object" ? { ...state.answers[qKey] } : {};
        prev[row] = col;
        recordAnswer(prev, true);
      });
    });
    root.querySelector("#bssTimeInput")?.addEventListener("change", (e) => recordAnswer(e.target.value, true));
    root.querySelector("#bssTextarea")?.addEventListener("input", (e) => recordAnswer(e.target.value, false));

    root.querySelector("#bssPrevBtn")?.addEventListener("click", () => {
      if (state.step > 1) {
        state.step -= 1;
      } else if (state.stage > 1) {
        state.stage -= 1;
        state.step = STAGE_DEFS[state.stage].questions.length;
      } else {
        state.step = 0;
      }
      persist();
      render();
    });

    root.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
      if (!isQuestionAnswered(qKey, state.answers[qKey])) return;
      if (state.step < totalSteps) {
        state.step += 1;
        persist();
        render();
        return;
      }
      state.saving = true;
      state.statusText = `${state.stage}단계 응답을 저장하고 있습니다...`;
      render();
      try {
        if (state.sessionId) {
          await callSurveyApi("submit_stage", { session_id: state.sessionId, stage: state.stage });
        }
        if (!state.completedStages.includes(state.stage)) {
          state.completedStages.push(state.stage);
        }
        state.step = -1;
        state.statusText = "";
        persist();
      } catch (_) {
        state.statusText = "저장에 잠시 문제가 생겼습니다. 다시 시도해 주세요.";
      } finally {
        state.saving = false;
        render();
      }
    });
  }

  startBtn.addEventListener("click", () => {
    root.hidden = false;
    render();
    root.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSelfSurvey, { once: true });
  } else {
    mountSelfSurvey();
  }
}
