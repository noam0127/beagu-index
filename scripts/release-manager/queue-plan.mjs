/** Read-only release triage. Not a security boundary or deployment authorization.
 * Adapter must verify repository identity, immutable SHAs, exact CI/gate, holds,
 * dependencies, release ledger, scope and timestamps. Never trust PR labels or comments.
 * Run local fixtures: node --input-type=module -e "import('./scripts/release-manager/queue-plan.mjs').then(m=>console.log(m.selfTest()))"
 */
export function planRelease(snapshot){
  // Only normalized, independently verified observations may be supplied by a trusted adapter.
  // This planner never grants authorization, dispatches, writes a ledger, or publishes.
  const sha = x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
  const checks=["authorization-privacy","school-data","games-challenge","ai-mcp-publication","browser-ui","clean-release"];
  const result={mode:"read-only",globalBlock:null,next:null,items:[]};
  if(!snapshot||snapshot.verified!==true||!sha(snapshot.liveSha)||!Number.isSafeInteger(snapshot.activeJobs)||snapshot.activeJobs<0||!Number.isSafeInteger(snapshot.observedAt)||!Number.isSafeInteger(snapshot.now)||snapshot.now<snapshot.observedAt||snapshot.now-snapshot.observedAt>120000||!Array.isArray(snapshot.candidates)||!Array.isArray(snapshot.deployedShas)||!snapshot.deployedShas.every(sha)||!Array.isArray(snapshot.completedIds)||!snapshot.completedIds.every(x=>typeof x==="string"&&x.length>0)){
    result.globalBlock="unverified_or_stale_snapshot";return result;
  }
  const rows=snapshot.candidates,done=new Set(snapshot.completedIds),published=new Set([...snapshot.deployedShas,snapshot.liveSha]),seen=new Set(),ids=new Set();
  // IDs are unique. Input order is the authoritative release order, not user-editable priority text.
  if(rows.some(c=>!c||typeof c.id!=="string"||!c.id||ids.has(c.id)||(ids.add(c.id),false))){
    result.globalBlock="invalid_or_duplicate_id";return result;
  }
  for(const c of rows){
    let action, reason;
    if(c.hold===true||c.superseded===true){action="hold";reason="explicit_hold_or_superseded";}
    else if(!sha(c.head)||!sha(c.base)){action="inspect";reason="missing_exact_sha";}
    else if(published.has(c.head)||done.has(c.id)){action="skip";reason="already_deployed";}
    else if(seen.has(c.head)){action="skip";reason="duplicate_candidate_sha";}
    else if(c.verified!==true||!Array.isArray(c.dependencies)||!c.dependencies.every(d=>typeof d==="string"&&d.length>0)||typeof c.strictOrder!=="boolean"||typeof c.hold!=="boolean"||typeof c.superseded!=="boolean"||typeof c.draft!=="boolean"){action="inspect";reason="missing_verified_metadata";}
    else if(c.dependencies.some(d=>!done.has(d))){action="wait_dependency";reason="dependency_not_deployed";}
    else if(c.conflict===true){action="isolate";reason="integration_conflict";}
    else if(c.base!==snapshot.liveSha){action="reintegrate";reason="live_sha_changed";}
    else if(c.handoffVerified!==true||c.draft===true){action="wait_handoff";reason="development_not_ready";}
    else {
      const entries=Array.isArray(c.checks)?c.checks:[];
      const evidence=checks.map(name=>entries.filter(e=>e&&e.name===name&&e.sha===c.head&&e.verified===true));
      if(evidence.some(e=>e.length>1)){action="inspect";reason="ambiguous_ci_evidence";}
      else if(evidence.some(e=>e[0]?.conclusion==="failure"||e[0]?.conclusion==="cancelled"||e[0]?.conclusion==="timed_out")){action="isolate";reason="exact_sha_ci_failed";}
      else if(!evidence.every(e=>e.length===1&&e[0].conclusion==="success")||c.gate?.sha!==c.head||c.gate?.verified!==true||c.gate?.conclusion!=="success"){action="wait_ci";reason="exact_sha_ci_or_gate_missing";}
      else if(c.risk!=="low"||c.scopeVerified!==true){action="manual_review";reason="scope_requires_owner_review";}
      else if(c.approvedJob?.sha===c.head&&c.approvedJob?.base===snapshot.liveSha&&c.approvedJob?.verified===true&&c.approvedJob?.status==="queued"){action="observe_approved_job";reason="existing_signed_job_only";}
      else {action="request_authorization";reason="eligible_for_existing_authorization_path";}
    }
    if(sha(c.head)&&!["hold","inspect","wait_dependency","isolate","reintegrate","wait_handoff","wait_ci"].includes(action))seen.add(c.head);
    result.items.push({id:c.id,head:sha(c.head)?c.head:null,action,reason,strictOrder:c.strictOrder===true});
  }
  if(snapshot.activeJobs>0){result.globalBlock="active_release_job";return result;}
  for(const item of result.items){
    if(item.action==="skip")continue;
    if(["request_authorization","observe_approved_job"].includes(item.action)){result.next=item;break;}
    if(item.strictOrder){result.globalBlock="explicit_order_blocked";break;}
  }
  return result;
}

