import assert from "node:assert/strict";
import {routes,navigationGroups,classify,pickFeed,interestTopic} from "../preview/beagu-v3/core.mjs";
const keys=navigationGroups.flatMap(g=>g.keys);
const expected=["home","region","compare","stats","honor","honorProvince","honorOffice","mbti","games","challenge","survey","community","reports","research","guide","levels","about","ai","policy"];
assert.deepEqual(keys,expected);
assert.equal(new Set(keys).size,19);
assert.deepEqual([...keys].sort(),Object.keys(routes).sort());
const honorHandoffs={honorProvince:"province",honorOffice:"office"};
for(const id of keys){
 if(Object.hasOwn(honorHandoffs,id)){
  const u=new URL(routes[id].href);
  assert.equal(u.href,"https://baeguindex.com/region-honor-hall.html?scope="+honorHandoffs[id]);
  assert.deepEqual([...u.searchParams.keys()],["scope"]);
 }else assert.ok(id==="community"?routes[id].href==="https://www.youtube.com/@CaribeManatee/community":/^\.\.\/\.\.\/[a-z-]+\.html$/.test(routes[id].href));
}
for(const q of [["참여통계 보여줘","stats"],["명예의 전당 열어줘","honor"],["학교 MBTI","mbti"],["학교mbti 보여주세요","mbti"],["배구지수 안내","about"],["AI 활용 안내","ai"],["공개 정책","policy"],["커뮤니티 가기","community"],["Q&A","guide"],["자료 해석","research"],["학교 비교해줘","compare"],["레벨2 어떻게 해?","levels"],["배구지수 사용법","guide"]])assert.equal(classify(q[0]).key,q[1]);
for(const [q,key] of [["학교 명예의 전당","honor"],["지역 명예의 전당 보여줘","honorProvince"],["시·도 명예의 전당","honorProvince"],["교육지원청 명예의 전당 열어줘","honorOffice"]]){
 const intent=classify(q);assert.equal(intent.kind,"route");assert.equal(intent.key,key);assert.equal(interestTopic(intent),"game");
}
assert.ok(!Object.hasOwn(routes,"honorNational"));
for(const q of ["대한민국 명예의 전당","전국 명예의 전당 가기"]){const intent=classify(q);assert.equal(intent.kind,"unsupported");assert.match(intent.text,/현재 연결하지 않아요/);}
for(const q of ["부산 지역 명예의 전당 순위","지역 명예의 전당 추천"])assert.equal(classify(q).kind,"unsupported");
assert.equal(classify("학교 MBTI 추천").kind,"unsupported");
assert.equal(classify("부산에서 민주적인 학교 추천").kind,"unsupported");
assert.equal(classify("지역 검색: 부산").field,"region");
assert.equal(classify("함께하기").kind,"menu");
assert.deepEqual(classify("함께하기 보여줘").keys,navigationGroups[1].keys);
assert.equal(interestTopic(classify("함께하기")),null);
assert.equal(interestTopic(classify("참여통계")),"culture");
assert.equal(interestTopic(classify("명예의 전당")),"game");
assert.equal(interestTopic(classify("학교MBTI")),"school");
assert.equal(interestTopic(classify("AI 활용")),"guide");
for(const choices of [[],["culture"],["school"],["game"],["guide"],["__proto__"]])assert.deepEqual(pickFeed(choices).map(x=>x.id).sort(),[...keys].sort());
assert.equal(pickFeed([])[0].id,"home");
assert.equal(pickFeed(["culture"])[0].id,"reports");
console.log("PASS public navigation coverage and explicit route intents");
