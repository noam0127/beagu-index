'use strict';
// REVIEW ONLY. Pure pre-claim evidence contract; no network, token, DB or publisher.
// Caller must authenticate GitHub OIDC and obtain complete provider GET responses.
// A no-environment preflight job is required: the environment job starts only after a lease.
const repo='noam0127/beagu-index',workflow='.github/workflows/beagu-release-controller.yml',sha=/^[a-f0-9]{40}$/,run=/^[1-9][0-9]{0,15}$/;
function requireProof(ok,why){if(!ok)throw Error(why);}
function preclaim({signed,manifest,job,provider}){
 const id=String(signed?.run_id||''),head=signed?.sha;
 requireProof(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+workflow+'@refs/heads/main'&&signed.event_name==='workflow_dispatch'&&String(signed.run_attempt)==='1'&&run.test(id)&&sha.test(head||'')&&!signed.environment,'signed_preflight_required');
 requireProof(job?.status==='queued'&&['prod_apply','prod_rollback'].includes(job.action)&&job.action===(manifest?.action??'prod_apply')&&job.target==='production'&&job.dispatch_outcome==='dispatched'&&job.dispatch_http_status===200&&String(job.dispatch_workflow_run_id)===id,'exact_dispatch_missing');
 requireProof(manifest?.schema===1&&[manifest.base,manifest.candidate,manifest.blob].every(x=>sha.test(x||''))&&manifest.base!==manifest.candidate&&head!==manifest.base&&head!==manifest.candidate&&manifest.base===job.from_sha&&manifest.candidate===job.to_sha&&manifest.version===job.version,'manifest_mismatch');
 requireProof(provider?.mainSha===head&&provider.commitSha===head&&provider.manifestCommit===head&&provider.blob===manifest.blob,'real_commit_mismatch');
 const r=provider.run;
 requireProof(String(r?.id)===id&&r?.head_sha===head&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&r.path===workflow&&r.repository?.full_name===repo&&r.head_repository?.full_name===repo&&r.run_attempt===1&&r.status==='in_progress','provider_run_mismatch');
 requireProof(provider.pagesAccess===200&&provider.pagesStatusHttp===200&&provider.pagesStatus===''&&provider.genericHttp===200&&provider.genericComplete===true&&Array.isArray(provider.generic)&&provider.generic.length===0,'provider_identity_not_unused');
 return {job_id:job.id,base:manifest.base,candidate:manifest.candidate,blob:manifest.blob,controller:head,run_id:id,attempt:1,...(job.action==='prod_rollback'?{action:job.action}:{})};
}
function statusRun(u){
 try{const x=new URL(u);if(x.origin!=='https://github.com')return null;return x.pathname.match(/^\/noam0127\/beagu-index\/actions\/runs\/([0-9]+)(?:\/|$)/)?.[1]||null;}catch{return null;}
}
function completion({lease,provider}){
 const rows=provider?.generic;
 requireProof(provider?.pagesStatus==='succeed'&&provider.pagesStatusHttp===200&&provider.genericHttp===200&&provider.genericComplete===true&&Array.isArray(rows)&&rows.length===1,'provider_not_complete');
 const d=rows[0],s=d.statuses;
 requireProof(d.sha===lease.controller&&d.environment==='github-pages'&&d.task==='deploy'&&d.statusHttp===200&&d.statusComplete===true&&Array.isArray(s)&&s.length>0&&s[0].state==='success'&&s.every(x=>statusRun(x.log_url)===String(lease.run_id)&&statusRun(x.target_url)===String(lease.run_id)),'deployment_run_mismatch');
 return true;
}
module.exports={preclaim,completion};
