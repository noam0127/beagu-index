const releaseContract=require('./helpers/release-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('tests/fixtures/admin-v1115-legacy.html');
const ui=read('js/beagu-2026-admin-review.js');
const css=read('styles/beagu-admin-v1.css');
const api=read('supabase/functions/beagu-2026-review-admin/index.ts');
const schoolApi=read('supabase/functions/beagu-level-api/index.ts');
const cultureApi=read('supabase/functions/beagu-school-culture-v1/index.ts');
const sql=read('supabase/migrations/20261123180000_2026_level_final_release_controls.sql');
const gateSql=read('supabase/migrations/20261123180100_2026_released_results_tier_gate.sql');
execFileSync(process.execPath,['--check','js/beagu-2026-admin-review.js'],{stdio:'inherit'});
for(const id of ['adminReview2026Total','adminReview2026Technical','adminReview2026Approved',
  'adminPipelineBasis','adminPipelineApproved','adminPipelineAggregateAuto']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
}
for(const lv of [0,1,2]){
  for(const key of ['State','Covered','Button','Revoke']){
    const id='adminLevelRelease'+key+lv;
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  }
  assert.match(html,new RegExp('id="adminLevelReleaseButton'+lv+'" disabled'));
  assert.match(html,new RegExp('id="adminLevelReleaseRevoke'+lv+'" disabled hidden'));
}
assert.match(html,/admin-review-disclosure/);
assert.match(css,/\.admin-review-overview/);
assert.match(css,/\.admin-release-grid/);
assert.match(css,/\.metrics article/);
assert.match(ui,/function renderLevelApprovals/);
assert.match(ui,/function makeFinalApproveForm/);
assert.match(ui,/action:"level_decision"/);
assert.match(ui,/action:"finalize"/);
assert.match(ui,/button\.disabled=!data\|\|role!=="owner"/);
assert.match(api,/if\(account\.role!=="owner"\)/);
assert.match(api,/if\(input\.action==="level_decision"\)/);
assert.ok(api.indexOf('if(claims.aal!=="aal2")')<api.indexOf('if(input.action==="level_decision")'));
assert.ok(api.indexOf('beagu_admin_active_mfa_session')<api.indexOf('if(input.action==="level_decision")'));
assert.match(api,/beagu_2026_set_level_final_approval/);
assert.match(sql,/CHECK\s*\(access_level BETWEEN 0 AND 2\)/i);
assert.match(sql,/approved boolean NOT NULL DEFAULT false/);
assert.match(sql,/p_actor,p_session/);
assert.match(sql,/beagu_admin_active_mfa_session/);
assert.match(sql,/r\.approved_at<=l\.approved_at/);
assert.match(sql,/b\.review_status='VERIFIED'/);
assert.match(sql,/t\.technical_status='TECHNICAL_CHECK_PASSED'/);
assert.match(sql,/p_action='APPROVE' AND eligible_count=0/);
assert.match(sql,/revoke all on function public.beagu_2026_level_school_published/i);
assert.match(sql,/grant execute on function public.beagu_2026_level_school_published\(text,integer\)\s+to service_role/i);
assert.doesNotMatch(sql,/grant.*to anon|grant.*to authenticated/i);
assert.match(gateSql,/beagu_2026_level_school_published\(r\.school_id,1\)/);
assert.match(gateSql,/beagu_2026_level_school_published\(r\.school_id,2\)/);
if(releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version)){
 assert.match(schoolApi,/tier>verifiedTier/);
 assert.match(schoolApi,/level>verifiedLevel/);
 releaseContract.assertEditionReadGate(schoolApi,JSON.parse(read('release-info.json')).version);
 assert.match(schoolApi,/if\(!\[1,2\]\.includes\(tier\)\)return await sendSchoolProfiles\(\{\},\{\}\)/);
 assert.doesNotMatch(schoolApi,/beagu_2026_level_released_school_ids|beagu_2026_level_school_published|beagu_2026_lv2_released_question_results|beagu_2026_released_question_results/);
 const manualSql=read('supabase/2026-edited-upload-v11209.sql');
 assert.match(manualSql,/p_level=2/);
 assert.match(manualSql,/beagu_2026_civic_publication_hold h where h.school_id=r.school_id and h.active/);
 assert.match(manualSql,/d.decision='REVOKE'/);
}else{
assert.match(schoolApi,/beagu_2026_level_released_school_ids/);
assert.match(schoolApi,/beagu_2026_level_school_published/);
assert.match(schoolApi,/m\.year!==2026\|\|\(\[1,2\]\.includes\(level\)&&tierPublished2026\)/);
assert.match(schoolApi,/p_level:tier/);
assert.match(schoolApi,/tier>verifiedTier/);
assert.match(schoolApi,/beagu_2026_edited_read_v1/);
assert.match(schoolApi,/level>verifiedLevel/);
assert.match(schoolApi,/level===2&&Array.isArray\(lv2Approved2026\)\?publicQuestionResults\(lv2Approved2026\):level===1&&Array\.isArray\(lv1Approved2026\)\?publicQuestionResults\(lv1Approved2026\):\[\]/);
}
if(releaseContract.hasFeature('registeredSchoolMbti',JSON.parse(read('release-candidate.json')).version)){
 const adapter=read('supabase/functions/_shared/mbti-edited-transaction.mjs');
 assert.match(cultureApi,/Number\(session\.access_level\)<1/);
 assert.match(cultureApi,/Date\.parse\(session\.expires_at\)<=Date\.now\(\)/);
 if(releaseContract.hasFeature('boundedSchoolReads',JSON.parse(read('release-info.json')).version)){
  assert.match(cultureApi,/const digest=await sha256\(raw\)/);
  assert.match(cultureApi,/releaseToken=tokenOccupancy\.acquire\(digest\)/);
  assert.match(cultureApi,/releaseRead=await readAdmission\.acquire\(req\.signal\)/);
  assert.match(cultureApi,/releaseActor=actorOccupancy\.acquire\(actor\)/);
  for(const lease of ['Token','Read','Actor'])assert.ok(cultureApi.includes("if(!release"+lease+")return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503)"));
  assert.match(cultureApi,/getEditedMbti\(\{tokenHash:digest,schoolIds:body\.schoolIds/);
  assert.match(cultureApi,/finally\{releaseActor\?\.\(\);releaseRead\?\.\(\);releaseToken\?\.\(\);\}/);
  assert.ok(cultureApi.indexOf('return send(origin,{error:\'AUTH_REQUIRED\'},401);',cultureApi.indexOf('const {data:session'))<cultureApi.indexOf('const result=await getEditedMbti'));
 }else{
  assert.match(cultureApi,/readShield\(admin,subject,readCost\('culture_batch',body\.schoolIds\)\)/);
  assert.match(cultureApi,/getEditedMbti\(\{tokenHash:await sha256\(raw\),schoolIds:body\.schoolIds/);
 }
 assert.match(cultureApi,/if\(!result\)return send\(origin,\{error:'DATA_UNAVAILABLE'\},503\)/);
 assert.doesNotMatch(cultureApi,/beagu_2026_level_released_school_ids|beagu_school_question_aggregates/);
 assert.match(adapter,/rpc\('beagu_2026_edited_mbti_read_r6e',\{p_token_sha256:tokenHash,p_ids:schoolIds\}\)/);
 assert.match(adapter,/if\(error\|\|!data\|\|!/);
 assert.match(adapter,/if\(data\.level!==2\|\|/);
 assert.match(cultureApi,/if\(Number\(session\.access_level\)!==2\)return send\(origin,\{error:'LEVEL_REQUIRED'\},403\)/);
 assert.match(adapter,/if\(data\.level===2\)/);
}else{
 assert.match(cultureApi,/beagu_2026_level_released_school_ids/);
 assert.match(cultureApi,/releasedSet\.has\(id\)/);
}
console.log('PASS: independent Lv0/Lv1/Lv2 owner-MFA approvals, no default publication, all known 2026 response paths gated');
