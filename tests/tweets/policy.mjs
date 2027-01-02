import assert from "node:assert/strict";
import {
  prepare,
  classify,
  assess,
} from "../../supabase/functions/beagu-tweet-v1/policy.mjs";
const valid = "한".repeat(139) + "👨‍👩‍👧";
assert.equal(prepare(valid).body, valid);
assert.throws(() => prepare(valid + "자"), /LENGTH/);
assert.throws(() => prepare("연락처 010-1234-5678"), /PRIVACY/);
const input = prepare("매탄초에서 수원으로 전보");
assert.equal(input.masked, "[학교]에서 [지역]으로 전보");
assert.throws(() => classify(input, { decision: "block" }));
const checked = classify(input, {
  decision: "allow",
  private: false,
  topics: ["전보", "userID"],
  feed: true,
});
// School chips are off by default (safety switch); region chip stays.
assert.deepEqual(
  checked.chips.map((x) => x.name),
  ["전보", "수원"],
);
assert(!checked.chips.some((x) => x.type === "school"));
assert(!checked.featured);
const withSchool = classify(
  input,
  {
    decision: "allow",
    private: false,
    topics: ["전보"],
    feed: true,
  },
  [],
  { schoolChips: true },
);
assert.deepEqual(
  withSchool.chips.map((x) => x.name),
  ["전보", "매탄초등학교", "수원"],
);
await assert.rejects(assess(input.masked, "other", "test"), /AI/);
console.log(
  "PASS 140 graphemes, location masking, privacy and classifier contract",
);
assert.equal(prepare(valid.repeat(2), 280).length, 280);
assert.throws(() => prepare(valid.repeat(2) + "자", 280), /LENGTH/);
for (const raw of [
  "２학년 ３반 １２번",
  "이름: 예시",
  "홍길동 선생님",
  "김 민 수 쌤",
  "교감: 홍길동",
  "홍길\u2060동 교사",
  "010(1234)5678",
  "메일 주소 aaa＠sample.kr",
])
  assert.throws(() => prepare(raw), /PRIVACY/);
assert(!prepare("매탄초등학교 매탄초에서").masked.includes("매탄"));
assert.equal(
  prepare("매\u2060탄초에서 수원으로").masked,
  "[학교]에서 [지역]으로",
);
assert.equal(
  prepare("우리 담임 선생님과 수업 준비").body,
  "우리 담임 선생님과 수업 준비",
);
