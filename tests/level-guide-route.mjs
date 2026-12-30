import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const page=read('levels.html'),shell=read('js/beagu-level-state-v1.js');
const guide=read('js/beagu-level-guide-v1.js'),css=read('styles/beagu-level-guide-v1.css');
for(const level of [0,1,2])assert.ok(page.includes('data-tier="'+level+'"'),'level '+level+' must be described');
assert.match(page,/id="beaguLevelState"/);
assert.match(page,/유효 초대 1명/,'Point-based Lv2 (200pt) or one valid invite qualifies for Lv2');
assert.match(page,/href="challenge.html">Lv\.2 달성하기/,'Earn challenge link visible');
assert.match(page,/href="search.html">회원번호 입력/,'Lv1 unified code input route');
assert.doesNotMatch(page,/레벨2 이용안내|2025 설문 참여|홈으로 돌아가기/);
assert.doesNotMatch(page,/정식 계정 준비중|정식 계정 생성|Lv\.2\(임시\)|Lv\.2\(진\)/);
assert.doesNotMatch(css,/pointer-events:none|cursor:not-allowed/,'Lv2 challenge link must remain enabled');
assert.match(css,/@media\(max-width:700px\)/);
// Only numeric levels returned by the server may update the badge; Lv0 additionally requires personal membership proof.
assert.match(shell,/const response=await window\.BeaguVerifyLevelSession\(token\);/,'Use the stored session to verify on the server');
assert.match(shell,/const result=await response\.json\(\);\s*if\(seq!==generation\|\|getToken\(\)!==token\)return;/,'Ignore verification from an obsolete identity');
assert.ok(shell.includes("if(![0,1,2].includes(result?.level)||(result.level===0&&(result.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(result.memberId||''))))throw Error('INVALID_LEVEL');"),'Lv0 needs server-confirmed personal identity; malformed levels never grant a tier');
assert.ok(shell.includes('const tier=result.level;'));
assert.doesNotMatch(shell,/result\.level\s*>=\s*2\s*\?\s*2\s*:\s*1/,'Never coerce unverified levels to an authenticated tier');
assert.match(shell,/beagu:level-state-updated/);
assert.match(guide,/beagu:level-state-updated/);
assert.doesNotMatch(guide,/정식 계정 생성/);
for(const path of ['js/beagu-level-state-v1.js','js/beagu-level-guide-v1.js','js/beagu-participation-auth-v2.js'])
 assert.doesNotThrow(()=>new Script(read(path),{filename:path}));
const pages=['home.html','search.html','search-lv1.html','school-report.html','statistics.html','challenge.html','release-policy.html','teacher-volleyball.html','teacher-run.html','survey.html','arcade-history.html','levels.html'];
for(const path of pages){
 const html=read(path);
 assert.match(html,/id="beaguLevelState"/,'Common level badge on '+path);
 assert.match(html,/js\/beagu-level-state-v1\.js/,'Server-verified level state on '+path);
 assert.match(html,/js\/beagu-participation-auth-v2\.js/,'Shared participation dialog on '+path);
 assert.match(html,/styles\/beagu-participation-auth-v2\.css/,'Shared responsive styles on '+path);
}
// Each route must load exactly one copy of each reviewed revision.
// v2.02.28m: 참여 인증 모달에 Lv.0 회원번호 바로 만들기 버튼 추가 → dialogRev m.
const cacheRev='20261230-v202238p',dialogRev='20261230-v202238p';
for(const path of [...pages,'games.html','honor-hall.html','recent-schools.html','region-honor-hall.html','teacher-run-4-preview.html','school-mbti.html']){
 const html=read(path);
 const levelRefs=[...html.matchAll(/js\/beagu-level-state-v1\.js(?:\?v=[^"'\s<>]+)?/g)].map(m=>m[0]);
 assert.deepEqual(levelRefs,['js/beagu-level-state-v1.js?v='+cacheRev],path+' uses the current common verification script');
 const dialogRefs=[...html.matchAll(/js\/beagu-participation-auth-v2\.js(?:\?v=[^"'\s<>]+)?/g)].map(m=>m[0]);
 assert.deepEqual(dialogRefs,path==='school-mbti.html'?[]:['js/beagu-participation-auth-v2.js?v='+dialogRev],path+' preserves the existing shared dialog route');
}
const qaDialog=[...read('school-qa.html').matchAll(/js\/beagu-participation-auth-v2\.js(?:\?v=[^"'\s<>]+)?/g)].map(m=>m[0]);
assert.deepEqual(qaDialog,['js/beagu-participation-auth-v2.js?v='+dialogRev],'Q&A shares the same personal sign-in form');
console.log('PASS: 12 core routes, 18 level badge pages and 18 dialog pages including Q&A; earned Lv2 guide is active.');
