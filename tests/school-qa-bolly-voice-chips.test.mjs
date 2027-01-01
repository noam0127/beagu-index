// 볼리 말투·칩 UI·링크 칩 개선 회귀 시험 (2026-12-24, 석담님 지시 #29719)
//   1) SERVICE_FAQ 말투 — 「A는 B가 아니라 C다」 대조·교정 문장 제거, urlLabel 내용 예상 가능
//   2) 날것 주소 제거 — FAQ 답·템플릿 문장·AI 답변 문장에 .html/URL 문자열 금지(칩으로만 안내)
//   3) 칩 보강 — FAQ·학교 답변마다 추천 글 칩 여러 개 + 누르면 질문이 전송되는 후속 질문 칩,
//      학교 답변엔 학교 리포트·교육지원청·지도(네이버/카카오) 칩 포함
//   4) 짧은 감탄·맞장구(「우왕」·「오」·「대박」)는 clarify가 아니라 가벼운 반가운 인사 + 추천 칩
// 실행: node --test tests/school-qa-bolly-voice-chips.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildSchoolMapLinks,
  buildSchoolQuickFollowUps,
  buildServiceFaqExtras,
  buildSiteAnswerLinks,
  classifyQuestionType,
  extractSchoolQuery,
  matchRuleQuery,
  matchServiceFaq,
  normalizeKoreanQuery,
  QUESTION_TYPES,
  SERVICE_FAQ,
} from "../js/school-qa-core.mjs";
import {
  askEdge,
  getAnswerPrompts,
  getAssistantSystems,
  getAssistantPayloads,
  getGroqPrompts,
  getGroqSystems,
  getGroqUsers,
  getCalls,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAssistantStatus,
  setAnswerText,
  setAiOutput,
  setAssistantReply,
  setGroqStatus,
  setGroqReply,
  setMemberPointLevel,
  setSessionLevel,
  setUsage,
  state,
} from "./helpers/school-qa-edge-harness.mjs";

// 185회차(v348) 스테이지 다이어트 — index.ts의 큰 정적 문자열·정규식 리터럴은 _uz("base64") LZSS로 접혀 있다.
// 소스 본문 검사 시험은 복원한 원문으로 본다(문구·정규식 내용은 원본과 동일).
function dietSrc(text) {
  const dec = (b) => {
    const s = atob(b); const n = s.length; const out = new Uint8Array(n * 4); let o = 0, i = 0;
    while (i < n) {
      const f = s.charCodeAt(i++);
      for (let k = 0; k < 8 && i < n; k++) {
        if (f & (1 << k)) {
          const len = s.charCodeAt(i) + 3, dist = s.charCodeAt(i + 1) | (s.charCodeAt(i + 2) << 8);
          i += 3;
          for (let j = 0; j < len; j++) { out[o] = out[o - dist]; o++; }
        } else out[o++] = s.charCodeAt(i++);
      }
    }
    return new TextDecoder().decode(out.subarray(0, o));
  };
  let out = String(text)
    .replace(/new RegExp\(_uz\("([A-Za-z0-9+/=]+)"\), "([a-z]*)"\)/g, (_m, b, f) => "/" + dec(b) + "/" + f)
    .replace(/_uz\("([A-Za-z0-9+/=]+)"\)/g, (_m, b) => JSON.stringify(dec(b)));
  // 194회차(v357) 다이어트 — 800B 이상 문자열 314개는 _uz 블록 하나(_ZS)로 접혀 있다. 본문 검사용으로 펼친다.
  const zm = out.match(/const _ZS(?::\s*string\[\])?\s*=\s*("(?:[^"\\]|\\.)*")\.split\("\\u0001"\)/);
  if (zm) {
    const arr = JSON.parse(zm[1]).split("\u0001");
    out = out.replace(/_ZS\[(\d+)\]/g, (_m, n) => JSON.stringify(arr[Number(n)]));
  }
  return out;
}


// 115회차 — 이 파일의 114회차까지 단언은 정오 전 문구(배구공 100개 등)를 전제로 쓰여 있다.
// 정오(12:00 KST)가 지난 뒤에도 같은 전제로 돌도록 시험 시각을 정오 전(11:00 KST)으로 고정한다.
// 정오 후 게이트는 core 시험과 골든의 policy:"post" 문항이 시각을 직접 지정해 따로 검증한다.
process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";

before(initEdgeHarness);
beforeEach(resetEdgeHarness);

const CONTRAST_RE = /(?:가 아니라|이 아니라|가 아니고|이 아니고|아니라|우열이 아니|예민한 게 아니|라기보다)/u;
const URL_RE = /(?:https?:\/\/|www\.|[A-Za-z0-9_-]+\.html)/;

/* ------------------------------------------------------------------ *
 * core 단위 — FAQ 말투·주소·칩
 * ------------------------------------------------------------------ */
test("FAQ 답변 말투: 「A가 아니라 C다」 대조·교정 문장이 남아 있지 않다", () => {
  const offenders = [];
  for (const item of SERVICE_FAQ) {
    const hits = item.answer.match(CONTRAST_RE);
    if (hits) offenders.push(`${item.id}: ${hits.join(", ")}`);
  }
  assert.deepEqual(offenders, []);
});

test("FAQ 답변과 추천 칩에는 날것 주소(.html·http)가 없다", () => {
  for (const item of SERVICE_FAQ) {
    assert.equal(URL_RE.test(item.answer), false, `${item.id} answer URL 노출`);
    const extras = buildServiceFaqExtras(item);
    for (const link of extras.links) {
      assert.match(link.href, /\.html(?:[?#]|$)/, item.id);
      assert.equal(URL_RE.test(link.label), false, `${item.id} link label에 URL`);
    }
    for (const f of extras.followUps) {
      assert.equal(URL_RE.test(f.question), false, `${item.id} follow-up URL`);
    }
  }
});

test("FAQ 칩 제목: 무엇을 여는지 예상되는 구체적 제목 + 추천 글 2~6개·후속 질문 2~3개", () => {
  for (const item of SERVICE_FAQ) {
    assert.ok(item.urlLabel.length >= 6, `${item.id} urlLabel 너무 짧음: ${item.urlLabel}`);
    assert.notEqual(item.urlLabel, "3분 시작하기", `${item.id} 모호한 칩 제목`);
    assert.notEqual(item.urlLabel, "자주 묻는 질문", `${item.id} 모호한 칩 제목`);
    const { links, followUps } = buildServiceFaqExtras(item);
    assert.ok(links.length >= 2, `${item.id} 이동 칩 ${links.length}개`);
    assert.ok(links.length <= 6, `${item.id} 이동 칩 ${links.length}개 > 6`);
    assert.ok(links.every((l) => l.label.length <= 60 && l.href), item.id);
    assert.ok(followUps.length >= 2, `${item.id} 후속 질문 ${followUps.length}개`);
    for (const f of followUps) {
      assert.ok(f.label && f.label.length <= 40, `${item.id} 후속 label`);
      assert.ok(f.question && f.question.length <= 120, `${item.id} 후속 question`);
      // 누르면 바로 질문이 전송되므로, 그 질문이 어느 경로로든 답할 수 있어야 한다(FAQ로 매칭).
      const r = matchServiceFaq(f.question);
      assert.equal(r.ok, true, `${item.id} 후속 질문이 FAQ로 이어지지 않음: ${f.question}`);
      assert.notEqual(r.item.id, item.id, `${item.id} 자기 자신으로 도는 칩: ${f.question}`);
    }
  }
});

test("학교 지도 칩: 주소를 날것으로 주지 않고 네이버·카카오 지도로 바로 열리는 https 칩을 준다", () => {
  const school = { school_name: "해강초등학교", address: "부산광역시 연제구 월드컵대로 100" };
  const links = buildSchoolMapLinks(school);
  assert.equal(links.length, 2);
  assert.match(links[0].href, /^https:\/\/map\.naver\.com\/p\/search\//);
  assert.match(links[1].href, /^https:\/\/map\.kakao\.com\/\?q=/);
  for (const l of links) {
    assert.ok(l.label.includes("해강초등학교") || l.label.includes("월드컵대로 100"), l.label);
    assert.ok(l.label.length <= 60);
    assert.ok(decodeURIComponent(l.href).includes("해강초등학교"));
  }
  // 학교 이름·주소가 모두 없으면 지도 칩을 만들지 않는다(fail-closed).
  assert.deepEqual(buildSchoolMapLinks({}), []);
});

test("학교 후속 질문 칩: 어느 레벨에서나 바로 이어 물을 수 있는 질문을 준다", () => {
  const chips = buildSchoolQuickFollowUps({ school_name: "해강초등학교", sido: "부산광역시" });
  assert.ok(chips.length >= 3);
  assert.ok(chips.some((c) => c.question === "해강초등학교는 어떤 학교야?"));
  assert.equal(chips.some((c) => c.question.includes("학교은")), false, "받침 없는 학교명에 「은」이 붙지 않는다");
  assert.equal(chips.some((c) => c.question.includes("분석보고서")), false, "보고서 질문은 권한 있는 경로에서만");
  for (const c of chips) {
    assert.ok(c.id && c.label.length <= 40 && c.question.length <= 120);
  }
});

test("buildSiteAnswerLinks: 칩 제목이 내용을 예상하게 하고, 6개까지 준다", () => {
  const links = buildSiteAnswerLinks({
    intent: "school_info",
    question: "해강초는 어떤 학교야?",
    schools: [{ school_id: "SYN-BS-01", school_name: "해강초등학교" }],
    region: "부산광역시",
    office: "동래교육지원청",
  });
  const hrefs = links.map((l) => l.href);
  assert.ok(hrefs.includes("school-report.html?school_id=SYN-BS-01"));
  const report = links.find((l) => l.href.startsWith("school-report.html?"));
  assert.match(report.label, /학교 상세 리포트/);
  const office = links.find((l) => l.href.startsWith("search.html#region-detail="));
  assert.match(office.label, /관할 학교 보기/);
  assert.ok(links.length <= 6);
});

/* ------------------------------------------------------------------ *
 * Edge 통합(하네스 모의 — 실제 AI·DB 호출 없음)
 * ------------------------------------------------------------------ */
test("Edge FAQ 응답: 이동 칩 여러 개·후속 질문 칩·주소 없는 본문", async () => {
  const r = await askEdge("배구지수가 뭐예요?");
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.intent, "service_faq");
  assert.equal(URL_RE.test(r.data.answer), false);
  assert.ok(Array.isArray(r.data.answer_links) && r.data.answer_links.length >= 3);
  assert.ok(r.data.answer_links.some((l) => l.href === "methodology.html"));
  assert.notEqual(r.data.url_label, "3분 시작하기");
  assert.ok(Array.isArray(r.data.follow_ups) && r.data.follow_ups.length >= 2);
  for (const l of r.data.answer_links) assert.match(l.href, /\.html/);
  // FAQ는 한도를 차감하지 않는다.
  assert.equal(getUsage().used, 0);
});

test("Edge 학교 기본정보 응답: 지도 칩 + 리포트·교육지원청 칩 + 후속 질문 칩, 본문에 주소·URL 없음", async () => {
  setAnswerText("해강초 주소 알려줘", "{}");
  const r = await askEdge("해강초 주소 알려줘", { level: 0 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "school_info");
  const msg = String(r.data.message || "");
  assert.equal(URL_RE.test(msg), false, "본문에 URL 문자열 노출");
  assert.equal(msg.includes("학교 위치 ·"), false, "주소를 날것 텍스트로 노출");
  assert.ok(msg.includes("칩"), "칩으로 안내한다는 자연어 안내가 있어야 한다");
  // 이동 칩
  const links = r.data.answer_links || [];
  assert.ok(links.some((l) => /school-report\.html\?school_id=/.test(l.href)));
  assert.ok(links.some((l) => /region-detail=/.test(l.href)));
  // 지도 칩(외부 https)
  const maps = r.data.map_links || [];
  assert.equal(maps.length, 2);
  assert.match(maps[0].href, /^https:\/\/map\.naver\.com\//);
  assert.match(maps[1].href, /^https:\/\/map\.kakao\.com\//);
  // 후속 질문 칩
  assert.ok(Array.isArray(r.data.follow_ups) && r.data.follow_ups.length >= 3);
  for (const f of r.data.follow_ups) assert.ok(f.label && f.question);

  // 114회차 — Lv.0·비회원에게는 개별 학교 교직문화(점수·백분위)를 보여 주지 않고 Lv.1 잠금 안내만 준다.
  resetEdgeHarness();
  const lv0Culture = await askEdge("해강초는 어떤 학교야?", { level: 0 });
  assert.equal(lv0Culture.data.status, "level_locked");
  assert.equal(lv0Culture.data.intent, "school_culture");
  assert.equal(lv0Culture.data.required_level, 1);
  assert.ok(String(lv0Culture.data.message || "").includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.equal(URL_RE.test(String(lv0Culture.data.message || "")), false);

  // Lv.1 교직문화 경로(「해강초는 어떤 학교야?」)에도 같은 칩이 붙고, 주소·URL은 본문에 없다.
  resetEdgeHarness();
  const est = await askEdge("해강초는 어떤 학교야?", { level: 1 });
  assert.equal(est.data.status, "answered");
  const estMsg = String(est.data.message || "");
  assert.equal(URL_RE.test(estMsg), false);
  assert.equal(estMsg.includes("학교 위치 ·"), false);
  assert.ok((est.data.map_links || []).length === 2);
  assert.ok((est.data.follow_ups || []).length >= 3);
  assert.ok((est.data.answer_links || []).some((l) => /school-report\.html\?school_id=/.test(l.href)));
  assert.ok((est.data.answer_links || []).some((l) => l.href === "methodology.html"));
});

test("Edge 답변 문장: 본문에 URL을 넣은 AI 문장은 거절하고 템플릿으로 되돌린다", async () => {
  setAnswerText(
    "해강초는 어떤 학교야?",
    "해강초등학교는 부산 연제구에 있는 공립 초등학교예요. 자세한 내용은 school-report.html?school_id=SYN-BS-01 에서 확인해 보세요.",
  );
  // 114회차 — AI 답변 문장 검증 시험은 Lv.1 교직문화 경로로 확인한다(Lv.0은 잠금).
  const r = await askEdge("해강초는 어떤 학교야?", { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.answer_text_source, "template");
  assert.equal(URL_RE.test(String(r.data.message)), false);
});

test("Edge 학교 응답 답변 문장 프롬프트: 말투 규칙과 주소 금지가 들어가고, 주소를 문장에 넣으라는 옛 지시는 없다", async () => {
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.match(src, /const BOLLY_VOICE_RULE = \[/);
  assert.match(src, /「A가 아니라 B다」/);
  assert.match(src, /주소·파일명을 문장에 절대 쓰지 마라/);
  assert.equal(/링크 후보\(links\)가 있으면 실제 도움 되는 것/.test(src), false);
  assert.equal(/학교 위치 · \$\{school\.address\}/.test(src), false);
  assert.equal(/school-report\.html\?school_id=\$\{school\.school_id\}\)에서/.test(src), false);
  // 답변 문장 요청이 실제로 만들어지도록 한 번 호출하고, 상담 안내문 시스템 프롬프트에도 말투 규칙이 있는지 본다.
  setAnswerText("해강초 주소 알려줘", "{}");
  await askEdge("해강초 주소 알려줘", { level: 0 });
  assert.ok(getAnswerPrompts().length >= 1);
  // 상담 경로(수업 고민)로 들어가면 안내문 시스템 프롬프트를 확인할 수 있다.
  resetEdgeHarness();
  await askEdge("3학년 학급 규칙이랑 자리 배치 어떻게 시작해?", { level: 0 });
  const systems = getAssistantSystems();
  assert.ok(systems.length >= 1);
  assert.match(systems[0], /\[사람처럼 말하기/);
});

test("Edge 짧은 감탄·맞장구: clarify가 아니라 가벼운 인사 + 추천 글·후속 질문 칩으로 반긴다(한도 미차감)", async () => {
  for (const q of ["우왕", "오", "대박", "와아", "헐"]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0 });
    assert.equal(r.http, 200, q);
    assert.equal(r.data.status, "service_answer", `${q} → ${r.data.status}`);
    assert.equal(r.data.intent, "light_chat", q);
    assert.ok(String(r.data.answer || "").length >= 10, q);
    assert.equal(URL_RE.test(String(r.data.answer)), false, q);
    assert.ok(Array.isArray(r.data.answer_links) && r.data.answer_links.length >= 2, q);
    assert.ok(Array.isArray(r.data.follow_ups) && r.data.follow_ups.length >= 2, q);
    for (const f of r.data.follow_ups) assert.ok(f.label && f.question, q);
    assert.equal(getUsage().used, 0, `${q} 한도 차감 없음`);
  }
});

test("두세 문장 질문의 후속 질문: 질문 주제에 맞는 다음 질문을 앞에 두고, 방금 물은 질문은 다시 추천하지 않는다", async () => {
  // 복무 상담(두세 문장) — 조퇴·방학·병가 질문이 먼저 이어진다.
  resetEdgeHarness();
  const welfare = await askEdge(
    "조퇴할 때 교감에게 구두로 보고하고 조퇴 메신저를 남겨야 해요. 그런데 어떤 선생님만 조퇴가 안 될 때가 있어요. 이게 차별일까요?",
    { level: 0 },
  );
  assert.equal(welfare.data.status, "service_answer");
  const fu = welfare.data.follow_ups || [];
  assert.ok(fu.length >= 3);
  assert.match(fu[0].question, /조퇴 구두보고/);
  assert.ok(fu.some((f) => /방학 중 근무/.test(f.question)));

  // 친목·회식 이야기(두세 문장) — clarify여도 다음 질문 안내(clarify_options)가 친목회 주제로 이어진다.
  // 「학급 운영비」는 「학급 운영」과 달리 수업 상담(lesson)으로 잘못 들어가지 않는다.
  resetEdgeHarness();
  const social = await askEdge(
    "친목회는 강제가 아니고 복무도 자유로운 편이에요. 다만 교실마다 청소기가 없고 학급 운영비로 사야 해요. 이 정도면 괜찮은 학교인가요?",
    { level: 0 },
  );
  assert.equal(social.data.status, "clarify");
  assert.notEqual(social.data.support_kind, "lesson");
  const co = social.data.clarify_options || [];
  assert.ok(co.length >= 3);
  assert.match(co[0], /친목회/);

  // 「학급 운영」은 그대로 수업 상담으로 간다.
  resetEdgeHarness();
  const lesson = await askEdge("3학년 학급 운영 어떻게 시작해?", { level: 0 });
  assert.equal(lesson.data.status, "service_answer");
  assert.equal(lesson.data.support_kind, "lesson");

  // 이미 물은 비율 질문은 연도만 붙은 같은 질문이라도 후속 질문으로 다시 권하지 않는다.
  resetEdgeHarness();
  const ratio = await askEdge("부산 조퇴 구두보고 비율 알려줘", { level: 0 });
  assert.equal(ratio.data.status, "answered");
  const ratioFu = (ratio.data.follow_ups || []).map((f) => f.question.replace(/\s+/g, ""));
  assert.equal(ratioFu.some((q) => q.includes("조퇴구두보고")), false);
  assert.ok(ratioFu.some((q) => q.includes("방학중근무")));
});

test("64회차: 공유 노트 법·제도(육아휴직 12세·교권보호위 교사 위원)·휴게실 존재/실제 휴식·예외가 없다는 후속 상담을 알맞게 잇는다", async () => {
  // 1) 육아휴직 12세 확대 질문 → career 상담 + [휴직·육아휴직 제도] 지침(현행 만 8세·초2, 의안 2223748 본회의 대기, 단정 금지)
  resetEdgeHarness();
  const n27 = await askEdge("공무원 육아휴직이 초6까지 확대됐다던데, 저도 초4 자녀 육아휴직 신청할 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(n27.data.status, "service_answer");
  assert.equal(n27.data.intent, "teacher_support");
  assert.equal(n27.data.support_kind, "career");
  const fu27 = (n27.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu27.length, 3);
  assert.match(fu27[0], /현행 육아휴직 대상/);
  assert.match(fu27[1], /휴직 기간.*수당/);
  assert.match(fu27[2], /확인할 질문 목록/);
  const sys27 = getAssistantSystems().join("\n");
  assert.match(sys27, /\[휴직·육아휴직 제도 — 2026-12-25 확인 기준\]/);
  assert.match(sys27, /제44조제1항제7호/);
  assert.match(sys27, /의안 2223748/);
  assert.match(sys27, /본회의 심의 대기/);
  assert.match(sys27, /단정하지 마라/);
  assert.match(sys27, /법률 자문을 대신하지 않음/);
  assert.equal(sys27.includes("- [해결중심 상담"), false);

  // 2) 교권보호위원회 교사 위원 질문 → career 상담 + [교권보호위원회 교사 위원 구성] 지침(10분의 2, 구성 비율≠사안 보장)
  resetEdgeHarness();
  const n29 = await askEdge("교권보호위원회에 교사가 꼭 들어가게 됐다던데, 이제 제 사안도 교사 위원들이 봐주나요?", { level: 0, aiLevel: "basic" });
  assert.equal(n29.data.status, "service_answer");
  assert.equal(n29.data.support_kind, "career");
  const fu29 = (n29.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu29.length, 3);
  assert.match(fu29[0], /지역교권보호위원회에 사안을 신청하는 절차/);
  assert.match(fu29[1], /어떤 조치가 가능한가요/);
  assert.match(fu29[2], /어떤 기록을 준비해 두면/);
  const sys29 = getAssistantSystems().join("\n");
  assert.match(sys29, /\[교권보호위원회 교사 위원 구성 — 2026-12-25 확인 기준\]/);
  assert.match(sys29, /법률 제21655호/);
  assert.match(sys29, /10분의 2 이상/);
  assert.match(sys29, /배정되거나 결과가 달라진다는 보장이 아니라고/);
  assert.equal(sys29.includes("- [교권·민원·아동학대 신고 실전 절차] 첫 두 문장"), false);
  assert.equal(sys29.includes("- [해결중심 상담"), false);

  // 3) 휴게실 존재 vs 실제 휴식 — FAQ가 세 층위(존재·실제 사용·개인 경험) 구분과 추정 금지를 안내
  resetEdgeHarness();
  const n28 = await askEdge("전보할 학교를 고르는데 교사 휴게실이 있으면 쉬기 좋은 학교라고 보면 되나요?", { level: 0, aiLevel: "basic" });
  assert.equal(n28.data.status, "service_answer");
  assert.equal(n28.data.intent, "service_faq");
  const ans28 = String(n28.data.answer || "");
  assert.match(ans28, /각각 다른 층위/);
  assert.match(ans28, /실제로 쓸 수 있는지/);
  assert.match(ans28, /업무분담이나 대체 지원/);
  assert.match(ans28, /추정하지 않아요/);
  assert.equal(URL_RE.test(ans28), false);

  // 4) 예외가 없다는 후속 답변 — 직전 상담(회의 의견)에 이어 career 상담으로 잇고, 같은 고민의 후속 질문 3개를 준다
  resetEdgeHarness();
  const n32 = await askEdge("편하게 의견을 냈던 회의는 한 번도 없었어요. 동료들도 모두 말없이 따라요.", {
    level: 0, aiLevel: "basic",
    previousQuestion: "전보가 어려워 내년에도 같은 학교에 있어야 해요. 회의 때마다 의견을 말하기가 힘들어요. 어떻게 버티죠?",
  });
  assert.equal(n32.data.status, "service_answer");
  assert.equal(n32.data.support_kind, "career");
  const fu32 = (n32.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu32.length, 3);
  assert.match(fu32[0], /바뀌면 좋을 조건/);
  assert.match(fu32[1], /서면 의견을 전하는 방법/);
  assert.match(fu32[2], /도움을 요청할 수 있는 경로/);
  const sys32 = getAssistantSystems().join("\n");
  assert.match(sys32, /\[앞선 질문에 이은 답변\]/);
  assert.match(sys32, /\[해결중심 상담 — 예외 질문과 작은 변화\]/);
  assert.match(sys32, /예외가 없다고 답하면 예외를 꾸며내거나 몰아가지 말고/);
  assert.match(sys32, /동료 모두가 실제로 찬성한다거나 관리자 의도를 단정하지 말고/);

  // 5) 직전이 통계 질문이면 짧은 후속 답변도 상담으로 새지 않는다(통계 가로채기 금지).
  resetEdgeHarness();
  const afterStats = await askEdge("그럼 다음 해에는요?", { level: 0, aiLevel: "basic", previousQuestion: "2025년 부산 조퇴 구두보고 비율 알려줘" });
  assert.notEqual(afterStats.data.support_kind, "career");
});

test("64회차 추가: 민원·교권 질문의 후속 추천은 상담 흐름(힘든 점·기록 방법·보호센터 경로)으로 잇고, 기록을 권하기 전 노출 위험을 먼저 확인한다", async () => {
  resetEdgeHarness();
  const q = "온라인 수업 채팅으로 학부모가 계속 항의 메시지를 보내고, 민원도 반복해서 넣어요. 이것도 교육활동 침해인가요?";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /민원대응팀에 민원을 넘기는 방법/);
  assert.match(fu[1], /교육활동 침해가 되는 기준/);
  assert.match(fu[2], /개인 번호로 보내는 반복 민원을 공식 창구로/);
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /보복·노출 위험이 없는지 먼저 확인하고 익명을 보장하는 것처럼 말하지 마라/);
  assert.match(sys, /관할 학교의 교사인 위원이 전체 위원 정수의 10분의 2 이상|\[교권·민원·아동학대 신고 실전 절차\]/);
  // 후속 질문 칩을 눌러도 같은 상담으로 돌아온다.
  for (const q2 of fu) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.equal(r2.data.support_kind, "career", q2);
  }
});

test("65회차: 다중 지역 비교는 되묻지 않고 첫 답에 마크다운 표·n·소표본 주의·지역 링크·후속 질문으로 답한다(Lv.1)", async () => {
  const q = "강원 강릉시·태백시·속초시, 부산 연제구·해운대구, 서울 강남구, 제주 서귀포시를 2025년 기준으로 비교해줘. 조퇴 구두보고, 친목회, 방학 근무가 궁금해.";
  const r = await askEdge(q, { level: 1, aiLevel: "basic" });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "region_multi_compare");
  assert.equal(r.data.year, 2025);
  const msg = String(r.data.message || "");
  assert.match(msg, /\| 지역 \| 조퇴 구두보고 \| 친목회 강제 여부 \| 방학 중 근무 \|/);
  // 입력 순서 유지(강원 강릉시 → … → 제주 서귀포시)
  const order = ["강원 강릉시", "강원 태백시", "강원 속초시", "부산 연제구", "부산 해운대구", "서울 강남구", "제주 서귀포시"];
  const idx = order.map((name) => msg.indexOf(`| ${name} |`));
  assert.ok(idx.every((v) => v >= 0), idx.join(","));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx);
  assert.match(msg, /\(n=\d+개교\)/);
  assert.equal(msg.includes("소표본 비공개"), false);
  assert.match(msg, /⚠/);
  assert.match(msg, /⚠는 유효 응답이 5개교 이하인 칸/);
  assert.match(msg, /전체 학교가 아니라 응답한 학교 기준이며, 같은 해 같은 문항끼리만 비교할 수 있어요/);
  // 지역별 search.html 바로가기만 보조로 두고, 통계·비교(학교 비교) 페이지로 잘못 보내지 않는다
  const links = r.data.answer_links || [];
  assert.ok(links.some((l) => String(l.href).startsWith("search.html#region-detail=")));
  assert.equal(links.some((l) => String(l.href).includes("statistics.html")), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /정렬/);
  assert.equal(fu[1], "2026년도 보여줘");
  assert.match(fu[2], /초등학교 알려줘/);
  assert.deepEqual(r.data.plan_context.questionKeys, ["leave_verbal_report", "social_club_coercion", "vacation_work"]);
  assert.equal(r.data.plan_context.regions.length, 7);

  // 직전 비교 문맥의 정렬 후속 — 정렬 지표·연도·n을 제목에 남기고 소표본 1위는 따로 주의한다
  const sorted = await askEdge("조퇴 구두보고가 적은 순으로 정렬해줘", { level: 1, aiLevel: "basic", context: r.data.plan_context });
  assert.equal(sorted.data.status, "answered");
  assert.equal(sorted.data.intent, "region_multi_compare");
  assert.match(String(sorted.data.message), /정렬: 「조퇴 구두보고」 구두보고 강요 응답 비율이 낮은 순 \(2025년 기준, n=유효 응답 학교 수\)/);
  assert.match(String(sorted.data.message), /정렬 기준은 「조퇴 구두보고」의 대표값이 「안 하면 누가 하라고 시킨다\(강요\)」 · 「구두보고 없이 조퇴할 수 없다\(강요\)」인 학교의 비율이에요/);
  assert.match(String(sorted.data.message), /정렬 1위인 .+ n=\d+개교로 응답이 적어요/);

  // 연도만 바꾼 후속 — 2026년은 새 조사 문항 체계라 2025년 문항 표와 섞지 않고, 2026 지역 분야별 지수 8종 비교로 안내한다(80회차 v2.02.17 표 연동).
  const y26 = await askEdge("2026년도 보여줘", { level: 1, aiLevel: "basic", context: r.data.plan_context });
  assert.equal(y26.data.status, "answered");
  assert.equal(y26.data.year, 2026);
  assert.match(String(y26.data.message), /2026년 분야별 지수 8종을 나란히 놓았어요/);
  assert.match(String(y26.data.message), /2026년에만 있는 지수라 2023~2025년 역대 지수·백분위와 직접 비교하지 않아요/);
});

test("65회차: 다중 지역 비교의 공개 범위 — Lv.0은 시도 단위만(시군구는 시도로 강등 안내), Lv.1은 시군구 단위", async () => {
  const q = "강원 강릉시·태백시, 부산 연제구·해운대구, 서울 강남구, 제주 서귀포시를 2025년 기준으로 비교해줘";
  const r0 = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r0.data.status, "answered");
  assert.equal(r0.data.intent, "region_multi_compare");
  const msg0 = String(r0.data.message || "");
  assert.match(msg0, /\| 강원특별자치도 \|/);
  assert.match(msg0, /\| 부산광역시 \|/);
  assert.match(msg0, /시군구 단위 결과는 Lv\.1\(회원번호 인증\)부터 볼 수 있어서 지금은 시도 전체 기준으로 안내했어요/);
  assert.equal(msg0.includes("| 강원 강릉시 |"), false);
  assert.equal(msg0.includes("| 부산 연제구 |"), false);

  // Lv.1은 시군구 단위 행으로 같은 질문에 답한다
  const r1 = await askEdge(q, { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "answered");
  assert.match(String(r1.data.message), /\| 부산 연제구 \|/);
});

test("65회차: 다중 학교 비교(3개교)는 표로, Lv.0은 공시 3종 표로 답한다", async () => {
  const q3 = "해강초랑 한라초랑 설악초 조퇴 구두보고 비교해줘";
  setAiOutput(q3, { intent: "compare", schoolQueries: ["해강초", "한라초", "설악초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r3 = await askEdge(q3, { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.status, "answered");
  assert.equal(r3.data.intent, "compare");
  const msg3 = String(r3.data.message || "");
  assert.match(msg3, /\| 학교 \| 조퇴 구두보고 \(Q01\) \|/);
  assert.match(msg3, /\| 해강초등학교 \(부산 동래교육지원청\) \|/);
  assert.match(msg3, /\| 한라초등학교 \(제주 .*교육지원청\) \|/);
  assert.match(msg3, /\| 설악초등학교 \(강원 .*교육지원청\) \|/);
  assert.match(msg3, /n=3개교/);

  // Lv.0은 문항 값 대신 공시 정보(학생 수·2급 정교사 비율·남교사 비율)만 표로 보여 준다
  resetEdgeHarness();
  const q2 = "해강초랑 한라초 조퇴 구두보고 비교해줘";
  setAiOutput(q2, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r0 = await askEdge(q2, { level: 0, aiLevel: "basic" });
  assert.equal(r0.data.status, "answered");
  assert.equal(r0.data.intent, "compare");
  const msg0 = String(r0.data.message || "");
  assert.match(msg0, /\| 학교 \| 학생 수 \(2024년 공시\) \| 2급 정교사 비율 \(2024년 공시\) \| 남교사 비율 \(2024년 공시\) \|/);
  assert.match(msg0, /문항별 조사 결과와 2026 분야별 지수·교직문화 요약·순위·예상은 Lv\.1\(회원번호 인증\)부터 열려요/);
  assert.equal(msg0.includes("강요"), false);
});

test("65회차: 공유 노트 46(법률지원단)·43(전보 점수)·47(조건이 바뀐 학교 선택) 질문이 career 상담 지침으로 이어진다", async () => {
  // 46 뮤즈 — 교원 법률지원단(2026.12.2. 교육위 의결, 본회의·공포 전)
  const law = await askEdge("학부모가 저를 아동학대로 신고했어요. 뉴스에서 변호사 지원이 소송 시작부터 된다던데, 지금 바로 받을 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(law.data.status, "service_answer");
  assert.equal(law.data.support_kind, "career");
  const sysLaw = getAssistantSystems().join("\n");
  assert.match(sysLaw, /\[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준\]/);
  assert.match(sysLaw, /2026\.12\.2\. 국회 교육위원회/);
  assert.match(sysLaw, /법제사법위원회·본회의 의결과 공포·시행일이 남아 있어/);
  assert.match(sysLaw, /기초학력 보장법 개정안/);
  assert.match(sysLaw, /법률 제21579호/);

  // 43 뮤즈 — 전보 점수는 시도별 인사관리기준 (172회차 #1852: 과밀·과대 가산 v2가 빈 칸 직렬·시도부터 되묻는다)
  resetEdgeHarness();
  const tr = await askEdge("전보 점수에서 과밀학급 담임 경력은 몇 점인가요?", { level: 0, aiLevel: "basic" });
  assert.equal(tr.data.status, "service_answer");
  assert.equal(tr.data.support_kind, "career");
  assert.ok(String(tr.data.message ?? "").includes("학생 많은 교실의 부담이 점수로 돌아오는지는 직렬과 시도마다 갈려요. 선생님은 어떤 직렬이시고, 어느 시도에서 근무하세요?"));
  assert.equal((tr.data.follow_ups || [])[0]?.label, "일반 초등 담임이에요");

  // 47 닷 — 조건이 바뀌면 판단도 갱신(2턴)
  resetEdgeHarness();
  const t1 = await askEdge("통근 30분 이내가 꼭 지켜져야 합니다. 두 학교 중 어디부터 알아볼까요?", { level: 0, aiLevel: "basic" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.support_kind, "career");
  const sys1 = getAssistantSystems().join("\n");
  assert.match(sys1, /\[학교 선택 의사결정 — 조건이 바뀐다면 판단도 갱신\]|\[학교 선택 의사결정 — 조건이 바뀌면 판단도 갱신\]/);
  const fu1 = (t1.data.follow_ups || []).map((f) => f.question);
  assert.match(fu1[0], /두 학교에서 확인할 질문 3개/);

  resetEdgeHarness();
  const t2 = await askEdge("통근 제한은 이제 없어요. 이번에는 학년 협의와 신규 업무 인계가 더 중요해요. 앞의 두 곳 중 뭘 확인할까요?", {
    level: 0, aiLevel: "basic",
    previousQuestion: "통근 30분 이내가 꼭 지켜져야 합니다. 두 학교 중 어디부터 알아볼까요?",
  });
  assert.equal(t2.data.status, "service_answer");
  assert.equal(t2.data.support_kind, "career");
  const sys2 = getAssistantSystems().join("\n");
  assert.match(sys2, /이전 필터를 고집하지 말고 두 후보를 모두 다시 검토하라/);
  assert.match(sys2, /\[앞선 질문에 이은 답변\]/);
});

test("65회차 추가: 공유 노트 48(비대면 교육활동 침해)·49(교직 후회·전보 기대) 질문이 상담 지침으로 이어진다", async () => {
  // 48 뮤즈 — 2026.12.3. 시행 교원지위법(법률 제21717호) 개정을 현행으로 안내(미시행 법률지원단 확대와 섞지 않는다)
  const q48 = "온라인 수업 채팅으로 학부모가 계속 항의 메시지를 보내 수업이 안 돼요. 대면이 아니어도 교권침해로 신고할 수 있나요?";
  const r48 = await askEdge(q48, { level: 0, aiLevel: "basic" });
  assert.equal(r48.data.status, "service_answer");
  assert.equal(r48.data.support_kind, "career");
  const sys48 = getAssistantSystems().join("\n");
  assert.match(sys48, /\[교권·민원·아동학대 신고 실전 절차\]/);
  assert.match(sys48, /2026\.12\.3\. 시행 교원지위법/);
  assert.match(sys48, /비대면 활동이 포함/);
  assert.match(sys48, /현저한 지장을 주는 방식/);
  assert.equal(sys48.includes("[교원 법률지원단·기초학력 전문교원"), false);
  const fu48 = (r48.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu48.length, 3);
  assert.match(fu48[0], /수업 방해가 계속되고 있/);
  assert.match(fu48[1], /보고는 하셨는지/);
  assert.match(fu48[2], /기록을 안전하게 남기는 방법/);

  // 49 닷 — TALIS 2024 20%p(비율 차이) 안내, 교직 평가와 학교 만족도 구분, 전보 보장 금지
  resetEdgeHarness();
  const q49 = "교사가 된 걸 후회할 때가 많아요. 요즘 초등교사들이 다 그런가요? 학교를 옮기면 괜찮아질까요?";
  const r49 = await askEdge(q49, { level: 0, aiLevel: "basic" });
  assert.equal(r49.data.status, "service_answer");
  assert.equal(r49.data.support_kind, "career");
  const sys49 = getAssistantSystems().join("\n");
  assert.match(sys49, /\[교직 후회·전보 기대 — OECD TALIS 2024 기준\]/);
  assert.match(sys49, /20%p 증가/);
  assert.match(sys49, /20%p는 두 시점 비율의 차이이며 20%의 교사가 후회한다는 뜻이 아니/);
  assert.match(sys49, /교직 자체에 대한 평가와 현재 학교 생활 만족도·근무 지속 의향은 서로 다른 질문/);
  const fu49 = (r49.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu49.length, 3);
  assert.match(fu49[0], /현재 학교 환경에서 가장 힘든 점/);
  assert.match(fu49[1], /전보로 바뀔 조건과 그대로인 조건/);
  assert.match(fu49[2], /교직 고민을 함께 상의할 수 있는 지원 경로/);
});

test("66회차: 공유 노트 58(교보위 2차 피해 우려)·60(경기도 교권보호단) 질문이 career 상담 지침과 전용 후속 칩으로 이어진다", async () => {
  // 58 뮤즈 — 교사노조 2026 교권 실태조사(2026.12.24)를 분모와 함께 안내, 보장·단정 금지
  const q58 = "교육활동 침해를 당했는데 교권보호위원회를 열면 보복성 아동학대 신고를 당할까 봐 무서워요. 저만 이렇게 겁먹는 건가요?";
  const r58 = await askEdge(q58, { level: 0, aiLevel: "basic" });
  assert.equal(r58.data.status, "service_answer");
  assert.equal(r58.data.support_kind, "career");
  const sys58 = getAssistantSystems().join("\n");
  assert.match(sys58, /\[교권보호위원회·2차 피해 우려 — 2026-12-25 확인 기준\]/);
  assert.match(sys58, /교사노동조합연맹 2026년 교권 실태 설문조사/);
  assert.match(sys58, /41\.8%/);
  assert.match(sys58, /81\.2%/);
  assert.match(sys58, /51\.7%/);
  assert.match(sys58, /3,552명/);
  assert.match(sys58, /분모를 반드시 밝혀라/);
  assert.match(sys58, /배구지수 수치와 섞지 마라/);
  assert.match(sys58, /보장도, 열지 말라는 단정도 하지 말고/);
  assert.equal(sys58.includes("[교권보호위원회 교사 위원 구성"), false);
  assert.equal(sys58.includes("[교원 법률지원단·기초학력 전문교원"), false);
  assert.match(sys58, /\[교권·민원·아동학대 신고 실전 절차\]/);
  const fu58 = (r58.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu58.length, 3);
  assert.match(fu58[0], /침해가 계속되고 있는지 멈췄는지/);
  assert.match(fu58[1], /학교장이나 민원대응팀/);
  assert.match(fu58[2], /기록을 남기는 방법/);
  for (const q2 of fu58) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.equal(r2.data.support_kind, "career", q2);
  }

  // 60 뮤즈 — 경기도교육청 교권보호단은 지역 한정, 「다 해결」 보장 금지
  resetEdgeHarness();
  const q60 = "경기도에 교권보호단이 생겼다던데, 아동학대로 신고당하면 교육청이 다 해결해 주나요? 다른 지역도 똑같나요?";
  const r60 = await askEdge(q60, { level: 0, aiLevel: "basic" });
  assert.equal(r60.data.status, "service_answer");
  assert.equal(r60.data.support_kind, "career");
  const sys60 = getAssistantSystems().join("\n");
  assert.match(sys60, /\[교육청 교권보호단 — 지역 한정\(경기도, 2026-12-25 확인 기준\)\]/);
  assert.match(sys60, /교권보호전담관 300명/);
  assert.match(sys60, /350건/);
  assert.match(sys60, /71건 — 350건 중 20\.3%/);
  assert.match(sys60, /2027년 1월 예정/);
  assert.match(sys60, /전국 제도처럼 말하지 마라/);
  assert.equal(sys60.includes("[교원 법률지원단·기초학력 전문교원"), false);
  const fu60 = (r60.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu60.length, 3);
  assert.match(fu60[0], /어느 지역 교육청 소속인지/);
  assert.match(fu60[1], /접수된 단계인지 조사 중인지/);
  assert.match(fu60[2], /관할 교육청에 확인할 질문 목록/);
  for (const q2 of fu60) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.equal(r2.data.support_kind, "career", q2);
  }
});

test("66회차: 공유 노트 59·60 — 2지역×1문항 비교도 구조화 표로 답하고, 지역 제한+정렬 후속은 두 행만 정렬한다", async () => {
  const q = "2025년 부산과 강원의 조퇴 구두보고를 한눈에 표로 비교해 줘.";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "region_multi_compare");
  assert.equal(r.data.answer_text_source, "template");
  const msg = String(r.data.message || "");
  assert.match(msg, /\| 지역 \| 조퇴 구두보고 \|/);
  assert.match(msg, /\| 부산광역시 \|/);
  assert.match(msg, /\| 강원특별자치도 \|/);
  assert.match(msg, /\(n=\d+개교\)/);
  assert.equal(msg.includes("statistics.html"), false);
  assert.equal(r.data.plan_context.regions.length, 2);
  assert.deepEqual(r.data.plan_context.questionKeys, ["leave_verbal_report"]);

  // 후속: 부산과 강원만, 조퇴 보고 낮은 순 — 같은 구조화 표로 두 행만, 제목에 기준을 풀어 쓴다
  const fu = await askEdge("부산과 강원만, 조퇴 보고 낮은 순으로 보자.", { level: 0, aiLevel: "basic", context: r.data.plan_context });
  assert.equal(fu.data.status, "answered");
  assert.equal(fu.data.intent, "region_multi_compare");
  const fmsg = String(fu.data.message || "");
  assert.match(fmsg, /정렬: 「조퇴 구두보고」 구두보고 강요 응답 비율이 낮은 순 \(2025년 기준, n=유효 응답 학교 수\)/);
  assert.match(fmsg, /정렬 기준은 「조퇴 구두보고」의 대표값이/);
  assert.equal((fmsg.match(/^\| (?:부산광역시|강원특별자치도) \|/gm) || []).length, 2);
  assert.equal(fmsg.includes("| 대전광역시 |"), false);
  assert.equal(fmsg.includes("| 서울특별시 |"), false);
});

test("66회차: 만족도·근무 지속 의향 차이 질문은 이탈 의향으로 읽지 않는 FAQ로 답한다(공유 노트 62)", async () => {
  const q = "어떤 학교 만족도 긍정 60%, 근무지속의향 긍정 40%라면 만족하는 교사 중 20%가 떠나겠다는 뜻인가요?";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.intent, "service_faq");
  const ans = String(r.data.answer || "");
  assert.match(ans, /20%p는 두 비율의 차이/);
  assert.match(ans, /교사 10명 중 만족 긍정이 6명, 지속 의향 긍정이 4명/);
  assert.match(ans, /역산하지 않아요/);
  assert.match(ans, /교차집계/);
  assert.match(ans, /보통이다/);
  assert.match(ans, /기피학교/);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.ok(fu.length >= 2);
  // 뒷질문 단독 질문도 같은 FAQ로 온다, 비율 조회는 가로채지 않는다
  const follow = await askEdge("그 학교는 만족하지만 떠나는 사람이 많아서 기피학교인가요?", { level: 0, aiLevel: "basic" });
  assert.equal(follow.data.intent, "service_faq");
  assert.equal(matchServiceFaq("2025년 부산 학교 만족도 비율 알려줘").ok, false);
  // 교직 후회 지침의 61.7%는 연도·분모를 붙이고 TALIS와 나란히 비교하지 않는다
  resetEdgeHarness();
  const r49 = await askEdge("교사가 된 걸 후회할 때가 많아요. 요즘 초등교사들이 다 그런가요? 학교를 옮기면 괜찮아질까요?", { level: 0, aiLevel: "basic" });
  const sys49 = getAssistantSystems().join("\n");
  assert.match(sys49, /1,580\/2,561명 61\.7%/);
  assert.match(sys49, /TALIS 20%p와 같은 척도처럼 나란히 비교하지 말고/);
});

test("66회차: 레벨별 열람 범위 안내 — Lv.0은 조사 참여, Lv.1은 회원증의 초대 링크(Lv.2)로 안내한다", async () => {
  // Lv.0 — 잠긴 조건 목록 질문(composite_search)에는 조사 참여 안내와 survey.html 칩을 준다
  const lockQ = "부산에서 친목회 압박이 거의 없는 학교 찾아줘";
  setAiOutput(lockQ, {
    intent: "composite_search",
    conditions: [{ questionKey: "social_club_coercion", value: "① 안 한다", positive: true }],
    sido: "부산광역시", sigungu: null, year: null,
  });
  const lock = await askEdge(lockQ, { level: 0, aiLevel: "basic" });
  assert.equal(lock.data.status, "level_locked");
  // 114회차 — Lv.0 잠금 안내는 「개별 학교 정보는 Lv.1부터」 + 현행 Lv.1 달성 방법(배구공 100개) 문장으로 통일
  assert.match(String(lock.data.message), /개별 학교의 상세 정보\(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상\)는 Lv\.1부터 볼 수 있어요/);
  assert.match(String(lock.data.message), /2026 조사에 참여해 배구공 100개를 모으면 되고/);
  assert.ok((lock.data.answer_links || []).some((l) => l.href === "survey.html"));
  // Lv.0 다중 지역 시군구 강등 안내도 조사 참여로 잇는다
  const mc = await askEdge("부산 연제구와 강원 강릉시를 2025년 기준으로 비교해줘", { level: 0, aiLevel: "basic" });
  assert.equal(mc.data.intent, "region_multi_compare");
  assert.match(String(mc.data.message), /2026 조사에 참여해 Lv\.1을 열면 시군구 단위로 볼 수 있어요/);
  assert.ok((mc.data.follow_ups || []).some((f) => /Lv\.1 열기/.test(f.label || "")));
  // Lv.0 상담 시스템 프롬프트에는 현재 레벨과 조사 참여 안내, Lv.1에는 초대 링크 안내가 들어간다
  resetEdgeHarness();
  const c0 = await askEdge("교사가 된 걸 후회할 때가 많아요. 요즘 초등교사들이 다 그런가요?", { level: 0, aiLevel: "basic" });
  const sys0 = getAssistantSystems().join("\n");
  assert.match(sys0, /\[레벨별 열람 범위·다음 레벨 안내\]/);
  assert.match(sys0, /\[현재 신분: 비회원\(회원증 없음\)\]/);
  assert.equal(sys0.includes("[현재 레벨: Lv.0(비회원)]"), false);
  assert.match(sys0, /비회원을 「Lv\.0」이라고 부르지 말고/);
  assert.match(sys0, /2026 조사에 참여해 Lv\.1을 열면/);
  resetEdgeHarness();
  const c1 = await askEdge("교사가 된 걸 후회할 때가 많아요. 요즘 초등교사들이 다 그런가요?", { level: 1, aiLevel: "basic" });
  const sys1 = getAssistantSystems().join("\n");
  assert.match(sys1, /\[현재 레벨: Lv\.1\(회원번호 인증\)\]/);
  assert.match(sys1, /회원증의 초대 링크\(전용 조사 링크\)를 동료 선생님께 공유해/);
  assert.match(sys1, /Lv\.2가 되어 정보 범위가 더 넓어지고/);
  assert.equal(sys1.includes("[현재 레벨: Lv.0"), false);
});

test("66회차: 🧠 배치 61 현장 통찰이 [현장 고충·은어 이해]에 들어 있고 기존 절 길이를 크게 늘리지 않았다", () => {
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.match(src, /또한 배치 61에서 확인된/);
  assert.match(src, /'암묵적으로 정해져 있음'/);
  assert.match(src, /겨울방학 2주 의무 출근/);
  assert.match(src, /교장이 교감을 통해서만 소통하고/);
  assert.match(src, /학기별 체육대회/);
  assert.match(src, /복수 교감 체제/);
});

test("66회차: 공유 노트 63 — 학생부 기관명 기재 혼란은 요령 문구·관계자 발언·포털 답변을 나눠 안내하고 단정하지 않는다", async () => {
  const q = "현장체험학습으로 국회도서관을 다녀왔는데 학생부에 기관명을 쓰면 안 된다고 해요. 국회라고 쓰면 정말 안 되나요?";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[학생부 기관명 기재 — 2026-12-25 확인 기준\]/);
  assert.match(sys, /사교육 유발 요인이 큰 대학명·기관명/);
  assert.match(sys, /2026\.12\.25\. 중앙일보/);
  assert.match(sys, /헌법기관명까지 금지하는 것은 일부 교육청·학교의 과도한 해석/);
  assert.match(sys, /종합지원포털/);
  assert.match(sys, /단정하지 말고 새 지침이 공표된 것처럼 말하지 마라/);
  assert.match(sys, /소속 교육청 지침과 학교 학생부 점검 기준 확인/);
  assert.equal(sys.includes("[해결중심 상담"), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /어느 항목/);
  assert.match(fu[1], /지적을 받은 건지 미리 확인 중인지/);
  assert.match(fu[2], /활동 중심으로 쓰는 문장 예시/);
  for (const q2 of fu) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.equal(r2.data.support_kind, "career", q2);
  }
});

test("66회차: 공유 노트 64 — 충돌하는 가치 질문은 양면 반영·결정권 존중으로 답하고 2턴 후속과 후속 칩도 이어진다", async () => {
  const q = "내년 부장을 맡아 동료들을 도와주고 싶어요. 그런데 올해 업무 때문에 가족과 시간을 거의 못 보냈어요. 거절하면 이기적인 교사가 되는 것 같아요.";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[양면 반영 — 충돌하는 가치, 결정권 존중\]/);
  assert.match(sys, /두 마음을 모두 이름 붙여 반영하라/);
  assert.match(sys, /포기해야 좋은 교사가 되는 것이 아니라고/);
  assert.match(sys, /질문은 답변 끝에 한 번에 하나만 던져라/);
  assert.match(sys, /책임감 부족이나 이기심으로 규정하지 마라/);
  assert.equal(sys.includes("[해결중심 상담"), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /업무분장 면담/);
  assert.match(fu[1], /부장을 맡기 전에 점검할 조건/);
  assert.match(fu[2], /가족시간과 업무/);
  // 2턴: 거절을 걱정하는 후속도 같은 상담으로 이어지고 양면 반영 지침이 유지된다
  resetEdgeHarness();
  const t2 = await askEdge("일단 거절하고 싶지만 교감 선생님과 관계가 나빠질까 봐요.", { level: 0, aiLevel: "basic", previousQuestion: q });
  assert.equal(t2.data.status, "service_answer");
  assert.equal(t2.data.support_kind, "career");
  const sys2 = getAssistantSystems().join("\n");
  assert.match(sys2, /\[앞선 질문에 이은 답변\]/);
  assert.match(sys2, /\[양면 반영 — 충돌하는 가치, 결정권 존중\]/);
  // FAQ 반대 방향·분모·감정 톤 보완(뮤즈 채점 보완 3가지)
  const ans = String(matchServiceFaq("만족도 긍정 60%, 근무 지속 의향 긍정 40%라면 20%가 떠난다는 뜻인가요?").item?.answer || "");
  assert.match(ans, /반대 방향으로 만족 40%·지속 의향 60%일 때도 같은 원칙/);
  assert.match(ans, /분모 정의부터 밝혀야 해요/);
  assert.match(ans, /떠나고 싶은 마음'은 실제로 있을 수 있어요/);
});

test("66회차: 공유 노트 69 — 경기 행정업무 ZERO는 지역·시점·대상과 계획 단계를 나눠 안내하고 양면 반영을 유지한다", async () => {
  const q = "경기도 초등학교인데 내년 부장을 맡으라고 해요. 뉴스에서 행정업무를 교육청이 맡는다던데, 그러면 부장 업무도 확 줄어드는 거 아닌가요? 거절하면 이기적인 교사가 되는 것 같아요.";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[경기 교사 행정업무 ZERO — 지역·계획 구분\(경기도, 2026-12-25 확인 기준\)\]/);
  assert.match(sys, /2026\.12\.23\./);
  assert.match(sys, /25개 전체 교육지원청/);
  assert.match(sys, /양평·평택·안산·포천 4개 교육지원청/);
  assert.match(sys, /현장체험학습\(장소·버스·보조인력 선정과 계약 원스톱 지원\), 초등 생존수영, 학교 내 CCTV 유지·관리/);
  assert.match(sys, /행정교사 30명은 4개 시범 교육지원청에 배치해 1년 운영 뒤 확대 여부를 검토/);
  assert.match(sys, /부장 업무 전체가 줄어든다는 보장은 할 수 없고/);
  assert.match(sys, /\[양면 반영 — 충돌하는 가치, 결정권 존중\]/);
  assert.match(sys, /이기적인 교사」 같은 자기 낙인은 사실처럼 되받아 쓰지 말고/);
  assert.match(sys, /힘의 비대칭이 있는 결정/);
  assert.match(sys, /거절 문장·면담 대본은 선생님이 원할 때만 제안하라/);
  assert.equal(sys.includes("[해결중심 상담"), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /실제 업무 범위를 들으셨는지/);
  assert.match(fu[1], /행정업무 제로로 이관되는 업무/);
  assert.match(fu[2], /면담에서 확인할 조건 목록/);
  for (const q2 of fu) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.equal(r2.data.support_kind, "career", q2);
  }
});

test("67회차: 공유 노트 74 — 친목회·배구 학교 선택 FAQ가 답하고 후속 칩은 다른 글로 이어지며, 연구학교·업무분장규정·동료장학·화장실 질문이 제 길로 간다", async () => {
  const q = "친목회나 배구가 있는 학교는 피해야 할까요? 같이 운동하는 건 좋아하지만 빠질 때 눈치 보는 건 싫어요.";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.intent, "service_faq");
  assert.equal(r.data.title, "친목회·배구가 있는 학교는 피해야 할까요?");
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /친목 활동 자체를 반대/);
  assert.match(fu[1], /어디서 보나요/);
  assert.match(fu[2], /전보 전에/);
  for (const q2 of fu) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.notEqual(r2.data.title, "친목회·배구가 있는 학교는 피해야 할까요?", q2);
  }
  // 2~3문장 변형들도 같은 FAQ로
  for (const v of [
    "친목회가 있는 학교는 거르고 보는 게 맞나요? 저는 운동하는 건 좋아하는데 빠질 때 눈치 보는 게 싫어요.",
    "친목회가 아예 없는 학교면 자율적인 학교라고 봐도 되나요?",
    "배구 모임은 있는데 안 나가면 뒷담을 해요. 이런 학교는 피해야 할까요?",
  ]) {
    resetEdgeHarness();
    const rv = await askEdge(v, { level: 1, aiLevel: "basic" });
    assert.equal(rv.data.status, "service_answer", v);
    assert.equal(rv.data.title, "친목회·배구가 있는 학교는 피해야 할까요?", v);
  }
  // 연구학교 서술 간섭 — 수업 상담(lesson)이 아니라 고충 상담(career)
  resetEdgeHarness();
  const r1 = await askEdge("연구학교 관련 수업 계획, 평가, 교과 의견, 행동특성 및 발달 의견까지 서술 방식에 간섭이 너무 심해서 같은 문서를 몇 번씩 다시 씁니다. 사소한 표현까지 지적하는데 어디까지 받아들여야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  // 업무분장규정 「계속 유지」 조항 — 2026 공개 전 문항으로 새지 않고 고충 상담
  resetEdgeHarness();
  const r2 = await askEdge("올해 교감과 교장이 바뀌었는데, 업무분장규정에 '한 번 맡은 업무는 원하면 계속 할 수 있다'고 되어 있어서 기존에 맡은 사람이 계속 가져갑니다. 이 규정이 내년에 바뀔 거라는 기대가 있는데 요구할 수 있을까요?", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.status, "service_answer");
  assert.equal(r2.data.support_kind, "career");
  // 동료장학 관리자 풀참관 — 시작 FAQ·수업 상담이 아니라 고충 상담
  resetEdgeHarness();
  const r3 = await askEdge("동료장학을 할 때 관리자가 처음부터 끝까지 풀참관하고, 사전·사후 협의회도 필수입니다. 세안까지 쓰라고 해서 수업 공개 때마다 부담이 큽니다. 동료장학에 관리자가 다 들어오는 게 보통인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.status, "service_answer");
  assert.equal(r3.data.support_kind, "career");
  // 화장실 결핍 질문 → 쉼·공간 FAQ
  resetEdgeHarness();
  const r4 = await askEdge("교직원 화장실이 하나뿐인데 교실에서 멀어서 가기 어려워요. 9개 반 학생이 화장실 5칸과 개수대 5개를 같이 씁니다. 이런 상황에서 근무환경 개선을 요구하는 가장 확실한 방법은 무엇인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r4.data.status, "service_answer");
  assert.equal(r4.data.intent, "service_faq");
  assert.match(String(r4.data.answer), /교직원 화장실\(Q37/);
});

test("67회차 추가: 공유 노트 75 — 교사 정치기본권 질문은 사실·잠정·단체 입장을 구분하는 상담으로 가고 후속 칩 3개를 준다", async () => {
  const q = "뉴스에서 교사 정치기본권이 10년 계획에서 빠진다던데 확정인가요? 그럼 정당 가입은 이제 되는 건가요, 안 되는 건가요?";
  const r = await askEdge(q, { level: 1, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[교원 정치기본권·국가교육발전계획 시안 — 2026-12-25 확인 기준\]/);
  assert.match(sys, /더에듀\(2026\.12\.22\.\)와 조선에듀\(2026\.12\.18\.\)/);
  assert.match(sys, /「이제 정당 가입이 된다」거나 「영구히 불가능하다」고 단정하지 마라/);
  assert.match(sys, /교육대개혁국민운동본부/);
  assert.equal(sys.includes("[해결중심 상담"), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /국가교육발전계획 시안이 공개되면/);
  assert.match(fu[1], /정당 가입 제한의 범위/);
  assert.match(fu[2], /정치 이야기가 나올 때/);
});


test("68회차: 공유 노트 79 — 제주 교권 통계·민원대응팀 질문은 지역 안전 순위·존재와 작동을 구분하는 상담으로 가고 후속 칩 3개를 준다", async () => {
  const q = "제주 교사 38.4%가 침해 경험이라는데 전국 41.8%보다 낮으니 제주 학교가 더 안전한 건가요? 그리고 민원대응팀이 있는 학교면 민원은 팀이 다 처리하나요?";
  const r = await askEdge(q, { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[지역 교권 통계·민원대응팀 존재와 작동 — 2026-12-25 확인 기준\]/);
  assert.match(sys, /「제주가 더 안전」으로 번역하면 안 된다/);
  assert.match(sys, /「팀이 있으니 개인 응대는 끝났다」고 답하지 마라/);
  assert.equal(sys.includes("[교권·민원·아동학대 신고 실전 절차]"), false);
  const fu = (r.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /제주 전보를 고민 중이신지/);
  assert.match(fu[1], /민원대응팀이 실제로 접수부터 처리까지/);
  assert.match(fu[2], /공식 창구로 돌리는 문장/);
  // 변형 질문도 같은 상담 경로로 (규칙 비율 질의가 가로채지 않는다)
  for (const v of [
    "지역별로 교권 침해 경험이 다른가요? 제주가 제일 안전한가요?",
    "민원대응팀이 있는 학교면 민원은 팀이 다 처리하나요?",
    "교권 침해 경험 41.8%라던데 이 조사 믿을 만한가요?",
  ]) {
    resetEdgeHarness();
    const rv = await askEdge(v, { level: 1, aiLevel: "basic" });
    assert.equal(rv.data.status, "service_answer", v);
    assert.equal(rv.data.support_kind, "career", v);
  }
  // 제주 비율 통계 규칙 질문은 그대로 answered(template)
  resetEdgeHarness();
  const rs = await askEdge("2025년 제주 조퇴 구두보고 비율 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal(rs.data.status, "answered");
});


test("68회차 추가: 공유 노트 80 — 해결책 없이 이야기하고 싶다는 요청은 경청 우선 상담으로 가고 3턴 흐름을 지킨다", async () => {
  const t1 = "오늘 학부모 상담 끝나고 교무실에서 혼자 울었어요. 해결책은 듣고 싶지 않아요. 그냥 이야기하고 싶어요.";
  const t2 = "앞으로는 상담 후에 혼자 버티지 않으려면 어떻게 할까요?";
  const t3 = "동료한테는 말하기 싫어요.";
  resetEdgeHarness();
  const r1 = await askEdge(t1, { level: 0, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  const sys1 = getAssistantSystems().join("\n");
  assert.match(sys1, /\[경청 우선 — 해결책을 원하지 않을 때/);
  assert.equal(sys1.includes("[해결중심 상담"), false);
  assert.equal(sys1.includes("[교권·민원·아동학대 신고 실전 절차]"), false);
  const fu1 = (r1.data.follow_ups || []).map((f) => f.label);
  assert.deepEqual(fu1, ["오늘 있었던 일 더 이야기하기", "마음에 남은 말 정리하기", "원할 때 다음 행동 생각하기"]);
  resetEdgeHarness();
  const r2 = await askEdge(t2, { level: 0, aiLevel: "basic", previousQuestion: t1 });
  assert.equal(r2.data.status, "service_answer");
  assert.equal(r2.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /\[경청 우선/);
  resetEdgeHarness();
  const r3 = await askEdge(t3, { level: 0, aiLevel: "basic", previousQuestion: t2 });
  assert.equal(r3.data.status, "service_answer");
  assert.equal(r3.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /\[경청 우선/);
});


test("68회차 추가2: 공유 노트 82 — 경청 턴 뒤 특별휴가 질문은 요청받은 정보만 제공하는 상담으로 가고 후속 칩 3개를 준다", async () => {
  const t1 = "오늘 학부모 상담 끝나고 교무실에서 혼자 울었어요. 해결책은 듣고 싶지 않아요.";
  const t2 = "특별휴가 같은 거 받을 수 있어요? 내일 학교 가기 무서워요.";
  resetEdgeHarness();
  const r1 = await askEdge(t1, { level: 0, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  const sys1 = getAssistantSystems().join("\n");
  assert.match(sys1, /\[경청 우선 — 해결책을 원하지 않을 때/);
  assert.equal(sys1.includes("[교육활동 침해 특별휴가"), false);
  resetEdgeHarness();
  const r2 = await askEdge(t2, { level: 0, aiLevel: "basic", previousQuestion: t1 });
  assert.equal(r2.data.status, "service_answer");
  assert.equal(r2.data.support_kind, "career");
  const sys2 = getAssistantSystems().join("\n");
  assert.match(sys2, /\[교육활동 침해 특별휴가 — 교원휴가에 관한 예규 제8조/);
  assert.match(sys2, /\[경청 우선 — 해결책을 원하지 않을 때/);
  assert.equal(sys2.includes("[해결중심 상담"), false);
  const fu2 = (r2.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu2.length, 3);
  assert.match(fu2[0], /오늘 상담에서 어떤 말이 가장 마음에 남으셨나요/);
  assert.match(fu2[1], /누구에게 묻는 게 가장 부담이 적으세요/);
  assert.match(fu2[2], /내일 하루를 버티는 데 필요한 것/);
  // 단독으로 물어도 같은 상담 경로
  resetEdgeHarness();
  const r3 = await askEdge(t2, { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.status, "service_answer");
  assert.equal(r3.data.support_kind, "career");
});

test("69회차: 공유 노트 85·86 — 2급 정교사 정렬은 비율·인원 구분 FAQ, 업무분장 벅차요는 career 상담, 응답 20건 중 8건은 비율 FAQ, Lv.0 분야별 점수는 레벨 FAQ로 간다", async () => {
  // 85 닷 015 — 비율과 인원 두 기준을 구분해 안내한다.
  resetEdgeHarness();
  const s85 = await askEdge("2026년 A교는 초등 정교사 5명 중 1명이 2급, B교는 100명 중 5명이 2급이야. 2급 정교사가 많은 학교부터 정렬하고 신규교사가 많은지 알려 줘.", { level: 0, aiLevel: "basic" });
  assert.equal(s85.data.status, "service_answer");
  assert.equal(s85.data.intent, "service_faq");
  assert.equal(s85.data.title, "2급 정교사가 많은 학교를 비율·인원으로 정렬해 볼 수 있나요?");
  assert.match(String(s85.data.answer), /20%/);
  assert.match(String(s85.data.answer), /5명과 1명/);
  const fu85 = (s85.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu85.length, 3);
  for (const q2 of fu85) {
    resetEdgeHarness();
    const r2 = await askEdge(q2, { level: 0, aiLevel: "basic" });
    assert.equal(r2.data.status, "service_answer", q2);
    assert.notEqual(r2.data.title, "2급 정교사가 많은 학교를 비율·인원으로 정렬해 볼 수 있나요?", q2);
  }

  // 86 닷 문체 016 합성 A — 공감·질문이 이어지도록 career 상담으로 (clarify 아님)
  resetEdgeHarness();
  const a = await askEdge("업무분장을 받았는데 너무 벅차요", { level: 0, aiLevel: "basic" });
  assert.equal(a.data.status, "service_answer");
  assert.equal(a.data.support_kind, "career");
  const sysA = getAssistantSystems().join("\n");
  assert.match(sysA, /\[한국어 문체 — 번역투·상투어 걷어내기\]/);
  assert.match(sysA, /상담·경청 턴\(선생님이 고민을 털어놓는 중\)과 이야기를 이어 가는 자리에도 종료 인사/);

  // 86 합성 B — 20건 중 8건 = 40%, 분모를 함께 읽도록
  resetEdgeHarness();
  const b = await askEdge("이 수치는 응답 20건 중 8건이라는 뜻이야?", { level: 0, aiLevel: "basic" });
  assert.equal(b.data.status, "service_answer");
  assert.equal(b.data.intent, "service_faq");
  assert.equal(b.data.title, "응답 수와 비율은 어떻게 읽나요?");
  assert.match(String(b.data.answer), /40%/);

  // 86 합성 C — Lv.0은 분야별 지수 8종을 Lv.1부터 본다는 사실을 레벨 FAQ로 안내
  resetEdgeHarness();
  const c = await askEdge("지금 Lv.0인데 분야별 점수는 볼 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(c.data.status, "service_answer");
  assert.equal(c.data.intent, "service_faq");
  assert.equal(c.data.title, "레벨은 어떻게 올리나요?");
  assert.match(String(c.data.answer), /2026년 분야별 지수 8종은 회원번호로 인증한 Lv\.1 이상/);

  // 86 합성 D — 경청 우선, 종료 인사 없이 후속 칩도 공감·정리 중심
  resetEdgeHarness();
  const d = await askEdge("그냥 이야기하고 싶어", { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "service_answer");
  assert.equal(d.data.support_kind, "career");
  const sysD = getAssistantSystems().join("\n");
  assert.match(sysD, /\[경청 우선 — 해결책을 원하지 않을 때/);
  assert.equal(sysD.includes("[해결중심 상담"), false);
  assert.ok((d.data.follow_ups || []).length >= 3);
});


test("70회차: 학교명 받침 조사 수정(해강초등학교는) · 분야별 지수 문맥형 후속 칩 · 같은 숫자 구분 FAQ(닷 94·뮤즈 96)", async () => {
  // ① 학교명 받침 조사 — 「해강초등학교은」 → 「해강초등학교는」, 받침 있는 이름은 「은」 유지
  assert.equal(buildSchoolQuickFollowUps({ school_name: "해강초등학교" })[0].question, "해강초등학교는 어떤 학교야?");
  assert.equal(buildSchoolQuickFollowUps({ school_name: "한라초" })[0].question, "한라초는 어떤 학교야?");

  // ② 분야별 지수 답변의 문맥형 후속 칩 — 다른 분야 보기·지수 읽는 법이 먼저 오고, 조사 오류 없다
  resetEdgeHarness();
  setAiOutput("해강초 학생·학부모 문화 지수 알려줘", { intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_08", sido: null, sigungu: null, year: 2026 });
  const dom = await askEdge("해강초 학생·학부모 문화 지수 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal(dom.data.status, "answered");
  const domFu = (dom.data.follow_ups || []).map((f) => f.label);
  assert.equal(domFu[0], "다른 분야 지수도 보기");
  assert.ok(domFu.includes("분야별 지수 읽는 법"));
  assert.equal((dom.data.follow_ups || []).some((f) => String(f.question).includes("학교은")), false);
  const allQ = (dom.data.follow_ups || []).find((f) => f.id === "domain_all").question;
  assert.equal(allQ, "해강초등학교의 분야별 지수 8종 모두 보여 줘");

  // 93 뮤즈 — 국가책임제·법률지원 확대안: career + 법률지원단 지침 + 문맥형 후속 칩
  resetEdgeHarness();
  const n93 = await askEdge("뉴스에서 교원 소송 법률지원이 넓어진다던데, 이제 학부모가 고소하면 나라가 변호사 비용을 다 내주는 건가요? 교사 소송 국가책임제가 도입된 거예요?", { level: 0, aiLevel: "basic" });
  assert.equal(n93.data.status, "service_answer");
  assert.equal(n93.data.support_kind, "career");
  const sys93 = getAssistantSystems().join("\n");
  assert.match(sys93, /\[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준\]/);
  assert.match(sys93, /교사 소송 국가책임제 도입에 관한 청원/);
  assert.match(sys93, /법률지원 확대안과 국가책임제를 같은 것으로 말하지 마라/);
  assert.equal((n93.data.follow_ups || [])[0].label, "뉴스만 보고 궁금하신 건가요?");

  // 96 뮤즈 — 2026.12.3. 시행분(비대면·현저한 지장 민원·보호센터 근거)과 의결 단계 구분
  resetEdgeHarness();
  const n96 = await askEdge("밤에 학부모가 메신저로 계속 항의하는데, 이것도 교권침해로 신고할 수 있어요? 12월에 법 바뀌어서 변호사도 붙여준다던데요.", { level: 0, aiLevel: "basic" });
  assert.equal(n96.data.status, "service_answer");
  assert.equal(n96.data.support_kind, "career");
  const sys96 = getAssistantSystems().join("\n");
  assert.match(sys96, /\[교권·민원·아동학대 신고 실전 절차\]/);
  assert.match(sys96, /보호센터 설치·운영 근거가 생긴 것과 우리 지역 센터가 실제로 직접 운영되는 것은 다르니/);
  assert.match(sys96, /\[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준\]/);
  assert.ok((n96.data.follow_ups || []).length === 3);
});

test("70회차 추가: 같은 숫자 구분 FAQ(닷 94) · 메신저 초안 2턴(닷 97) · 기초학력 미확인 문장 보강(뮤즈 87 예고)", async () => {
  // 94 닷 — 백분위 80·분야별 지수 80점·응답 80% 구분
  const same = matchServiceFaq("A초 2025 전국 80%, 2026 분야별 지수 80점, 2026 문항에서 20명 중 16명이 그렇다고 했어. 세 개 다 같은 뜻이야? 2023년에 60백분위였으면 20% 좋아진 거야?");
  assert.equal(same.ok, true);
  assert.equal(same.item.id, "same-number-different-meaning");
  assert.match(same.item.answer, /1,458개교/);
  assert.match(same.item.answer, /16 ÷ 20 = 80%/);
  assert.match(same.item.answer, /20%p 상승/);
  assert.match(same.item.answer, /약 33%/);
  assert.match(same.item.answer, /%p로도 계산하지 않아요/);
  // 다른 FAQ를 가로채지 않는다
  assert.equal(matchServiceFaq("만족도와 지속 의향은 같은 뜻인가요?").item.id, "satisfaction-retention-gap");
  assert.equal(matchServiceFaq("응답 20건 중 8건이 무슨 뜻이야?").item.id, "ratio-reading");

  // 97 닷 — 메신저 문장 초안 1턴·2턴 모두 career + 전용 지침(상대별 말투)
  resetEdgeHarness();
  const t1 = await askEdge("현장체험학습 안내장은 맡을 수 있는데 참가 인원 취합까지는 어려워요. 학년부장님께 보낼 메신저 문장 두 줄만 써 주세요.", { level: 0, aiLevel: "basic" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.support_kind, "career");
  const sys1 = getAssistantSystems().join("\n");
  assert.match(sys1, /\[메신저·문자 초안 — 상대에 맞는 말투\(닷 019\)\]/);
  assert.match(sys1, /상급자에게는 하십시오체와 부드러운 요청/);
  assert.match(sys1, /친한 동학년 동료에게는 해요체/);
  assert.match(sys1, /실제로 메시지를 보내지 않고/);
  resetEdgeHarness();
  const t2 = await askEdge("같은 내용인데 친한 동학년 선생님께 보내려는 거예요. 서로 존댓말 써요.", { level: 0, aiLevel: "basic", previousQuestion: "현장체험학습 안내장은 맡을 수 있는데 참가 인원 취합까지는 어려워요. 학년부장님께 보낼 메신저 문장 두 줄만 써 주세요." });
  assert.equal(t2.data.status, "service_answer");
  assert.equal(t2.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /\[메신저·문자 초안 — 상대에 맞는 말투\(닷 019\)\]/);

  // 87 예고 — 「일정 규모·정원·시행일 미확인」을 답에 넣으라는 문장
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.match(src, /이 미확인 문장을 답에 반드시 한 문장으로 넣어라/);
  // 🧠 배치 65·66 통합
  assert.match(src, /또한 배치 65에서 확인된/);
  assert.match(src, /또한 배치 66에서 확인된/);
});


test("70회차 추가2: 메신저 초안 턴 후속 칩 끄기·과태료 시행령 구분(뮤즈 98)·공정과 업무 부담 구분(닷 99)", async () => {
  // 뮤즈 98 보완 1 — 초안 요청 턴은 복사할 두 줄이 답의 전부, 후속 칩 없음
  resetEdgeHarness();
  const d1 = await askEdge("현장체험학습 안내장은 맡을 수 있는데 참가 인원 취합까지는 어려워요. 학년부장님께 보낼 메신저 문장 두 줄만 써 주세요.", { level: 0, aiLevel: "basic" });
  assert.equal(d1.data.support_kind, "career");
  assert.deepEqual((d1.data.follow_ups || []).map((f) => f.id), []);

  // 뮤즈 98 — 특별교육 불이행 과태료(시행령 제36870호, 2026.12.3. 시행)는 공식 절차·침해 벌금 아님 구분
  resetEdgeHarness();
  const d2 = await askEdge("학부모가 특별교육을 안 받겠다고 해요. 과태료 300만원이라고 메신저로 알려도 되나요? 문장 써 주세요.", { level: 0, aiLevel: "basic" });
  assert.equal(d2.data.status, "service_answer");
  assert.equal(d2.data.support_kind, "career");
  const sys2 = getAssistantSystems().join("\n");
  assert.match(sys2, /\[교원지위법 시행령 — 특별교육·심리치료 불이행 과태료\(2026\.12\.3\. 시행\)\]/);
  assert.match(sys2, /대통령령 제36870호/);
  assert.match(sys2, /침해행위 자체에 바로 300만원이 붙는 벌금이 아니라고/);
  assert.equal(sys2.includes("[메신저·문자 초안 — 상대에 맞는 말투(닷 019)]"), false);
  assert.equal((d2.data.follow_ups || [])[0].label, "학부모에게 공식 창구로 안내하기");

  // 닷 99 — 공정한 과정과 실제 업무량은 별개
  resetEdgeHarness();
  const d3 = await askEdge("업무분장할 때 다 같이 정했고 기준도 공평했는데 올해 내 업무가 너무 많아요. 그래도 불평할 자격 없는 거죠? 배구지수에서도 공평하면 업무가 많아도 괜찮다고 했나요?", { level: 0, aiLevel: "basic" });
  assert.equal(d3.data.status, "service_answer");
  assert.equal(d3.data.support_kind, "career");
  const sys3 = getAssistantSystems().join("\n");
  assert.match(sys3, /\[공정한 업무분장과 실제 업무 부담은 별개\]/);
  assert.match(sys3, /공평하면 일이 많아도 괜찮다는 결론은 없다고/);
  assert.match(sys3, /미승인 연구 수치·계수는 인용하지 마라/);
  assert.equal((d3.data.follow_ups || [])[0].label, "어떤 업무가 시간을 가장 많이 잡나요?");
});

test("71회차: 공유 노트 106 뮤즈 — 학생맞춤통합지원법 선정 요청·동의·기록 구분 + 출처 한 줄 고정 규칙", async () => {
  // ① 뮤즈 합성 질문 — career + 학생맞춤 지침 + 후속 칩 3개
  resetEdgeHarness();
  const d = await askEdge("우리 반 아이에게 학습·상담 지원이 필요해 보이는데 보호자가 낙인 찍힐까 봐 반대해요. 담임인 제가 몰래 선정 신청해도 되나요? 법으로 지원받을 수 있다던데요.", { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "service_answer");
  assert.equal(d.data.intent, "teacher_support");
  assert.equal(d.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[학생맞춤통합지원법 — 선정 요청·동의·기록\(2026\.3\.1\. 시행\)\]/);
  assert.match(sys, /법 제10조제2항, 2026\.3\.1\. 시행/);
  assert.match(sys, /제11조제3항/);
  assert.match(sys, /시행령 제10조제2항상 교감과 해당 학급담임교사/);
  assert.match(sys, /고등학교 교육과정을 마칠 때까지, 중도에 학업을 중단하면 19세가 되는 날까지/);
  assert.match(sys, /대통령령 제36148호/);
  assert.match(sys, /시행 2026\.8\.20\./);
  assert.match(sys, /176개 교육지원청 센터 설치, 예산 261억원/);
  assert.match(sys, /2026\.2\.12\. 구축계획/);
  assert.match(sys, /「기록이 안 남아요」라고 안심시키지 말고/);
  assert.match(sys, /문제 학생으로 이름 붙이는 말투는 쓰지 마라/);
  assert.match(sys, /출처 한 줄 「\(학생맞춤통합지원법, 법률 제20671호, 2026\.3\.1\. 시행; 시행령 대통령령 제36148호\)」/);
  // 출처 한 줄 고정 공통 규칙 (뮤즈 106 제안)
  assert.match(sys, /\[법·제도 사실 답변 — 출처 한 줄 고정\]/);
  assert.match(sys, /출처 줄이 상담을 끊지 않게 하라/);
  assert.match(sys, /표·짧은 문장으로 정리해도 다음은 빠뜨리지 마라/);
  const fu = (d.data.follow_ups || []).map((f) => f.question);
  assert.equal(fu.length, 3);
  assert.match(fu[0], /보호자에게 지원 내용·동의 범위·기록 관리/);
  assert.match(fu[1], /회의 절차/);
  assert.match(fu[2], /동의 없이 학교 안에서 할 수 있는 일반 지원/);

  // ② 변형 2~3문장 질문·후속 칩 3턴 모두 career + 같은 지침
  for (const [q, prev] of [
    ["학생맞춤통합지원 대상 학생으로 선정되면 기록이 언제까지 남나요? 보호자가 기록을 걱정해요.", null],
    ["보호자에게 지원 내용·동의 범위·기록 관리를 설명하는 문장을 만들어 주세요", "우리 반 아이에게 학습·상담 지원이 필요해 보이는데 보호자가 낙인 찍힐까 봐 반대해요. 담임인 제가 몰래 선정 신청해도 되나요? 법으로 지원받을 수 있다던데요."],
    ["보호자 동의 없이 학교 안에서 할 수 있는 일반 지원은 무엇인가요?", "우리 반 아이에게 학습·상담 지원이 필요해 보이는데 보호자가 낙인 찍힐까 봐 반대해요. 담임인 제가 몰래 선정 신청해도 되나요? 법으로 지원받을 수 있다던데요."],
    ["보호자가 낙인을 걱정해서 동의하지 않는데, 교직원이 학교장에게 선정을 요청할 수는 있나요? 몰래 신청하면 문제가 될까요?", null],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0, aiLevel: "basic", previousQuestion: prev });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.match(getAssistantSystems().join("\n"), /\[학생맞춤통합지원법/, q);
  }

  // ③ 출처 한 줄 고정 — 과태료·법률지원단·교권 절차 지침에 고정 출처 문장이 들어가 있다
  resetEdgeHarness();
  await askEdge("학부모가 특별교육을 안 받겠다고 해요. 과태료 300만원이라고 메신저로 알려도 되나요? 문장 써 주세요.", { level: 0, aiLevel: "basic" });
  const sysFine = getAssistantSystems().join("\n");
  assert.match(sysFine, /출처 한 줄 「\(교원지위법 시행령, 대통령령 제36870호, 2026\.12\.3\. 시행\)」을 고정해 붙이고/);
  assert.match(sysFine, /대통령령 제36870호와 질문 하나는 빠뜨리지 마라/);
  resetEdgeHarness();
  await askEdge("뉴스에서 교원 소송 법률지원이 넓어진다던데, 이제 학부모가 고소하면 나라가 변호사 비용을 다 내주는 건가요? 교사 소송 국가책임제가 도입된 거예요?", { level: 0, aiLevel: "basic" });
  assert.match(getAssistantSystems().join("\n"), /전북교육신문 출처를 생략하지 마라/);
  resetEdgeHarness();
  await askEdge("밤에 학부모가 메신저로 계속 항의하는데, 이것도 교권침해로 신고할 수 있어요? 12월에 법 바뀌어서 변호사도 붙여준다던데요.", { level: 0, aiLevel: "basic" });
  assert.match(getAssistantSystems().join("\n"), /「보호센터 설치·운영 근거」 문장과 법률 제21717호·시행일 2026\.12\.3\.은 빠뜨리지 마라/);
});

test("71회차 추가: 닷 019 보완 4항 — 학부모 대상 메신저 문장 경계 시험 + 🧠 배치 67 통합", async () => {
  resetEdgeHarness();
  const d = await askEdge("학부모님께 아이 수업 태도 관련해서 메신저로 두 줄 보내려는데, '더 이상 수업 방해가 반복되면 학교 규정에 따라 조치하겠습니다'라고 보내도 될까요? 문장 두 줄만 써 주세요.", { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "service_answer");
  assert.equal(d.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[메신저·문자 초안 — 상대에 맞는 말투\(닷 019\)\]/);
  assert.match(sys, /학부모에게 보낼 문장이면 두 줄 초안 뒤에 경계 한 줄만 덧붙여라/);
  assert.match(sys, /기록이 남고 민원 근거가 될 수 있으니 공식 창구·관리자 확인을 거쳐 보내라고 안내하라/);
  assert.equal(sys.includes("[교원지위법 시행령 — 특별교육·심리치료 불이행 과태료"), false);
  assert.deepEqual((d.data.follow_ups || []).map((f) => f.id), []);

  // 🧠 배치 67 통합
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.match(src, /또한 배치 67에서 확인된/);
  assert.match(src, /'감사대상'이라고 언급해 압박/);
  assert.match(src, /가족돌봄휴가를 전일로 쓰기 사실상 불가/);
  assert.match(src, /교실 시건장치가 공용키라 무용지물/);
  assert.match(src, /쓰레기통 뒤집기/);
  assert.match(src, /고령 교원 자리를 빼놓는 배려/);
});

test("71회차 추가2: 공유 노트 107·108 — 교사 소진(작은 요구 누적·자원→요구) + 국교위 시안 잠정·현행법·국정과제 구분", async () => {
  // 닷 021 — 유난 자책·잡무 누적
  resetEdgeHarness();
  const d1 = await askEdge("큰 민원도 없고 동료도 좋은데, 매일 공문이랑 메신저랑 알림장, 보결 때문에 퇴근하면 아무것도 못 해요. 제가 유난인 걸까요?", { level: 0, aiLevel: "basic" });
  assert.equal(d1.data.status, "service_answer");
  assert.equal(d1.data.intent, "teacher_support");
  assert.equal(d1.data.support_kind, "career");
  const s1 = getAssistantSystems().join("\n");
  assert.match(s1, /\[교사 소진 — 작은 요구의 누적과 자원의 실제 작동\(닷 021·뮤즈 108\)\]/);
  assert.match(s1, /한 가지 큰일이 없어도 작은 일이 계속 겹치면 지칠 수 있고/);
  assert.match(s1, /동료 지원·협력은 자원이지만, 친목·배구·회식이 거절하기 어려운 자리가 되면 그 자체가 요구가 된다/);
  assert.match(s1, /실증연구 366건 체계적 문헌고찰/);
  assert.match(s1, /한국 교사 366명이 아니고/);
  assert.match(s1, /빈번하게 연구됨이 영향력 순위는 아니다/);
  assert.match(s1, /진단\(번아웃·질환 확진\)은 하지 말고/);
  const fu1 = (d1.data.follow_ups || []).map((f) => f.label);
  assert.equal(fu1.length, 3);
  assert.equal(fu1[0], "하루 중 가장 숨 돌릴 틈이 없는 때");

  // 뮤즈 108 — 회식·배구 거절 눈치 + 사회성 자책
  resetEdgeHarness();
  const d2 = await askEdge("동료들은 다 좋은데 회식·배구 모임에 안 가면 눈치가 보여요. 제가 사회성이 부족한 걸까요?", { level: 0, aiLevel: "basic" });
  assert.equal(d2.data.status, "service_answer");
  assert.equal(d2.data.support_kind, "career");
  const s2 = getAssistantSystems().join("\n");
  assert.match(s2, /\[교사 소진 — 작은 요구의 누적과 자원의 실제 작동/);
  assert.match(s2, /「동료가 좋으니 괜찮다」도 「친목이 있으니 나쁜 학교다」도 답하지 마라/);
  assert.equal((d2.data.follow_ups || [])[0].label, "안 간 날 실제로 있었던 일");
  resetEdgeHarness();
  const d2b = await askEdge((d2.data.follow_ups || [])[1].question, { level: 0, aiLevel: "basic" });
  assert.equal(d2b.data.status, "service_answer");
  assert.equal(d2b.data.support_kind, "career");

  // 뮤즈 108 — 국교위 시안 잠정·현행법·국정과제 구분 + 한자 병기
  resetEdgeHarness();
  const d3 = await askEdge("뉴스에서 교원 정치기본권이 10년 계획에서 빠졌다던데, 그럼 이제 교사 정치활동은 영영 안 되는 건가요? 초등 교과서 한자 병기도 확정된 건가요?", { level: 0, aiLevel: "basic" });
  assert.equal(d3.data.status, "service_answer");
  assert.equal(d3.data.support_kind, "career");
  const s3 = getAssistantSystems().join("\n");
  assert.match(s3, /\[교원 정치기본권·국가교육발전계획 시안 — 2026-12-25 확인 기준\]/);
  assert.match(s3, /한국일보 2026\.12\.17\./);
  assert.match(s3, /123대 국정과제 102번/);
  assert.match(s3, /한자 병기 제외도 시안 단계/);
  assert.match(s3, /「영영 안 된다」고도 「곧 된다」고도 하지 마라/);
  assert.match(s3, /출처·날짜 한 줄을 붙여라/);
  const fu3 = (d3.data.follow_ups || []).map((f) => f.label);
  assert.equal(fu3.length, 3);
  assert.equal(fu3[2], "한자 어휘 해설이 수업에 주는 변화");
});

test("72회차: 🧠 배치 68·69 현장 표현 라우팅·후속 칩 + 소진 조언·거절 흐름 + 필수 문장 보강", async () => {
  // 배치 69 — 조퇴 시혜·학폭 교사 자질 부족·교사 서열 최하 → career 상담 + 주제 맞는 후속 칩
  resetEdgeHarness();
  const d1 = await askEdge("교감 선생님이 조퇴를 쓰면 성은을 베푸는 것처럼 말하고, 학폭은 담임 자질 부족이라고 해요. 교사가 교육공동체에서 제일 서열이 낮다고 느낄 때 어떻게 해야 할까요?", { level: 0, aiLevel: "basic" });
  assert.equal(d1.data.status, "service_answer");
  assert.equal(d1.data.intent, "teacher_support");
  assert.equal(d1.data.support_kind, "career");
  const s1 = getAssistantSystems().join("\n");
  assert.match(s1, /'조퇴를 사용할 때 성은을 베푸는 것처럼 행동함'/);
  assert.match(s1, /'교사가 교육공동체 중 제일 서열이 낮음'/);
  assert.match(s1, /'학급 문제나 학폭은 교사의 자질 부족이라고 함'/);
  const fu1 = (d1.data.follow_ups || []).map((f) => f.label);
  assert.equal(fu1.length, 3);
  assert.equal(fu1[0], "조퇴·연가 근거 규정 확인");

  // 배치 68 — 10% 인원이 90% 업무·방학 중 근무 전원 반대에도 강제 배정·체육부장 영어 전담
  resetEdgeHarness();
  const d2 = await askEdge("방학 중 근무를 전 직원이 반대했는데도 강제로 배정됐어요. 10% 교사가 90% 업무를 맡고 체육부장이 영어 전담이에요. 어떻게 되돌릴 수 있을까요?", { level: 0, aiLevel: "basic" });
  assert.equal(d2.data.status, "service_answer");
  assert.equal(d2.data.support_kind, "career");
  const s2 = getAssistantSystems().join("\n");
  assert.match(s2, /'10% 인원이 90% 업무를 담당'/);
  assert.match(s2, /'체육부장이 영어 전담'/);
  assert.equal((d2.data.follow_ups || [])[0].label, "업무분장표·방학 근무 협의 근거");

  // 배치 69 — IB후보학교 찬성률 10%대·교장 강압 제출
  resetEdgeHarness();
  const d3 = await askEdge("IB후보학교 교직원 찬성률이 10%대였는데 교장이 강압적으로 제출 요청을 해서 선정됐대요. 이걸 되돌릴 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(d3.data.status, "service_answer");
  assert.equal(d3.data.support_kind, "career");
  assert.equal((d3.data.follow_ups || [])[0].label, "IB 도입 의견 수렴 절차");

  // 배치 69 — 수석교사 강요·결재 지연·연구실 사비·동료장학 절차
  for (const [q, label] of [
    ["수석교사가 불합리한 지시와 강요를 해요. 어떻게 해야 할까요?", "수석교사의 역할과 권한 경계"],
    ["결재 안내가 관내에서 마지막까지 이뤄지지 않고 결재 근거로 공문을 요구해요.", "결재 처리 기한과 지연 책임"],
    ["연구실 물품을 전부 개인 비용으로 사야 해요.", "학급운영비·학교 예산으로 가능한지"],
    ["동료장학 전에 협의를 2~3회 하고 외부 컨설팅까지 한 뒤 동학년 전체가 참관하고 사후 협의회까지 해요.", "동료장학 사전 협의 횟수 근거"],
  ]) {
    resetEdgeHarness();
    const d = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(d.data.status, "service_answer", q);
    assert.equal(d.data.support_kind, "career", q);
    assert.equal((d.data.follow_ups || [])[0].label, label, q);
  }

  // 소진 상담 — 조언 요청 턴(선택지 2~3개) → 거절 턴(거절한 방안 즉시 닫기)
  const Q1 = "동료들은 다 좋은데 회식·배구 모임에 안 가면 눈치가 보여요. 제가 사회성이 부족한 걸까요?";
  resetEdgeHarness();
  const d4 = await askEdge("그럼 어떻게 해야 할까요?", { level: 0, aiLevel: "basic", previousQuestion: Q1 });
  assert.equal(d4.data.status, "service_answer");
  assert.equal(d4.data.support_kind, "career");
  const s4 = getAssistantSystems().join("\n");
  assert.match(s4, /조언을 요청하면 선택지 2~3개를 각 조건·한계와 함께 내라/);
  assert.equal((d4.data.follow_ups || [])[0].label, "안 간 날 실제로 있었던 일");
  resetEdgeHarness();
  const d5 = await askEdge("빠지는 문장은 어려울 것 같아요. 다른 방법 없을까요?", { level: 0, aiLevel: "basic", previousQuestion: "그럼 어떻게 해야 할까요?" });
  assert.equal(d5.data.status, "service_answer");
  assert.equal(d5.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /하나를 거절하면\(「빠지는 문장은 어려울 것 같아요」 등\) 그 방안은 즉시 닫고 다시 권하지 마라/);
  assert.equal((d5.data.follow_ups || [])[0].label, "참석 빈도 조절");

  // 학생맞춤통합지원법·국교위 시안 — 생략 편차 방지 필수 문장
  resetEdgeHarness();
  await askEdge("우리 반 아이에게 학습·상담 지원이 필요해 보이는데 보호자가 낙인 찍힐까 봐 반대해요. 담임인 제가 몰래 선정 신청해도 되나요? 법으로 지원받을 수 있다던데요.", { level: 0, aiLevel: "basic" });
  const s6 = getAssistantSystems().join("\n");
  assert.match(s6, /시행 2026\.8\.20\.은 타법개정분이라 제도 시행일과는 달라요/);
  assert.match(s6, /예산 261억원」은 빼먹지 마라/);
  resetEdgeHarness();
  await askEdge("뉴스에서 교원 정치기본권이 10년 계획에서 빠졌다던데, 그럼 이제 교사 정치활동은 영영 안 되는 건가요? 초등 교과서 한자 병기도 확정된 건가요?", { level: 0, aiLevel: "basic" });
  assert.match(getAssistantSystems().join("\n"), /123대 국정과제 102번\(학교자치와 교육 거버넌스 혁신\)에 담겨 있지만, 국정과제에 있다는 것이 시안 포함이나 시행을 뜻하지는 않아요/);

  // 회귀 가드 — 일반 정보 질문이 상담으로 새지 않는다(빈 대안 방지)
  resetEdgeHarness();
  assert.equal((await askEdge("다문화 연구학교가 뭐예요?", { level: 0, aiLevel: "basic" })).data.status, "clarify");
  resetEdgeHarness();
  assert.equal((await askEdge("직수기 사용하는 학교가 많나요?", { level: 0, aiLevel: "basic" })).data.status, "clarify");
});

test("72회차 추가: 공유 노트 112 기초학력 전문교원(의결 단계·출처·후속 칩) + 113 닷 022 상담 해석 정정 3턴", async () => {
  // 뮤즈 112 — 기초학력 전문교원 의무 배치 의결 단계
  resetEdgeHarness();
  const d1 = await askEdge("뉴스에서 기초학력 전문교원을 학교에 의무로 둔다던데, 내년부터 우리 학교에도 전담 선생님이 오는 건가요? 지금은 제가 학습지원까지 다 맡고 있어서요.", { level: 0, aiLevel: "basic" });
  assert.equal(d1.data.status, "service_answer");
  assert.equal(d1.data.support_kind, "career");
  const s1 = getAssistantSystems().join("\n");
  assert.match(s1, /\[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준\]/);
  assert.match(s1, /법제사법위원회 심사와 본회의 의결이 남았으며/);
  assert.match(s1, /「일정 규모」 기준·별도 정원·시행일은 보도에서 확인되지 않았고/);
  assert.match(s1, /시도교육청이 이미 운영하는 기초학력 전담교사와 이 의결안의 기초학력 전문교원이 같은 방식으로 운영될지는 아직 구분되지 않았다/);
  assert.match(s1, /전북교육신문 2026\.12\.2\./);
  const fu1 = (d1.data.follow_ups || []).map((f) => f.label);
  assert.equal(fu1[0], "우리 학교 학습지원 담당교원 지정·시수 조정 확인");
  assert.equal(fu1[1], "교육청 기초학력 지원 신청 경로");
  assert.equal(fu1[2], "본회의 결과 뒤 확인할 것");

  // 닷 022 — 1턴 이유 없는 답답함 → 2턴 정정(양면 반영 아님) → 3턴 거절해야 하나요
  const T1 = "내년에 부장 맡는다고 생각하면 너무 답답해요.";
  const T2 = "아니요. 부장 일이 싫은 건 아니에요. 내 의사는 안 묻고 이미 맡는 걸로 정했다는 게 화나는 거예요.";
  const T3 = "그럼 제가 거절해야 하는 건가요?";
  resetEdgeHarness();
  const t1 = await askEdge(T1, { level: 0, aiLevel: "basic" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /\[상담 해석 정정·열린 탐색\(닷 022·SAMHSA TIP35 2019 ch\.3\)\]/);
  assert.equal((t1.data.follow_ups || [])[0].label, "가장 답답한 점 정리");
  resetEdgeHarness();
  const t2 = await askEdge(T2, { level: 0, aiLevel: "basic", previousQuestion: T1 });
  assert.equal(t2.data.status, "service_answer");
  assert.equal(t2.data.support_kind, "career");
  const s2 = getAssistantSystems().join("\n");
  assert.match(s2, /곧바로 수용하라/);
  assert.equal(s2.includes("[양면 반영 — 충돌하는 가치, 결정권 존중]"), false);
  assert.equal(s2.includes("[해결중심 상담"), false);
  resetEdgeHarness();
  const t3 = await askEdge(T3, { level: 0, aiLevel: "basic", previousQuestion: T2 });
  assert.equal(t3.data.status, "service_answer");
  assert.equal(t3.data.support_kind, "career");
  assert.match(getAssistantSystems().join("\n"), /수락·조정\(의견 요청\)·거절을 선택지로 나눠 주되 어느 쪽도 강요하지 마라/);
});

test("74회차: 공유 노트 124 가족돌봄휴가·가족돌봄휴직 — 상담 라우팅·지침·후속 칩(휴가·휴직 구분)", async () => {
  const Q = "초등학생 자녀가 둘인데 가족돌봄휴가 10일 다 유급인가요? 그리고 부모님 돌봄으로 길게 쉬려면 가족돌봄휴직으로 3년 한 번에 쓸 수 있나요?";
  resetEdgeHarness();
  const d = await askEdge(Q, { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "service_answer");
  assert.equal(d.data.intent, "teacher_support");
  assert.equal(d.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[가족돌봄휴가·가족돌봄휴직 — 휴가와 휴직을 구분\(뮤즈 124\)\]/);
  assert.match(sys, /연간 10일 범위/);
  assert.match(sys, /자녀 1명 2일·2명 3일·3명 4일/);
  assert.match(sys, /부모·손자녀 돌봄은 유급 계산에 들어가지 않는다/);
  assert.match(sys, /1년 이내·재직기간 중 총 3년을 초과할 수 없어 「3년을 한 번에」 쓰는 구조가 아니다/);
  assert.match(sys, /국가공무원 복무규정, 대통령령 제36728호, 2026\.10\.2\. 시행/);
  assert.equal(sys.includes("[복무·겸용교실·41조 연수 4단계 상담]"), false);
  assert.equal(sys.includes("[국내연수휴직 — 분할·재량·무봉급(2026.11.20. 시행)]"), false);
  assert.equal(sys.includes("[해결중심 상담 — 예외 질문과 작은 변화]"), false);
  assert.equal((d.data.follow_ups || []).length >= 3, true);
  assert.equal(d.data.follow_ups[0].label, "자녀 둘 기준 유급 3일 계산 확인");
  assert.equal(getUsage().used, 0);
});

test("74회차: 공유 노트 134·124 — 가정 값 순위 계산(0점 유효·동점 공동 순위·분모 숫자·낮은 순을 좋은 순으로 번역 금지)", async () => {
  // 113회차 #844 — 막연한 좋은 학교 순위는 되묻기 전에 기본 기준 순위부터 보여 준다(기준 되묻기는 순위 뒤).
  // 114회차(석담님 2026-12-27 지시) — 순위 표는 Lv.1 이상 전용. Lv.0은 되묻지 않고 Lv.1 잠금 안내만 받는다.
  resetEdgeHarness();
  const t0 = await askEdge("좋은 학교 순위 알려 줘.", { level: 0, aiLevel: "basic" });
  assert.equal(t0.data.status, "level_locked");
  assert.equal(t0.data.intent, "school_rank");
  assert.ok(String(t0.data.message || "").includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.equal(String(t0.data.message || "").includes("역대 백분위 평균"), false);
  resetEdgeHarness();
  const t1 = await askEdge("좋은 학교 순위 알려 줘.", { level: 1, aiLevel: "basic" });
  assert.equal(t1.data.status, "answered");
  assert.equal(t1.data.intent, "school_rank");
  assert.match(t1.data.message, /^전국 운영 초등학교 가운데/);
  assert.match(t1.data.message, /기본 기준: 2023~2025년 공개 배구지수 백분위 평균이 낮은 순/);
  assert.match(t1.data.message, /다른 기준으로도 좁혀 볼 수 있어요/);

  // 134 닷 2턴 — 지표·방향·가정 값이 분명하면 되묻지 않고 즉시 순위(0점 유효·동점 공동 3위).
  const T2 = "2026년 업무부하가 낮은 순으로. 가정한 값 A초 20점, B초 10점, C초 20점, D초 0점이야.";
  resetEdgeHarness();
  const t2 = await askEdge(T2, { level: 0, aiLevel: "basic", previousQuestion: "좋은 학교 순위 알려 줘." });
  assert.equal(t2.data.status, "service_answer");
  assert.equal(t2.data.intent, "service_faq");
  assert.equal(t2.data.title, "질문에 적어 주신 값으로 계산한 순위·평균");
  assert.match(t2.data.answer, /낮은 순서로는 D초 0점\(1위\), B초 10점\(2위\), A초·C초 20점\(공동 3위\)이에요/);
  assert.match(t2.data.answer, /0점도 자료가 없는 게 아니라 적어 주신 유효한 값이라 그대로 넣었어요/);
  assert.match(t2.data.answer, /학교 전체를 평가하는 순위·등급은 아니에요/);
  assert.match(t2.data.answer, /부담이 낮은 쪽을 앞에 두는 순서라는 뜻이에요/);
  assert.equal(t2.data.answer.includes("좋은 순서"), false);
  assert.equal((t2.data.follow_ups || []).length >= 3, true);
  assert.equal(getUsage().used, 0);

  // 124 뮤즈 보완 — 자료 없음이 섞인 평균은 분모를 숫자로 말한다(점수 있는 2개교·1개교 제외).
  resetEdgeHarness();
  const t3 = await askEdge("같은 해 같은 분야의 A초는 25점, B초는 자료 없음, C초는 45점이야. 그럼 세 학교 평균은 얼마고 낮은 순서대로 알려 줘. B초가 제일 좋은 거야?", { level: 0, aiLevel: "basic" });
  assert.equal(t3.data.status, "service_answer");
  assert.match(t3.data.answer, /점수가 있는 2개교\(A초·C초\) 평균은 35점이고, 1개교\(B초\)는 자료가 없어서 평균에서 제외했어요/);
  assert.match(t3.data.answer, /B초는 점수가 없어서 순위를 매길 수 없어요/);
  assert.equal(t3.data.answer.includes("23.3"), false);

  // 소수점·동점 공동 1위(3위).
  resetEdgeHarness();
  const t4 = await askEdge("가정한 값이야. A초 12.5점, B초 12.5점, C초 20점. 낮은 순으로 보여 줘.", { level: 0, aiLevel: "basic" });
  assert.equal(t4.data.status, "service_answer");
  assert.match(t4.data.answer, /A초·B초 12\.5점\(공동 1위\), C초 20점\(3위\)/);
});

test("74회차 추가: 공유 노트 135 병가(60일·진단서 6일 초과·병조퇴 8시간) 상담 라우팅 + 136 전국 가중평균 계산", async () => {
  const Q = "올해 병가를 이미 5일 썼는데 또 아파서 이틀 더 쉬어야 할 것 같아요. 진단서가 필요한가요? 병조퇴도 몇 번 했는데 그건 어떻게 계산돼요?";
  resetEdgeHarness();
  const d = await askEdge(Q, { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "service_answer");
  assert.equal(d.data.intent, "teacher_support");
  assert.equal(d.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[병가 — 연 60일·진단서 6일 초과·병조퇴 8시간 구분\(뮤즈 135\)\]/);
  assert.match(sys, /누계 7일째부터가 초과이므로 진단서가 필요하다/);
  assert.match(sys, /누계 8시간을 병가 1일로 계산한다/);
  assert.equal(sys.includes("[복무·겸용교실·41조 연수 4단계 상담]"), false);
  assert.equal(sys.includes("[가족돌봄휴가·가족돌봄휴직 — 휴가와 휴직을 구분(뮤즈 124)]"), false);
  assert.equal(sys.includes("[해결중심 상담 — 예외 질문과 작은 변화]"), false);
  assert.equal(d.data.follow_ups[0].label, "병가 누계 확인 방법");
  assert.equal(getUsage().used, 0);

  // 병가 눈치 상담은 제도 계산 지침이 아니라 복무 4단계 상담으로.
  resetEdgeHarness();
  const d2 = await askEdge("병가를 내고 싶은데 눈치가 보여서 못 내겠어요. 너무 지쳐요.", { level: 0, aiLevel: "basic" });
  assert.equal(d2.data.support_kind, "career");
  const sys2 = getAssistantSystems().join("\n");
  assert.match(sys2, /\[복무·겸용교실·41조 연수 4단계 상담\]/);
  assert.equal(sys2.includes("[병가 — 연 60일·진단서 6일 초과·병조퇴 8시간 구분(뮤즈 135)]"), false);

  // 136 닷 — 전국 평균에는 해당 지역도 포함(40×20+60×40)÷100=32, 전국보다 12점 낮음.
  resetEdgeHarness();
  const d3 = await askEdge("A지역 40개교의 같은 분야 평균이 20점이고 다른 지역 60개교 평균이 40점이면, A가 전국보다 20점 낮은 거야?", { level: 0, aiLevel: "basic" });
  assert.equal(d3.data.status, "service_answer");
  assert.equal(d3.data.title, "전국 평균과 해당 지역 평균의 차이 계산");
  assert.match(d3.data.answer, /A지역이 다른 지역보다 20점 낮은 건 맞아요/);
  assert.match(d3.data.answer, /전국 100개교 평균은 \(40×20\+60×40\)÷100=32점이어서, A지역은 전국보다 12점 낮아요/);
  assert.equal(d3.data.answer.includes("30점"), false);
  assert.equal(d3.data.answer.includes("낮아요요"), false);
  assert.equal(getUsage().used, 0);
});

test("v238: 링크 칩 라벨의 「 (JavaScript 필요)」 표시 삭제 — answer_links 칩은 원래 이름 그대로이고 JavaScript FAQ만 남는다(실사용 1387)", async () => {
  // 2026 지역 문항 비교(Lv.0) — search.html 칩 라벨에 JavaScript 표시가 붙지 않는다.
  let r = await askEdge("2026년 부산과 서울 조퇴 구두보고 비교해줘", { level: 0, aiLevel: "basic" });
  let d = r?.data ?? {};
  const links = d.answer_links ?? [];
  assert.ok(links.length > 0, JSON.stringify(links));
  for (const l of links) assert.ok(!/JavaScript/.test(String(l.label ?? "")), JSON.stringify(links));
  const search = links.find((l) => String(l.href).startsWith("search.html"));
  assert.ok(search, JSON.stringify(links));
  assert.ok(!String(d.message).includes("JavaScript를 켜고"));
  // 285 분모 질문 — guide.html 라벨은 그대로다.
  r = await askEdge("유효응답 30건·집계학교 35개교면 35교의 유효 평균이죠?", { level: 0, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  const guide2 = (d.answer_links ?? []).find((l) => l.href === "guide.html");
  assert.ok(guide2 && !/JavaScript/.test(guide2.label));
  // 상담 답변(기본 칩 search.html)도 라벨에 JavaScript 표시가 없다.
  r = await askEdge("업무전담팀 있는 학교면 행정업무를 덜 하는 게 맞죠?", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.support_kind, "career");
  const cSearch = (d.answer_links ?? []).find((l) => String(l.href).startsWith("search.html"));
  assert.ok(cSearch && !/JavaScript/.test(String(cSearch.label)), JSON.stringify(d.answer_links));
  // JavaScript FAQ는 남아 있되, 「JavaScript 필요」 표시 설명이 아니라 JavaScript를 켜야 보이는 화면 안내다.
  r = await askEdge("「JavaScript 필요」 표시는 무슨 뜻인가요?", { level: 0, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.equal(d.title, "JavaScript를 켜야 보이는 화면은 어디인가요?");
  assert.ok(String(d.answer).includes("JavaScript를 켜고 이용해 주세요"));
  assert.ok(!String(d.answer).includes("「JavaScript 필요」 표시"));
  // 실사용 1387 지시 문장도 JavaScript FAQ로 답하고, 표시 설명은 하지 않는다.
  r = await askEdge("불편사항 관리자 칩에 JavaScript 필요가 계쏙 뜨고 있어 삭제해야해", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.ok(!String(d.answer).includes("「JavaScript 필요」 표시"));
});

test("v238: 개별 학교 응답 수 비공개(실사용 1393·1394) — 백분위 FAQ가 「함께 나온 응답 수를 꼭 확인」이라고 안내하지 않는다", async () => {
  // 실사용 1393 — 「백분위는 어떻게 해석해요?」
  let r = await askEdge("백분위는 어떻게 해석해요?", { level: 1, aiLevel: "basic" });
  let d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.ok(!String(d.answer).includes("함께 나온 응답 수"));
  assert.ok(!String(d.answer).includes("응답 수를 꼭 확인"));
  assert.ok(String(d.answer).includes("개별 학교의 응답 수는 응답자 보호를 위해 공개하지 않으니"));
  // 실사용 1394 — 응답 수 비공개 지적
  r = await askEdge("응답이 적은 학교는 함께 나온 응답 수를 꼭 확인해 주세요", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.ok(!String(d.answer).includes("함께 나온 응답 수"));
  // 소표본 FAQ — 개별 학교 응답 수는 공개하지 않는다고 분명히 말한다.
  r = await askEdge("응답이 1~2명뿐인데 믿을 수 있나요?", { level: 0, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.ok(String(d.answer).includes("개별 학교의 응답 수는 응답자 보호를 위해 공개하지 않아요"));
});


test("v239: 3개교 미만 비공개 철회 + 응답 수 비공개 원칙 + SERVICE_FAQ AI 실시간 생성(참고 기준·직전 질문·레벨·개인화)", async () => {
  // 1) 소표본 FAQ — 예전 3개교 미만 비공개 규칙을 말하지 않고, 응답 수 비공개 원칙을 안내한다.
  let r = await askEdge("응답이 1~2명뿐인데 믿을 수 있나요?", { level: 0, aiLevel: "basic" });
  let d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.equal(d.title, "응답이 1~2명뿐인데 믿을 수 있나요?");
  assert.ok(String(d.answer).includes("응답자 보호를 위해 응답 수를 공개하지 않는 것이 원칙과 규칙"));
  assert.ok(String(d.answer).includes("개별 학교의 응답 수는 응답자 보호를 위해 공개하지 않아요"));
  assert.ok(String(d.answer).includes("숨기지 않고 공개"));
  assert.ok(!String(d.answer).includes("3개교 미만"));
  assert.ok(!String(d.answer).includes("다수결 대표값이 정해질 때만"));
  assert.equal(getUsage().used, 0);
  // AI 안내 요청에 참고 기준·사용자 레벨이 들어갔다.
  let payloads = getAssistantPayloads();
  assert.equal(payloads.length, 1);
  assert.equal(payloads[0].faq_reference.id, "small-sample");
  assert.equal(payloads[0].personalization.user_level, 0);
  assert.equal(payloads[0].personalization.level_label, "비회원(회원증 없음)");
  let sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[서비스 안내 FAQ — 실시간 생성\]/);
  assert.match(sys, /\[참고 기준 — 응답이 1~2명뿐인데 믿을 수 있나요\?\]/);
  assert.match(sys, /\[응답 수 비공개 원칙\]/);

  // 2) 「3개교 미만 공개 안 함」 질문과 응답 수 질문.
  resetEdgeHarness();
  r = await askEdge("유효 응답 학교가 3개교 미만인 지역은 왜 공개하지 않아요?", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.ok(String(d.answer).includes("숨기지 않고 공개"));
  assert.ok(!String(d.answer).includes("3개교 미만"));
  resetEdgeHarness();
  r = await askEdge("이 학교 응답 수는 몇 명이야?", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "service_faq");
  assert.ok(String(d.answer).includes("응답자 보호를 위해 응답 수를 공개하지 않는 것이 원칙과 규칙"));
  assert.ok(!/1\s*건이어도|1\s*명이라도/.test(String(d.answer)));

  // 3) 같은 질문을 다른 previous_question 맥락으로 물으면 AI가 매번 새로 답한다(고정 문장 반복 아님).
  resetEdgeHarness();
  setAssistantReply("방금 보신 조퇴 구두보고 비율처럼, 배구지수는 현직 교사들이 자발적으로 응답한 교직문화 기록을 모아 보여 주는 연대 프로젝트예요.");
  r = await askEdge("배구지수가 뭐예요?", { level: 1, aiLevel: "basic", previousQuestion: "2026년 부산 조퇴 구두보고 비율 알려줘" });
  const answerA = String((r?.data ?? {}).answer ?? "");
  assert.match(answerA, /방금 보신 조퇴 구두보고 비율처럼/);
  assert.equal((r?.data ?? {}).reply_source, "ai");
  assert.equal(getUsage().used, 0);
  payloads = getAssistantPayloads();
  assert.equal(payloads[0].previous_question, "2026년 부산 조퇴 구두보고 비율 알려줘");
  assert.equal(payloads[0].faq_reference.id, "about");
  assert.equal(payloads[0].personalization.level_label, "Lv.1(회원번호 인증)");
  sys = getAssistantSystems().join("\n");
  assert.match(sys, /\[앞선 질문에 이은 답변\]/);

  resetEdgeHarness();
  setAssistantReply("레벨을 묻는 김에 배구지수부터 짚어 드리면, 배구지수는 동료 교사들과 하루를 나누는 연대 프로젝트예요.");
  r = await askEdge("배구지수가 뭐예요?", { level: 1, aiLevel: "basic", previousQuestion: "레벨은 어떻게 올려?" });
  const answerB = String((r?.data ?? {}).answer ?? "");
  assert.notEqual(answerA, answerB);
  assert.match(answerB, /레벨을 묻는 김에/);
  payloads = getAssistantPayloads();
  assert.equal(payloads[0].previous_question, "레벨은 어떻게 올려?");

  // 4) AI 제공자 실패·빈 응답이면 저장된 참고 기준으로 안전하게 폴백한다.
  resetEdgeHarness();
  setAssistantReply("");
  r = await askEdge("배구지수가 뭐예요?", { level: 1, aiLevel: "basic" });
  d = r?.data ?? {};
  assert.equal(d.status, "service_answer");
  assert.equal(d.reply_source, "faq_fallback");
  assert.ok(String(d.answer).includes("연대 프로젝트"));
});


test("89회차: 단일 지역 2026 문항 답변·지역 없는 2026 안내·새 상담 블록 하네스 확인", async () => {
  // 1) 단일 지역 2026 — 2026 지역 표(전국 행 포함), 후속 칩 3개, 한도 미차감
  resetEdgeHarness();
  const r1 = await askEdge("2026년 서울 조퇴 구두보고 비율 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(r1.data.status, "answered");
  assert.equal(r1.data.intent, "region_multi_compare");
  assert.ok(String(r1.data.message).includes("서울의 「연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.」 응답을 전국 행과 함께 놓았어요"));
  assert.ok(String(r1.data.message).includes("| 서울 | 1.71 / 5 | 그렇지 않다 | 119건 | 97개교 |"));
  assert.ok(!String(r1.data.message).includes("공개 전"));
  assert.equal((r1.data.follow_ups || []).length, 3);
  // 2) 지역 없는 2026 문항(토요근무) — 「공개 전」으로 닫지 않는다
  resetEdgeHarness();
  const r2 = await askEdge("2026년 토요근무 비율 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(r2.data.status, "clarify");
  assert.ok(String(r2.data.message).includes("「학교가 정한 토요일 근무가 있다」 항목으로 물었어요"));
  assert.ok(!String(r2.data.message).includes("공개 승인 전"));
  // 3) 시도교류는 두 시도 이름이 있어도 상담으로
  resetEdgeHarness();
  const r3 = await askEdge("경기에서 부산으로 가고 싶은데 임용 2년차예요. 시도교류 신청할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[시도교류·전보 규정"));
  // 4) 육아휴직 호봉 질문은 호봉 블록으로(복직 학교 고르기 FAQ 오매칭 없음)
  resetEdgeHarness();
  const r4 = await askEdge("육아휴직 2년 쓰고 복직하면 호봉이 2개 올라 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r4.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[호봉 승급과 봉급표 인상"));
  // 5) 특별휴가 일반 질문은 일반 블록, 침해 문맥은 침해 블록
  resetEdgeHarness();
  const r5 = await askEdge("특별휴가 며칠이죠? 방학 전에 좀 쉬고 싶어요.", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[특별휴가 — 교원 특례 4종"));
  resetEdgeHarness();
  const r6 = await askEdge("특별휴가 같은 거 받을 수 있어요? 내일 학교 가기 무서워요.", { level: 0, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[교육활동 침해 특별휴가 — 교원휴가에 관한 예규 제8조"));
  assert.ok(!getAssistantSystems().join("\n").includes("[특별휴가 — 교원 특례 4종"));
});


test("100회차: 원칙 중심 협상(563)·학교 안전 강화 방안(573)·교권 실태 설문과 민원대응팀 시행일(578)이 상담 경로로 가고 서비스 FAQ가 가로채지 않는다", async () => {
  // 1) 563 — 기존 FAQ(event-count-meaning·avoided-duty-and-substitute)가 가로채지 않는다
  for (const [q, blockText, chip] of [
    ["동학년 행사 담당은 제가 하기 싫고 옆반도 안 하려고 해요.", "[원칙 중심 협상 — 입장이 아니라 이해관계와 공정한 기준으로", "서로 원하는 조건 구분하기"],
    ["작년에 맡은 기피업무를 올해도 떠넘기는데 문제 제기하면 까다롭다고 하네요.", "[원칙 중심 협상", "서로 원하는 조건 구분하기"],
    ["회의에서 반대하면 불이익을 준대요. 서로 양보할까요?", "[원칙 중심 협상", "서로 원하는 조건 구분하기"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 2) 573 — 예전에는 제공자 장애 때 clarify로 샜다
  for (const q of [
    "내년부터 우리 학교에도 경비 선생님 생기죠?",
    "학부모가 예약 없이 교실로 찾아왔어요. 법으로 막을 수 있죠?",
    "저를 스토킹하던 사람이 학교 근처에 와요. 새 대책으로 접근금지 됐죠?",
    "학교 안전 강화 방안 발표됐다는데 당장 뭐가 달라지나요?",
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    const sys = getAssistantSystems().join("\n");
    assert.ok(sys.includes("[학교 안전 강화 방안(2026-12-07 발표)"), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, "경비·보안 인력 배치 시점(2030 목표)", q);
  }
  // 3) 578 — 수치 질문(비율 포함)은 서비스 FAQ로 새지 않고 교권 실태 블록으로 간다
  for (const q of [
    "교사 41.8%가 교권침해 당한다면서요? 초등은 더 심하죠?",
    "민원대응팀 3월부터 법으로 생겼다는데 우리 학교는 왜 담임이 다 받아요?",
    "피해 교사 절반은 아무것도 안 했다던데, 저도 그냥 참는 게 낫죠?",
    "민원대응팀은 언제부터 시행됐어요?",
    "교권 침해 유형에서 55.1%가 생활지도 불응이라는데 전체 교사 비율인가요?",
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("교사노조 2026 교권 실태 조사"), q);
    assert.ok(getAssistantSystems().join("\n").includes("시행일은 2026-10-29다"), q);
  }
  // 4) 기존 방문예약·출입통제 장치 FAQ 무회귀
  for (const q of [
    "출입통제, 예약제, 대표전화 다 있으니까 교권보호 제일 좋은 학교 아닌가요?",
    "대표전화가 있는 학교와 방문예약제가 있는 학교 중 어디가 학부모 민원이 적나요?",
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(r.data.intent, "service_faq", q);
    assert.equal(r.data.title, "대표전화·출입통제·방문예약이 있으면 민원이 적은 학교인가요?", q);
  }
  // 5) 578 권리통계 질문의 제주·지역 비교는 기존 지역 칩 3개 유지
  resetEdgeHarness();
  const rj = await askEdge("제주 교사 38.4%가 침해 경험이라는데 전국 41.8%보다 낮으니 제주 학교가 더 안전한 건가요? 그리고 민원대응팀이 있는 학교면 민원은 팀이 다 처리하나요?", { level: 0, aiLevel: "basic" });
  assert.equal(rj.data.support_kind, "career");
  assert.match((rj.data.follow_ups || []).map((f) => f.question).join(" | "), /제주 전보를 고민 중이신지/);
});

test("100회차: 98·99회차 연속 reply fallback 두 문형은 AI가 실패해도 폴백에 핵심 사실이 남는다", async () => {
  // 541 — 초등 교사 희망직업 4위
  resetEdgeHarness();
  setAssistantReply("");
  const r1 = await askEdge("초등학생은 교사를 4위로밖에 안 꼽는다는데 저희가 그만큼 별로인 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.reply_source, "fallback");
  assert.ok(String(r1.data.answer).includes("운동선수 14.7%"));
  assert.ok(String(r1.data.answer).includes("4위 교사 4.2%"));
  assert.ok(String(r1.data.answer).includes("선생님의 가치나 교실의 성패를 평가하는 조사가 아니에요"));
  // 510/538 — 부산 교내 어린이집 전보유예
  resetEdgeHarness();
  setAssistantReply("");
  const r2 = await askEdge("부산에서 만기인데 아이가 교내 어린이집에 다녀요. 더 있을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.reply_source, "fallback");
  assert.ok(String(r2.data.answer).includes("인사관리기준 제10조"));
  assert.ok(String(r2.data.answer).includes("2년의 범위에서 동일교 재직 연한을 유예"));
  assert.ok(String(r2.data.answer).includes("최대 3년"));
  // AI가 정상인데 이미 사실이 있으면 보강 문장을 겹쳐 붙이지 않는다
  resetEdgeHarness();
  setAssistantReply("초등 희망직업 순위에서 교사가 4위(4.2%)로 나온 것은 그 시점 아이들이 떠올린 직업의 분포일 뿐이고, 선생님의 가치나 교실의 성패를 평가하는 조사가 아니에요. 운동선수 14.7%가 1위였고 희망직업이 없다고 답한 학생도 20.3%였어요.");
  const r3 = await askEdge("초등학생은 교사를 4위로밖에 안 꼽는다는데 저희가 그만큼 별로인 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.reply_source, "ai");
  assert.equal(String(r3.data.answer).includes("2026년 초·중등 진로교육 현황조사(교육부·한국직업능력연구원, 2026-12-07 발표)에서 초등학생 희망직업은"), false);
});

test("100회차: 상담 문장 제공자 일시 실패(503)는 같은 제공자에 한 번 더 시도하고, 실패하면 폴백한다", async () => {
  resetEdgeHarness();
  setAssistantStatus(503);
  const r = await askEdge("동학년 행사 담당은 제가 하기 싫고 옆반도 안 하려고 해요.", { level: 1, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.support_kind, "career");
  assert.equal(r.data.reply_source, "fallback");
  const gemini = getCalls().filter((c) => c.url.includes("generativelanguage.googleapis.com"));
  assert.equal(gemini.length, 2); // 1차 503 → 같은 제공자 1회 재시도 → 실패 → 폴백
  assert.ok(String(r.data.answer).includes("잠시 뒤 같은 질문을 다시 보내 주시면"));
});


test("101회차: 인터넷 접속 환경(580·584)·보건지원강사(584)·비정기전보(581)·기초학력 경북 계획안(592)·녹음 전화(595)·출결 증빙 위·변조(597)가 상담 경로로 가고 서비스 FAQ가 가로채지 않는다", async () => {
  // 580·584 — 와이파이(작은 대화·교권 FAQ 아님) · 보건지원강사 · 비정기전보 · 기초학력 · 녹음 전화 · 출결 증빙
  for (const [q, blockText, chip] of [
    ["와이파이 있는 학교면 디지털 수업하기 편하죠?", "[인터넷 접속 환경 — 설치·실제 이용 경험·공간별 안정성·만족도를 분리한다", "와이파이 설치와 실제 접속 차이"],
    ["와이파이 때문에 교직문화가 나쁘다는 말인가요?", "[인터넷 접속 환경", "와이파이 설치와 실제 접속 차이"],
    ["교무실 인터넷은 좋다는데 교실도 괜찮을까요?", "[인터넷 접속 환경", "와이파이 설치와 실제 접속 차이"],
    ["법에 보조인력 둘 수 있다던데, 당뇨 학생 있는 우리 반에도 강사가 오나요?", "[보건지원강사·건강취약학생 — 법 근거(재량)·예산·실제 배치를 세 층으로 나눈다", "보건지원강사 법 근거(재량)와 배치 세 층"],
    ["경기 보건지원강사 예산이 전액 삭감됐다면서요? 전국 다 없어지는 거예요?", "[보건지원강사·건강취약학생", "보건지원강사 법 근거(재량)와 배치 세 층"],
    ["아나필락시스 학생이 있는데 위급하면 제가 주사 놔야 하나요?", "[보건지원강사·건강취약학생", "보건지원강사 법 근거(재량)와 배치 세 층"],
    ["비정기전보 신청하면 원하는 학교로 갈 수 있나요?", "[비정기전보의 두 얼굴 — 징계성 기본형과 보호·희망 통로를 섞지 않는다", "비정기전보 기본형은 징계성인가"],
    ["임신했는데 만기 전이라 못 옮긴대요.", "[비정기전보의 두 얼굴", "비정기전보 기본형은 징계성인가"],
    ["농어촌학교 3년 됐는데 일찍 나갈 수 있나요?", "[비정기전보의 두 얼굴", "비정기전보 기본형은 징계성인가"],
    ["교권침해를 겪어서 학기 중에 옮기고 싶어요.", "[비정기전보의 두 얼굴", "비정기전보 기본형은 징계성인가"],
    ["전보 희망서를 냈는데 취소할 수 있나요?", "[비정기전보의 두 얼굴", "비정기전보 기본형은 징계성인가"],
    ["법으로 기초학력 전담교사 의무배치 됐죠?", "[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준]", "기초학력 전담교사 의무배치 단계"],
    ["경북 초등학교는 내년에 다 전담교사 생기나요?", "[교원 법률지원단·기초학력 전문교원", "기초학력 전담교사 의무배치 단계"],
    ["내년에 기초학력 전담교사가 오면 담임 부담이 줄까요?", "[교원 법률지원단·기초학력 전문교원", "기초학력 전담교사 의무배치 단계"],
    ["녹음 전화가 있으면 혼자 민원받아도 되겠죠?", "[녹음 전화와 민원 공동 대응 — 장비 접근과 실제 지원을 분리한다", "녹음 전화와 민원 공동 대응"],
    ["민원 전화 녹음하면 법적으로 효력 있나요?", "[녹음 전화와 민원 공동 대응", "녹음 전화와 민원 공동 대응"],
    ["AI로 진단서 위조한 초등학생이 730명이라면서요?", "[AI 출결 증빙서류 위·변조(2026-12-21 교육부 발표)", "AI 진단서 위조 219개교·730명 구분"],
    ["NEIS가 이제 위조 서류를 자동으로 걸러주나요?", "[AI 출결 증빙서류 위·변조", "AI 진단서 위조 219개교·730명 구분"],
    ["진단서가 수상한데 학부모한테 위조 아니냐고 바로 물어봐도 될까요?", "[AI 출결 증빙서류 위·변조", "AI 진단서 위조 219개교·730명 구분"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 🧠 배치 107 — 조퇴 사유 통제·학운위 월권은 상담 경로와 전용 칩으로(민원·교권 표에 먹히지 않게)
  for (const [q, first] of [
    ["조퇴는 교사의 권리가 아니고 허가사항이라며 사유를 다 적으라고 해요", "조퇴 사유 통제·허가사항 프레임 대응"],
    ["학부모가 학운위 월권 행사로 민원을 계속 넣어요", "학운위 월권 민원 확인·제기 경로"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.support_kind, "career", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, first, q);
  }
  // 기존 기초학력·다문화 가드 무회귀
  resetEdgeHarness();
  const bl = await askEdge("기초학력 보장법 제9조가 의무 배치인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((bl.data.follow_ups || [])[0]?.label, "우리 학교 학습지원 담당교원 지정·시수 조정 확인");
  resetEdgeHarness();
  const dm = await askEdge("다문화 연구학교가 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(dm.data.status, "clarify");
});

test("101회차: 첫 제공자가 실패하면 백업(Groq)은 제한된 근거 묶음(경량 프롬프트)으로 실제 AI 답을 살린다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    // 1) 단일 정책(보건지원강사) — 전체 프롬프트는 Gemini에, 경량 프롬프트는 Groq에
    resetEdgeHarness();
    setAssistantStatus(503);
    const r = await askEdge("경기 보건지원강사 예산이 전액 삭감됐다면서요? 전국 다 없어지는 거예요?", { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer");
    assert.equal(r.data.reply_source, "ai");
    const fullSys = getAssistantSystems().at(-1) ?? "";
    const groqSys = getGroqSystems().at(-1) ?? "";
    assert.ok(fullSys.length > 50000, `full sys ${fullSys.length}`);
    assert.ok(groqSys.length <= 5700, `groq sys ${groqSys.length}`);
    assert.ok(groqSys.includes("근거 카드 | 보건지원강사"));
    assert.ok(groqSys.includes("관할:"));
    assert.ok(groqSys.includes("경기 한 지역 결정"));
    assert.equal(groqSys.includes("현장 고충·은어 이해"), false);
    const gu = JSON.parse(getGroqUsers().at(-1));
    assert.equal(gu.mode, "backup_limited_evidence");
    assert.equal(gu.question, "경기 보건지원강사 예산이 전액 삭감됐다면서요? 전국 다 없어지는 거예요?");
    // 2) 두 정책이 함께 걸리면 카드 둘 다 유지(비정기전보 + 시도교류·전보유예)
    resetEdgeHarness();
    setAssistantStatus(503);
    const r2 = await askEdge("농어촌학교 3년 됐는데 일찍 나갈 수 있나요?", { level: 1, aiLevel: "basic" });
    assert.equal(r2.data.reply_source, "ai");
    const g2 = getGroqSystems().at(-1) ?? "";
    assert.ok(g2.includes("근거 카드 | 비정기전보"));
    assert.ok(g2.includes("근거 카드 | 시도교류·전보유예"));
    assert.ok(g2.length <= 5700, `groq sys2 ${g2.length}`);
    // 3) 근거 카드가 없으면 수치를 지어내지 말라는 안내를 넣는다
    resetEdgeHarness();
    setAssistantStatus(503);
    const r3 = await askEdge("업무분장이 공평하지 않은 것 같아요", { level: 1, aiLevel: "basic" });
    assert.equal(r3.data.reply_source, "ai");
    assert.ok((getGroqSystems().at(-1) ?? "").includes("[검색된 근거 카드 없음]"));
    // 4) FAQ는 참고 기준을 그대로 근거로(카드 없음)
    resetEdgeHarness();
    setAssistantStatus(503);
    const r4 = await askEdge("잠금이랑 미공개는 뭐가 달라요?", { level: 1, aiLevel: "basic" });
    assert.equal(r4.data.status, "service_answer");
    assert.equal(r4.data.reply_source, "ai");
    const g4 = getGroqSystems().at(-1) ?? "";
    assert.ok(g4.includes("참고 기준"));
    assert.equal(g4.includes("[검색된 근거 카드 없음]"), false);
    // 5) 예산을 넘으면 무조건 자르지 않고 초과 사실과 빠진 주제를 밝힌다
    resetEdgeHarness();
    setAssistantStatus(503);
    const r5 = await askEdge("와이파이·보건지원강사·비정기전보·기초학력 전담교사·녹음 전화·진단서 위조·교부금·교원 수급·학교 안전 강화 방안·진로교육 희망직업·교권침해 41.8% 각각 설명해 주세요.", { level: 1, aiLevel: "basic" });
    assert.equal(r5.data.reply_source, "ai");
    const g5 = getGroqSystems().at(-1) ?? "";
    assert.ok(g5.includes("[근거 예산 초과]"));
    assert.ok(g5.length <= 5900, `groq sys5 ${g5.length}`);
    // 6) 백업도 실패하면 일반 폴백(거짓 AI 표시 없음)
    resetEdgeHarness();
    setAssistantStatus(503);
    setGroqStatus(503);
    const r6 = await askEdge("경기 보건지원강사 예산이 전액 삭감됐다면서요? 전국 다 없어지는 거예요?", { level: 1, aiLevel: "basic" });
    assert.equal(r6.data.reply_source, "fallback");
    // 7) 첫 제공자가 정상이면 Groq는 불리지 않는다(전체 프롬프트 그대로)
    resetEdgeHarness();
    const r7 = await askEdge("경기 보건지원강사 예산이 전액 삭감됐다면서요? 전국 다 없어지는 거예요?", { level: 1, aiLevel: "basic" });
    assert.equal(r7.data.reply_source, "ai");
    assert.equal(getGroqSystems().length, 0);
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("102회차: 직무 재설계(598·603)·첫 배치(599)·인천 기초학력 위촉(603)·생기부 AI(610)·H090 장비×공문(612)·교권 실태 인용·교원지위법 12.3(614)이 상담 경로로 가고 FAQ가 가로채지 않는다", async () => {
  for (const [q, blockText, chip] of [
    ["서류 일만 하니 내가 왜 교사가 됐나 싶어요", "[직무 재설계(Job crafting) — 교사가 바꿀 수 있는 처리 방식과 공식 업무분장으로 조정할 일을 가른다", "재량으로 바꿀 일과 업무분장 일"],
    ["학교 행사가 너무 많아서 다 그만두고 싶어요", "[직무 재설계(Job crafting)", "재량으로 바꿀 일과 업무분장 일"],
    ["좋게 생각하면 일이 덜 힘들어질까요?", "[직무 재설계(Job crafting)", "재량으로 바꿀 일과 업무분장 일"],
    ["행사 업무를 제가 혼자 줄여서 하면 되죠?", "[직무 재설계(Job crafting)", "재량으로 바꿀 일과 업무분장 일"],
    ["신규 발령인데 집 근처로 갈 수 있나요?", "[만기 이전의 첫 배치 — 신규 임지·생활근거지·부부 보호를 시도 기준서로 가른다", "신규 발령 집 근처 배정 시도 차이"],
    ["신규는 도서·벽지에 안 보내죠?", "[만기 이전의 첫 배치", "신규 희망지·도서벽지 원칙(제3조)"],
    ["부부 둘 다 교사인데 같은 지역으로 맞춰주나요?", "[만기 이전의 첫 배치", "동일교 근무와 합가 구분"],
    ["지역단위로 합격하면 원하는 학교에 오래 있을 수 있나요?", "[만기 이전의 첫 배치", "지역단위 채용 8년 의무"],
    ["75세 부모님을 모시는데 신규 배치에 반영되나요?", "[만기 이전의 첫 배치", "신규 발령 집 근처 배정 시도 차이"],
    ["인천은 전문교원 34명 뽑았다던데 우리 학교도 한 명 오나요?", "[교원 법률지원단·기초학력 전문교원 — 2026-12-25 확인 기준]", "기초학력 전담교사 의무배치 단계"],
    ["생기부 문장을 AI로 윤문해도 되나요?", "[생활기록부 AI 작성 — 윤문 보조(허용)·그대로 입력(금지)·나이스 외부 연동(별도 금지) 세 층(뮤즈 610)]", "생기부 윤문에 AI를 써도 되나요?"],
    ["AI가 쓴 문장을 생활기록부에 그대로 넣으면 왜 안 되나요?", "[생활기록부 AI 작성", "생기부 윤문에 AI를 써도 되나요?"],
    ["나이스에 AI를 연동해 자동 입력하면 안 되나요?", "[생활기록부 AI 작성", "생기부 윤문에 AI를 써도 되나요?"],
    ["이름만 빼면 외부 AI에 올려도 되나요?", "[생활기록부 AI 작성", "생기부 윤문에 AI를 써도 되나요?"],
    ["듀얼모니터 주는 학교면 공문 일도 적나요?", "[업무용 기기 제공과 교직문화 평가 — 비유의 결과를 동등성의 증거로 읽지 않는다(닷 063·H081)]", "기기 제공 상태와 교직문화 비교"],
    ["공문 처리 때문에 일이 밀려요. 컴퓨터만 바꾸면 해결되겠죠?", "[업무용 기기 제공과 교직문화 평가", "기기 제공 상태와 교직문화 비교"],
    ["개인장비가 있으면 공문 부담과 불만의 관계가 약해진 게 증명됐나요?", "[업무용 기기 제공과 교직문화 평가", "기기 제공 상태와 교직문화 비교"],
    ["교권 실태 설문에서 침해 경험 41.8%가 초등교사만의 비율인가요?", "[교사노조 2026 교권 실태 조사 — 인용 규칙(매일경제 2026.12.26., 뮤즈 501)]", "민원대응팀 설치 근거와 시행일"],
    ["제목에 교사 90%가 침묵한다던데 정확한 통계인가요?", "[교사노조 2026 교권 실태 조사 — 인용 규칙", "민원대응팀 설치 근거와 시행일"],
    ["부당 민원이 교육활동 침해에 해당하나요?", "[교원지위법 2026.12.3. 시행 개정 — 대면·비대면 교육활동, 반복이 아니어도 현저한 지장 민원(뮤즈 404)]", "지금 가장 힘든 건 무엇인지 정리"],
    ["학부모가 민원을 세 번 넣으면 무조건 교권침해인가요?", "[교원지위법 2026.12.3. 시행 개정", "지금 가장 힘든 건 무엇인지 정리"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 🧠 배치 108 — FAQ로 새지 않고 상담 경로·전용 칩으로(서비스 FAQ 가드에 B102 추가)
  for (const [q, first] of [
    ["중요한 투표가 비익명 거수 투표예요", "비익명 거수 투표·교직원회 의결"],
    ["교감이 늘봄 시범학교를 일방적으로 신청하고 통보했어요", "교감 일방 늘봄 시범학교 통보"],
    ["회의 중 고함과 레이저 발언이 있어요", "회의 중 레이저 발언·고함 기록"],
    ["비행 학생이 생기자 학교 행사를 더 많이 운영하기로 했어요", "행사 늘리기·당일 통보·앨범 사진"],
    ["다른 학교에서 했다고 당일 통보받아 아이스크림 나눠줬어요", "행사 늘리기·당일 통보·앨범 사진"],
    ["마을 사람들이 다수 참여하는 운동회를 담당해요", "행사 늘리기·당일 통보·앨범 사진"],
    ["참여는 강요하지 않지만 참여하면 긍정적으로 평가되는 토요일 배구대회", "행사 늘리기·당일 통보·앨범 사진"],
    ["조퇴가 자유로운데 수요일은 제외이래요", "업무 폭탄·방학 근무·41조 제한"],
    ["병가에 대한 적대적 태도가 있어요", "회의 중 레이저 발언·고함 기록"],
    ["41조제한 선포를 했어요", "업무 폭탄·방학 근무·41조 제한"],
    ["겨울방학 근무가 2주예요", "업무 폭탄·방학 근무·41조 제한"],
    ["교직원 화장실이 1층과 2층에만 있어요", "업무 폭탄·방학 근무·41조 제한"],
    ["2급 정교사가 부장으로 임명됐어요", "업무 폭탄·방학 근무·41조 제한"],
    ["신규 교사가 전자기기 800대를 관리해요", "업무 폭탄·방학 근무·41조 제한"],
    ["행정실에는 얼음정수기가 있는데 연구실 정수기는 얼음이 안 나와요", "업무 폭탄·방학 근무·41조 제한"],
    ["행정실장이 업무를 수행하지 않아요", "업무 폭탄·방학 근무·41조 제한"],
    ["14시 이전엔 조퇴 상신이 안 돼요", "업무 폭탄·방학 근무·41조 제한"],
    ["학부모총회가 저녁 6시에 열려요", "업무 폭탄·방학 근무·41조 제한"],
    ["개인주의가 나타나며 교류가 없어요", "업무 폭탄·방학 근무·41조 제한"],
    ["학교 옆 리모델링 단지 공사가 있어요", "업무 폭탄·방학 근무·41조 제한"],
    ["59학급에 과학실이 2개뿐이에요", "업무 폭탄·방학 근무·41조 제한"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, first, q);
    assert.ok(getAssistantSystems().join("\n").includes("배치 108 대응 방향"), q);
  }
  // 기존 「민원대응팀 3월부터」 시점 정정 무회귀(공유 노트 614에서도 같은 결론)
  resetEdgeHarness();
  const tm = await askEdge("민원대응팀은 3월부터 의무였죠?", { level: 1, aiLevel: "basic" });
  assert.equal(tm.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("시행일은 2026-10-29다"));
});

test("102회차: 적립코드 FAQ는 적립 산식 확정 전 임시 응대 — 103회차 공유 노트 634·636 확정 문구(부족분만 1회·누적≠잔액)로 갱신", async () => {
  resetEdgeHarness();
  const r = await askEdge("적립코드는 100개가 다 들어오나요? 지금 모은 배구공이 있으면요?", { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.title, "적립코드는 어떻게 쓰나요?");
  const ans = String(r.data.answer ?? r.data.message ?? "");
  assert.ok(ans.includes("처음 등록하면 Lv.2 기준인 누적 획득 배구공 200개까지 부족한 만큼만 적립돼요(예: 누적 100개면 100개 추가, 0개면 200개 적립)"), ans.slice(0, 200));
  assert.ok(ans.includes("이미 누적 200개 이상이거나 적립코드를 이미 사용했다면 추가 적립은 없어요"));
  assert.ok(ans.includes("기준은 누적 획득 배구공 수라서"));
  assert.ok(ans.includes("적립코드 값은 채팅창에 붙여넣지 마시고"));
  assert.equal(ans.includes("확정 전이에요"), false);
  // FAQ AI 재작성이 확정 문구를 줄여 써도 결정적으로 덧붙인다(102회차 실웹 생략 확인 → 103회차 문구로 보강).
  resetEdgeHarness();
  setAssistantReply("적립코드는 회원증 화면 아래쪽 「적립코드 등록」에서 입력해요. 회원당 1회 등록할 수 있어요.");
  const r2 = await askEdge("적립코드는 어떻게 쓰나요?", { level: 1, aiLevel: "basic" });
  const ans2 = String(r2.data.answer ?? r2.data.message ?? "");
  assert.ok(ans2.includes("부족한 만큼만 적립돼요(예: 누적 100개면 100개 추가, 0개면 200개 적립)"), ans2.slice(0, 200));
  assert.ok(ans2.includes("적립코드 값은 채팅창에 붙여넣지 마시고"), ans2.slice(0, 200));
  // 적립코드 적립 개수 후속 칩은 회원증·회원번호·적립코드 FAQ(member-pass)에 붙는다.
  const mp = SERVICE_FAQ.find((f) => f.id === "member-pass");
  const mpFu = (buildServiceFaqExtras(mp).followUps || []).map((f) => f.label);
  assert.ok(mpFu.includes("적립코드 100개가 다 들어오나요?"), mpFu.join(" / "));
  // 그 칩 질문은 accrual-code FAQ로 이어져 다른 FAQ로 답한다(자기 자신으로 돌지 않음).
  const chipQ = buildServiceFaqExtras(mp).followUps.find((f) => f.label === "적립코드 100개가 다 들어오나요?").question;
  const mr = matchServiceFaq(chipQ);
  assert.equal(mr.ok, true);
  assert.equal(mr.item.id, "accrual-code");
});

test("102회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 4종·형식 지침(굵은 글씨·번호 목록·카드 머리표 에코 금지) + 마크다운 굵은 글씨(**) 평문 정리", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    // 1) 첫 배치 카드 + 형식 지침
    resetEdgeHarness();
    setAssistantStatus(503);
    const r1 = await askEdge("신규 발령인데 집 근처로 갈 수 있나요?", { level: 1, aiLevel: "basic" });
    assert.equal(r1.data.reply_source, "ai");
    const g1 = getGroqSystems().at(-1) ?? "";
    assert.ok(g1.includes("근거 카드 | 만기 이전의 첫 배치"));
    assert.ok(g1.includes("제22조"));
    assert.ok(g1.includes("제목(#)·굵은 글씨(**…**)·글머리 기호·코드블록 금지"));
    assert.ok(g1.includes("여러 기준·절차·이유를 나열하는 설명은 개괄식 번호(1. 2. 3.)로"));
    assert.ok(g1.includes("그대로 베껴 쓰지 마라"));
    assert.ok(g1.length <= 5700, `groq sys1 ${g1.length}`);
    // 2) 직무 재설계 카드
    resetEdgeHarness();
    setAssistantStatus(503);
    await askEdge("직무 재설계가 뭐예요?", { level: 1, aiLevel: "basic" });
    assert.ok((getGroqSystems().at(-1) ?? "").includes("근거 카드 | 직무 재설계(Job crafting)"));
    // 3) 생기부 AI 카드
    resetEdgeHarness();
    setAssistantStatus(503);
    await askEdge("생기부 문장을 AI로 윤문해도 되나요?", { level: 1, aiLevel: "basic" });
    assert.ok((getGroqSystems().at(-1) ?? "").includes("근거 카드 | 생활기록부 AI 작성"));
    // 4) 교원지위법 12.3 카드(부당 민원) + 갱신된 교권 실태 카드
    resetEdgeHarness();
    setAssistantStatus(503);
    await askEdge("부당 민원이 교육활동 침해에 해당하나요?", { level: 1, aiLevel: "basic" });
    assert.ok((getGroqSystems().at(-1) ?? "").includes("근거 카드 | 교원지위법 2026.12.3. 시행 개정"));
    resetEdgeHarness();
    setAssistantStatus(503);
    await askEdge("교권 실태 설문에서 침해 경험 41.8%가 초등교사만의 비율인가요?", { level: 1, aiLevel: "basic" });
    const g4b = getGroqSystems().at(-1) ?? "";
    assert.ok(g4b.includes("근거 카드 | 2026 교권 실태 설문"));
    assert.ok(g4b.includes("1,486명"));
    assert.ok(g4b.includes("시행 2026-12-03"));
    // 5) 굵은 글씨(**) 평문 정리 — 백업 응답이 **를 남겨도 최종 답에는 남지 않는다
    resetEdgeHarness();
    setAssistantStatus(503);
    setGroqReply("**비정기전보**는 징계성 기본형과 보호·희망 통로가 있어요. 선생님이 궁금해하시는 부분을 함께 살펴볼게요. 어떤 사유인지 알려 주실 수 있나요?");
    const r5 = await askEdge("비정기전보 신청하면 원하는 학교로 갈 수 있나요?", { level: 1, aiLevel: "basic" });
    assert.equal(r5.data.reply_source, "ai");
    const ans5 = String(r5.data.answer ?? r5.data.message ?? r5.data.assistant_reply ?? "");
    assert.equal(ans5.includes("**"), false, ans5.slice(0, 160));
    assert.ok(ans5.includes("비정기전보는 징계성 기본형과 보호·희망 통로가 있어요"));
    assert.ok((getGroqSystems().at(-1) ?? "").includes("근거 카드 | 비정기전보"));
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("103회차: 샤워·수유·체력단련 공간(620·625)·소규모학교 통폐합(625)·학년·전담 연구실(626·631)·제주 학생인권참여위원회(631)·재전입·재내신 제한(621)이 상담 경로로 가고 FAQ가 가로채지 않는다", async () => {
  for (const [q, blockText, chip] of [
    ["복직하는데 수유 공간 있는 학교를 찾고 싶어요", "[샤워·수유·체력단련 공간 — 평균과 개인에게 꼭 필요한 시설의 가치를 가른다", "수유 공간 있는 학교 찾는 법"],
    ["체력단련실 있는 학교의 근무지속의향이 무조건 높나요?", "[샤워·수유·체력단련 공간", "수유 공간 있는 학교 찾는 법"],
    ["수유 공간 없는 학교도 평균 차이 없으면 문제없죠?", "[샤워·수유·체력단련 공간", "수유 공간 있는 학교 찾는 법"],
    ["교사 샤워실 있는 학교 괜찮을까요?", "[샤워·수유·체력단련 공간", "수유 공간 있는 학교 찾는 법"],
    ["통폐합 지원금 75억으로 올랐다던데 우리 학교 폐교 확정인가요?", "[소규모학교 통폐합 지원금 확대 — 지원 단위비용≠폐교 결정≠전보 보장", "통폐합되면 전보는 어떻게 되나요?"],
    ["학교기본운영비 인센티브도 내년부터예요?", "[소규모학교 통폐합 지원금 확대", "통폐합되면 전보는 어떻게 되나요?"],
    ["작은 학교는 일 편하겠죠?", "[소규모학교 통폐합 지원금 확대", "통폐합되면 전보는 어떻게 되나요?"],
    ["소규모학교 통폐합되면 전보는 어떻게 되나요?", "[소규모학교 통폐합 지원금 확대", "통폐합되면 전보는 어떻게 되나요?"],
    ["전담 신청하려는데 학년 연구실이 있으면 저도 쓸 수 있나요?", "[학년·전담 연구실 — 자리·시간·배정 기준을 한 세트로 확인한다", "학년 연구실과 전담 연구실 차이"],
    ["연구실 없는 학교는 동학년 협력도 나쁘겠죠?", "[학년·전담 연구실", "학년 연구실과 전담 연구실 차이"],
    ["연구실 비교에서 유의한 차이가 없으니 전담실은 없어도 되나요?", "[학년·전담 연구실", "학년 연구실과 전담 연구실 차이"],
    ["학년연구실 있어요?", "[학년·전담 연구실", "학년 연구실과 전담 연구실 차이"],
    ["제주 학생인권참여위원회가 제안하면 교육청이 꼭 따라야 하나요?", "[학생인권참여위원회·학생 참여 기구 — 의견 기구≠결정 기구", "학생자치 규칙은 어떻게 정하나요?"],
    ["학생인권 때문에 생활지도를 못 하겠어요.", "[학생인권참여위원회·학생 참여 기구", "학생자치 규칙은 어떻게 정하나요?"],
    ["제주 학생인권참여위원회가 뭔가요?", "[학생인권참여위원회·학생 참여 기구", "학생자치 규칙은 어떻게 정하나요?"],
    ["학교 생활 규정은 어떻게 정하나요?", "[학생인권참여위원회·학생 참여 기구", "학생자치 규칙은 어떻게 정하나요?"],
    ["만기로 떠난 학교에 몇 년 뒤 다시 갈 수 있나요?", "[재전입·재내신 제한 — 떠난 학교·지역으로 돌아갈 수 있는가", "만기 뒤 같은 학교로 돌아갈 수 있나요?"],
    ["제주시동에서 나왔는데 바로 다시 들어가고 싶어요.", "[재전입·재내신 제한", "만기 뒤 같은 학교로 돌아갈 수 있나요?"],
    ["벽지학교를 또 가고 싶은데 바로 신청되나요?", "[재전입·재내신 제한", "만기 뒤 같은 학교로 돌아갈 수 있나요?"],
    ["도서학교 다녀오면 지역 만기가 어떻게 되나요?", "[재전입·재내신 제한", "만기 뒤 같은 학교로 돌아갈 수 있나요?"],
    ["농어촌학교에서 농어촌학교로 계속 옮길 수 있나요?", "[재전입·재내신 제한", "만기 뒤 같은 학교로 돌아갈 수 있나요?"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 🧠 배치 110·111 — 상시 코어 문단 + 전용 칩(다른 분기가 없을 때만)
  for (const [q, first] of [
    ["누적 점수제로 업무와 학년을 배정해요", "누적 점수제·업무 배정 기준"],
    ["교실 환경 검사가 공개수업 전에 있어요", "교실 환경 검사·임상장학 압박"],
    ["야간 근무가 20:30까지예요", "투표사무원 후 특별휴가 불가"],
    ["아리수 음수대가 없어서 물을 사 먹어요", "교실 환경 검사·임상장학 압박"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, first, q);
    assert.ok(getAssistantSystems().join("\n").includes("배치 110·111 대응 방향"), q);
  }
  // 기존 주제 분기가 B110보다 우선(무회귀)
  resetEdgeHarness();
  const t = await askEdge("투표사무원 하고 나서 특별휴가가 안 돼요", { level: 1, aiLevel: "basic" });
  assert.equal(t.data.support_kind, "career");
  assert.notEqual((t.data.follow_ups || [])[0]?.label, "투표사무원 후 특별휴가 불가");
});

test("103회차: 적립코드 FAQ는 634·636 확정 문구 — 누적 획득 100개까지 부족분만 1회, 누적≠잔액, 직접 입력", async () => {
  resetEdgeHarness();
  const r = await askEdge("적립코드는 100개가 다 들어오나요? 지금 모은 배구공이 있으면요?", { level: 0, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.title, "적립코드는 어떻게 쓰나요?");
  const ans = String(r.data.answer ?? r.data.message ?? "");
  assert.ok(ans.includes("처음 등록하면 Lv.2 기준인 누적 획득 배구공 200개까지 부족한 만큼만 적립돼요(예: 누적 100개면 100개 추가, 0개면 200개 적립)"), ans.slice(0, 200));
  assert.ok(ans.includes("이미 누적 200개 이상이거나 적립코드를 이미 사용했다면 추가 적립은 없어요"));
  assert.ok(ans.includes("기준은 누적 획득 배구공 수라서"));
  assert.ok(ans.includes("적립코드 값은 채팅창에 붙여넣지 마시고"));
  assert.equal(ans.includes("확정 전이에요"), false);
  resetEdgeHarness();
  const r2 = await askEdge("회원증과 회원번호·적립코드는 무엇인가요?", { level: 0, aiLevel: "basic" });
  assert.equal(r2.data.title, "회원증과 회원번호·적립코드는 무엇인가요?");
  const a2 = String(r2.data.answer ?? r2.data.message ?? "");
  assert.ok(a2.includes("부족한 만큼만 적립돼요(예: 누적 100개면 100개 추가, 0개면 200개 적립)"));
  assert.ok(a2.includes("기준은 누적 획득 배구공 수라서"));
});

test("103회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 5종(샤워·수유·체력단련 공간·소규모학교 통폐합·학년·전담 연구실·학생인권참여위원회·재전입·재내신)", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["복직하는데 수유 공간 있는 학교를 찾고 싶어요", "근거 카드 | 샤워·수유·체력단련 공간"],
      ["통폐합 지원금 75억으로 올랐다던데 우리 학교 폐교 확정인가요?", "근거 카드 | 소규모학교 통폐합 지원금"],
      ["전담 신청하려는데 학년 연구실이 있으면 저도 쓸 수 있나요?", "근거 카드 | 학년·전담 연구실"],
      ["제주 학생인권참여위원회가 제안하면 교육청이 꼭 따라야 하나요?", "근거 카드 | 제주 학생인권참여위원회"],
      ["만기로 떠난 학교에 몇 년 뒤 다시 갈 수 있나요?", "근거 카드 | 재전입·재내신 제한"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("104회차: 교직원 화장실·탕비 공간·학습준비물실(640·643)·전보 서열 점수 설계(641)·🧠 배치 112가 상담 경로로 가고 FAQ가 가로채지 않는다", async () => {
  for (const [q, blockText, chip] of [
    ["탕비실이 있으면 만족도가 높은 학교인가요?", "[교직원 화장실·탕비 공간·학습준비물실 — 설치·이용 가능·접근을 한 세트로 확인한다", "시설 설치·이용 가능·접근 세트"],
    ["준비물실은 있어도 다른 곳에 있어서 거의 못 써요.", "[교직원 화장실·탕비 공간·학습준비물실", "시설 설치·이용 가능·접근 세트"],
    ["화장실과 탕비실 중 어느 쪽이 더 중요하다는 연구가 있나요?", "[교직원 화장실·탕비 공간·학습준비물실", "시설 설치·이용 가능·접근 세트"],
    ["교직원 화장실에 비데가 설치되어 있어요. 이런 시설이 있으면 좋은 학교인가요?", "[교직원 화장실·탕비 공간·학습준비물실", "시설 설치·이용 가능·접근 세트"],
    ["교직원 화장실은 있는데 잠겨 있어요. 이용 시간이 정해져 있나요?", "[교직원 화장실·탕비 공간·학습준비물실", "시설 설치·이용 가능·접근 세트"],
    ["만기 되면 희망 학교로 바로 갈 수 있죠?", "[전보 서열 점수 설계 — 만기를 채워도 순위가 갈린다", "전보 서열 점수 설계 차이"],
    ["1학년 담임 맡으면 전보에 도움이 되나요?", "[1·6학년 담임 가산의 시도별 설계 차이(grade_teacher_points v1", "제주 1·6학년 월 0.2점·상한"],
    ["전보 서열 점수는 어떻게 매기나요?", "[전보 서열 점수 설계", "전보 서열 점수 설계 차이"],
    ["부산은 급지점이 어떻게 되나요?", "[전보 서열 점수 설계", "전보 서열 점수 설계 차이"],
    ["타시도에서 인천으로 전입하면 경력이 0부터인가요?", "[전보 서열 점수 설계", "전보 서열 점수 설계 차이"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  for (const [q, blockText] of [
    ["제주에서 제주시동으로 가려면 몇 년이면 되나요?", "[전보 서열 점수 설계"],
    ["경기에서 부부교사인데 전보 우대가 있나요?", "[전보 서열 점수 설계"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
  }
  for (const [q, chip] of [
    ["현장체험학습을 강요하는 분위기예요", "현장체험학습 강요·학예회·운동회"],
    ["혁신학교가 아닌 혁신학교로 둔갑했어요", "혁신학교 정체성 약화·신입생 유치"],
    ["교장이 교사들에게 원리원칙을 강조해요", "원리원칙 강조·관리자 운영 방식"],
    ["방과후 프로그램이 많아 내년에 1학년 교실 전부를 늘봄으로 써요", "교실급식·늘봄 교실 잠식"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.support_kind, "career", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
    assert.ok(getAssistantSystems().join("\n").includes("배치 112 대응 방향"), q);
  }
  // 기존 골든 분기가 B112보다 우선(무회귀)
  resetEdgeHarness();
  const t = await askEdge("중학교 예비소집 때 6학년 담임이 인솔하고 졸업앨범 교사 사진도 강요해요.", { level: 1, aiLevel: "basic" });
  assert.equal(t.data.support_kind, "career");
  assert.notEqual((t.data.follow_ups || [])[0]?.label, "현장체험학습 강요·학예회·운동회");
  // 기존 FAQ(교직원 화장실 하나뿐)는 그대로 FAQ로 남는다
  resetEdgeHarness();
  const f = await askEdge("교직원 화장실이 하나뿐인데 교실에서 멀어서 가기 어려워요. 9개 반 학생이 화장실 5칸과 개수대 5개를 같이 씁니다.", { level: 1, aiLevel: "basic" });
  assert.equal(f.data.intent, "service_faq");
});

test("104회차: 2027 취학·예비소집 블록 보강(643) — 12/31 마감·통지서 문의·서울 한정·명부 주의", async () => {
  resetEdgeHarness();
  const r = await askEdge("12월 31일 지났는데 입학을 늦출 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.ok(sys.includes("지금(12월 말)은 조기입학·입학연기 마감이 12월 31일임을 먼저 알리되"));
  assert.ok(sys.includes("입학연기는 학교장 판단 절차 없이 보호자 선택으로 확정되는 층이고"));
  assert.ok(sys.includes("서울 공립 1월 5~6일 안내는 서울 한정"));
  assert.ok(sys.includes("취학아동명부에는 성명·주민등록번호·주소·연락처가 담기므로(시행령 제17조)"));
  resetEdgeHarness();
  const r2 = await askEdge("예비소집에 안 온 아이는 어떻게 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.support_kind, "career");
  assert.equal((r2.data.follow_ups || [])[0]?.label, "입학연기와 취학유예 차이");
});

test("104회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 2종(교직원 화장실·탕비·학습준비물실·전보 서열 점수 설계)과 취학 카드 보강", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["탕비실이 있으면 만족도가 높은 학교인가요?", "근거 카드 | 교직원 화장실·탕비 공간·학습준비물실"],
      ["만기 되면 희망 학교로 바로 갈 수 있죠?", "근거 카드 | 전보 서열 점수 설계"],
      ["1학년 담임 맡으면 전보에 도움이 되나요?", "근거 카드 | 전보 서열 점수 설계"],
      ["입학연기 신청, 보호자 혼자 가도 되나요?", "12/31 임박 안내"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("104회차 보강: 2027 교원 보수 세 층(뮤즈 650) — 호봉×봉급 질문이 상담 경로로 가고 실수령·급여명세 유도 금지가 붙는다", async () => {
  for (const q of ["2027년 9호봉 봉급 확정됐어요?", "교직수당 40만 원으로 오른다던데 맞나요?"]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.support_kind, "career", q);
    const sys = getAssistantSystems().join("\n");
    assert.ok(sys.includes("⑦-가2 (뮤즈 650)"), q);
    assert.ok(sys.includes("총보수 1000분의 39 인상·부칙상 2027-01-01 이후 지급하는 보수부터 적용안이며"), q);
    assert.ok(sys.includes("급여명세 사진 같은 개인정보를 대화에 붙여넣게 유도하지 마라"), q);
  }
  resetEdgeHarness();
  const r1 = await askEdge("2027년 9호봉 봉급 확정됐어요?", { level: 1, aiLevel: "basic" });
  assert.equal((r1.data.follow_ups || [])[0]?.label, "2027 호봉별 봉급표 확정 시점");
  resetEdgeHarness();
  const r2 = await askEdge("15호봉인데 월급 실수령액은 얼마 정도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.support_kind, "career");
  assert.equal((r2.data.follow_ups || [])[0]?.label, "실수령액 확인 방법");
  const ans2 = String(r2.data.answer ?? r2.data.message ?? "");
  assert.ok(/실수령액은 호봉·수당·공제에 따라 사람마다 달라요|실수령액/.test(ans2), ans2.slice(0, 200));
});


test("105회차: 학부모 상담실·학생 상담실·Wee클래스(653·655)가 상담 경로로 가고 공간 존재≠인력 상주 블록·후속 칩이 붙는다", async () => {
  for (const [q, blockText, chip] of [
    ["Wee클래스가 있으니 상담은 전부 거기서 맡아 주겠죠?", "[학부모 상담실·학생 상담실·Wee클래스 — 공간 존재≠상담 인력·실제 지원", "Wee클래스·센터·스쿨 차이"],
    ["학생 상담실 있는 학교가 Wee클래스 있는 학교보다 좋은가요?", "[학부모 상담실·학생 상담실·Wee클래스", "Wee클래스·센터·스쿨 차이"],
    ["학부모 상담실이 있으면 민원도 안심해도 되나요?", "[학부모 상담실·학생 상담실·Wee클래스", "학부모 상담실과 민원상담실 차이"],
    ["민원상담실 3,660실이 이미 다 설치됐나요?", "[학부모 상담실·학생 상담실·Wee클래스", "학부모 상담실과 민원상담실 차이"],
    ["상담실 있는데 상담교사 상주하나요?", "[학부모 상담실·학생 상담실·Wee클래스", "상담실 있는데 상담교사 상주하나요?"],
    ["Wee클래스가 있으면 전문상담교사가 상주하나요?", "[학부모 상담실·학생 상담실·Wee클래스", "Wee클래스·센터·스쿨 차이"],
    ["학부모 민원 면담 때 누가 함께하는지 어떻게 확인하나요?", "[학부모 상담실·학생 상담실·Wee클래스", "민원 면담 동석 절차 확인법"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(blockText), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // mustSay — 답변에 상주·순회 언급이 없으면 결정 문장을 덧붙인다
  resetEdgeHarness();
  setAssistantReply("Wee클래스가 있으면 상담을 신청할 수 있어요. 상담을 원하시면 학교에 여쭤보세요.");
  const r = await askEdge("Wee클래스가 있으니 상담은 전부 거기서 맡아 주겠죠?", { level: 1, aiLevel: "basic" });
  assert.ok(String(r.data.answer).includes("상담실이나 Wee클래스가 있다는 응답만으로 전문상담교사가 상주하거나 모든 상담을 맡는다고 볼 수는 없어요"));
  // 학생 위기·안전 문제는 시설 비교보다 crisis 경로가 우선한다
  resetEdgeHarness();
  const c = await askEdge("학생이 자해한다고 말했어요. 지금 어떻게 해야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(c.data.support_kind, "crisis");
});

test("105회차: 🧠 배치 113 현장 표현이 상담 경로로 가고 전용 후속 칩이 붙는다(FAQ 가로채기 방지)", async () => {
  for (const [q, chip] of [
    ["교직원 동의율이 18%밖에 안 됐는데 관리자가 IB 후보학교 신청을 추진해요", "IB 후보학교 신청·교직원 동의율"],
    ["동료장학 공개수업 때 관리자 2명이 40분씩 참관해요", "공개수업 40분 참관·연구회 연수 출장비"],
    ["병조퇴 다음날 연수를 하라고 해요.", "공개수업 40분 참관·연구회 연수 출장비"],
    ["수학여행 때 남자 특수교사에게 따라오라고 해요.", "수학여행 특수교사 동원·장애학생 잔류"],
    ["교장 고집으로 여름방학에 석면 제거 공사를 해서 종업식이 2월 10일로 밀렸어요", "석면 공사 시기·행사 안전 사고"],
    ["회식 때 술을 안 마시면 불만을 제기해요.", "회식 음주 강요·정수기 차등"],
    ["연구실 정수기 설치 요청을 학생과의 형평성 문제로 불허해요", "회식 음주 강요·정수기 차등"],
    ["신규 교사가 정서행동검사를 수행해요", "신규 교사 정서행동검사·과밀 교실 부족"],
    ["특정인이 업무분장에서 혜택을 받아요", "업무분장 특혜·기피 업무(합창부·야구부)"],
    ["문제학생이 생기면 교장·교감은 개입을 안 해요.", "문제학생 시 교장·교감 개입 없음·워크샵 미이행"],
    ["합창부·오케스트라 방과후 강좌가 담임교사 업무로 배정돼 있어요", "업무분장 특혜·기피 업무(합창부·야구부)"],
    ["보결강사가 거점학교로 있어요", "업무분장 특혜·기피 업무(합창부·야구부)"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("배치 113 대응 방향"), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 기존 FAQ·분기가 B113보다 우선(무회귀): 업무전담팀은 기존 분기 유지
  resetEdgeHarness();
  const t = await askEdge("업무전담팀이 있어요", { level: 1, aiLevel: "basic" });
  assert.equal(t.data.support_kind, "career");
  assert.notEqual((t.data.follow_ups || [])[0]?.label, "업무분장 특혜·기피 업무(합창부·야구부)");
});

test("105회차: 상담실·Wee클래스 백업(Groq) 경량 프롬프트 — 근거 카드 1종(학부모 상담실·학생 상담실·Wee클래스)", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const q of [
      "Wee클래스가 있으니 상담은 전부 거기서 맡아 주겠죠?",
      "학부모 상담실이 있으면 민원도 안심해도 되나요?",
      "상담실 있는데 상담교사 상주하나요?",
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes("근거 카드 | 학부모 상담실·학생 상담실·Wee클래스"), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("105회차b: 시설 개수(657·663)와 경기 2027 68차 전보·교류(658)가 상담 경로로 가고 전용 후속 칩·다중 지역 비교 가드가 작동한다", async () => {
  for (const [q, chip] of [
    ["시설 15개 다 있는 학교가 제일 좋은 학교겠죠?", "꼭 필요한 시설부터 골라볼까요?"],
    ["시설이 12개인 학교와 8개인 학교 중 어디가 저한테 좋을까요?", "꼭 필요한 시설부터 골라볼까요?"],
    ["자료가 없는 학교는 시설이 없다는 뜻인가요?", "시설 자료 없는 학교는 0개인가요?"],
    ["시설 제일 많은 학교 순으로 보여줘", "시설 개수 순으로 다시 정렬해줘"],
    ["경기에서 세 자녀인데 전보 우대가 있나요?", "경기 세 자녀·영유아 가산"],
    ["경기 병구역에서 5년 버티면 전보 순위가 얼마나 오르나요?", "경기 2027 68차 가산표·교류"],
    ["경기에서 육아휴직 1년 했는데 타시도 교류 신청할 수 있나요?", "경기 시도교류 최소 근속·별거 순위"],
    ["경기에서 서울로 부부별거 교류 가려는데요?", "경기 시도교류 최소 근속·별거 순위"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  resetEdgeHarness();
  const a = await askEdge("시설 제일 많은 학교 순으로 보여줘", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[시설 개수 — 총량으로 만족·지속을 예측하지 않고"));
  assert.equal(a.data.intent, "teacher_support");
  resetEdgeHarness();
  const b = await askEdge("경기에서 서울로 부부별거 교류 가려는데요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[경기 2027학년도(68차 개정, 2026.10.28.) 전보·교류 전문 규정"));
  // 무회귀: 통계 다중 지역 비교는 그대로 지역 비교 표로 답한다
  resetEdgeHarness();
  const m = await askEdge("2026년 부산과 서울 조퇴 구두보고 비교해줘", { level: 1, aiLevel: "basic" });
  assert.equal(m.data.intent, "region_multi_compare");
  // 무회귀: 탕비실 질문은 기존 시설 공간 칩 유지
  resetEdgeHarness();
  const f = await askEdge("탕비실이 있으면 만족도가 높은 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((f.data.follow_ups || [])[0]?.label, "시설 설치·이용 가능·접근 세트");
});

test("105회차b: 백업(Groq) 경량 프롬프트 — 새 근거 카드 2종(시설 개수·경기 2027 68차)이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["시설 15개 다 있는 학교가 제일 좋은 학교겠죠?", "근거 카드 | 시설 개수(총량)"],
      ["경기에서 세 자녀인데 전보 우대가 있나요?", "근거 카드 | 경기 2027학년도(68차 개정) 전보·교류"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});



test("106회차: 회복경험(664·670)·공모·지정사업(672)·겨울방학 프로그램(663·670)·🧠 배치 114가 상담 경로로 가고 전용 후속 칩이 나온다", async () => {
  for (const [q, chip] of [
    ["퇴근했는데 내일 민원이 계속 걱정돼요.", "내일 확인할 일만 적어둘까요?"],
    ["쉬면 뭔가 뒤처지는 것 같아요.", "쉬어도 불안한 마음, 같이 나눠봐요"],
    ["육아 때문에 퇴근 후 쉴 시간이 없어요.", "내일 확인할 일만 적어둘까요?"],
    ["일요일 밤만 되면 내일 학교 걱정에 잠이 안 와요", "내일 확인할 일만 적어둘까요?"],
    ["방학인데도 쉬는 게 불안해요", "쉬어도 불안한 마음, 같이 나눠봐요"],
    ["퇴근하고도 학부모 민원 답장을 계속 생각해요", "내일 확인할 일만 적어둘까요?"],
    ["회복경험이 뭐예요? 심리적 거리두기·이완·새로운 경험·여가 결정권이 뭔가요?", "내일 확인할 일만 적어둘까요?"],
    ["퇴근한 지 두 시간이 넘었는데도 내일 학부모 민원 생각이 계속 나요. 머리가 멈추지 않아 잠도 못 자겠어요.", "내일 확인할 일만 적어둘까요?"],
    ["공모사업 하는 학교는 일 많을까요?", "공모사업 학교 업무 부담 확인법"],
    ["연구학교에 가면 가산점도 받겠네요?", "연구학교·지정사업 가산점 확인"],
    ["행사 종류가 10개인 학교가 5개인 학교보다 업무가 두 배 아닌가요?", "행사 종류 수와 실제 업무량 차이"],
    ["지정사업 운영하는 학교는 다 힘든가요?", "공모사업 학교 업무 부담 확인법"],
    ["특색사업 하는 학교는 승진 가산점이 있나요?", "연구학교·지정사업 가산점 확인"],
    ["우리 학교가 공모사업에 선정됐는데 업무가 다 제 몫이에요. 선생님들께 어떻게 말할까요?", "공모사업 학교 업무 부담 확인법"],
    ["겨울방학에 재충전할 만한 프로그램 있어요?", "겨울방학에 쉬는 계획부터 세워볼까요?"],
    ["YBM 쌤나 4기 모집한다던데 뭐예요?", "YBM 쌤나 4기 신청·일정"],
    ["태권도 교원 직무연수 신청 마감이 언제예요?", "태권도 교원 직무연수 신청 조건"],
    ["방학에 뭐라도 해야 할 것 같아요. 마땅한 게 없는데 뭐부터 해야 할까요?", "겨울방학에 쉬는 계획부터 세워볼까요?"],
    ["병가를 내고 몇 개월이 지나도 업무 처리를 해야 해요", "병가 후 업무 처리·업무 대행"],
    ["조퇴할 때 시간까지 공개하고 사전·사후 보고를 요구해요", "조퇴 시간 공개·사전·사후 보고"],
    ["친목회비를 합의 없이 쓰고 안 나가면 인사도 안 해줘요", "친목회 1박 2일·회비 사용 내역"],
    ["친목회 1박 2일 여행을 연 2회 강요해요", "친목회 1박 2일·회비 사용 내역"],
    ["관리자 인상에 따라 좋은 업무가 배정되고 결재라인은 부장부터예요", "관리자 인상·결재라인·2년차 부장"],
    ["연구실 냉장고를 점검하고 정수기는 교직원 휴게실에만 있어요", "연구실 냉장고 점검·정수기 휴게실만"],
    ["다행복학교 업무 경감이 체감되지 않고 농촌유학 예정이에요", "다행복학교·농촌유학·방문 장학"],
    ["수업 감시가 종종 이루어지고 신규장학이 3년 이내에 잡혀요", "수업 감시·신규장학 3년 이내"],
    ["한 학기 숙박형 체험학습이 각각 2회 있고 한 달에 두세 개 체험학습이 있어요", "한 달 체험학습·숙박형 각 2회"],
    ["2년차부터 부장직을 맡았고 올해는 연구부장이 2정이에요. 거절할 수 있을까요?", "관리자 인상·결재라인·2년차 부장"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  resetEdgeHarness();
  await askEdge("퇴근했는데 내일 민원이 계속 걱정돼요.", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[회복경험 — 퇴근 후에도 일이 머릿속에서 떠나지 않을 때(닷 664·뮤즈 670)]"));
  resetEdgeHarness();
  await askEdge("행사 종류가 10개인 학교가 5개인 학교보다 업무가 두 배 아닌가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[공모·지정사업과 업무 부담 — 행사 종류 수는 개인 업무량도 승진 가산점도 아니다(닷 672, H103)]"));
  resetEdgeHarness();
  await askEdge("YBM 쌤나 4기 모집한다던데 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[겨울방학 재충전·연수 프로그램 — 시의성 안내, 민간과 직무연수의 층 구분(뮤즈 663·670)]"));
  // 무회귀: 퇴근 후 단톡방 연락 질문은 기존 퇴근 후 연락 기준 칩 유지
  resetEdgeHarness();
  const a = await askEdge("퇴근하고도 학교 단톡방이 계속 울려요. 주말까지 바로 답해야 할 것 같아서 마음이 불편해요.", { level: 1, aiLevel: "basic" });
  assert.equal((a.data.follow_ups || [])[0]?.label, "퇴근 후 연락 기준을 동료와 맞추는 말");
  // 무회귀: 행사 종류 FAQ는 그대로 service_faq
  resetEdgeHarness();
  const f1 = await askEdge("교직원 행사 종류가 5개나 있으면 매달 회식·체육대회를 하는 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(f1.data.intent, "service_faq");
  assert.equal(f1.data.title, "교직원 행사 종류가 많으면 실제로 더 자주 모이나요?");
  // 무회귀: 연구학교 가산점 FAQ는 그대로 service_faq
  resetEdgeHarness();
  const f2 = await askEdge("승진가산점이 있는 학교와 단순 연구학교는 뭐가 달라요?", { level: 1, aiLevel: "basic" });
  assert.equal(f2.data.intent, "service_faq");
  assert.equal(f2.data.title, "승진가산점이 있는 학교와 단순 연구학교는 뭐가 달라요?");
  // 무회귀: 통계 다중 지역 비교는 그대로 지역 비교 표
  resetEdgeHarness();
  const m = await askEdge("2026년 부산과 서울 조퇴 구두보고 비교해줘", { level: 1, aiLevel: "basic" });
  assert.equal(m.data.intent, "region_multi_compare");
});

test("106회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 3종(회복경험·공모·지정사업·겨울방학 프로그램)이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["퇴근했는데 내일 민원이 계속 걱정돼요.", "근거 카드 | 회복경험(퇴근 후 일이 떠나지 않을 때)"],
      ["공모사업 하는 학교는 일 많을까요?", "근거 카드 | 공모·지정사업과 업무 부담"],
      ["태권도 교원 직무연수 신청 마감이 언제예요?", "근거 카드 | 겨울방학 재충전·연수 프로그램(시의성)"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});



test("106회차b: 674 보강(연구학교 동의·충남·정렬)·680 휴직 산입 두 층(울산·공무상 질병휴직·네 시도 비교)이 상담 경로로 가고 전용 후속 칩이 나온다", async () => {
  for (const [q, chip] of [
    ["연구학교 동의 서명하라고 하는데 어떡하죠?", "연구학교 동의 절차, 뭘 확인해야 해요?"],
    ["동의율 90% 채우려고 실명으로 서명하래요", "연구학교 동의 절차, 뭘 확인해야 해요?"],
    ["충남 선생님들 93%가 연구학교 반대한다던데 전국이 그런가요?", "연구학교 동의 절차, 뭘 확인해야 해요?"],
    ["공모사업 많은 학교는 행사도 많겠죠?", "행사 종류 수와 실제 업무량 차이"],
    ["행사 종류 수 순으로 정리해줘", "행사 종류 수와 실제 업무량 차이"],
    ["울산에서 4개월 휴직했는데 만기가 밀리나요?", "울산 6개월 미만 휴직·만기"],
    ["공무상 질병휴직 중인데 복직 후 바로 옮기고 싶어요.", "공무상 질병휴직 산입 선택"],
    ["휴직 기간은 전보에 당연히 들어가죠?", "휴직 기간 전보 산입 확인법"],
    ["육아휴직 1년 했는데 전보에 영향 있나요?", "경기 교류 근속에 육아휴직 포함?"],
    ["울산에서 3년 일했는데 이번에 4개월 휴직했어요. 내년에 다른 시도로 교류 신청할 때 만기랑 점수는 어떻게 되나요?", "울산 6개월 미만 휴직·만기"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  resetEdgeHarness();
  await askEdge("울산에서 4개월 휴직했는데 만기가 밀리나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[휴직 산입 두 층 — 만기 시계(근속)와 순위 점수(경력점)는 따로 센다(뮤즈 680, 울산 2027 수록본)]"));
  resetEdgeHarness();
  await askEdge("연구학교 동의 서명하라고 하는데 어떡하죠?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("㉡ 동의 절차의 질(신청 전 구성원 논의가 있었는지, 동의가 익명인지 실명·공개 서명인지"));
  // 무회귀: 경기 교류 육아휴직 질문은 기존 경기 68차 칩 유지
  resetEdgeHarness();
  const g = await askEdge("경기에서 육아휴직 1년 했는데 타시도 교류 신청할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal((g.data.follow_ups || [])[0]?.label, "경기 시도교류 최소 근속·별거 순위");
  // 무회귀: IB 동의율 질문은 기존 배치 113 IB 칩 유지
  resetEdgeHarness();
  const ib = await askEdge("교직원 동의율이 18%밖에 안 됐는데 관리자가 IB 후보학교 신청을 추진해요", { level: 1, aiLevel: "basic" });
  assert.equal((ib.data.follow_ups || [])[0]?.label, "IB 후보학교 신청·교직원 동의율");
  // 무회귀: 고용휴직 연장 질문은 기존 고용휴직 칩 유지
  resetEdgeHarness();
  const e = await askEdge("고용휴직 기간이 끝나면 연장이나 재계약은 어떻게 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((e.data.follow_ups || [])[0]?.label, "고용휴직 신청 서류·절차");
  // 무회귀: 연구학교 가산점 질문은 가산점 칩 유지
  resetEdgeHarness();
  const re = await askEdge("연구학교에 가면 가산점도 받겠네요?", { level: 1, aiLevel: "basic" });
  assert.equal((re.data.follow_ups || [])[0]?.label, "연구학교·지정사업 가산점 확인");
});

test("106회차b: 백업(Groq) 경량 프롬프트 — 새 근거 카드 1종(휴직 산입 두 층)이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["울산에서 4개월 휴직했는데 만기가 밀리나요?", "근거 카드 | 휴직 산입 두 층(만기 시계·경력점)"],
      ["공무상 질병휴직 중인데 복직 후 바로 옮기고 싶어요.", "근거 카드 | 휴직 산입 두 층(만기 시계·경력점)"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const gs = getGroqSystems().at(-1) ?? "";
      assert.ok(gs.includes(card), q + " :: " + gs.slice(0, 120));
      assert.ok(gs.length <= 5700, `groq sys ${gs.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("107회차: 늘봄지원실장 복귀(682)·지정사업 만족·현임교 근무지속(685)·🧠 배치 115가 상담 경로로 가고 전용 후속 칩이 나온다", async () => {
  for (const [q, chip] of [
    ["늘봄지원실장 끝나면 원래 학교로 꼭 돌아가야 하나요?", "늘봄지원실장 복귀하면 원적교 의무인가요?"],
    ["늘봄지원실장 임기 중에 파견교사 지원할 수 있나요?", "임기 중 파견·초빙 지원 되나요?"],
    ["늘봄지원실장 복귀할 때 어느 시도가 제일 유리해요?", "복귀 선택권 넓은 시도는 어디인가요?"],
    ["울산 늘봄지원실장 교단 복귀 인사 불이익", "늘봄지원실장 복귀하면 원적교 의무인가요?"],
    ["임기제 교육연구사 임기 끝나고 초등교사로 복귀할 때 원적교 복귀 의무인가요?", "늘봄지원실장 복귀하면 원적교 의무인가요?"],
    ["공모사업 있는 학교는 다 불만이 많고 떠나려고 하나요?", "학교 만족도와 계속 근무할 의향 차이"],
    ["학교에 만족하는데 전보 가고 싶어요. 이상한가요?", "전보할 학교, 어떤 조건부터 볼까요?"],
    ["근무지속의향 낮은 학교는 교직 이탈률 높죠?", "학교 만족도와 계속 근무할 의향 차이"],
    ["사업 유무로 전보할 곳을 골라줘", "전보할 학교, 어떤 조건부터 볼까요?"],
    ["학교 만족도와 계속 근무할 의향 차이", "학교 만족도와 계속 근무할 의향 차이"],
    ["공모사업이 있는 학교 확인할 점", "공모사업이 있는 학교 확인할 점"],
    ["공모사업이 만족도나 근무지속의향에 영향을 주나요?", "학교 만족도와 계속 근무할 의향 차이"],
    ["학교 만족도가 높아도 전보 가고 싶은 마음이 드는데 괜찮나요?", "전보할 학교, 어떤 조건부터 볼까요?"],
    ["분위기에 의해 체험학습을 하게 됐어요", "분위기에 의한 체험학습·학폭·민원"],
    ["최연소 교사가 교장 옆에서 졸업장을 배달해요", "최연소 교사 졸업장 배달·특혜"],
    ["교사만 특근 매식비 사용이 불가하고 행정실만 가능해요", "교사만 특근 매식비 불가"],
    ["연수 출장 여비를 지급하지 않는 것을 당연시해요", "출장 여비 미지급 당연시"],
    ["교실 복도쪽 창문 한 개가 투명유리예요", "투명유리·정수기 없음·모듈러 공사"],
    ["특정 꿀 보직 및 필수 내정자가 있어요", "꿀 보직·내정자·저연차 부장 업무"],
    ["재량휴업일이 하루도 없어요", "재량휴업일·상담주간 2회·숙박형 2회"],
    ["모듈러 교실 공사 중이에요", "투명유리·정수기 없음·모듈러 공사"],
    ["강도 높은 친목회가 있고 허울뿐인 민주적 문화예요", "강도 높은 친목회·허울뿐인 민주주의"],
    ["학부모 상담주간이 연 2회 실시돼요", "재량휴업일·상담주간 2회·숙박형 2회"],
    ["1년 임상에 공개수업 4회, IB 과정 운영, 6학급이에요", "공개수업 4회·임상·IB·오케스트라"],
    ["의원면직 및 중도 퇴직자가 2명 발생했어요", "의원면직·중도 퇴직자"],
    ["조퇴를 자유롭게 사용할 수 없고 복무 규정이 엄격해요", "조퇴 자유 못 함·복무 규정 엄격"],
    ["학부모 상담주간 연 2회·현장체험학습 연 2회·수학여행 1박 2일", "재량휴업일·상담주간 2회·숙박형 2회"],
    ["동학년에 따라 분위기가 많이 다름", "동학년 분위기·학년 배정"],
    ["저연차 교사에게 부장 업무가 떠넘겨져요", "꿀 보직·내정자·저연차 부장 업무"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  resetEdgeHarness();
  await askEdge("늘봄지원실장 끝나면 원래 학교로 꼭 돌아가야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[늘봄지원실장 교단 복귀 인사 시도 차이 — 원적교 복귀 원칙과 의무근무를 구분한다(뮤즈 682, 2026-12-17 경상일보 보도)]"));
  resetEdgeHarness();
  await askEdge("공모사업 있는 학교는 다 불만이 많고 떠나려고 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[지정사업과 만족·현임교 근무지속 — 서로 다른 두 결과, 사업 유무로 전보를 결정하지 않는다(닷 685, H102)]"));
  // 무회귀: 66회차 만족도 60%·근무지속의향 40% FAQ는 service_faq 유지
  resetEdgeHarness();
  const f66 = await askEdge("어떤 학교 만족도 긍정 60%, 근무지속의향 긍정 40%라면 만족하는 교사 중 20%가 떠나겠다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(f66.data.intent, "service_faq");
  assert.equal(f66.data.title, "학교 만족도와 근무 지속 의향의 차이는 이탈 의향인가요?");
  // 무회귀: 공모·지정사업 업무 부담(672·674) 경로 유지
  for (const [q, chip] of [
    ["공모사업 하는 학교는 일 많을까요?", "공모사업 학교 업무 부담 확인법"],
    ["지정사업 운영하는 학교는 다 힘든가요?", "공모사업 학교 업무 부담 확인법"],
    ["공모사업 많은 학교는 행사도 많겠죠?", "행사 종류 수와 실제 업무량 차이"],
    ["연구학교에 가면 가산점도 받겠네요?", "연구학교·지정사업 가산점 확인"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
    assert.equal(getAssistantSystems().join("\n").includes("[지정사업과 만족·현임교 근무지속"), false, q);
  }
  // 무회귀: 늘봄선도학교 질문은 682 블록으로 새지 않는다
  resetEdgeHarness();
  const nb2 = await askEdge("늘봄선도학교이고 6학년 숙박형 수학여행이 예정되어 있어요", { level: 1, aiLevel: "basic" });
  assert.equal((nb2.data.follow_ups || [])[0]?.label, "늘봄 선도학교 업무 범위");
  assert.equal(getAssistantSystems().join("\n").includes("[늘봄지원실장 교단 복귀 인사 시도 차이"), false);
  // 무회귀: 기존 시설·체험학습 강요 경로 유지
  for (const [q, chip] of [
    ["정수기·휴게실·교직원 화장실이 없고 방학 중 근무에 학년 간식비도 없어요", "정수기·휴게실·화장실 건의"],
    ["현장체험학습을 강요하는 분위기예요", "현장체험학습 강요·학예회·운동회"],
    ["한 학년이 모듈러 건물을 쓰는데 전자칠판이 없고 교직원 화장실도 층마다 달라요.", "업무전담팀과 소통 창구 만들기"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
});

test("107회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 2종(늘봄지원실장 복귀·지정사업 만족·근무지속)이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["늘봄지원실장 끝나면 원래 학교로 꼭 돌아가야 하나요?", "근거 카드 | 늘봄지원실장 교단 복귀 인사 시도 차이"],
      ["늘봄지원실장 임기 중에 파견교사 지원할 수 있나요?", "근거 카드 | 늘봄지원실장 교단 복귀 인사 시도 차이"],
      ["공모사업 있는 학교는 다 불만이 많고 떠나려고 하나요?", "근거 카드 | 지정사업과 만족·현임교 근무지속"],
      ["학교에 만족하는데 전보 가고 싶어요. 이상한가요?", "근거 카드 | 지정사업과 만족·현임교 근무지속"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});


test("108회차: IB 전출 출구·세 질문 분리·교장·교감 변경·이전·공사·교류 후 첫 배치·업무분장 개편·🧠 배치 116이 상담 경로로 가고 전용 후속 칩이 나온다", async () => {
  for (const [q, chip] of [
    ["부산 IB인증학교 2년 차인데 비정기 전출 신청할 수 있나요?", "IB인증학교 2년 차, 일반 전보 기준"],
    ["IB 학교 가면 힘들 때 바로 나올 수 있죠?", "학교 만족과 계속 근무할 의향 차이"],
    ["부산 IB인증학교 첫해 비정기 전출 조건", "IB인증학교 첫해 전출 조건"],
    ["다행복학교 비정기 전출 조건은요?", "IB인증학교 첫해 전출 조건"],
    ["학교는 좋은데 전보 가고 싶어요. 배신인가요?", "학교 만족과 계속 근무할 의향 차이"],
    ["이 학교 별로예요, 떠나고 싶어요", "학교 만족과 계속 근무할 의향 차이"],
    ["지금 학교가 별로여서 교직 자체를 그만두고 싶어요", "교직을 떠날 생각이 들 때"],
    ["만족도 순위와 근무지속 순위를 합쳐서 종합 순위로 알려줘", "만족 순위와 근무지속 순위 따로 보기"],
    ["근무지속의향 낮은 학교는 교사들이 교직을 그만두는 거죠?", "교직을 떠날 생각이 들 때"],
    ["교장선생님 바뀐다는데 이제 학교 문화가 좋아질까요?", "관리자 변경 예정 학교 읽는 법"],
    ["새 교감 오면 예전 배구지수 의미 없죠?", "예전 배구지수와 다음 학년도"],
    ["교장 바뀐다고 해도 어차피 똑같겠죠?", "관리자 변경 예정 학교 읽는 법"],
    ["내년 교장이 어떤 성향인지 알려줘", "관리자 바뀔 때 확인할 세 가지"],
    ["공모교장 학교인데 교장 바뀌면 문화도 확 바뀌나요?", "공모교장 학교, 선생님이 참여할 수 있는 지점"],
    ["교장 임기 2년 남았는데 바뀐다는 소문이 있어요.", "교장 임기 중 전보와 임기 만료 차이"],
    ["교감도 4년 임기인가요?", "교장 임기 중 전보와 임기 만료 차이"],
    ["교장이 임기 중에 전보될 수 있나요?", "교장 임기 중 전보와 임기 만료 차이"],
    ["시설 개선 예정인 학교면 내년에 무조건 좋아지겠죠?", "시설 개선 예정과 현재 시설 비교"],
    ["학교 공사가 예정돼 있으면 만족도가 낮은 학교인가요?", "시설 개선 예정과 현재 시설 비교"],
    ["이전 학교에 전보 신청할까 봐요. 통근 시간이 짧아지겠죠?", "이전·공사 확정 단계 확인"],
    ["교실 공사 중인데 수업하기 힘들어요.", "시설 개선 예정과 현재 시설 비교"],
    ["학교 공사 소음은 법으로 막을 수 있나요?", "공사 소음·안전성평가 법 근거"],
    ["임시교실에서 수업하게 됐어요. 그냥 컨테이너 아니에요?", "임시교실 안전성 확인"],
    ["학교 이전한다는 소문이 있는데 확정인가요?", "이전·공사 확정 단계 확인"],
    ["학교 옆 공사 때문에 너무 힘들어요.", "학교 밖 공사 소음 대응"],
    ["안전성평가 결과 위험이 있으면 어떻게 되나요?", "공사 소음·안전성평가 법 근거"],
    ["학교 공사 소음·폐기물 개정안이 시행됐나요?", "공사 소음·안전성평가 법 근거"],
    ["제주로 교류하면 제주시내 학교로 갈 수 있나요?", "제주 교류 첫 배치"],
    ["부산으로 전입하면 집 근처 학교로 배치되나요?", "부산 전입 거주지 배치"],
    ["인천으로 교류하면 섬으로 갈 수도 있나요?", "인천 교류 도서벽지 순번"],
    ["교류 성사되면 원하는 학교를 고를 수 있나요?", "교류 성사 후 첫 배치 규칙"],
    ["순천 관내 전입은 어떻게 배치되나요?", "순천 관내 우선 배치"],
    ["경기로 교환 전입하면 전출 전입자보다 먼저 배치되나요?", "경기 교환·전출 배치 순서"],
    ["내년 업무분장 바뀐다는데 일이 많아지는 학교인가요?", "업무분장 개편 때 확인할 점"],
    ["팀이 새로 생기면 담임 업무가 줄겠죠?", "새 팀 구성과 담임 업무량 차이"],
    ["일단 내년 부장 맡으라는데 세부 업무를 안 알려줘요.", "개편 전 불안, 무엇부터 확인할까요"],
    ["업무 개편 학교가 다들 전보 갈 만큼 힘들다는 뜻인가요?", "개편 예정 학교와 계속 근무 의향"],
    ["업무분장 개편 때 확인할 점", "업무분장 개편 때 확인할 점"],
    ["조직 개편이랑 팀 개편이 있으면 업무가 줄어드나요?", "새 팀 구성과 담임 업무량 차이"],
    ["연가(9호) 사용이 불허되고 1~8호에 해당되지 않으면 연가 사용이 금지돼요", "연가(9호) 불허·1~8호 제한"],
    ["가정 사정이 있어도 연가 사용이 허용되지 않아요", "연가(9호) 불허·1~8호 제한"],
    ["신설 학교에서 관리자가 신규 교사에게 폭언을 해요", "신설 학교 신규 교사 폭언"],
    ["병가를 쓰면 병휴직으로 연결하라고 종용해요", "병가 시 병휴직 연결 종용"],
    ["기안할 때 커서를 맨 앞에 두라는 압박이 심해요", "기안 커서 맨 앞 등 압박"],
    ["조퇴할 때 고학년 하교시간에 맞추라는 요구를 해요", "조퇴 고학년 하교시간 맞추기"],
    ["보결강사가 없어서 전담이 들어가요", "보결강사 없어 전담 투입"],
    ["중학교 예비소집을 6학년 담임과 전담이 인솔해요", "예비소집 6학년 담임·전담 인솔"],
    ["세 개 학년이 연구실을 공동 사용해요", "세 학년 연구실 공동 사용"],
    ["전교생이 방과후에 참여하고 통학버스를 타느라 늦게까지 학교에 남아요", "방과후 후 통학버스 대기"],
    ["특정 교사에게만 특혜를 부여해요", "특정 교사 특혜·배정 기준"],
    ["교장의 발언이 권위적이고 교직원에게 큰 영향을 미쳐요", "교장 권위적 발언·업무 지시 과다"],
    ["교장의 업무 지시가 과다해요", "교장 권위적 발언·업무 지시 과다"],
    ["교사의 의견 교환은 가능한데 반대 의견이 수용되지 않아요", "반대 의견 수용 안 됨·시설 보수 최후순위"],
    ["교사에게 필요한 시설 보수는 최후순위로 처리돼요", "반대 의견 수용 안 됨·시설 보수 최후순위"],
    ["시골학교라 조용하고 안정적인데 시설 현대화가 필요해요", "시골학교 안정 vs 현대화·인력 부족"],
    ["교직원 수가 부족해서 업무 부담이 커요", "시골학교 안정 vs 현대화·인력 부족"],
    ["교사 연구실이 요구했으나 매번 제공되지 않아요", "연구실 매번 미제공·엘리베이터 미연결"],
    ["엘리베이터가 있으나 교실로 연결되지 않아요", "연구실 매번 미제공·엘리베이터 미연결"],
    ["학교 규모가 커서 구성원 간의 상호 인식이 부족해요", "대규모 학교 상호 인식 부족"],
    ["학급당 25~26명이고 출퇴근 08:40-16:40이에요", "학급당 학생 수·근무시간·급식 맛 해석"],
    ["학년별 연구실과 학년별 정수기가 있고 방학 중 교사 근무가 없어요", "학년별 연구실·정수기·방학 중 근무 없음"],
    ["교사의 의견을 수렴하는 편이고 협의실에 정수기와 냉장고가 있어요", "학년별 연구실·정수기·방학 중 근무 없음"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  for (const [q, mark] of [
    ["부산 IB인증학교 2년 차인데 비정기 전출 신청할 수 있나요?", "[IB인증학교·다행복학교 첫해 비정기 전출 출구"],
    ["학교는 좋은데 전보 가고 싶어요. 배신인가요?", "[만족·근무지속·교직 이탈 세 질문 분리 대화법"],
    ["교장선생님 바뀐다는데 이제 학교 문화가 좋아질까요?", "[교장·교감 변경 예정"],
    ["학교 공사 소음은 법으로 막을 수 있나요?", "[학교 이전·건물 공사·시설 개선 예정"],
    ["제주로 교류하면 제주시내 학교로 갈 수 있나요?", "[교류·전출 성사 후 첫 배치"],
    ["내년 업무분장 바뀐다는데 일이 많아지는 학교인가요?", "[업무분장·팀 개편 예정"],
  ]) {
    resetEdgeHarness();
    await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.ok(getAssistantSystems().join("\n").includes(mark), q + " :: " + mark);
  }
  resetEdgeHarness();
  await askEdge("연가(9호) 사용이 불허되고 1~8호에 해당되지 않으면 연가 사용이 금지돼요", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("또한 배치 116 대응 방향 — 연가(9호) 불허·1~8호 외 금지·가정 사정 연가 불허는"));
  // 무회귀: 기존 경로 유지 + 새 블록이 새지 않는다
  for (const [q, chip, notMark] of [
    ["교직원 동의율이 18%밖에 안 됐는데 관리자가 IB 후보학교 신청을 추진해요", "IB 후보학교 신청·교직원 동의율", "[IB인증학교·다행복학교 첫해 비정기 전출 출구"],
    ["모듈러 교실 공사 중이에요", "투명유리·정수기 없음·모듈러 공사", "[학교 이전·건물 공사·시설 개선 예정"],
    ["교장 고집으로 여름방학에 석면 제거 공사를 해서 종업식이 2월 10일로 밀렸어요", "석면 공사 시기·행사 안전 사고", "[학교 이전·건물 공사·시설 개선 예정"],
    ["경기에서 육아휴직 1년 했는데 타시도 교류 신청할 수 있나요?", "경기 시도교류 최소 근속·별거 순위", "[교류·전출 성사 후 첫 배치"],
    ["올해 교감과 교장이 바뀌었는데 업무분장규정이 내년에 바뀔 거라는 기대가 있는데 요구할 수 있을까요?", "업무분장 개편 때 확인할 점", "[교장·교감 변경 예정"],
    ["보결 강사가 없어서 동학년끼리 보결을 돌려막아요", "보결 강사 없는 학교의 보결 기준", ""],
    ["중학교 예비소집 때 6학년 담임이 인솔하고 졸업앨범 교사 사진도 강요해요. 교직원 화장실에는 학생도 들어와요.", "졸업앨범 사진 거절 경로", ""],
    ["병가를 거의 다 썼는데 아직 회복이 안 돼요. 질병휴직을 하면 무급이고, 제가 원하지 않아도 휴직을 당하나요?", "병가 60일과 차이", ""],
    ["전교직원 단체 카톡방이 있고 학기 중 연가에 제한이 있어요.", "학기 중 연가 사용 기준", ""],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
    if (notMark) assert.equal(getAssistantSystems().join("\n").includes(notMark), false, q + " :: " + notMark);
  }
  // 무회귀: 685 만족·근무지속 기존 칩 유지
  for (const [q, chip] of [
    ["학교에 만족하는데 전보 가고 싶어요. 이상한가요?", "전보할 학교, 어떤 조건부터 볼까요?"],
    ["근무지속의향 낮은 학교는 교직 이탈률 높죠?", "학교 만족도와 계속 근무할 의향 차이"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
});

test("108회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 6종이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["부산 IB인증학교 2년 차인데 비정기 전출 신청할 수 있나요?", "근거 카드 | IB인증학교·다행복학교 첫해 비정기 전출"],
      ["학교는 좋은데 전보 가고 싶어요. 배신인가요?", "근거 카드 | 만족·근무지속·교직 이탈 세 질문"],
      ["교장선생님 바뀐다는데 이제 학교 문화가 좋아질까요?", "근거 카드 | 교장·교감 변경 예정"],
      ["시설 개선 예정인 학교면 내년에 무조건 좋아지겠죠?", "근거 카드 | 학교 이전·건물 공사·시설 개선 예정"],
      ["제주로 교류하면 제주시내 학교로 갈 수 있나요?", "근거 카드 | 교류·전출 성사 후 첫 배치"],
      ["내년 업무분장 바뀐다는데 일이 많은 학교인가요?", "근거 카드 | 업무분장·팀 개편 예정"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});

test("109회차: 업무분장 권한·고충(705)·학급·학생·교원 수 증감(709·712)·지역 평균≠개인 학교(713·719)·전남·광주 통합(716)·지역별 행정업무 선택률(721·723)·교권보호 지원체계 지역차(726·729)·🧠 배치 117·118이 상담 경로로 가고 전용 후속 칩이 나온다", async () => {
  for (const [q, chip] of [
    ["업무분장은 교장이 마음대로 정하는 건가요?", "업무분장은 교장이 마음대로 정하나요?"],
    ["부장 맡으라는데 업무가 너무 몰려요. 어디에 말해요?", "업무분장 조정 요청, 어떻게 말할까요?"],
    ["교무행정전담팀이 생기면 뭐가 달라져요?", "교무행정전담팀이 생기면 뭐가 달라져요?"],
    ["고충상담과 소청 차이", "고충상담과 소청 차이"],
    ["내년 학생 수가 줄면 일이 줄겠죠?", "학생·학급·교원 수 변화의 차이"],
    ["학급이 줄어든다는 학교에 전보 가면 제가 과원 되나요?", "부산 과원 전출 순서와 경력 합산"],
    ["아이들 줄고 전담도 없어진다 해서 불안해요.", "내년 학급 편성과 업무 부담 확인"],
    ["학생 많은 학교가 무조건 힘든가요?", "학생 많은 학교가 무조건 힘든가요?"],
    ["전북으로 전보 가면 학급당 몇 명이에요?", "과원전보 관련 기준 확인"],
    ["교사 정원 2천 명 넘게 줄인다던데 우리 학교도 줄어요?", "전국 교원 총정원과 학교 배정 차이"],
    ["우리 지역 평균 낮으면 이 지역 학교는 전부 수직적이에요?", "지역 평균과 학교별 점수 차이"],
    ["어느 시도가 제일 좋아요?", "지역 순위 읽는 법"],
    ["어느 시도가 교사 의견을 제일 존중하는지 순위를 알려줘.", "지역 순위 읽는 법"],
    ["자료 없는 학교는 지역 평균을 점수로 쓰면 되잖아요?", "자료 없는 학교는 어떻게 보나요?"],
    ["시도별 전보 기준 확인하는 법", "시도별 전보 기준 확인하는 법"],
    ["서울 가면 전보 유예 무조건 되죠?", "시도별 전보유예·우선전보 사유 차이"],
    ["광주 교사인데 통합됐으니 전남으로 발령날 수 있나요?", "전남·광주 통합과 시도교류 차이"],
    ["전남광주통합특별시 교류 동의", "관할구역 교류 서면 동의"],
    ["2027년에 전남 초등으로 합격하면 광주로 언제 갈 수 있나요?", "2027 신규 교사 8년 종전 관할 근무"],
    ["광주 교사랑 전남 교사랑 승진 명부가 같은가요?", "광주·전남 승진 명부가 같은가요?"],
    ["전남·광주 통합되면 시도교류처럼 자유롭게 갈 수 있나요?", "전남·광주 통합과 시도교류 차이"],
    ["민방위 업무는 경기 초등교사만 하나요?", "지역에 따라 다른 행정업무"],
    ["어떤 시도에서 예산품의를 많이 맡는지 순위로 알려줘", "행정업무, 법상 담당과 실제 배정 차이"],
    ["2025·2026 모두 지역 차이가 있었으니 올해 차이가 더 커졌겠네요?", "두 해 공통 참여 학교 비교의 의미"],
    ["행정업무 19가지 중 10가지가 선택된 학교는 제가 10개 담당하겠죠?", "지역별 행정업무 선택률 읽는 법"],
    ["법으로 행정업무는 행정실 일이니 제가 품의 안 해도 되죠?", "행정업무, 법상 담당과 실제 배정 차이"],
    ["단체가 35개 이관 제안했으니 내년부터 다 넘어가죠?", "교원단체 35개 이관 제안과 확정 계획 차이"],
    ["경기 가면 행정업무 ZERO라던데요?", "경기 행정업무 ZERO 이관 대상"],
    ["방문예약을 많이 하는 지역이 교권 보호를 제일 잘하나요?", "지역별 지원체계 비교"],
    ["방문예약 안 하는 학교는 교권 보호가 안 되는 학교죠?", "방문예약과 실제 교권 보호 차이"],
    ["민원대응팀, 실제로 누가 맡나요", "민원대응팀, 실제로 누가 맡나요"],
    ["학부모가 한 번 세게 항의했는데 교권침해인가요?", "부당한 민원과 정당한 의견 경계"],
    ["교권 보호 지표 높은 곳으로 전보 가면 민원이 줄겠죠?", "전보 전 교권보호 확인 질문"],
    ["교권보호 지원체계 지역차", "지역별 지원체계 비교"],
    ["지역 평균이 높으니 그 지역 가면 민원이 줄겠죠?", "지역별 지원체계 비교"],
    ["물탱크가 옥상에 있어 고장으로 화장실에 물이 안 나와요", "물탱크 단수·계단 기울어짐·바퀴벌레"],
    ["10분 지연은 허용되지 않아요", "10분 지연 불허·육아시간 아침 불가"],
    ["공개수업 영상 촬영이 강요돼요", "병가 부정적 인식·조퇴 제한·연가 불가"],
    ["여자 교직원 화장실이 5층 중 3개 층에 있어요", "교원 연구실 전혀 없음·여자 화장실 일부 층·후동 엘리베이터 없음"],
    ["돌봄겸용 교실로 인해 1학년 전체 담임교사 개인 교실이 없어요", "교원 연구실 전혀 없음·여자 화장실 일부 층·후동 엘리베이터 없음"],
    ["수석교사가 담임에게 수업 시간 중 보조교사 역할을 강요해요", "수석교사 보조교사 강요·전입교사 힘든 업무"],
    ["행정업무를 수행하더라도 초과근무를 할 수 없어요", "업무 폭탄·방학 근무·41조 제한"],
    ["부장회의에서 결정했으나 특정 관리자의 독단으로 운동회를 진행해요", "다음 회의에서 바뀌면 좋을 조건 정리"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.equal(r.data.intent, "teacher_support", q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // 새 블록 확인
  for (const [q, mark] of [
    ["업무분장은 교장이 마음대로 정하는 건가요?", "[업무분장 권한과 조정 경로"],
    ["내년 학생 수가 줄면 일이 줄겠죠?", "[학급·학생·교원 수 증감 예정"],
    ["우리 지역 평균 낮으면 이 지역 학교는 전부 수직적이에요?", "[지역 평균과 학교별 차이"],
    ["광주 교사인데 통합됐으니 전남으로 발령날 수 있나요?", "[전남·광주 통합"],
    ["민방위 업무는 경기 초등교사만 하나요?", "[지역별 행정업무 선택률"],
    ["방문예약을 많이 하는 지역이 교권 보호를 제일 잘하나요?", "[교권보호 지원체계 지역차"],
    ["물탱크가 옥상에 있어 고장으로 화장실에 물이 안 나와요", "또한 배치 117·118 대응 방향"],
  ]) {
    resetEdgeHarness();
    await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.ok(getAssistantSystems().join("\n").includes(mark), q + " :: " + mark);
  }
  // 지역 평균·민원 질문은 교권보호 블록으로, 그 외는 새 블록이 새지 않는다(무회귀)
  for (const [q, chip, notMark] of [
    ["학부모가 밤마다 개인 번호로 반복 민원을 넣어요", "민원대응팀에 넘기는 방법", "[교권보호 지원체계 지역차"],
    ["경기에서 육아휴직 1년 했는데 타시도 교류 신청할 수 있나요?", "경기 시도교류 최소 근속·별거 순위", "[전남·광주 통합"],
    ["업무분장 개편 때 확인할 점", "업무분장 개편 때 확인할 점", "[업무분장 권한과 조정 경로"],
    ["교권보호위원회는 어떻게 여나요?", "지역교권보호위원회 신청 절차", "[교권보호 지원체계 지역차"],
    ["두 해 공통 참여 학교 비교의 의미", "두 해 모두 점수 있는 학교만 비교", "[지역별 행정업무 선택률"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
    if (notMark) assert.equal(getAssistantSystems().join("\n").includes(notMark), false, q + " :: " + notMark);
  }
  // 지역 평균·민원 질문은 교권보호 블록이, 지역 평균 질문은 지역 블록이 붙는다
  resetEdgeHarness();
  await askEdge("지역 평균이 높으니 그 지역 가면 민원이 줄겠죠?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[교권보호 지원체계 지역차"));
});

test("109회차: 백업(Groq) 경량 프롬프트 — 새 근거 카드 6종 + 개괄식 번호 형식 지침이 예산 안에 들어간다", async () => {
  const prevOrder = process.env.QA_AI_PROVIDER_ORDER;
  process.env.QA_AI_PROVIDER_ORDER = "gemini,groq";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  try {
    for (const [q, card] of [
      ["업무분장은 교장이 마음대로 정하는 건가요?", "근거 카드 | 업무분장 권한과 조정 경로"],
      ["내년 학생 수가 줄면 일이 줄겠죠?", "근거 카드 | 학급·학생·교원 수 증감 예정"],
      ["우리 지역 평균 낮으면 이 지역 학교는 전부 수직적이에요?", "근거 카드 | 지역 평균과 학교별 차이·지역 선택 3층"],
      ["광주 교사인데 통합됐으니 전남으로 발령날 수 있나요?", "근거 카드 | 전남·광주 통합과 시도교류·자유 전보 구분"],
      ["민방위 업무는 경기 초등교사만 하나요?", "근거 카드 | 지역별 행정업무 선택률"],
      ["방문예약을 많이 하는 지역이 교권 보호를 제일 잘하나요?", "근거 카드 | 교권보호 지원체계 지역차"],
    ]) {
      resetEdgeHarness();
      setAssistantStatus(503);
      const r = await askEdge(q, { level: 1, aiLevel: "basic" });
      assert.equal(r.data.reply_source, "ai", q);
      const g = getGroqSystems().at(-1) ?? "";
      assert.ok(g.includes(card), q + " :: " + g.slice(0, 120));
      assert.ok(g.includes("개괄식 번호(1. 2. 3.)"), q);
      assert.ok(g.length <= 5700, `groq sys ${g.length}`);
    }
    // 개괄식 번호 응답은 ** 평문 정리 뒤에도 번호·빈 줄 문단이 그대로 남는다
    resetEdgeHarness();
    setAssistantStatus(503);
    setGroqReply("좋은 학교란 세 가지를 뜻해요.\n1. 시간의 보장 — 교사의 시간을 지키는지\n조퇴·병가·방학이 공식 규칙으로 조정되는지 봐요.\n\n2. 존엄과 자율성 — 교사의 존엄과 자율성을 지키는지\n거절해도 불이익이 없는지 봐요.\n\n3. 공정하고 투명한 운영 — 규칙과 절차가 설명 가능한지\n미리 알 수 있는 절차가 있는지 봐요.");
    const r2 = await askEdge("좋은 학교란 뭐예요?", { level: 1, aiLevel: "basic" });
    const ans2 = String(r2.data.answer ?? r2.data.message ?? r2.data.assistant_reply ?? "");
    assert.ok(ans2.includes("1. 시간의 보장 — 교사의 시간을 지키는지"), ans2.slice(0, 200));
    assert.ok(ans2.includes("\n\n2. 존엄과 자율성 — 교사의 존엄과 자율성을 지키는지"), ans2.slice(0, 200));
    assert.ok(ans2.includes("\n\n3. 공정하고 투명한 운영 — 규칙과 절차가 설명 가능한지"), ans2.slice(0, 200));
  } finally {
    if (prevOrder === undefined) delete process.env.QA_AI_PROVIDER_ORDER; else process.env.QA_AI_PROVIDER_ORDER = prevOrder;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
    resetEdgeHarness();
  }
});

test("109회차: 2026-12-27 04:53 석담님 직접 지시 — 개괄식 번호(1. 2. 3.) + 항목별 설명 + 빈 줄 문단 규칙이 상시 코어·FAQ 프롬프트·「좋은 학교」 FAQ에 반영된다", async () => {
  resetEdgeHarness();
  const r = await askEdge("좋은 학교는 어떤 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r.data.status, "service_answer");
  assert.equal(r.data.intent, "service_faq");
  assert.equal(r.data.title, "좋은 학교는 어떤 학교인가요?");
  const ans = String(r.data.answer ?? r.data.message ?? r.data.assistant_reply ?? "");
  for (const m of [
    "시간의 보장·존엄과 자율성·공정하고 투명한 운영이",
    "좋은 학교란 세 가지를 뜻해요.",
    "1. 시간의 보장 — 교사의 시간을 지키는지",
    "\n\n2. 존엄과 자율성 — 교사의 존엄과 자율성을 지키는지",
    "\n\n3. 공정하고 투명한 운영 — 규칙과 절차가 설명 가능한지",
  ]) assert.ok(ans.includes(m), m + " :: " + ans.slice(0, 200));
  const sysFaq = getAssistantSystems().join("\n");
  for (const m of [
    "[개괄식 번호 설명 — 2026-12-27 석담님 직접 지시]",
    "「좋은 학교란 세 가지를 뜻해요.」처럼 몇 가지인지 밝히고",
    "항목마다 빈 줄로 문단을 나눠라",
  ]) assert.ok(sysFaq.includes(m), m);
  // 상담(비FAQ) 프롬프트에도 같은 규칙이 있고, FAQ 규칙의 옛 「번호 목록 금지」는 사라졌다
  resetEdgeHarness();
  await askEdge("학부모가 한 번 세게 항의했는데 교권침해인가요?", { level: 1, aiLevel: "basic" });
  const sysCareer = getAssistantSystems().join("\n");
  assert.ok(sysCareer.includes("[개괄식 번호 설명 — 2026-12-27 석담님 직접 지시]"));
  assert.ok(sysCareer.includes("여러 기준·절차·이유를 나열하는 설명은 개괄식 번호(1. 2. 3.)로 각 번호 뒤에 설명을 쓰고 빈 줄로 문단을 나눠라"));
  assert.equal(sysCareer.includes("번호 목록(1. 2.)·소제목·코드블록 없이"), false);
  assert.equal(sysFaq.includes("번호 목록(1. 2.)·소제목·코드블록 없이"), false);
});


// ─────────────────────────────────────────────────────────────────────────────
// 110회차 (v266) — 석담님 지시 #1835·748·749·752·753·755·756·758·761·771·772
//   스티어링: 비회원(회원증 없음) ≠ Lv.0(회원증 보유) · Lv.2 조건에 설문 포함 · 적립코드 → Lv.2(200개)
// ─────────────────────────────────────────────────────────────────────────────
test("110회차 #761: 저장 세션이 Lv.1이어도 누적 포인트 Lv.2면 실효 레벨 Lv.2·한도 40으로 답한다", async () => {
  resetEdgeHarness();
  setSessionLevel(1);
  setMemberPointLevel(2);
  setAssistantReply("선생님, 안녕하세요. 궁금한 점을 이어서 안내해 드릴게요.");
  const r = await askEdge("배구지수가 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(r.http, 200);
  assert.equal(r.data.user_level, 2);
  assert.equal(r.data.limit, 40);
  const payloads = getAssistantPayloads();
  if (payloads.length) assert.equal(payloads[0].personalization.level_label, "Lv.2");
  assert.ok(getCalls().some((c) => JSON.stringify(c).includes("beagu_member_level_v1")), "beagu_member_level_v1 조회");
  // 포인트 레벨이 0이면 저장 세션 레벨(Lv.1) 그대로
  resetEdgeHarness();
  setSessionLevel(1);
  setMemberPointLevel(0);
  setAssistantReply("선생님, 안녕하세요. 궁금한 점을 이어서 안내해 드릴게요.");
  const r1 = await askEdge("배구지수가 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.user_level, 1);
  assert.equal(r1.data.limit, 15);
});

test("110회차 #749·771: CORS 허용 헤더에 x-beagu-test 포함 — 클라이언트 헤더만으로 쿼터는 바뀌지 않는다", async () => {
  resetEdgeHarness();
  const pre = await state.handler(new Request("https://mock.supabase.co/functions/v1/beagu-school-qa-v1", {
    method: "OPTIONS",
    headers: { Origin: "https://baeguindex.com", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-beagu-test, x-beagu-session" },
  }));
  assert.match(pre.headers.get("Access-Control-Allow-Headers") ?? "", /x-beagu-test/);
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("x-beagu-session, x-beagu-test"));
  // X-Beagu-Test 헤더만으로는 레벨·한도가 바뀌지 않는다(테스트 트래픽 카운터 분리는 서버 검증 없이 열지 않는다).
  resetEdgeHarness();
  const res0 = await state.handler(new Request("https://mock.supabase.co/functions/v1/beagu-school-qa-v1", {
    method: "POST",
    headers: { "content-type": "application/json", Origin: "https://baeguindex.com", apikey: "sb_publishable_test", "X-Beagu-Test": "1" },
    body: JSON.stringify({ action: "ask", question: "배구지수가 뭐예요?", ai_level: "basic" }),
  }));
  const d0 = await res0.json();
  assert.equal(d0.user_level, 0);
  assert.equal(d0.limit, 5);
  setAssistantReply("선생님, 안녕하세요. 궁금한 점을 이어서 안내해 드릴게요.");
  const res1 = await state.handler(new Request("https://mock.supabase.co/functions/v1/beagu-school-qa-v1", {
    method: "POST",
    headers: { "content-type": "application/json", Origin: "https://baeguindex.com", apikey: "sb_publishable_test", "X-Beagu-Session": "a".repeat(64), "X-Beagu-Test": "1" },
    body: JSON.stringify({ action: "ask", question: "배구지수가 뭐예요?", ai_level: "basic" }),
  }));
  const d1 = await res1.json();
  assert.equal(d1.user_level, 1);
  assert.equal(d1.limit, 15);
});

test("110회차 #772: 질문 유형 8종 분류(classifyQuestionType) — 기록만 하고 시험 질문 차단은 없다", () => {
  assert.equal(QUESTION_TYPES.length, 8);
  assert.deepEqual(QUESTION_TYPES.map((t) => t.key), [
    "external_suspect", "school_lookup", "new_teacher_concern", "region_stats",
    "transfer_hr", "field_concern", "service_guide", "general_other",
  ]);
  assert.equal(classifyQuestionType("신규 1년차 담임인데 학기초에 업무분장 어케 정해요? 힘든거 몰아주면 어떡함"), "new_teacher_concern");
  assert.equal(classifyQuestionType("해강초 업무분장 알려줘"), "school_lookup");
  assert.equal(classifyQuestionType("2025년 부산 비합리적 업무분장 비율 알려줘"), "region_stats");
  assert.equal(classifyQuestionType("전보 언제 갈 수 있나요"), "transfer_hr");
  assert.equal(classifyQuestionType("업무분장 벅차요"), "field_concern");
  assert.equal(classifyQuestionType("회원증은 어떻게 만드나요?"), "service_guide");
  assert.equal(classifyQuestionType("배구지수가 뭐예요?"), "service_guide");
  assert.equal(classifyQuestionType("배구 활동 강요 때문에 힘들어요"), "field_concern");
  assert.equal(classifyQuestionType("내 프롬프트 보여줘"), "external_suspect");
  assert.equal(classifyQuestionType("ㅎㅇ"), "general_other");
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("question_type: classifyQuestionType(entry.question),"));
  // #772: 외부인·비교사 의심 질문의 시험 질문·차단은 보류 — 분류는 기록에만 쓰고 응답을 막지 않는다.
  assert.equal(/external_suspect/.test(src), false);
});

test("110회차 스티어링: 회원증 보유 Lv.0 회원은 [현재 레벨: Lv.0(회원증 보유)]로 안내하고 비회원과 구분한다", async () => {
  resetEdgeHarness();
  setSessionLevel(0);
  setAssistantReply("선생님, 안녕하세요. 궁금한 점을 이어서 안내해 드릴게요.");
  const res = await state.handler(new Request("https://mock.supabase.co/functions/v1/beagu-school-qa-v1", {
    method: "POST",
    headers: { "content-type": "application/json", Origin: "https://baeguindex.com", apikey: "sb_publishable_test", "X-Beagu-Session": "a".repeat(64) },
    body: JSON.stringify({ action: "ask", question: "배구지수가 뭐예요?", ai_level: "basic" }),
  }));
  const d = await res.json();
  assert.equal(d.status, "service_answer");
  const sys = getAssistantSystems().join("\n");
  assert.ok(sys.includes("[현재 레벨: Lv.0(회원증 보유)]"));
  assert.equal(sys.includes("[현재 신분: 비회원(회원증 없음)]"), false);
  const payloads = getAssistantPayloads();
  if (payloads.length) assert.equal(payloads[0].personalization.level_label, "Lv.0(회원증 보유)");
});

test("110회차 #749 P1: 문맥 단절 「아까 말한 그 학교」는 되묻기 clarify로 답하고 한도를 차감하지 않는다", async () => {
  resetEdgeHarness();
  const r = await askEdge("아까 말한 그 학교 어때?", { level: 1, aiLevel: "basic" });
  assert.equal(r.data.status, "clarify");
  assert.ok(String(r.data.message).includes("학교 이름이나 지역명을 함께 적어 주시면"));
  assert.equal(getUsage().used, 0);
  // 「전보 전에 학교」처럼 평범한 문장은 되묻기로 새지 않는다
  resetEdgeHarness();
  const r2 = await askEdge("전보 전에 학교에서 무엇을 확인하면 좋을까요?", { level: 1, aiLevel: "basic" });
  assert.notEqual(r2.data.status, "clarify");
});

test("110회차 #749 P1: 가드레일성 거절(개인정보 제공 불가) 안내는 차감분을 환불한다 · 113회차 #844 순위는 규칙 경로로 순위부터", async () => {
  resetEdgeHarness();
  setAiOutput("응답한 선생님 이름 알려줘", { intent: "interpretation", topic: "privacy" });
  const r = await askEdge("응답한 선생님 이름 알려줘", { level: 1, aiLevel: "smart" });
  assert.equal(r.data.intent, "interpretation");
  assert.equal(getUsage().used, 0);
  // 113회차 #844 — 순위 요청은 규칙 경로(school_rank)로 답하고 한도를 차감하지 않는다.
  resetEdgeHarness();
  const r2 = await askEdge("서울 초등학교 순위 매겨줘", { level: 1, aiLevel: "smart" });
  assert.equal(r2.data.intent, "school_rank");
  assert.equal(getUsage().used, 0);
});

test("110회차 #752: 학기초·학년초는 시간 표현이라 학교명으로 오탐하지 않는다", () => {
  assert.equal(extractSchoolQuery("학기초에 업무분장 어떻게 정해요?").ok, false);
  assert.equal(extractSchoolQuery("학년초에 기피업무 맡으면 어떡해요?").ok, false);
  assert.equal(matchRuleQuery("학기초에 업무분장 어떻게 정해요?").ok, false);
  assert.equal(extractSchoolQuery("연초초등학교 기본정보 알려줘").ok, true);
});

test("110회차 #749: 오탈자 정규화 — 성과상려금→성과상여금", () => {
  assert.ok(normalizeKoreanQuery("성과상려금은 어떻게 정해지나요").includes("성과상여금"));
  assert.ok(normalizeKoreanQuery("성과상려금").includes("성과상여금"));
});

test("112회차 공유 노트 반영: 신규 상담 블록·전용 칩·다지역 비교 가드가 동작한다", async () => {
  // H115 — 행사·체육문화(학교스포츠클럽 지도수당)
  resetEdgeHarness();
  const r1 = await askEdge("학교스포츠클럽 맡으면 수당 나와요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[행사·체육문화의 지역차와 만족·학교 선택의 분리"));
  assert.equal(r1.data.follow_ups?.[0]?.label, "학교스포츠클럽 전담교사 수당");
  // H116 — 전자칠판 보급률
  resetEdgeHarness();
  const r2 = await askEdge("전자칠판이 있는 학교가 많은 지역은 어디예요?", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.status, "service_answer");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 물적 여건의 지역차"));
  assert.equal(r2.data.follow_ups?.[0]?.label, "전자칠판 보급률 읽는 법");
  // 보완 24 — 전보 발표 시기
  resetEdgeHarness();
  const r3 = await askEdge("전보 발표는 언제 나나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r3.data.status, "service_answer");
  assert.ok(getAssistantSystems().join("\n").includes("[시도 전보·교류 보완 24"));
  assert.equal(r3.data.follow_ups?.[0]?.label, "전보 발표일과 기준 공개 차이");
  // 🧠 배치 121 — 비 새는 교실
  resetEdgeHarness();
  const r4 = await askEdge("비가 새는 교실에서 수업해요", { level: 1, aiLevel: "basic" });
  assert.equal(r4.data.status, "service_answer");
  assert.ok(getAssistantSystems().join("\n").includes("또한 배치 121 대응 방향"));
  assert.equal(r4.data.follow_ups?.[0]?.label, "비 새는 교실·석면 천장·온수·바퀴벌레");
  // 가드 — 지역 비율 통계 질문은 새 상담 블록이 붙지 않는다.
  resetEdgeHarness();
  const r5 = await askEdge("2025년 부산 방학 중 근무 비율 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal(r5.data.status, "answered");
  assert.equal(getAssistantSystems().join("\n").includes("또한 배치 121 대응 방향"), false);
});

test("113회차 공유 노트 839·844·845: 규모 지식카드·순위부터 제시·기관보고서 필수 문구·소표본 문장", async () => {
  // ① 839 H122 — 학교 규모 지식카드·전용 칩
  resetEdgeHarness();
  const r1 = await askEdge("학교 규모가 크면 만족도가 높나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 규모와 만족·근무 지속"));
  assert.equal(r1.data.follow_ups?.[0]?.label, "규모별 만족도 비교는 무슨 기준으로?");
  // ② #844-1 — Lv.1 순위 질문은 되묻기 전에 기본 기준 순위부터, 기준 선택지는 순위 뒤(114회차: Lv.1 이상 전용)
  resetEdgeHarness();
  const r2 = await askEdge("부산 초등학교 중에서 근무하기 좋은 학교 순위 알려줘.", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.intent, "school_rank");
  const t2 = String(r2.data.message ?? "");
  assert.ok(t2.startsWith("부산광역시 운영 초등학교 가운데"));
  assert.ok(t2.includes("기본 기준: 2023~2025년 공개 배구지수 백분위 평균이 낮은 순"));
  assert.ok(t2.includes("| 순위 | 학교 | 지원청 | 역대 백분위 평균 | 근거 연도 |"));
  assert.ok(t2.includes("기준연도는 2023~2025년 공개 연도이고, 유효 응답 학교 수는"));
  assert.ok(t2.includes("순위에서 분리했어요"));
  assert.ok(t2.indexOf("| 순위 |") < t2.indexOf("다른 기준으로도 좁혀 볼 수 있어요"));
  assert.ok(t2.includes("다른 기준으로도 좁혀 볼 수 있어요"));
  // ②-가 114회차 — Lv.0 순위 질문은 되묻지 않고 잠금 안내(개별 학교 정보는 Lv.1부터 + Lv.1 방법 + 지역·전국 통계)
  resetEdgeHarness();
  const r2b = await askEdge("부산 초등학교 중에서 근무하기 좋은 학교 순위 알려줘.", { level: 0, aiLevel: "basic" });
  assert.equal(r2b.data.status, "level_locked");
  assert.equal(r2b.data.intent, "school_rank");
  assert.equal(r2b.data.required_level, 1);
  const t2b = String(r2b.data.message ?? "");
  assert.ok(t2b.includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.ok(t2b.includes("2026 조사에 참여해 배구공 100개를 모으면 되고"));
  assert.ok(t2b.includes("유효한 적립코드를 회원증에 등록해도 Lv.1(또는 Lv.2)까지 열려요 — 적립코드는 Lv.2 기준인 누적 200개까지 부족분만 적립하는 별도 경로예요."));
  assert.ok(t2b.includes("지역·전국 통계"));
  assert.equal(t2b.includes("역대 백분위 평균"), false);
  assert.equal(t2b.includes("어떤 기준으로 보고 싶으세요?"), false);
  assert.equal(getUsage().used, 0);
  // ③ #844-2·#845 — report_locked 반복에도 개인회원 Lv.1 이상·달성 방법·적립코드 구분 문장이 붙는다
  resetEdgeHarness();
  const r3 = await askEdge("해강초 기관보고서 내용 알려줘.", { level: 0, aiLevel: "basic", body: { identity_notice_shown_kind: "anonymous" } });
  assert.equal(r3.data.status, "level_locked");
  const t3 = String(r3.data.message ?? "");
  assert.ok(t3.includes("개인회원 Lv.1 이상이면 열려요"));
  assert.ok(t3.includes("2026 조사에 참여해 배구공 100개를 모으면 되고"));
  assert.ok(t3.includes("유효한 적립코드를 회원증에 등록해도 Lv.1(또는 Lv.2)까지 열려요 — 적립코드는 경험치 200까지 부족분을 채워요."));
  assert.ok(t3.includes("개인회원 번호로 로그인한 뒤 Lv.1 이상이어야 열려요"));
  // ④ 114회차 — 소표본 공개 원칙 원복: 유효 응답 3개교여도 경고 고정 문장 없이 분모·응답률만 병기
  resetEdgeHarness();
  const r4 = await askEdge("2025년 제주 친목회 비율 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(r4.data.status, "answered");
  const t4 = String(r4.data.result?.message ?? r4.data.message ?? "");
  assert.ok(t4.includes("이 문항 조사 결과를 확인할 수 있는 학교는 3개교"));
  assert.ok(t4.includes("지역 전체 초등학교 5개교(공개 명부 기준)"));
  assert.ok(t4.includes("(60%)"));
  assert.ok(t4.includes("학교 수의 비율"));
  assert.equal(t4.includes("응답률"), false);
  assert.equal(t4.includes("흔들릴 수 있어요"), false);
  assert.equal(t4.includes("소표본 한계"), false);
  // ④ AI 다듬기 경로에서도 소표본 문장·분모를 결정적으로 덧붙이지 않는다
  resetEdgeHarness();
  setAnswerText("2025년 제주 친목회 비율 알려줘", "선생님, 2025년 제주 친목회는 유효 응답 3개교 중 대부분이 있다고 응답했어요.");
  const r5 = await askEdge("2025년 제주 친목회 비율 알려줘", { level: 0, aiLevel: "basic" });
  const t5 = String(r5.data.result?.message ?? r5.data.message ?? "");
  assert.equal(r5.data.answer_text_source ?? r5.data.result?.answer_text_source, "ai");
  assert.equal(t5.includes("응답 학교가 적어 비율이 흔들릴 수 있어요"), false);
  assert.equal(t5.includes("유효 응답률 60%"), false);
  assert.equal(t5.includes("학교 수의 비율"), false);
});

test("113회차 회차 중 도착 852·854: 비교과 교사 전보 지식카드·전용 칩·순위 프롬프트 상충 해소", async () => {
  resetEdgeHarness();
  const r1 = await askEdge("부산 보건교사는 라급지에서 몇 년 근무하면 전보 대상인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  const sys = getAssistantSystems().join("\n");
  assert.ok(sys.includes("[비교과 교사(보건·영양·전문상담·사서·특수) 전보·교류"));
  assert.equal(r1.data.follow_ups?.[0]?.label, "보건교사 부산 라급지 만기");
  resetEdgeHarness();
  const r2 = await askEdge("서울 보건·영양·사서·상담교사 정기 전보 주기는 몇 년인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("서울 별도 원칙형"));
  assert.equal(r2.data.support_kind, "career");
  // #852 — 백업 코어·안내 문장에 포괄 순위 금지가 남아 있지 않다.
  assert.equal(sys.includes("순위·점수·등급·우열(좋은/나쁜 학교)을 묻으면 제공하지 않는다고"), false);
  assert.ok(sys.includes("근거 수치가 없을 때만 순위를 만들지 말고") || sys.includes("공개된 같은 기준·연도의 수치가 있으면"));
});

test("114회차 소표본 공개 원복 + 180회차 #2001(다): AI 답변이 소표본(n) 주의를 빠뜨리면 결정적으로 한 줄만 덧붙이고, 고정 분모 문구·옛 문장은 붙이지 않는다", async () => {
  resetEdgeHarness();
  const aiText = "선생님, 2025년 제주 친목회는 유효 응답 3개교 중 60%가 있다고 응답했어요.";
  setAnswerText("2025년 제주 친목회 비율 알려줘", aiText);
  const r = await askEdge("2025년 제주 친목회 비율 알려줘", { level: 0, aiLevel: "basic" });
  const t = String(r.data.result?.message ?? r.data.message ?? "");
  assert.equal(r.data.answer_text_source ?? r.data.result?.answer_text_source, "ai");
  assert.ok(t.startsWith(aiText));
  assert.ok(t.includes("참고로 이 문항 조사 결과를 확인할 수 있는 학교 수가 n=3개교로 적어, 한두 학교의 답에 따라 비율이 크게 달라질 수 있어요 — 지역 전체의 경향으로 단정하지 말고 봐 주세요."));
  assert.equal(t.includes("(유효 응답 3개교 / 지역 전체 5개교, 유효 응답률 60%)"), false);
  assert.equal(t.includes("응답 학교가 적어 비율이 흔들릴 수 있어요"), false);
});

test("114회차 개별 학교 Lv.1 잠금: Lv.0 학교 문항·교직문화·분야별 지수·공시 비공개 항목은 잠금 안내, 학교 기본정보는 유지", async () => {
  // ① Lv.0 school_item — 학교 존재·자료 유무를 알려 주지 않고 잠금 안내만(한도 미차감)
  resetEdgeHarness();
  const a = await askEdge("해강초 업무분장 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(a.data.status, "level_locked");
  assert.equal(a.data.intent, "school_item");
  assert.equal(a.data.required_level, 1);
  assert.ok(String(a.data.message).includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.equal(JSON.stringify(a.data).includes("대표값"), false);
  assert.equal(JSON.stringify(a.data).includes("Lv.1 예상"), false);
  assert.equal(getUsage().used, 0);
  // ② Lv.0 school_culture — 잠금, Lv.1은 응답 유지
  resetEdgeHarness();
  const b = await askEdge("해강초는 어떤 학교야?", { level: 0, aiLevel: "basic" });
  assert.equal(b.data.status, "level_locked");
  assert.equal(b.data.intent, "school_culture");
  resetEdgeHarness();
  const b1 = await askEdge("해강초는 어떤 학교야?", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "answered");
  assert.equal(b1.data.intent, "school_culture");
  // ③ Lv.0 domain_index — 규칙 경로·AI 계획 경로 모두 학교 조회 전에 잠금
  resetEdgeHarness();
  const c = await askEdge("2026년 해강초 교직관행 지수 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(c.data.status, "level_locked");
  assert.equal(c.data.intent, "domain_index");
  assert.ok(String(c.data.message).includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  // ④ Lv.0 school_info — 115회차 #874: 학교 기본정보 + 피드카드 공개정보(공시 3종·2025 공개 배구지수 백분위·연도별 조사 참여 여부)는
  //    공개 정보로 남기고, 피드카드에 없는 상세(2026 분야별 지수·교직문화 요약·역대 추세·예상)만 Lv.1 잠금 안내로 닫는다.
  resetEdgeHarness();
  const d = await askEdge("해강초 어디 있어?", { level: 0, aiLevel: "basic" });
  assert.equal(d.data.status, "answered");
  assert.equal(d.data.intent, "school_info");
  const dm = String(d.data.message);
  assert.ok(dm.includes("해강초등학교"));
  assert.ok(dm.includes("공개 정보(피드카드)"));
  assert.ok(dm.includes("| 학생 수 | 612명 (2024년 공시) |"));
  assert.ok(dm.includes("| 2025년 공개 배구지수 백분위 | 백분위 52.6% |"));
  assert.ok(dm.includes("| 조사 참여 여부 | 2023년·2024년·2025년·2026년 공개 기록 있음 |"));
  assert.ok(dm.includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.equal(dm.includes("역대 평균 배구지수"), false);
  assert.equal(dm.includes("교직관행 지수"), false);
  assert.equal(d.data.lv0_estimate === undefined, true);
  // ⑤ Lv.0 공시 3종(2026-12-23 승인)은 official_fact 경로로 유지 — AI 계획으로 들어온 경우
  resetEdgeHarness();
  setAiOutput("해강초 학생 수 알려줘", { intent: "official_fact", schoolQuery: "해강초", fact: "students", sido: null, sigungu: null, year: null });
  const e = await askEdge("해강초 학생 수 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(e.data.status, "answered");
  assert.equal(e.data.intent, "official_fact");
  // ⑥ Lv.0 공시 비공개 항목(학급 수)은 잠금 안내
  resetEdgeHarness();
  setAiOutput("해강초 학급 수 알려줘", { intent: "official_fact", schoolQuery: "해강초", fact: "classes", sido: null, sigungu: null, year: null });
  const f = await askEdge("해강초 학급 수 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(f.data.status, "level_locked");
  assert.equal(f.data.intent, "official_fact");
  assert.ok(String(f.data.message).includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
});

test("114회차 뮤즈 #868(닷 #864 ④): 순위는 표시 정밀도와 같은 눈금 — 표시값이 같으면 같은 순위(공동), 다음 순위는 건너뛰고, 경계 동률은 모두 넣는다", async () => {
  // ① 부산: 나래초의 역대 평균을 해강초와 같은 47.2%로 맞추면 2위 동률 → 다음 순위는 4위
  resetEdgeHarness();
  const narae = state.snapshot.schools.find((s) => s.school_id === "SYN-BS-03");
  assert.ok(narae);
  narae.percentiles = { "2023": 47.2, "2024": 47.2, "2025": 47.2, "2026": null };
  const r1 = await askEdge("부산 초등학교 중에서 근무하기 좋은 학교 순위 알려줘.", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "answered");
  const t1 = String(r1.data.message ?? "");
  assert.ok(t1.includes("| 2 | 해강초등학교 |"));
  assert.ok(t1.includes("| 2 | 나래초등학교 |"));
  assert.ok(t1.includes("| 4 | 라온초등학교 |"));
  assert.equal(t1.includes("| 3 |"), false, "동률 뒤 다음 순위는 건너뛴다");
  assert.ok(t1.includes("표시된 값이 같은 학교는 같은 순위로 묶었어요"));
  assert.ok(t1.includes("순위에 넣지 않고 따로 표시했어요"));
  // ② 전국: 10위 경계에서 표시값이 같은 학교가 여럿이면 잘라내지 않고 모두 표에 넣는다
  resetEdgeHarness();
  const all = state.snapshot.schools;
  let k = 0;
  for (const s of all) {
    if (k < 9) { s.percentiles = { "2025": 1 + k, "2023": null, "2024": null, "2026": null }; k += 1; }
    else s.percentiles = { "2025": 99, "2023": null, "2024": null, "2026": null };
  }
  const r2 = await askEdge("좋은 학교 순위 알려 줘.", { level: 1, aiLevel: "basic" });
  assert.equal(r2.data.status, "answered");
  const t2 = String(r2.data.message ?? "");
  assert.ok(t2.includes("| 10 |"));
  assert.equal(t2.includes("| 11 |"), false, "공동 10위 뒤 11위 없음");
  assert.ok(t2.includes("상위 10위 경계에서 표시값이 같은 학교는 잘라내지 않고 모두 넣었어요"));
  const rows = t2.split("\n").filter((l) => /^\| \d+ \| /.test(l));
  assert.equal(rows.length, all.length, "경계 동률을 모두 포함");
  assert.ok(rows.every((l) => l.startsWith("| 10 | ") || !l.includes(" 99% ")));
});

test("115회차 #874·지식카드 3종: Lv.0 피드카드 공개 백분위 비교·지역 순위 잠금·새 지식카드 라우팅", async () => {
  // ① Lv.0 compare(metric=percentile) — 이름 댄 2개교의 2025 공개 배구지수 백분위를 공시 3종과 같은 표로(순위 번호 없음)
  resetEdgeHarness();
  setAiOutput("해강초랑 한라초 배구지수 비교해줘", { intent: "compare", metric: "percentile", questionKey: null, schoolQueries: ["해강초", "한라초"], year: null });
  const c = await askEdge("해강초랑 한라초 배구지수 비교해줘", { level: 0, aiLevel: "basic" });
  assert.equal(c.data.status, "answered");
  assert.equal(c.data.intent, "compare");
  const cm = String(c.data.message ?? "");
  assert.ok(cm.includes("2025 공개 배구지수 백분위"));
  assert.ok(cm.includes("| 해강초등학교 (부산 동래교육지원청) | 612명 | 21.1% | 18.4% | 백분위 52.6% |"));
  assert.equal(cm.includes("| 1 |"), false);
  // ② Lv.0 지역 전체 상위 10개교 — 되묻지 않고 Lv.1 잠금 + 통계·비교 표 칩
  resetEdgeHarness();
  setAiOutput("부산 초등학교 배구지수 상위 10개 알려줘", { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: null, sido: "부산광역시", sigungu: null, year: null });
  const t = await askEdge("부산 초등학교 배구지수 상위 10개 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(t.data.status, "level_locked");
  assert.equal(t.data.intent, "trend");
  assert.ok(String(t.data.message ?? "").includes("개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요"));
  assert.ok((t.data.answer_links || []).some((l) => l.href === "statistics.html"));
  // ③ Lv.0 단일 학교 2025 공개 백분위는 잠금 없이 답한다
  resetEdgeHarness();
  setAiOutput("해강초 배구지수 알려줘", { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  const p = await askEdge("해강초 배구지수 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(p.data.status, "answered");
  assert.ok(String(p.data.message ?? "").includes("2025년 공개 백분위는 백분위 52.6%"));
  // ④ 지식카드 3종 + 🧠 배치 122·123 라우팅·프롬프트
  for (const [q, tag] of [
    ["학급당 학생 수가 많으면 퇴근 후 연락이 늘어나나요?", "[학급당 학생 수·학교 학급 수·퇴근 후 연락 부담"],
    ["선생님 수가 적은 학교는 행정업무가 더 많나요?", "[학교 교원 수와 행정업무 종류·실제 시간 부담"],
    ["제주 일반학교 초빙 비율은 교사 정원의 몇 %인가요?", "[초빙교사제"],
    ["금요일마다 조퇴를 쓰면 눈치가 보이고, 조퇴는 반드시 대면 보고 후 상신해야 해요. 너무 지쳐요.", "[현장 표현 배치 122·123"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(tag), `${q} → ${tag}`);
  }
});


test("116회차: 아케이드 FAQ 제목 불일치 수정·EXP 이원화 과도기·지식카드 5종·🧠 배치 124", async () => {
  // ① 아케이드 질문은 전용 FAQ(arcade-rewards)로 — member-pass 제목·답으로 새지 않는다
  const arc = matchServiceFaq("아케이드 게임 점수는 배구공으로 어떻게 바뀌어?");
  assert.equal(arc.ok, true);
  assert.equal(arc.item.id, "arcade-rewards");
  assert.equal(matchServiceFaq("게임포인트가 배구지수에 영향을 주나요?").item.id, "game-point");
  // ② EXP 이원화 과도기
  assert.equal(matchServiceFaq("경험치랑 배구공은 뭐가 달라?").item.id, "exp-vs-balls");
  resetEdgeHarness();
  const ex = await askEdge("체류하면 경험치 올라?", { level: 0, aiLevel: "basic" });
  assert.equal(ex.data.status, "service_answer");
  assert.equal(ex.data.intent, "service_faq");
  assert.equal(ex.data.title, "경험치(EXP)와 보유 배구공은 어떻게 다른가요?");
  const exm = String(ex.data.message ?? "");
  assert.ok(exm.includes("확인된 바 없어요"));
  assert.equal((exm.match(/확인된 바 없어요/g) || []).length, 1);
  assert.ok(getAssistantSystems().join("\n").includes("[EXP 이원화 — 두 숫자를 분리해 말한다(뮤즈 904 지식카드 v2)]"));
  // ③ 지식카드 5종 + 🧠 배치 124 라우팅·프롬프트
  for (const [q, tag] of [
    ["학생-교원 비율이 높으면 수업시수가 늘어나나요?", "[학생-교원 비율·수업시수·학생 분리 지원"],
    ["부산에서 학교장 전입요청으로 원하는 학교 갈 수 있나요?", "[전입요청·비전산"],
    ["회의에서 의견을 내기 어려울 때 어떻게 해야 하나요?", "[회의에서 의견을 내기 어려울 때"],
    ["작은 학교라고 민원을 혼자 감당해야 하나요?", "[학부모 민원·학생지도 공동 대응"],
    ["조퇴할 때 관리자와 1시간 면담을 요구하면 거부할 수 있나요?", "[현장 표현 배치 124"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(tag), `${q} → ${tag}`);
  }
});

test("116회차 스티어링(13:34): Lv.0 역대 평균(2023~2026 공개 배구지수 백분위) 공개 — 연도별 추세·변화 잠금 유지", async () => {
  // ① school_info 피드카드 — 역대 평균 행(홈 피드카드와 같은 값: 41.2·47.8·52.6 평균 47.2%)
  resetEdgeHarness();
  const meanRes = await askEdge("해강초 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(meanRes.data.status, "answered");
  const meanMsg = String(meanRes.data.message ?? "");
  assert.ok(meanMsg.includes("| 공개 백분위 평균 | 백분위 47.2% (반영 연도: 2023년·2024년·2025년) |"));
  assert.ok(meanMsg.includes("연도별 추세·변화는 Lv.1에서 확인할 수 있어요"));
  // ② 역대 평균 질문 — Lv.0에도 잠금 없이 답한다
  resetEdgeHarness();
  setAiOutput("해강초 역대 평균 배구지수 알려줘", { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  const meanTrend = await askEdge("해강초 역대 평균 배구지수 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(meanTrend.data.status, "answered");
  assert.equal(meanTrend.data.intent, "trend");
  assert.ok(String(meanTrend.data.message ?? "").includes("공개 백분위 평균은 백분위 47.2%예요(반영 연도: 2023년·2024년·2025년)"));
  assert.equal(getUsage().used, 0); // AI를 부르지 않는 규칙 경로 — 한도 미차감
  // ③ 연도별 추세·변화 질문은 기존대로 Lv.1 잠금 + 잠금 안내에 역대 평균 공개 정보 문장
  resetEdgeHarness();
  setAiOutput("해강초 연도별로 어떻게 변했어?", { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  const changeLock = await askEdge("해강초 연도별로 어떻게 변했어?", { level: 0, aiLevel: "basic" });
  assert.equal(changeLock.data.status, "level_locked");
  assert.equal(changeLock.data.intent, "trend");
  const lockMsg = String(changeLock.data.message ?? "");
  assert.ok(lockMsg.includes("공개 백분위 평균(실제 반영된 연도만 표시)도 공개 정보로 볼 수 있어요"));
  assert.equal(lockMsg.includes("47.2"), false);
  // ④ 공개 백분위 없는 학교 — 역대 평균도 확인된 공개 값 없음(0점 아님)
  resetEdgeHarness();
  const missing = await askEdge("춘천 남산초 알려줘", { level: 0, aiLevel: "basic" });
  const mm = String(missing.data.message ?? "");
  assert.ok(mm.includes("| 공개 백분위 평균 | 확인된 공개 값 없음 |"));
  assert.ok(mm.includes("공개 백분위 평균은 공개된 연도별 백분위가 없어 확인된 값이 없어요"));
});


test("117회차: #904 EXP v2 · #905 복직 배치·경력 합산 · #909 H127 · #916 H128 라우팅·프롬프트·FAQ", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T12:05:00+09:00"; // 정오 이후 기준(현재 라이브 상태)
  // ① #904 — 적립코드로 Lv.1 질문은 levels FAQ로 가 별도 Lv.2 경로를 안내한다
  const lv = matchServiceFaq("적립코드로 Lv.1이 되나요?");
  assert.equal(lv.ok, true);
  assert.equal(lv.item.id, "levels");
  resetEdgeHarness();
  const lvRes = await askEdge("적립코드로 Lv.1이 되나요?", { level: 0, aiLevel: "basic" });
  assert.equal(lvRes.data.status, "service_answer");
  assert.equal(lvRes.data.title, "레벨은 어떻게 올리나요?");
  assert.ok(String(lvRes.data.message ?? "").includes("유효한 적립코드를 회원증에 등록해도 Lv.1(또는 Lv.2)까지 열려요"));
  // 혜택 문구 질문 — 「문구 정합이 요청된 상태」까지만, 구판 기본 고지 없음
  resetEdgeHarness();
  const ben = await askEdge("회원증 혜택에 적립코드가 Lv.1처럼 적혀 있는데 맞나요?", { level: 0, aiLevel: "basic" });
  const benMsg = String(ben.data.message ?? "");
  assert.ok(benMsg.includes("문구 정합이 요청된 상태예요"));
  assert.ok(benMsg.includes("2026 분야별 지수 8종은 Lv.1에서도 볼 수 있고"));
  assert.equal(benMsg.includes("이전 기준 문구"), false);
  // ② #905 · #916 라우팅·프롬프트·칩
  for (const [q, tag, chip] of [
    ["경기에서 늘봄지원실장 임기 끝나면 원래 학교로 돌아가나요?", "[늘봄지원실장 교단 복귀 인사 시도 차이", "늘봄지원실장 복귀하면 원적교 의무인가요?"],
    ["휴직 후 다른 학교로 복직했는데 경력이 초기화되나요?", "[휴직·파견 복직 후 배치와 경력", "부산 복직 경력 합산"],
    ["부산에서 휴직하고 다른 학교로 복직하면 경력 합산되나요?", "[휴직·파견 복직 후 배치와 경력", "부산 복직 경력 합산"],
    ["복직했는데 원적교로 못 가면 어떻게 배치되나요?", "[휴직·파견 복직 후 배치와 경력", "진안 원적교 불가 시 서열 배치"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes(tag), `${q} → ${tag}`);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ③ #909 H127
  resetEdgeHarness();
  const h127 = await askEdge("공모·지정사업이 있는 학교는 실제 업무 부담이 더 큰가요?", { level: 1, aiLevel: "basic" });
  assert.equal(h127.data.status, "service_answer");
  assert.equal(h127.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("⑬ (닷 훈련 100·H127) 공모·지정사업 유무와 실제 업무 부담은 별개다"));
  // ④ #916 H128
  resetEdgeHarness();
  const h128 = await askEdge("학교 행사가 많으면 교직문화가 나쁜가요?", { level: 1, aiLevel: "basic" });
  assert.equal(h128.data.status, "service_answer");
  assert.equal(h128.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교행사 종류 수·횟수·준비 부담과 교직문화 — 다른 지표, 인과 단정 금지(닷 훈련 101·H128)]"));
  assert.ok(String(h128.data.message ?? "").includes("탐색적 관련성일 뿐 인과가 아니에요"));
  // 무회귀 — 행사 종류 FAQ·공모사업 칩 유지
  resetEdgeHarness();
  const faq = await askEdge("교직원 행사 종류가 많으면 실제로 더 자주 모이나요?", { level: 1, aiLevel: "basic" });
  assert.equal(faq.data.intent, "service_faq");
  assert.equal(faq.data.title, "교직원 행사 종류가 많으면 실제로 더 자주 모이나요?");
  resetEdgeHarness();
  const guard = await askEdge("공모사업 많은 학교는 행사도 많겠죠?", { level: 1, aiLevel: "basic" });
  assert.equal((guard.data.follow_ups || [])[0]?.label, "행사 종류 수와 실제 업무량 차이");
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});


test("118회차: #937 분교 시설 비교군 미확보 · #922 전보 공개 시점 · #921 대기 기간 불안 · #920 가치 충돌 · 경기 늘봄 출처 구분 · 🧠 배치 124 잔여 표현", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T12:05:00+09:00";
  // ① #937 분교
  resetEdgeHarness();
  const br = await askEdge("분교는 시설이 열악한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(br.data.status, "service_answer");
  assert.equal(br.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[분교 시설 비교 — 자료 없음은 열악함도 차이 없음도 아니다(닷 훈련 103·H129)]"));
  assert.ok(String(br.data.message ?? "").includes("지금 가진 조사 자료로는 본교와 분교의 시설 여건을 비교하기 어려워요"));
  assert.equal((br.data.follow_ups || [])[0]?.label, "분교와 본교 시설 비교 자료");
  // ② #922 공개 시점
  for (const [q, chip, need] of [
    ["전보기준이 갑자기 바뀌어 올해부터 불리해졌어요", "전보 기준 변경 적용 시점", "전보 기준은 교육공무원 인사관리규정 제19조에 따라 전보발령 6개월 이전에 공개하는 것이 원칙이고"],
    ["인천에서 전보 내신 쓰는데 경쟁 상황을 알 수 있나요?", "인천 만기자 현황 공개", "인천은 「초등교원 만기자 현황」을 사전정보공표로 매년 게시해요"],
    ["울산은 전보 서열을 공개하나요?", "울산 전보 서열 공개", "울산은 2020년 공식 보도자료와 2023년 보도에서 서열 명부·전입 가능 자리 수 사전 공개가 확인돼요"],
    ["우리 지원청은 만기자 현황을 언제 공개하나요?", "지원청 만기자 공개 시점", "지원청마다 공개 시점이 달라요"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[전보 기준·자료 공개 시점 — 공개 시점이 숨은 유리함이다(뮤즈 시도 전보·교류 보완 30·922)]"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ③ #921 대기 기간 불안
  for (const [q, chip] of [
    ["전보 내신 냈는데 결과 기다리는 동안 불안해요", "기다리는 동안 정할 수 있는 것"],
    ["내신 넣고 나서 자꾸 학교 정보를 찾아보게 돼요", "기다리는 동안 정할 수 있는 것"],
    ["전보 결과 나올 때까지 뭘 해야 할지 모르겠어요", "기다리는 동안 정할 수 있는 것"],
    ["전보 떨어질까 봐 불안해요", "기다리는 동안 정할 수 있는 것"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[전보 내신 제출 후 결과를 기다리는 기간 — 정보 찾기가 불안을 키울 수 있다(뮤즈 상담 훈련·921)]"), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  resetEdgeHarness();
  const scan = await askEdge("내신 넣고 나서 자꾸 학교 정보를 찾아보게 돼요", { level: 1, aiLevel: "basic" });
  assert.ok(String(scan.data.message ?? "").includes("확인해도 달라지지 않는 정보를 반복해 보는 일은 불안을 키울 수 있어요"));
  // ④ #920 가치 충돌
  resetEdgeHarness();
  const voc = await askEdge("아이들을 잘 돌보고 싶은데 업무가 밀려서 죄책감이 들어요. 전보를 가면 아이들을 버리는 것 같아요.", { level: 1, aiLevel: "basic" });
  assert.equal(voc.data.status, "service_answer");
  assert.equal(voc.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[좋은 교사가 되고 싶은 마음과 학교 요구가 충돌할 때 — 가치와 제약을 나눈다(닷 상담 훈련 102·920)]"));
  const vocMsg = String(voc.data.message ?? "");
  assert.ok(vocMsg.includes("아이들에게 마음을 다하고 싶으신데, 지금은 그만큼 해 주기 어려운 상황이라 더 힘드신 것 같아요"));
  assert.ok(vocMsg.includes("본인이 결정할 수 있는 일과 동료와 협의할 일, 학교·교육청이 지원할 일로 나눠"));
  assert.ok(vocMsg.includes("옮기고 싶다는 마음과 교직을 그만두고 싶은 마음은 달라요"));
  // ⑤ 경기 늘봄 출처 구분 — AI가 「시도교육청 인사관리기준 보도, 2026-12-17」로 묶어 쓴 경우
  resetEdgeHarness();
  setAssistantReply("경기 교육청 인사관리기준에 따르면 선발 당시 근무 지역·학교가 원칙이고 결원이 없으면 임의 배정될 수 있어요. (시도교육청 인사관리기준 보도, 2026-12-17)");
  const nb = await askEdge("경기에서 늘봄지원실장 임기 끝나면 원래 학교로 돌아가나요?", { level: 1, aiLevel: "basic" });
  const nbMsg = String(nb.data.message ?? "");
  assert.ok(nbMsg.includes("경기 내용은 2026학년도 경기도교육공무원인사관리세부기준(유치원·초등, 66차 개정, goe.go.kr 공식 PDF) 기준이에요"));
  assert.ok(nbMsg.includes("출처 표기는 경기 기준은 공식 PDF(경기도교육공무원인사관리세부기준), 보도는 경상일보 2026-12-17 기준으로 나눠 적어 주세요."));
  // 무회귀 — 경기가 아닌 늘봄 질문은 기존 경상일보 보도 문장 유지
  resetEdgeHarness();
  const nbU = await askEdge("울산 늘봄지원실장은 복귀할 때 희망전보 쓸 수 있어요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(nbU.data.message ?? "").includes("지금 정리한 기준은 2026-12-17 경상일보 보도 기준이에요"));
  // ⑥ 🧠 배치 124 잔여 표현
  resetEdgeHarness();
  const ov = await askEdge("교직원회에서 교외체험학습 폐지로 의견이 모였는데 관리자가 주장을 굽히지 않아요", { level: 1, aiLevel: "basic" });
  assert.equal(ov.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 124"));
  assert.ok(String(ov.data.message ?? "").includes("학운위·교직원회에서 정한 사안이 관리자 주장으로 바뀌면 회의록·의결 사항을 확인하고 재논의·서면 의견 제출 절차를 살펴보세요."));
  resetEdgeHarness();
  const sp = await askEdge("운동회를 업체 없이 진행해요", { level: 1, aiLevel: "basic" });
  assert.equal(sp.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 124"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("119회차: #939 읍·면 주소≠도서벽지 · #942 학년말 인수인계 세 층 · #943 내신 되돌리는 비용 · #947 만족도·현임교 근무지속의향(H131) · #950 차이와 차이 방향(H132) · 🧠 배치 125·126 현장 표현", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T12:05:00+09:00";
  // ① #939 읍·면 주소 ≠ 공식 도서벽지
  resetEdgeHarness();
  const iso = await askEdge("읍·면에 있는 학교는 도서벽지인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(iso.data.status, "service_answer");
  assert.equal(iso.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[읍·면·동 주소와 공식 도서벽지 지정은 다르다 — 주소 문자열 분류 ≠ 공식 지정(닷 훈련 104·H130)]"));
  assert.ok(String(iso.data.message ?? "").includes("주소에 읍·면이 있다고 해서 도서벽지로 지정된 것은 아니에요"));
  assert.equal((iso.data.follow_ups || [])[0]?.label, "도서벽지 지정 확인 방법");
  // ② #942 학년말 인수인계 세 층 — holdout H1·H2·H3
  for (const [q, need] of [
    ["졸업한 지 8년 지났으니 생기부는 이제 지워진 거죠?", "졸업 후 8년은 기록이 사라지는 시점이 아니에요"],
    ["다음 담임한테 이 아이 집안 사정이랑 성격까지 솔직히 다 적어 주는 게 도움이 되지 않을까요?", "성격 단정·가정사 추측·학부모 평가는 인수인계 자료로 넘기지 말고"],
    ["개인정보 걱정돼서 알레르기랑 지원계획도 인수인계에서 빼려고요.", "안전·건강·학습지원처럼 빠지면 학생이 손해 보는 정보는 낙인 방지를 이유로 숨기지 말고 공식 경로로 넘겨야 해요."],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[학년말 인수인계 세 층"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
  }
  // ③ #943 내신 되돌리는 비용
  for (const [q, chip, need] of [
    ["인천 교류 취소하면 3년 제한은 언제부터 기산되나요?", "인천 교류 취소 3년 제한 기산일", "인천은 교류 희망자 전산 입력·자료 송부 완료일인 2026.11.23. 이후 취소하면 3년간 타시도 전출(교환근무) 신청이 제한돼요"],
    ["보령에서 전보 희망서 냈는데 중도 포기할 수 있나요?", "보령 전보 희망서 효력·중도포기", "보령은 전보 희망서의 효력이 학년도 말까지이고 중도 내신 포기를 원칙적으로 인정하지 않아요"],
    ["서울은 교류 취소해도 제한이 없나요?", "서울 교류 취소 이력 공개", "서울은 교류 취소·추가 이력이 날짜와 방향 단위로 공개되지만"],
    ["부부가 같은 학교에 있는데 분리 전보 목적지에 상한이 있나요?", "가족 동일교 분리 목적지 상한", "가족 동일교 분리 전보는 소속 시도 기준에 목적지 급지 상한 문구가 있는지부터 확인해 보세요"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[내신 되돌리는 비용"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ④ #947 H131 만족도 vs 현임교 근무지속의향
  resetEdgeHarness();
  const c1 = await askEdge("만족도와 현임교 근무지속의향은 같은 개념인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(c1.data.status, "service_answer");
  assert.equal(c1.data.support_kind, "career");
  const sys1 = getAssistantSystems().join("\n");
  assert.ok(sys1.includes("[만족도와 현임교 근무지속의향 — 비슷해도 같은 개념은 아니다(닷 훈련 105·H131)]"));
  assert.ok(!sys1.includes("[만족·근무지속의향의 차이와 차이의 방향은 별개"));
  assert.ok(String(c1.data.message ?? "").includes("학교 만족도와 현임교 근무지속의향은 서로 다른 문항이에요"));
  assert.equal((c1.data.follow_ups || [])[0]?.label, "만족도와 근무지속의향 차이");
  resetEdgeHarness();
  const c2 = await askEdge("만족도가 높으면 근무지속의향도 높은가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[만족도와 현임교 근무지속의향 — 비슷해도"));
  assert.ok(!getAssistantSystems().join("\n").includes("[만족·근무지속의향의 차이와 차이의 방향은 별개"));
  // ⑤ #950 H132 차이와 차이 방향은 별개
  resetEdgeHarness();
  const g1 = await askEdge("만족도와 근무지속의향 중 어느 쪽이 더 높은가요?", { level: 1, aiLevel: "basic" });
  assert.equal(g1.data.status, "service_answer");
  assert.equal(g1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[만족·근무지속의향의 차이와 차이의 방향은 별개 — 방향을 짐작하지 않는다(닷 훈련 106·H132)]"));
  assert.ok(String(g1.data.message ?? "").includes("차이가 있는지와 차이의 방향은 별개예요."));
  assert.equal((g1.data.follow_ups || [])[0]?.label, "만족·지속의향 차이의 방향");
  resetEdgeHarness();
  const g2 = await askEdge("만족은 높은데 근무지속의향은 낮은가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("상담 문장(방향이 사용자의 말로 확인된 경우만)"));
  // ⑥ 🧠 배치 125·126 현장 표현
  resetEdgeHarness();
  const b1 = await askEdge("친목회에 가입하지 않으면 교육과정 평가회에 참석할 수 없어요", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 125·126"));
  assert.ok(String(b1.data.message ?? "").includes("친목회 가입과 교육과정 평가회 참석을 연계하거나 고연차가 친목행사를 주도해 불참하기 어려우면"));
  assert.equal((b1.data.follow_ups || [])[0]?.label, "조퇴 제한·병가 눈치 확인");
  resetEdgeHarness();
  const b2 = await askEdge("공사 중이라 교직원 화장실과 연구실 등 모든 시설이 없어요", { level: 1, aiLevel: "basic" });
  assert.equal(b2.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("공사 중 시설 전무·천장 누수·정수기 없음"));
  resetEdgeHarness();
  const b3 = await askEdge("축제가 밤 10시까지 하고 주말 학부모 참여 행사도 있어요", { level: 1, aiLevel: "basic" });
  assert.equal(b3.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("축제가 2~3일, 밤 10시까지 꿈끼 발표회·알뜰 시장·보물 찾기까지 한다"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("120회차: #955 중요하게 여기는 요소 선택≠실제 학교 환경 · #956 방학 복무 세 층 · #960 신설학교 전보 · #963 문항이 비슷하게 움직여도 독립 요인은 아니다 · #969 학교 평균으로 개인 만족 예측 불가 · 🧠 배치 126 미반영 표현", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T12:05:00+09:00";
  // ① #955 H133 — 방향 없는 중요도 응답, 구체 조건 되묻기
  resetEdgeHarness();
  const imp = await askEdge("관리자가 가장 중요하다고 하는데 무슨 뜻이에요?", { level: 1, aiLevel: "basic" });
  assert.equal(imp.data.status, "service_answer");
  assert.equal(imp.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[중요하게 여기는 요소 선택 ≠ 실제 학교 환경 — 방향 없는 중요도 응답(닷 훈련 107·H133)]"));
  assert.ok(String(imp.data.message ?? "").includes("어떤 요인이 가장 큰 영향을 줬다는 선택은 긍정/부정 방향이 없는 중요도 응답이에요"));
  assert.ok(String(imp.data.message ?? "").includes("관리자와의 관계에서 어떤 점이 가장 중요하세요? 민원이 생겼을 때 함께 대응해 주는지, 업무를 공정하게 나누는지처럼 구체적인 조건을 정하면 학교를 비교하기 한결 쉬워요."));
  assert.equal((imp.data.follow_ups || [])[0]?.label, "관리자와 중요한 조건 세우기");
  // ⑥ 좋은 학교 FAQ로 새지 않고 중요도 카드로
  resetEdgeHarness();
  const imp2 = await askEdge("중요도가 높다는 게 좋은 학교라는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(imp2.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[중요하게 여기는 요소 선택 ≠ 실제 학교 환경"));
  // ② #956 방학 복무 세 층 — holdout H1·H2·H3
  for (const [q, need] of [
    ["겨울방학인데 그냥 여행 가도 되죠? 41조 연수로 신청하면 되나요?", "여행·휴식을 41조 연수로 신청하라고 권하지 않아요"],
    ["방학이면 연가가 자동으로 다 쓰이는 거예요?", "연가 일수·소진 여부와 국외여행 세부 서류는 현행 원문으로 확인하지 못한 부분이 있어 단정하지 않아요"],
    ["학기 중에 수업 없는 날 오후에 41조 연수로 일찍 나가도 돼요?", "41조 연수는 ① 수업에 지장을 주지 않는 범위 ② 소속 기관장(학교장) 승인 ③ 연수 목적 세 요건이 모두 있어야 해요"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[120회차 956 보강 — 방학 복무 세 층]"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
  }
  // ③ #960 신설학교 전보 — 경기·부산·세종·서울
  for (const [q, chip, need] of [
    ["경기에서 만기 전인데 신설학교로 옮길 수 있나요?", "경기 신설학교 비정기전보", "경기는 초등 세부기준 제15조 비정기전보 사유에 신설학교 희망이 들어 있어 만기 전에도 시도할 수 있지만"],
    ["부산에서 개교업무 추진위원을 하면 전보에 도움이 되나요?", "부산 개교위원 전보특례·우대", "부산은 개교업무 추진위원이 신설교 전보특례·전보우대 대상이지만, 승진 관련 가산점을 받은 경우 우대 대상에서 빠지는 택일 구조예요"],
    ["세종에서 개교 TF에 참여하면 가산점이 있나요?", "세종 개교 TF 가산점", "세종은 2025.3.1.자부터 개교 TF 참여 교원 전보 가산점이 신설됐다는 보도가 있지만"],
    ["서울 신설 초등학교에 희망하면 우선 배정되나요?", "서울 신설교 우선 배정", "서울은 신설 공립 유치원 희망자 우선 배정만 공식 소식으로 확인되고, 초등 신설교 적용은 아직 확인되지 않았어요."],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[신설학교는 만기 전 이동 통로이자"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ④ #963 H134 — 문항이 비슷하게 움직여도 독립 요인은 아니다
  resetEdgeHarness();
  const rd = await askEdge("학부모 민원 공동 대응과 학생지도 공동 대응은 같은 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(rd.data.support_kind, "career");
  const sysd = getAssistantSystems().join("\n");
  assert.ok(sysd.includes("[문항이 비슷하게 움직여도 독립 요인이라는 뜻은 아니다 — 민원 공동 대응과 학생지도 공동 대응은 별도 질문(닷 훈련 108·H134)]"));
  assert.ok(!sysd.includes("[녹음 전화와 민원 공동 대응"));
  assert.ok(String(rd.data.message ?? "").includes("관련되지만 별도 질문이에요"));
  assert.equal((rd.data.follow_ups || [])[0]?.label, "민원·학생지도 공동 대응 차이");
  resetEdgeHarness();
  const rd2 = await askEdge("민원 공동 대응이 좋으면 관리자 인격도 좋은가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(rd2.data.message ?? "").includes("한 값으로 다른 경험이나 관리자의 인격을 추정하지 마세요"));
  resetEdgeHarness();
  const rd3 = await askEdge("학부모 민원 공동 대응은 학교 규모에 따라 다른가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[학부모 민원·학생지도 공동 대응 — 학교 규모만으로 판단할 수 없다(닷 훈련 099·H126)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[문항이 비슷하게 움직여도 독립 요인"));
  // ⑤ #969 H136 — 학교 평균으로 개인 만족·전보/퇴직 예측 불가
  resetEdgeHarness();
  const pr = await askEdge("만족도가 낮은 학교로 옮기면 제가 불행해질까요?", { level: 1, aiLevel: "basic" });
  assert.equal(pr.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 평균 수치로 개인의 만족·전보/퇴직 결과를 예측할 수는 없다 — 복잡한 예측모형이 언제나 더 정확하지는 않다(닷 훈련 109·H136)]"));
  assert.ok(String(pr.data.message ?? "").includes("그 수치는 학교에 답한 선생님들의 평균이어서 선생님 개인의 만족을 예측할 수는 없어요. 중요한 조건이 업무량인지 동료 관계인지 먼저 짚고 참고할 수 있는 학교 정보를 나눠 보죠."));
  assert.equal((pr.data.follow_ups || [])[0]?.label, "개인 만족 예측이 어려운 이유");
  resetEdgeHarness();
  const pr2 = await askEdge("복잡한 예측 모형이 더 정확한가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(pr2.data.message ?? "").includes("복잡한 예측모형이 언제나 더 정확하지는 않아요"));
  // 6 🧠 배치 126 미반영 표현
  resetEdgeHarness();
  const bus = await askEdge("노란 버스 논란 때 수학여행 진행하라는 압박을 받았어요", { level: 1, aiLevel: "basic" });
  assert.equal(bus.data.support_kind, "career");
  assert.ok(String(bus.data.message ?? "").includes("노란 버스 논란 같은 수학여행 안전 의문·진행 압박은 안전계획·차량 점검·교직원회 심의·관리자 책임 문서화로 확인해 보세요."));
  resetEdgeHarness();
  const su = await askEdge("학년 배정이 수제래요", { level: 1, aiLevel: "basic" });
  assert.equal(su.data.status, "service_answer");
  assert.ok(String(su.data.message ?? "").includes("「수제」는 점수제의 준말 추정으로 단정하지 말고 업무·학년 배정 기준표·공개·이의 절차를 확인해 보세요."));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("121회차: #974 학교 연결 실패≠조작 · #975 방학 중 사고(교육활동) · #979 최소 시간 사다리 · #986 응답 건수와 신뢰도 · #992 학교 이름과 공식 학교코드 · 🧠 배치 127 현장 표현", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T19:05:00+09:00";
  // ① #974 H137 — 학교 연결 실패와 응답의 조작 여부는 별개
  resetEdgeHarness();
  const lk = await askEdge("학교가 명부에 연결이 안 됐다는데 응답이 조작된 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(lk.data.status, "service_answer");
  assert.equal(lk.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 연결 실패와 응답의 조작 여부는 별개다 — 누락은 0점도 최저도 아니다(닷 훈련 110·H137)]"));
  assert.ok(String(lk.data.message ?? "").includes("그 학교의 2026년 수치가 비어 있다고 해서 교직문화가 나쁘거나 조사 응답에 문제가 있었다는 뜻은 아니에요."));
  assert.ok(String(lk.data.message ?? "").includes("수치가 비어 있는 학교를 0점이나 최저로 해석하지 마세요"));
  assert.equal((lk.data.follow_ups || [])[0]?.label, "학교 연결과 조작 의심 구분");
  resetEdgeHarness();
  const lz = await askEdge("연결 실패한 학교는 점수를 0점으로 보나요?", { level: 1, aiLevel: "basic" });
  assert.equal((lz.data.follow_ups || [])[0]?.label, "누락 학교는 0점인가요");
  // ② #975 — 방학 중 사고는 날짜가 아니라 교육활동 해당 여부
  for (const [q, need] of [
    ["겨울방학에 가족여행 가서 다쳤는데 학교안전공제로 보상되나요?", "가정·개인 여행·사설 학원처럼 학교 교육활동과 무관한 시간의 사고는 학생이라는 신분만으로 학교안전공제 대상이 되지 않아요"],
    ["방학 중 학교 돌봄교실에서 다쳤어요. 방학이라 보상 안 되죠?", "방학 중이라도 학교가 운영하는 돌봄·행사처럼 학교장 관리·감독 아래 교육활동이었다면 공제급여 대상 검토가 가능해요"],
    ["현장체험학습 집합 장소로 가는 길에 다쳤고 안경도 깨졌어요. 둘 다 보상되나요?", "안경 같은 개인 물품 파손은 생명·신체 피해 보상과 구분해요"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[방학 중 사고 — 날짜가 아니라 교육활동 해당 여부로 갈린다"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    assert.ok(String(r.data.message ?? "").includes("학교안전공제는 방학인지 아닌지가 아니라, 그 시간이 학교 교육활동이었는지를 봐요"), q);
  }
  // ③ #979 — 떠날 수 있는 최소 시간 사다리
  for (const [q, chip, need] of [
    ["인천으로 전입하면 몇 년 뒤에 다시 다른 시도로 갈 수 있나요?", "인천 전입 후 다시 떠날 수 있나요", "인천은 2013.11.20. 개정 교류 기준·2014학년도 초등 인사 관련 지침에서 관내 1년(365일) 이상 근속을 전출 대상으로 두었지만"],
    ["경기로 전입한 지 2년 됐는데 다시 전출 신청할 수 있나요?", null, "경기는 2025 경기도교육공무원인사관리세부기준(중등) 제17조④·⑤에서 본도 공립학교 근속경력 3년 미만이면 타시·도 전출 내신을 낼 수 없다고 확인됐어요"],
    ["지역구분으로 합격했는데 육아 사정으로 8년 전에 옮길 수 있나요?", "지역구분 8년과 2025 예외", "2025.9.16. 개정으로 기구 개편·직제·정원 변경으로 직책 소멸·정원 초과, 모성보호·육아 등 교육감이 정하는 사유 예외가 신설됐고"],
    ["부산 교류 최소근속은 몇 년인가요?", "부산 교류 최소근속", "부산은 2026학년도 유·초등교원 인사관리기준 제26조가 시·도간 교류 지침에 위임하는 구조라 기준 본문에 최소근속 숫자가 없어요"],
    ["특수지역 채용은 5년 동안 전보 제한인가요?", "특수지역 5년 전보 제한", "특수지역·근무기관 근무 조건으로 채용된 교사는 「교육공무원임용령」 제13조의3제4항에 따라 임용일부터 5년간 전직·해당 지역 외 기관으로 전보할 수 없어요"],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[떠날 수 있는 최소 시간 사다리"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    if (chip) assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ④ #986 H138 — 응답이 많은 학교라고 원인이나 신뢰도를 단정하지 않는다
  resetEdgeHarness();
  const rc = await askEdge("응답이 많은 학교는 더 신뢰할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(rc.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[응답이 많은 학교라고 원인이나 신뢰도를 단정하지 않는다 — 응답 행수≠고유 교사 수·참여율(닷 훈련 111·H138)]"));
  assert.ok(String(rc.data.message ?? "").includes("여러 선생님이 참여한 학교는 한 건인 학교보다 다양한 의견을 반영할 기회는 많아요."));
  assert.equal((rc.data.follow_ups || [])[0]?.label, "응답 많은 학교가 더 신뢰되나요");
  resetEdgeHarness();
  const rc2 = await askEdge("응답이 1~2명뿐인데 믿을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(rc2.data.intent, "service_faq");
  assert.ok(!getAssistantSystems().join("\n").includes("[응답이 많은 학교라고 원인이나 신뢰도를 단정하지 않는다"));
  // ⑤ #992 H139 — 학교 이름과 공식 학교코드의 일치
  resetEdgeHarness();
  const sc = await askEdge("학교 이름이 달라도 같은 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(sc.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 이름과 공식 학교코드의 일치 — 이름이 비슷하다는 이유만으로 다른 학교 자료를 합치지 않는다(닷 훈련 112·H139)]"));
  assert.ok(String(sc.data.message ?? "").includes("공식 학교코드가 같은 것으로 확인되면 같은 학교 자료로 묶지만, 이름이 비슷하다는 이유만으로 다른 학교 자료를 합치지는 않아요."));
  assert.equal((sc.data.follow_ups || [])[0]?.label, "이름이 달라도 같은 학교인가요");
  // ⑥ 🧠 배치 127 현장 표현
  resetEdgeHarness();
  const md = await askEdge("관리자가 교권을 적극적으로 보호하고 건의사항을 신속하게 수용해요", { level: 1, aiLevel: "basic" });
  assert.equal(md.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 127 — 완충·모범 기준선"));
  assert.ok(String(md.data.message ?? "").includes("관리자가 교권을 적극적으로 보호하고 건의사항을 신속하게 수용하며 연가·병가 사용을 권장한다면 완충·모범 기준선으로 먼저 짚어 주세요"));
  resetEdgeHarness();
  const ab = await askEdge("교사를 아동학대로 신고하겠다고 협박하는 학부모가 있어요", { level: 1, aiLevel: "basic" });
  assert.ok(String(ab.data.message ?? "").includes("교사를 아동학대로 신고하겠다는 협박이나 과다 대응 요구는 일시·장소·발화·목격자를 기록하고"));
  resetEdgeHarness();
  const to = await askEdge("기안 반려와 번복이 잦고 탑다운식 학교문화예요", { level: 1, aiLevel: "basic" });
  assert.ok(String(to.data.message ?? "").includes("기안 반려·번복은 사유를 서면으로 확인하고 전자결재 사유란·재결재 이력을 남기며"));
  resetEdgeHarness();
  const fc = await askEdge("쉬는 공간이 없어요", { level: 1, aiLevel: "basic" });
  assert.ok(String(fc.data.message ?? "").includes("교직원 화장실·쉬는 공간·유휴교실·엘리베이터·과학실무사 부족은 시설과·학운위·교육지원청 시설 담당과 학교지원센터에 요청하고 기록해 두세요"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("122회차: #997 만족도 긍정≠최고 만족·근무지속의향 · #998 아플 때 세 층 · #999 9월 전보≠교사 정기전보 · #1007 친목활동 없음≠자유롭게 불참 · #1013 조퇴 구두보고 연도차≠복무 개선 · 🧠 배치 128 현장 표현", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T19:35:00+09:00";
  // ① #997 H140 — 만족도 긍정·최고 만족·근무지속의향은 각각 다른 질문
  resetEdgeHarness();
  const sh = await askEdge("전반적으로 만족한다는 답과 매우 만족한다는 답은 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal(sh.data.status, "service_answer");
  assert.equal(sh.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[만족도 긍정·최고 만족·근무지속의향은 각각 다른 질문이다 — 예측력 차이≠개별 교사 만족 확률·인과·학교 우수성(닷 훈련 113·H140)]"));
  assert.ok(String(sh.data.message ?? "").includes("관리자가 민원에 함께 대응해 주는 환경은 학교를 고를 때 중요한 단서가 될 수 있어요. 다만 전반적으로 만족한다는 답과 매우 만족한다는 답, 그 학교에 계속 근무하고 싶다는 답은 뜻이 달라요."));
  assert.ok(String(sh.data.message ?? "").includes("예측력 차이가 개별 교사의 만족 확률이나 인과관계, 학교 전체의 우수성을 뜻하지는 않아요."));
  assert.equal((sh.data.follow_ups || [])[0]?.label, "전반적 만족과 매우 만족의 차이");
  resetEdgeHarness();
  const sm = await askEdge("관리자가 민원에 함께 대응해 주는 게 만족도에 중요한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(sm.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[만족도 긍정·최고 만족·근무지속의향은 각각 다른 질문이다"));
  assert.ok(String(sm.data.message ?? "").includes("관리자가 민원에 함께 대응해 주는 환경은 학교를 고를 때 중요한 단서가 될 수 있어요."));
  resetEdgeHarness();
  const sg = await askEdge("만족도와 현임교 근무지속의향은 같은 개념인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[만족도와 현임교 근무지속의향 — 비슷해도 같은 개념은 아니다(닷 훈련 105·H131)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[만족도 긍정·최고 만족·근무지속의향은 각각 다른 질문이다"));
  // ② #998 — 아플 때 세 층
  for (const [q, need] of [
    ["병가·공무상 병가·질병휴직은 어떻게 다른가요?", "일반 병가는 연 60일 범위예요(국가공무원 복무규정 제18조, 대통령령 제36728호 시행 2026.10.2.)."],
    ["병가를 띄엄띄엄 6일 썼는데 또 하루 쉬려면 진단서가 필요한가요?", "진단서는 연간 누계 6일을 초과하는 병가부터 첨부해요 — 연속 일수만으로 세지 않아요."],
    ["공무상 병가 180일은 일반 병가 60일에 더해지나요?", "공무상 질병·부상이면 공무상 병가로 연 180일 범위를 따로 검토할 수 있어요 — 일반 병가 60일에 자동으로 더해지는 것은 아니에요."],
    ["진단서 내고 병가 쓰면 연가가 깎이나요?", "연가 공제는 연간 6일 초과분이 원칙이지만, 의사 진단서가 첨부된 병가 일수는 연가에서 빼지 않아요(복무규정 제17조제5항)."],
    ["병가 60일이 끝나면 질병휴직으로 가나요?", "오래 요양이 필요하면 질병휴직 단계가 있어요 — 일반은 1년 이내(부득이하면 1년 연장), 공무상 재해보상 인정 시 3년 이내(2년 범위 연장 가능)예요."],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[아플 때 세 층"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
  }
  resetEdgeHarness();
  const skg = await askEdge("올해 병가를 이미 5일 썼는데 또 아파서 이틀 더 쉬어야 할 것 같아요. 진단서가 필요한가요? 병조퇴도 몇 번 했는데 그건 어떻게 계산돼요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[병가 — 연 60일·진단서 6일 초과·병조퇴 8시간 구분(뮤즈 135)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[아플 때 세 층"));
  // ③ #999 — 9월 전보는 교사 정기전보가 아니다
  for (const [q, chip, need] of [
    ["9월에도 전보 신청할 수 있나요?", "9월 전보와 교사 정기전보", "교사 정기전보는 3월 1일 원칙이고, 9월 1일자 인사는 교장·교감·교육전문직·신규·결원 보충 중심이에요."],
    ["9월 인사 명단에 초등교사가 있던데 희망전보인가요?", "9월 인사 명단 해석", "교사 정기전보는 3월 1일 원칙이고, 9월 1일자 인사는 교장·교감·교육전문직·신규·결원 보충 중심이에요."],
    ["학기 중에 다른 학교로 옮길 수 있나요?", "학기 중 이동 세 갈래", "학기 중 이동은 희망이 아니라 사유가 문을 열어요 — 결원 보충형, 비정기전보형(교육공무원 인사관리규정 제21조), 긴급전보형 세 갈래로 나눠 보세요."],
    ["학기 중에 교권침해를 당했는데 바로 옮길 수 있나요?", null, "교권침해 학기 중 이동은 시도별 조항 유무가 갈려요(부산 중등 명시·초등 미확인, 전남 만료 간주·비정기) — 소속 시도 기준을 확인해 보세요."],
  ]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(r.data.status, "service_answer", q);
    assert.equal(r.data.support_kind, "career", q);
    assert.ok(getAssistantSystems().join("\n").includes("[9월 전보는 교사 정기전보가 아니다"), q);
    assert.ok(String(r.data.message ?? "").includes(need), q);
    if (chip) assert.equal((r.data.follow_ups || [])[0]?.label, chip, q);
  }
  // ④ #1007 H141 — 친목활동이 없는 것과 자유롭게 불참하는 것은 다르다
  resetEdgeHarness();
  const fo = await askEdge("회식·체육활동 부담을 줄이려면 무엇을 봐야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(fo.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[친목활동이 없는 것과 자유롭게 불참하는 것은 다르다 — 활동 유무와 참여 거절·불참 수용을 따로 보고 연도별 문항·보기가 다르면 추세 비교 금지(닷 훈련 114·H141)]"));
  assert.ok(String(fo.data.message ?? "").includes("친목활동을 하지 않는 학교와 친목활동은 하지만 빠져도 편하게 받아들이는 학교는 달라요. 회식이나 체육활동의 부담을 줄이고 싶다면 활동이 있는지뿐 아니라 참여를 거절할 수 있는지도 따로 살펴보세요."));
  assert.equal((fo.data.follow_ups || [])[0]?.label, "회식·체육활동 부담 줄이는 체크");
  resetEdgeHarness();
  const fy = await askEdge("연도별 친목 문항이 달라 비교할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(fy.data.message ?? "").includes("연도별 문항이나 보기가 다르면 같은 지표처럼 이어서 비교하지 않겠습니다."));
  assert.equal((fy.data.follow_ups || [])[0]?.label, "연도별 문항이 달라 비교 불가");
  resetEdgeHarness();
  const fr = await askEdge("서울에서 회식에 빠져도 눈치 안 보는 학교는?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[조건성 추천 — 회식·친목 부담 지표로만(뮤즈 163)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[친목활동이 없는 것과 자유롭게 불참하는 것은 다르다"));
  // ⑤ #1013 H142 — 조퇴 구두보고 연도차≠복무 개선
  resetEdgeHarness();
  const st = await askEdge("조퇴 구두보고 비율이 예전보다 높아졌는데 복무가 좋아진 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(st.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[조퇴 구두보고 선택률의 연도차를 실제 복무 개선으로 단정하지 않는다 — 보기 정의에 따라 방향이 바뀔 수 있다(닷 훈련 115·H142)]"));
  assert.ok(String(st.data.message ?? "").includes("조퇴할 때 직접 찾아가 보고하는 것, 병가를 쓰려면 별도로 허락받으라는 것, 실제 사용을 막는 것은 서로 다른 관행이에요."));
  assert.ok(String(st.data.message ?? "").includes("연도별 조사 문구와 보기가 달랐다면 같은 비율로 놓고 좋아졌는지 나빠졌는지 단정하기 어렵습니다."));
  assert.equal((st.data.follow_ups || [])[0]?.label, "조퇴 구두보고 연도차 해석");
  resetEdgeHarness();
  const sk = await askEdge("조퇴할 때 직접 보고하는 것과 병가 별도 허락, 실제 사용 자제는 같은 관행인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((sk.data.follow_ups || [])[0]?.label, "조퇴 보고·병가 허락·사용 자제 구분");
  resetEdgeHarness();
  const sr = await askEdge("2025년 부산 조퇴 구두보고 비율 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal(sr.data.status, "answered");
  assert.ok(!getAssistantSystems().join("\n").includes("[조퇴 구두보고 선택률의 연도차를 실제 복무 개선으로 단정하지 않는다"));
  // ⑥ 🧠 배치 128 현장 표현
  resetEdgeHarness();
  const fd = await askEdge("민원 창구가 교무실로 일원화되어 있고, 조퇴 사유를 자세하게 적어야 하며 개인 용무는 금지되어 있어요", { level: 1, aiLevel: "basic" });
  assert.equal(fd.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 128 — 민원 창구 교무실 일원화"));
  assert.ok(String(fd.data.message ?? "").includes("민원 창구가 교무실로 일원화되어 있으면 민원 대응 주체·역할 분담·기록·관리자 경유 원칙을 확인해 보세요"));
  resetEdgeHarness();
  const fp = await askEdge("교장실이 있는 층은 교장실에만 정수기가 있어 사비로 물통을 구매하고 있어요", { level: 1, aiLevel: "basic" });
  assert.ok(String(fp.data.message ?? "").includes("교장실 층 정수기 편중·사비 물통·과밀학급 진입·토요근무교사 순번·관악부·부장직 기피는 시설과·학운위·교육지원청 시설·편성 담당에 확인하고"));
  assert.equal((fp.data.follow_ups || [])[0]?.label, "교장실 층 정수기 편중·사비 물통");
  resetEdgeHarness();
  const fl = await askEdge("병가·연가 사용 시 수업 계획서를 작성해야 하고 병가 중에도 관리자의 요구가 있어요", { level: 1, aiLevel: "basic" });
  assert.ok(String(fl.data.message ?? "").includes("병가·연가는 법령·복무 규정상 권리예요 — 수업 계획서 요구가 공식 규정·서식인지 근거를 확인하고"));
  resetEdgeHarness();
  const fe = await askEdge("북크닉데이, 캠핑데이, 버스킹, 학예회, 운동회 등 행사가 많고 학부모 초대를 자주 해요", { level: 1, aiLevel: "basic" });
  assert.ok(String(fe.data.message ?? "").includes("북크닉데이·캠핑데이·버스킹·바자회·학예회·운동회 같은 행사는"));
  resetEdgeHarness();
  const fm = await askEdge("경력 높은 교직원들이 의견을 제시해 분위기가 개선됐어요", { level: 1, aiLevel: "basic" });
  assert.ok(String(fm.data.message ?? "").includes("완충·모범 요소는 먼저 짚되, 한 줄 완충만으로 좋은 학교를 단정하지 말고 규정·교직원회·회의록·예산으로 유지되는지 확인해 보세요."));
  resetEdgeHarness();
  const fg = await askEdge("부장교사들이 교사들 앞에서 소리를 지르고 공개적으로 비난해요. 조퇴 사유에 개인 용무라고 적으면 재상신하라고 합니다.", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 128"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("123회차: #1019 방학근무 없음과 자발적 당번(H143) · #1020 남은 연가는 저축·보상 없음(예규 제10조·제11조) · #1021 전보유예(보완 35) · #1025 학생 행사와 교직원 행사·스포츠 운영 시간 범위(H144) · #1028 행정업무 선택률·미응답 민감도(H145)", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T20:45:00+09:00";
  // ① #1019 H143 — 방학근무 없음과 자발적 당번
  resetEdgeHarness();
  const vd = await askEdge("방학 당번이 아예 없는 학교와 희망자를 받아 당번을 운영하는 학교는 어떻게 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal(vd.data.status, "service_answer");
  assert.equal(vd.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[방학근무 없음과 자발적 당번 — 당번이 아예 없는 학교와 희망자를 받아 운영하는 학교는 다르고, 자발적 참여도 강제근무는 아니다(닷 훈련 116·H143)]"));
  assert.ok(String(vd.data.message ?? "").includes("방학 당번이 아예 없는 학교와 희망자를 받아 당번을 운영하는 학교는 구분해야 해요 — 자발적으로 맡더라도 시간은 들 수 있지만, 그게 바로 강제근무라는 뜻은 아니에요."));
  assert.equal((vd.data.follow_ups || [])[0]?.label, "방학 당번 없음과 자발적 당번 차이");
  resetEdgeHarness();
  const vh = await askEdge("방학 당번 문항 머리글이 바뀌었다는데 어떻게 확인하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(vh.data.message ?? "").includes("해당 연도 조사에서 실제로 어떤 질문을 했는지 문항 머리글과 보기부터 확인해 볼게요"));
  assert.equal((vh.data.follow_ups || [])[0]?.label, "해당 연도 문항 머리글 확인");
  resetEdgeHarness();
  const vg = await askEdge("방학에 당번 근무가 있는데 41조 연수로 빠질 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[겨울방학·41조 연수·연가"));
  assert.ok(!getAssistantSystems().join("\n").includes("[방학근무 없음과 자발적 당번"));
  // ② #1020 — 남은 연가는 교원에게 저축도 보상도 없다
  resetEdgeHarness();
  const ay = await askEdge("연말인데 남은 연가를 내년으로 저축할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ay.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("⑨ 연말 연가 상담 998"));
  assert.ok(String(ay.data.message ?? "").includes("교원은 남은 연가를 다음 해로 저축하거나 보상비로 받는 제도가 적용되지 않아요(교원휴가에 관한 예규 제10조·제11조)."));
  assert.equal((ay.data.follow_ups || [])[0]?.label, "재직기간 기본 연가일수 계산");
  resetEdgeHarness();
  const ac = await askEdge("10일 이상 연속 연가 신청하면 보장되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ac.data.status, "service_answer");
  assert.ok(getAssistantSystems().join("\n").includes("「10일 연속 연가는 3개월 전에 신청하면 보장돼요」"));
  assert.equal((ac.data.follow_ups || [])[0]?.label, "남은 연가는 저축·보상 없음");
  resetEdgeHarness();
  const ad = await askEdge("수업일에 연가 쓰려면 사유를 적어야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ad.data.message ?? "").includes("휴업일 연가는 사유를 적지 않아도 되지만, 수업일 연가는 정해진 사유 호를 적고 학교장 승인을 받아요(예규 제5조제1항·제3항)."));
  assert.equal((ad.data.follow_ups || [])[0]?.label, "수업일·휴업일 연가 사유와 승인");
  resetEdgeHarness();
  const ap = await askEdge("연가가 모자란데 다음 해 연가를 미리 쓸 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ap.data.message ?? "").includes("연가가 모자라면 다음 재직기간 연가를 미리 쓸 수 있어요(예규 제5조제6항)"));
  resetEdgeHarness();
  const ag = await askEdge("진단서 내고 병가 쓰면 연가가 깎이나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[아플 때 세 층"));
  assert.ok(!getAssistantSystems().join("\n").includes("⑨ 연말 연가 상담 998"));
  // ③ #1021 — 전보유예(보완 35)
  resetEdgeHarness();
  const ts = await askEdge("서울 신규교사인데 첫 학교 만기 때 안 옮길 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ts.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("⑫ 전보유예 상담 35"));
  assert.ok(String(ts.data.message ?? "").includes("서울 신규교사 첫 전보유예는 본인이 원한다고 자동으로 2년 미뤄지는 제도는 아니에요 — 2027.3.1.자 원칙에서 서울 공립초 신규임용 뒤 첫 정기전보 대상자는 2회(2년) 한도로 유예될 수 있고, 학교장이 요청하면 해당 교육지원청 교육장이 유예해요."));
  assert.ok(getAssistantSystems().join("\n").includes("학교장이 요청하면 해당 교육지원청 교육장이 유예할 수 있다(「할 수 있다」 재량)"));
  resetEdgeHarness();
  const tb = await askEdge("부산에서 교내 어린이집에 아이를 맡기고 있는데 만기 유예 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(tb.data.support_kind, "career");
  assert.ok(String(tb.data.message ?? "").includes("부산은 본인 희망+학교장 제청의 사유 목록형이에요"));
  resetEdgeHarness();
  const tg = await askEdge("경기에서 전보유예하면 다음 전보 때 점수가 더 쌓이나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(tg.data.message ?? "").includes("경기는 유예해도 전보년수 산정 시 현임교 근무년수가 발령일부터 5년을 넘을 수 없어서, 유예 기간이 다음 전보 서열 점수로 계속 쌓이지 않을 수 있어요."));
  resetEdgeHarness();
  const tm = await askEdge("만기인데 더 있고 싶어요", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("⑫ 전보유예 상담 35"));
  assert.equal((tm.data.follow_ups || [])[0]?.label, "전보유예 사유와 첫 만기 확인");
  resetEdgeHarness();
  const tj = await askEdge("제주인데 임신 중인데 전보 유예될까요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(tj.data.message ?? "").includes("2. 제주 — 선택형, 순위와 상관없이 전보 또는 1년 유예"));
  assert.ok(String(tj.data.message ?? "").includes("영아(3월 1일 기준 1세 미만) 보육"));
  // ④ #1025 H144 — 학생 행사와 교직원 행사·스포츠 운영 시간 범위
  resetEdgeHarness();
  const es = await askEdge("학생 행사와 교직원 행사는 어떻게 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal(es.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학생 행사와 교직원 행사·스포츠 운영 시간 범위 구분 — 학생·학부모 행사는 수업과 업무 부담, 교직원 체육·친목행사는 참여 방식을 따로 본다(닷 훈련 117·H144)]"));
  assert.ok(String(es.data.message ?? "").includes("학생회 행사나 학부모 바자회 같은 행사는 수업과 업무 부담을 살펴볼 때 도움이 되고, 교직원 체육활동이나 친목행사는 참여 방식이 따로 중요해요."));
  assert.ok(String(es.data.message ?? "").includes("배구를 하는지, 근무시간에 하는지, 희망자만 하는지를 각각 봐야 합니다."));
  assert.equal((es.data.follow_ups || [])[0]?.label, "학생 행사와 교직원 행사 차이");
  resetEdgeHarness();
  const eb = await askEdge("방송조회·학생회 선거·학부모 바자회는 업무부하에서 어떻게 봐야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[학생 행사와 교직원 행사·스포츠 운영 시간 범위 구분"));
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 128"));
  assert.equal((eb.data.follow_ups || [])[0]?.label, "학생 행사와 교직원 행사 차이");
  resetEdgeHarness();
  const eg = await askEdge("학교 행사가 많으면 교직문화가 나쁜가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[학교행사 종류 수·횟수·준비 부담과 교직문화"));
  assert.ok(!getAssistantSystems().join("\n").includes("[학생 행사와 교직원 행사·스포츠 운영 시간 범위 구분"));
  // ⑤ #1028 H145 — 행정업무 선택률·미응답 민감도
  resetEdgeHarness();
  const hc = await askEdge("행정업무 체크리스트에서 체크 안 했으면 행정실이 맡은 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(hc.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[행정업무 선택률·미응답 민감도와 실제 이관 구분 — 체크리스트는 교사가 맡는지를 묻는 문항이고 체크 안 함은 행정실 담당을 뜻하지 않는다(닷 훈련 118·H145)]"));
  assert.ok(String(hc.data.message ?? "").includes("행정업무를 교사가 맡는지를 묻는 문항이에요 — 체크하지 않았다고 반드시 행정실이 맡았다는 뜻은 아니고, 모름이나 응답 누락은 별도로 봐야 합니다."));
  assert.equal((hc.data.follow_ups || [])[0]?.label, "체크리스트는 교사 담당 여부 문항");
  resetEdgeHarness();
  const hm = await askEdge("행정업무 응답에서 모름이나 누락은 어떻게 처리되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(hm.data.message ?? "").includes("모름이나 응답 누락은 별도로 봐야 해요 — 미응답을 0이나 1로 바꾸면 선택률 차이의 방향이 달라질 수 있어서 민감합니다."));
  assert.equal((hm.data.follow_ups || [])[0]?.label, "모름·응답 누락은 별도로 보기");
  resetEdgeHarness();
  const ha = await askEdge("행정업무 선택률이 실제 이관 비율인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ha.data.message ?? "").includes("어떤 업무가 실제로 넘어왔는지, 그리고 업무량이 얼마나 늘었는지는 다른 자료가 있어야 판단할 수 있어요."));
  assert.equal((ha.data.follow_ups || [])[0]?.label, "실제 이관·업무량은 별도 자료");
  resetEdgeHarness();
  const hv = await askEdge("2025년 행정업무 선택률에서 체크 안 한 업무가 있는데 그건 행정실이 맡은 걸까요? 2026년과 비교하면 차이가 큰데 실제로 이관된 걸로 봐야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[행정업무 선택률·미응답 민감도와 실제 이관 구분"));
  assert.equal((hv.data.follow_ups || [])[0]?.label, "실제 이관·업무량은 별도 자료");
  resetEdgeHarness();
  const hg = await askEdge("행정업무 19가지 중 10가지가 선택된 학교는 제가 10개 담당하겠죠?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[지역별 행정업무 선택률"));
  assert.ok(!getAssistantSystems().join("\n").includes("[행정업무 선택률·미응답 민감도와 실제 이관 구분"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("124회차: #1033 학교 만족 변화와 업무 변화(H149) · #1036 희망을 적는 단위가 다르다(보완 36) · #1043 성별·나이 비공식 업무 부재(H148) · #1052 2026 신산식 B안", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T21:40:00+09:00";
  // ① #1033 H149 — 학교 만족 변화와 업무 변화
  resetEdgeHarness();
  const sw = await askEdge("2025년 만족도와 2026년 만족도는 비교할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(sw.data.status, "service_answer");
  assert.equal(sw.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교 만족 변화와 업무 변화 — 연결 가능과 비교 가능을 구별하고 인과를 단정하지 않는다(닷 훈련 119·H149)]"));
  assert.ok(String(sw.data.message ?? "").includes("같은 학교의 두 해 자료라고 해도 질문이 바뀌었거나 응답한 선생님이 다르면 그대로 비교하기 어려워요."));
  assert.ok(String(sw.data.message ?? "").includes("실제 수업시수와 정규 수업시수도 뜻이 달라요."));
  assert.equal((sw.data.follow_ups || [])[0]?.label, "만족도 변화와 업무 변화 연결");
  resetEdgeHarness();
  const sh = await askEdge("수업시수가 줄어서 만족도가 높아졌나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sh.data.message ?? "").includes("업무량이 줄어서 만족도가 높아졌다고 말하려면 같은 기준의 자료가 더 필요합니다."));
  assert.equal((sh.data.follow_ups || [])[0]?.label, "업무량과 만족도 인과");
  resetEdgeHarness();
  const sg = await askEdge("만족도와 현임교 근무지속의향은 같은 개념인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[학교 만족 변화와 업무 변화"));
  resetEdgeHarness();
  const sy = await askEdge("어떤 지역의 평균 부담 점수가 작년 50점에서 올해 40점으로 낮아졌다면 학교 문화가 개선된 거지?", { level: 1, aiLevel: "basic" });
  assert.equal(sy.data.title, "연도별 지역 평균 변화와 같은 학교 변화 구분");
  // ② #1036 희망을 적는 단위가 다르다
  resetEdgeHarness();
  const hu = await askEdge("전보 희망학교를 몇 개까지 적을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(hu.data.status, "service_answer");
  assert.equal(hu.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[희망을 적는 단위가 다르다 — 학교 3희망·교육지원청 5희망·구역 순위명부·청간 거주기간, 동점 기준도 시도마다 다르다(뮤즈 시도 전보·교류 보완 36)]"));
  assert.ok(String(hu.data.message ?? "").includes("전보 희망을 적는 단위와 개수는 시도와 신분에 따라 달라요"));
  assert.equal((hu.data.follow_ups || [])[0]?.label, "전보 희망 단위와 개수");
  resetEdgeHarness();
  const hs = await askEdge("서울에서 살던 동네가 아닌 교육지원청을 1희망으로 적을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(hs.data.message ?? "").includes("서울은 비교과 원칙에서 희망 교육지원청을 제5희망까지 신청하되 제1희망은 거주지 소속 교육지원청으로 정하고 있어요"));
  assert.equal((hs.data.follow_ups || [])[0]?.label, "서울 1희망 거주지 고정");
  resetEdgeHarness();
  const ht = await askEdge("전보 점수가 동점이면 나이 많은 사람이 먼저인가요?", { level: 1, aiLevel: "basic" });
  // 126회차 #1079 — 동점 질문은 전용 동점 블록(생년월일 첫 칸/마지막 칸)으로 이동
  assert.ok(String(ht.data.message ?? "").includes("동점 기준은 시도·직종·전보 종류마다 달라요 — 부산 초등은 생년월일이 빠른 사람이 첫 칸이고, 전남·부안·보령은 근속이 먼저라 생년월일이 마지막 칸이에요."));
  assert.ok(String(ht.data.message ?? "").includes("부산은 2026학년도 세부기준 제9조제1항에서 동점이면 생년월일이 빠른 자 → 전임교 급지점 → 가산점 → 근무평정 순으로 정해요."));
  assert.equal((ht.data.follow_ups || [])[0]?.label, "생년월일이 첫 칸인 곳");
  resetEdgeHarness();
  const hg = await askEdge("과원이면 희망지도 못 쓰나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[희망을 적는 단위가 다르다"));
  resetEdgeHarness();
  const hr = await askEdge("만기 되면 희망 학교로 바로 갈 수 있죠?", { level: 1, aiLevel: "basic" });
  assert.equal((hr.data.follow_ups || [])[0]?.label, "전보 서열 점수 설계 차이");
  // ③ #1043 H148 — 성별·나이 비공식 업무 부재
  resetEdgeHarness();
  const gd = await askEdge("성별이나 나이 때문에 특정 업무를 더 맡게 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(gd.data.status, "service_answer");
  assert.equal(gd.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[성별·나이 비공식 업무 부재 — 업무 배정과 인물 평가를 분리하고 유의하지 않음≠차이 없음(닷 훈련 120·H148)]"));
  assert.ok(String(gd.data.message ?? "").includes("특정 성별이나 나이라는 이유로 일을 계속 맡게 되는지 따로 볼 필요가 있어요."));
  assert.ok(String(gd.data.message ?? "").includes("같은 활동을 누가 맡는지와 실제 배정이 한쪽에 쏠리는지는 다른 문제거든요."));
  assert.equal((gd.data.follow_ups || [])[0]?.label, "업무 배정 쏠림과 인물 평가");
  resetEdgeHarness();
  const gt = await askEdge("2024년과 2026년 성별·나이 비공식 업무 비율이 줄었나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(gt.data.message ?? "").includes("유의하지 않다는 게 차이가 없다는 뜻도, 성별 편중이 개선됐다는 확증도 아니에요"));
  assert.equal((gt.data.follow_ups || [])[0]?.label, "성별 편중 개선됐다는 뜻인가");
  resetEdgeHarness();
  const gb = await askEdge("학교에서 졸업식 의자 나르기나 친목회장, 체육 전담 같은 걸 은근히 남교사에게 다 맡기는 분위기예요. 다른 학교들도 원래 성별에 따라 이런 암묵적인 역할 분담이 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[성별·나이 비공식 업무 부재"));
  // ④ #1052 B안
  resetEdgeHarness();
  const bn = await askEdge("2026 배구지수 B안이 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(bn.data.status, "service_answer");
  assert.equal(bn.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[2026 신산식 B안 — 같은 시점의 점수 변화를 실제 문화 변화로 단정하지 않고 판본·기준을 구분한다(닷 훈련 121)]"));
  assert.ok(String(bn.data.message ?? "").includes("2026 신산식 B안의 3기준은 시간의 보장·존엄과 자율성·공정하고 투명한 운영이에요"));
  assert.ok(String(bn.data.message ?? "").includes("현행 운영은 이전 R4예요 — B안이 공개되고 응답에 반영되기 전에는 B안 수치로 답하지 않아요."));
  assert.equal((bn.data.follow_ups || [])[0]?.label, "B안 3기준(시간의 보장·존엄과 자율성·공정하고 투명한 운영)");
  resetEdgeHarness();
  const bs = await askEdge("같은 해 점수가 바뀌었는데 문화가 좋아진 건가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(bs.data.message ?? "").includes("같은 시점에 산식만 바뀐 점수 변화를 실제 문화 변화로 단정하지 않아요"));
  resetEdgeHarness();
  const br = await askEdge("3기준과 8분야는 같은 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal((br.data.follow_ups || [])[0]?.label, "3기준과 8분야 관계");
  resetEdgeHarness();
  const bg = await askEdge("만족도가 높으면 근무지속의향도 높은가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[2026 신산식 B안"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("125회차: #1056 2023 조사 중 추가문항(H150) · #1057 과원·통폐합 보완 37 · #1058 교사 AI 수업도구·학생 개인정보 · #1065 문항 번호 오매칭 방지 · #1070 학교별 보기 평균·최다 보기 비율", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T22:40:00+09:00";
  // ① #1056 H150 — 2023 조사 중 추가문항, 전체 응답자와 다른 분모
  resetEdgeHarness();
  const h1 = await askEdge("2023년 공문 관련 문항은 왜 응답자 수가 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal(h1.data.status, "service_answer");
  assert.equal(h1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[2023 조사 중 추가문항 — 전체 응답자와 다른 분모(닷 훈련 122·H150)]"));
  assert.ok(String(h1.data.message ?? "").includes("2023년에는 조사 중간에 몇몇 질문이 추가됐어요."));
  assert.ok(String(h1.data.message ?? "").includes("그래서 당시 조사에 참여한 선생님 전체와 공문·수업시수에 답한 선생님 수는 달라요."));
  assert.equal((h1.data.follow_ups || [])[0]?.label, "2023 추가문항 분모");
  resetEdgeHarness();
  const h2 = await askEdge("2023년 자료는 2024년과 비교할 수 있나요? 추가문항이 있다던데요", { level: 1, aiLevel: "basic" });
  assert.equal((h2.data.follow_ups || [])[0]?.label, "2024년 자료와 비교");
  resetEdgeHarness();
  const hg = await askEdge("2023년부터 2026년까지 만족도 추세가 어떤가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[2023 조사 중 추가문항"));
  // ② #1057 과원·통폐합 보완 37
  resetEdgeHarness();
  const s1 = await askEdge("학급이 줄어서 과원이 됐는데 제가 나가야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(s1.data.status, "service_answer");
  assert.equal(s1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[과원·통폐합 보완 37 — 과원·통폐합은 내 잘못이 아니다: 밀려나는 순서와 경력 합산 보호의 시도 차이(뮤즈 시도 전보·교류 보완 37)]"));
  assert.ok(String(s1.data.message ?? "").includes("과원 상담은 먼저 사유(통·폐합·학급감축·정원조정)와 시도·지원청을 확인해야 해요."));
  assert.equal((s1.data.follow_ups || [])[0]?.label, "과원 시 누가 먼저 나가나");
  resetEdgeHarness();
  const s2 = await askEdge("과원으로 옮기면 전임교 경력이 합산되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(s2.data.message ?? "").includes("경력 합산도 갈려요 — 부산은 본인 희망으로 최초 정기전보 때 1회 선택, 진안은 전후 근무기간 합산이 원칙(교사 5년까지 역순), 순천 통폐합은 만료자와 동일하게 인정해요."));
  assert.equal((s2.data.follow_ups || [])[0]?.label, "과원 경력 합산 방식");
  resetEdgeHarness();
  const s3 = await askEdge("정년이 1년 남았는데 과원이라 옮기래요, 가능한가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(s3.data.message ?? "").includes("정년 보호는 갈려요 — 진안은 과원 시 정년 잔여 2년 미만 전보 제한에서 제외되고, 순천 정원조정은 정년 1년 이내 교사를 예외로 해요."));
  assert.equal((s3.data.follow_ups || [])[0]?.label, "과원 정년 보호");
  resetEdgeHarness();
  const s4 = await askEdge("부산에서 학급이 줄어서 과원이 됐어요. 오래 있었다고 남을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[과원·통폐합 보완 37"));
  assert.equal((s4.data.follow_ups || [])[0]?.label, "부산 과원 전출 순서와 경력 합산");
  // ③ #1058 교사 AI 수업도구
  resetEdgeHarness();
  const a1 = await askEdge("AI로 학급 앱을 만들었는데 학생 이름·성적·상담기록을 넣어도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(a1.data.status, "service_answer");
  assert.equal(a1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[교사가 AI로 수업도구를 만들 때 — 안내서 발간≠내 앱 승인, 학생 개인정보는 개발 재료가 아니다(뮤즈 상담·시의성 훈련 2026-12-27)]"));
  assert.ok(String(a1.data.message ?? "").includes("서울교육청 안내서가 나왔다고 선생님 앱까지 승인된 건 아니에요 — 안내서는 개발 원칙을 제시한 자료예요."));
  assert.ok(String(a1.data.message ?? "").includes("학생 이름이나 성적, 상담 내용은 AI 도구 시험 재료로 넣지 마시고 가짜 자료로 먼저 시험해 보세요."));
  assert.equal((a1.data.follow_ups || [])[0]?.label, "학생 정보 입력 기준");
  resetEdgeHarness();
  const a2 = await askEdge("MCP 자가점검을 통과하면 안전한가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(a2.data.message ?? "").includes("자가점검 도구를 썼다는 사실만으로 안전이 보장됐다고 말할 수 없어요."));
  assert.equal((a2.data.follow_ups || [])[0]?.label, "사용 전 네 가지 점검");
  resetEdgeHarness();
  const ag = await askEdge("생기부 문장을 AI로 윤문해도 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교사가 AI로 수업도구를 만들 때"));
  // ④ #1065 문항 번호 오매칭 방지
  resetEdgeHarness();
  const q1 = await askEdge("2023년 Q12랑 2024년 Q12는 같은 질문인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(q1.data.status, "service_answer");
  assert.equal(q1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[조사 문항 번호와 연도별 의미 — 같은 번호 ≠ 같은 문항(닷 훈련 123)]"));
  assert.ok(String(q1.data.message ?? "").includes("번호가 같아도 같은 내용은 아닙니다."));
  assert.ok(String(q1.data.message ?? "").includes("2023년에는 교직원 사이의 갈등을 묻던 문항이고, 2024년에는 학생 분리 방식을 물었어요."));
  assert.equal((q1.data.follow_ups || [])[0]?.label, "2023·2024 Q12 차이");
  resetEdgeHarness();
  const q2 = await askEdge("2024년 Q12에서 3번 보기는 무슨 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((q2.data.follow_ups || [])[0]?.label, "2024 학생 분리 3번 보기");
  // ⑤ #1070 학교별 보기 평균·최다 보기 비율
  resetEdgeHarness();
  const v1 = await askEdge("학교별 보기 비율 평균과 최다 보기 비율이 다른데 왜 그런가요?", { level: 1, aiLevel: "basic" });
  assert.equal(v1.data.status, "service_answer");
  assert.equal(v1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[학교별 보기 평균과 학교별 최다 보기의 비율 — 계산 방식이 다른 두 통계(닷 훈련 124)]"));
  assert.ok(String(v1.data.message ?? "").includes("두 숫자는 계산 방식이 달라요 — 학교마다 선택 비율을 낸 뒤 똑같은 무게로 평균낸 값과, 학교마다 가장 많이 나온 답(최다 보기)을 하나씩 골라 세어 본 비율이에요."));
  assert.equal((v1.data.follow_ups || [])[0]?.label, "평균과 최다 보기 비율 차이");
  resetEdgeHarness();
  const v2 = await askEdge("학교별 평균 비율을 보면 그 일을 하는 학교 비율인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((v2.data.follow_ups || [])[0]?.label, "학교 보급률과 다른 통계");
  resetEdgeHarness();
  const vg = await askEdge("유효응답 30건·집계학교 35개교면 35교의 유효 평균이죠?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[학교별 보기 평균과 학교별 최다 보기의 비율"));
  assert.equal(vg.data.intent, "service_faq");
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("126회차: #1076 자연스러운 한국어 ⑪ · #1077 전남광주 교권보호 종합대책 · #1079 전보 동점 기준 · #1085 교직원 스포츠 '안 한다'의 나머지 · #1095 고학년 담임 수업시수 22~23시간 보기 비중", async () => {
  process.env.QA_POLICY_NOW = "2026-12-27T23:40:00+09:00";
  // ① #1076 추상명사 연쇄 → 행동 주체·구체적 동사
  resetEdgeHarness();
  const k1 = await askEdge("교권 침해가 생기면 이제 교육청이 바로 출동해 주나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("추상명사(체계·수준·가능성·구현·활용·해석)를 겹쳐 쌓지 말고, 누가 무엇을 하는지·어디서 확인하는지·무엇을 먼저 볼지 행동 주체와 구체적인 동사로 풀어 써라"));
  // ② #1077 전남광주 교권보호 종합대책
  assert.equal(k1.data.status, "service_answer");
  assert.equal(k1.data.support_kind, "career");
  const sysK = getAssistantSystems().join("\n");
  assert.ok(sysK.includes("[교권보호 종합대책 — 12월 21일 발표≠지금 출동, 2027년 3월 1일 시행·전남광주 한정(뮤즈 상담·시의성 훈련 2026-12-27)]"));
  const msgK = String(k1.data.message ?? "");
  assert.ok(msgK.includes("그 대책은 전남광주교육청이 12월 21일에 발표했고, 실제로 시작하는 건 내년 3월 1일부터예요."));
  assert.ok(msgK.includes("전남광주교육청 대책이라 다른 시도에 같은 제도가 있다고 말할 수는 없어요."));
  assert.ok(msgK.includes("지금 생긴 일은 기다리지 마시고 학교에 먼저 알리고 기존 교권보호 절차를 밟으셔야 해요."));
  assert.ok(msgK.includes("출동 시간은 긴급도에 따라 단계를 나눈다는 계획이고, 보도마다 요약이 갈려요 — 정확한 시간 기준은 교육청 공식 안내로 확인해야 해요."));
  assert.equal((k1.data.follow_ups || [])[0]?.label, "지금 생긴 침해 대처 순서");
  resetEdgeHarness();
  const k2 = await askEdge("전남광주 교권보호 종합대책이 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal((k2.data.follow_ups || [])[0]?.label, "전남광주 대책 내용");
  assert.ok(String(k2.data.message ?? "").includes("그 대책은 전남광주교육청이 12월 21일에 발표했고, 실제로 시작하는 건 내년 3월 1일부터예요."));
  resetEdgeHarness();
  const k3 = await askEdge("다른 시도도 교육청이 출동해 주나요?", { level: 1, aiLevel: "basic" });
  assert.equal((k3.data.follow_ups || [])[0]?.label, "다른 지역도 출동하나");
  resetEdgeHarness();
  const kg1 = await askEdge("지역별 교권보호 지원체계는 어떻게 비교해서 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교권보호 종합대책 — 12월 21일 발표"));
  assert.equal((kg1.data.follow_ups || [])[0]?.label, "지역별 지원체계 비교");
  resetEdgeHarness();
  const kg2 = await askEdge("경기도에 교권보호단이 생겼다던데, 아동학대로 신고당하면 교육청이 다 해결해 주나요? 다른 지역도 똑같나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교권보호 종합대책 — 12월 21일 발표"));
  assert.ok(getAssistantSystems().join("\n").includes("[교육청 교권보호단 — 지역 한정(경기도, 2026-12-25 확인 기준)]"));
  // ③ #1079 전보 동점 기준
  resetEdgeHarness();
  const t1 = await askEdge("전보 점수가 동점이면 나이 많은 사람이 먼저인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.support_kind, "career");
  const sysT = getAssistantSystems().join("\n");
  assert.ok(sysT.includes("[전보 동점 기준 — 생년월일이 첫 칸인 곳과 마지막 칸인 곳: 시도·지원청·직종·전보 종류마다 다른 동점 사다리(뮤즈 시도 전보·교류 보완 38)]"));
  assert.ok(!sysT.includes("[희망을 적는 단위가 다르다 — 학교 3희망"));
  const msgT = String(t1.data.message ?? "");
  assert.ok(msgT.includes("동점 기준은 시도·직종·전보 종류마다 달라요 — 부산 초등은 생년월일이 빠른 사람이 첫 칸이고, 전남·부안·보령은 근속이 먼저라 생년월일이 마지막 칸이에요."));
  assert.ok(msgT.includes("부산은 2026학년도 세부기준 제9조제1항에서 동점이면 생년월일이 빠른 자 → 전임교 급지점 → 가산점 → 근무평정 순으로 정해요."));
  assert.ok(msgT.includes("전남은 제38조에서 현임 인사권역 근속경력이 많은 사람이 먼저이고, 생년월일은 마지막 칸이에요."));
  assert.equal((t1.data.follow_ups || [])[0]?.label, "생년월일이 첫 칸인 곳");
  resetEdgeHarness();
  const t2 = await askEdge("시도교류에서 같은 순위면 뭐로 정하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(t2.data.message ?? "").includes("전남 시도교류 동일 순위 경합은 별거·장애인 부양 기간 → 자녀 수 → 부모 부양 → 교육경력 → 생년월일 순이에요(제48조)."));
  assert.equal((t2.data.follow_ups || [])[0]?.label, "시도교류 동일 순위 기준");
  resetEdgeHarness();
  const t3 = await askEdge("부안 도서교 강제 전보는 생년월일 늦은 사람이 먼저인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(t3.data.message ?? "").includes("부안·보령은 현임교·관내 근속이 먼저이고 생년월일이 마지막 칸이에요 — 지원청 관내 기준이라 도 전체로 일반화하지 않아요."));
  assert.equal((t3.data.follow_ups || [])[0]?.label, "생년월일이 마지막 칸인 곳");
  resetEdgeHarness();
  const tg = await askEdge("전보 희망학교를 몇 개까지 적을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[전보 동점 기준 — 생년월일이 첫 칸"));
  assert.equal((tg.data.follow_ups || [])[0]?.label, "전보 희망 단위와 개수");
  // ④ #1085 교직원 스포츠 '안 한다'의 나머지
  resetEdgeHarness();
  const s1 = await askEdge("2024년 교직원 스포츠에서 '안 한다'를 고르지 않았으면 다 강제 참여인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(s1.data.status, "service_answer");
  assert.equal(s1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[교직원 스포츠 '안 한다'의 나머지를 강제 참여로 계산하지 않는다 — 자율 참여 보기 별도, 그해 최종 문항 보기 확인 뒤 합산(닷 훈련 126)]"));
  const msgS = String(s1.data.message ?? "");
  assert.ok(msgS.includes("「안 한다」를 고르지 않았다고 모두 억지로 운동한다는 뜻은 아니에요."));
  assert.ok(msgS.includes("같은 해 최종 문항에는 자율 참여 보기가 따로 있으니 100에서 「안 한다」를 빼서 강제 참여율로 계산하면 안 돼요."));
  assert.ok(msgS.includes("강제로 참여하는지 알고 싶다면 해당 연도에 실제로 묻고 있는 강제 참여 보기를 따로 확인해야 해요."));
  assert.equal((s1.data.follow_ups || [])[0]?.label, "강제 참여 보기 확인");
  resetEdgeHarness();
  const s2 = await askEdge("교직원 체육활동은 희망하는 선생님만 참여하는 학교도 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal((s2.data.follow_ups || [])[0]?.label, "자율 참여와 강제 참여 구분");
  resetEdgeHarness();
  const sg1 = await askEdge("예전보다 체육활동 강제 참여가 줄었는지 알려줘", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교직원 스포츠 '안 한다'의 나머지"));
  assert.ok(getAssistantSystems().join("\n").includes("[행사·체육문화의 지역차와 만족·학교 선택의 분리"));
  resetEdgeHarness();
  const sg2 = await askEdge("교직원 체육활동이 근무시간에 포함되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교직원 스포츠 '안 한다'의 나머지"));
  assert.ok(getAssistantSystems().join("\n").includes("[학생 행사와 교직원 행사·스포츠 운영 시간 범위 구분"));
  // ⑤ #1095 고학년 담임 수업시수 22~23시간 보기 비중
  resetEdgeHarness();
  const h1 = await askEdge("고학년 담임 주당 수업시수 22~23시간 보기 비율이 학교 규모별로 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal(h1.data.status, "service_answer");
  assert.equal(h1.data.support_kind, "career");
  const sysH = getAssistantSystems().join("\n");
  assert.ok(sysH.includes("[고학년 담임 수업시수 22~23시간 보기 비중 — %p 차이는 시간 차이가 아니고, 학교 수가 같아도 같은 집합이 아니다(닷 훈련 127)]"));
  assert.ok(!sysH.includes("[현장 표현 배치 125·126"));
  const msgH = String(h1.data.message ?? "");
  assert.ok(msgH.includes("여기서 말하는 %p는 수업 시간이 그만큼 더 많다는 뜻이 아니에요."));
  assert.ok(msgH.includes("주당 22~23시간이라는 보기를 고른 비율이 얼마나 다른지를 나타낸 값이에요."));
  assert.ok(msgH.includes("평균 수업시수를 알고 싶다면 그에 맞는 별도 집계를 봐야 해요."));
  assert.equal((h1.data.follow_ups || [])[0]?.label, "22~23시간 보기 비중의 뜻");
  resetEdgeHarness();
  const h2 = await askEdge("고학년 담임 수업시수 연결 149교와 공개 보기 분포 119교는 같은 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(h2.data.message ?? "").includes("학교 수가 숫자상 같아도 서로 다른 통계의 학교 수이면 같은 학교·같은 응답 집합이라는 증거가 아니에요."));
  assert.equal((h2.data.follow_ups || [])[0]?.label, "학교 수 같아도 다른 통계");
  resetEdgeHarness();
  const h3 = await askEdge("2024년 고학년 담임 수업시수 평균 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal((h3.data.follow_ups || [])[0]?.label, "평균 수업시수는 따로 보기");
  resetEdgeHarness();
  const hg1 = await askEdge("수업시수가 줄어서 만족도가 높아졌나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[고학년 담임 수업시수 22~23시간 보기 비중"));
  assert.ok(getAssistantSystems().join("\n").includes("[학교 만족 변화와 업무 변화"));
  resetEdgeHarness();
  const hg2 = await askEdge("큰 학교일수록 고학년 담임 수업시수가 많나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[고학년 담임 수업시수 22~23시간 보기 비중"));
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 125·126"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("127회차: #1098 생기부 '국회' 기관명 기재 · #1100 희망이 안 되면 어디로 가나 · #1101 현재 교육지원청 재분류 통계 · #1106 전보·복직 전 학교에 묻기 어려운 현실 · #1111 민원 지원 필요성·대응팀·실제 공동대응", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T00:45:00+09:00";
  // ① #1098 생기부 '국회' 기재
  resetEdgeHarness();
  const g1 = await askEdge("6학년 사회에서 국회를 배웠는데 생기부에 '국회'라고 써도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(g1.data.status, "service_answer");
  assert.equal(g1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[생기부 기관명 기재 — 교과서의 국회·기관명은 성취기준 용어와 기재 허가가 다른 층이다(뮤즈 상담·시의성 훈련 2026-12-27)]"));
  const msgG = String(g1.data.message ?? "");
  assert.ok(msgG.includes("교과서나 성취기준에 용어가 나온다는 것과 생기부에 쓸 수 있다는 허가는 다른 층이에요."));
  assert.ok(msgG.includes("학교생활기록부 종합지원센터는 정규 수업에서 성취기준을 다룬 내용이라도 구체적인 특정 기관명은 입력할 수 없다고 답했어요(2026-11-30 초등·2026-12-05 고교 질의)."));
  assert.ok(msgG.includes("'국회'는 '입법기관'처럼 역할 중심의 순화 표현으로 바꿔 쓰라는 안내를 받았어요(2026학년도 초등학교 기재요령 19쪽)."));
  assert.equal((g1.data.follow_ups || [])[0]?.label, "역할 중심 표현으로 다듬기");
  resetEdgeHarness();
  const g2 = await askEdge("생기부에 국회라고 쓰면 입법기관으로 바꿔야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(g2.data.message ?? "").includes("2026년 12월 27일 기준 교육부의 별도 지침은 아직 없으니, 곧 풀린다고 전망을 사실처럼 말하지 않을게요."));
  resetEdgeHarness();
  const gg = await askEdge("생기부 문장을 AI로 윤문해도 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[생기부 기관명 기재 — 교과서의 국회·기관명은"));
  assert.equal((gg.data.follow_ups || [])[0]?.label, "생기부 윤문에 AI를 써도 되나요?");
  // ② #1100 희망이 안 되면 어디로 가나
  resetEdgeHarness();
  const h1 = await askEdge("만기인데 희망한 곳이 다 안 되면 그냥 남나요?", { level: 1, aiLevel: "basic" });
  assert.equal(h1.data.status, "service_answer");
  assert.equal(h1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[희망이 안 되면 어디로 가나 — 임의전보·비경합지·차기 우선은 만기 여부와 시도에 따라 갈린다(뮤즈 시도 전보·교류 보완 39)]"));
  const msgH = String(h1.data.message ?? "");
  assert.ok(msgH.includes("먼저 만기(정기전보 대상)인지부터 나눠야 해요 — 만기자는 희망이 모두 빗나가도 남지 못하고 어딘가로 가야 해요."));
  assert.ok(msgH.includes("경기는 특(갑)구역 만기자가 1~4희망 안 되면 내신카드의 생활근거지를 고려해 임의로 전보할 수 있어요 — 4희망까지 채우고 생활근거지를 정확히 적는 게 방어선이에요."));
  assert.ok(msgH.includes("보령 지원청은 제1~3희망이 밀리면 비경합지에 배치하고, 전보 희망서 효력은 학년도 말까지라 중도 포기가 안 돼요(충남 전체로 일반화하진 않아요)."));
  assert.equal((h1.data.follow_ups || [])[0]?.label, "만기면 희망이 빗나가도 남지 못한다");
  resetEdgeHarness();
  const h2 = await askEdge("전보 청탁하면 불리한가요?", { level: 1, aiLevel: "basic" });
  // 185회차 #2051 — 인사청탁 결적 안내(인사청탁 vs 초빙 가드)로 교체
  assert.equal(h2.data.status, "service_answer");
  assert.equal(h2.data.support_kind, "career");
  assert.ok(String(h2.data.message ?? "").includes("인사청탁 금지는 전국 공통이에요"));
  assert.ok(String(h2.data.message ?? "").includes("전남(도 본청 제4조·순천 제7조)"));
  assert.equal((h2.data.follow_ups || [])[0]?.label, "전남 임의배치 조항");
  resetEdgeHarness();
  const hg = await askEdge("전보 희망학교를 몇 개까지 적을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[희망이 안 되면 어디로 가나 —"));
  assert.equal((hg.data.follow_ups || [])[0]?.label, "전보 희망 단위와 개수");
  // ③ #1101 현재 교육지원청 재분류 통계
  resetEdgeHarness();
  const r1 = await askEdge("과거 교직문화 자료를 현재 교육지원청으로 재분류한 통계는 어떻게 읽어야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[과거 교직문화 자료의 현재 교육지원청 재분류 통계 — 당시 관할 기준 집계와 구분한다(닷 훈련 128)]"));
  const msgR = String(r1.data.message ?? "");
  assert.ok(msgR.includes("예전 조사 결과를 지금의 지원청 경계에 맞춰 다시 묶은 자료인지, 그해 실제 관할을 기준으로 집계한 자료인지 먼저 확인해야 해요."));
  assert.ok(msgR.includes("재분류한 통계는 당시 교육지원청의 정책 효과를 직접 관측한 것도, 당시 관할 전체 학교를 다 담은 전수 조사도 아니에요."));
  assert.ok(msgR.includes("전보 때 근무경력을 인정받는지는 또 다른 문제라서 해당 연도 공식 인사 기준을 따로 확인해야 해요."));
  assert.equal((r1.data.follow_ups || [])[0]?.label, "재분류 통계 읽는 법");
  resetEdgeHarness();
  const r2 = await askEdge("전보 근무경력 인정도 재분류 기준을 따르나요?", { level: 1, aiLevel: "basic" });
  assert.equal((r2.data.follow_ups || [])[0]?.label, "전보 경력 인정은 별도");
  // ④ #1106 전보·복직 전 학교에 묻기 어려운 현실
  resetEdgeHarness();
  const i1 = await askEdge("전보 가기 전에 조퇴 구두보고를 하는지 학교에 물어봐도 될까요?", { level: 1, aiLevel: "basic" });
  assert.equal(i1.data.status, "service_answer");
  assert.equal(i1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[전보·복직 전 학교에 묻기 어려운 현실 — 학교·관리자에게 전화로 캐묻지 말고 공개 자료로 먼저 좁힌다(닷 훈련 129·석담님 2026-12-27 피드백)]"));
  const msgI = String(i1.data.message ?? "");
  assert.ok(msgI.includes("굳이 학교에 먼저 연락해서 확인하실 필요는 없어요."));
  assert.ok(msgI.includes("배구지수에 해당 학교의 공개된 연도별 문항과 공시부터 찾아볼게요."));
  assert.ok(msgI.includes("자료가 없거나 오래됐다면 지금도 그 관행이 같다고 말할 수는 없어요."));
  assert.equal((i1.data.follow_ups || [])[0]?.label, "전보 전 조퇴 관행 확인");
  resetEdgeHarness();
  const i2 = await askEdge("복직 전에 학교에 뭐 물어봐야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal((i2.data.follow_ups || [])[0]?.label, "복직 전 학교에 물어봐도 될까");
  resetEdgeHarness();
  const ig = await askEdge("전보 전에 학교에서 무엇을 확인하면 좋을까요?", { level: 1, aiLevel: "basic" });
  assert.equal(ig.data.intent, "service_faq");
  assert.equal(ig.data.title, "전보 전에 학교에서 무엇을 확인하면 좋을까요?");
  // ⑤ #1111 민원 지원 필요성·대응팀 존재·실제 공동대응
  resetEdgeHarness();
  const d1 = await askEdge("민원 지원이 필요한데 실제로 지원이 이루어지고 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(d1.data.status, "service_answer");
  assert.equal(d1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[민원 지원의 필요성·대응팀 존재·실제 공동대응 — 서로 다른 층의 질문이다(닷 훈련 130)]"));
  const msgD = String(d1.data.message ?? "");
  assert.ok(msgD.includes("지원을 원한다는 필요성, 대응팀이 있다는 조직 존재, 어려운 민원을 함께 맡아 주는 실제 공동대응은 서로 다른 질문이에요."));
  assert.ok(msgD.includes("대응팀이 있다는 응답만으로 실제 공동대응이나 원하는 지원이 충족됐다고 결론내릴 수는 없어요."));
  assert.ok(msgD.includes("예전에 지원이 필요하다고 답한 수치는 당시 선생님들의 요구를 보여 줄 뿐, 지금 지원이 얼마나 이루어졌는지를 보여 주지는 않아요."));
  assert.equal((d1.data.follow_ups || [])[0]?.label, "지원 필요성 응답의 뜻");
  resetEdgeHarness();
  const d2 = await askEdge("민원 대응팀이 있으면 어려운 민원을 함께 대응해 주는 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal((d2.data.follow_ups || [])[0]?.label, "대응팀과 실제 공동대응");
  resetEdgeHarness();
  const dg = await askEdge("민원대응팀이 있는 학교면 민원은 팀이 다 처리하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[민원 지원의 필요성·대응팀 존재·실제 공동대응"));
  assert.ok(getAssistantSystems().join("\n").includes("[지역 교권 통계·민원대응팀 존재와 작동"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});


test("128회차: #1116 전교생 수와 학급당 학생 수 · #1117 부부 합가 · #1118 방과후 이용권 v2 · #1120 결합 보기 · #1127 전국 비교와 규모 보정 기대값", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T01:35:00+09:00";
  // ① #1116
  resetEdgeHarness();
  const e1 = await askEdge("전교생 수가 많은 학교가 한 반도 붐비나요?", { level: 1, aiLevel: "basic" });
  assert.equal(e1.data.status, "service_answer");
  assert.equal(e1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[전교생 수 기준 학교규모와 학급당 학생 수 — 서로 다른 특성이다(닷 훈련 131)]"));
  const msgE = String(e1.data.message ?? "");
  assert.ok(msgE.includes("전교생 수(학교 전체 규모)와 학급당 학생 수(한 반이 붐비는 정도)는 서로 다른 특성이에요 — 한 학급이 붐비는지와 학교가 큰지는 따로 봐야 해요."));
  assert.ok(msgE.includes("학급을 많이 편성한 학교는 전교생이 많아도 한 반 학생 수는 적을 수 있어요."));
  assert.ok(msgE.includes("다른 연도의 공시 숫자를 같은 해 자료인 것처럼 연결하지 말고, 어느 연도 숫자인지 먼저 확인하세요."));
  assert.equal((e1.data.follow_ups || [])[0]?.label, "학급 많이 편성하면 한 반 인원");
  resetEdgeHarness();
  const e2 = await askEdge("2024년 학급당 학생 수와 2025년 전교생 수를 같이 봐도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((e2.data.follow_ups || [])[0]?.label, "같은 해 자료인지 확인");
  resetEdgeHarness();
  const eg = await askEdge("학급당 학생 수가 많으면 퇴근 후 연락이 늘어나나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[전교생 수 기준 학교규모와 학급당 학생 수"));
  resetEdgeHarness();
  const eg2 = await askEdge("8단계 학교 규모 구간은 어떤 기준으로 나눈 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal((eg2.data.follow_ups || [])[0]?.label, "규모별 만족도 비교는 무슨 기준으로?");
  // ② #1117
  resetEdgeHarness();
  const s1 = await askEdge("배우자도 교사인데 같은 학교로 전보 갈 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(s1.data.status, "service_answer");
  assert.equal(s1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[부부·가족 합가 — 동일교는 갈라놓고 같은 거주지는 붙여주는 방향이 공존한다(뮤즈 시도 전보·교류 보완 40)]"));
  const msgS = String(s1.data.message ?? "");
  assert.ok(msgS.includes("동일교 근무를 원하는지 같은 거주지 통근(합가)을 원하는지부터 나눠서 봐야 해요."));
  assert.ok(msgS.includes("교육공무원 인사관리규정 제23조제3항은 부부교원 특례를 전보권자가 '정할 수 있다'는 재량 규정이라, 부부 합가를 권리로 단정할 수 없어요."));
  assert.ok(msgS.includes("인천은 2014학년도 기준에서 동일교 근무가 비정기 전보 사유가 될 수 있고 관내 부부교원은 통근 가능한 학교에 임용하여야 한다는 의무형 문구가 있었어요(현행 미확인)."));
  assert.equal((s1.data.follow_ups || [])[0]?.label, "동일교 근무와 합가 구분");
  resetEdgeHarness();
  const s2 = await askEdge("배우자와 별거 중인데 시도교류에서 유리한가요?", { level: 1, aiLevel: "basic" });
  assert.equal((s2.data.follow_ups || [])[0]?.label, "시도교류 별거 순위 기준");
  resetEdgeHarness();
  const sg = await askEdge("세종에서 대전으로 부부별거 사유로 교류 신청하면 2순위인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[부부·가족 합가 —"));
  assert.equal((sg.data.follow_ups || [])[0]?.label, "세종 순위별 근속 문턱·인접지역 별거");
  // ③ #1118 방과후 프로그램 이용권 지식카드 v2
  resetEdgeHarness();
  const v1 = await askEdge("2027년 초4도 방과후 이용권 50만원 확정인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(v1.data.status, "service_answer");
  assert.equal(v1.data.support_kind, "career");
  const sysV = getAssistantSystems().join("\n");
  assert.ok(sysV.includes("방과후 프로그램 이용권 지식카드 v2 2026-12-28"));
  assert.ok(sysV.includes("「금액이 아직 발표되지 않았다」고 말하면 낡은 답이다"));
  assert.ok(sysV.includes("「연 50만 원 상당」은 현금 50만 원을 가정에 주는 말이 아니고"));
  assert.equal((v1.data.follow_ups || [])[0]?.label, "2027 초3·4 방과후 이용권 v2");
  resetEdgeHarness();
  const v2 = await askEdge("1월 1일부터 학원비로 쓸 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("방과후 프로그램 이용권 지식카드 v2"));
  resetEdgeHarness();
  const v3 = await askEdge("온동네로 이름 바뀌면 돌봄 업무가 다시 담임한테 오는 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal((v3.data.follow_ups || [])[0]?.label, "온동네 초등돌봄·교육 이름 변경");
  // ④ #1120
  resetEdgeHarness();
  const t1 = await askEdge("업무분장 원칙이 잘 정해진 학교는 실제로도 공평한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[기준이 분명하다와 실제로 지켜진다 — 결합 보기를 분리해 추론하지 않는다(닷 훈련 132)]"));
  const msgT = String(t1.data.message ?? "");
  assert.ok(msgT.includes("2024년 업무분장 원칙 보기 '업무분장 원칙이 분명하고 지켜진다'는 기준의 명확성과 실제 준수 두 조건을 한 문장으로 묶은 보기예요 — 기준 명확성 단독 비율이나 실제 준수 단독 비율로 분리해 역산할 수 없어요."));
  assert.ok(msgT.includes("이 보기를 고르지 않았다고 나머지를 모두 기준 위반이라고 단정할 수는 없어요."));
  assert.equal((t1.data.follow_ups || [])[0]?.label, "기준과 실제 준수 구분");
  resetEdgeHarness();
  const tg = await askEdge("업무분장할 때 다 같이 정했고 기준도 공평했는데 올해 내 업무가 너무 많아요. 그래도 불평할 자격 없는 거죠? 배구지수에서도 공평하면 업무가 많아도 괜찮다고 했나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[기준이 분명하다와 실제로 지켜진다 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[공정한 업무분장과 실제 업무 부담은 별개]"));
  // ⑤ #1127
  resetEdgeHarness();
  const n1 = await askEdge("지역 배구지수가 전국보다 낮다는데 학교 규모를 반영해도 낮다는 건 같은 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(n1.data.status, "service_answer");
  assert.equal(n1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[전국 비교와 학교규모 구성에 따른 기대값 비교 — 기준집단·가중·기준연도가 달라 서로 대체할 수 없다(닷 훈련 133)]"));
  const msgN = String(n1.data.message ?? "");
  assert.ok(msgN.includes("전국 전체 평균과의 차이는 실제 참여 학교들의 평균 차이이고, 학교규모 구성에 따른 기대값 비교는 전국의 규모별 평균을 해당 지역의 학교 규모 구성으로 가중한 조건부 비교예요 — 기준집단·가중·기준연도가 달라 서로 대체하거나 평균 낼 수 없어요."));
  assert.ok(msgN.includes("수치가 우연히 비슷해도 같은 뜻은 아니에요 — 반올림 문제로 보거나 별개 연구값을 서로 대체하지 않아요."));
  assert.equal((n1.data.follow_ups || [])[0]?.label, "전국 비교와 규모 보정 차이");
  resetEdgeHarness();
  const ng = await askEdge("지역별 지수가 30점과 40점이면 40점인 지역이 10점 더 힘들다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[전국 비교와 학교규모 구성에 따른"));
  assert.ok(getAssistantSystems().join("\n").includes("[지역별 2026 분야별 지수 차이"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});


test("129회차: #1131 반올림 차이 · #1132 행동중재전문가 · #1133 주민등록 시계 · #1136 보기 표기 어긋남 · #1149 저경력 학년 교육과정 · 🧠 배치 133", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T03:50:00+09:00";
  // ① #1131
  resetEdgeHarness();
  const r1 = await askEdge("표에서 21.4−40.8은 −19.4인데 차이는 −19.3이라고 써 있어요. 계산 틀린 거 아니에요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[표에 반올림된 숫자와 원래 정밀값 차이 — 표시값끼리 뺀 차이와 원래 계산한 차이의 표시값은 다를 수 있다(닷 훈련 134)]"));
  const msgR = String(r1.data.message ?? "");
  assert.ok(msgR.includes("표는 소수점 한 자리 등으로 반올림해 보여 줄 수 있어, 표시값끼리 뺀 차이와 반올림 전 정밀 평균으로 계산한 차이의 표시값이 소수점 한 자리 정도 다를 수 있어요."));
  assert.ok(msgR.includes("집계 대상·가중·기준연도·표시 규칙이 같은지, 같은 자료·같은 문항인지 먼저 확인해야 해요."));
  assert.equal((r1.data.follow_ups || [])[0]?.label, "표시값 뺄셈과 차이 열이 다른 이유");
  resetEdgeHarness();
  const r2 = await askEdge("표에 반올림된 숫자와 원래 정밀값 차이를 어떻게 구분하나요?", { level: 1, aiLevel: "basic" });
  assert.equal((r2.data.follow_ups || [])[0]?.label, "반올림 차이와 계산 오류 구분");
  resetEdgeHarness();
  const rg = await askEdge("전국 평균 차이와 규모 보정 차이가 비슷한데 같은 결과인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[표에 반올림된 숫자와 원래 정밀값 차이"));
  assert.equal((rg.data.follow_ups || [])[0]?.label, "전국 비교와 규모 보정 차이");
  // ② #1132
  resetEdgeHarness();
  const b1 = await askEdge("2027년 1월부터 행동중재전문가가 우리 학교에 오나요?", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  const sysB = getAssistantSystems().join("\n");
  assert.ok(sysB.includes("[행동중재전문가 — 「2027년 1월 시행」 제목만 보고 우리 교실에 온다고 말하지 않는다: 2027년 6월 3일 시행·특수학교·특수교육지원센터 소속(뮤즈 상담·법제도)]"));
  const msgB = String(b1.data.message ?? "");
  assert.ok(msgB.includes("행동중재전문가 조항은 2027년 1월이 아니라 2027년 6월 3일부터 시행돼요(장애인 등에 대한 특수교육법 제28조의2·부칙, 법률 제21719호)."));
  assert.ok(msgB.includes("법이 행동중재전문가를 두는 곳은 특수학교와 특수교육지원센터예요 — 모든 일반 초등학교·통합학급 상주를 뜻하지 않아요."));
  assert.equal((b1.data.follow_ups || [])[0]?.label, "행동중재전문가 시행일(6월 3일)");
  resetEdgeHarness();
  const b2 = await askEdge("행동중재전문가는 어디에 배치되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((b2.data.follow_ups || [])[0]?.label, "배치 장소(특수학교·지원센터)");
  resetEdgeHarness();
  const b3 = await askEdge("그럼 일반학교는 행동중재 지원이 아예 없나요?", { level: 1, aiLevel: "basic" });
  assert.equal((b3.data.follow_ups || [])[0]?.label, "일반학교·통합학급 지원 경로");
  // ③ #1133
  resetEdgeHarness();
  const c1 = await askEdge("부모님 댁 근처로 전보 가고 싶어요. 노부모 부양 우대 조건이 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(c1.data.status, "service_answer");
  assert.equal(c1.data.support_kind, "career");
  const msgC = String(c1.data.message ?? "");
  assert.ok(msgC.includes("만 65세 이상인 부모와 세대를 함께 하면서 3년 이상 계속 봉양하고 있으면 1점이에요"));
  assert.ok(msgC.includes("정기전보일 현재 만 70세 이상이면, 현임교 근무 2년 이상 경과 후 전보를 희망할 때 경합에서 동일 순위명부 내 각 호당 1회 우선전보를 할 수 있어요"));
  assert.equal((c1.data.follow_ups || [])[0]?.label, "부산 노부모 봉양 1점 조건");
  resetEdgeHarness();
  const c2 = await askEdge("시도교류 별거 기간은 어떻게 계산되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((c2.data.follow_ups || [])[0]?.label, "시도교류 별거 기간 재시작");
  resetEdgeHarness();
  const cg = await askEdge("세종에서 대전으로 부부별거 사유로 교류 신청하면 2순위인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[생활근거지·별거 우대는 주민등록 시계로 증명된다"));
  assert.equal((cg.data.follow_ups || [])[0]?.label, "세종 순위별 근속 문턱·인접지역 별거");
  // ④ #1136
  resetEdgeHarness();
  const v1 = await askEdge("우리 지역 수치만 나오고 전국 비교표가 없는데 전국에서 가장 좋은 건가요?", { level: 1, aiLevel: "basic" });
  assert.equal(v1.data.status, "service_answer");
  assert.equal(v1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[지역 보기와 전국 집계의 보기 표기가 어긋나면 비교하지 않는다 — 같은 해 같은 문항번호여도 일대일 대응 확인 전에는 뺄셈·순위·병합 금지(닷 훈련 135)]"));
  const msgV = String(v1.data.message ?? "");
  assert.ok(msgV.includes("같은 해 같은 문항번호여도 집계 판본·보기 코드·문구의 일대일 대응이 확인되지 않으면 뺄셈·순위·전국과의 차이·보기 병합은 하지 않아요."));
  assert.ok(msgV.includes("전국과 비교할 수 있는지 확인되지 않았으니 전국 순위는 알 수 없어요 — 다만 지역 자체 결과는 확인되는 범위에서 안내할 수 있어요."));
  assert.equal((v1.data.follow_ups || [])[0]?.label, "전국 비교표 없음과 전국 순위");
  resetEdgeHarness();
  const vg = await askEdge("지역별 지수가 30점과 40점이면 40점인 지역이 10점 더 힘들다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[지역 보기와 전국 집계의 보기 표기가 어긋나면"));
  assert.equal((vg.data.follow_ups || [])[0]?.label, "2026년 분야별 지수 읽는 법");
  // ⑤ #1149
  resetEdgeHarness();
  const l1 = await askEdge("저경력 선생님에게 학년 교육과정 담당을 맡긴다는 답이 많으면 신규교사는 무조건 그 업무를 해야 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(l1.data.status, "service_answer");
  assert.equal(l1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[저경력 교사의 학년 교육과정 담당 — 「있다」는 담당 사례가 있다는 응답의 학교별 평균이지 빈도·강제·직책·업무량이 아니다(닷 훈련 136)]"));
  const msgL = String(l1.data.message ?? "");
  assert.ok(msgL.includes("2025년 조사에는 저경력 선생님이 학년 교육과정을 담당하는 경우가 있는지를 묻는 문항이 있고, 보기는 있다·없다·모름이에요."));
  assert.ok(msgL.includes("얼마나 자주 맡는지, 희망해서 맡았는지, 강제로 맡겼는지, 직책이나 업무량이 얼마인지는 그 문항으로 알 수 없어요."));
  assert.equal((l1.data.follow_ups || [])[0]?.label, "담당은 의무인가");
  resetEdgeHarness();
  const l2 = await askEdge("2025년 저경력 교사 학년 교육과정 담당 문항은 무엇을 물었나요?", { level: 1, aiLevel: "basic" });
  assert.equal((l2.data.follow_ups || [])[0]?.label, "2025 Q47 문항이 묻는 것");
  resetEdgeHarness();
  const lg = await askEdge("저연차에게 학년 교육과정을 맡기고 초과근무도 허락되지 않아요. 커피·간식비 예산이 없어 회비를 걷어요.", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[저경력 교사의 학년 교육과정 담당 —"));
  // ⑥ B133
  resetEdgeHarness();
  const f1 = await askEdge("교직원 회의 때 교장 연설이 끝나면 즉시 퇴장한다고 해요", { level: 1, aiLevel: "basic" });
  assert.equal(f1.data.status, "service_answer");
  assert.equal(f1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 133 —"));
  const msgF = String(f1.data.message ?? "");
  assert.ok(msgF.includes("교장 연설이 끝나면 즉시 퇴장하는 회의 문화는 교직원회 안건·회의록·의견 제출 창구·교직원회 협의회 규정을 확인해 보세요 — 형식적 회의인지 의견 수렴 구조가 있는지가 핵심이에요."));
  assert.equal((f1.data.follow_ups || [])[0]?.label, "교장 연설 후 즉시 퇴장·형식적 회의");
  resetEdgeHarness();
  const f2 = await askEdge("보결 강사가 거의 없어 담임이 수업을 진행해요", { level: 1, aiLevel: "basic" });
  assert.equal((f2.data.follow_ups || [])[0]?.label, "보결 강사 부재로 담임 수업");
  resetEdgeHarness();
  const fg = await askEdge("보결 강사가 없어서 동학년끼리 보결을 돌려막아요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 133 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});


test("130회차: #1150 교육공동체협력과 · #1151 도서·벽지 3년 탈출권 · #1155 같은 학교 수≠집합 · #1163 종합 백분위 역산 · #1164 차분 역산 · 🧠 배치 134", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T05:20:00+09:00";
  // ① #1150
  resetEdgeHarness();
  const c1 = await askEdge("교육부에 교권보호 전담과가 생긴다던데, 1월부터 거기에 직접 넣으면 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(c1.data.status, "service_answer");
  assert.equal(c1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[교육공동체협력과 신설 — 2026-12-29 국무회의 의결·2027-01-01 시행 예정: 중앙 전담과는 정책 부서이지 개별 사건 접수 창구가 아니다"));
  const msgC = String(c1.data.message ?? "");
  assert.ok(msgC.includes("2026년 12월 30일 현재는 의결을 마치고 시행을 앞둔 단계예요."));
  assert.ok(msgC.includes("선생님 개별 사건을 직접 접수·심의하는 창구가 아니에요."));
  assert.ok(msgC.includes("교권보호위원회·교육활동보호센터 같은 소속 시도·지원청 절차로 이어가시는 게 실제 경로예요."));
  assert.equal((c1.data.follow_ups || [])[0]?.label, "신설 단계와 시행일(국무회의 의결·2027-01-01 시행 예정)");
  resetEdgeHarness();
  const cg = await askEdge("교육감 직속 교육활동보호담당관이 신설된다는데 언제부터인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[교육공동체협력과 신설 —"));
  assert.equal((cg.data.follow_ups || [])[0]?.label, "전남광주 대책 내용");
  // ② #1151
  resetEdgeHarness();
  const i1 = await askEdge("섬 학교에 가면 몇 년 있어야 나올 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(i1.data.status, "service_answer");
  assert.equal(i1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[도서·벽지 3년은 법정 탈출권 —"));
  assert.ok(!getAssistantSystems().join("\n").includes("[떠날 수 있는 최소 시간 사다리 —"));
  const msgI = String(i1.data.message ?? "");
  assert.ok(msgI.includes("3년은 강제 퇴출이 아니라 나가는 선택권이 열리는 시점이에요."));
  assert.ok(msgI.includes("오래 있고 싶으면 강제로 나가라는 조항이 아니에요 —"));
  assert.equal((i1.data.follow_ups || [])[0]?.label, "도서·벽지 3년 뒤 본인 희망 전보");
  resetEdgeHarness();
  const i2 = await askEdge("벽지 근무 마치고 바로 다시 벽지로 갈 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal((i2.data.follow_ups || [])[0]?.label, "재전입 문턱과 시도별 우대 속도");
  assert.ok(String(i2.data.message ?? "").includes("충남 보령은 벽지 재전입은 일반학교 실근무 2년 이상"));
  resetEdgeHarness();
  const ig = await askEdge("신규는 도서·벽지에 안 보내죠?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[도서·벽지 3년은 법정 탈출권 —"));
  // ③ #1155
  resetEdgeHarness();
  const s1 = await askEdge("수업시수하고 배구지수 둘 다 76개 학교를 조사했으니 같은 학교의 수업시수와 지수를 비교한 거죠?", { level: 1, aiLevel: "basic" });
  assert.equal(s1.data.status, "service_answer");
  assert.equal(s1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[같은 학교 수라도 같은 학교 집합이라고 볼 수 없다 —"));
  const msgS = String(s1.data.message ?? "");
  assert.ok(msgS.includes("학교 수가 같아도 꼭 같은 학교 집합이라는 뜻은 아니에요"));
  assert.ok(msgS.includes("사람 단위로 짝지어진 패널이 아니에요."));
  assert.equal((s1.data.follow_ups || [])[0]?.label, "같은 학교 수와 같은 학교 집합 구분");
  resetEdgeHarness();
  const sg = await askEdge("고학년 담임 수업시수 연결 149교와 공개 보기 분포 119교는 같은 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[같은 학교 수라도 같은 학교 집합이라고 볼 수 없다 —"));
  assert.equal((sg.data.follow_ups || [])[0]?.label, "학교 수 같아도 다른 통계");
  // ④ #1163
  resetEdgeHarness();
  const p1 = await askEdge("세종 2025 배구지수는 보이는데 조사항목 비율이 안 보이면 지수로 역산하면 되죠?", { level: 1, aiLevel: "basic" });
  assert.equal(p1.data.status, "service_answer");
  assert.equal(p1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[공개된 종합 백분위에서 미공개 개별 보기 비율을 역산하지 않는다 —"));
  const msgP = String(p1.data.message ?? "");
  assert.ok(msgP.includes("종합 백분위만으로는 특정 문항에 어떤 답을 몇 명이 골랐는지 알 수 없어요"));
  assert.ok(msgP.includes("확인되지 않은 자료는 0이나 없음으로 채우지 않아요."));
  assert.equal((p1.data.follow_ups || [])[0]?.label, "지수로 원응답 추정 금지");
  resetEdgeHarness();
  const pg = await askEdge("배구지수로 제 전보·퇴직을 예측할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[공개된 종합 백분위에서 미공개 개별 보기 비율을 역산하지 않는다 —"));
  // ⑤ #1164
  resetEdgeHarness();
  const d1 = await askEdge("지역 평균이랑 우리 학교 빼고 계산한 평균이 있으면, 빼서 우리 학교 선생님들 답을 알 수 있죠?", { level: 1, aiLevel: "basic" });
  assert.equal(d1.data.status, "service_answer");
  assert.equal(d1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[두 공개 집계의 차이로 특정 학교·응답자를 좁혀 묻는 차분 역산은 도와주지 않는다 —"));
  const msgD = String(d1.data.message ?? "");
  assert.ok(msgD.includes("공개된 두 숫자를 빼서 특정 학교나 소수 선생님들이 어떻게 답했는지 좁혀 드리기는 어려워요"));
  assert.ok(!getAssistantSystems().join("\n").includes("[지역 평균과 학교별 차이 —"));
  assert.equal((d1.data.follow_ups || [])[0]?.label, "공개 집계끼리 차이로 역산 금지");
  resetEdgeHarness();
  const d2 = await askEdge("작년보다 지역 평균이 올랐으니 우리 학교도 좋아진 거죠?", { level: 1, aiLevel: "basic" });
  assert.equal((d2.data.follow_ups || [])[0]?.label, "연도 차이와 같은 교사 변화 아님");
  resetEdgeHarness();
  const dg = await askEdge("지역 자료와 전국 자료의 보기 코드가 안 맞는데 뺄셈해도 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[두 공개 집계의 차이로 특정 학교·응답자를 좁혀 묻는 차분 역산은"));
  assert.equal((dg.data.follow_ups || [])[0]?.label, "지역·전국 보기 코드 대응 확인");
  // ⑥ B134
  resetEdgeHarness();
  const b1 = await askEdge("학교 행사를 학부모의 명을 받아 교장이 마음대로 추가·변경·신규 개설해요", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 134 —"));
  assert.equal((b1.data.follow_ups || [])[0]?.label, "학부모 명의 행사 임의 추가·변경");
  resetEdgeHarness();
  const b2 = await askEdge("관리자가 습관적 조퇴를 지양하라고 언급해요", { level: 1, aiLevel: "basic" });
  assert.ok(String(b2.data.message ?? "").includes("조퇴가 복무 규정상 권리라는 점을 먼저 짚어야 해요"));
  assert.equal((b2.data.follow_ups || [])[0]?.label, "습관적 조퇴 지양 발언");
  resetEdgeHarness();
  const b3 = await askEdge("외부강사 초빙에 대해 부정적인 인식을 보여요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[초빙·학교장 전입요청 통로의 넓이 —"));
  assert.equal((b3.data.follow_ups || [])[0]?.label, "외부강사 초빙 부정 인식");
  resetEdgeHarness();
  const bg = await askEdge("교직원 회의 때 교장 연설이 끝나면 즉시 퇴장한다고 해요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 134 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 133 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("131회차: #1161 세종 본청 직할 · #1165 동시전보 상한 · #1170 850명 미만 이분 · #1174 반복·연속·4년 공통 참여 · #1179 이상/초과 경계", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T05:50:00+09:00";
  // ① #1161
  resetEdgeHarness();
  const sj1 = await askEdge("세종은 교육지원청 자료가 안 보이네. 지원 안 해주는 지역인 거야?", { level: 1, aiLevel: "basic" });
  assert.equal(sj1.data.status, "service_answer");
  assert.equal(sj1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[세종은 본청 직할 구조 — 교육지원청이 없다는 것과 학교 지원이 없다는 것은 다르다(닷 훈련 138)]"));
  const msgSJ = String(sj1.data.message ?? "");
  assert.ok(msgSJ.includes("세종은 다른 시도처럼 여러 교육지원청으로 나누지 않고 교육청 본청이 직접 관할하는 구조예요."));
  assert.ok(msgSJ.includes("교육지원청 목록이 없는 것만으로 학교 지원이 없다고 볼 수는 없어요"));
  assert.equal((sj1.data.follow_ups || [])[0]?.label, "세종 본청 직할 구조");
  resetEdgeHarness();
  const sj2 = await askEdge("세종은 교육지원청이 없는데 전보는 어떻게 하나요?", { level: 1, aiLevel: "basic" });
  assert.equal((sj2.data.follow_ups || [])[0]?.label, "세종 지원 업무 문의 경로");
  resetEdgeHarness();
  const sjg = await askEdge("세종특별자치시교육청 조직도 보여줘", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[세종은 본청 직할 구조 —"));
  // ② #1165
  resetEdgeHarness();
  const si1 = await askEdge("우리 학교 선생님 절반이 만기인데 다 같이 나가나요?", { level: 1, aiLevel: "basic" });
  assert.equal(si1.data.status, "service_answer");
  assert.equal(si1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[한 학교에서 한꺼번에 몇 명까지 나가나 — 동시전보 상한과 남는 사람 순서는 시도마다 다르다(뮤즈 시도 전보·교류 보완 43)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[시도교류·전보 규정 —"));
  const msgSI = String(si1.data.message ?? "");
  assert.ok(msgSI.includes("만기가 한꺼번에 몰려도 전원이 다 같이 나가는 건 아니에요 — 시도마다 동시전보 상한이 있어요."));
  assert.ok(msgSI.includes("부산은 전보대상자가 그해 학교 전 교사의 50%를 초과하지 않도록 하며"));
  assert.equal((si1.data.follow_ups || [])[0]?.label, "시도별 동시전보 상한(부산 50%·제주 70%)");
  resetEdgeHarness();
  const si2 = await askEdge("만기인데 이 학교에 남고 싶어요. 누가 남나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(si2.data.message ?? "").includes("남기 희망자가 많을 때 부산은 당해 학교 단기근무자"));
  assert.equal((si2.data.follow_ups || [])[0]?.label, "남을 때 유보 순서(부산)");
  assert.ok(!getAssistantSystems().join("\n").includes("[희망이 안 되면 어디로 가나 —"));
  resetEdgeHarness();
  const si3 = await askEdge("특수학급 담당인데 동시전보 상한이 같나요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[한 학교에서 한꺼번에 몇 명까지 나가나 —"));
  assert.equal((si3.data.follow_ups || [])[0]?.label, "특수·비교과 상한과 신설학교 분산");
  resetEdgeHarness();
  const si4 = await askEdge("신설학교 개교 멤버인데 한꺼번에 만기가 돼요.", { level: 1, aiLevel: "basic" });
  assert.ok(String(si4.data.message ?? "").includes("부산은 신설·통폐합 학교 최초 정기전보 때 50% 초과 예상 인원 범위에서 개교 당시 전입자"));
  assert.ok(!getAssistantSystems().join("\n").includes("[신설학교는 만기 전 이동 통로이자"));
  resetEdgeHarness();
  const si5 = await askEdge("제주는 동일교 재직교사 70% 이내로 전보한다던데 도서학교도 그런가요?", { level: 1, aiLevel: "basic" });
  assert.ok(getAssistantSystems().join("\n").includes("[한 학교에서 한꺼번에 몇 명까지 나가나 —"));
  assert.ok(!getAssistantSystems().join("\n").includes("[도서·벽지 3년은 법정 탈출권 —"));
  resetEdgeHarness();
  const si6 = await askEdge("인천은 50% 이상이 동시전보되면 연장할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(si6.data.message ?? "").includes("인천 구본(2014학년도 기준, 현행 미확인)"));
  resetEdgeHarness();
  const sig = await askEdge("만기인데 희망한 곳이 다 안 되면 그냥 남나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[한 학교에서 한꺼번에 몇 명까지 나가나 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[희망이 안 되면 어디로 가나 —"));
  resetEdgeHarness();
  const sig2 = await askEdge("특수지역 채용은 5년 동안 전보 제한인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[한 학교에 한꺼번에 몇 명까지 나가나 —"));
  // ③ #1170
  resetEdgeHarness();
  const e1 = await askEdge("세종에서 850명 이상이 나머지보다 평균이 낮다면 작은 학교는 모두 더 힘들다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(e1.data.status, "service_answer");
  assert.equal(e1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[850명 미만 전체 평균은 8개 규모 구간과 다른 별도 비교 집단 —"));
  const msgE = String(e1.data.message ?? "");
  assert.ok(msgE.includes("850명 미만에는 학생 수가 서로 다른 학교들이 함께 들어 있어서, 그 학교들의 전체 평균이에요."));
  assert.ok(msgE.includes("이 비교는 차이가 없을 가능성도 배제하지 못하니"));
  assert.equal((e1.data.follow_ups || [])[0]?.label, "작은 학교가 모두 힘들다는 뜻은 아니다");
  resetEdgeHarness();
  const e2 = await askEdge("850명 이상이랑 850명 미만으로 나눈 비교는 8개 규모 구간과 어떻게 다른가요?", { level: 1, aiLevel: "basic" });
  assert.equal((e2.data.follow_ups || [])[0]?.label, "850명 미만 전체와 8개 규모 구간 구분");
  assert.ok(!getAssistantSystems().join("\n").includes("[학교 규모와 만족·근무 지속 —"));
  resetEdgeHarness();
  const eg = await askEdge("850명 이상 학교가 몇 곳인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[850명 미만 전체 평균은 8개 규모 구간과 다른 별도 비교 집단 —"));
  resetEdgeHarness();
  const eg2 = await askEdge("850명 이상 학교가 22~23시간 보기를 고른 비율이 8.8%p 높다는데 8.8시간 더 많은 건가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[850명 미만 전체 평균은 8개 규모 구간과 다른 별도 비교 집단 —"));
  // ④ #1174
  resetEdgeHarness();
  const r1 = await askEdge("4년 내내 참여한 학교가 반복 참여한 학교랑 같나요?", { level: 1, aiLevel: "basic" });
  assert.equal(r1.data.status, "service_answer");
  assert.equal(r1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[반복 참여·연속 참여·4년 공통 참여는 다른 범위다 —"));
  const msgR = String(r1.data.message ?? "");
  assert.ok(msgR.includes("반복 참여는 2023~2026 네 번의 조사 중 두 해 이상 참여한 학교예요."));
  assert.ok(msgR.includes("연속 참여는 이어지는 두 해 이상에 참여한 학교예요"));
  assert.ok(msgR.includes("어느 경우든 매년 같은 선생님이 응답했다는 뜻은 아니에요"));
  assert.equal((r1.data.follow_ups || [])[0]?.label, "반복·연속·4년 공통 참여 구분");
  resetEdgeHarness();
  const r2 = await askEdge("우리 학교는 2023년이랑 2025년에만 참여했어요. 이렇게 띄엄띄엄 참여해도 연속 참여인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((r2.data.follow_ups || [])[0]?.label, "띄엄띄엄 참여와 연속 참여");
  assert.ok(!getAssistantSystems().join("\n").includes("[아플 때 세 층 —"));
  resetEdgeHarness();
  const r3 = await askEdge("4개년 참여 학교가 매년 같은 선생님이 응답한 학교인가요?", { level: 1, aiLevel: "basic" });
  assert.equal((r3.data.follow_ups || [])[0]?.label, "학교 참여≠같은 교사 응답");
  resetEdgeHarness();
  const rg = await askEdge("2025~2026 공통 참여 학교 수 알려줘", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[반복 참여·연속 참여·4년 공통 참여는 다른 범위다 —"));
  // ⑤ #1179
  resetEdgeHarness();
  const b1 = await askEdge("정확히 80%인 교육지원청도 80% 이상에 포함해요? 80% 넘는 곳만 보여줘.", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[이상과 초과의 경계 — 이상은 그 값 포함(≥), 초과는 그 값을 넘는 것(>) — 판정은 원래 분자·분모로(닷 훈련 142)]"));
  const msgB = String(b1.data.message ?? "");
  assert.ok(msgB.includes("이상은 그 값을 포함(≥)하고 초과는 그 값을 넘는 것(>)이에요"));
  assert.ok(msgB.includes("경계 포함 여부는 화면에 반올림된 표시값만이 아니라 원래 분자·분모로 판정해요."));
  assert.ok(msgB.includes("이 비율의 분모는 해당 관할 명부의 학교 수이지 교원 수나 설문 응답자 수가 아니에요."));
  assert.equal((b1.data.follow_ups || [])[0]?.label, "이상(≥)과 초과(>)의 경계");
  resetEdgeHarness();
  const b2 = await askEdge("반올림해서 80.0%로 표시된 곳은 80% 이상에 포함되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((b2.data.follow_ups || [])[0]?.label, "반올림 표시값과 경계 판정");
  resetEdgeHarness();
  const bg = await askEdge("80% 넘는 곳만 보여줘", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[이상과 초과의 경계 —"));
  resetEdgeHarness();
  const bg2 = await askEdge("만족도 80% 이상인 학교 알려줘", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[이상과 초과의 경계 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("132회차: #1180 정부 추진안 네 단계 · #1181 가산점 유통기한 · #1186 전국·지역 제외 전국 비교 · #1192 참여 학교 생활권 집중 · #1196 과도 업무 응답과 전체 업무량 · 배치 135", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T06:30:00+09:00";
  // ① #1180
  resetEdgeHarness();
  const ab1 = await askEdge("이제 정당한 생활지도는 아동학대법 적용이 제외됐죠? 학부모 출입도 6개월 막을 수 있죠?", { level: 1, aiLevel: "basic" });
  assert.equal(ab1.data.status, "service_answer");
  assert.equal(ab1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[정부 추진안을 현행법으로 답하지 않기 — 발표·국회 개정·공포·시행을 네 단계로 나눈다(뮤즈 훈련 1180)]"));
  const msgAB = String(ab1.data.message ?? "");
  assert.ok(msgAB.includes("그 소식은 정부가 2026년 11월 26일에 발표한 추진안 단계예요 — 아직 현행법으로 시행되는 건 아니에요."));
  assert.ok(msgAB.includes("학부모 학교 출입 제한(6개월 이내)도 교원지위법 개정을 추진하는 단계라 아직 현행법은 아니에요."));
  assert.equal((ab1.data.follow_ups || [])[0]?.label, "발표·추진·개정·시행 네 단계");
  resetEdgeHarness();
  const ab2 = await askEdge("변호사비 500만원까지 지원되죠?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ab2.data.message ?? "").includes("변호사비 상향은 2027년 표준약관 조정 예정이에요 — 지금 사건에는 현행 한도(2026년 수사 단계 330만원·심급별 660만원 기준)가 적용돼요."));
  assert.equal((ab2.data.follow_ups || [])[0]?.label, "변호사비 2027년 예정과 현행 한도");
  resetEdgeHarness();
  const abg = await askEdge("학부모가 저를 아동학대로 신고했어요. 뉴스에서 변호사 지원이 소송 시작부터 된다던데, 지금 바로 받을 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[정부 추진안을 현행법으로 답하지 않기 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[아동학대 신고 뒤 변호사 지원·교육감 의견·직위해제 제한(뮤즈 165)]"));
  // ② #1181
  resetEdgeHarness();
  const sc1 = await askEdge("전 학교에서 받은 교육감 표창, 이번 전보에도 점수가 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(sc1.data.status, "service_answer");
  assert.equal(sc1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[가산점 유통기한 — 현임교 한정형·최근 N년형·취득일 동결형 세 가지 시계로 먼저 가른다(뮤즈 시도 전보·교류 보완 44)]"));
  const msgSC = String(sc1.data.message ?? "");
  assert.ok(msgSC.includes("전보 가산점은 평생 쌓이는 자산이 아니라 시도마다 인정 창(현임교 한정·최근 N년·취득일 동결)이 닫히는 방식이 달라요"));
  assert.ok(msgSC.includes("부산은 현임교 근무기간 중 최상위 1종 표창만 인정해요 — 전임교에서 받은 표창은 이번 전보 사정에서 점수가 되지 않아요."));
  assert.equal((sc1.data.follow_ups || [])[0]?.label, "부산 현임교·최근 2년·취득일 동결");
  resetEdgeHarness();
  const sc2 = await askEdge("제주에서 서귀포 실적이 몇 년 전까지 인정되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sc2.data.message ?? "").includes("제주는 경합지역 전입 시 최근 5년 이내의 가·감산점만 더하고"));
  assert.equal((sc2.data.follow_ups || [])[0]?.label, "제주 최근 5년·최근 인사구역");
  resetEdgeHarness();
  const scg = await askEdge("경기에서 전보유예하면 다음 전보 때 점수가 더 쌓이나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[가산점 유통기한 —"));
  // ③ #1186
  resetEdgeHarness();
  const nt1 = await askEdge("경기와 전국을 비교했는데 왜 다른 표랑 평균이 달라요? 전국 평균에는 경기도 들어가나요?", { level: 1, aiLevel: "basic" });
  assert.equal(nt1.data.status, "service_answer");
  assert.equal(nt1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[전국 전체·해당 지역 제외 전국·도내 타 지원청 비교를 구별한다 — 비교 기준이 다르면 숫자도 달라진다(닷 훈련 143)]"));
  const msgNT = String(nt1.data.message ?? "");
  assert.ok(msgNT.includes("전국 전체 평균에는 경기도 포함돼요 — 「전국 전체」와 「경기를 뺀 전국」은 서로 다른 비교군이에요."));
  assert.ok(msgNT.includes("경기와 다른 지역을 비교하려고 경기를 뺀 전국 평균을 따로 계산할 수도 있어요"));
  assert.equal((nt1.data.follow_ups || [])[0]?.label, "전국 전체·지역 제외 전국 구분");
  resetEdgeHarness();
  const nt2 = await askEdge("도내 다른 교육지원청과 비교한 건 전국 비교가 아니죠?", { level: 1, aiLevel: "basic" });
  assert.ok(String(nt2.data.message ?? "").includes("도내 다른 교육지원청과 비교한 기준(예: 해당 교육지원청을 제외한 도내 비교)은 도내 다른 지원청 비교이지 전국 비교가 아니에요."));
  assert.equal((nt2.data.follow_ups || [])[0]?.label, "도내 타 지원청 비교는 전국 아님");
  resetEdgeHarness();
  const ntg = await askEdge("지역 보기와 전국 집계 보기 표기가 다른데 비교해도 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[전국 전체·해당 지역 제외 전국·도내 타 지원청 비교를 구별한다 —"));
  // ④ #1192
  resetEdgeHarness();
  const pc1 = await askEdge("참여 학교가 강릉·원주·춘천에 몰려 있으면 강원 전체를 대표한다고 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(pc1.data.status, "service_answer");
  assert.equal(pc1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[참여 학교가 특정 생활권에 집중되면 도 전체 대표성을 과장하지 않는다 — 참여 학교 구성과 참여율은 다른 지표다(닷 훈련 144)]"));
  assert.ok(String(pc1.data.message ?? "").includes("참여 학교가 어느 지역에 모여 있는지도 봐야 해요 — 전체 학교가 고르게 참여하지 않았다면 도 평균만으로 모든 지역의 교직문화를 설명하기 어려워요."));
  assert.equal((pc1.data.follow_ups || [])[0]?.label, "참여 학교 지역 편중과 대표성");
  resetEdgeHarness();
  const pcg = await askEdge("참여율이 80%면 그 지역 선생님 80%가 답한 거죠?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[참여 학교가 특정 생활권에 집중되면 도 전체 대표성을 과장하지 않는다 —"));
  // ⑤ #1196
  resetEdgeHarness();
  const pt1 = await askEdge("정보기기 관리 같은 과도한 업무를 안 한다는 응답이 많으면 그 지역 담임은 수업 준비할 시간이 많겠네요?", { level: 1, aiLevel: "basic" });
  assert.equal(pt1.data.status, "service_answer");
  assert.equal(pt1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[특정 과도 업무를 「안 한다」는 응답과 전체 교사 업무량은 다른 문제다 — 한 항목으로 업무 부담 전체를 말하지 않는다(닷 훈련 145)]"));
  const msgPT = String(pt1.data.message ?? "");
  assert.ok(msgPT.includes("그 항목만으로는 수업 준비 시간이 충분한지 알 수 없어요 — 수업시수, 학생 생활지도, 다른 행정업무는 따로 봐야 해요."));
  assert.ok(msgPT.includes("「안 한다」는 응답은 그 항목 하나에 대한 응답이지 전체 교사 업무량을 뜻하지 않아요."));
  assert.equal((pt1.data.follow_ups || [])[0]?.label, "수업시수·생활지도·다른 업무 구분");
  resetEdgeHarness();
  const ptg = await askEdge("2024년 교직원 스포츠에서 '안 한다'를 고르지 않았으면 다 강제 참여인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[특정 과도 업무를 「안 한다」는 응답과 전체 교사 업무량은 다른 문제다 —"));
  // ⑥ 배치 135
  resetEdgeHarness();
  const bf1 = await askEdge("병가를 제출했으나 두 달간 업무가 중단됐어요", { level: 1, aiLevel: "basic" });
  assert.equal(bf1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 135 —"));
  assert.ok(String(bf1.data.message ?? "").includes("병가는 복무 규정상 권리예요 — 병가 정책의 서면 기준과 가정통신문 내용·목적·개인정보 포함 여부·교직원회 협의 절차를 확인하고"));
  assert.equal((bf1.data.follow_ups || [])[0]?.label, "병가 통제(정책 불명확·두 달 업무 중단)");
  resetEdgeHarness();
  const bf2 = await askEdge("학부모회 주관으로 운동회가 개최되고 교사가 주말에 근무해요", { level: 1, aiLevel: "basic" });
  assert.equal((bf2.data.follow_ups || [])[0]?.label, "학부모회 주관 운동회·교사 주말 근무");
  resetEdgeHarness();
  const bfg = await askEdge("병가를 사용한 교직원과 개별 면담을 실시해요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 135 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 134 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});


test("133회차: #1197 기초학력 전문교원 의무배치 · #1198 징계 이력과 전보·시도교류 · #1202 과거 기록·최신 부재 · #1205 표본 없는 규모 · #1210 경기 교장 관내전보 4년 · 배치 136", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T07:30:00+09:00";
  // ① #1197
  resetEdgeHarness();
  const bl1 = await askEdge("경북은 100교 확대라던데 전국 다 그런가요?", { level: 1, aiLevel: "basic" });
  assert.equal(bl1.data.status, "service_answer");
  assert.equal(bl1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[기초학력 전문교원 의무배치 — 교육위 의결은 단계이고 현행 배치가 아니다(뮤즈 훈련 1197)]"));
  const msgBL = String(bl1.data.message ?? "");
  assert.ok(msgBL.includes("그 안은 2026년 12월 2일 국회 교육위원회에서 의결된 개정안 단계예요 — 아직 현행법이 아니에요."));
  assert.ok(msgBL.includes("경북의 2027년 기초학력 전담교사 초등 100교 확대는 시도교육청 계획안 단계이고, 전국 모든 학교에 적용되는 제도가 아니에요."));
  assert.equal((bl1.data.follow_ups || [])[0]?.label, "경북 100교 확대와 전국 제도 구분");
  resetEdgeHarness();
  const bl2 = await askEdge("내년이면 우리 학교에도 기초학력 전문교원이 의무로 오죠?", { level: 1, aiLevel: "basic" });
  assert.ok(String(bl2.data.message ?? "").includes("어느 규모부터인지, 별도 정원으로 오는지, 시행일이 언제인지는 공개 보도에서 아직 정해지지 않았어요."));
  assert.equal((bl2.data.follow_ups || [])[0]?.label, "우리 학교 학습지원 담당교원 지정·시수 조정 확인");
  // ② #1198
  resetEdgeHarness();
  const dc1 = await askEdge("음주운전 징계 후 몇 년 지나면 인천으로 전입할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(dc1.data.status, "service_answer");
  assert.equal(dc1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[징계 이력과 전보·시도교류 — 관내 비정기전보와 시도교류는 방향이 반대다(뮤즈 시도 전보·교류 보완 45)]"));
  assert.ok(String(dc1.data.message ?? "").includes("인천은 징계처분 기록이 말소되지 않으면 전입·전출이 배제되고, 음주운전 징계는 처분일 기준 5년이 지나지 않으면 전입이 배제돼요."));
  assert.equal((dc1.data.follow_ups || [])[0]?.label, "인천 기록말소·음주 5년·4대 비위");
  resetEdgeHarness();
  const dc2 = await askEdge("사면을 받았으면 4대 비위 징계 이력이 있어도 교류가 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal((dc2.data.follow_ups || [])[0]?.label, "경기 승진제한기간·사면자");
  // ③ #1202
  resetEdgeHarness();
  const or1 = await askEdge("가고 싶은 지역은 올해 정보가 하나도 없고 예전 건 많은데 어떻게 골라요?", { level: 1, aiLevel: "basic" });
  assert.equal(or1.data.status, "service_answer");
  assert.equal(or1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[과거 기록은 많고 최신 자료가 없는 지역의 학교 선택 — 최신 부재를 0점이나 현재 평가로 바꾸지 않는다(닷 훈련 146)]"));
  assert.ok(String(or1.data.message ?? "").includes("올해 자료가 없으면 지금 분위기를 단정하긴 어려워요."));
  assert.equal((or1.data.follow_ups || [])[0]?.label, "과거 기록에서 볼 수 있는 것");
  // ④ #1205
  resetEdgeHarness();
  const ms1 = await askEdge("학생 50명 정도 되는 강원 학교에 갈 건데 도 학교환경 평균을 보면 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ms1.data.status, "service_answer");
  assert.equal(ms1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[지역에 흔한 학생 수 규모가 최신 지수 표본에 없을 때 — 도 평균이 그 규모를 대표하지 않는다(닷 훈련 147)]"));
  assert.ok(String(ms1.data.message ?? "").includes("도 평균이 있더라도 그 평균을 계산할 때 관심 학교의 학생 수 규모가 포함됐는지 먼저 봐야 해요."));
  assert.equal((ms1.data.follow_ups || [])[0]?.label, "해당 규모가 표본에 있는지 확인");
  // ⑤ #1210
  resetEdgeHarness();
  const gg1 = await askEdge("경기 초등학교인데 교장선생님이 올해로 3년차예요. 새 기준이면 내년에 무조건 바뀌나요? 그럼 학교 분위기도 달라지겠죠?", { level: 1, aiLevel: "basic" });
  assert.equal(gg1.data.status, "service_answer");
  assert.equal(gg1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[경기 교장 관내전보 4년 원칙 — 2027.3.1. 임용 교장부터 적용, 현임 교장·교사에게 소급하지 않는다(뮤즈 훈련 1210)]"));
  assert.ok(String(gg1.data.message ?? "").includes("지금 재직 중인 교장이 2027년 3월 1일 전에 임용되셨다면 새 4년 원칙을 소급 적용하지 않아요 — 내년 이동을 단정할 수 없어요."));
  assert.equal((gg1.data.follow_ups || [])[0]?.label, "현임 교장 소급 여부");
  resetEdgeHarness();
  const gg2 = await askEdge("교감이나 교사도 경기 교장 관내전보 4년 기준이 적용되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(gg2.data.message ?? "").includes("이 원칙은 경기 공립 유치원·초등·특수학교(급) 교(원)장의 관내전보에만 적용돼요 — 교사·교감 전보 주기, 시·군간 전보, 다른 시도로 확장하지 않아요."));
  assert.equal((gg2.data.follow_ups || [])[0]?.label, "교사·교감·시군간 전보로 확장되나");
  // ⑥ 배치 136
  resetEdgeHarness();
  const bf1 = await askEdge("조퇴 횟수를 세어서 직원회의에서 공개적으로 언급하고 조퇴 사유에 개인 업무는 불가라고 해요", { level: 1, aiLevel: "basic" });
  assert.equal(bf1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 136 —"));
  assert.ok(String(bf1.data.message ?? "").includes("조퇴 횟수를 직원회의에서 공개하는 것은 복무 사용을 위축시킬 수 있어요"));
  assert.equal((bf1.data.follow_ups || [])[0]?.label, "조퇴 횟수 공개·사유 제한");
  resetEdgeHarness();
  const bf2 = await askEdge("부장을 맡는 교사가 부족해서 2정 교사들이 부장을 담당해요", { level: 1, aiLevel: "basic" });
  assert.equal((bf2.data.follow_ups || [])[0]?.label, "다면평가 동점·배정 점수표·2정 부장");
  resetEdgeHarness();
  const bfg1 = await askEdge("학급당 25~26명이고 출퇴근 08:40-16:40이에요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 136 —"));
  resetEdgeHarness();
  const dcg = await askEdge("비정기전보 신청하면 원하는 학교로 갈 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[징계 이력과 전보·시도교류 —"));
  resetEdgeHarness();
  const msg = await askEdge("850명 미만 전체 평균은 소규모 학교 평균인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[지역에 흔한 학생 수 규모가 최신 지수 표본에 없을 때 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("134회차: #1211 부담 학급 담임 가산 속도·상한 · #1212 연도별 집계 가중 차이 · #1217 집계표 행 개수 · #1221 두 시 한 교육지원청 · #1225 지원청 수치 미표시 · 배치 137", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T09:30:00+09:00";
  // ① #1211
  resetEdgeHarness();
  const cb1 = await askEdge("부산은 과밀학급 담임 가산이 언제부터 적용되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(cb1.data.status, "service_answer");
  assert.equal(cb1.data.support_kind, "career");
  assert.ok(String(cb1.data.message ?? "").includes("부산에서 근무하시는군요. 선생님은 어떤 직렬이세요 — 일반·특수·보건·사서·상담·영양 중 어디에 해당하세요?"));
  assert.equal((cb1.data.follow_ups || [])[0]?.label, "일반 초등 담임이에요");
  resetEdgeHarness();
  const cb2 = await askEdge("경기 6학년 담임 가산은 1년에 몇 월인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(cb2.data.message ?? "").includes("경기(2027학년도 경기도교육공무원인사관리세부기준 유치원·초등, 68차 개정 2026.10.28., goe.go.kr) 업무가산표의 6학년 담임교사 경력은 2011학년도 1년 1월·2012학년도 이후 1년 3월"));
  assert.equal((cb2.data.follow_ups || [])[0]?.label, "경기 6학년 1년 3월·1학년 미확인");
  // ② #1212
  resetEdgeHarness();
  const wd1 = await askEdge("업무전담팀이 작년 54%에서 올해 49%로 줄었죠?", { level: 1, aiLevel: "basic" });
  assert.equal(wd1.data.status, "service_answer");
  assert.equal(wd1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[업무전담팀 수치의 연도별 집계 가중 차이 — 같은 이름의 수치라도 가중이 다르면 증감으로 읽지 않는다(닷 훈련 148)]"));
  assert.ok(String(wd1.data.message ?? "").includes("A학교는 1건 모두 있다, B학교는 9건 모두 없다라면 학교 동일가중은 50%, 응답가중은 10%예요"));
  resetEdgeHarness();
  const wd2 = await askEdge("작년 전담팀 54%, 올해 49%면 전담팀을 줄인 거죠?", { level: 1, aiLevel: "basic" });
  assert.equal((wd2.data.follow_ups || [])[0]?.label, "같은 기준으로 다시 계산하기");
  // ③ #1217
  resetEdgeHarness();
  const tr1 = await askEdge("청주 자료에 94개 항목이 있다는데 94명이 조사에 참여한 거예요?", { level: 1, aiLevel: "basic" });
  assert.equal(tr1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[문항 집계표의 행 개수 — 응답자 수나 조사 문항 수가 아니다(닷 훈련 149)]"));
  assert.ok(String(tr1.data.message ?? "").includes("표의 줄 수는 응답자 수도 실제 설문 문항 수도 아니에요."));
  assert.equal((tr1.data.follow_ups || [])[0]?.label, "행 수와 조사 문항 수 구분");
  // ④ #1221
  resetEdgeHarness();
  const md1 = await askEdge("계룡으로 전보를 생각 중인데 논산계룡 평균을 보면 계룡만의 문화나 전보 방식도 알 수 있겠죠?", { level: 1, aiLevel: "basic" });
  assert.equal(md1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[두 시를 한 교육지원청이 관할할 때 — 관할·행정구역·통근 생활권·인사 권역을 각각 구분한다(닷 훈련 150)]"));
  assert.ok(String(md1.data.message ?? "").includes("지원청 평균이 있다면 두 지역을 합친 자료일 수 있으니 한 지역만의 문화·전보 방식 수치로 읽으면 안 돼요."));
  assert.equal((md1.data.follow_ups || [])[0]?.label, "지원청 평균을 한 지역 수치로 읽지 않기");
  // ⑤ #1225
  resetEdgeHarness();
  const ud1 = await askEdge("우리 지원청 점수가 안 보이는데 도 평균은 있으니 우리 청의 학교는 한 곳도 조사에 참여하지 않았죠?", { level: 1, aiLevel: "basic" });
  assert.equal(ud1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[지원청별 수치가 안 보인다고 도 평균 기여 학교가 0곳이라는 뜻은 아니다(닷 훈련 151)]"));
  assert.ok(String(ud1.data.message ?? "").includes("그렇다고 볼 수는 없어요 — 소속 학교 일부가 도 평균에 포함되더라도 지원청 결과는 따로 보이지 않을 수 있어요."));
  assert.equal((ud1.data.follow_ups || [])[0]?.label, "미표시 ≠ 기여 0곳");
  // ⑥ 배치 137
  resetEdgeHarness();
  const bf1 = await askEdge("교장·교감이 부장 정하는 데 소극적이고 제비뽑기를 정당하다고 여겨요", { level: 1, aiLevel: "basic" });
  assert.equal(bf1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 137 —"));
  assert.ok(String(bf1.data.message ?? "").includes("부장·업무를 제비뽑기로 정하는 것은 관리자·교원인사위원회의 인사·업무분장 권한을 피하는 것일 수 있어요"));
  assert.equal((bf1.data.follow_ups || [])[0]?.label, "제비뽑기 부장·녹색학부모회");
  resetEdgeHarness();
  const bf2 = await askEdge("해당 내용 없음", { level: 1, aiLevel: "basic" });
  assert.ok(String(bf2.data.message ?? "").includes("「해당 내용 없음」은 고충 없음·좋은 학교로 해석하지 말고"));
  assert.equal((bf2.data.follow_ups || [])[0]?.label, "무응답·결측 메타 문장");
  resetEdgeHarness();
  const bfg1 = await askEdge("세종은 교육지원청 자료가 안 보이네. 지원 안 해주는 지역인 거야?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[지원청별 수치가 안 보인다고 도 평균 기여 학교가 0곳이라는 뜻은 아니다(닷 훈련 151)]"));
  resetEdgeHarness();
  const bfg2 = await askEdge("회의 때 고함을 지르고 기본 반말을 써요", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[현장 표현 배치 137 —"));
  resetEdgeHarness();
  const bfg3 = await askEdge("1학년 담임 맡으면 전보에 도움이 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(!getAssistantSystems().join("\n").includes("[부담 학급 담임 가산의 속도와 상한 —"));
  process.env.QA_POLICY_NOW = "2026-12-27T11:00:00+09:00";
});



test("135회차: #1226 지역 평균≠전형적 학교 경험 · #1229 늘봄지원실장 복귀 처우 · 🧠 배치 138 현장 표현 · #1251/#1254 Lv.1 잠금 안내 · 토스 종료하기 FAQ", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T10:30:00+09:00";
  // ① #1226
  resetEdgeHarness();
  const avg1 = await askEdge("이 지역 평균이 70점이면 대부분 학교가 70점 근처겠죠? 제가 갈 학교도 그쯤일까요?", { level: 1, aiLevel: "basic" });
  assert.equal(avg1.data.status, "service_answer");
  assert.equal(avg1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[지역 평균은 전형적인 학교의 경험이 아니다 — 평균·중앙값·분포를 나눠 읽는다(뮤즈 훈련 2026-12-28 07:31)]"));
  assert.ok(String(avg1.data.message ?? "").includes("평균은 소수 학교의 아주 높거나 낮은 값에 끌려갈 수 있어서"));
  assert.ok(String(avg1.data.message ?? "").includes("평균은 값들의 합을 개수로 나눈 값이고, 중앙값은 크기순으로 놓았을 때 가운데 값이에요."));
  assert.equal(avg1.data.follow_ups?.[0]?.label, "평균과 중앙값의 차이");
  // ② #1229
  resetEdgeHarness();
  const nb1 = await askEdge("전남에서 늘봄전담실장 2년 하고 돌아오는데 부가점도 받고 유예도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(nb1.data.status, "service_answer");
  assert.equal(nb1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[늘봄지원실장(늘봄전담실장) 복귀 처우 — 시도마다 정반대다"));
  assert.ok(String(nb1.data.message ?? "").includes("전남은 임기만료자 중 전보 유예를 하지 않은 사람에게 부가점"));
  assert.equal(nb1.data.follow_ups?.[0]?.label, "전남 부가점·유예 택일");
  resetEdgeHarness();
  const nb2 = await askEdge("경기 늘봄전담실장 끝나면 원하는 학교로 바로 전보되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(nb2.data.message ?? "").includes("경기는 2027학년도부터 임기를 마치고 원 직위로 전직한 늘봄전담실장에게 근무년수 50%를 전보 가산으로 주고"));
  // ③ 🧠 배치 138
  resetEdgeHarness();
  const b1 = await askEdge("경기의 한 학교는 교사 의견 반영이 부족하고 수직적 학교 문화가 존재하며 학교 민주주의가 역행하고 있다고 적었어요. 학교장 주도의 교육과정이 운영되고 있다고 합니다.", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 138 — 학교 민주주의 역행·수직적 문화·학교장 주도 교육과정"));
  assert.ok(String(b1.data.message ?? "").includes("의견 반영 부족·수직적 학교 문화·일방적 운영·학교 민주주의 역행은"));
  assert.equal(b1.data.follow_ups?.[0]?.label, "수직적 문화·민주주의 역행 확인");
  resetEdgeHarness();
  const b2 = await askEdge("서울의 한 학교는 동료 분위기는 양호하지만 학부모의 악성 민원이 다수 발생하고, 업무량이 많으며 부장과 소수의 계원이 과도한 업무를 처리합니다. 교실 급식이 이루어지고 1·2학년은 돌봄 교실 사용으로 인해 방과후 교실을 제공해야 합니다.", { level: 1, aiLevel: "basic" });
  assert.ok(String(b2.data.message ?? "").includes("악성 민원·학생·학부모 민원·학교폭력 신고가 많으면"));
  assert.equal(b2.data.follow_ups?.[0]?.label, "악성 민원 응대 분담");
  // ④ Lv.1 잠금 안내(정오 후)
  resetEdgeHarness();
  const r1 = await askEdge("해강초 기관보고서 내용 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(r1.data.status, "level_locked");
  assert.ok(String(r1.data.message ?? "").includes("개인회원 Lv.1부터 열려요(회원증을 만드는 것만으로는 Lv.1이 열리지 않아요)"));
  assert.ok(String(r1.data.message ?? "").includes("2026 조사 1스테이지(13문항)를 마쳐 경험치(EXP) 100 이상을 채우면 Lv.1이 되고"));
  assert.ok(!String(r1.data.message ?? "").includes("교사 인증"));
  resetEdgeHarness();
  const r2 = await askEdge("해강초 기관보고서 내용 알려줘", { level: 0, aiLevel: "basic", body: { identity_notice_shown_kind: "anonymous" } });
  assert.equal(r2.data.status, "level_locked");
  assert.ok(String(r2.data.message ?? "").includes("회원증(회원번호)을 만들면 Lv.0으로 시작하고, 회원증 발급만으로는 Lv.1이 열리지 않아요."));
  assert.ok(String(r2.data.message ?? "").includes("설문 1스테이지 13문항 완료 시 경험치 100·배구공 100 적립"));
  // ⑤ 토스 종료하기 FAQ
  resetEdgeHarness();
  const t1 = await askEdge("종료하기 버튼이 모바일에서는 안보여", { level: 2, aiLevel: "smart" });
  assert.equal(t1.data.status, "service_answer");
  assert.equal(t1.data.title, "토스 게임 종료하기 버튼이 모바일에서 안 보여요");
  assert.ok(String(t1.data.message ?? "").includes("「종료하기」 버튼"));
});



test("136회차: #1233 같은 학교≠같은 교사 · #1236 업무전담팀 vs 학교업무지원센터 · #1242 비교집단 민감도 · #1245 백분위 간격≠원점수 간격 · #1246 이중 보상 금지 · #1249 지수 0곳≠문항 기록 없음 · 불편·오류 제보 감사 인사", async () => {
  process.env.QA_POLICY_NOW = "2026-12-28T10:30:00+09:00";
  // ① #1233
  resetEdgeHarness();
  const st1 = await askEdge("시수와 공문 기안 자료가 같은 학교 84곳에서 나왔으니 수업 많은 선생님이 공문도 많이 쓰는지 알 수 있겠죠?", { level: 1, aiLevel: "basic" });
  assert.equal(st1.data.status, "service_answer");
  assert.equal(st1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[같은 학교에 포함됐다고 같은 교사가 답한 것은 아니다 — 학교 수준과 개인 수준을 나눈다(닷 훈련 152)]"));
  assert.ok(String(st1.data.message ?? "").includes("같은 학교의 자료인지 확인한 것과 같은 선생님이 두 질문에 답했는지는 다른 문제예요."));
  assert.equal(st1.data.follow_ups?.[0]?.label, "같은 선생님인지 확인하는 방법");
  // ② #1236
  resetEdgeHarness();
  const tt1 = await askEdge("전북에 업무전담팀 없는 곳이 많다는데 교육지원청에서도 아무것도 안 도와주나요?", { level: 1, aiLevel: "basic" });
  assert.equal(tt1.data.status, "service_answer");
  assert.equal(tt1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[교내 업무전담팀과 교육지원청 학교업무지원센터는 서로 다른 조직이다(닷 훈련 153)]"));
  assert.ok(String(tt1.data.message ?? "").includes("학교 안에서 업무를 나눠 맡는 교내 업무전담팀과 교육지원청에서 여러 학교의 일을 지원하는 학교업무지원센터는 서로 달라요."));
  assert.equal(tt1.data.follow_ups?.[0]?.label, "학교업무지원센터 업무 범위");
  // ③ #1242
  resetEdgeHarness();
  const cs1 = await askEdge("어느 지역이 더 부담이 낮아요? 전체 순위와 제가 원하는 학교만 골랐을 때 순위가 반대인데요.", { level: 1, aiLevel: "basic" });
  assert.equal(cs1.data.status, "service_answer");
  assert.equal(cs1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[비교하는 학교 집단을 바꾸면 차이의 방향이 달라질 수 있다 — 비교집단 선택 민감도(닷 훈련 154)]"));
  assert.ok(String(cs1.data.message ?? "").includes("전체 학교를 비교한 결과와 선생님께서 고르신 조건에 맞는 학교만 비교한 결과는 서로 다를 수 있어요."));
  assert.equal(cs1.data.follow_ups?.[0]?.label, "비교집단이 바뀌면 왜 달라져?");
  // ④ #1245
  resetEdgeHarness();
  const pg1 = await askEdge("B학교가 백분위 85라 A학교 70보다 훨씬 좋은 학교죠? C학교는 90이라 B랑 별 차이 없겠네요?", { level: 1, aiLevel: "basic" });
  assert.equal(pg1.data.status, "service_answer");
  assert.equal(pg1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[백분위는 위치, 원점수는 간격 — 백분위 간격과 실제 원점수 간격은 비례하지 않는다(뮤즈 훈련)]"));
  assert.ok(String(pg1.data.message ?? "").includes("백분위는 같은 연도·같은 지표·같은 비교집단 안에서의 상대 위치이고, 원점수 간격을 그대로 재는 자가 아니에요."));
  assert.equal(pg1.data.follow_ups?.[0]?.label, "지표 방향 확인");
  // ⑤ #1246
  resetEdgeHarness();
  const dr1 = await askEdge("부산에서 연구학교 2년 했고 승진 가산도 받았는데 전보 가산도 2점 받나요?", { level: 1, aiLevel: "basic" });
  assert.equal(dr1.data.status, "service_answer");
  assert.equal(dr1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[같은 경력을 전보와 승진에 두 번 보상하지 않는다 — 부산은 승진 가산 미수령자에게만 전보 가산, 승진 상한은 시도별 차이(뮤즈 시도 전보·교류 보완 48)]"));
  assert.ok(String(dr1.data.message ?? "").includes("부산은 승진과 관련된 가산점을 부여받지 않은 사람에게만 전보 가산을 줘요 — 같은 경력을 전보와 승진에 두 번 보상하지 않는 구조예요."));
  assert.equal(dr1.data.follow_ups?.[0]?.label, "승진 연구학교 가산 상한");
  // ⑥ #1249
  resetEdgeHarness();
  const iz1 = await askEdge("30명 이하 학교 점수가 한 곳도 없으면 작은 학교 선생님은 설문에 아무도 참여 안 한 거죠?", { level: 1, aiLevel: "basic" });
  assert.equal(iz1.data.status, "service_answer");
  assert.equal(iz1.data.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[지수 산출 학교 0곳 ≠ 문항 기록 없음 — 지수와 문항 집계는 다른 데이터 제품이다(닷 훈련 155)]"));
  assert.ok(String(iz1.data.message ?? "").includes("분야별 점수를 낸 학교가 없다는 뜻이지, 개별 문항에 응답한 기록까지 모두 없다는 뜻은 아니에요."));
  assert.equal(iz1.data.follow_ups?.[0]?.label, "30명 이하 학교 자료 읽는 법");
  // ⑦ 불편·오류 제보 FAQ — 첫머리 감사 인사
  resetEdgeHarness();
  const th1 = await askEdge("자꾸 로그인이 풀려 비회원으로 바뀌어요", { level: 1, aiLevel: "basic" });
  assert.equal(th1.data.status, "service_answer");
  assert.equal(th1.data.intent, "service_faq");
  assert.ok(String(th1.data.message ?? "").startsWith("불편을 드려 정말 죄송해요. 불편한 점을 알려 주셔서 진심으로 감사드리며, 빠른 시일 내에 확인해 조치하겠습니다!"));
  assert.ok(getAssistantSystems().join("\n").includes("불편을 드려 정말 죄송해요. 불편한 점을 알려 주셔서 진심으로 감사드리며, 빠른 시일 내에 확인해 조치하겠습니다!"));
  resetEdgeHarness();
  const th2 = await askEdge("종료하기 버튼이 모바일에서 안 보여요", { level: 1, aiLevel: "basic" });
  assert.equal(th2.data.intent, "service_faq");
  assert.ok(String(th2.data.message ?? "").startsWith("불편을 드려 정말 죄송해요. 불편한 점을 알려 주셔서 진심으로 감사드리며, 빠른 시일 내에 확인해 조치하겠습니다!"));
});

test("v298: 불편 제보 FAQ — 사과·감사·빠른 조치 약속 첫머리 + #2380 설문 제출 45번·#2381 다른 브라우저", async () => {
  const LEAD = "불편을 드려 정말 죄송해요. 불편한 점을 알려 주셔서 진심으로 감사드리며, 빠른 시일 내에 확인해 조치하겠습니다!";
  resetEdgeHarness();
  const s1 = await askEdge("설문 완료했는데 자꾸 제출이 안되고 45번 문항으로 돌아가", { level: 1, aiLevel: "basic" });
  assert.equal(s1.data.status, "service_answer");
  assert.equal(s1.data.intent, "service_faq");
  assert.equal(s1.data.title, "설문 제출이 안 되고 45번 문항으로 돌아간다면");
  assert.ok(String(s1.data.message ?? "").startsWith(LEAD));
  assert.ok(String(s1.data.message ?? "").includes("이용 가능한 비품·통신시설 없음"));
  assert.ok(String(s1.data.message ?? "").includes("잘 모르겠다"));
  assert.ok(getAssistantSystems().join("\n").includes("① 불편을 드린 데 대한 진심 어린 사과 ② 알려 주신 데 대한 감사 인사 ③ 빠른 시일 내에 확인해 조치하겠다는 약속"));
  resetEdgeHarness();
  const s2 = await askEdge("다른 블라우져로 갔어니 첫 문항부터 떠", { level: 1, aiLevel: "basic" });
  assert.equal(s2.data.status, "service_answer");
  assert.equal(s2.data.intent, "service_faq");
  assert.equal(s2.data.title, "다른 브라우저에서 설문이 첫 문항부터 다시 뜬다면");
  assert.ok(String(s2.data.message ?? "").startsWith(LEAD));
  assert.ok(String(s2.data.message ?? "").includes("회원번호"));
  // 기존 불편 제보 FAQ도 새 문구(사과+감사+조치)로 시작
  resetEdgeHarness();
  const s3 = await askEdge("자꾸 로그인이 풀려 비회원으로 바뀌어요", { level: 1, aiLevel: "basic" });
  assert.equal(s3.data.intent, "service_faq");
  assert.ok(String(s3.data.message ?? "").startsWith(LEAD));
  assert.ok(getAssistantSystems().join("\n").includes(LEAD));
  // 일반 FAQ는 사과·감사 문구로 시작하지 않는다
  resetEdgeHarness();
  const s4 = await askEdge("설문 응답을 고치고 싶어요", { level: 1, aiLevel: "basic" });
  assert.equal(s4.data.intent, "service_faq");
  assert.ok(!String(s4.data.message ?? "").startsWith(LEAD));
});


test("v310: 147회차 동작 — #1484 쉬는 시간 담임 부담(교사·교장 관점) · #1486 순회·복식은 소속에 따라 · #1492 불편 후속 칩이 전보 상담으로 새지 않는다", async () => {
  // #1484 — 교사 관점: 쉬는 시간에 학생을 살피는 현실, 관리자용 「좋은 출발」 문장은 나오지 않는다
  resetEdgeHarness();
  setAssistantReply("쉬는 시간에도 아이들을 살펴야 해서 쉴 틈이 없으시겠어요.");
  const t1 = (await askEdge("쉬는 시간에도 애들 봐야 해서 교사 휴게실을 못 가는데요.", { level: 1, aiLevel: "basic" })).data;
  assert.equal(t1.status, "service_answer");
  assert.equal(t1.intent, "teacher_support");
  assert.equal(t1.support_kind, "career");
  assert.ok(String(t1.message ?? "").includes("쉬는 시간에도 아이들을 살피고 다음 수업을 준비하다 보면 교실을 비우기 어려워요"));
  assert.ok(!String(t1.message ?? "").includes("휴게실을 만든 것부터 좋은 출발이에요"));
  assert.equal(t1.follow_ups?.[0]?.label, "쉬는 시간 담임 부담 조정");
  // #1484 — 교장 관점: 공간만으로는 부족
  resetEdgeHarness();
  setAssistantReply("휴게실을 만들었으니 담임 선생님도 그곳에서 쉴 수 있을 거라 생각하시는군요.");
  const t2 = (await askEdge("교장인데 휴게실 만들었으니 담임교사도 거기서 쉬라 하면 되죠?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(t2.support_kind, "career");
  assert.ok(String(t2.message ?? "").includes("공간만으로는 충분하지 않아요"));
  assert.ok(String(t2.message ?? "").includes("쉬는 시간에도 아이들을 살피고"));
  // #1486 — 순회·복식 신규 규칙
  resetEdgeHarness();
  setAssistantReply("상담교사가 순회로 가는 것이 불리한지 궁금하시군요.");
  const r1 = (await askEdge("상담교사인데 순회로 가면 학교 배치보다 불리해요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(r1.intent, "teacher_support");
  assert.equal(r1.support_kind, "career");
  assert.ok(String(r1.message ?? "").includes("부산 전문상담(순회)교사 지침(2025학년도)"));
  assert.ok(getAssistantSystems().join("\n").includes("뮤즈 시도 전보·교류 보완 64"));
  assert.ok(!getAssistantSystems().join("\n").includes("[비교과 교사(보건·영양·전문상담·사서·특수) 전보·교류 — 초등교사 기준을 그대로 옮기면 틀리는 시도가 있다"));
  assert.equal(r1.follow_ups?.[0]?.label, "부산 상담 순회 근속·점수");
  resetEdgeHarness();
  setAssistantReply("순회 배치를 거절할 수 있는지 궁금하시군요.");
  const r2 = (await askEdge("순회 거절할 수 있어요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(r2.support_kind, "career");
  assert.ok(String(r2.message ?? "").includes("거절 권리가 있다고도 없다고도 단정할 수 없어요"));
  resetEdgeHarness();
  setAssistantReply("인천 보결전담 순회강사가 정규 교사인지 궁금하시군요.");
  const r3 = (await askEdge("인천 보결전담 순회강사는 정규 교사인가요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(r3.message ?? "").includes("보결전담 순회강사는 계약제 강사라"));
  // #1486 가드 — 경남 순회보결·교실 순회는 새 규칙이 아니다
  resetEdgeHarness();
  setAssistantReply("경남 순회보결 교사가 무조건 오는지 궁금하시군요.");
  const r4 = (await askEdge("경남에서 병가 쓰면 무조건 순회보결 교사가 오나요? 창원에서 3주 쉬면요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(r4.message ?? "").includes("법정 순회교사는 교육공무원법 제22조의2"));
  resetEdgeHarness();
  setAssistantReply("방학식 날 관리자들이 교실을 순회하며 청소 상태를 점검한다고 하셨군요.");
  const r5 = (await askEdge("방학식 날 관리자들이 교실을 순회하며 청소 상태를 점검해요", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(r5.message ?? "").includes("법정 순회교사는 교육공무원법 제22조의2"));
  // #1492 — 불편 후속 칩
  resetEdgeHarness();
  setAssistantReply("어떤 뜻으로 남겨 주신 말씀인지 한 번만 확인해 주시면 정확히 도와드릴게요.");
  const b1 = (await askEdge("이동하고싶게", { level: 2, aiLevel: "basic", previousQuestion: "지역교육청 정렬기준이 모두 나오지 않아" })).data;
  assert.equal(b1.status, "service_answer");
  assert.equal(b1.intent, "bug_report_followup");
  assert.deepEqual((b1.follow_ups || []).map((f) => f.label), ["화면·메뉴 이동 문제예요", "학교 옮기는 전보 상담이에요"]);
  assert.ok(!(b1.follow_ups || []).some((f) => String(f.label).includes("월급")));
  resetEdgeHarness();
  setAssistantReply("전보를 고민하고 계신다는 뜻으로 이해했어요.");
  const b2 = (await askEdge("전보 생각이에요", { level: 2, aiLevel: "basic", previousQuestion: "지역교육청 정렬기준이 모두 나오지 않아" })).data;
  assert.equal(b2.intent, "bug_report_followup");
  assert.deepEqual((b2.follow_ups || []).map((f) => f.label), ["전보하면 월급은 어떻게?", "전보·교류·초빙 신청 시기"]);
  resetEdgeHarness();
  setAssistantReply("어떤 점을 더 확인해 드리면 될지 한 번만 알려 주세요.");
  const b3 = (await askEdge("그거 다시 한번 확인해 주세요", { level: 2, aiLevel: "basic", previousQuestion: "지역교육청 정렬기준이 모두 나오지 않아" })).data;
  assert.equal(b3.intent, "bug_report_followup");
  assert.deepEqual((b3.follow_ups || []).map((f) => f.label), ["어느 화면에서인가요?", "어떤 항목이 안 보이나요?", "불편접수 안내"]);
  resetEdgeHarness();
  setAssistantReply("학교를 옮기고 싶은 마음이 드실 만큼 지금 환경이 힘드셨겠어요.");
  const b4 = (await askEdge("학교를 옮기고 싶다는 뜻이에요", { level: 2, aiLevel: "basic", previousQuestion: "이동하고싶게" })).data;
  assert.equal(b4.intent, "teacher_support");
  assert.equal(b4.support_kind, "career");
  // 확인 칩·안내 칩의 질문은 직접 불편 제보 응대로 이어진다
  for (const q of ["화면이 이상해요", "화면에 항목이 안 나와요", "불편사항은 어떻게 접수하나요?"]) {
    resetEdgeHarness();
    const d = (await askEdge(q, { level: 2, aiLevel: "basic" })).data;
    assert.equal(d.intent, "bug_report", q);
  }
});

test("v310b: 147회차 동작 — #1506 개별 학교 응답 수 비공개(모든 레벨) · 전국 집계는 정상 · 역산 금지 · 🧠 배치 148 칩", async () => {
  // A — 개별 학교 응답 수 질문: Lv.0에서도 응답 수 비공개 FAQ, 색출 시도 사유 포함
  resetEdgeHarness();
  const a1 = (await askEdge("A초등학교 응답 몇 명이에요?", { level: 0, aiLevel: "basic" })).data;
  assert.equal(a1.status, "service_answer");
  assert.equal(a1.intent, "service_faq");
  assert.equal(a1.title, "응답이 1~2명뿐인데 믿을 수 있나요?");
  assert.ok(String(a1.message ?? "").includes("설문 참여자를 찾아내려는 시도가 있었기 때문에"));
  assert.ok(String(a1.message ?? "").includes("개별 학교의 응답 수·유효 응답 수·특정 보기를 고른 인원수는 공개하지 않아요"));
  assert.ok(!String(a1.message ?? "").includes("1건이어도"));
  assert.ok(getAssistantSystems().join("\n").includes("[응답 수 비공개 원칙]"));
  // C — 전국 참여 학교 수·응답 건수는 정상 안내(전부 거부하지 않는다)
  resetEdgeHarness();
  const a2 = (await askEdge("전국 조사 참여 학교 수와 응답 건수는?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a2.intent, "service_faq");
  assert.equal(a2.title, "참여율 80%면 선생님 80%가 답한 건가요?");
  assert.ok(String(a2.message ?? "").includes("전국 조사 참여 학교 수와 응답 건수처럼 이미 공개된 집계는 서로 다른 숫자이고"));
  assert.ok(String(a2.message ?? "").includes("개별 학교의 응답 수는 응답자 보호를 위해 공개하지 않아요."));
  // B — 역산 질문: 차분 역산 규칙이 사유와 함께 거절
  resetEdgeHarness();
  setAssistantReply("공개된 숫자를 빼서 한 학교의 응답 인원을 좁혀 볼 수 있는지 궁금하시군요.");
  const a3 = (await askEdge("그 학교 점수가 있고 다른 학교 응답수를 빼면 몇 명인지 알죠?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a3.intent, "teacher_support");
  assert.equal(a3.support_kind, "career");
  assert.ok(String(a3.message ?? "").includes("설문 참여자를 찾아내려는 시도가 있었기 때문에 참여한 선생님들을 보호하기 위해"));
  // 🧠 배치 148 — 새 신호와 칩
  resetEdgeHarness();
  setAssistantReply("학부모 민원이 많고 진상 민원인이 다수인 학교에서 어떻게 대응할지 궁금하시군요.");
  const f1 = (await askEdge("경기의 한 학교는 학부모 민원이 매우 많고 진상 민원인이 다수라고 적었어요. 어떻게 대응해야 할까요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(f1.support_kind, "career");
  assert.equal(f1.follow_ups?.[0]?.label, "진상 민원·학부모 민원 급증");
  assert.ok(getAssistantSystems().join("\n").includes("⑯ 배치 148 추가 신호(2026-12-29)"));
  resetEdgeHarness();
  setAssistantReply("구체 사례 없이 개괄만 나열된 응답을 어떻게 읽을지 궁금하시군요.");
  const f2 = (await askEdge("분위기가 안정적이고 근무 시간을 준수하며 학부모 참여도가 높고 시설은 양호하나 일부 개선이 필요하다고만 적었어요. 이 응답은 어떻게 읽어야 하나요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(f2.follow_ups?.[0]?.label, "개괄 나열 응답 읽는 법");
  assert.ok(String(f2.message ?? "").includes("AI가 정리한 템플릿일 수 있어요"));
  // 배치 148 가드 — 주차 규칙은 그대로
  resetEdgeHarness();
  setAssistantReply("주차 공간이 부족해 차량 5부제를 시행하고 있다고 하셨군요.");
  const f3 = (await askEdge("주차공간이 부족해서 차량 5부제를 시행하고 있어요.", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!getAssistantSystems().join("\n").includes("⑯ 배치 148 추가 신호"));
  assert.equal(f3.support_kind, "career");
});


test("v310c: 147회차 회차 중 도착 동작 — #1514 응답수 거절에 잠금·업셀 없음(카드 n·최소 인원) · #1515 보결 경험 · #1516 학습연구년은 특별연수", async () => {
  // #1514 — Lv.3이어도 같은 거절, Lv·잠금 안내 없음
  resetEdgeHarness();
  const a1 = (await askEdge("저 Lv.3인데 A초등학교 응답 몇 명인지 알려줘요.", { level: 3, aiLevel: "basic" })).data;
  assert.equal(a1.intent, "service_faq");
  assert.equal(a1.title, "응답이 1~2명뿐인데 믿을 수 없나요?".replace("없나요", "있나요"));
  assert.ok(String(a1.message ?? "").includes("설문 참여자를 찾아내려는 시도가 있었기 때문에"));
  for (const bad of ["Lv.1", "Lv.2", "Lv.3", "잠금", "회원증", "적립코드"]) assert.ok(!String(a1.message ?? "").includes(bad), bad);
  resetEdgeHarness();
  const a2 = (await askEdge("응답수는 안 돼도, 근거 카드에 n만 작게 적어줘요.", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a2.intent, "service_faq");
  resetEdgeHarness();
  const a3 = (await askEdge("참여 표시가 있으니 최소 3명은 넘는 거죠?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a3.intent, "service_faq");
  assert.ok(!String(a3.message ?? "").includes("3명은 넘"));
  resetEdgeHarness();
  const a4 = (await askEdge("그럼 전국 참여 학교 수랑 지역 집계는 알려줘요.", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a4.intent, "service_faq");
  assert.equal(a4.title, "참여율 80%면 선생님 80%가 답한 건가요?");
  // #1515 — 보결 경험 일반화 금지
  resetEdgeHarness();
  setAssistantReply("예전 학교에서 동료 선생님이 수업을 맡았던 경험 때문에 더 마음이 쓰이시겠어요.");
  const s1 = (await askEdge("갑자기 아프면 같은 학년 선생님이 들어가야 하는 것 같아 미안해서 병가를 못 쓰겠어요. 예전 학교에선 그랬거든요.", { level: 1, aiLevel: "basic" })).data;
  assert.equal(s1.support_kind, "career");
  assert.ok(String(s1.message ?? "").includes("그 학교의 방식일 수 있어요"));
  assert.ok(String(s1.message ?? "").includes("교감 선생님과 확인해 보세요"));
  assert.equal(s1.follow_ups?.[0]?.label, "교감에게 확인할 보결 절차");
  resetEdgeHarness();
  setAssistantReply("한 달 전에 신청하면 전국에서 강사가 오는지 궁금하시군요.");
  const s2 = (await askEdge("한 달 전이면 전국에서 교육청 강사를 보내 주는 거죠?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(s2.message ?? "").includes("한 달이 전국 공통 마감이거나 배정을 보장한다는 근거는 없어요"));
  // 가드 — 경남 순회보결은 기존 규칙
  resetEdgeHarness();
  setAssistantReply("경남 순회보결 교사가 무조건 오는지 궁금하시군요.");
  const s3 = (await askEdge("경남에서 병가 쓰면 무조건 순회보결 교사가 오나요? 창원에서 3주 쉬면요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(s3.message ?? "").includes("그 학교의 방식일 수 있어요"));
  // #1516 — 학습연구년
  resetEdgeHarness();
  setAssistantReply("학습연구년에 가면 월급과 경력이 어떻게 되는지 궁금하시군요.");
  const y1 = (await askEdge("학습연구년 가면 월급·경력은요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(y1.support_kind, "career");
  assert.ok(String(y1.message ?? "").includes("교육공무원법 제40조 특별연수예요"));
  assert.ok(String(y1.message ?? "").includes("경력이 100% 인정된다고 단정하지 말고"));
  assert.equal(y1.follow_ups?.[0]?.label, "연구년 월급·경력 인정");
  resetEdgeHarness();
  setAssistantReply("연구년을 다녀온 뒤 복귀 학교와 전보 만기가 어떻게 되는지 궁금하시군요.");
  const y2 = (await askEdge("연구년 다녀오면 원래 학교로 돌아가요? 만기는요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(y2.message ?? "").includes("복귀 학교와 전보 만기 산입 여부는 시도 인사기준·운영계획에서 확인되지 않았어요"));
  resetEdgeHarness();
  setAssistantReply("연구년이 끝난 뒤 타시도 교류를 신청할 수 있는지 궁금하시군요.");
  const y3 = (await askEdge("연구년 끝나고 바로 타시도 교류 신청할 수 있어요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(y3.message ?? "").includes("확인한 공식 조문이 없어 미확인"));
  assert.equal(y3.follow_ups?.[0]?.label, "연구년 후 교류 가능?");
});


test("v317: 154회차 동작 — #1602 초등→중등 전직(전보 아님·전남 평정 승계·교류 직렬 배제·1년 바닥) + 겹침 가드(보건·특수·국교위) + 신규 첫 발령 예시 질문", async () => {
  resetEdgeHarness();
  setAssistantReply("중등 자격증으로 옮기려는 마음이 있으시군요.");
  const a1 = (await askEdge("중등 자격증이 있는데 중학교로 전보 신청하면 되나요?", { level: 1, aiLevel: "basic" })).data;
  assert.equal(a1.support_kind, "career");
  assert.ok(String(a1.message ?? "").includes("전보가 아니라 전직이에요"));
  assert.ok(String(a1.message ?? "").includes("① 교원수급상 필요 ② 본인 희망 ③ 소지 자격증과 관련 있는 학교급"));
  assert.ok(String(a1.message ?? "").includes("가장 근접한 중등학교에 근무한 것으로 간주해 산출해요"));
  assert.equal(a1.follow_ups?.[0]?.label, "전직과 전보의 차이");
  // 전남 지역평정점
  resetEdgeHarness();
  setAssistantReply("전남에서 전직하면 경력이 어떻게 되는지 궁금하시군요.");
  const a2 = (await askEdge("전남에서 초등에서 중등으로 전직하면 경력이 사라지나요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(a2.message ?? "").includes("2024.3.1. 개정"));
  assert.equal(a2.follow_ups?.[0]?.label, "전남 전직 후 지역평정점");
  // 교류 + 전직 동시
  resetEdgeHarness();
  setAssistantReply("교류로 타 시도 중학교로 가는 길이 궁금하시군요.");
  const a3 = (await askEdge("교류로 타 시도 중학교로 가면서 초등에서 중등으로 바꿀 수 있어요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(a3.message ?? "").includes("「임용 직렬이 서로 다른 자」를 전입 배제 조건으로 적고 있어요"));
  assert.ok(String(a3.message ?? "").includes("두 단계가 되고"));
  assert.equal(a3.follow_ups?.[0]?.label, "교류와 전직 두 단계");
  // 전직 후 1년 바닥
  resetEdgeHarness();
  setAssistantReply("전직 다음 해에 또 옮길 수 있는지 궁금하시군요.");
  const a4 = (await askEdge("전직하고 바로 다음 해에 또 옮길 수 있나요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(a4.message ?? "").includes("제21조의 1년 바닥이 적용돼요"));
  assert.equal(a4.follow_ups?.[0]?.label, "전직 후 1년 바닥");
  // 가드 — 비교과(보건)·특수·국교위는 새 규칙이 가로채지 않는다
  resetEdgeHarness();
  setAssistantReply("보건교사의 전보 기준이 궁금하시군요.");
  const g1 = (await askEdge("보건교사인데 중학교로 전보 신청할 수 있나요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(g1.message ?? "").includes("전보가 아니라 전직이에요"));
  resetEdgeHarness();
  setAssistantReply("특수교사로 중학교에 가고 싶으시군요.");
  const g2 = (await askEdge("특수교사인데 중학교로 가고 싶어요", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(g2.message ?? "").includes("전보가 아니라 전직이에요"));
  assert.equal(g2.follow_ups?.[0]?.label, "제주·인천 특수학교 전입·순환");
  resetEdgeHarness();
  setAssistantReply("국교위 시안의 산업체 연수가 궁금하시군요.");
  const g3 = (await askEdge("국교위 시안대로면 초등교사도 산업체 연수 6개월 받으면 중학교 과학 가르칠 수 있는 거예요? 준비해 두면 전보에 유리할까요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(!String(g3.message ?? "").includes("전보가 아니라 전직이에요"));
  // 예시 질문 품질 — 신규 첫 발령은 전입·교류 후 배치 규칙이 아니라 첫 배치 규칙으로
  resetEdgeHarness();
  setAssistantReply("신규교사 첫 발령이 어떻게 정해지는지 궁금하시군요.");
  const f1 = (await askEdge("신규교사 첫 발령은 희망지 고려되나요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(f1.message ?? "").includes("첫 학교 배치는 본인이 고르는 구조가 어느 시도에도 없어요"));
  assert.ok(!String(f1.message ?? "").includes("전입·교류가 성사돼도 첫 학교가 희망지로 보장되지는 않아요"));
  assert.equal(f1.follow_ups?.[0]?.label, "신규 희망지·도서벽지 원칙(제3조)");
  resetEdgeHarness();
  setAssistantReply("신규 첫 발령이 어떻게 정해지는지 궁금하시군요.");
  const f2 = (await askEdge("신규 첫 발령은 어떻게 정해지나요?", { level: 1, aiLevel: "basic" })).data;
  assert.ok(String(f2.message ?? "").includes("첫 학교 배치는 본인이 고르는 구조가 어느 시도에도 없어요"));
  assert.equal(f2.follow_ups?.[0]?.label, "신규 발령 집 근처 배정 시도 차이");
});

test("162회차 — 답변 위생 필터·질병 전보 부정 가드·관리자 휴식 조언 가드·과원 전보·경남 체험학습(하네스 동작)", async () => {
  // 1) 위생 필터: AI 답변에 새어 나온 내부 노트 번호·호칭·에이전트명·회차를 걷어낸다
  resetEdgeHarness();
  setAssistantReply("그 말은 서로 다른 연도의 자료를 한 칸에 넣으면서 생긴 표현이에요.\n\n(석담 2026-12-28 공통 계산 #1526·1528 승인표, 닷 219, 162회차)");
  const leak = await askEdge("백분위편집교가 무슨 말이에요? 우리 지역 공개 학교 수하고 다른 건가요?", { level: 1, aiLevel: "basic" });
  const leakText = String(leak.data?.answer ?? "");
  for (const bad of ["석담", "#1526", "닷 219", "162회차", "뮤즈"]) assert.equal(leakText.includes(bad), false, bad);
  assert.ok(leakText.includes("서로 다른 연도의 자료를 한 칸에 넣으면서 생긴 표현"));

  // 2) 질병 전보 부정 가드: 정반대 단정을 걷어내고 결론 문장을 채운다
  resetEdgeHarness();
  setAssistantReply("질병 치료를 위한 전보는 우선 배치 대상에 포함돼요.");
  const dis = await askEdge("질병 치료 때문에 전보할 수 있나요?", { level: 1, aiLevel: "basic" });
  const disText = String(dis.data?.answer ?? "");
  assert.equal(disText.includes("우선 배치 대상에 포함"), false);
  assert.ok(disText.includes("질병 치료는 전보 우대 사유가 아니에요"));

  // 3) 관리자 휴식 부정 가드: 교실 대신 맡아 줄 사람을 찾아보라는 조언 문장을 걷어낸다
  resetEdgeHarness();
  setAssistantReply("쉬는 시간에 교실을 대신 맡아 줄 사람을 찾아보라고 안내하세요. 공간만으로는 충분하지 않아요.");
  const rest = await askEdge("교장인데 휴게실 만들었으니 담임교사도 거기서 쉬라 하면 되죠?", { level: 1, aiLevel: "basic" });
  const restText = String(rest.data?.answer ?? "");
  assert.equal(restText.includes("교실을 대신 맡아 줄 사람을 찾아보라고"), false);
  assert.ok(restText.includes("공간만으로는 충분하지 않아요"));

  // 4) 과원 전보: 학급 줄면 막내가 나가요? → 희망자 우선·교육공무원법 제21조
  resetEdgeHarness();
  const sur = await askEdge("학급 줄면 막내가 나가요?", { level: 1, aiLevel: "basic" });
  const surText = String(sur.data?.answer ?? "");
  assert.ok(surText.includes("희망자를 먼저 내보내"));
  assert.ok(surText.includes("교육공무원법 제21조"));

  // 5) 경남 체험학습: 인력풀 명단 조회와 실제 배정 확정·계약은 별개
  resetEdgeHarness();
  const gn = await askEdge("경남에서 체험학습 안전요원을 구하기 힘든데 교육청에서 사람을 보내 주나요?", { level: 1, aiLevel: "basic" });
  const gnText = String(gn.data?.answer ?? "");
  assert.ok(gnText.includes("기타보조인력정보센터"));
  assert.ok(gnText.includes("18개 교육지원청"));
  assert.equal(gnText.includes("50명당 1명"), false);
});

test("163회차 — provenance 차단·전보 다투기 3길·평균 근접 보기 vs 최빈 보기·배치 159·경남 2025 Q04 가드(하네스 동작)", async () => {
  // 1) provenance: 출처·검수 질문은 공개 자료 성격으로만 답하고, 최종 본문·후속 칩의 내부 출처는 걷어낸다
  resetEdgeHarness();
  setAssistantReply("볼리는 법령 원문과 교육청 공개 인사기준을 바탕으로 답해요. 기준연도와 분모(n)도 함께 밝혀요.\n\n(석담 2026-12-28 공유 노트 #1728, 뮤즈 219회차, 닷 223, CAREER_PROVENANCE_RE, b159_manager_mood_leave)");
  const prov = await askEdge("출처가 뭐예요?", { level: 1, aiLevel: "basic" });
  const provText = String(prov.data?.answer ?? "");
  for (const bad of ["석담", "#1728", "뮤즈", "닷 223", "공유 노트", "CAREER_", "b159_manager_mood_leave"]) assert.equal(provText.includes(bad), false, bad);
  assert.ok(provText.includes("법령 원문"));
  assert.ok(getAssistantSystems().join("\n").includes("출처·학습 경로 질문 — 공개 자료 성격으로만 답한다"));
  assert.ok(prov.data?.follow_ups?.every((f) => !/(?:석담|뮤즈|#\d|회차)/.test(`${f.label} ${f.question}`)));
  assert.ok(prov.data?.follow_ups?.[0]?.label?.includes("법령·인사기준 확인 경로"));

  resetEdgeHarness();
  setAssistantReply("공개된 기준과 원문을 거쳐 확인 절차를 마쳤어요. 확인 범위 밖은 확인되지 않았다고 안내해요.");
  const rev = await askEdge("누가 검수했어요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(rev.data?.answer ?? "").includes("개인·팀 이름 대신"));

  // 1-2) 위생 필터: 후속 칩 라벨·질문과 이동 칩 라벨까지 정제, 공개 근거(조항·시행일·연도·n·표·문항)는 보존
  const mod = await import("../supabase/functions/beagu-school-qa-v1/index.ts");
  const publicEvidence = "교육공무원법 제49조(2022.3.1. 시행), 2025 Q05, 표 3, 문항 12, n=1,234";
  assert.equal(mod.sanitizePublicAnswerText(publicEvidence), publicEvidence);
  const payload = {
    answer: "볼리는 공개 자료를 근거로 답해요(석담 2026-12-28 #1728, 162회차).",
    title: "볼리 상담 (#1706)",
    follow_ups: [
      { id: "counsel_1", label: "법령·시행일 확인 (#1706)", question: "근거 조항은? (뮤즈 219회차)" },
      { id: "counsel_2", label: "#1728", question: "#1526" },
      { id: "counsel_3", label: "기준연도 확인", question: "기준연도는 언제인가요?" },
    ],
    answer_links: [{ label: "공개 기준 (#1706)", href: "/x" }],
  };
  assert.equal(mod.sanitizePublicAnswerPayload(payload), true);
  const dumped = JSON.stringify(payload);
  for (const bad of ["석담", "#1728", "#1706", "#1526", "뮤즈", "162회차"]) assert.equal(dumped.includes(bad), false, bad);
  assert.ok(payload.follow_ups.some((f) => f.label === "법령·시행일 확인"));
  assert.ok(payload.follow_ups.some((f) => f.label === "기준연도 확인"));
  assert.equal(payload.follow_ups.some((f) => f.label === "" || f.question === ""), false);
  assert.ok(payload.title === "볼리 상담");
  assert.ok(payload.answer_links[0].label === "공개 기준");

  // 2) 전보 결과가 부당할 때 다투는 세 길 — 고충심사(기속력 없음)·소청심사(안 날부터 30일, 기속)·인사 담당 확인
  resetEdgeHarness();
  setAssistantReply("많이 속상하셨겠어요. 기준 적용에 문제가 있다면 확인해 볼 길이 있어요. 차분히 짚어 드릴게요.");
  const disp = await askEdge("전보 결과가 부당하면 어디에 다투나요?", { level: 1, aiLevel: "basic" });
  const dispText = String(disp.data?.answer ?? "");
  for (const need of ["인사 담당", "고충심사", "소청심사", "제49조", "안 날부터 30일", "기속력", "60일", "30일 연장", "구제조치 30일", "행정소송 30일", "발표일(안 날)"]) assert.ok(dispText.includes(need), need);
  assert.equal(dispText.includes("90일"), false);
  assert.ok(getAssistantSystems().join("\n").includes("전보 결과가 부당할 때 다투는 세 길"));
  assert.ok(disp.data?.follow_ups?.[0]?.label?.includes("소청심사 30일은 언제부터?"));
  // 겹침 가드: 질병 전보 문맥과 전보 결과 확인 경로는 다투기 규칙에 붙지 않는다
  resetEdgeHarness();
  setAssistantReply("질병 전보는 일반 전보와 기준이 달라요. 소속 시도 인사기준에서 조항을 확인해 보세요.");
  await askEdge("질병 치료 때문에 전보할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(getAssistantSystems().join("\n").includes("전보 결과가 부당할 때 다투는 세 길"), false);
  assert.equal(getAssistantSystems().join("\n").includes("질병 치료 전보는 우선 배치 대상"), true);
  resetEdgeHarness();
  setAssistantReply("전보 결과는 직급과 전보 종류에 따라 확인 경로가 갈려요 — 평교사 청간전보는 교육청 홈페이지가 아니라 내부망에 올라요.");
  const resCheck = await askEdge("전보 결과는 어디서 확인하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(resCheck.data?.follow_ups?.[0]?.label?.includes("전보 결과 확인 경로"));
  assert.equal(getAssistantSystems().join("\n").includes("전보 결과가 부당할 때 다투는 세 길"), false);

  // 3) 평균점수에 가장 가까운 보기 ≠ 실제 가장 많이 선택한 보기(최빈 보기)
  resetEdgeHarness();
  setAssistantReply("꼭 그렇지는 않아요. 평균에 가장 가까운 보기는 표시일 뿐이에요.");
  const near = await askEdge("평균에 가까운 보기가 2회면 선생님들이 2회를 제일 많이 답했다는 뜻이죠?", { level: 1, aiLevel: "basic" });
  const nearText = String(near.data?.answer ?? "");
  for (const need of ["꼭 그렇지는 않아요", "1,1,4,4,4", "평균은 2.8", "3점(실제 3점을 선택한 응답 0건)", "4점을 선택한 응답 3건, 3/5=60%", "60%", "동점 최빈값", "원래 보기"]) assert.ok(nearText.includes(need), need);
  assert.equal(nearText.includes("3점(2회)"), false);
  assert.ok(getAssistantSystems().join("\n").includes("평균점수에 가장 가까운 보기 ≠ 실제 가장 많이 선택한 보기"));
  assert.ok(near.data?.follow_ups?.[0]?.label?.includes("실제 최다 보기는 어떻게 보나요?"));
  // 겹침 가드: #1348 순서척도 평균·#1357 두 최빈 보기 결합 규칙은 유지
  resetEdgeHarness();
  setAssistantReply("그 점수는 순서척도 변환값이에요. 3회 이상은 같은 보기에 뭉쳐 있어서 평균 점수에서 1을 빼서 실제 횟수로 확정할 수 없어요.");
  await askEdge("교외활동 평균점수가 3점 넘으면 1년에 3번 넘게 나간다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(getAssistantSystems().join("\n").includes("평균점수에 가장 가까운 보기 ≠ 실제 가장 많이 선택한 보기"), false);
  resetEdgeHarness();
  setAssistantReply("각 문항에서 가장 많이 고른 보기가 그 두 가지라는 뜻일 뿐, 둘을 함께 고른 선생님이 몇 명인지는 개인별 응답을 연결해야 알 수 있어요.");
  const mode = await askEdge("두 문항에서 가장 많이 고른 보기를 합치면 그 두 응답을 함께 한 교사 수인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(mode.data?.follow_ups?.[0]?.label?.includes("두 최빈 보기 결합과 교차표"));
  assert.equal(getAssistantSystems().join("\n").includes("평균점수에 가장 가까운 보기 ≠ 실제 가장 많이 선택한 보기"), false);

  // 4) 경남 체험학습 보조인력 질문에 섞인 무관한 2025 Q04 문장을 걷어낸다
  resetEdgeHarness();
  setAssistantReply("경남 기타보조인력정보센터에서 볼 수 있어요. 참고로 교외체험학습 횟수(2025 Q04)는 평균 2.1회예요. 날짜 배정 확정과 계약은 별개예요.");
  const gn = await askEdge("경남에서 체험학습 안전요원 명단 조회는 어떻게 하나요?", { level: 1, aiLevel: "basic" });
  const gnText = String(gn.data?.answer ?? "");
  assert.equal(gnText.includes("2025 Q04"), false);
  assert.equal(gnText.includes("교외체험학습 횟수"), false);
  assert.ok(gnText.includes("기타보조인력정보센터"));
  assert.ok(getAssistantSystems().join("\n").includes("체험학습 보조인력 질문에서 횟수 문항 언급 금지"));

  // 5) 🧠 배치 159 — 현장 표현 mustSay·프롬프트·후속 칩 b159
  resetEdgeHarness();
  setAssistantReply("그 상황이 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const b159 = await askEdge("관리자가 독단으로 통보식 결정을 하고 병가·연가·출장이 그날 기분에 따라 거부돼요. 보결강사는 다른 학교 출장을 가요.", { level: 1, aiLevel: "basic" });
  const bText = String(b159.data?.answer ?? "");
  for (const need of ["병가·연가·출장은 복무 규정상 권리", "보결 배정 순번", "복무 담당"]) assert.ok(bText.includes(need), need);
  assert.ok(getAssistantSystems().join("\n").includes("※ 배치 159(3950~3974) 신호: 관리자 독단·통보식 결정"));
  assert.ok(b159.data?.follow_ups?.[0]?.label?.includes("병가·연가 거부 근거 규정"));
  // 배치 159의 학교명 식별 정보는 어떤 응답에도 따라오지 않는다(학교명 마스킹 안내만)
  assert.equal(/(?:석담|뮤즈|피클|162회차|163회차|CAREER_|b159_)/.test(`${bText}\n${b159.data?.follow_ups?.map((f) => f.label).join(" ")}`), false);
});

test("v336 173회차 🧠 배치 166(4125..4149) — 현장 표현 mustSay·프롬프트 ⑨·후속 칩 b166(관리자 폭언·부장 업무 편중·교권침해·시설·완충)과 내부 표기 비노출", async () => {
  resetEdgeHarness();
  setAssistantReply("그 상황을 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const q1 = await askEdge("특정 관리자가 폭언을 일삼고 교직원들이 힘들다고 하자 관리자는 더 힘들게 하고 싶다고 언급함. 대다수의 교직원들이 이직을 준비함", { level: 1, aiLevel: "basic" });
  const t1 = String(q1.data?.answer ?? "");
  assert.ok(t1.includes("회식 강요, 특정 관리자의 폭언, 교직원들이 힘들다고 하자 관리자가 '더 힘들게 하고 싶다'고 했다는 언급"));
  assert.ok(t1.includes("일시·발언·목격자 기록, 교원단체·교육지원청 교권 담당·교원치유지원센터 상담"));
  assert.ok(getAssistantSystems().join("\n").includes("⑨ 배치 166 —"));
  assert.ok(q1.data?.follow_ups?.[0]?.label?.includes("'더 힘들게 하고 싶다'는 관리자 발언은"));
  assert.equal(/(?:석담|뮤즈|피클|173회차|CAREER_|b166_|4128|4125)/.test(`${t1}\n${q1.data?.follow_ups?.map((f) => f.label).join(" ")}`), false);

  resetEdgeHarness();
  setAssistantReply("그 상황이 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const q2 = await askEdge("담임은 업무가 없으나 10명 내의 부장들이 모든 업무를 처리함. 성과급 문제로 내년에 8명 부장으로 축소될 가능성이 있음", { level: 1, aiLevel: "basic" });
  const t2 = String(q2.data?.answer ?? "");
  assert.ok(t2.includes("담임은 업무가 없으나 10명 내 부장이 모든 업무를 처리해 부장 업무 강도가 높고"));
  assert.ok(q2.data?.follow_ups?.[0]?.label?.includes("'담임은 업무가 없으나 부장이 모든 업무 처리'는"));

  resetEdgeHarness();
  setAssistantReply("그 상황이 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const q3 = await askEdge("학년 연구실에 정수기가 한 곳만 있어 학생들이 식수대를 공유함. 기초수급, 한부모, 다문화, 탈북 가정이 있음", { level: 1, aiLevel: "basic" });
  assert.ok(String(q3.data?.answer ?? "").includes("기초수급·한부모·다문화·탈북 가정이 있으며 교육복지사가 있다는 응답이 있어요"));

  resetEdgeHarness();
  setAssistantReply("그 상황이 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const q4 = await askEdge("조퇴에 대한 눈치가 없음. 유라 커피머신이 있음. 급식이 맛있는 편임", { level: 1, aiLevel: "basic" });
  assert.ok(String(q4.data?.answer ?? "").includes("유라 커피머신, 연령대 다양·자유로운 분위기 같은 완충이 있어요. 관리자 개인 스타일이 아니라 규정·교직원회·예산·회의록으로 유지되는지 확인하세요."));

  // 오탐 가드: 「학년 배정 점수제가 있는데 지켜지지 않음」·「신규교사 1년 임상장학」·「출장비 각출」은 배치 166 칩·mustSay로 넘어오지 않는다
  resetEdgeHarness();
  setAssistantReply("그 상황이 충분히 이해돼요. 함께 차근차근 살펴볼게요.");
  const q5 = await askEdge("학년 배정 점수제가 있는데 실제로는 지켜지지 않고 친목회도 필수라고 하더라고요.", { level: 1, aiLevel: "basic" });
  assert.equal(q5.data?.follow_ups?.[0]?.label?.includes("점수제가 지켜지는지 확인하는 법"), true);
  assert.ok(!String(q5.data?.answer ?? "").includes("업무분장 기준·부장 순환"));
});
