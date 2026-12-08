import './2026-school-scoped-client.mjs';
import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('js/level-search.js'),html=read('search-lv1.html'),backend=read('supabase/functions/beagu-level-api/index.ts');
assert.doesNotThrow(()=>new Script(source));
assert.match(source,/const allowedYears=\[1,2\]\.includes\(viewerTier\)\?YEARS:\[\]/);
assert.match(source,/if\(!allowedYears\.includes\(year\)\)return/);
// Execute the production selector and its URL handoff, without copying the
// selection algorithm or introducing another DOM fixture.
const detailStart=source.indexOf('  function showDetails('),detailEnd=source.indexOf('  async function readSchoolDetail(',detailStart);
assert.ok(detailStart>=0&&detailEnd>detailStart);
const detailSource=source.slice(detailStart,detailEnd);
const selectionStart=detailSource.indexOf('    function preferredYear(){'),selectionEnd=detailSource.indexOf('    void historicalPresenceReady.then(',selectionStart);
assert.ok(selectionStart>=0&&selectionEnd>selectionStart,'available-year selection must be exercised from the production source');
const allowedYears=detailSource.split('\n').find(line=>line.trim().startsWith('const allowedYears='));
const valid2026=source.split('\n').find(line=>line.trim().startsWith('const valid2026='));
assert.ok(allowedYears&&valid2026);
const selectionScript=new Script([allowedYears,valid2026,detailSource.slice(selectionStart,selectionEnd)].join('\n'));
function chooseYear({tier=2,status='unpublished',latestStatus='ready',modes=[],presence={},vals=[null,null,null],results2026=[],year=''}={}){
 let selected;
 selectionScript.runInNewContext({viewerTier:tier,YEARS:[2023,2024,2025,2026],
  current2026:new Map([['fixture',{status}]]),school:{school_id:'fixture'},modes,rows:[],results2026,
  latest2026Status:latestStatus,historicalPresenceByYear:presence,vals,URLSearchParams,
  location:{search:year?'?year='+year:''},choose:(year,explicit)=>{selected={year,explicit};}});
 return selected;
}
const historicalMode={year:2024,questionId:'Q01',modeOption:'공개 승인 보기'};
for(const tier of [1,2]){
 for(const [options,expected,label] of [
  [{modes:[historicalMode]},2024,'approved 2024 modes need no percentile'],
  [{presence:{2024:new Set(['fixture'])}},2024,'2024-only public history selects 2024'],
  [{status:'published',modes:[historicalMode]},2026,'published 2026 remains first'],
  [{results2026:[{questionId:'Q01',display:'공개 승인 보기'}]},2026,'approved current questions need no percentile'],
  [{status:'published',latestStatus:'error',modes:[historicalMode]},2024,'failed latest cannot revive a cached current result'],
  [{vals:[0,null,null]},2023,'zero is a valid historical percentile'],
  [{vals:[null,null,0],modes:[historicalMode]},2025,'newer zero percentile remains available'],
  [{},2025,'an empty school retains the existing fallback']
 ])assert.deepEqual(chooseYear({tier,...options}),{year:expected,explicit:false},label);
 assert.deepEqual(chooseYear({tier,status:'published',year:2024}),{year:2024,explicit:true},'explicit URL year takes precedence over a newer result');
 assert.deepEqual(chooseYear({tier,modes:[historicalMode],year:2022}),{year:2024,explicit:false},'unsupported URL year cannot override available history');
}
const detailScript=new Script(detailSource);
for(const tier of [0,3,'1']){
 let rendered;
 const host={replaceChildren:(...nodes)=>{rendered=nodes;}};
 const context={make:(_tag,_class,text)=>({text}),window:{BeaguSchoolFacilities:{render:()=>assert.fail('denied tiers must not render protected results')}}};
 detailScript.runInNewContext(context);
 context.showDetails(host,[],{school_id:'fixture'},[historicalMode],[],[{questionId:'Q01',display:'private fixture'}],tier);
 assert.deepEqual(rendered,[{text:'Lv.1 인증 후 상세조회할 수 있습니다.'}],'denied tiers show no protected history or latest result');
}
assert.match(source,/연도별 상세자료/);
assert.match(source,/현재 조회 가능한 2026년 학교별 조사자료가 없습니다\. 참여 여부와 자료 등록 상태는 다를 수 있습니다/);
assert.match(source,/if\(year===2026&&Number\(viewerTier\)<1\)/);
assert.match(source,/학교별 공개 결과를 대표 보기로 표시하며 응답 수와 비율은 표시하지 않습니다/);
assert.match(source,/window\.Beagu2026ApprovedResults\?\.render\(host,results2026,\{level:viewerTier\}\)/);
const manual=releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version);
if(manual){
 releaseContract.assertEditionReadGate(backend,JSON.parse(read('release-candidate.json')).version);
 assert.match(backend,/edited\.data\.active===true\?edited\.data\.schools\?\.\[id\]:null/);
 assert.match(backend,/filterEdited2026Results\(finalRow\?\.questions\)/);
 assert.doesNotMatch(backend,/beagu_2026_lv2_released_question_results/);
}else{
 assert.match(backend,/admin\.rpc\('beagu_2026_lv2_released_question_results'/);
assert.match(backend,/level>=2&&lv2Approved2026!==null/);
}
assert.doesNotMatch(source,/\.from\('beagu_2026_results_snapshot'\)/);
assert.doesNotMatch(source,/\.from\('beagu_2026_qa_ingest_staging'\)/);
assert.match(html,/js\/level-search\.js\?v=[A-Za-z0-9-]+/);
console.log('PASS: approved latest or available historical year, explicit URL and zero percentile selection; withheld school results stay private');
