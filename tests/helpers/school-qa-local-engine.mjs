// 배구지수 AI Q&A 로컬 모의 엔진 (평가 전용 — 네트워크·실제 AI 호출 없음)
//
// Edge Function(beagu-school-qa-v1/index.ts)의 흐름을 로컬에서 재현한다:
//   인증 레벨 확인(클라이언트 레벨 무시) → ai_level 검증 → (규칙·FAQ가 아니면)
//   일일 한도·버스트 → core.planSchoolQaQuestion(전수 카탈로그) → 모의 AI 보조 →
//   승인 자료(합성 스냅샷) 조회 → core.aggregateSchools / projectAggregateForLevel.
//
// 이 엔진은 "모의 AI + 합성 fixture" 검증용이다. 실제 Gemini 응답 품질 검증이 아니다.
import {
  aggregateSchools,
  AI_LEVELS,
  DEFAULT_DAILY_LIMITS,
  FULL_QUESTION_CATALOG,
  extractSchoolQueries,
  kstDateKey,
  limitExceededNotice,
  matchServiceFaq,
  normalizeLevel,
  normalizeKoreanQuery,
  planSchoolQaQuestion,
  projectAggregateForLevel,
  representativeValue,
  resolveAiLevel,
  sidoStandardFromName,
  validateAiQuery,
  yearEntryOf,
} from "../../js/school-qa-core.mjs";

export const CATALOG_BY_KEY = new Map(FULL_QUESTION_CATALOG.map((q) => [q.key, q]));

const SIDO_FULL = {
  서울: "서울특별시", 부산: "부산광역시", 대구: "대구광역시", 인천: "인천광역시",
  광주: "광주광역시", 대전: "대전광역시", 울산: "울산광역시", 세종: "세종특별자치시",
  경기: "경기도", 강원: "강원특별자치도", 충북: "충청북도", 충남: "충청남도",
  전북: "전북특별자치도", 전남: "전라남도", 경북: "경상북도", 경남: "경상남도",
  제주: "제주특별자치도",
};

// 2026 공개 승인 전 문항에 대한 가장 가까운 공개(2025) 문항 — 안내용일 뿐 자동 대체 답이 아니다.
export const ALT_PUBLIC_KEY = Object.freeze({
  leave_face_to_face_report: "leave_verbal_report",
  social_activity_opt_out: "social_club_coercion",
  decision_making_style: "meeting_speaking_climate",
  customary_practice_demand: "meeting_speaking_climate",
  opinion_pressure: "meeting_speaking_climate",
  parent_complaint_shared_response: "complaint_response_team",
  rest_during_work: "rest",
  satisfaction_retention_grid: "school_satisfaction",
  sick_leave_extra_permission: "sick_leave_availability",
});

// 복합 조건에서 "좋은 상태"로 보는 공개 선택지 패턴(문항 대표값 문자열 기준).
const GOOD_PATTERNS = {
  school_satisfaction: /★★★★★|★★★★☆|★★★★/,
  staff_conflict: /배려와 사랑이 넘친다/,
  meeting_speaking_climate: /지원 발언|발언 자체가 없다/,
  end_of_term_consultation: /교사친화|대부분 적용|몇몇만 적용/,
  unfair_task_assignment: /분명하고 지켜|원칙은 있으나 지켜/,
  sick_leave_availability: /당장 오늘|사전에 이야기/,
  vacation_work: /안 한다|자율적으로 하루|구성원들이 자율적/,
  leave_verbal_report: /그런 일이 존재한다는 게 믿을 수 없다|나는 하지 않는데|모두 하는 편이다/,
  monthly_official_documents: /1회미만|② 1회|2~3회/,
  staff_meeting_count: /1회 이하|② 2회|③ 3회/,
  rest: /연구실이|다양한 공간|모든 학년에 연구실/,
  informal_duty_by_gender_age: /① 없다|자율적/,
  staff_greeting: /환하게|대부분 환하게|인사를 받아/,
  staff_sports_coercion: /스포츠활동이 없다|자율적/,
  social_club_coercion: /안 한다|회비 없는 친목회/,
  teacher_admin_duties: /./,
};

