import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=read('js/level-search.js'),html=read('search-lv1.html');
const policy=read('supabase/migrations/20261123153000_beagu_2026_n1_final_approval_eligible.sql');
const server=read('supabase/functions/beagu-level-api/index.ts');
const lv2=read('supabase/migrations/20261121100000_beagu_2026_lv2_immediate_approved.sql');
assert.doesNotThrow(()=>new Script(js));
// Search-page disclosure removed by v1.11.10; all detailed policy and server checks below remain mandatory.
assert.doesNotMatch(html,/2026 자료 공개 기준|레벨2 학교검색에서 2026년 최신 조사 탭/);
assert.match(html,/js\/level-search\.js\?v=[A-Za-z0-9-]+/);
const version=JSON.parse(read('release-candidate.json')).version;
if(['v1.12.09.3','v1.12.09.4','v1.12.10','v1.12.11','v1.13.00','v1.13.01','v1.13.02','v1.13.03','v1.13.04','v1.14.01','v1.14.02','v1.14.03','v1.14.04','v1.14.05','v1.14.06','v1.14.07','v1.15.00'].includes(version)){
 assert.match(js,/학교별 공개 결과를 대표 보기로 표시하며 응답 수와 비율은 표시하지 않습니다/);
 assert.doesNotMatch(js,/유효 응답이 1건인 학교도 최종 공개 승인 대상/);
}else{
 assert.match(js,/유효 응답이 1건인 학교도 최종 공개 승인 대상/);
 assert.match(js,/공개 근거·소표본 재식별 검토가 완료된 학교별 결과만 표시/);
}
assert.match(js,/아직 공개 근거·재식별 검토 및 최종 승인이 완료되지 않아/);
assert.match(js,/const allowedYears=\[1,2\]\.includes\(viewerTier\)\?YEARS:\[\]/);
assert.match(js,/if\(!allowedYears\.includes\(year\)\)return/);
assert.match(js,/choose\(\[1,2\]\.includes\(viewerTier\)&&\(current2026\.get\(String\(school\.school_id\)\)\?\.status==='published'\|\|firstAvailable===2026\)\?2026:2025\)/);
assert.match(js,/window\.Beagu2026ApprovedResults\?\.render\(host,results2026,\{level:viewerTier\}\)/);
const manual=['v1.12.09','v1.12.09.1','v1.12.09.2','v1.12.09.3','v1.12.09.4','v1.12.10','v1.12.11','v1.13.00','v1.13.01','v1.13.02','v1.13.03','v1.13.04','v1.14.01','v1.14.02','v1.14.03','v1.14.04','v1.14.05','v1.14.06','v1.14.07','v1.15.00'].includes(JSON.parse(read('release-candidate.json')).version);
if(manual){
 assert.match(server,/level===2\?await admin\.rpc\('beagu_2026_edited_read_v1'/);
 assert.match(server,/level===2&&edited\.data\.active===true\?edited\.data\.schools\?\.\[id\]:null/);
 assert.match(server,/level===2\?filterEdited2026Results\(finalRow\?\.questions\)/);
 assert.doesNotMatch(server,/beagu_2026_lv2_released_question_results/);
}else{
 assert.match(server,/admin\.rpc\('beagu_2026_lv2_released_question_results'/);
assert.match(server,/level>=2&&lv2Approved2026!==null/);
}
assert.match(lv2,/r\.approval_status='APPROVED'/);
assert.match(lv2,/b\.review_status='VERIFIED'/);
assert.match(policy,/coalesce\(r\.school_response_rows,0\)<1/);
assert.doesNotMatch(js,/from\('beagu_2026_results_snapshot'\)/);
console.log('PASS: Lv2 N=1 review eligibility message, latest tab and server-approved-only publication');
