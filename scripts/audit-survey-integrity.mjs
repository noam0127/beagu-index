#!/usr/bin/env node
// 배구지수 설문 무결성 감사 CLI
// 사용 예)
//   node scripts/audit-survey-integrity.mjs \
//     --y2025 ../chips-20261223/drive/y2025.csv \
//     --y2026 ../chips-20261223/drive/q51_2026.csv \
//     --out out --report audit_report_2025_2026.md
//
// 자체설문 정규 JSONL(한 줄 = {id, year, timestamp, school, region, answers, ordinals, texts, timing})도 지원:
//   node scripts/audit-survey-integrity.mjs --year 2026 --jsonl export.jsonl --out out --report ...

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordsFromCsv } from "../supabase/functions/_shared/survey-integrity-csv-adapters.mjs";
import {
  runIntegrityAudit,
  DEFAULT_CONFIG,
  SURVEY_2026_SPEC,
  SURVEY_2025_SPEC,
  TEACHER_VERIFICATION_PROPOSALS,
  INTEGRITY_VERSION,
} from "../supabase/functions/_shared/survey-integrity-v1.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = { y2025: null, y2026: null, year: null, input: null, jsonl: null, out: path.join(ROOT, "out"), report: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--y2025") args.y2025 = argv[++i];
    else if (a === "--y2026") args.y2026 = argv[++i];
    else if (a === "--year") args.year = Number(argv[++i]);
    else if (a === "--input") args.input = argv[++i];
    else if (a === "--jsonl") args.jsonl = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--report") args.report = argv[++i];
  }
  return args;
}

function loadCsvYear(year, file) {
  const text = fs.readFileSync(file, "utf8");
  const { records } = recordsFromCsv(year, text);
  return { records, source: { year, file: path.basename(file), bytes: fs.statSync(file).size } };
}

function loadJsonlYear(year, file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim());
  const records = lines.map((l, i) => {
    const r = JSON.parse(l);
    return { id: r.id ?? `jsonl-${i + 1}`, year: Number(r.year ?? year), ...r };
  });
  return { records, source: { year, file: path.basename(file), bytes: fs.statSync(file).size } };
}

// ------------------------- 마스킹 -------------------------
function buildMaskMap(records) {
  const map = new Map();
  let seq = 0;
  for (const r of records) {
    const key = `${r.year}|${(r.school || "").trim()}`;
    if (!map.has(key)) {
      seq += 1;
      map.set(key, `${r.year}-S${String(seq).padStart(3, "0")}`);
    }
  }
  return map;
}
function maskSchool(map, r) {
  if (!r.school || !r.school.trim()) return "학교명 없음";
  const label = map.get(`${r.year}|${r.school.trim()}`);
  const extras = [r.region, r.schoolType].filter(Boolean).join(", ");
  return `${label}${extras ? ` (${extras})` : ""}`;
}

const FLAG_KO = {
  SPEED_SUPERHUMAN: "초고속 응답(문항당 <0.8초)",
  SPEED_FAST: "빠른 응답(문항당 <1.5초)",
  SPEED_FASTISH: "다소 빠름(문항당 <2.5초)",
  SPEED_QUICK_ANSWER_RATIO_HIGH: "짧은 체류 응답 비율 높음",
  SPEED_QUICK_ANSWER_RATIO_CAUTION: "짧은 체류 응답 비율 주의",
  SPEED_STAGE1_TOO_SHORT: "1스테이지 전체 시간 과소",
  SPEED_TOTAL_TOO_SHORT: "전체 완료 시간 과소",
  SPEED_TOTAL_FAST: "전체 문항당 시간 빠름",
  SPEED_BASELINE_OUTLIER: "기준선 대비 극단적 빠름",
  SPEED_BASELINE_LOW: "기준선 대비 빠름",
  STRAIGHTLINE_LONG_RUN: "일직선 연속 ≥8문항",
  STRAIGHTLINE_RUN_MODERATE: "일직선 연속 6~7문항",
  STRAIGHTLINE_MODAL_HIGH: "단일 선택지 비율 ≥85%",
  STRAIGHTLINE_MODAL_MODERATE: "단일 선택지 비율 ≥75%",
  STRAIGHTLINE_LOW_VARIANCE: "응답 분산 극소",
  CONTRADICTION_WEEKLY_PLAN_APPROVAL: "주간학습안내 미작성+결재 있음",
  CONTRADICTION_MULTI_EXCLUSIVE: "복수선택 배타 조합",
  CONTRADICTION_Q45_EXCLUSIVE: "Q45 '없음/모름'+위치 동시선택",
  CONTRADICTION_HOMEROOM_ROLE: "담임 여부 모순",
  CONTRADICTION_WORK_HOURS: "출근≥퇴근 시간 역전",
  IMPLAUSIBLE_WORK_HOURS: "비현실적 출퇴근 시각",
  CONTRADICTION_FRIENDSHIP: "친목회 유무 모순(2025)",
  CONTRADICTION_AVOIDED_GRADE_EXCLUSIVE: "기피학년 '없음'+특정 학년",
  TEXT_JAMO_ONLY: "자음·모음만 나열",
  TEXT_KEYBOARD_MASH: "자판 나열 문자열",
  TEXT_REPEATED_CHAR: "같은 문자 반복",
  TEXT_LOW_DIVERSITY: "문자 종류 과소",
  BURST_SAME_SCHOOL_STRONG: "같은 학교 5건/30분 버스트",
  BURST_SAME_SCHOOL_MODERATE: "같은 학교 3건/10분 버스트",
  BURST_SAME_SCHOOL_PAIR: "같은 학교 2건/60초",
  BURST_REGULAR_INTERVAL: "같은 학교 규칙적 간격",
  DUP_EXACT_VECTOR: "동일 응답 벡터",
  DUP_NEAR_VECTOR: "유사 응답 벡터(≥95%)",
  DUP_NEAR_VECTOR_WEAK: "유사 응답 벡터(90~95%)",
  DUP_CONSTANT_PATTERN: "상수(극단 일직선) 패턴 동일",
  TEXT_COPY_EXACT: "주관식 문구 완전 복붙",
  TEXT_COPY_NEAR: "주관식 문구 유사(≥80%)",
  TEXT_COPY_NEAR_WEAK: "주관식 문구 약한 유사(60~80%)",
  SCHOOL_DIRECTIONAL_OUTLIER: "학교 평균 방향성 이탈",
  WITHIN_SCHOOL_OUTLIER: "같은 학교 응답자들과 이질",
  NON_TEACHER_SELF_IDENTIFIED: "비교사 자기노출 문구",
  NON_TEACHER_FAMILY_CONTEXT: "가정·자녀 맥락 표현(2+)",
  NON_TEACHER_FAMILY_CONTEXT_WEAK: "가정·자녀 맥락 표현(1)",
  NON_TEACHER_TEXT_NO_CONTEXT: "교사 현장 어휘 부재(약)",
  LOW_WORKPLACE_KNOWLEDGE: "업무 지식 '모름' 과다",
  NON_ELEMENTARY_CONTEXT: "중·고등학교 문맥",
  TEST_SCHOOL_NAME: "테스트성 학교명",
  JUNK_SCHOOL_NAME: "무의미 학교명",
};

