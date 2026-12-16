const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});try{
const p=await b.newPage();await p.route('**/*',r=>r.abort());
const html=fs.readFileSync('admin-updates.html','utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'');
await p.setContent(html);await p.evaluate(()=>{window.SUPABASE_URL='https://fixture.invalid';window.SUPABASE_PUBLISHABLE_KEY='fixture';window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}};window.confirm=()=>true;window.calls=[];window.fail=false;window.tick=null;
window.setInterval=(fn)=>{window.tick=fn;return 1;};window.clearInterval=()=>{};
window.fixture={direct_release_v1:true,direct_candidate_ready:true,state:{production_sha:'a'.repeat(40),production_version:'v1.11.13.1',draft_sha:'b'.repeat(40),draft_version:'v1.11.15',draft_summary:'불꽃코트'},production_history:[],staging_history:[],recent_jobs:[]};
window.fetch=async(url,opt={})=>{if(String(url).startsWith('/release-info'))return {ok:true,json:async()=>({environment:'production',commit:'a'.repeat(40),version:'v1.11.13.1'})};const q=JSON.parse(opt.body);calls.push(q);if(q.action==='verify')return {ok:true,json:async()=>({permitted:true,mfa_verified:true,role:'owner'})};if(q.action==='status')return {ok:true,json:async()=>structuredClone(fixture)};if(q.action==='register_direct'){if(fail)return {ok:false,status:409,json:async()=>({error:'direct_version_mismatch'})};fixture.state={...fixture.state,draft_sha:q.candidate_sha,draft_version:q.version,draft_summary:'서버 확정 내용'};return {ok:true,json:async()=>({draft_sha:q.candidate_sha,version:q.version,summary:'서버 확정 내용',changed_count:2,changed_files:[]})};}throw Error('unexpected action '+q.action);};
});await p.addScriptTag({content:fs.readFileSync('js/beagu-admin-updates-v1.js','utf8')});await p.waitForFunction(()=>document.querySelector('#releaseVersionInput').value==='v1.11.15'&&!!window.tick);
const manual=p.locator('details').filter({has:p.locator('#releaseDraftForm')});assert.equal(await manual.evaluate(el=>el.open),false);await manual.locator('summary').click();assert.equal(await manual.evaluate(el=>el.open),true);
const v=p.locator('#releaseVersionInput'),sha=p.locator('#releaseCandidateSha'),summary=p.locator('#releaseSummaryInput'),apply=p.locator('#releaseProdApply');
await v.fill('v1.11.14');await sha.fill('c'.repeat(40));await summary.fill('학교의 영광');await p.locator('#releaseRegister').focus();await p.evaluate(()=>tick());await p.waitForTimeout(100);
assert.equal(await v.inputValue(),'v1.11.14');assert.equal(await sha.inputValue(),'c'.repeat(40));assert.equal(await summary.inputValue(),'학교의 영광');assert.equal(await apply.isDisabled(),true);
await p.locator('#releaseRefresh').click();await p.waitForTimeout(100);assert.equal(await v.inputValue(),'v1.11.14');
await p.evaluate(()=>{fail=true;});await p.locator('#releaseRegister').click();await p.waitForFunction(()=>!document.querySelector('#releaseRegister').disabled);assert.equal(await v.inputValue(),'v1.11.14');assert.equal(await sha.inputValue(),'c'.repeat(40));assert.equal(await summary.inputValue(),'학교의 영광');
await p.evaluate(()=>{fail=false;});await p.locator('#releaseRegister').click();await p.waitForFunction(()=>document.querySelector('#releaseSummaryInput').value==='서버 확정 내용'&&!document.querySelector('#releaseRegister').disabled);assert.equal(await v.inputValue(),'v1.11.14');assert.equal(await sha.inputValue(),'c'.repeat(40));assert.equal(await p.locator('#releaseDraftEditing').isHidden(),true);
await v.fill('v1.11.99');await sha.fill('');await p.locator('#releaseDraftReset').click();assert.equal(await v.inputValue(),'v1.11.14');assert.equal(await sha.inputValue(),'c'.repeat(40));assert.equal(await p.evaluate(()=>calls.filter(x=>x.action==='prod_direct_apply').length),0);
const submitted=await p.evaluate(()=>calls.filter(x=>x.action==='register_direct'));assert.equal(submitted.length,2);assert.ok(submitted.every(x=>x.version==='v1.11.14'&&x.candidate_sha==='c'.repeat(40)&&x.replace_draft_sha==='b'.repeat(40)));
// v1.19 update-only: URL paste, exact candidate evidence, failure invalidation; all network mocked.
await p.evaluate((names)=>{
 const previous=window.fetch;
 window.statusFailure=false;window.githubReads=0;
 window.fetch=async(url,opt={})=>{
  const u=String(url);
  if(u.startsWith('https://raw.githubusercontent.com/')){githubReads++;return {ok:true,json:async()=>({version:'v1.19.00',summary:'집중하는 코트 · fixture'})};}
  if(u.includes('/actions/runs?')){githubReads++;return {ok:true,json:async()=>({total_count:names.length,workflow_runs:names.map((name,i)=>({id:i+1,run_attempt:1,name,head_sha:'d'.repeat(40),head_repository:{full_name:'noam0127/beagu-index'},event:'pull_request',status:'completed',conclusion:'success',path:name==='Clean release code-only validation'?'.github/workflows/clean-release-validation.yml':'.github/workflows/fixture.yml'}))})};}
  if(u.includes('/compare/')){githubReads++;return {ok:true,json:async()=>({status:'ahead',merge_base_commit:{sha:'a'.repeat(40)},files:[{filename:'admin-updates.html'}]})};}
  if(opt.body&&JSON.parse(opt.body).action==='status'&&statusFailure)return {ok:false,status:503,json:async()=>({error:'release_service_unavailable'})};
  return previous(url,opt);
 };
},["Site release manager checks","Telemetry v2 gateway validation","AI open court isolated validation","Combined school views isolated validation","Lv2 opt-in SMS contact collection","v1.13.00 public AI search candidate","Admin page performance regression","School likes isolated validation","Lv2 2026 horizontal bar validation","Lv1 Lv2 participation-code validation","Search and comparison UI unity","Post-it validation","Manual master isolated validation","Challenge Lv2 account entry regression","School-first landing offline browser validation","Referral stage1 safety checks","School facilities v1.11.26 isolated validation","Arcade games & Top 10 smoke test","School view selection recording","2026 Private Review Admin","Direct Pages controller code-only validation","Clean release code-only validation","Unified Lv1/Lv2 participation code validation","School loading performance and RLS regression"]);
const quick=p.locator('#releaseQuickSha'),check=p.locator('#releaseQuickCheck'),quickApply=p.locator('#releaseQuickApply');
await quick.fill('https://invalid.example/admin-updates.html#candidate='+'d'.repeat(40));await check.click();
assert.equal(await p.evaluate(()=>githubReads),0);assert.equal(await quickApply.isDisabled(),true);
await quick.fill('https://baeguindex.com/admin-updates.html#candidate='+'d'.repeat(40));await check.click();
await p.waitForFunction(()=>!document.querySelector('#releaseQuickApply').disabled);
assert.equal(await quick.inputValue(),'d'.repeat(40));assert.equal(await p.evaluate(()=>githubReads),3);
await p.evaluate(()=>{statusFailure=true;});await p.locator('#releaseRefresh').click();
await p.waitForFunction(()=>document.querySelector('#releaseStatus').textContent.includes('조회 실패'));
assert.equal(await quickApply.isDisabled(),true);assert.equal(await apply.isDisabled(),true);
assert.equal(await p.evaluate(()=>calls.filter(x=>x.action==='prod_direct_apply'||x.action==='prod_rollback').length),0);
console.log('PASS v1.19 exact official link, foreign URL rejection, and fail-closed status refresh (offline Chromium)');
console.log('PASS actual Chromium: poll/blur/manual refresh preserve all draft fields, failed registration preserves edits, success/reset restore authoritative values, no deployment');
}finally{await b.close();}})().catch(e=>{console.log('::error::'+String(e&&e.stack||e).replace(/\n/g,' | ').slice(0,900));console.error(e);process.exitCode=1;});
