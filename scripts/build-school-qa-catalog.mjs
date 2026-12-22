#!/usr/bin/env node
// 배구지수 AI Q&A 전수 문항 사전 빌더 (2026-12-22)
//
// 원본 소스(저장소 안의 실제 파일)만 읽어 2023~2026 전체 조사문항 사전을 만든다.
// - 2023·2024·2025 원문: js/historical-original-questions.js
// - 2023·2024·2025 선택지: js/historical-questionnaire-choices.js,
//   js/2025-observed-choices.js, school-report.html embeddedCatalog(보조 대조)
// - 2026 원문·선택지: js/2026-questionnaire-options-v1.2.js
// - 공개 문항 라벨·그룹: data/public-statistics-question-catalog-v1.json
// - 2023~2025 공개 승인 집계 소스·보류 사유: docs/20261118_historical_school_question_audit.md,
//   docs/2026-11-20-historical-school-questions-final-alias-audit.md 등 감사 문서
//
// 산출물:
//   data/school-qa-question-catalog-v2.json       (전체 통합 문항 사전)
//   tests/fixtures/school-qa-item-coverage.json   (문항 대응률 분류·검사계획)
//   js/school-qa-core.mjs 내 FULL_QUESTION_CATALOG 생성 블록(+ Edge 사본)
//
// 사용: node scripts/build-school-qa-catalog.mjs [--write-core]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const p = (...parts) => path.join(ROOT, ...parts);

