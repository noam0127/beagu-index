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
  matchServiceFaq,
  SERVICE_FAQ,
} from "../js/school-qa-core.mjs";
import {
  askEdge,
  getAnswerPrompts,
  getAssistantSystems,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAnswerText,
} from "./helpers/school-qa-edge-harness.mjs";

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
  assert.ok(chips.some((c) => c.question === "해강초등학교은 어떤 학교야?" || c.question.includes("어떤 학교야")));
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

  // Lv.0 예상 경로(「해강초는 어떤 학교야?」)에도 같은 칩이 붙고, 주소·URL은 본문에 없다.
  resetEdgeHarness();
  const est = await askEdge("해강초는 어떤 학교야?", { level: 0 });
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
  const r = await askEdge("해강초는 어떤 학교야?", { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.answer_text_source, "template");
  assert.equal(URL_RE.test(String(r.data.message)), false);
});

test("Edge 학교 응답 답변 문장 프롬프트: 말투 규칙과 주소 금지가 들어가고, 주소를 문장에 넣으라는 옛 지시는 없다", async () => {
  const src = readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8");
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