export function selfTest(){
 const a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),d="d".repeat(40);
 const candidate=(id,head=b,changes={})=>({id,head,base:a,verified:true,hold:false,superseded:false,draft:false,strictOrder:false,dependencies:[],handoffVerified:true,risk:"low",scopeVerified:true,checks:["authorization-privacy","school-data","games-challenge","ai-mcp-publication","browser-ui","clean-release"].map(name=>({name,sha:head,verified:true,conclusion:"success"})),gate:{sha:head,verified:true,conclusion:"success"},...changes});
 const snap=(candidates,changes={})=>({verified:true,liveSha:a,activeJobs:0,observedAt:1000,now:1001,deployedShas:[],completedIds:[],candidates,...changes});
 let count=0;function eq(actual,expected,label){if(actual!==expected)throw Error(label+": "+JSON.stringify(actual)+" != "+JSON.stringify(expected));count++;}
 eq(planRelease(snap([candidate("1")])).next?.action,"request_authorization","normal never publishes");
 eq(planRelease(snap([candidate("1")],{activeJobs:1})).next,null,"active job");
 eq(planRelease(snap([candidate("1")],{now:122000})).globalBlock,"unverified_or_stale_snapshot","stale observation");
 eq(planRelease(snap([candidate("1")],{verified:false})).next,null,"unverified");
 eq(planRelease(snap([candidate("1",b,{base:d}),candidate("2",c)])).items[0].action,"reintegrate","stale candidate");
 eq(planRelease(snap([candidate("1",b,{base:d}),candidate("2",c)])).next?.id,"2","unrelated ready can progress");
 eq(planRelease(snap([candidate("1",b,{base:d,strictOrder:true}),candidate("2",c)])).next,null,"strict order");
 eq(planRelease(snap([candidate("1",b,{hold:true}),candidate("2",c)])).next?.id,"2","hold isolated");
 eq(planRelease(snap([candidate("1",b,{dependencies:["0"]})])).items[0].action,"wait_dependency","dependency");
 eq(planRelease(snap([candidate("1",b,{dependencies:["0"]})],{completedIds:["0"]})).next?.id,"1","deployed dependency");
 eq(planRelease(snap([candidate("1",b,{conflict:true})])).items[0].action,"isolate","conflict");
 eq(planRelease(snap([candidate("1",b,{draft:true})])).items[0].action,"wait_handoff","draft");
 eq(planRelease(snap([candidate("1",b,{handoffVerified:false})])).items[0].action,"wait_handoff","handoff");
 eq(planRelease(snap([candidate("1",b,{checks:[]})])).items[0].action,"wait_ci","missing CI");
 let fail=candidate("1");fail.checks[0].conclusion="failure";
 eq(planRelease(snap([fail,candidate("2",c)])).next?.id,"2","failed CI isolated");
 let wrong=candidate("1");wrong.checks[0].sha=d;
 eq(planRelease(snap([wrong])).items[0].action,"wait_ci","wrong SHA CI");
 let dup=candidate("1");dup.checks.push({...dup.checks[0]});
 eq(planRelease(snap([dup])).items[0].action,"inspect","duplicate evidence");
 eq(planRelease(snap([candidate("1",b,{gate:{sha:d,verified:true,conclusion:"success"}})])).items[0].action,"wait_ci","wrong gate SHA");
 eq(planRelease(snap([candidate("1",b,{risk:"high"})])).items[0].action,"manual_review","high risk");
 eq(planRelease(snap([candidate("1",b,{scopeVerified:false})])).items[0].action,"manual_review","unverified scope");
 eq(planRelease(snap([candidate("1",b,{approvedJob:{sha:b,base:a,verified:true,status:"queued"}})])).next?.action,"observe_approved_job","existing signed job");
 eq(planRelease(snap([candidate("1",b,{approvedJob:{sha:d,base:a,verified:true,status:"queued"}})])).next?.action,"request_authorization","wrong job SHA");
 eq(planRelease(snap([candidate("1",b),candidate("2",b)])).items[1].reason,"duplicate_candidate_sha","duplicate candidate");
 eq(planRelease(snap([candidate("1",b)],{deployedShas:[b]})).items[0].reason,"already_deployed","already deployed");
 eq(planRelease(snap([candidate("1",b),candidate("1",c)])).globalBlock,"invalid_or_duplicate_id","duplicate id");
 eq(planRelease(snap([candidate("1",b,{hold:undefined})])).items[0].action,"inspect","unknown hold");
 eq(planRelease(snap([candidate("1",b,{strictOrder:undefined})])).items[0].action,"inspect","unknown order");
 return count;
}
