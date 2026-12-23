import { SURVEY_CATALOG } from "./beagu-survey-catalog-v1.js";

export const STAGE1_QUESTIONS = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13"];
const DRAFT_KEY = "beagu_self_survey_draft_v1";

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
      step: 0, // 0 = school, 1..13 = Q01..Q13, 14 = Stage 1 complete
      sessionId: null,
      school: null,
      answers: {},
      saving: false,
      statusText: "",
    },
    loadDraft() || {},
  );

  if (state.sessionId || Object.keys(state.answers || {}).length > 0 || state.school) {
    startBtn.textContent = "이어서 설문하기 (1단계 진행 중)";
  }

  function persist() {
    saveDraft({
      step: state.step,
      sessionId: state.sessionId,
      school: state.school,
      answers: state.answers,
    });
  }

  function render() {
    const totalSteps = STAGE1_QUESTIONS.length;
    const answeredCount = STAGE1_QUESTIONS.filter((q) => Boolean(state.answers[q])).length;
    const pct = state.step === 0 ? 0 : Math.min(100, Math.round((answeredCount / totalSteps) * 100));

    if (state.step === 14) {
      root.innerHTML = `
        <div class="bss-done-box">
          <p class="bss-q-kicker">1단계 완료 · +100pt (Lv.1 달성 기준)</p>
          <h2 class="bss-q-title">필수 13문항 응답을 마쳤습니다.</h2>
          <p class="bss-q-desc">${state.school ? `${state.school.school_name} 기록이 저장되었습니다.` : "응답이 저장되었습니다."} 2~4단계 선택 문항을 이어서 작성하면 Lv.2(200pt)까지 바로 도달할 수 있습니다.</p>
          <div class="bss-nav">
            <button type="button" class="bss-nav-btn" id="bssReviewBtn">응답 다시 보기</button>
            <button type="button" class="bss-nav-btn primary" id="bssStage2SoonBtn" disabled>2단계 선택 문항 (다음 업데이트)</button>
          </div>
        </div>
      `;
      root.querySelector("#bssReviewBtn")?.addEventListener("click", () => {
        state.step = 1;
        render();
      });
      return;
    }

    if (state.step === 0) {
      root.innerHTML = `
        <div class="bss-header">
          <div class="bss-stage-row"><span>1단계 · 학교 선택 및 필수 13문항</span><span>시작 전</span></div>
          <div class="bss-progress-track"><div class="bss-progress-fill" style="width:0%"></div></div>
        </div>
        <div class="bss-card">
          <span class="bss-q-kicker">STEP 0 · 학교 선택</span>
          <h2 class="bss-q-title">어느 학교의 이야기를 들려주시나요?</h2>
          <p class="bss-q-desc">근무 중이거나 최근 근무한 초등학교를 선택해 주세요. 응답자 개인은 공개되지 않습니다.</p>
          <div class="bss-school-search">
            <input type="search" class="bss-school-input" id="bssSchoolInput" placeholder="학교 이름 검색 (예: 가나다초등학교)" autocomplete="off" value="${state.school ? state.school.school_name : ""}">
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

    const qKey = STAGE1_QUESTIONS[state.step - 1];
    const spec = SURVEY_CATALOG[qKey];
    const currentVal = state.answers[qKey] || "";

    root.innerHTML = `
      <div class="bss-header">
        <div class="bss-stage-row">
          <span>1단계 · 필수 핵심 문항 (${state.step} / ${totalSteps})</span>
          <span>${pct}%</span>
        </div>
        <div class="bss-progress-track"><div class="bss-progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="bss-card">
        <span class="bss-q-kicker">${qKey} · ${state.school?.school_name || ""}</span>
        <h2 class="bss-q-title">${spec.question}</h2>
        ${spec.description ? `<p class="bss-q-desc">${spec.description}</p>` : ""}
        <div class="bss-options" role="radiogroup" aria-label="${qKey}">
          ${spec.options
            .map(
              (opt) => `
              <button type="button" class="bss-option-btn" data-opt="${opt.replace(/"/g, "&quot;")}" aria-pressed="${currentVal === opt}">
                <span>${opt}</span>
              </button>`,
            )
            .join("")}
        </div>
        <p class="bss-status" id="bssStatus">${state.statusText}</p>
        <div class="bss-nav">
          <button type="button" class="bss-nav-btn" id="bssPrevBtn">이전</button>
          <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${currentVal ? "" : "disabled"}>
            ${state.step === totalSteps ? "1단계 제출하기 (+100pt)" : "다음 문항"}
          </button>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.getAttribute("data-opt");
        state.answers[qKey] = val;
        state.statusText = "";
        persist();
        if (state.sessionId) {
          callSurveyApi("save_answer", { session_id: state.sessionId, question_key: qKey, answer: val }).catch(() => {});
        }
        render();
      });
    });

    root.querySelector("#bssPrevBtn")?.addEventListener("click", () => {
      state.step = Math.max(0, state.step - 1);
      persist();
      render();
    });

    root.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
      if (!state.answers[qKey]) return;
      if (state.step < totalSteps) {
        state.step += 1;
        persist();
        render();
        return;
      }
      state.saving = true;
      state.statusText = "1단계 응답을 저장하고 있습니다...";
      render();
      try {
        if (state.sessionId) {
          await callSurveyApi("submit_stage", { session_id: state.sessionId, stage: 1 });
        }
        state.step = 14;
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