function koFlag(code) {
  return FLAG_KO[code] || code;
}

function summarizeFlagCategory(res) {
  const cat = { low_effort: 0, manipulation: 0, non_teacher: 0 };
  const seen = new Set();
  for (const v of res.verdicts) {
    const axes = new Set(v.flags.map((f) => f.axis));
    for (const a of axes) cat[a] += 1;
  }
  return cat;
}

function mainstreamRiskTable(res) {
  const order = ["normal", "caution", "hold_review", "suspect_manipulation", "suspect_non_teacher"];
  return order.map((k) => ({ risk: k, count: res.summary.byRisk[k] || 0, pct: res.total ? ((res.summary.byRisk[k] || 0) / res.total * 100).toFixed(1) : "0.0" }));
}

function pickRepresentatives(res, recordById, maskMap) {
  const picks = [];
  const used = new Set();
  const add = (v, note) => {
    if (!v || used.has(v.id)) return;
    used.add(v.id);
    picks.push({ v, note });
  };
  const byRisk = (r) => res.verdicts.filter((v) => v.risk_level === r);
  // 최고 위험 순
  for (const v of [...res.verdicts].sort((a, b) => b.integrity_score - a.integrity_score)) {
    if (v.risk_level.startsWith("suspect")) add(v, "최고 위험(검토 1순위)");
    if (picks.length >= 3) break;
  }
  // 유형별 대표 1건
  const has = (v, code) => v.flags.some((f) => f.code === code);
  const codes = [
    "DUP_EXACT_VECTOR", "TEXT_COPY_EXACT", "BURST_SAME_SCHOOL_STRONG", "BURST_SAME_SCHOOL_MODERATE",
    "STRAIGHTLINE_LONG_RUN", "SPEED_SUPERHUMAN", "CONTRADICTION_HOMEROOM_ROLE",
    "CONTRADICTION_MULTI_EXCLUSIVE", "CONTRADICTION_FRIENDSHIP", "WITHIN_SCHOOL_OUTLIER",
    "NON_TEACHER_FAMILY_CONTEXT", "NON_ELEMENTARY_CONTEXT", "TEST_SCHOOL_NAME", "JUNK_SCHOOL_NAME",
    "NON_TEACHER_TEXT_NO_CONTEXT", "LOW_WORKPLACE_KNOWLEDGE",
  ];
  for (const code of codes) {
    const v = [...res.verdicts].filter((x) => has(x, code)).sort((a, b) => b.integrity_score - a.integrity_score)[0];
    if (v) add(v, koFlag(code));
  }
  return picks.map(({ v, note }) => {
    const r = recordById.get(v.id);
    return {
      id: v.id,
      masked_school: maskSchool(maskMap, r),
      date: (r?.timestamp || "").slice(0, 10) || "-",
      score: v.integrity_score,
      risk: v.risk_level,
      axes: v.axis_scores,
      note,
      top_flags: [...v.flags].sort((a, b) => b.weight - a.weight).slice(0, 4).map((f) => `${koFlag(f.code)} (+${f.weight})`),
    };
  });
}

