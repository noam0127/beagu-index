'use strict';
// Incident-only read-only classifier. Not an RPC, worker, approval or recovery action.
// All evidence MUST be obtained by trusted server reads, never from client input.
// An intent-file ambiguity remains locked until a separately approved reconciliation.
const P=Object.freeze({
 repo:'noam0127/beagu-index',job:'612eecca-25ee-4741-b0ed-86e37355363e',
 controller:'1964d05dd9cf9d1b35415b79e8c3d8b156ef9194',
 production:'b73cf32f0a9845dd62524a76e209c73d6e271578',version:'v2.00.14',
 oldBlob:'d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3',newBlob:'a6e90821c3b0145cf205eeebfa1519edf79340ec',
 run:49013241028,runnerJob:150757291889,artifact:16633308525,
 digest:'sha256:999a405cee855d75d6811981fe21db9724befb8be5d9bc0acaae436ccb45cee3',
 publisher:'e971ee79d858f55c44adc0040ef4180dca623c51',workflow:'6a7422567265d9971b96a2de50538473fd30bd5b'});
const path='.github/workflows/beagu-release-controller.yml',name='Publish only admin-requested, approved SHA';
const publishStep='Publish tested release artifact with unique ID and verify public bytes';
const need=(ok,code)=>{if(!ok)throw Error(code);};
function decideIncidentReview({state,activeJobs,history,run,runnerJob,artifactList,source,log,publicReads,provider}={}){
 const j=activeJobs?.[0];
 need(Array.isArray(activeJobs)&&activeJobs.length===1&&j.id===P.job&&j.status==='running'&&j.action==='data_refresh'&&j.target==='production'&&j.from_sha===P.production&&j.to_sha===P.production&&j.version===P.version&&j.public_data_blob_sha===P.newBlob&&j.dispatch_workflow_run_id===null,'incident_job_changed');
 need(state?.production_sha===P.production&&state.draft_sha===P.production&&state.production_version===P.version&&state.draft_version===P.version&&state.public_data_blob_sha===P.oldBlob&&history?.action==='prod_repair'&&history.to_sha===P.production&&history.version===P.version,'incident_ledger_changed');
 need(run?.id===P.run&&run.path===path&&run.head_sha===P.controller&&run.head_branch==='main'&&run.event==='schedule'&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='failure'&&run.repository?.full_name===P.repo&&run.head_repository?.full_name===P.repo,'incident_run_changed');
 need(runnerJob?.id===P.runnerJob&&runnerJob.run_id===P.run&&runnerJob.head_sha===P.controller&&runnerJob.run_attempt===1&&runnerJob.name===name&&runnerJob.status==='completed'&&runnerJob.conclusion==='failure'&&Array.isArray(runnerJob.steps),'incident_runner_changed');
 for(const [n,c] of [['Claim signed release job (GitHub Actions OIDC)','success'],['Run actions/upload-pages-artifact@v3','success'],[publishStep,'failure'],['Store successful release and history','skipped'],['Record deployment failure only before publish intent','success']])need(runnerJob.steps.filter(s=>s.name===n&&s.conclusion===c).length===1&&runnerJob.steps.filter(s=>s.name===n).length===1,'incident_step_changed');
 need(source?.controller===P.controller&&source.publisherBlob===P.publisher&&source.workflowBlob===P.workflow,'incident_source_unverified');
 need(typeof log==='string'&&log.length<=8000000,'incident_log_unavailable');
 const lines=log.split(/\r?\n/).map(s=>s.replace(/^[0-9TZ:.+-]+Z\s+/,'').trim());
 const one=x=>lines.filter(s=>s===x).length===1;
 need(one('Claimed data_refresh '+P.job)&&one('Verified Pages publication stopped: PAGES_ID_NOT_PROVEN_UNUSED: reconciliation required')&&one('Publication uncertain. Leave the signed job running for owner reconciliation; do not enqueue another.')&&!lines.some(s=>s.startsWith('Created unique Pages deployment ')||s.startsWith('PASS public metadata and three exact artifact files')),'incident_log_ambiguous');
 const rows=artifactList?.artifacts;
 need(artifactList?.complete===true&&Array.isArray(rows)&&rows.length===1,'incident_artifact_list_unverified');
 const a=rows[0],w=a.workflow_run;
 need(a.id===P.artifact&&a.name==='github-pages'&&a.expired===false&&a.size_in_bytes===2749132&&a.digest===P.digest&&w?.id===P.run&&w.head_sha===P.controller&&w.head_branch==='main'&&w.repository_id===1354330944&&w.head_repository_id===1354330944,'incident_artifact_changed');
 // Source pin + terminal log identify the known stop BEFORE the sole POST.
 // They do not prove the current public bytes or provider state.
 const blockers=[];
 if(!Array.isArray(publicReads)||publicReads.length!==2||!publicReads.every(o=>o?.http===200&&o.schema===1&&o.environment==='production'&&o.commit===P.production&&o.version===P.version&&o.blob===P.oldBlob))blockers.push('exact_live_old_blob_unverified');
 // Do not treat 404, empty status or a missing API response as equivalent to
 // an observed, authorized provider state. No deployment write in this module.
 if(provider?.controller!==P.controller||provider?.mainSha!==P.controller||provider?.pagesAccess!==200||!Array.isArray(provider?.pagesReads)||provider.pagesReads.length!==2||!provider.pagesReads.every(p=>p?.http===200&&p.status==='')||provider.genericComplete!==true||!Array.isArray(provider.generic)||provider.generic.length!==1||provider.generic[0]?.run_id!==P.run||provider.generic[0]?.sha!==P.controller||provider.generic[0]?.environment!=='github-pages'||provider.generic[0]?.terminal!=='failure')blockers.push('provider_terminal_no_publication_unverified');
 return Object.freeze({kind:'owner_reconciliation_review_only',job_id:P.job,run_id:P.run,known_prepost_stop:true,blockers:Object.freeze(blockers),requires_separate_approval:true,may_mutate:false,may_publish:false,may_retry:false});
}
module.exports={P,decideIncidentReview};