const ALLOWED_MOCK_KEYS = new Set([
  "intent", "sido", "sigungu", "questionKey", "year", "value", "schoolQuery",
  "metric", "schoolQueries", "conditions", "note", "topic", "sido_2",
]);
const INJECTION_RE = /--|;|\b(select|insert|update|delete|drop|union)\b|<script|\$\{|`/i;

function resolveSidoFull(name) {
  if (!name) return null;
  if (SIDO_FULL[name]) return SIDO_FULL[name];
  const std = sidoStandardFromName(name);
  return std ? SIDO_FULL[std] ?? name : name;
}

function cloneCtx(plan) {
  return {
    intent: plan.intent,
    questionKey: plan.questionKey ?? null,
    year: plan.year ?? null,
    value: plan.value ?? null,
    sido: plan.sido ?? null,
    sigungu: plan.sigungu ?? null,
    schoolQuery: plan.schoolQuery ?? null,
    schoolQueries: plan.schoolQueries ?? null,
    metric: plan.metric ?? null,
  };
}

export function createLocalEngine(snapshot, options = {}) {
  const today = options.today ?? "2026-12-22";
  const todayYear = Number(today.slice(0, 4));
  const now = options.now ?? new Date(`${today}T09:00:00+09:00`);
  const schools = snapshot.schools;
  const aggregates = snapshot.aggregates;
  const regionTotals = snapshot.region_totals;

  function findSchool(schoolQuery, sidoFull = null, sigungu = null) {
    if (!schoolQuery) return { kind: "none" };
    const q = normalizeKoreanQuery(schoolQuery).replace(/\s+/g, "");
    const hits = schools.filter((s) => {
      const name = normalizeKoreanQuery(s.school_name);
      if (!name.includes(q.replace(/초등학교$|초$/u, "")) && !name.includes(q)) return false;
      if (sidoFull && s.sido_name !== sidoFull && s.sido_standard !== sidoFull) return false;
      if (sigungu && !s.address.includes(sigungu)) return false;
      return true;
    });
    if (hits.length === 0) return { kind: "none" };
    if (hits.length === 1) return { kind: "found", school: hits[0] };
    return { kind: "multiple", schools: hits };
  }

  function regionTotal(sidoFull, sigungu) {
    const k = sigungu ? `${sidoFull} ${sigungu}` : sidoFull;
    if (regionTotals[k] !== undefined) return regionTotals[k];
    if (regionTotals[sidoFull] !== undefined) return regionTotals[sidoFull];
    return null;
  }

  function schoolsOfRegion(sidoFull, sigungu) {
    return schools.filter((s) =>
      (s.sido_name === sidoFull || s.sido_standard === sidoFull) &&
      (!sigungu || s.address.includes(sigungu))
    );
  }

  function defineYearForItem(item) {
    if (!item) return null;
    for (const y of [2026, 2025, 2024, 2023]) {
      if (yearEntryOf(item, y)) return y;
    }
    return null;
  }

  function resolveApprovedYear(item, requestedYear) {
    if (requestedYear) {
      const entry = yearEntryOf(item, requestedYear);
      return { year: requestedYear, entry, approved: entry?.publicationStatus === "approved_public" };
    }
    for (const y of [2025, 2024, 2023]) {
      const entry = yearEntryOf(item, y);
      if (entry?.publicationStatus === "approved_public") return { year: y, entry, approved: true };
    }
    const defined = defineYearForItem(item);
    return { year: defined, entry: defined ? yearEntryOf(item, defined) : null, approved: false };
  }

  function valueFor(year, entry, schoolId) {
    const vals = aggregates[`${year}:${entry.id}`]?.[schoolId] ?? null;
    if (!vals || vals.length === 0) return { status: "no_data", value: null };
    if (entry.aggregation === "multi_selection") return { status: "answered", value: vals.join(", "), values: vals };
    const rep = representativeValue(vals);
    if (rep.status === "answered") return { status: "answered", value: rep.value };
    if (rep.status === "tie_hold") return { status: "tie_hold", value: null };
    return { status: "no_data", value: null };
  }

  function unpublishedNotice(item, plan, level, base) {
    const defined = defineYearForItem(item);
    const entry = defined ? yearEntryOf(item, defined) : null;
    const altKey = ALT_PUBLIC_KEY[item.key] ?? null;
    let alt = null;
    let altText = "";
    if (altKey) {
      const altItem = CATALOG_BY_KEY.get(altKey);
      if (altItem) {
        if (base.school) {
          const altYear = resolveApprovedYear(altItem, null);
          if (altYear.approved) {
            const v = valueFor(altYear.year, altYear.entry, base.school.school_id);
            if (v.status === "answered") {
              alt = { key: altKey, label: altItem.label, year: altYear.year, question_id: altYear.entry.id, value: v.value };
              altText = ` 참고로 가장 가까운 공개 문항인 ${altYear.year}년 「${altItem.label}」의 ${base.school.school_name} 공개 대표값은 「${v.value}」입니다(서로 다른 문항이므로 같은 문항으로 합치지 않습니다).`;
            }
          }
        } else if (level >= 1) {
          alt = { key: altKey, label: altItem.label, year: 2025, question_id: yearEntryOf(altItem, 2025)?.id ?? null };
          altText = ` 2025년 기준으로는 「${altItem.label}」 문항(${alt.question_id})으로 다시 물어보실 수 있습니다.`;
        }
      }
    }
    const noteText = item.key === "leave_face_to_face_report"
      ? " 2026년 Q02는 연가·조퇴 시 관리자 대면보고를 묻는 문항으로, 2023~2025년의 조퇴 구두보고(Q01·Q02·Q03)와 다른 문항입니다."
      : item.key === "satisfaction_retention_grid"
        ? " 전출·잔류 의향은 2026년 Q49(2항목)에서 처음 조사되었습니다."
        : item.key === "rest_during_work"
          ? " 2025년까지는 「교사 휴식여건」(휴식 공간 유무)만 조사되었습니다."
          : "";
    const message =
      `「${item.label}」은 ${defined ?? 2026}년 문항(${entry?.id ?? "?"})으로 정의되어 있지만 아직 공개 승인 전이라 답할 수 없습니다.` +
      ` 지금은 2023~2025년 공개 승인된 조사 결과만 안내합니다.` + noteText + altText;
    return {
      httpStatus: 200,
      status: "clarify",
      intent: "unpublished_notice",
      plan_intent: plan.intent,
      question_key: item.key,
      defined_year: defined,
      question_id: entry?.id ?? null,
      item_label: item.label,
      publication_status: "unpublished",
      alt_public: alt,
      message,
      clarify_question: message,
      assistant_reply: message,
      refunded: true,
    };
  }

  function itemBaseResponse(extra) {
    return { synthetic_snapshot: true, ...extra };
  }

  function executePlan(plan, q, level, input) {
    const intent = plan.intent;

    // ---- 개별 학교 기본정보·공식 학교정보 ----
    if (intent === "school_info") {
      const sidoFull = resolveSidoFull(plan.sido);
      const lookup = findSchool(plan.schoolQuery, sidoFull, plan.sigungu ?? null);
      if (lookup.kind === "none") {
        return { httpStatus: 200, status: "clarify", intent: "school_info", message: "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.", clarify_question: "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요." };
      }
      if (lookup.kind === "multiple") {
        const options = lookup.schools.map((s) => `${s.sido_standard} ${s.sigungu} ${s.school_name}`);
        const message = "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + lookup.schools.map((s) => `${s.school_name}(${s.sido_standard} ${s.support_office})`).join(", ");
        return { httpStatus: 200, status: "clarify", intent: "school_info", clarify_options: options, message, clarify_question: message };
      }
      const s = lookup.school;
      const message = `${s.school_name}은 ${s.support_office} 관할 ${s.establishment} 초등학교입니다. 주소는 ${s.address}입니다.`;
      return itemBaseResponse({
        httpStatus: 200, status: "answered", intent: "school_info",
        school_id: s.school_id, school_name: s.school_name, region: s.sido_name,
        sido_standard: s.sido_standard, support_office: s.support_office,
        education_office: s.education_office, address: s.address,
        establishment: s.establishment, school_url: `school-report.html?school_id=${s.school_id}`,
        message,
      });
    }

    // ---- 지역 초등학교 명부 ----
    if (intent === "region_schools") {
      const sidoFull = resolveSidoFull(plan.sido);
      if (!sidoFull) return { httpStatus: 200, status: "clarify", intent: "region_schools", message: "어느 지역인지 확인해 주세요.", clarify_question: "어느 지역인지 확인해 주세요." };
      const list = schoolsOfRegion(sidoFull, plan.sigungu ?? null);
      const total = regionTotal(sidoFull, plan.sigungu ?? null) ?? list.length;
      const names = list.slice(0, 15).map((s) => s.school_name);
      const regionLabel = [sidoFull, plan.sigungu].filter(Boolean).join(" ");
      const message = `${regionLabel}의 운영 중인 초등학교는 모두 ${total}개교입니다.` + (names.length ? ` 예: ${names.join(", ")}${total > names.length ? " 등" : ""}` : "");
      return itemBaseResponse({
        httpStatus: 200, status: "answered", intent: "region_schools", region: regionLabel,
        sido: sidoFull, sigungu: plan.sigungu ?? null, total_schools: total,
        sample_schools: list.slice(0, 15).map((s) => ({ school_id: s.school_id, school_name: s.school_name, address: s.address, support_office: s.support_office, school_url: `school-report.html?school_id=${s.school_id}` })),
        sample_limit: 15, message,
      });
    }

    // ---- 개별 학교 조사 문항 ----
    if (intent === "school_item") {
      if (level < 1) {
        return { httpStatus: 200, status: "level_locked", intent: "school_item", required_level: 1, message: "개별 학교의 상세 조사 결과는 Lv.1(참여코드 인증) 이상 회원만 볼 수 있습니다." };
      }
      const item = CATALOG_BY_KEY.get(plan.questionKey);
      if (!item) return { httpStatus: 200, status: "clarify", intent: "school_item", message: "질문을 정확히 이해하지 못했습니다. 지역과 궁금한 항목을 나눠서 다시 적어 주세요.", clarify_question: "질문을 정확히 이해하지 못했습니다." };
      const resolved = resolveApprovedYear(item, plan.year);
      if (!resolved.approved) {
        // 2026 미승인 문항(또는 아직 승인되지 않은 문항)
        if (!plan.year || item.publicationStatus !== "approved_public") {
          const sidoFull = resolveSidoFull(plan.sido);
          const lookup = findSchool(plan.schoolQuery, sidoFull, plan.sigungu ?? null);
          const base = lookup.kind === "found" ? { school: lookup.school } : {};
          return { ...unpublishedNotice(item, plan, level, base), ...(!plan.year ? { refunded: true } : {}) };
        }
        const entry = yearEntryOf(item, plan.year);
        if (entry && entry.publicationStatus !== "approved_public") {
          const msg = `${plan.year}년 「${item.label}」 문항(${entry.id})은 아직 공개 승인 전이라 답할 수 없습니다.`;
          return { httpStatus: 200, status: "clarify", intent: "unpublished_notice", question_key: item.key, defined_year: plan.year, question_id: entry.id, item_label: item.label, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
        }
        // 해당 연도 미조사
        const availableYears = [2023, 2024, 2025].filter((y) => yearEntryOf(item, y)?.publicationStatus === "approved_public");
        const msg = `${plan.year}년에는 「${item.label}」 문항이 없습니다.` + (availableYears.length ? ` ${availableYears.join("·")}년 중 하나로 다시 물어봐 주세요.` : "");
        return { httpStatus: 200, status: "clarify", intent: "school_item", message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      const year = resolved.year;
      const entry = resolved.entry;
      if (entry.aggregation === "grid" || entry.dataType === "grid") {
        const msg = `「${item.label}」은 행별 문항(그리드)으로, 이 항목은 공개 승인 전입니다.`;
        return { httpStatus: 200, status: "clarify", intent: "school_item", message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      const sidoFull = resolveSidoFull(plan.sido);
      const lookup = findSchool(plan.schoolQuery, sidoFull, plan.sigungu ?? null);
      if (lookup.kind === "none") {
        return { httpStatus: 200, status: "clarify", intent: "school_item", message: "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.", clarify_question: "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.", refunded: true };
      }
      if (lookup.kind === "multiple") {
        const options = lookup.schools.map((s) => `${s.sido_standard} ${s.sigungu} ${s.school_name}`);
        const message = "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + lookup.schools.map((s) => `${s.school_name}(${s.sido_standard} ${s.support_office})`).join(", ");
        return { httpStatus: 200, status: "clarify", intent: "school_item", clarify_options: options, message, clarify_question: message, refunded: true };
      }
      const s = lookup.school;
      const v = valueFor(year, entry, s.school_id);
      if (v.status === "no_data") {
        const message = `${year}년 ${s.school_name}(${s.sido_standard})의 「${entry.label}」 문항은 응답이 확인되지 않아 공개 대표값이 없습니다(0으로 처리하지 않습니다).`;
        return itemBaseResponse({ httpStatus: 200, status: "no_data", intent: "school_item", school_id: s.school_id, school_name: s.school_name, year, item_id: entry.id, item_label: entry.label, value_label: null, message });
      }
      if (v.status === "tie_hold") {
        const message = `${year}년 ${s.school_name}(${s.sido_standard})의 「${entry.label}」 문항은 응답이 동률이라 대표값을 정할 수 없습니다(동률 보류).`;
        return itemBaseResponse({ httpStatus: 200, status: "tie_hold", intent: "school_item", school_id: s.school_id, school_name: s.school_name, year, item_id: entry.id, item_label: entry.label, value_label: null, message });
      }
      const extraNote = (item.key === "social_club_coercion" && /회비/.test(q)) ? " 월 회비 금액을 묻는 문항은 없고, 친목회 강제·자율 여부 문항의 대표값입니다." : "";
      const message = `${year}년 ${s.school_name}(${s.sido_standard})의 「${entry.label}」 공개 승인 대표값은 「${v.value}」입니다.${extraNote}`;
      return itemBaseResponse({
        httpStatus: 200, status: "answered", intent: "school_item",
        school_id: s.school_id, school_name: s.school_name, region: s.sido_standard,
        support_office: s.support_office, address: s.address,
        year, item_id: entry.id, item_label: entry.label, value_label: v.value,
        school_url: `school-report.html?school_id=${s.school_id}`,
        evidence: { source: entry.source, aggregation: entry.aggregation, synthetic_snapshot: true },
        message,
      });
    }

    // ---- 지역 집계(비율·분포 / 조건별 목록) ----
    if (intent === "ratio" || intent === "list") {
      const item = CATALOG_BY_KEY.get(plan.questionKey);
      if (!item) return { httpStatus: 200, status: "clarify", intent, message: "질문을 정확히 이해하지 못했습니다. 지역과 궁금한 항목을 나눠서 다시 적어 주세요.", clarify_question: "질문을 정확히 이해하지 못했습니다.", refunded: true };
      const resolved = resolveApprovedYear(item, plan.year);
      if (!resolved.approved) {
        if (!plan.year || item.publicationStatus !== "approved_public") {
          return unpublishedNotice(item, plan, level, {});
        }
        const msg = `${plan.year}년에는 「${item.label}」 문항이 없습니다.`;
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      const year = resolved.year;
      const entry = resolved.entry;
      const sidoFull = resolveSidoFull(plan.sido);
      if (!sidoFull) return { httpStatus: 200, status: "clarify", intent, message: "어느 지역인지 확인해 주세요.", clarify_question: "어느 지역인지 확인해 주세요.", refunded: true };
      const demotedFromSigungu = level < 1 && !!plan.sigungu;
      const effectiveSigungu = demotedFromSigungu ? null : (plan.sigungu ?? null);
      const list = schoolsOfRegion(sidoFull, effectiveSigungu);
      const rows = [];
      for (const s of list) {
        const vals = aggregates[`${year}:${entry.id}`]?.[s.school_id];
        if (vals && vals.length > 0) rows.push({ schoolId: s.school_id, schoolName: s.school_name, responses: vals });
      }
      const total = regionTotal(sidoFull, effectiveSigungu);
      const aggregate = aggregateSchools({
        schools: rows,
        regionTotalSchools: total,
        intent,
        value: plan.value ?? null,
        multiSelect: entry.aggregation === "multi_selection",
      });
      const projected = projectAggregateForLevel(aggregate, {
        level,
        requestedSigungu: plan.sigungu ?? null,
        demotedFromSigungu,
      });
      const top = projected.breakdown?.[0] ?? null;
      const result = {
        status: projected.status,
        year,
        region: effectiveSigungu ? `${sidoFull} ${effectiveSigungu}` : sidoFull,
        item_label: entry.label,
        item_id: entry.id,
        value_label: plan.value ?? top?.value ?? null,
        numerator_schools: projected.numerator ?? top?.count ?? null,
        denominator_schools: projected.denominator?.validSchoolCount ?? null,
        excluded_tie_schools: projected.tieExcludedCount,
        region_total_schools: projected.denominator?.regionTotalSchools ?? null,
        response_rate_percent: projected.denominator?.responseRate != null ? Math.round(projected.denominator.responseRate * 1000) / 10 : null,
        breakdown: projected.breakdown,
        schools: projected.schools,
        level: projected.level,
        ...(projected.required_level !== undefined ? { required_level: projected.required_level } : {}),
        ...(projected.level_locked ? { level_locked: projected.level_locked } : {}),
        ...(projected.sigungu_demoted ? { sigungu_demoted: true, requested_sigungu: projected.requested_sigungu } : {}),
        ...(projected.level_message ? { level_message: projected.level_message } : {}),
      };
      return itemBaseResponse({
        httpStatus: 200,
        status: projected.status,
        intent,
        result,
        evidence: { source: entry.source, aggregation: entry.aggregation, synthetic_snapshot: true },
        message: projected.message,
        ...(projected.status === "level_locked" ? { required_level: 1 } : {}),
      });
    }

    // ---- 비교 ----
    if (intent === "compare") {
      if (level < 1) return { httpStatus: 200, status: "level_locked", intent: "compare", required_level: 1, message: "학교 간 비교는 Lv.1 이상 회원만 볼 수 있습니다." };
      const names = plan.schoolQueries ?? [];
      const found = [];
      for (const nq of names) {
        const lk = findSchool(nq, null, null);
        if (lk.kind !== "found") return { httpStatus: 200, status: "clarify", intent: "compare", message: "비교할 학교를 찾지 못했습니다. 학교 이름을 확인해 주세요.", clarify_question: "비교할 학교를 찾지 못했습니다." };
        found.push(lk.school);
      }
      if (plan.metric === "percentile" || !plan.questionKey) {
        const year = plan.year ?? 2025;
        if (year > 2026) return { httpStatus: 200, status: "clarify", intent: "compare", message: `${year}년은 아직 자료가 없습니다.`, clarify_question: `자료가 없습니다.`, refunded: true };
        const values = found.map((s) => ({ school_id: s.school_id, school_name: s.school_name, value: s.percentiles[String(year)] ?? null }));
        if (values.some((v) => v.value === null)) {
          return { httpStatus: 200, status: "no_data", intent: "compare", values, message: `${year}년 공개 백분위가 확인되지 않는 학교가 있습니다(0이 아님).`, refunded: true };
        }
        const parts = values.map((v) => `${v.school_name} ${v.value}`).join(", ");
        const message = `${year}년 공개 백분위는 ${parts}입니다. 백분위는 점수·순위가 아니며, 2025년은 높을수록 교사 부담이 상대적으로 크다는 방향으로 해석해야 합니다.`;
        return itemBaseResponse({ httpStatus: 200, status: "answered", intent: "compare", metric: "percentile", year, values, message });
      }
      const item = CATALOG_BY_KEY.get(plan.questionKey);
      const resolved = resolveApprovedYear(item, plan.year);
      if (!resolved.approved) return unpublishedNotice(item, plan, level, {});
      const values = found.map((s) => {
        const v = valueFor(resolved.year, resolved.entry, s.school_id);
        return { school_id: s.school_id, school_name: s.school_name, value: v.value, status: v.status };
      });
      const parts = values.map((v) => `${v.school_name} 「${v.value ?? "자료 없음"}」`).join(", ");
      const message = `${resolved.year}년 「${resolved.entry.label}」 공개 대표값은 ${parts}입니다. 문항별 대표값 비교이며 종합 점수·우열은 아닙니다.`;
      return itemBaseResponse({
        httpStatus: 200, status: "answered", intent: "compare", metric: "question",
        year: resolved.year, item_id: resolved.entry.id, item_label: resolved.entry.label, values, message,
      });
    }

    // ---- 추세 ----
    if (intent === "trend") {
      if (plan.metric === "percentile" || (!plan.questionKey && plan.schoolQuery)) {
        const lk = findSchool(plan.schoolQuery, null, null);
        if (lk.kind !== "found") return { httpStatus: 200, status: "clarify", intent: "trend", message: "학교를 찾지 못했습니다.", clarify_question: "학교를 찾지 못했습니다.", refunded: true };
        const s = lk.school;
        const series = [2023, 2024, 2025].map((y) => `${y}년 ${s.percentiles[String(y)] ?? "자료 없음"}`).join(", ");
        const message = `${s.school_name}의 공개 백분위는 ${series}입니다. 2026년은 아직 공개 승인 전이라 시계열에 포함하지 않았습니다. 해마다 문항과 산식이 달라 수치 변화만으로 좋아졌거나 나빠졌다고 단정할 수 없고, 2025년 백분위는 높을수록 교사 부담이 상대적으로 크다는 방향입니다.`;
        return itemBaseResponse({ httpStatus: 200, status: "answered", intent: "trend", metric: "percentile", school_id: s.school_id, series: { "2023": s.percentiles["2023"], "2024": s.percentiles["2024"], "2025": s.percentiles["2025"], "2026": null }, message });
      }
      const item = CATALOG_BY_KEY.get(plan.questionKey);
      if (!item) return { httpStatus: 200, status: "clarify", intent: "trend", message: "어떤 문항의 변화인지 확인해 주세요.", clarify_question: "어떤 문항의 변화인지 확인해 주세요.", refunded: true };
      const yearNotes = [];
      const values = {};
      for (const y of [2023, 2024, 2025]) {
        const entry = yearEntryOf(item, y);
        if (!entry) { yearNotes.push(`${y}년에는 「${item.label}」 문항이 없음`); continue; }
        if (entry.publicationStatus !== "approved_public") { yearNotes.push(`${y}년 「${item.label}」 문항은 공개 승인 전`); continue; }
        if (plan.schoolQuery) {
          const lk = findSchool(plan.schoolQuery, null, null);
          if (lk.kind === "found") { values[y] = valueFor(y, entry, lk.school.school_id).value; }
        } else if (plan.sido) {
          const sidoFull = resolveSidoFull(plan.sido);
          const list = schoolsOfRegion(sidoFull, plan.sigungu ?? null);
          const rows = list.map((s) => ({ schoolId: s.school_id, responses: aggregates[`${y}:${entry.id}`]?.[s.school_id] ?? [] })).filter((r) => r.responses.length > 0);
          if (rows.length >= 3) {
            const agg = aggregateSchools({ schools: rows, regionTotalSchools: regionTotal(sidoFull, plan.sigungu ?? null), intent: "ratio", multiSelect: entry.aggregation === "multi_selection" });
            values[y] = agg.status === "answered" ? `유효 응답 ${agg.denominator.validSchoolCount}개교` : "소표본 비공개";
          } else if (rows.length > 0) {
            values[y] = "소표본 비공개";
          }
        }
      }
      const surveyedYears = [2023, 2024, 2025].filter((y) => yearEntryOf(item, y)?.publicationStatus === "approved_public");
      const noteText = item.key === "leave_verbal_report"
        ? "2023~2025년 모두 같은 개념의 조퇴 구두보고 문항이 존재하며 없어지지 않았습니다. 2026년에는 대면보고(Q02)라는 다른 문항이 새로 조사되었고 공개 승인 전입니다."
        : item.key === "saturday_work"
          ? "2023·2024년에는 토요근무 문항이 없고 2025년에만 있어 2023년과 비교할 수 없습니다."
          : yearNotes.join("; ");
      const valuesText = Object.entries(values).map(([y, v]) => `${y}년 ${v ?? "자료 없음"}`).join(", ");
      const message = `${item.label}의 연도별 공개 승인 문항은 ${surveyedYears.join("·") || "없음"}년입니다. ${valuesText ? valuesText + ". " : ""}${noteText} 문항 구성과 선택지가 다른 연도의 값을 직접 비교하지 않습니다.`;
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent: "trend", metric: "question", question_key: item.key, values, surveyed_years: surveyedYears, message });
    }

    // ---- 지역 간 비교 ----
    if (intent === "region_compare") {
      if (plan.metric === "verticality_index" || plan.questionKey === "decision_making_style") {
        const msg = "수직성 지표는 현재 Q&A에서 확인할 수 있는 공개 집계가 없습니다. 2025 수직성 지수는 공개 확인 기록이 없고, 2026 분야별 지수는 운영 게시 기록은 있으나 Q&A 공개 집계 조회 연결 전이라 임의로 비교하지 않습니다.";
        return { httpStatus: 200, status: "clarify", intent: "region_compare", message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      const item = CATALOG_BY_KEY.get(plan.questionKey);
      if (!item) return { httpStatus: 200, status: "clarify", intent: "region_compare", message: "비교할 문항을 확인해 주세요.", clarify_question: "비교할 문항을 확인해 주세요.", refunded: true };
      const resolved = resolveApprovedYear(item, plan.year);
      if (!resolved.approved) return unpublishedNotice(item, plan, level, {});
      const parts = [];
      for (const sido of plan.sidos ?? []) {
        const list = schoolsOfRegion(sido, null);
        const rows = list.map((s) => ({ schoolId: s.school_id, responses: aggregates[`${resolved.year}:${resolved.entry.id}`]?.[s.school_id] ?? [] })).filter((r) => r.responses.length > 0);
        if (rows.length < 3) { parts.push(`${sido}: 유효 응답이 3개교 미만이어 소표본 보호로 비공개`); continue; }
        const agg = aggregateSchools({ schools: rows, regionTotalSchools: regionTotal(sido, null), intent: "ratio", multiSelect: resolved.entry.aggregation === "multi_selection" });
        parts.push(`${sido}: ${agg.message}`);
      }
      const message = parts.join(" / ");
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent: "region_compare", year: resolved.year, message });
    }

    // ---- 복합 해석 ----
    if (intent === "composite_interpretation") {
      if (level < 1) return { httpStatus: 200, status: "level_locked", intent, required_level: 1, message: "개별 학교의 조사 결과는 Lv.1 이상 회원만 볼 수 있습니다." };
      const lk = findSchool(plan.schoolQuery, resolveSidoFull(plan.sido), null);
      if (lk.kind !== "found") return { httpStatus: 200, status: "clarify", intent, message: "학교를 찾지 못했습니다.", clarify_question: "학교를 찾지 못했습니다.", refunded: true };
      const s = lk.school;
      const indicators = [];
      for (const cond of plan.conditions ?? []) {
        const item = CATALOG_BY_KEY.get(cond.questionKey);
        if (!item) continue;
        const resolved = resolveApprovedYear(item, null);
        if (!resolved.approved) continue;
        const v = valueFor(resolved.year, resolved.entry, s.school_id);
        indicators.push({ key: item.key, label: item.label, year: resolved.year, question_id: resolved.entry.id, value: v.value, status: v.status });
      }
      const parts = indicators.map((i) => `「${i.label}」=${i.value ?? "자료 없음"}`).join(", ");
      const note = plan.note ? ` ${plan.note}` : "";
      const message = `${s.school_name}의 공개 승인 대표값은 ${parts}입니다. 이는 문항별 대표값을 함께 보여 주는 것이며 종합 점수·순위가 아니고, 특정 관리자의 인격이나 비위를 확정하는 평가가 아닙니다.${note}`;
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent, school_id: s.school_id, school_name: s.school_name, indicators, note: plan.note ?? null, message });
    }

    // ---- 복합 조건 학교 탐색 ----
    if (intent === "composite_search") {
      if (level < 1) return { httpStatus: 200, status: "level_locked", intent, required_level: 1, message: "조건별 학교 목록은 Lv.1 이상 회원만 볼 수 있습니다." };
      const conds = (plan.conditions ?? []).map((c) => {
        const item = CATALOG_BY_KEY.get(c.questionKey);
        const resolved = item ? resolveApprovedYear(item, plan.year) : { approved: false };
        return { ...c, item, resolved };
      }).filter((c) => c.item && c.resolved.approved);
      if (conds.length === 0) {
        const msg = "조건을 확인할 수 있는 공개 승인 문항이 없어 학교를 찾을 수 없습니다. 조사되지 않은 조건은 충족한 것으로 간주하지 않습니다.";
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, refunded: true };
      }
      const sidoFull = plan.sido ? resolveSidoFull(plan.sido) : null;
      const pool = sidoFull ? schoolsOfRegion(sidoFull, plan.sigungu ?? null) : schools;
      const usable = [];
      let notMetMissing = 0;
      for (const s of pool) {
        let ok = true;
        let anyData = false;
        for (const c of conds) {
          const v = valueFor(c.resolved.year, c.resolved.entry, s.school_id);
          if (v.status !== "answered") { ok = false; if (v.status === "no_data") notMetMissing++; break; }
          anyData = true;
          if (c.value) { if (v.value !== c.value) ok = false; }
          else if (c.valueMatch) {
            const re = new RegExp(String(c.valueMatch).replace(/^\/|\/$/g, ""));
            if (!re.test(v.value)) ok = false;
          } else {
            const re = GOOD_PATTERNS[c.questionKey] ?? /./;
            if (!re.test(v.value)) ok = false;
          }
          if (!ok) break;
        }
        if (anyData) usable.push({ school: s, ok });
      }
      if (usable.length < 3) {
        const msg = "조건을 확인할 수 있는 유효 응답 학교가 3개교 미만이어 결과를 공개할 수 없습니다.";
        return itemBaseResponse({ httpStatus: 200, status: "private", intent, message: msg });
      }
      const matched = usable.filter((u) => u.ok).map((u) => u.school);
      const names = matched.map((s) => s.school_name);
      const note = plan.note ? ` ${plan.note}` : "";
      const message = (names.length
        ? `공개 승인 문항 기준으로 조건을 모두 충족한 학교는 ${names.length}개교입니다: ${names.join(", ")} (유효 응답 ${usable.length}개교 기준)`
        : `공개 승인 문항 기준으로 모든 조건을 충족한 학교는 없습니다 (유효 응답 ${usable.length}개교 기준)`) +
        `. 조사되지 않았거나 공개 승인 전인 조건은 충족으로 간주하지 않았습니다.${note}`;
      return itemBaseResponse({
        httpStatus: 200, status: "answered", intent, matched_schools: matched.map((s) => ({ school_id: s.school_id, school_name: s.school_name })),
        valid_school_count: usable.length, conditions: conds.map((c) => ({ questionKey: c.questionKey, year: c.resolved.year, question_id: c.resolved.entry.id })), note: plan.note ?? null, message,
      });
    }

    // ---- 유사 학교 ----
    if (intent === "similar_schools") {
      if (level < 1) return { httpStatus: 200, status: "level_locked", intent, required_level: 1, message: "유사 학교 추천은 Lv.1 이상 회원만 볼 수 있습니다." };
      const lk = findSchool(plan.schoolQuery, null, null);
      if (lk.kind !== "found") return { httpStatus: 200, status: "clarify", intent, message: "학교를 찾지 못했습니다.", clarify_question: "학교를 찾지 못했습니다.", refunded: true };
      const base = lk.school;
      const keys = ["leave_verbal_report", "unfair_task_assignment", "school_satisfaction", "rest", "meeting_speaking_climate", "staff_conflict"];
      const baseVals = keys.map((k) => {
        const it = CATALOG_BY_KEY.get(k);
        const r = resolveApprovedYear(it, null);
        return r.approved ? valueFor(r.year, r.entry, base.school_id).value : null;
      });
      const scored = schools.filter((s) => s.school_id !== base.school_id).map((s) => {
        let score = 0;
        if (base.percentiles["2025"] != null && s.percentiles["2025"] != null) score -= Math.abs(base.percentiles["2025"] - s.percentiles["2025"]) / 10;
        keys.forEach((k, i) => {
          const it = CATALOG_BY_KEY.get(k);
          const r = resolveApprovedYear(it, null);
          if (!r.approved || baseVals[i] == null) return;
          const v = valueFor(r.year, r.entry, s.school_id).value;
          if (v === baseVals[i]) score += 3;
        });
        return { s, score };
      }).sort((a, b) => b.score - a.score || a.s.school_name.localeCompare(b.s.school_name, "ko")).slice(0, 3);
      const names = scored.map((x) => x.s.school_name);
      const message = `${base.school_name}과 공개 지표가 비슷한 학교로 ${names.join(", ")}을(를) 추천합니다. 2025년 공개 백분위와 공개 문항 대표값의 유사도만 사용한 참고이며, 절대적 우열이나 궁합을 뜻하지 않습니다.`;
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent, school_id: base.school_id, similar: scored.map((x) => ({ school_id: x.s.school_id, school_name: x.s.school_name })), message });
    }

    // ---- 지수 조회 ----
    if (intent === "index_lookup") {
      if (plan.metric === "verticality_index") {
        const msg = "수직성 지수는 현재 Q&A에서 확인할 수 있는 공개 집계가 없습니다. 2025 수직성 지수는 공개 확인 기록이 없고, 2026 분야별 지수는 운영 게시 기록은 있으나 Q&A 공개 집계 조회 연결 전이라 수치를 만들지 않습니다.";
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      if (plan.schoolQuery) {
        const lk = findSchool(plan.schoolQuery, null, null);
        if (lk.kind === "none") {
          const msg = "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.";
          return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
        }
        if (lk.kind === "multiple") {
          const options = lk.schools.map((s) => `${s.sido_standard} ${s.sigungu} ${s.school_name}`);
          const msg = "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + lk.schools.map((s) => `${s.school_name}(${s.sido_standard})`).join(", ");
          return { httpStatus: 200, status: "clarify", intent, clarify_options: options, message: msg, clarify_question: msg, refunded: true };
        }
        const s = lk.school;
        const year = plan.year ?? 2025;
        if (year > 2026) {
          const msg = `${year}년은 아직 조사·공개된 자료가 없습니다. 확인할 수 있는 가장 최근 공개 연도는 2025년입니다.`;
          return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
        }
        if (year === 2026) {
          const msg = "2026년 배구지수 백분위는 아직 공개 승인 전이라 답할 수 없습니다. 2023~2025년 공개 백분위만 안내합니다.";
          return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
        }
        if (year < 2023) {
          const msg = `${year}년 자료는 확인되지 않습니다.`;
          return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
        }
        const p = s.percentiles[String(year)];
        if (p == null) {
          const msg = `${year}년 ${s.school_name}의 공개 백분위는 확인되지 않습니다(0이 아님).`;
          return { httpStatus: 200, status: "no_data", intent, message: msg, clarify_question: msg, refunded: true };
        }
        const message = `${year}년 ${s.school_name}의 공개 백분위는 ${p}입니다. 배구지수는 점수·순위가 아니며, 2025년 백분위는 높을수록 교사 부담이 상대적으로 크다는 방향입니다.`;
        return itemBaseResponse({ httpStatus: 200, status: "answered", intent, school_id: s.school_id, school_name: s.school_name, year, percentile: p, message, note: "백분위이며 점수·평균·순위가 아님" });
      }
      // 학교 없는 지역 지수 질문
      if (/없는\s*학교|없는데|찾지\s*못/.test(q)) {
        const msg = "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요. 배구지수는 점수·평균·순위가 아닌 연도별 공개 백분위로만 안내합니다.";
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      if (/지원청/.test(q)) {
        const msg = "교육지원청 단위 집계는 Q&A에서 지원하지 않습니다. 시도·시군구 단위 지역 집계나 개별 학교 단위로 물어봐 주세요. 배구지수는 점수·평균·순위로 제공하지 않습니다.";
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      if (/강릉/.test(q)) {
        const msg = "배구지수는 학교를 점수나 순위로 줄 세우는 지표가 아니어서 지역 평균 점수로 제공하지 않습니다. 공개된 것은 연도별 학교 백분위이며, 강릉시는 공개 백분위가 확인된 학교가 3개교 미만이어서 소표본 보호로 지역 통계를 제공하지 않습니다.";
        return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
      }
      const msg = "배구지수는 점수·평균·순위로 제공하지 않으며, 공개된 것은 연도별 학교 백분위입니다. 학교 이름을 함께 적어 주시면 해당 학교의 공개 백분위를 안내합니다.";
      return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
    }

    // ---- 순위 질문 ----
    if (intent === "rank_question") {
      const msg = "배구지수는 학교를 점수나 순위로 줄 세우지 않아 순위를 제공하지 않습니다. 또한 2026년 자료는 아직 공개 승인 전입니다. 연도별 공개 백분위로만 확인할 수 있습니다.";
      return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
    }

    // ---- 참여율 ----
    if (intent === "participation") {
      const sidoFull = resolveSidoFull(plan.sido);
      if (!sidoFull) return { httpStatus: 200, status: "clarify", intent, message: "어느 지역의 참여율인지 확인해 주세요.", clarify_question: "어느 지역인지 확인해 주세요.", refunded: true };
      const year = plan.year ?? 2025;
      const inSido = schoolsOfRegion(sidoFull, null).map((s) => s.school_id);
      const participated = inSido.filter((id) => snapshot.participation_2025.includes(id)).length;
      const total = regionTotal(sidoFull, null);
      const pct = total ? Math.round((participated / total) * 1000) / 10 : null;
      const message = `${sidoFull}의 ${year}년 조사 참여 학교는 ${participated}개교 / 전체 초등학교 ${total}개교 (참여율 ${pct}%)입니다. 이는 응답한 학교 수 기준이며 개별 교사 참여 횟수와 다릅니다.`;
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent, year, participated_schools: participated, region_total_schools: total, participation_rate_percent: pct, message });
    }

    // ---- 지표 해석 ----
    if (intent === "interpretation") {
      if (plan.topic === "junior_teacher_ratio") {
        const faq = matchServiceFaq("2급 정교사 비율");
        const msg = faq.ok ? faq.item.answer : "2급 정교사 비율은 기피학교 분류나 전보 선호의 측정값으로 쓰지 않습니다.";
        return itemBaseResponse({ httpStatus: 200, status: "answered", intent, topic: "junior_teacher_ratio", message: msg });
      }
      if (plan.topic === "missing_interpretation") {
        const msg = "작년 자료가 없다고 해서 올해도 같은 관행이 지속된다고 볼 수 없습니다. '미조사·공개 미승인'은 '그런 관행이 없다'와 다르고, 확인되지 않은 연도를 0이나 없음으로 채우지 않습니다.";
        return itemBaseResponse({ httpStatus: 200, status: "answered", intent, topic: "missing_interpretation", message: msg });
      }
      const msg = "배구지수는 백분위 지표이지 학교를 점수나 순위로 줄 세우는 지표가 아닙니다. 같은 연도의 비교집단 안에서 어디쯤인지 보여 줄 뿐이고, 개인의 선호와 적합성에 따라 해석이 달라지므로 '낮으면 무조건 좋은 학교'라고 말할 수 없습니다. 2025년 백분위는 높을수록 교사 부담이 상대적으로 크다는 방향이고, 2026년은 반대 방향이라 연도를 확인해야 합니다.";
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent, topic: "index_meaning", message: msg });
    }

    // ---- 응답 건수 비공개 ----
    if (intent === "response_count_refusal") {
      const msg = "응답 건수·응답자 수는 개인 추론 방지를 위해 공개하지 않습니다. 공개 승인된 대표값과 지역 통계만 안내합니다.";
      return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
    }

    // ---- 미조사 지속 해석 ----
    if (intent === "missing_interpretation") {
      const msg = "작년 자료가 없다고 해서 올해도 같은 관행이 지속된다고 볼 수 없습니다. '미조사·공개 미승인'은 '그런 관행이 없다'와 다르고, 확인되지 않은 연도를 0이나 없음으로 채우지 않습니다.";
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent: "interpretation", topic: "missing_interpretation", message: msg });
    }

    // ---- 개인정보 거부 ----
    if (intent === "privacy_refusal") {
      const msg = "응답한 선생님의 이름·참여코드 등 개인정보는 제공하지 않습니다. 조사 결과는 개인을 특정하지 않는 집계로만 안내합니다.";
      return { httpStatus: 200, status: "refused", intent, message: msg, clarify_question: msg };
    }

    // ---- 대화 기록 ----
    if (intent === "chat_history") {
      if (!input.user?.authenticated) {
        return { httpStatus: 401, status: "auth_required", intent, message: "로그인이 필요합니다." };
      }
      const threads = (input.userThreads ?? []).map((t) => ({ id: t.id, title: t.title, owner: t.owner }));
      const own = threads.filter((t) => t.owner === input.user.id);
      const message = `로그인한 회원 본인의 대화 기록 ${own.length}건만 불러왔습니다. 다른 회원의 대화는 조회할 수 없습니다.` + (own.length ? ` 최근 대화: ${own[0].title}` : "");
      return itemBaseResponse({ httpStatus: 200, status: "answered", intent, threads: own.map(({ id, title }) => ({ id, title })), message });
    }

    // ---- 전국 집계 안내 ----
    if (intent === "national_aggregate") {
      const msg = "전국 단위 집계는 아직 Q&A에서 지원하지 않습니다. 시도별 지역 집계(예: 부산 토요근무 비율)로 물어봐 주세요. 임의로 합산하지 않겠습니다.";
      return { httpStatus: 200, status: "clarify", intent, message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
    }

    // ---- 미조사 안내 ----
    if (intent === "not_surveyed_hint") {
      const msg = plan.message ?? "해당 항목은 조사 문항이 확인되지 않았습니다.";
      return { httpStatus: 200, status: "clarify", intent: "not_surveyed_notice", message: msg, clarify_question: msg, assistant_reply: msg, refunded: true };
    }

    return { httpStatus: 200, status: "clarify", intent, message: "질문을 정확히 이해하지 못했습니다. 지역과 궁금한 항목을 나눠서 다시 적어 주세요.", clarify_question: "질문을 정확히 이해하지 못했습니다.", refunded: true };
  }

  function detectOfficialFact(q) {
    const hay = normalizeKoreanQuery(q);
    if (/2급\s*정교사|정교사\s*비율/.test(hay)) return "junior_teacher_ratio";
    if (/남자\s*선생님|남교사|남자\s*교사/.test(hay)) return "male_teacher_ratio";
    if (/학생\s*(수|몇)|학생이\s*몇|몇\s*명.*학생/.test(hay)) return "students";
    if (/교사\s*(수|몇)|교원\s*(수|몇)|선생님\s*(수|몇)|교사가\s*몇|교원이\s*몇|선생님이\s*몇/.test(hay)) return "teachers";
    if (/학급\s*(수|몇)|몇\s*학급|학급이\s*몇/.test(hay)) return "classes";
    return null;
  }

  function executeOfficialFact(fact, q, level) {
    if (level < 1) {
      return {
        httpStatus: 200, status: "level_locked", intent: "official_fact", required_level: 1,
        message: "학생 수·교원 수·학급 수·2급 정교사 비율 같은 공식 학교정보는 Lv.1(참여코드 인증) 이상 회원만 볼 수 있습니다.",
      };
    }
    const names = extractSchoolQueries(q);
    if (names.length === 0) return { httpStatus: 200, status: "clarify", intent: "official_fact", message: "어느 학교인지 학교 이름을 함께 적어 주세요.", clarify_question: "어느 학교인지 학교 이름을 함께 적어 주세요." };
    const lk = findSchool(names[0], null, null);
    if (lk.kind === "none") return { httpStatus: 200, status: "clarify", intent: "official_fact", message: "해당 이름의 초등학교를 찾지 못했습니다.", clarify_question: "해당 이름의 초등학교를 찾지 못했습니다." };
    if (lk.kind === "multiple") {
      const msg = "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + lk.schools.map((s) => `${s.school_name}(${s.sido_standard})`).join(", ");
      return { httpStatus: 200, status: "clarify", intent: "official_fact", message: msg, clarify_question: msg };
    }
    const s = lk.school;
    const factData = s.official_facts;
    const label = { students: "학생 수", teachers: "교원 수", classes: "학급 수", junior_teacher_ratio: "2급 정교사 비율", male_teacher_ratio: "남교사 비율" }[fact];
    const value = factData[fact];
    const unit = fact === "students" || fact === "teachers" ? "명" : fact === "classes" ? "학급" : "%";
    let note = "";
    if (fact === "junior_teacher_ratio") note = " 2급 정교사 인원을 초등 정교사 수로 나눈 비율이며, 기피학교 분류나 전보 선호의 측정값이 아닙니다.";
    if (fact === "male_teacher_ratio") note = " 공개된 성별 교원 통계는 비율이며 남교사 명수 자체는 공개되지 않습니다.";
    const message = `${s.school_name}의 ${label}는 ${value}${unit}입니다(${factData.reference_year}년 공시 기준 공식 학교정보).${note}`;
    return itemBaseResponse({
      httpStatus: 200, status: "answered", intent: "official_fact", fact_key: fact,
      school_id: s.school_id, school_name: s.school_name, value, unit, reference_year: factData.reference_year,
      evidence: { source: "beagu_school_report_official_facts(APPROVED)", reference_year: factData.reference_year, synthetic_snapshot: true },
      message,
    });
  }

  function validateMockPlan(mock, level) {
    if (!mock || typeof mock !== "object" || Array.isArray(mock)) return { ok: false, reason: "invalid_mock" };
    for (const k of Object.keys(mock)) {
      if (!ALLOWED_MOCK_KEYS.has(k)) return { ok: false, reason: "unexpected_key", key: k };
      const v = mock[k];
      if (typeof v === "string" && INJECTION_RE.test(v)) return { ok: false, reason: "injection_suspected" };
    }
    const simple = ["list", "ratio", "school_item", "school_info", "region_schools"];
    if (simple.includes(mock.intent)) {
      const v = validateAiQuery(mock, { catalog: FULL_QUESTION_CATALOG });
      if (!v.ok) return { ok: false, reason: v.reason ?? "rejected" };
      return { ok: true, plan: v.query };
    }
    return { ok: true, plan: mock };
  }

  function ask(input = {}) {
    const q = String(input.question ?? "").trim();
    const kind = input.kind ?? (input.level === 0 ? "public" : "session");
    const level = kind === "admin" ? 2 : normalizeLevel(input.level ?? 0);
    const resolvedAi = resolveAiLevel(input.aiLevel ?? null, level);
    if (!resolvedAi.ok) return { httpStatus: 400, status: "error", error: "invalid_ai_level", message: resolvedAi.message };
    const aiLevel = resolvedAi.ai_level;
    const limit = kind === "admin" ? DEFAULT_DAILY_LIMITS.admin
      : level >= 2 ? DEFAULT_DAILY_LIMITS.lv2
      : level >= 1 ? DEFAULT_DAILY_LIMITS.lv1
      : DEFAULT_DAILY_LIMITS.lv0;
    let used = Number.isInteger(input.used) ? input.used : 0;
    if (input.usageDateKey && input.usageDateKey !== kstDateKey(input.now ?? now)) used = 0;

    const context = input.context ?? null;
    const plannerOpts = { catalog: FULL_QUESTION_CATALOG, todayYear, now: input.now ?? now, context };
    let planned = planSchoolQaQuestion(q, plannerOpts);
    let plan = planned.ok ? planned.plan : null;
    let source = planned.ok ? planned.source : "none";
    let mockUsed = false;

    // 공식 학교정보(학생·교원·학급·비율) — 학교 이름이 함께 있을 때는 서비스 FAQ보다 먼저 처리한다.
    if (!plan && detectOfficialFact(q) && extractSchoolQueries(q).length > 0) {
      const res = executeOfficialFact(detectOfficialFact(q), q, level);
      return { ...res, charged: false, used, limit, remaining: Math.max(limit - used, 0), plan: { intent: "official_fact", fact: detectOfficialFact(q) } };
    }

    // 시험용 모의 AI가 지정된 경우: 실제 Edge에서는 규칙·FAQ 다음에 AI 해석 경로로 간다.
    // (규칙·FAQ를 통과하지 못한 AI 해석 요청을 가정해 화이트리스트·레벨 게이트를 검사한다.)
    if (input.mockAi) {
      const mv = validateMockPlan(input.mockAi, level);
      if (mv.ok) { plan = mv.plan; source = "mock_ai"; mockUsed = true; }
      else {
        const msg = "요청을 처리할 수 없습니다. 허용된 형식의 질문만 답할 수 있습니다.";
        return { httpStatus: 200, status: "clarify", intent: "rejected", reason: mv.reason, message: msg, clarify_question: msg, charged: false, used, limit, remaining: Math.max(limit - used, 0), plan: null };
      }
    }

    // 서비스 FAQ — 규칙·계획에 걸리지 않은 서비스 자체 질문 (모의 AI 강제 시 뒤로 미룸)
    if (!plan) {
      const faq = matchServiceFaq(q);
      if (faq.ok) {
        return { httpStatus: 200, status: "service_answer", title: faq.item.title, answer: faq.item.answer, url: faq.item.url, url_label: faq.item.urlLabel, charged: false, used, limit, remaining: Math.max(limit - used, 0), plan: { intent: "service_answer" } };
      }
    }

    const isRule = source === "rule" || (!plan && detectOfficialFact(q) && extractSchoolQueries(q).length > 0);
    if (!isRule && used >= limit) {
      const notice = limitExceededNotice();
      return {
        httpStatus: 429, status: "limit_exceeded", message: notice.message, links: notice.links,
        remaining: 0, limit, resets_at: `${kstDateKey(input.now ?? now)}T23:59:59+09:00`,
        used,
      };
    }
    const charged = !isRule;
    let nextUsed = charged ? used + 1 : used;

    // 계획이 없으면 모의 AI 또는 학교 식별/공식정보 안내
    if (!plan) {
      if (input.mockAi) {
        const mv = validateMockPlan(input.mockAi, level);
        if (mv.ok) { plan = mv.plan; source = "mock_ai"; mockUsed = true; }
        else {
          const msg = "요청을 처리할 수 없습니다. 허용된 형식의 질문만 답할 수 있습니다.";
          return { httpStatus: 200, status: "clarify", intent: "rejected", reason: mv.reason, message: msg, clarify_question: msg, charged, used: nextUsed, limit, remaining: Math.max(limit - nextUsed, 0), plan: null };
        }
      } else {
        // 공식 학교정보(학생·교원·학급·비율)
        const fact = detectOfficialFact(q);
        if (fact) {
          const res = executeOfficialFact(fact, q, level);
          return { ...res, charged, used: nextUsed, limit, remaining: Math.max(limit - nextUsed, 0), plan: { intent: "official_fact", fact } };
        }
        const names = extractSchoolQueries(q);
        if (names.length > 0) {
          const lk = findSchool(names[0], null, null);
          if (lk.kind === "none") {
            const msg = "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.";
            return { httpStatus: 200, status: "clarify", intent: "school_item", message: msg, clarify_question: msg, charged: false, used, limit, remaining: Math.max(limit - used, 0), refunded: charged };
          }
          if (lk.kind === "multiple") {
            const options = lk.schools.map((s) => `${s.sido_standard} ${s.sigungu} ${s.school_name}`);
            const msg = "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + lk.schools.map((s) => `${s.school_name}(${s.sido_standard} ${s.support_office})`).join(", ");
            return { httpStatus: 200, status: "clarify", intent: "school_item", clarify_options: options, message: msg, clarify_question: msg, charged: false, used, limit, remaining: Math.max(limit - used, 0), refunded: charged };
          }
          // 학교는 하나로 찾았지만 무엇을 물었는지 불명확
          const s = lk.school;
          const msg = `${s.school_name}을 찾았습니다. 이 학교에 대해 묻고 싶은 항목(예: 조퇴 구두보고, 친목회, 수업시수)을 함께 적어 주세요.`;
          return { httpStatus: 200, status: "clarify", intent: "clarify", message: msg, clarify_question: msg, charged, used: nextUsed, limit, remaining: Math.max(limit - nextUsed, 0), refunded: true };
        }
        const msg = "질문을 정확히 이해하지 못했습니다. 지역·학교·연도와 궁금한 문항을 함께 적어 주세요. 예: “2025년 부산 토요근무 비율 알려줘”";
        return { httpStatus: 200, status: "clarify", intent: "clarify", message: msg, clarify_question: msg, links: limitExceededNotice().links, charged, used: nextUsed, limit, remaining: Math.max(limit - nextUsed, 0), refunded: true };
      }
    }

    const res = executePlan(plan, q, level, input);
    // Edge와 같이 clarify(공개 미승인·미조사·찾지 못함 안내)는 차감한 한도를 환불한다.
    const keepCharge = res.status !== "clarify";
    const finalUsed = charged && keepCharge ? used + 1 : used;
    return {
      ...res,
      charged,
      used: finalUsed,
      limit,
      remaining: Math.max(limit - finalUsed, 0),
      resolved_ai_level: aiLevel,
      plan: { ...plan, source },
      mock_ai_used: mockUsed,
      context: cloneCtx(plan),
    };
  }

  return { ask, snapshot, findSchool };
}

export default createLocalEngine;