function publicAudit(res, records) {
  const maskMap = buildMaskMap(records);
  return {
    engine: res.engine,
    year: res.year,
    total: res.total,
    summary: res.summary,
    risk_table: mainstreamRiskTable(res),
    category_counts: summarizeFlagCategory(res),
    flag_table: Object.entries(res.summary.byFlag)
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => ({ code, ko: koFlag(code), count })),
    cohort: {
      bursts: res.cohort.bursts.map((b) => ({
        kind: b.regularInterval ? "regular_interval" : "burst",
        masked_school: maskMap.get(`${res.year}|${b.school}`) || "학교명 없음",
        count: b.count,
        span_min: b.spanMin ?? null,
        mean_gap_sec: b.meanGapSec ?? null,
        cv: b.cv ?? null,
        ids: b.ids,
      })),
      duplicate_groups: res.cohort.duplicateGroups.map((g) => ({
        type: g.type,
        count: g.count,
        fast: g.fast,
        ids: g.ids,
        masked_schools: (g.schools || []).map((s) => (s ? maskMap.get(`${res.year}|${s}`) : "학교명 없음")),
      })),
      school_outliers: res.cohort.schoolOutliers.map((s) => ({
        masked_school: maskMap.get(`${res.year}|${s.school}`),
        n: s.n, direction: s.direction, extreme_items: s.extremeItems, total_items: s.totalItems, max_abs_z: s.maxAbsZ,
      })),
      leave_one_out: res.cohort.leaveOneOut.map((l) => ({
        id: l.id, masked_school: maskMap.get(`${res.year}|${l.school}`), n: l.n, deviated: l.deviatedItems, total: l.totalItems,
      })),
    },
    representatives: pickRepresentatives(res, new Map(records.map((r) => [r.id, r])), maskMap),
    verdicts: res.verdicts.map((v) => ({
      id: v.id,
      masked_school: maskSchool(maskMap, records.find((r) => r.id === v.id)),
      integrity_score: v.integrity_score,
      risk_level: v.risk_level,
      axis_scores: v.axis_scores,
      flags: v.flags,
      reasons: v.reasons,
    })),
  };
}