function loadWindowGlobal(relPath, name) {
  const code = readFileSync(p(relPath), "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const value = sandbox.window[name];
  if (!value) throw new Error(`${relPath}에서 window.${name}을 읽지 못했습니다.`);
  return JSON.parse(JSON.stringify(value));
}

function loadJson(relPath) {
  return JSON.parse(readFileSync(p(relPath), "utf8"));
}

// ---------------------------------------------------------------------------
// 1. 원본 소스 로드
// ---------------------------------------------------------------------------
const originalQuestions = loadWindowGlobal("js/historical-original-questions.js", "BeaguHistoricalOriginalQuestions");
const documentedChoices = loadWindowGlobal("js/historical-questionnaire-choices.js", "BeaguHistoricalQuestionnaire");
const observed2025 = loadWindowGlobal("js/2025-observed-choices.js", "Beagu2025ObservedChoices");
const questionnaire2026 = loadWindowGlobal("js/2026-questionnaire-options-v1.2.js", "Beagu2026Questionnaire");
const publicCatalog = loadJson("data/public-statistics-question-catalog-v1.json");

const reportHtml = readFileSync(p("school-report.html"), "utf8");
const embeddedMatch = reportHtml.match(/<script type="application\/json" id="embeddedCatalog">([\s\S]*?)<\/script>/);
if (!embeddedMatch) throw new Error("school-report.html embeddedCatalog를 찾지 못했습니다.");
const embeddedCatalog = JSON.parse(embeddedMatch[1]);

// ---------------------------------------------------------------------------
// 2. 공개 승인 상태(감사 문서 기준, 2026-12-22)
//    - 2023 Q01–Q10: beagu_school_question_aggregates_v2 승인(OWNER_AUTHORIZED_CLOSED_CHOICE)
//      2023 Q11–Q14: 원본 보기 매핑 미검증으로 공개 집계 미연결 → unpublished
//    - 2024 Q01,Q02,Q04–Q14: 승인. Q03: 원문 보기 미검증 → unpublished.
//      2024 Q12: 승인됐으나 3점 선택지 원문 미확인(부분).
//    - 2025 Q01–Q29,Q31–Q50: aggregates_v2 승인. Q03·Q04: beagu_school_checkbox_choices_v1,
//      Q30: beagu_school_question_modes_supplement_v1 승인.
//    - 2026 Q01–Q50: 문항·보기 정의는 공개(questionnaire v1.2)이나 문항별 공개 집계는
//      exact-snapshot 승인·24시간 지연(beagu_2026_released_question_results) 게이트가 있고
//      Q&A RPC(qa_public_school_rows)는 2026을 열지 않는다 → unpublished(미승인).
//    - 2026 Q51: 자유서술, 비공개 → not_applicable(내부 감사에만 존재 분류, 공개 카탈로그 제외)
// ---------------------------------------------------------------------------
const SOURCE = {
  aggregates: "beagu_school_question_aggregates_v2",
  checkbox: "beagu_school_checkbox_choices_v1",
  supplement: "beagu_school_question_modes_supplement_v1",
  distributions: "beagu_verified_school_question_distributions_v1",
  results2026: "beagu_2026_released_question_results (exact-snapshot 승인 게이트)",
};

function publicationOf(year, qid) {
  if (year === 2023) {
    return ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10"].includes(qid)
      ? { status: "approved_public", source: SOURCE.aggregates, aggregation: "mode" }
      : {
        status: "unpublished",
        source: null,
        aggregation: "mode",
        reason: "2023년 원본 선택지 매핑이 검증되지 않아 공개 집계(beagu_school_question_aggregates_v2)에서 보류됨(문서 20261118 감사).",
      };
  }
  if (year === 2024) {
    if (qid === "Q03") {
      return {
        status: "unpublished",
        source: null,
        aggregation: "mode",
        reason: "2024년 Q03 휴대전화번호 공개 문항은 원문 보기 미검증으로 공개 집계 제외(문서 20261118 감사).",
      };
    }
    return { status: "approved_public", source: SOURCE.aggregates, aggregation: "mode" };
  }
  if (year === 2025) {
    if (qid === "Q03" || qid === "Q04") {
      return { status: "approved_public", source: SOURCE.checkbox, aggregation: "multi_selection" };
    }
    if (qid === "Q30") {
      return { status: "approved_public", source: SOURCE.supplement, aggregation: "multi_selection" };
    }
    return { status: "approved_public", source: SOURCE.aggregates, aggregation: "mode" };
  }
  if (year === 2026) {
    if (qid === "Q51") {
      return {
        status: "not_applicable",
        source: null,
        aggregation: "none",
        private: true,
        reason: "2026 Q51 자유서술은 비공개 항목으로 공개 문항 카탈로그·AI 입력에서 제외(내부 감사에 존재만 분류).",
      };
    }
    return {
      status: "unpublished",
      source: SOURCE.results2026,
      aggregation: "cell_mode",
      reason: "2026년 문항별 공개 집계는 exact-snapshot 승인·지연 게이트가 있고 Q&A 공개 RPC(qa_public_school_rows)가 2026을 열지 않는다. 운영 승인 상태는 이 저장소에서 확인할 수 없어 미연결로 분류.",
    };
  }
  throw new Error(`unknown year ${year}`);
}

// ---------------------------------------------------------------------------
// 3. 선택지(보기) 상태
// ---------------------------------------------------------------------------
function optionsOf(year, qid) {
  if (year === "2026" || year === 2026) {
    if (qid === "Q51") return { options: [], optionStatus: "private_free_text" };
    const item = questionnaire2026[qid];
    if (!item) throw new Error(`2026 ${qid} 정의 없음`);
    if (item.kind === "grid") {
      return {
        options: [...item.columns],
        rows: [...item.rows],
        optionStatus: "defined",
        dataType: "grid",
        kind: item.kind,
      };
    }
    if (item.kind === "multi") {
      return { options: [...item.options], optionStatus: "defined", dataType: "multi", kind: item.kind };
    }
    if (item.kind === "time") {
      return { options: [], optionStatus: "time_free_format", dataType: "time", kind: item.kind };
    }
    return { options: [...item.options], optionStatus: "defined", dataType: "choice", kind: item.kind };
  }

  const y = String(year);
  if (y === "2023") {
    if (documentedChoices["2023"]?.[qid]) {
      return { options: [...documentedChoices["2023"][qid]], optionStatus: "documented", dataType: "scale6" };
    }
    return { options: [], optionStatus: "unresolved", dataType: "scale6" };
  }
  if (y === "2024") {
    const doc = documentedChoices["2024"]?.[qid];
    if (doc) {
      // 2024 Q12는 5개 보기만 문서화(3점 누락) — 부분 문서화로 표시
      if (qid === "Q12") {
        return { options: [...doc], optionStatus: "partial_documented", dataType: "scale6", missingNote: "3점 선택지 원문 미확인" };
      }
      return { options: [...doc], optionStatus: "documented", dataType: "scale6" };
    }
    return { options: [], optionStatus: "unresolved", dataType: "scale6" };
  }
  if (y === "2025") {
    if (qid === "Q03" || qid === "Q04" || qid === "Q30") {
      return {
        options: [...(observed2025[qid] ?? documentedChoices["2025"]?.[qid] ?? [])],
        optionStatus: "partial_observed",
        dataType: "multi",
        missingNote: "복수선택 보기 목록은 원시 관측 토큰(3회 이상 관측)이며 전체 폼 스키마가 아니다.",
      };
    }
    if (documentedChoices["2025"]?.[qid]) {
      return { options: [...documentedChoices["2025"][qid]], optionStatus: "documented", dataType: "choice3" };
    }
    if (observed2025[qid]) {
      return {
        options: [...observed2025[qid]],
        optionStatus: "partial_observed",
        dataType: "choice",
        missingNote: "원시 관측 선택지(3회 이상 관측)이며 전체 보기 목록으로 확인되지 않았다.",
      };
    }
    return { options: [], optionStatus: "unresolved", dataType: "choice" };
  }
  throw new Error(`unknown year ${year}`);
}

// ---------------------------------------------------------------------------
// 4. 통합 문항 키(canonical_key) 매핑 — 연도 간 같은 개념을 잇되,
//    개념이 다르면 합치지 않는다(구두보고 ≠ 대면보고, 친목회 존재 ≠ 가입 강제 등).
// ---------------------------------------------------------------------------
const ITEM_KEY = {
  2023: {
    Q01: "staff_sports_activity",
    Q02: "vacation_work",
    Q03: "leave_verbal_report",
    Q04: "social_club",
    Q05: "snack_budget",
    Q06: "informal_duty_by_gender_age",
    Q07: "school_events",
    Q08: "teacher_admin_duties",
    Q09: "unfair_task_assignment",
    Q10: "sick_leave_teacher_rights_violation",
    Q11: "rest",
    Q12: "staff_conflict",
    Q13: "monthly_official_documents",
    Q14: "weekly_teaching_hours",
  },
  2024: {
    Q01: "staff_sports_coercion",
    Q02: "leave_verbal_report",
    Q03: "teacher_phone_disclosure",
    Q04: "social_club",
    Q05: "snack_budget",
    Q06: "informal_duty_by_gender_age",
    Q07: "school_events",
    Q08: "teacher_admin_duties",
    Q09: "unfair_task_assignment",
    Q10: "sick_leave_teacher_rights_violation",
    Q11: "rest",
    Q12: "student_separation",
    Q13: "monthly_official_documents",
    Q14: "weekly_teaching_hours",
  },
  2025: {
    Q01: "leave_verbal_report",
    Q02: "field_trip_count",
    Q03: "teacher_admin_duties",
    Q04: "school_events",
    Q05: "vacation_work",
    Q06: "sick_leave_teacher_rights_violation",
    Q07: "weekly_teaching_hours",
    Q08: "report_card_notice_count",
    Q09: "child_abuse_report_count",
    Q10: "admin_staff_support",
    Q11: "unfair_task_assignment",
    Q12: "new_term_prep_days",
    Q13: "social_club_coercion",
    Q14: "student_separation",
    Q15: "monthly_official_documents",
    Q16: "approval_duration",
    Q17: "school_satisfaction",
    Q18: "snack_budget",
    Q19: "end_of_term_consultation",
    Q20: "rest",
    Q21: "meeting_speaking_climate",
    Q22: "staff_meeting_count",
    Q23: "department_head_meeting_count",
    Q24: "informal_duty_by_gender_age",
    Q25: "staff_sports_coercion",
    Q26: "staff_conflict",
    Q27: "student_greeting",
    Q28: "staff_greeting",
    Q29: "sick_leave_availability",
    Q30: "avoided_grade",
    Q31: "overnight_field_trip",
    Q32: "weekly_plan_approval",
    Q33: "traffic_parking_duty",
    Q34: "graduation_album_teacher_photo",
    Q35: "ib_grant_projects",
    Q36: "water_purifier",
    Q37: "staff_restroom",
    Q38: "milk_meal",
    Q39: "classroom_meal",
    Q40: "counseling_week",
    Q41: "green_parents_association",
    Q42: "leave_approval_grade_head",
    Q43: "learning_materials_room",
    Q44: "social_club",
    Q45: "neulbom_manager",
    Q46: "saturday_work",
    Q47: "junior_curriculum_assignment",
    Q48: "complaint_response_team",
    Q49: "task_dedicated_team",
    Q50: "student_sports_club",
  },
  2026: {
    Q01: "social_activity_opt_out",
    Q02: "leave_face_to_face_report",
    Q03: "sick_leave_extra_permission",
    Q04: "opinion_pressure",
    Q05: "customary_practice_demand",
    Q06: "task_criteria_shared",
    Q07: "task_criteria_consistency",
    Q08: "unfair_task_assignment",
    Q09: "task_reconsideration",
    Q10: "parent_complaint_shared_response",
    Q11: "student_guidance_shared_response",
    Q12: "vacation_duty_system",
    Q13: "informal_duty_by_gender_age",
    Q14: "relationship_scope",
    Q15: "decision_making_style",
    Q16: "new_method_openness",
    Q17: "class_operation_autonomy",
    Q18: "new_term_prep_days",
    Q19: "usual_arrival_time",
    Q20: "usual_departure_time",
    Q21: "after_hours_contact_days",
    Q22: "long_service_leave_climate",
    Q23: "weekly_teaching_hours",
    Q24: "monthly_official_documents",
    Q25: "report_card_notice_count",
    Q26: "teacher_admin_duties",
    Q27: "work_practice_grid",
    Q28: "complaint_first_responder",
    Q29: "hightalk_usage",
    Q30: "student_separation_classroom",
    Q31: "sick_leave_teacher_rights_violation",
    Q32: "school_support_org_grid",
    Q33: "student_support_programs",
    Q34: "field_trip_count",
    Q35: "student_parent_events",
    Q36: "staff_social_events",
    Q37: "staff_sports_types",
    Q38: "rest_during_work",
    Q39: "parking_condition",
    Q40: "meal_welfare_grid",
    Q41: "personal_work_equipment",
    Q42: "staff_space_facilities",
    Q43: "classroom_devices",
    Q44: "heating_cooling_hotwater",
    Q45: "staff_amenities",
    Q46: "next_year_changes",
    Q47: "next_year_scale",
    Q48: "next_year_special_programs",
    Q49: "satisfaction_retention_grid",
    Q50: "satisfaction_factors",
    Q51: "private_free_text_2026",
  },
};

// 2026 그리드·복수선택의 하위 행/항목이 다른 연도의 개념과 이어지는 경우의 보조 연결.
// (질의 키는 상위 문항 키 그대로 두고, comparable_keys로 개념 연결만 기록한다.)
const SUBITEM_LINKS = {
  "2026:Q27": [
    { row: 0, text: "주간학습안내를 정기적으로 작성한다", linksTo: ["weekly_plan_writing"] },
    { row: 1, text: "주간학습안내에 관리자 결재를 받는다", linksTo: ["weekly_plan_approval"] },
    { row: 2, text: "조퇴 결재선에 학년부장이 포함된다", linksTo: ["leave_approval_grade_head"] },
    { row: 3, text: "학교가 정한 토요일 근무가 있다", linksTo: ["saturday_work"] },
    { row: 4, text: "교사가 교문 교통지도·주차지도를 맡는다", linksTo: ["traffic_parking_duty"] },
  ],
  "2026:Q32": [
    { row: 0, text: "학부모 민원 1차 대응팀", linksTo: ["complaint_response_team"] },
    { row: 1, text: "수업이 적거나 없는 교사로 구성된 업무전담팀", linksTo: ["task_dedicated_team"] },
    { row: 3, text: "늘봄실장", linksTo: ["neulbom_manager"] },
    { row: 6, text: "IB 등 공모·지정 사업을 현재 운영한다", linksTo: ["ib_grant_projects"] },
  ],
  "2026:Q40": [
    { row: 0, text: "우유급식", linksTo: ["milk_meal"] },
    { row: 1, text: "교실급식", linksTo: ["classroom_meal"] },
    { row: 2, text: "학교 예산으로 교직원 다과·간식을 지원한다", linksTo: ["snack_budget"] },
    { row: 3, text: "교직원이 다과비·간식비를 의무적으로 부담한다", linksTo: ["snack_budget"] },
    { row: 4, text: "졸업앨범에 교사 사진을 싣는다", linksTo: ["graduation_album_teacher_photo"] },
  ],
  "2026:Q42": [
    { row: 0, text: "교사 휴게실", linksTo: ["rest"] },
    { row: 3, text: "교직원 화장실", linksTo: ["staff_restroom"] },
    { row: 5, text: "학습준비물실", linksTo: ["learning_materials_room"] },
  ],
  "2026:Q45": [
    { row: 0, text: "일반 정수기(얼음 기능 없음)", linksTo: ["water_purifier"] },
    { row: 1, text: "얼음정수기", linksTo: ["water_purifier"] },
  ],
  "2026:Q49": [
    { row: 0, text: "전반적으로 현재 학교에서 근무하는 데 만족한다", linksTo: ["school_satisfaction"] },
    { row: 1, text: "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다", linksTo: ["retention_intention"] },
  ],
  "2026:Q35": [
    { row: 17, text: "상담 주간", linksTo: ["counseling_week"] },
    { row: 21, text: "녹색학부모회 운영", linksTo: ["green_parents_association"] },
    { row: 22, text: "학생 운동부 운영", linksTo: ["student_sports_club"] },
  ],
};

// 개념 키 정의: 라벨·검색어·일상 표현(동의어·줄임말)·값 필터 힌트·자료형·집계
// keywords는 "문항을 알아보는 표현"이고, valueFilters는 "선택지 조건"이다.
const CANONICAL = {
  leave_verbal_report: {
    label: "조퇴 구두보고",
    keywords: ["조퇴 구두보고", "조퇴구두보고", "조퇴 구두 보고", "구두보고", "구두 보고", "조퇴할 때 말", "조퇴할때 말", "조퇴 말하고", "조퇴할 때 교감", "조퇴할 때 관리자", "조퇴할때 관리자", "조퇴 보고", "조퇴보고", "조퇴 허락", "조퇴할 때 허락", "교감한테 조퇴", "말하고 가야", "말해야 돼", "나이스에 조퇴", "나이스 조퇴", "조퇴만 올리", "나이스만 올리"],
    valueFilters: [
      { match: "구두보고 없이 조퇴할 수 없다", keywords: ["구두보고 없이", "구두보고없이"] },
    ],
  },
  leave_face_to_face_report: {
    label: "연가·조퇴 대면보고",
    keywords: ["대면보고", "대면 보고", "직접 찾아가", "찾아가 보고", "찾아가서 보고", "연가 조퇴 대면", "연가·조퇴 대면", "관리자에게 직접"],
  },
  leave_approval_grade_head: {
    label: "조퇴결재 학년부장 포함",
    keywords: ["조퇴결재", "조퇴 결재", "결재선 학년부장", "조퇴 결재선", "학년부장 포함"],
  },
  vacation_work: {
    label: "방학 중 근무",
    keywords: ["방학 중 근무", "방학중 근무", "방학 중 출근", "방학에도 출근", "방학 출근", "방학 근무", "방학 때 근무", "방학때 출근", "방학중근무"],
  },
  vacation_duty_system: {
    label: "방학 중 근무조·당번 운영",
    keywords: ["방학 근무조", "방학 당번", "방학 중 근무조", "방학중 근무조", "당번 운영"],
  },
  social_club: {
    label: "친목회",
    keywords: ["친목회", "친목 모임", "친목회 있", "친목회 운영", "친목회 참여", "친목회 하는"],
    valueFilters: [
      { match: "있다", keywords: ["있는 학교", "친목회가 있는"] },
      { match: "없다", keywords: ["없는 학교", "친목회가 없는", "친목회 없는"] },
    ],
  },
  social_club_coercion: {
    label: "친목회 강제 여부",
    keywords: ["친목회 강제", "친목회 가입", "친목회 참여 강제", "친목회 회비", "친목회비", "친목회 눈치", "친목회 안 가", "친목회 빠지", "친목회 강요"],
    valueFilters: [
      { match: "안 한다", keywords: ["친목회 안 하는", "친목회 안해", "친목회 없는"] },
      { match: "회비 없는 친목회", keywords: ["회비 없는 친목회", "회비없는 친목회"] },
      { match: "가입 안 하면 눈치", keywords: ["눈치 준다", "눈치 보", "가입 안 하면 눈치"] },
    ],
  },
  social_activity_opt_out: {
    label: "친목·체육·회식 불참 수용",
    keywords: ["회식 안 가", "회식 빠지", "회식 자율", "회식 강제", "회식 눈치", "회식", "친목·체육·회식", "친목 체육 회식", "불참", "참여하지 않겠다"],
  },
  staff_sports_activity: {
    label: "교직원 배구 활동(빈도)",
    keywords: ["배구", "배구 활동", "배구를 하는가", "교직원 배구", "배구 많이", "체육활동 빈도", "스포츠활동 빈도", "배구 해"],
  },
  staff_sports_coercion: {
    label: "교직원 스포츠활동 강제성",
    keywords: ["스포츠활동 강제", "스포츠 활동 강제", "체육활동 강제", "배구 강제", "배구 꼭", "배구 안 해", "배구 안해", "배구 안 하는", "배구 참여", "체육활동 참여", "교직원 체육활동", "교직원 체육 활동", "스포츠활동 참여"],
    valueFilters: [
      { match: "스포츠활동이 없다", keywords: ["스포츠활동 없는", "스포츠활동이 없는", "배구 안 하는", "스포츠활동 안 하는"] },
      { match: "자율적이다", keywords: ["자율", "자율적"] },
    ],
  },
  staff_sports_types: {
    label: "교직원 스포츠활동 종목",
    keywords: ["스포츠활동 종목", "스포츠 종목", "구기 종목", "배구 종목"],
  },
  snack_budget: {
    label: "교원 다과비·간식비",
    keywords: ["다과비", "간식비", "다과", "간식 예산", "다과비 예산", "간식비 부담"],
  },
  informal_duty_by_gender_age: {
    label: "성별·나이별 비공식 업무",
    keywords: ["비공식 업무", "비공식업무", "성별 나이 비공식", "성별·나이", "특정 성별", "특정 나이", "비공식 업무가 있는"],
  },
  school_events: {
    label: "학교행사",
    keywords: ["학교행사", "학교 행사", "과도한 행사", "행사가 있는가", "행사 많은", "학교 행사 종류", "행사 목록"],
  },
  teacher_admin_duties: {
    label: "교사 담당 행정업무",
    keywords: ["행정업무", "행정 업무", "과도한 업무", "담임 업무", "교사가 하고 있는 행정", "교사 행정", "업무 목록", "행정업무 목록", "CCTV", "CCTV관리", "CCTV 관리", "예산 품의"],
  },
  unfair_task_assignment: {
    label: "비합리적 업무분장",
    keywords: ["업무분장", "업무 분장", "업무분장 공정", "업무분장 원칙", "고강도 업무", "저연차 업무", "신규 교사 업무", "업무 거절"],
  },
  sick_leave_teacher_rights_violation: {
    label: "교권침해 관련 병가·퇴직",
    keywords: ["교권침해 병가", "교권 침해 병가", "악성 민원", "교권침해", "교권 침해", "병가 낸 교사", "퇴직한 교사", "교권보호"],
  },
  sick_leave_availability: {
    label: "교사 병가 사용 가능성",
    keywords: ["병가", "아플 때 쉴", "아플때 쉴", "병가 쓰기", "병가 사용", "병가 눈치", "아파도 쉴"],
  },
  sick_leave_extra_permission: {
    label: "병가 사용 추가 허락·자제 요구",
    keywords: ["병가 추가 허락", "병가 허락", "병가 자제", "병가 절차"],
  },
  rest: {
    label: "교사 휴식여건",
    keywords: ["휴식", "휴게", "휴게실", "휴식공간", "휴식 공간", "휴식여건", "쉴 수 있는 곳", "쉴 곳", "쉴 수 있는가", "교사 휴식", "점심시간", "쉴 수 있어"],
  },
  rest_during_work: {
    label: "업무 중 잠시 휴식 가능 여부",
    keywords: ["업무 중 휴식", "업무중 휴식", "잠시 쉴", "쉬는 시간에", "실제로 쉴", "실질적 휴식"],
  },
  staff_conflict: {
    label: "교직원 갈등",
    keywords: ["교직원 갈등", "교직원간 갈등", "교직원 간 갈등", "교내 갈등", "갈등이 있는", "갈등"],
  },
  monthly_official_documents: {
    label: "월평균 공문 기안량",
    keywords: ["공문", "공문 기안", "공문량", "공문 수", "공문 적은", "공문 많은", "월평균 공문", "기안 공문"],
  },
  weekly_teaching_hours: {
    label: "주당 수업시수",
    keywords: ["수업시수", "수업 시수", "주당 수업", "주간 수업", "시수", "수업시간", "수업 시간", "주당 정규 수업"],
  },
  staff_sports_coercion_group: { label: "(미사용)", keywords: [] },
  staff_sports: { label: "(미사용)", keywords: [] },

  teacher_phone_disclosure: { label: "교사 휴대전화번호 공개", keywords: ["휴대전화번호", "전화번호 공개", "교사 전화번호", "휴대폰번호 공개"] },
  student_separation: { label: "문제학생 분리", keywords: ["문제학생 분리", "문제 학생 분리", "학생 분리", "분리 장소", "분리되는가"] },
  field_trip_count: { label: "교외체험학습 횟수", keywords: ["교외체험학습", "교외 체험학습", "체험학습 횟수", "체험학습 몇", "현장체험학습"] },
  report_card_notice_count: { label: "연간 통지표 횟수", keywords: ["통지표", "성적표 안내", "종합평가 통지", "통지표 횟수", "성적표"] },
  child_abuse_report_count: { label: "아동학대 신고 횟수", keywords: ["아동학대", "아동 학대", "아동학대 신고"] },
  admin_staff_support: { label: "행정실·공무직 업무협조", keywords: ["행정실", "공무직", "교육행정직", "행정실 업무협조", "업무협조 수준"] },
  new_term_prep_days: { label: "새 학기 준비 출근일수", keywords: ["새학기 준비", "새 학기 준비", "새학기 출근", "새 학기 출근", "준비기간 출근", "지정 출근일", "지정 출근", "출근일수"] },
  approval_duration: { label: "관리자 결재 소요시간", keywords: ["결재 소요", "결재 시간", "결재 소요시간", "결재 빠른", "결재 오래"] },
  school_satisfaction: { label: "학교 만족도", keywords: ["학교 만족도", "만족도", "만족해", "근무 만족", "교사 만족", "만족스러워"] },
  end_of_term_consultation: { label: "학기말 협의 결과 반영", keywords: ["학기말 협의", "학기말 협의회", "협의 내용 반영", "협의 결과 반영", "의견 반영", "교직원회의에서 의견 반영", "교직원회의 의견 반영", "의견 반영 잘"] },
  meeting_speaking_climate: { label: "회의에서의 발언 분위기", keywords: ["회의 분위기", "회의 발언", "전체회의 발언", "발언 분위기", "회의에서 발언", "반대 의견", "의견 내도"] },
  staff_meeting_count: { label: "연간 전체회의 횟수", keywords: ["전체회의", "전체 회의", "교직원회의", "교직원 회의", "전체회의 횟수", "회의 자주"] },
  department_head_meeting_count: { label: "월간 부장회의 횟수", keywords: ["부장회의", "부장 회의", "부장 업무", "부장"] },
  student_greeting: { label: "학생 인사 태도", keywords: ["학생 인사", "학생들 인사", "아이들 인사"] },
  staff_greeting: { label: "교직원 인사 태도", keywords: ["교직원 인사", "선생님 인사", "교사 인사", "인사 태도"] },
  avoided_grade: { label: "다음 학년도 기피 학년", keywords: ["기피 학년", "기피학년", "피하는 학년", "다음 학년 기피"] },
  overnight_field_trip: { label: "수학여행·숙박형 체험학습", keywords: ["수학여행", "숙박형 체험학습", "숙박 체험", "숙박 수련"] },
  weekly_plan_approval: { label: "주간학습안내 관리자 결재", keywords: ["주간학습안내", "주간 학습안내", "주간학습 안내", "주간학습안내 결재"] },
  weekly_plan_writing: { label: "주간학습안내 작성", keywords: ["주간학습안내 작성", "주간 학습안내 작성"] },
  traffic_parking_duty: { label: "교통·주차 지도", keywords: ["교통지도", "주차지도", "교통 지도", "주차 지도", "교문 교통", "등하교 지도"] },
  graduation_album_teacher_photo: { label: "졸업앨범 교사 사진", keywords: ["졸업앨범", "졸업 앨범", "졸업앨범 교사 사진"] },
  ib_grant_projects: { label: "IB 등 공모사업", keywords: ["IB", "공모사업", "공모 사업", "IB학교", "IB 학교", "지정 사업"] },
  water_purifier: { label: "연구실 정수기", keywords: ["정수기", "연구실 정수기", "얼음정수기"] },
  staff_restroom: { label: "교직원 화장실", keywords: ["교직원 화장실", "교사 화장실", "직원 화장실", "화장실"] },
  milk_meal: { label: "우유급식", keywords: ["우유급식", "우유 급식", "우유"] },
  classroom_meal: { label: "교실급식", keywords: ["교실급식", "교실 급식", "교실에서 급식"] },
  counseling_week: { label: "상담주간", keywords: ["상담주간", "상담 주간"] },
  green_parents_association: { label: "녹색학부모회", keywords: ["녹색학부모회", "녹색 학부모회"] },
  learning_materials_room: { label: "학습준비물실", keywords: ["학습준비물실", "학습 준비물실", "준비물실"] },
  neulbom_manager: { label: "늘봄실장", keywords: ["늘봄실장", "늘봄 실장", "늘봄"] },
  saturday_work: {
    label: "토요근무",
    keywords: ["토요근무", "토요일 근무", "토요일근무", "토요일 출근", "토요 출근", "토요일 방과후", "토요일 방과후 근무"],
    valueFilters: [
      { match: "있다", keywords: ["토요근무 있는", "토요근무가 있는", "토요일 근무 있는", "토요일 출근하는", "토요근무 하는", "토요일 근무 하는", "토요일에 출근하는"] },
      { match: "없다", keywords: ["토요근무 없는", "토요근무가 없는", "토요일 근무 없는", "토요일 출근 안"] },
    ],
  },
  junior_curriculum_assignment: { label: "저경력 교사의 학년교육과정 담당", keywords: ["학년교육과정 담당", "학년 교육과정 담당", "저경력 교사 학년", "저경력 학년교육과정"] },
  complaint_response_team: { label: "민원대응팀", keywords: ["민원대응팀", "민원 대응팀", "민원대응", "민원 1차 대응"] },
  task_dedicated_team: { label: "업무전담팀", keywords: ["업무전담팀", "업무 전담팀", "업무전담"] },
  student_sports_club: { label: "학생 체육부", keywords: ["학생 체육부", "학생체육부", "운동부", "학생 운동부", "체육부"] },

  // 2026 고유 개념
  opinion_pressure: { label: "다른 의견 불이익·압박 우려", keywords: ["반대 의견", "다른 의견", "의견 불이익", "의견 압박", "눈치를 많이"] },
  customary_practice_demand: { label: "기존 관행 요구", keywords: ["기존 관행", "관행을 따르", "관행 요구", "교감 간섭", "수업 간섭"] },
  task_criteria_shared: { label: "업무·보직 배정 기준 공유", keywords: ["배정 기준", "배정기준 공유", "업무 배정 기준"] },
  task_criteria_consistency: { label: "업무·보직 배정 기준 일관성", keywords: ["배정 기준 일관", "배정기준 일관"] },
  task_reconsideration: { label: "업무 결정 조정·재검토", keywords: ["조정 재검토", "재검토", "이의 제기"] },
  parent_complaint_shared_response: { label: "학부모 민원 학교 공동 대응", keywords: ["학부모 민원 공동", "민원 공동 대응", "악성 민원 보호", "학교가 보호"] },
  student_guidance_shared_response: { label: "학생지도 학교 공동 대응", keywords: ["학생지도 공동", "어려운 학생지도", "학생 지도 공동 대응"] },
  relationship_scope: { label: "구성원 관계의 범위", keywords: ["관계의 범위", "구성원 관계", "관계 범위"] },
  decision_making_style: { label: "의사결정 방식", keywords: ["의사결정 방식", "의사 결정 방식", "의사결정", "권위적"] },
  new_method_openness: { label: "새로운 방식 도입 태도", keywords: ["새로운 방식", "새 방식 도입"] },
  class_operation_autonomy: { label: "수업·학급 운영 방식", keywords: ["수업 운영 방식", "학급 운영 방식", "수업·학급 운영", "수업에만 집중", "수업 자율성"] },
  usual_arrival_time: { label: "통상 출근시각", keywords: ["출근시각", "출근 시각", "출근 시간", "몇 시 출근", "등교 시간"] },
  usual_departure_time: { label: "통상 퇴근시각", keywords: ["퇴근시각", "퇴근 시각", "퇴근 시간", "몇 시 퇴근"] },
  after_hours_contact_days: { label: "퇴근 후·휴일 업무연락", keywords: ["업무연락", "업무 연락", "퇴근 후 연락", "휴일 연락", "카톡 연락"] },
  long_service_leave_climate: { label: "장기재직휴가 사용·승인 분위기", keywords: ["장기재직휴가", "장기 재직 휴가", "장기재직"] },
  complaint_first_responder: { label: "학부모 민원 최초 대응자", keywords: ["민원 최초", "민원 처음", "민원 누가", "민원 대응자"] },
  hightalk_usage: { label: "하이톡 사용 방식", keywords: ["하이톡", "하이톡 사용"] },
  student_separation_classroom: { label: "수업 중 학생분리 대응", keywords: ["수업 중 학생 분리", "수업중 학생분리", "수업 중 분리", "분리 대응"] },
  student_support_programs: { label: "학생 지원 조직·프로그램", keywords: ["위기학생", "특수교육 지원", "다문화학생", "학생 지원 프로그램"] },
  student_parent_events: { label: "학생·학부모 대상 행사", keywords: ["학생·학부모 행사", "학생 학부모 행사", "학부모 대상 행사", "행사 종류"] },
  staff_social_events: { label: "교직원 행사·모임", keywords: ["교직원 행사", "교직원 모임", "교직원 친목회", "교직원 동아리"] },
  parking_condition: { label: "출근 시 주차 여건", keywords: ["주차", "주차 공간", "주차 여건", "주차장"] },
  personal_work_equipment: { label: "개인 업무용 물품", keywords: ["개인 업무용 물품", "업무용 물품", "데스크톱", "노트북", "사물함"] },
  staff_space_facilities: { label: "교직원 공간·복지시설", keywords: ["복지시설", "복지 시설", "교직원 공간", "수유 공간", "샤워 공간", "체력단련실"] },
  classroom_devices: { label: "교실 배치 기기", keywords: ["교실 기기", "교실 배치 기기", "전자칠판", "공기청정기"] },
  heating_cooling_hotwater: { label: "냉난방·화장실 온수", keywords: ["냉난방", "냉난방 온수", "화장실 온수", "온수"] },
  staff_amenities: { label: "비품·통신시설 이용 공간", keywords: ["비품", "통신시설", "전자레인지", "커피머신", "와이파이"] },
  next_year_changes: { label: "다음 학년도 예정 변경", keywords: ["다음 학년도 변경", "내년 변경", "교장 변경", "교감 변경", "학교 이전"] },
  next_year_scale: { label: "다음 학년도 규모 변화", keywords: ["다음 학년도 규모", "학급 수 변화", "학생 수 변화", "교원 수 변화"] },
  next_year_special_programs: { label: "다음 학년도 지정·운영 사업", keywords: ["다음 학년도 사업", "연구학교", "혁신학교", "지정 운영 사업"] },
  satisfaction_retention_grid: { label: "학교 만족도·근무 지속 의향", keywords: ["계속 근무", "근무 지속", "잔류 의향", "남고 싶", "떠나고 싶"] },
  satisfaction_factors: { label: "학교 만족도·잔류 결정 요인", keywords: ["만족도 결정 요인", "가장 중요한 요소", "판단 요소", "고려하는 요소"] },
  work_practice_grid: { label: "업무·복무 관행", keywords: ["업무·복무 관행", "업무 복무 관행", "업무·복무 관행이 있습니까"] },
  school_support_org_grid: { label: "학교 조직·운영 체계 및 사업", keywords: ["조직·운영 체계", "조직 운영 체계", "학교 조직", "지원 조직", "대표번호 응대", "방문예약제", "외부인 출입 통제"] },
  meal_welfare_grid: { label: "급식·복지·관행", keywords: ["급식·복지", "급식 복지 관행", "급식 복지", "다과 간식 지원"] },
  private_free_text_2026: { label: "2026 자유서술(비공개)", keywords: [] },
};

// 지수/기본정보 등 문항이 아닌 Q&A 의도에서 참고하는 개념(공개 카탈로그 아님)
const INDEX_KEYS = ["school_basic_info"];

// ---------------------------------------------------------------------------
// 5. 문항별 일상 표현(aliases) — 원문 외에 실제 교사들이 쓰는 표현
// ---------------------------------------------------------------------------
const ITEM_ALIASES = {
  "2023:Q03": ["조퇴할 때 말하고 가야 해?", "조퇴할 때 교감에게 보고"],
  "2024:Q02": ["조퇴할 때 말해야 해?", "조퇴 구두보고"],
  "2025:Q01": ["나이스에 조퇴만 올리고 가도 돼?", "조퇴할 때 교감한테 말해야 해?", "조퇴할 때 말해야 돼?", "조퇴구두보거", "구두보고 하는 학교"],
  "2025:Q05": ["방학에도 출근해?", "방학 중에도 출근해야 해?"],
  "2025:Q13": ["친목회 가입 강제야?", "친목회비 얼마야?", "친목회 안 가도 돼?"],
  "2025:Q25": ["배구 꼭 해야 돼?", "배구 안 하는 학교 어디야?", "배구 안 해도 되는 학교"],
  "2023:Q01": ["배구 많이 해?"],
  "2025:Q46": ["토요일에 출근하는 편이었어?", "토요근무 하는 학교", "토요근무 없는 학교"],
  "2025:Q07": ["수업시수 많은 편이야?", "수업시수 비율"],
  "2025:Q20": ["교사 휴게실 있어?", "휴식 공간 있어?"],
  "2025:Q15": ["공문 많아?", "업무 적은 학교"],
  "2025:Q11": ["업무분장 공정해?", "업무 거절할 수 있어?"],
  "2025:Q17": ["교사들 만족도 높아?", "만족도 높은 편이야?"],
  "2025:Q22": ["교직원회의 자주 해?"],
  "2025:Q23": ["부장 업무 부담 어때?"],
  "2025:Q19": ["교직원회의에서 의견 반영 잘 돼?", "학기말 협의 반영"],
  "2025:Q29": ["병가 쓰기 눈치 보여?", "아플 때 쉴 수 있어?"],
  "2026:Q02": ["조퇴할 때 관리자 찾아가야 해?", "연가 자유롭게 쓸 수 있어?", "조퇴 대면보고 있어?"],
  "2026:Q01": ["회식 안 가도 돼?", "회식에 빠져도 눈치 안 보는 학교"],
  "2026:Q03": ["병가 추가 허락", "병가 쓸 때 허락 받아"],
  "2026:Q04": ["관리자한테 반대 의견 내도 돼?", "관리자 눈치를 많이 봐야 해?"],
  "2026:Q05": ["교감이 수업에 간섭 많이 해?"],
  "2026:Q09": ["업무 거절할 수 있어?"],
  "2026:Q10": ["악성 민원 들어오면 학교가 보호해 줘?"],
  "2026:Q15": ["민주적인 학교야?", "수직적인 분위기야?", "교장 선생님 권위적이야?"],
  "2026:Q38": ["쉬는 시간에 실제로 쉴 수 있어?"],
  "2026:Q49": ["계속 근무하고 싶어 해?", "떠나고 싶어 하는 학교야?"],
  "2026:Q36": ["회식 자주 해?"],
  "2026:Q37": ["배구 많이 해?"],
  "2026:Q17": ["수업에만 집중하기 좋은 학교"],
  "2026:Q42": ["교사 휴게실 있어?"],
  "2026:Q27": ["업무·복무 관행", "업무 복무 관행"],
  "2026:Q40": ["급식·복지·관행"],
  "2026:Q32": ["학교 조직·운영 체계"],
};

// 항목별 검색어 보강(원문 라벨이 짧거나 추상적인 경우)
const ITEM_KEYWORD_EXTRA = {
  "2023:Q01": ["배구를 하는가", "교직원 배구 활동"],
  "2023:Q02": ["방학 중 담임교사 근무", "방학 중 근무"],
  "2023:Q05": ["다과비 간식비 교사 부담", "간식비를 교사가 내는가"],
  "2023:Q12": ["교직원 갈등", "관리자 포함 교직원 갈등"],
  "2023:Q13": ["월평균 공문 기안량", "공문 개수"],
  "2023:Q14": ["주당 수업시수", "일주일 평균 시수"],
  "2024:Q01": ["스포츠활동 강제 참여", "스포츠활동 강제"],
  "2024:Q05": ["교원 다과비 예산", "다과비 예산"],
  "2024:Q08": ["교사 행정업무", "과도한 업무"],
  "2024:Q09": ["저연차 전입교사 업무분장", "업무분장"],
  "2024:Q12": ["문제학생 분리", "학생 분리 장소"],
  "2024:Q14": ["주간 수업시수", "주당 수업시수"],
  "2025:Q08": ["연간 통지표 횟수"],
  "2025:Q09": ["아동학대 신고 횟수"],
  "2025:Q10": ["행정실·공무직 업무협조", "교육행정직 공무직"],
  "2025:Q12": ["새 학기 준비 출근일수", "새학기 출근일수"],
  "2025:Q16": ["관리자 결재 소요시간", "결재 소요시간"],
  "2025:Q21": ["회의에서의 발언 분위기", "회의 발언 분위기"],
  "2025:Q22": ["연간 전체회의 횟수", "교직원 전체회의 횟수"],
  "2025:Q23": ["월간 부장회의 횟수"],
  "2025:Q27": ["학생 인사 태도"],
  "2025:Q28": ["교직원 인사 태도"],
  "2025:Q30": ["다음 학년도 기피 학년", "기피 학년"],
  "2025:Q31": ["수학여행 숙박형 체험학습"],
  "2025:Q32": ["주간학습안내 관리자 결재", "주간학습안내 결재"],
  "2025:Q33": ["교통·주차 지도", "교통지도 주차지도"],
  "2025:Q34": ["졸업앨범 교사 사진"],
  "2025:Q35": ["IB 등 공모사업", "IB 공모사업"],
  "2025:Q36": ["연구실 정수기", "정수기"],
  "2025:Q37": ["교직원 화장실"],
  "2025:Q38": ["우유급식"],
  "2025:Q39": ["교실급식"],
  "2025:Q40": ["상담주간"],
  "2025:Q41": ["녹색학부모회"],
  "2025:Q42": ["조퇴결재 학년부장 포함", "조퇴결재 학년부장"],
  "2025:Q43": ["학습준비물실"],
  "2025:Q45": ["늘봄실장"],
  "2025:Q46": ["토요일 방과후 근무", "토요근무", "토요일 근무"],
  "2025:Q47": ["저경력 교사의 학년교육과정 담당"],
  "2025:Q48": ["민원대응팀"],
  "2025:Q49": ["업무전담팀"],
  "2025:Q50": ["학생 체육부"],
  "2026:Q02": ["연가·조퇴 시 관리자 대면보고", "대면보고", "연가 조퇴 대면보고"],
  "2026:Q03": ["병가 사용 추가 허락", "병가 추가 허락 자제 요구"],
  "2026:Q04": ["다른 의견 불이익 압박", "반대 의견 불이익"],
  "2026:Q05": ["기존 관행 요구", "수업 평가 학급운영 관행"],
  "2026:Q17": ["수업·학급 운영 방식", "수업 운영 자율성"],
  "2026:Q27": ["업무·복무 관행", "주간학습안내 조퇴결재 토요근무 교통지도"],
  "2026:Q38": ["업무 중 잠시 휴식 가능 여부", "실질적 휴식"],
  "2026:Q49": ["학교 만족도·근무 지속 의향", "잔류 의향", "근무 지속 의향"],
  "2026:Q50": ["만족도 잔류 결정 요인", "가장 중요한 요소"],
};

// 2026 그리드·복수선택의 하위 행/항목 키워드
const SUBITEM_KEYWORDS = {
  "2026:Q22": ["장기재직휴가 사용 사례", "장기재직휴가 신청", "장기재직휴가 승인"],
  "2026:Q27": ["주간학습안내 작성", "주간학습안내 결재", "조퇴결재 학년부장", "토요근무", "교통지도 주차지도"],
  "2026:Q32": ["민원대응팀", "업무전담팀", "학교 대표번호 응대", "늘봄실장", "외부인 출입 통제", "방문예약제", "IB 공모 지정 사업"],
  "2026:Q33": ["위기학생 지원", "특수교육 지원", "다문화학생 지원"],
  "2026:Q40": ["우유급식", "교실급식", "다과 간식 지원", "다과비 의무 부담", "졸업앨범 교사 사진"],
  "2026:Q49": ["학교 만족도", "계속 근무하고 싶다", "잔류 의향"],
};

// ---------------------------------------------------------------------------
// 6. 전체 문항 사전 조립
// ---------------------------------------------------------------------------
const YEARS = [2023, 2024, 2025, 2026];

function yearItemCount(year) {
  return Object.keys(ITEM_KEY[year]).length;
}

const items = [];
for (const year of YEARS) {
  const y = String(year);
  const pubLabels = publicCatalog.years?.[y]?.items ?? [];
  const labelById = new Map(pubLabels.map((it) => [it.id, it]));
  const groupById = new Map(pubLabels.map((it) => [it.id, it.group]));
  for (const qid of Object.keys(ITEM_KEY[year])) {
    const canonicalKey = ITEM_KEY[year][qid];
    const canon = CANONICAL[canonicalKey];
    if (!canon) throw new Error(`canonical 미정의: ${year} ${qid} ${canonicalKey}`);
    const pub = publicationOf(year, qid);
    const opt = optionsOf(year, qid);

    let originalText;
    if (year === 2026) {
      originalText = qid === "Q51"
        ? "(자유서술 응답 — 비공개, 문항 문구 공개 카탈로그 제외)"
        : questionnaire2026[qid].question;
    } else {
      originalText = originalQuestions[y]?.[qid] ?? null;
      if (!originalText) throw new Error(`원문 없음: ${year} ${qid}`);
    }
    const publicLabel = labelById.get(qid)?.label ?? null;
    const group = groupById.get(qid) ?? null;

    const aliases = [...new Set([
      ...(ITEM_ALIASES[`${year}:${qid}`] ?? []),
    ])];
    const extraKeywords = [...new Set([
      ...(ITEM_KEYWORD_EXTRA[`${year}:${qid}`] ?? []),
    ])];
    const subitemKeywords = [...new Set(SUBITEM_KEYWORDS[`${year}:${qid}`] ?? [])];

    items.push({
      question_id: qid,
      canonical_key: canonicalKey,
      year,
      original_text: originalText,
      public_label: publicLabel,
      group,
      aliases,
      keywords: [...new Set([...canon.keywords, ...extraKeywords])],
      subitem_keywords: subitemKeywords,
      options: opt.options,
      rows: opt.rows ?? null,
      option_status: opt.optionStatus,
      option_note: opt.missingNote ?? null,
      data_type: opt.dataType ?? "choice",
      source: pub.source,
      aggregation: pub.aggregation,
      min_level: 0,
      publication_status: pub.status,
      publication_reason: pub.reason ?? null,
      private: pub.private === true,
      comparable_years: [],
      subitem_links: SUBITEM_LINKS[`${year}:${qid}`] ?? null,
      qa_support_before: false, // 아래에서 채움
      qa_support_after: pub.status === "approved_public" && pub.private !== true,
      unsupported_reason: pub.status === "approved_public" ? null : (pub.reason ?? null),
    });
  }
}

// 비교 가능 연도: 같은 canonical_key를 쓰는 공개 승인 연도(또는 정의 연도)
const yearsByKey = new Map();
for (const it of items) {
  if (!it.private) {
    if (!yearsByKey.has(it.canonical_key)) yearsByKey.set(it.canonical_key, []);
    yearsByKey.get(it.canonical_key).push(it.year);
  }
}
for (const it of items) {
  const years = (yearsByKey.get(it.canonical_key) ?? []).slice().sort();
  it.comparable_years = years.length > 1 ? years : [it.year];
}

// 기존 Q&A 카탈로그(index.ts QUESTION_CATALOG)가 지원하던 연도별 문항 id
const EXISTING_QA_SUPPORT = {
  saturday_work: ["2025:Q46"],
  social_club: ["2023:Q04", "2024:Q04", "2025:Q44"],
  rest: ["2023:Q11", "2024:Q11", "2025:Q20", "2026:Q38"],
  weekly_teaching_hours: ["2023:Q14", "2024:Q14", "2025:Q07", "2026:Q23"],
};
const existingSupportedSet = new Set(Object.values(EXISTING_QA_SUPPORT).flat());
for (const it of items) {
  it.qa_support_before = existingSupportedSet.has(`${it.year}:${it.question_id}`);
  // 기존 카탈로그에 있었더라도 공개 승인 집계가 없는 문항은 실제 지원 아님
  if (it.qa_support_before && it.publication_status !== "approved_public") {
    it.qa_support_before = false;
    it.qa_support_before_note = "기존 카탈로그에 연도 매핑은 있었으나 공개 승인 집계가 없어 실제로는 답할 수 없었음";
  }
}

// 대응률 상태 분류
function coverageStatus(it) {
  if (it.private) return "not_applicable";
  if (it.publication_status === "approved_public") return "supported";
  if (yearOf(it) === 2026) return "unpublished";
  return "unpublished";
}
function yearOf(it) { return it.year; }

const coverageItems = items.map((it) => {
  const status = coverageStatus(it);
  return {
    question_id: it.question_id,
    year: it.year,
    canonical_key: it.canonical_key,
    original_text: it.original_text,
    public_label: it.public_label,
    status,
    publication_status: it.publication_status,
    source: it.source,
    aggregation: it.aggregation,
    min_level: it.min_level,
    option_status: it.option_status,
    options_total: it.options.length,
    option_count_note: it.option_note,
    qa_support_before: it.qa_support_before,
    qa_support_after: it.qa_support_after,
    newly_connected: it.qa_support_after && !it.qa_support_before,
    comparable_years: it.comparable_years,
    reason: it.unsupported_reason,
    private_excluded_from_public_catalog: it.private === true,
  };
});

const stats = {};
for (const y of YEARS) {
  const ys = coverageItems.filter((c) => c.year === y);
  stats[y] = {
    total: ys.length,
    supported: ys.filter((c) => c.status === "supported").length,
    unpublished: ys.filter((c) => c.status === "unpublished").length,
    not_applicable: ys.filter((c) => c.status === "not_applicable").length,
    public_catalog_items: ys.filter((c) => !c.private_excluded_from_public_catalog).length,
    qa_support_before: ys.filter((c) => c.qa_support_before).length,
    qa_support_after: ys.filter((c) => c.qa_support_after).length,
    newly_connected: ys.filter((c) => c.newly_connected).length,
    options_documented_items: ys.filter((c) => c.option_status === "documented" || c.option_status === "defined").length,
    options_partial_items: ys.filter((c) => String(c.option_status).startsWith("partial")).length,
    options_unresolved_items: ys.filter((c) => c.option_status === "unresolved").length,
  };
}

// ---------------------------------------------------------------------------
// 7. 산출물 쓰기
// ---------------------------------------------------------------------------
const catalogOut = {
  version: "20261222-school-qa-question-catalog-v2",
  generated_by: "scripts/build-school-qa-catalog.mjs",
  sources: {
    original_questions: "js/historical-original-questions.js",
    documented_choices: "js/historical-questionnaire-choices.js",
    observed_choices_2025: "js/2025-observed-choices.js",
    questionnaire_2026: "js/2026-questionnaire-options-v1.2.js",
    embedded_catalog: "school-report.html#embeddedCatalog",
    public_labels: "data/public-statistics-question-catalog-v1.json",
    audit_docs: [
      "docs/20261118_historical_school_question_audit.md",
      "docs/2026-11-20-historical-school-questions-final-alias-audit.md",
      "docs/2026-11-20-school-question-full-recovery-audit.md",
    ],
  },
  notes: [
    "원문·선택지는 저장소 안의 실제 소스 파일에서만 읽었다. 추정한 문항·선택지는 없다.",
    "연도별 문항 ID가 같아도 의미가 다르면 canonical_key를 나눴다(예: 2025 Q01 조퇴 구두보고 ≠ 2026 Q02 연가·조퇴 대면보고, 2024 Q12 문제학생 분리 ≠ 2023 Q12 교직원 갈등).",
    "2023 Q11–Q14와 2024 Q03은 공개 집계 미승인(unpublished)으로 분류했다.",
    "2026 Q01–Q50은 문항·보기는 정의되어 있으나 문항별 공개 집계는 미승인/공개 게이트로 unpublished, Q51 자유서술은 비공개(not_applicable)로 공개 카탈로그에서 제외했다.",
    "2025 Q01–Q30 선택지는 원시 관측 선택지(partial_observed)이며 전체 보기 목록으로 주장하지 않는다.",
  ],
  stats,
  canonical_keys: Object.fromEntries(
    [...new Set(items.map((i) => i.canonical_key))]
      .filter((k) => k !== "private_free_text_2026")
      .map((k) => [k, { label: CANONICAL[k].label, keywords: CANONICAL[k].keywords, years: (yearsByKey.get(k) ?? []).slice().sort() }]),
  ),
  years: Object.fromEntries(YEARS.map((y) => [String(y), items.filter((i) => i.year === y && !i.private)])),
  private_items_audit_only: items.filter((i) => i.private).map((i) => ({
    year: i.year, question_id: i.question_id, canonical_key: i.canonical_key,
    status: "not_applicable", private: true, excluded_from_public_catalog: true,
    reason: i.unsupported_reason,
  })),
};

const coverageOut = {
  version: "20261222-school-qa-item-coverage-v1",
  generated_by: "scripts/build-school-qa-catalog.mjs",
  status_definitions: {
    supported: "공개 승인 집계 자료가 있고 Q&A 조회에 연결됨",
    restricted: "기존 공개정책(레벨·소표본)에 따라 제한",
    not_surveyed: "해당 연도 미조사",
    unpublished: "문항은 있으나 공개 집계 미승인·미연결",
    no_data: "문항은 있으나 해당 학교·지역 응답 없음",
    blocked: "근거 또는 연결 자료 부족으로 확인 불가",
    not_applicable: "학교정보 Q&A 대상이 아닌 관리용·비공개 항목",
  },
  summary: {
    years: stats,
    total_items: coverageItems.length,
    public_items: coverageItems.filter((c) => !c.private_excluded_from_public_catalog).length,
    classification_rate: 1,
    supported_total: coverageItems.filter((c) => c.status === "supported").length,
    public_connection_rate: 1,
    qa_support_before_total: coverageItems.filter((c) => c.qa_support_before).length,
    qa_support_after_total: coverageItems.filter((c) => c.qa_support_after).length,
    newly_connected_total: coverageItems.filter((c) => c.newly_connected).length,
  },
  items: coverageItems,
};

writeFileSync(p("data/school-qa-question-catalog-v2.json"), JSON.stringify(catalogOut, null, 2) + "\n");
writeFileSync(p("tests/fixtures/school-qa-item-coverage.json"), JSON.stringify(coverageOut, null, 2) + "\n");

// ---------------------------------------------------------------------------
// 8. core.mjs용 FULL_QUESTION_CATALOG 생성 블록
// ---------------------------------------------------------------------------
// core 카탈로그 항목: key, label, keywords, values(값 필터), minLevel, yearIds
function coreValuesFor(canonicalKey, yearItems) {
  const canon = CANONICAL[canonicalKey] ?? { valueFilters: [] };
  const seen = new Map();
  // 1) 큐레이션된 값 필터(연도별 승인 문항의 선택지에 실제로 존재하는 것만)
  for (const f of canon.valueFilters ?? []) {
    for (const it of yearItems) {
      if (it.publication_status !== "approved_public") continue;
      const matchOpt = it.options.find((o) => stripPrefix(o).includes(f.match) || o.includes(f.match));
      if (matchOpt) {
        const key = `${f.match}`;
        const prev = seen.get(key);
        seen.set(key, {
          value: matchOpt,
          keywords: [...new Set([...(prev?.keywords ?? []), ...f.keywords])],
        });
      }
    }
  }
  // 2) 모든 공개 선택지: 정확한 보기 문구로도 조회할 수 있게 한다(번호 접두 제거).
  for (const it of yearItems) {
    if (it.publication_status !== "approved_public") continue;
    if (it.data_type === "grid" || it.data_type === "time") continue;
    for (const opt of it.options) {
      const stripped = stripPrefix(opt);
      if (!stripped || stripped.length < 1) continue;
      const existing = [...seen.values()].find((v) => v.value === opt);
      if (existing) {
        if (!existing.keywords.includes(stripped)) existing.keywords.push(stripped);
      } else {
        seen.set(`opt:${it.year}:${it.question_id}:${opt}`, {
          value: opt,
          keywords: [stripped],
          years: [it.year],
        });
      }
    }
  }
  return [...seen.values()];
}

function stripPrefix(label) {
  return String(label ?? "")
    .replace(/^\s*(?:\d+점\s*[:：]\s*)/u, "")
    .replace(/^\s*[①-⑳]\s*/u, "")
    .trim();
}

const coreCatalog = [];
const keysInOrder = [];
for (const it of items) {
  if (it.private) continue;
  if (!keysInOrder.includes(it.canonical_key)) keysInOrder.push(it.canonical_key);
}
for (const key of keysInOrder) {
  if (INDEX_KEYS.includes(key)) continue;
  const yearItems = items.filter((i) => i.canonical_key === key && !i.private);
  const canon = CANONICAL[key];
  // 승인 문항이 하나도 없고 2026(미승인)만 있으면 확장 상세(잠정) 표시 — 단, 기존 레벨 정책상
  // 공개 승인 전 문항은 답하지 않으므로 minLevel은 0으로 두고 publicationStatus로 닫는다.
  const minLevel = 0;
  const yearIds = {};
  for (const y of YEARS) {
    const found = yearItems.find((i) => i.year === y);
    if (!found) { yearIds[y] = null; continue; }
    yearIds[y] = {
      id: found.question_id,
      label: found.public_label ?? found.original_text.slice(0, 40),
      publicationStatus: found.publication_status,
      source: found.source,
      aggregation: found.aggregation,
      dataType: found.data_type,
      options: found.options,
      ...(found.rows ? { rows: found.rows } : {}),
      ...(found.subitem_links ? { subitemLinks: found.subitem_links } : {}),
    };
  }
  coreCatalog.push({
    key,
    label: canon.label,
    keywords: [...new Set([...canon.keywords, ...yearItems.flatMap((i) => [...i.keywords, ...i.aliases])])],
    values: coreValuesFor(key, yearItems),
    minLevel,
    publicationStatus: yearItems.some((i) => i.publication_status === "approved_public") ? "approved_public" : "unpublished",
    comparableYears: (yearsByKey.get(key) ?? []).slice().sort(),
    yearIds,
  });
}

const coreBlock = `// <BEGIN FULL_QUESTION_CATALOG>
// 2023~2026 전체 조사문항 통합 카탈로그 — scripts/build-school-qa-catalog.mjs가
// data/school-qa-question-catalog-v2.json 원본에서 생성했다(직접 고치지 말 것).
// yearIds[연도]의 publicationStatus가 "approved_public"인 문항만 공개 승인 집계가 있다.
export const FULL_QUESTION_CATALOG = Object.freeze(${JSON.stringify(coreCatalog)});
// <END FULL_QUESTION_CATALOG>`;

if (process.argv.includes("--write-core")) {
  for (const rel of ["js/school-qa-core.mjs", "supabase/functions/beagu-school-qa-v1/core.mjs"]) {
    const file = p(rel);
    let src = readFileSync(file, "utf8");
    const begin = "// <BEGIN FULL_QUESTION_CATALOG>";
    const end = "// <END FULL_QUESTION_CATALOG>";
    const hasBlock = src.includes(begin) && src.includes(end);
    if (hasBlock) {
      src = src.replace(new RegExp(`${escapeRe(begin)}[\\s\\S]*?${escapeRe(end)}`), () => coreBlock);
    } else {
      // DEFAULT_QUESTION_CATALOG 정의 뒤에 삽입
      const anchor = "const RATIO_KEYWORDS = [";
      if (!src.includes(anchor)) throw new Error(`${rel}에 삽입 위치가 없습니다.`);
      src = src.replace(anchor, () => coreBlock + "\n\n" + anchor);
    }
    writeFileSync(file, src);
    console.log(`core catalog block written: ${rel}`);
  }
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

console.log(JSON.stringify({ stats, coreKeys: coreCatalog.length, coverageItems: coverageItems.length }, null, 2));
