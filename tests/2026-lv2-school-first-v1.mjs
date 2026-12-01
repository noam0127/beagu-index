import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('js/level-search.js'),html=read('search-lv1.html'),backend=read('supabase/functions/beagu-level-api/index.ts');
assert.doesNotThrow(()=>new Script(source));
assert.match(source,/const allowedYears=\[1,2\]\.includes\(viewerTier\)\?YEARS:\[\]/);
assert.match(source,/if\(!allowedYears\.includes\(year\)\)return/);
const selection=source.split('\n').find(line=>line.trim().startsWith('choose([1,2].includes(viewerTier)&&'));
assert.ok(selection,'detail year selection must remain tier and publication aware');
const chooseYear=new Function('viewerTier','current2026','school','firstAvailable','choose',selection);
for(const [tier,status,available,expected] of [[0,'published',2026,2025],[1,'published',2026,2026],[1,'unpublished',2025,2025],[2,'published',2025,2026],[2,'unpublished',2026,2026],[2,'unpublished',2024,2025],[2,'error',undefined,2025]]){
 let actual;chooseYear(tier,new Map([['fixture',{status}]]),{school_id:'fixture'},available,y=>{actual=y});assert.equal(actual,expected);
}
assert.match(source,/연도별 상세자료/);
assert.match(source,/응답 1건인 학교도 승인 대상이지만/);
assert.match(source,/학교별 공개 결과를 대표 보기로 표시하며 응답 수와 비율은 표시하지 않습니다/);
assert.match(source,/window\.Beagu2026ApprovedResults\?\.render\(host,results2026,\{level:viewerTier\}\)/);
const manual=['v1.12.09','v1.12.09.1','v1.12.09.2','v1.12.09.3','v1.12.09.4','v1.12.10','v1.12.11','v1.13.00','v1.13.01','v1.13.02','v1.13.03','v1.13.04','v1.14.01','v1.14.02','v1.14.03','v1.14.04','v1.14.05','v1.14.06','v1.14.07','v1.15.00'].includes(JSON.parse(read('release-candidate.json')).version);
if(manual){
 assert.match(backend,/level===2\?await admin\.rpc\('beagu_2026_edited_read_v1'/);
 assert.match(backend,/level===2&&edited\.data\.active===true\?edited\.data\.schools\?\.\[id\]:null/);
 assert.match(backend,/level===2\?filterEdited2026Results\(finalRow\?\.questions\)/);
 assert.doesNotMatch(backend,/beagu_2026_lv2_released_question_results/);
}else{
 assert.match(backend,/admin\.rpc\('beagu_2026_lv2_released_question_results'/);
assert.match(backend,/level>=2&&lv2Approved2026!==null/);
}
assert.doesNotMatch(source,/\.from\('beagu_2026_results_snapshot'\)/);
assert.doesNotMatch(source,/\.from\('beagu_2026_qa_ingest_staging'\)/);
assert.match(html,/js\/level-search\.js\?v=[A-Za-z0-9-]+/);
console.log('PASS: Lv2 opens available 2026 first, withheld school results stay private');