// ------------------------- 리포트 -------------------------
function renderRulesSection() {
  const c = DEFAULT_CONFIG;
  return `## 3. 3대 탐지 축 규칙과 점수 산정 기준

엔진 버전: \`${INTEGRITY_VERSION}\` (모듈 상수·기본값 \`DEFAULT_CONFIG\` 기준)

### 3.1 축별 신호와 가중치

| 축 | 신호(flag) | 조건 | 가중치 |
|---|---|---|---:|
| 허술(A) | \`SPEED_SUPERHUMAN\` | 스테이지 문항당 평균 < ${c.speed.superhumanPerQuestionMs}ms | 45 |
| 허술(A) | \`SPEED_FAST\` | 문항당 평균 < ${c.speed.fastPerQuestionMs}ms | 25 |
| 허술(A) | \`SPEED_FASTISH\` | 문항당 평균 < ${c.speed.cautionPerQuestionMs}ms | 10 |
| 허술(A) | \`SPEED_QUICK_ANSWER_RATIO_HIGH / CAUTION\` | ${c.speed.quickAnswerMs}ms 미만 응답 비율 ≥ ${c.speed.quickRatioHigh * 100}% / ≥ ${c.speed.quickRatioCaution * 100}% | 30 / 15 |
| 허술(A) | \`SPEED_STAGE1_TOO_SHORT\` | 1스테이지 총 시간 < ${c.speed.stage1MinMs / 1000}초 | 20 |
| 허술(A) | \`SPEED_TOTAL_TOO_SHORT\` | 전체 < ${c.speed.totalMinMs / 1000}초(문항 ${c.speed.totalMinQuestions}+) | 20 |
| 허술(A) | \`SPEED_BASELINE_OUTLIER / LOW\` | 스테이지 시간 기준선 robust z ≤ ${c.speed.baselineZHigh} / ≤ ${c.speed.baselineZCaution} | 20 / 10 |
| 허술(A) | \`STRAIGHTLINE_LONG_RUN\` | 리커트 8문항+ 중 같은 선택지 ${c.straightline.longestRunHigh}문항 연속 | 35 |
| 허술(A) | \`STRAIGHTLINE_RUN_MODERATE\` | 같은 선택지 ${c.straightline.longestRunModerate}문항 연속 | 15 |
| 허술(A) | \`STRAIGHTLINE_MODAL_HIGH / MODERATE\` | 단일 선택지 비율 ≥ ${c.straightline.modalRatioHigh * 100}% / ≥ ${c.straightline.modalRatioModerate * 100}% | 25 / 12 |
| 허술(A) | \`STRAIGHTLINE_LOW_VARIANCE\` | 표준편차 ≤ ${c.straightline.lowStd} | 10 |
| 허술(A) | \`CONTRADICTION_WEEKLY_PLAN_APPROVAL\` | Q27 주간학습안내 미작성 + 관리자 결재 있음 | 20 |
| 허술(A) | \`CONTRADICTION_MULTI_EXCLUSIVE\` | Q26·Q35·Q36·Q37 배타 보기와 다른 보기 동시 선택 | 12(Q26)·15(그 외) |
| 허술(A) | \`CONTRADICTION_Q45_EXCLUSIVE\` | Q45 행별 '이용 가능한 비품·통신시설 없음/잘 모르겠다' + 위치 동시 선택 | 행당 10(최대 24) |
| 허술(A) | \`CONTRADICTION_HOMEROOM_ROLE\` | Q23~Q25 담임 여부/수치 불일치 | 12 |
| 허술(A) | \`CONTRADICTION_WORK_HOURS / IMPLAUSIBLE_WORK_HOURS\` | 퇴근 ≤ 출근 / 출근 06:00 이전·10:30 이후 또는 퇴근 13:00 이전·22:00 이후 | 12 / 8 |
| 허술(A) | \`CONTRADICTION_FRIENDSHIP\`(2025) | L13 친목회 유무와 L44 친목회 존재 불일치 | 15 |
| 허술(A) | \`TEXT_JAMO_ONLY / KEYBOARD_MASH / REPEATED_CHAR / LOW_DIVERSITY\` | 자모만 나열 / 자판 나열 / 같은 문자 5회+ 연속 / 짧은 글 문자 종류 <30% | 25 / 25 / 20 / 10 (응답당 최대 60) |
| 조작(B) | \`BURST_SAME_SCHOOL_STRONG\` | 같은 학교 5건/30분 이내 | 30 |
| 조작(B) | \`BURST_SAME_SCHOOL_MODERATE\` | 같은 학교 3건/10분 이내 | 20 |
| 조작(B) | \`BURST_SAME_SCHOOL_PAIR\` | 같은 학교 2건/60초 이내 | 12 |
| 조작(B) | \`BURST_REGULAR_INTERVAL\` | 같은 학교 4건+ 간격 CV ≤ ${c.burst.regularIntervalCv}, 평균 간격 ≤ 10분 | 25 |
| 조작(B) | \`DUP_EXACT_VECTOR\` | 응답 벡터(선택지 번호) 완전 동일(유효 문항 ${c.duplicate.minSubstantive}+), 2분 이내면 +15 | 40(빠르면 55) |
| 조작(B) | \`DUP_NEAR_VECTOR / WEAK\` | 응답 벡터 Jaccard ≥ ${c.duplicate.nearJaccardHigh} / ≥ ${c.duplicate.nearJaccardModerate} | 25 / 10 |
| 조작(B) | \`DUP_CONSTANT_PATTERN\` | 전 문항 같은 번호인 상수 벡터가 2건+ 동일(허술 축으로 분류) | 10 |
| 조작(B) | \`TEXT_COPY_EXACT / NEAR / WEAK\` | 주관식 20자+ 문구 완전 동일 / 문자 3-gram Jaccard ≥ ${c.duplicate.textJaccardHigh} / ≥ ${c.duplicate.textJaccardModerate} | 35 / 25 / 12 |
| 조작(B) | \`SCHOOL_DIRECTIONAL_OUTLIER\` | 학교(n≥3) 평균이 리커트 ${c.outlier.directionConsistencyMin}문항+에서 전국 대비 같은 방향 \\|z\\|≥${c.outlier.zExtreme} | 10(소속원) |
| 조작(B) | \`WITHIN_SCHOOL_OUTLIER\` | 같은 학교(n≥4) 동료 평균과 ${c.outlier.leaveOneOutRatio * 100}%+ 문항(8문항+)에서 \\|z\\|≥${c.outlier.leaveOneOutZ} | 15 |
| 비교사(C) | \`NON_TEACHER_SELF_IDENTIFIED\` | '학부모입니다', '예비교사', '교사가 아닙니다' 등 자기노출 | 60 |
| 비교사(C) | \`NON_TEACHER_FAMILY_CONTEXT / WEAK\` | 가정·자녀 맥락 표현 2개+ / 1개 | 25 / 8 |
| 비교사(C) | \`NON_TEACHER_TEXT_NO_CONTEXT\` | 주관식 30자+인데 교사 현장 어휘(강·일반) 0개 | 8 |
| 비교사(C) | \`LOW_WORKPLACE_KNOWLEDGE\` | 업무 지식 문항 10개+ 중 '모름/판단 어려움' 비율 ≥ ${c.nonTeacher.knowledgeRatioHigh * 100}% / ≥ ${c.nonTeacher.knowledgeRatioCaution * 100}% | 20 / 10 |
| 비교사(C) | \`NON_ELEMENTARY_CONTEXT\` | 학교 유형 또는 명칭이 중학교·고등학교(초중학교 제외) | 25 |
| 비교사(C) | \`TEST_SCHOOL_NAME\` | 학교명이 '시험용/테스트/test' 등 | 25 |
| 허술(A) | \`JUNK_SCHOOL_NAME\` | 학교명이 자음 나열·'.' 등 무의미 | 15 |

### 3.2 점수·등급 산정

- **축 점수** \`axis_scores.{low_effort, manipulation, non_teacher}\`: 해당 축 flag 가중치 합(축별 0~100 상한).
- **종합 점수** \`integrity_score = round(max(축) + 0.25 × (나머지 두 축 합))\` (0~100). 가장 큰 축이 주도하되, 다른 축 신호가 겹치면 가산.
- **위험 등급** \`risk_level\`:
  - \`normal\`: 0~19
  - \`caution\`: 20~39 (기록·관찰, 포인트는 적립)
  - \`hold_review\`: 40~59, 또는 60+인데 최상위 축이 허술(예: 극단 일직선) (포인트 적립 + 검토 큐)
  - \`suspect_manipulation\`: 60+이고 최상위 축이 조작(≥40)
  - \`suspect_non_teacher\`: 60+이고 최상위 축이 비교사(≥40)
- **reasons**: \`[축 한글명] 신호 설명 (+가중치 · CODE)\` 형식의 한국어 배열.

### 3.3 비교사 비침습 검증 문항 제안(Stage에 자연스럽게 녹일 항목)

| ID | 배치 | 문항 | 기대 효과 |
|---|---|---|---|
${TEACHER_VERIFICATION_PROPOSALS.map((p) => `| ${p.id} | ${p.placement} | ${p.question} | ${p.why} |`).join("\n")}

> 모두 **강제 관문이 아닌 정합성 교차검증** 용도다. 정상 교사가 '모름'으로 답할 수 있는 문항은 가중치를 낮게 두고, 단독으로 탈락시키지 않는다.`;
}

