// Read-only corroboration of the known successful *no-op* environment job.
// Never grants permission to retry, release, erase deployments or bypass strict uniqueness.
const REPO='noam0127/beagu-index',HEAD='11ab74d052a4c5b73212a98c400342c8e7d3a5a3',RUN=49034510411,JOB=150826061096,WF='.github/workflows/beagu-release-controller.yml';
const skipped=['Build immutable production and optional preview snapshots','Run actions/configure-pages@v5','Run actions/upload-pages-artifact@v3','Wait for indexed Pages artifact (prevent transient 0-count failures)','Publish tested release artifact with unique ID and verify public bytes','Store successful release and history','Record deployment failure only before publish intent'];
export function observeKnownNoop({run,jobs,artifacts}={}){
 const r=run,j=jobs?.jobs,a=artifacts?.artifacts;
 const need=(ok)=>{if(!ok)throw Error('noop_evidence_unverified');};
 need(r?.id===RUN&&r.head_sha===HEAD&&r.head_branch==='main'&&r.event==='push'&&r.path===WF&&r.run_attempt===1&&r.status==='completed'&&r.conclusion==='success'&&r.repository?.full_name===REPO&&r.head_repository?.full_name===REPO);
 need(Array.isArray(j)&&j.length===1&&jobs.total_count===1&&Array.isArray(a)&&a.length===0&&artifacts.total_count===0);
 const p=j[0];
 need(p.id===JOB&&p.run_id===RUN&&p.head_sha===HEAD&&p.run_attempt===1&&p.name==='Publish only admin-requested, approved SHA'&&p.status==='completed'&&p.conclusion==='success'&&Array.isArray(p.steps));
 const exact=(name,conclusion)=>p.steps.filter(s=>s.name===name).length===1&&p.steps.some(s=>s.name===name&&s.status==='completed'&&s.conclusion===conclusion);
 need(exact('Claim signed release job (GitHub Actions OIDC)','success')&&skipped.every(name=>exact(name,'skipped')));
 return {run:RUN,job:JOB,controller:HEAD,artifactCount:0,skippedPublicationSteps:skipped.length,kind:'known_successful_noop_observed',releasePermission:false};
}
