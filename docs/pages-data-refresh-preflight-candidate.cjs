'use strict';
// REVIEW ONLY: constrain the existing automatic data_refresh path before claim.
// Inputs must be server-read GitHub/DB evidence and verified OIDC, not request claims.
// The legacy publisher is NOT connected to this module and no job is created here.
const repo='noam0127/beagu-index',controllerPath='.github/workflows/beagu-release-controller.yml';
const generatorPath='.github/workflows/refresh-public-compare-directory.yml';
const directory='data/public-compare-school-directory-v1.json';
const sha=/^[a-f0-9]{40}$/,id=/^[1-9][0-9]{0,15}$/;
const version=/^v\d+\.\d+\.\d+(?:\.\d+)?$/;
const message='data: refresh approved public school directory';
const steps=['Generate public-only directory','Validate public-only directory','Publish changed verified directory'];
function need(v,code){if(!v)throw Error(code);}
function pushMatches(log,previous,current){
 need(typeof log==='string'&&log.length<=2000000,'generator_log_unverified');
 // Match only actual output lines, not the shell script echo or a loose prefix.
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^[0-9TZ:.+-]+Z\s+/,'').trim());
 const commits=lines.filter(l=>/^\[main [a-f0-9]{7,40}\] data: refresh approved public school directory$/.test(l));
 const pushes=lines.filter(l=>/^[a-f0-9]{7,40}\.\.[a-f0-9]{7,40}\s+HEAD -> main$/.test(l));
 need(commits.length===1&&pushes.length===1,'generator_push_ambiguous');
 const m=commits[0].match(/^\[main ([a-f0-9]+)\]/),p=pushes[0].match(/^([a-f0-9]+)\.\.([a-f0-9]+)/);
 need(current.startsWith(m[1])&&previous.startsWith(p[1])&&current.startsWith(p[2]),'generator_push_mismatch');
}
function decideDataRefresh({signed,state,activeJobs,lastPublication,commit,commitComplete,bridge,generator,oldPublic,provider}){
 const run=String(signed?.run_id||''),head=signed?.sha;
 // Only the existing automatic schedule, not an arbitrary manual dispatch.
 need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+controllerPath+'@refs/heads/main'&&signed.event_name==='schedule'&&String(signed.run_attempt)==='1'&&!signed.environment&&id.test(run)&&sha.test(head||''),'refresh_signed_schedule_required');
 need(state&&sha.test(state.production_sha||'')&&version.test(state.production_version||'')&&sha.test(state.public_data_blob_sha||'')&&state.draft_sha===state.production_sha&&Array.isArray(activeJobs)&&activeJobs.length===0,'refresh_active_or_draft_conflict');
 const old=state.public_data_blob_sha,base=state.production_sha,previous=lastPublication?.controller;
 need(lastPublication?.verified===true&&lastPublication.production_sha===base&&lastPublication.version===state.production_version&&lastPublication.blob===old&&sha.test(previous||'')&&previous!==head,'refresh_previous_publication_unverified');
 const dataHead=commit?.sha;
 // Optional single approved installation commit, supplied only by the server reader.
 // This is not an ancestry exception: an arbitrary descendant or merge is denied.
 if(bridge!==undefined){
  need(bridge?.approvedExact===true&&bridge.complete===true&&bridge.commit?.sha===head&&bridge.pin===head&&head!==dataHead&&Array.isArray(bridge.commit.parents)&&bridge.commit.parents.length===1&&bridge.commit.parents[0].sha===dataHead&&Array.isArray(bridge.commit.files)&&bridge.commit.files.length>0&&bridge.commit.files.every(f=>f.filename!==directory&&f.previous_filename!==directory)&&bridge.blob===commit?.files?.[0]?.sha,'refresh_install_bridge_unverified');
 }else need(dataHead===head,'refresh_direct_commit_required');
 need(commitComplete===true&&sha.test(dataHead||'')&&Array.isArray(commit.parents)&&commit.parents.length===1&&commit.parents[0].sha===previous&&commit.author?.login==='github-actions[bot]'&&commit.committer?.login==='github-actions[bot]'&&commit.commit?.message===message&&Array.isArray(commit.files)&&commit.files.length===1,'refresh_not_single_trusted_data_commit');
 const f=commit.files[0],blob=f.sha;
 need(f.filename===directory&&f.status==='modified'&&sha.test(blob||'')&&blob!==old,'refresh_wrong_blob_or_path');
 const g=generator?.run,j=generator?.job;
 need(generator?.trustedWorkflowSource===true&&g?.path===generatorPath&&g.head_sha===previous&&g.head_branch==='main'&&g.event==='schedule'&&g.run_attempt===1&&g.status==='completed'&&g.conclusion==='success'&&g.repository?.full_name===repo&&g.head_repository?.full_name===repo&&id.test(String(g.id||''))&&String(g.id)!==run,'refresh_generator_run_unverified');
 need(j?.name==='update-public-directory'&&String(j.run_id)===String(g.id)&&j.head_sha===previous&&j.run_attempt===1&&j.status==='completed'&&j.conclusion==='success'&&Array.isArray(j.steps)&&steps.every(n=>j.steps.filter(s=>s.name===n&&s.status==='completed'&&s.conclusion==='success').length===1),'refresh_generator_steps_unverified');
 pushMatches(generator.log,previous,dataHead);
 // The deployed directory was overlaid independently of the product commit.
 // Compare live Git blob identity against the ledger, not the product tree blob.
 need(Array.isArray(oldPublic)&&oldPublic.length===2&&oldPublic.every(o=>o?.http===200&&o.schema===1&&o.environment==='production'&&o.version===state.production_version&&o.commit===base&&o.blob===old),'refresh_live_base_mismatch');
 const r=provider?.run;
 need(provider?.mainSha===head&&provider.commitSha===head&&provider.blob===blob&&String(r?.id)===run&&r.head_sha===head&&r.head_branch==='main'&&r.event==='schedule'&&r.path===controllerPath&&r.repository?.full_name===repo&&r.head_repository?.full_name===repo&&r.run_attempt===1&&r.status==='in_progress','refresh_controller_unverified');
 need(provider.pagesAccess===200&&provider.pagesStatusHttp===200&&provider.pagesStatus===''&&provider.genericHttp===200&&provider.genericComplete===true&&Array.isArray(provider.generic)&&provider.generic.length===0,'refresh_controller_used_or_ambiguous');
 return Object.freeze({kind:'prepare_data_refresh_only',action:'data_refresh',target:'production',from_sha:base,to_sha:base,version:state.production_version,old_blob:old,new_blob:blob,controller:head,run_id:run,attempt:1,generator_run_id:String(g.id),generator_commit:dataHead});
}
module.exports={decideDataRefresh,pushMatches};