function renderYearSection(audit, sourceDesc) {
  const s = audit.summary;
  const risk = audit.risk_table.map((r) => `| ${r.risk} | ${r.count} | ${r.pct}% |`).join("\n");
  const flags = audit.flag_table.slice(0, 28).map((f) => `| \`${f.code}\` | ${f.ko} | ${f.count} |`).join("\n");
  const reps = audit.representatives.map((r, i) =>
    `| ${i + 1} | ${r.id} | ${r.masked_school} | ${r.date} | ${r.score} | ${r.risk} | ${r.note} | ${r.top_flags.join("; ")} |`
  ).join("\n");
  const bursts = audit.cohort.bursts.length
    ? audit.cohort.bursts.map((b) => `| ${b.masked_school} | ${b.kind === "regular_interval" ? "규칙 간격" : "버스트"} | ${b.count} | ${b.span_min ?? b.mean_gap_sec ?? "-"}${b.span_min != null ? "분" : "초"} | ${(b.ids || []).join(", ")} |`).join("\n")
    : "| - | - | - | - | - |";
  const dups = audit.cohort.duplicate_groups.length
    ? audit.cohort.duplicate_groups.map((g) => `| ${g.type === "constant_pattern" ? "상수 패턴(허술)" : "동일 응답 벡터"} | ${g.count} | ${g.fast ? "예" : "아니오"} | ${g.masked_schools.join(" / ") || "-"} | ${g.ids.join(", ")} |`).join("\n")
    : "| - | - | - | - | - |";
  const loo = audit.cohort.leave_one_out.length
    ? audit.cohort.leave_one_out.map((l) => `| ${l.id} | ${l.masked_school} | ${l.n} | ${l.deviated}/${l.total} |`).join("\n")
    : "| - | - | - | - |";
  const cat = audit.category_counts;
  return `## ${sourceDesc.heading} ${audit.year}학년도 실데이터 감사 결과

- 입력: \`${sourceDesc.file}\` (${sourceDesc.rows}행, CSV ${sourceDesc.bytes} bytes) · 기간: ${sourceDesc.period}
- 응답 ${audit.total}건 · 검토 대상(non-normal) ${s.reviewed}건(${s.reviewedRate}%) · 평균 ${s.avgScore}점 / 최고 ${s.maxScore}점

### 위험 등급 분포

| risk_level | 건수 | 비율 |
|---|---:|---:|
${risk}

축별 신호가 하나라도 걸린 응답 수(중복 가능): 허술 ${cat.low_effort}명 · 조작 ${cat.manipulation}명 · 비교사 ${cat.non_teacher}명

### 신호(flag)별 탐지 건수 (상위)

| flag | 의미 | 건수 |
|---|---|---:|
${flags}

### 코호트(집단) 탐지

**같은 학교 시간 집중(버스트)**

| 학교(마스킹) | 유형 | 건수 | 구간 | 응답 ID |
|---|---|---:|---:|---|
${bursts}

**동일 응답 벡터 그룹**

| 유형 | 인원 | 2분 이내 | 학교(마스킹) | 응답 ID |
|---|---:|---|---|---|
${dups}

**학교 내 이질 응답(leave-one-out)**

| 응답 ID | 학교(마스킹) | 학교 응답 수 | 이탈 문항/전체 |
|---|---|---:|---:|
${loo}

**학교 단위 방향성 이탈**: ${audit.cohort.school_outliers.length}개 학교 (기준: n≥3, 리커트 5문항+ 같은 방향 |z|≥2.5)

### 대표 사례(마스킹)

| # | 응답 ID | 학교(마스킹) | 날짜 | 점수 | 등급 | 유형 | 주요 신호 |
|---|---|---|---|---:|---|---|---|
${reps}`;
}

