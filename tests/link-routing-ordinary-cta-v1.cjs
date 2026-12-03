const assert=require("node:assert/strict");
const fs=require("node:fs");
const read=p=>fs.readFileSync(p,"utf8");
const general=["statistics.html","search.html","search-lv1.html","challenge.html","school-report.html","survey.html","js/level-search.js","js/beagu-participation-auth-v2.js","js/arcade-school-picker-v1.js"];
for(const p of general){
 const s=read(p);
 assert.ok(s.includes("/go/survey/"),p+" permanent link missing");
 assert.doesNotMatch(s,/https?:\/\/(?:forms\.gle\/|docs\.google\.com\/forms\/)/,p+" direct form URL");
}
// v1.16.0 scope exception: preserve the existing independent diary game, including its two direct survey links.
const crypto=require("node:crypto");
for(const [p,expected] of [["teacher-class-diary-play.html","b55773e697071ab715da0741624d7aaa2051f7c9"],["scripts/test-class-diary-literary-browser.cjs","d8f39c7f8222a0128ee64d527d08ae98414dfeb2"]]){
 const bytes=fs.readFileSync(p);const blob=crypto.createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 assert.equal(blob,expected,p+" must remain byte-identical to the operating baseline in this candidate");
}
for(const p of ["search.html","search-lv1.html"]){
 const s=read(p);
 assert.match(s,/id="lightTouchSurveyLink"[^>]*href="\/go\/survey\/"/);
 assert.ok(s.includes("survey.html?ref='+encodeURIComponent(ref)"));
}
assert.match(read("index.html"),/<a href="survey\.html">조사 참여<\/a>/);assert.match(read("survey.html"),/2027\.02\.15\. 종료 예정/);
const share=read("js/arcade-result-share-v1.js");
assert.ok(share.includes('survey.href="/go/game-end/?src="+source'));
assert.ok(share.includes('home.href="/go/?src="+source'));
assert.ok(read("teacher-run.html").includes("https://ilovebaegu.itch.io/teacherrun09"));
assert.ok(!read("teacher-volleyball.html").includes("ilovebaegu.itch.io"));
const config=read("js/beagu-referral-form-config-v1.js");
assert.match(config,/https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform/);
const referral=read("js/beagu-referral-form-v1.js");
assert.ok(referral.includes("form.searchParams.set(cfg.entryName, data.proof)"));
assert.ok(referral.includes("location.replace(form.toString())"));
assert.ok(read("r/index.html").includes("../survey.html"));
const router=require("../js/beagu-link-router-v1.js");
assert.equal(router.routeFromPath("/survey.html"),null);
assert.equal(router.routeFromPath("/go/survey/"),"survey");
console.log("PASS: ordinary CTA routing, referral handoff, original game link");