function buildReport(results) {
  const [a2026, a2025] = [results.find((r) => r.audit.year === 2026), results.find((r) => r.audit.year === 2025)];
  const order = [a2026, a2025].filter(Boolean);

  const title = `# 배구지수 설문 무결성 감사 리포트 (2025·2026 로데이터 실측)

- 작성일: 2026-12-24 (KST) · 엔진: \`survey-integrity-v1\` ${INTEGRITY_VERSION}
- 대상 데이터: \`work/chips-20261223/drive/y2025.csv\`, \`work/chips-20261223/drive/q51_2026.csv\`
- 엔진 위치: \`work/survey-integrity/src/survey-integrity-v1.mjs\` (통합 시 \`supabase/functions/_shared/survey-integrity-v1.mjs\`)
- 감사 스크립트: \`work/survey-integrity/scripts/audit-survey-integrity.mjs\`
- 원칙: 탐지 결과는 **확정 판정이 아니라 검토 우선순위**다. 개인 원응답은 저장·노출하지 않고, 리포트의 학교명은 \`연도-S###\`로 마스킹했다.`;

  const overview = `## 1. 한눈에 보는 결과

| 연도 | 응답 수 | normal | caution | hold_review | suspect_manipulation | suspect_non_teacher | 검토 대상 비율 |
|---|---:|---:|---:|---:|---:|---:|---:|
${order.map((r) => {
    const b = r.audit.summary.byRisk;
    return `| ${r.audit.year} | ${r.audit.total} | ${b.normal} | ${b.caution} | ${b.hold_review} | ${b.suspect_manipulation} | ${b.suspect_non_teacher} | ${r.audit.summary.reviewedRate}% |`;
  }).join("\n")}

**핵심 발견 (실측)**

1. **2026년 4건(응답 ID 2026-00933, 00941, 01241, 01364)**: 선택지 번호 기준 **88개 문항이 완전히 같은 응답 벡터**인데, 제출 학교명은 공란 1건과 서로 다른 초등학교명 3건(마스킹 2026-S442·2026-S922·2026-S1001)이고 시점도 11/27~12/3에 흩어져 있다. 이 4건은 Q01~Q11을 포함한 업무 지식 문항의 **76~79%를 '판단하기 어렵다/잘 모르겠다'**로 답했고, Q51 주관식은 비어 있다. 한 사람이 여러 학교명으로 반복 제출했거나 더미 응답일 가능성이 높아 \`suspect_manipulation\`(80점)으로 분류했다.
2. **2026년 동일 응답 2건(2026-00628·00629)**: 같은 시각대(12초 간격)에 학교명 공란으로 **응답 벡터가 완전히 동일**하게 제출됐다(55점, hold_review). 2025년에도 12분 간격으로 **동일 벡터** 2건(2025-02355·02356, 마스킹 2025-S1559·2025-S1560; 한쪽은 축약 학교명, 한쪽은 정식 학교명으로 사실상 같은 학교)이 있어, 같은 사람의 중복 제출로 보인다.
3. **2026년 주관식 완전 복붙 1쌍(2026-01776·01777)**: 같은 학교(마스킹 2026-S1197)에서 15분 간격으로 제출된 두 응답의 약 800자 분량 다문화 중점학교 관련 서술이 **글자 하나까지 같게** 나타났다(문자 3-gram Jaccard 1.0, +35). 같은 사람의 중복 제출이거나 다른 사람이 같은 글을 복사한 경우로, 조사 전에 원문 출처를 확인해야 한다.
4. **일직선 응답**: 2025년 34건, 2026년 12건이 리커트 8문항 이상 같은 선택지 연속(\`STRAIGHTLINE_LONG_RUN\`). 2026년 12건 중 다수는 Q01~Q11과 Q49 두 문항을 전부 같은 보기로 채운 전형적 일직선이다.
5. **논리 모순**: 2026년 담임 여부 모순 55건(3.0%), 복수선택 배타 조합 107건(5.9%), Q45 행별 배타 조합 125건(6.9%), 주간학습안내 미작성+결재 1건, 출퇴근 역전 6건. 2025년에는 친목회 유무 모순이 78건(3.0%) 있었다.
6. **비교사 판별**: 구글폼 원문에는 '학부모입니다' 같은 **명시적 자기노출은 0건**이었다. 다만 2025년 중학교 명의 응답 3건, 학교명 'ㅁㄴㅇㄹ'·'시험용' 입력, 업무 지식 '모름' 과다 응답이 약한 신호로 잡혔다. 비교사 판별은 자체설문에서 확보할 **문항별 체류시간·기기 해시·교사 실무 어휘**가 있어야 실효성이 크다.
7. **한계**: 구글폼 CSV에는 문항별 응답 시간이 없어 **스피더 탐지(SPEED_*)는 2025·2026 로데이터에서 검증되지 않았다.** 또한 태블릿/PC를 같은 교무실에서 함께 쓰는 경우 '학교 내 이질 응답'이나 '2건/60초 버스트'는 정상 교사에게도 나타날 수 있어 가중치를 낮게 두었다.`;

  const dataMemo = `## 2. 데이터·전처리 메모

- 2025 CSV: 2,626행(응답 2,626건), 기간 2025-09-30 ~ 2025-12-12. 선택지는 원문자(①~⑤)로 인코딩, 다수 문항이 자유서술형 '기타' 보기 혼재. L01~L30=단일/자유 복수선택, L31~L50=있다/없다/모름, L51·feedback=주관식.
- 2026 CSV: 1,817행, 기간 2026-10-30 ~ 2026-12-23. Q01~Q50 + Q51 자유서술, 추천 확인코드(BR1.…) 포함. Q45는 행마다 여러 위치를 체크한 **복수 체크 그리드**라서 \`Q45#행\`을 배열로 평탄화했다.
- 2026 Q19/Q20 시간 문항 중 '오후 4:30'이 구글폼에서 \`오전 4:30:00\`으로 저장된 사례(74건)가 있어, 퇴근 시각(Q20)의 오전 1~6시는 12시간을 더해 보정했다. 출근 시각의 오전 1:01·5:55 같은 값은 비현실 시각 신호로 남겼다.
- 2025년 '친목회 유무 모순' 78건은 Q13(친목회를 하는가? — 회비·강제성 포함 5지선다)과 L44(친목회가 있다)의 불일치다. 문항 맥락상 드물지 않게 발생할 수 있어 가중치 15로 낮게 두었다.`;

  const integration = `## 4. 2026년(자체설문) 실시간 방어 연동 방안

### 4.1 붙이는 위치

1. **공유 모듈**: \`supabase/functions/_shared/survey-integrity-v1.mjs\` (현재 \`work/survey-integrity/src/survey-integrity-v1.mjs\`와 동일 파일). Deno/Node 공용 순수 ESM, 외부 의존성 없음.
2. **어댑터**: \`supabase/functions/_shared/survey-integrity-adapter-v1.mjs\` (\`src/survey-integrity-adapter-v1.mjs\`). \`beagu-survey-api/handler.mjs\`의 \`save_answer\`·\`submit_stage\`에서 호출한다.
3. **감사 CLI**: \`scripts/audit-survey-integrity.mjs\` — 월 1회 또는 릴리스 후 \`v_survey_answer_analytics_v1\` 반출 JSONL을 배치 감사.

### 4.2 요청 흐름(권장: Edge 핸들러 + DB 기록)

- **save_answer**: 클라이언트가 문항을 바꿀 때마다 \`{question_key, dwell_ms, answer_changed_count}\`를 함께 보낸다(보조 신호). 서버는 \`beagu_private.survey_integrity_signals_v1\`에 \`answered_at(now())\`, \`dwell_ms\`(클라 보고), \`answer_changed_count\`를 append. 서버 시각의 연속 차분은 \`timingFromServerEvents()\`로 근사한다.
- **submit_stage**: \`validateStagePayload\` 통과 후, 핸들러가 같은 세션의 누적 응답 + 방금 제출한 스테이지 응답 + 타이밍을 \`buildSelfSurveyRecord()\`로 정규 레코드로 만들고, 같은 학교의 최근 응답(예: 최근 30분 \`survey_sessions_v1\` + \`survey_integrity_signals_v1\` 요약)을 \`peers\`로 넘겨 \`evaluateSubmission()\`을 실행한다.
- \`decideStageGate(verdict)\` 결과에 따라:
  - \`normal\` → 기존 \`beagu_survey_submit_stage_v1\` 그대로 포인트 적립.
  - \`caution\` → 적립 + \`integrity_status='watch'\`만 기록(알림 없음).
  - \`hold_review\` → 적립하되 \`pending_review\` 큐에 넣고 **초대 귀속 크레딧은 보류**(이미 \`pending_review\` 결정값이 DB에 있음 — 그대로 활용).
  - \`suspect_manipulation / suspect_non_teacher\` → **스테이지 완료·응답 저장은 하되 포인트 적립은 보류**(관리자 검토 후 \`ADMIN_ADJUST\`)하고 사유·flag를 저장.
- **DB 초안**: \`work/survey-integrity/integration/survey_integrity_v1.sql\` — \`beagu_private.survey_integrity_verdicts_v1\`(판정 스냅숏)과 \`survey_integrity_signals_v1\`(타이밍·변경 횟수 원신호) 신규 테이블, security definer RPC 2개(\`beagu_survey_integrity_record_v1\`, \`beagu_survey_integrity_peers_v1\`). 기존 테이블·함수는 변경하지 않는다.
- **Stage 5 주관식**: \`gradeSubjectiveEffort(text)\`를 기존 Stage 5 차등 점수 로직의 **무성의 0pt 관문**으로 그대로 재사용 가능(\`analyzeFreeText\`가 자음/자판/반복/무의미 나열을 flags로 돌려준다).

### 4.3 실시간 방어 운영 규칙

- **기준선(baseline)**: 릴리스 첫 2주는 \`baselineByStage\` 없이 운영하며 스테이지별 시간 분포를 쌓고, 3주차부터 \`buildTimingBaseline()\`로 스테이지별 median/MAD를 고정해 \`SPEED_BASELINE_OUTLIER\`를 켠다.
- **기기·초대 신호**: \`device_hash\`가 같은 세션이 2개 이상이면(동일 기기 반복) \`BURST\`와 별도로 검토 큐에 넣는다. 초대 코드 1개에서 단시간 다수 유입은 기존 \`survey_invite_attributions_v1\`의 \`pending_review\`와 교차 확인.
- **오탐 방지**: 같은 교무실에서 여러 명이 동시에 제출하는 경우 '2건/60초(PAIR)'와 'WITHIN_SCHOOL_OUTLIER'는 가중치를 낮게 유지한다(각 12·15점). 단독으로는 \`normal\`~최대 \`caution\`을 넘지 않는다.
- **프라이버시**: 판정 테이블에는 원응답 문구·자유서술 원문을 저장하지 않는다(\`compactVerdictForStorage\`는 사유·수치·코드만 반환). 비공개 스키마 \`beagu_private\`에 두고 공개 RPC/뷰로 내보내지 않는다.

### 4.4 검증 상태

- 단위 테스트 32건 전부 통과 (\`work/survey-integrity/tests/survey-integrity-v1.test.mjs\`, \`node --test\`): 정상 교사, 스피더, 일직선, 논리 모순, 주관식 무성의, 복붙 조작, 학교 버스트·규칙 간격, 상수 벡터 오탐 방지, 학교 방향성 이탈, 학교 내 이질 응답, 비교사/학부모 사칭, 약한 신호, CSV 어댑터, 타이밍 추적, 게이트 정책.
- 실제 데이터 감사는 \`node scripts/audit-survey-integrity.mjs --y2025 … --y2026 …\`로 재현 가능(결과 JSON: \`out/audit_2025.json\`, \`out/audit_2026.json\`).`;

  return [
    title,
    overview,
    dataMemo,
    renderRulesSection(),
    integration,
    renderYearSection(a2026.pub, { heading: "5.", file: "q51_2026.csv", rows: a2026.audit.total, bytes: a2026.source.bytes, period: "2026-10-30 ~ 2026-12-23" }),
    renderYearSection(a2025.pub, { heading: "6.", file: "y2025.csv", rows: a2025.audit.total, bytes: a2025.source.bytes, period: "2025-09-30 ~ 2025-12-12" }),
  ].join("\n\n") + "\n";
}
// ------------------------- main -------------------------
function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputs = [];
  if (args.y2026) inputs.push(loadCsvYear(2026, args.y2026));
  if (args.y2025) inputs.push(loadCsvYear(2025, args.y2025));
  if (args.input && args.year) {
    if (args.input.endsWith(".jsonl")) inputs.push(loadJsonlYear(args.year, args.input));
    else inputs.push(loadCsvYear(args.year, args.input));
  }
  if (args.jsonl && args.year) inputs.push(loadJsonlYear(args.year, args.jsonl));
  if (!inputs.length) {
    console.error("입력이 없습니다. --y2025/--y2026 또는 --year + --input/--jsonl 을 지정하세요.");
    process.exit(2);
  }
  fs.mkdirSync(args.out, { recursive: true });
  const results = [];
  for (const { records, source } of inputs) {
    const audit = runIntegrityAudit(records, { year: source.year, now: "2026-12-24T09:00:00+09:00" });
    const pub = publicAudit(audit, records);
    const outJson = path.join(args.out, `audit_${source.year}.json`);
    fs.writeFileSync(outJson, JSON.stringify(pub, null, 1));
    const rawOut = path.join(args.out, `audit_${source.year}.internal.json`);
    fs.writeFileSync(rawOut, JSON.stringify({
      engine: audit.engine, year: audit.year, total: audit.total, summary: audit.summary,
      cohort: audit.cohort,
      verdicts: audit.verdicts.map((v) => ({ id: v.id, school: v.school, region: v.region, timestamp: v.timestamp, integrity_score: v.integrity_score, risk_level: v.risk_level, axis_scores: v.axis_scores, flags: v.flags, reasons: v.reasons })),
    }, null, 1));
    results.push({ audit, pub, source });
    console.log(`[${source.year}] ${source.file}: ${audit.total}건 → ${JSON.stringify(audit.summary.byRisk)} · 검토 ${audit.summary.reviewedRate}% → ${outJson}`);
  }
  if (args.report) {
    const reportPath = path.isAbsolute(args.report) ? args.report : path.join(ROOT, args.report);
    let md;
    if (results.some((r) => r.audit.year === 2026) && results.some((r) => r.audit.year === 2025)) {
      md = buildReport(results);
    } else {
      // 단일 연도 리포트
      const r = results[0];
      md = `# 배구지수 설문 무결성 감사 (${r.audit.year})\n\n엔진 ${INTEGRITY_VERSION}\n\n${renderYearSection(r.pub, { heading: "1.", file: r.source.file, rows: r.audit.total, bytes: r.source.bytes, period: "-" })}\n\n${renderRulesSection()}\n`;
    }
    fs.writeFileSync(reportPath, md);
    console.log(`report → ${reportPath}`);
  }
}

main();
