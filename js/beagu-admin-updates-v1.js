/* Admin release center: all decisions authorized by AAL2-protected server.
 * The browser never receives GitHub credentials and never considers a queued job deployed.
 */
(() => {
 "use strict";
 if (typeof supabaseClient === 'undefined' || !supabaseClient?.auth || typeof SUPABASE_URL !== 'string' || typeof SUPABASE_PUBLISHABLE_KEY !== 'string') return;
 const bootNotice = document.getElementById("releaseStatus");
 if (bootNotice?.dataset?.authStarted) return;
 if (bootNotice?.dataset) bootNotice.dataset.authStarted = "1";
 const el=id=>document.getElementById(id);
 const auth=supabaseClient.auth;
 const api=SUPABASE_URL+"/functions/v1/beagu-release-manager-v1";
 const gate=SUPABASE_URL+"/functions/v1/beagu-admin-access";
 let busy=false,model=null,timer=null,cachedHead=null,cachedProposal=null,readyKey=null,lastKey=null,refreshSeq=0,liveSeq=0,liveSHA=null,liveVersion=null,liveCheckedAt=0,lastDispatch=null,lastDispatchJobId=null,wakeAt=0,refreshInFlight=false,refreshRequested=false;
 const SHA=/^[0-9a-f]{40}$/;
 function parseQuickSha(value){
  const input=String(value||"").trim();
  if(SHA.test(input))return input;
  try{const url=new URL(input);if(url.origin!=="https://baeguindex.com"||url.pathname!=="/admin-updates.html"||url.search||url.username||url.password)return "";const params=new URLSearchParams(url.hash.slice(1));const sha=params.get("candidate");return [...params].length===1&&SHA.test(sha||"")?sha:"";}catch{return "";}
 }
 const draftFields=["releaseCandidateSha","releaseVersionInput","releaseSummaryInput"];
 // Public GitHub metadata only. No admin token is sent to GitHub.
 const githubRepo="noam0127/beagu-index",githubBase="https://api.github.com/repos/"+githubRepo;
 const expectedCI=new Set(["Site release manager checks","Telemetry v2 gateway validation","AI open court isolated validation","Combined school views isolated validation","Lv2 opt-in SMS contact collection","v1.13.00 public AI search candidate","Admin page performance regression","School likes isolated validation","Lv2 2026 horizontal bar validation","Lv1 Lv2 participation-code validation","Search and comparison UI unity","Post-it validation","Manual master isolated validation","Challenge Lv2 account entry regression","School-first landing offline browser validation","Referral stage1 safety checks","School facilities v1.11.26 isolated validation","Arcade games & Top 10 smoke test","School view selection recording","2026 Private Review Admin","Direct Pages controller code-only validation","Clean release code-only validation","Unified Lv1/Lv2 participation code validation","School loading performance and RLS regression"]);
 let quickCandidate=null,quickChecking=false,quickGeneration=0,quickLinkUsed=false;
 async function githubRead(url){
  const response=await fetch(url,{credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(15000),headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("GitHub 공개 조회 실패 ("+response.status+"). 잠시 후 다시 확인하세요.");
  return response.json();
 }
 const expectedConsolidatedCI=new Map([[".github/workflows/clean-release-validation.yml","Clean release code-only validation"],[".github/workflows/v121-authorization-privacy.yml","v1.21 authorization-privacy validation"],[".github/workflows/v121-school-data.yml","v1.21 school-data validation"],[".github/workflows/v121-browser-ui.yml","v1.21 browser-ui validation"],[".github/workflows/v121-ai-mcp-publication.yml","v1.21 ai-mcp-publication validation"],[".github/workflows/v121-games-challenge.yml","v1.21 games-challenge validation"]]);
 function usesConsolidatedCI(version){const [major,minor]=String(version||"").replace(/^v/,"").split(".").map(Number);return major>1||major===1&&minor>=21;}
 function checkedConsolidatedRuns(result,sha){
  if(!Array.isArray(result?.workflow_runs)||!Number.isSafeInteger(result.total_count)||result.total_count!==result.workflow_runs.length)throw Error("전체 CI를 확인할 수 없습니다.");
  const latest=new Map();
  for(const r of result.workflow_runs){
   if(r.head_sha!==sha||r.head_repository?.full_name!==githubRepo||r.event!=="pull_request")continue;
   if(expectedConsolidatedCI.get(r.path)!==r.name||!Number.isSafeInteger(r.id)||r.id<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0)throw Error("CI 경로 또는 실행 증거가 일치하지 않습니다.");
   const prior=latest.get(r.path);if(!prior||r.id>prior.id||r.id===prior.id&&r.run_attempt>prior.run_attempt)latest.set(r.path,r);
  }
  if(latest.size!==expectedConsolidatedCI.size||[...latest.values()].some(r=>r.status!=="completed"||r.conclusion!=="success"))throw Error("통합 CI 6개 전체 성공 후에만 적용할 수 있습니다.");
  return latest.size;
 }
 function checkedRuns(result,sha,version){
  if(usesConsolidatedCI(version))return checkedConsolidatedRuns(result,sha);
  if(!Array.isArray(result?.workflow_runs)||result.total_count>result.workflow_runs.length)throw Error("전체 CI를 확인할 수 없습니다.");
  const latest=new Map();
  for(const run of result.workflow_runs){
   if(run.head_sha!==sha||run.head_repository?.full_name!==githubRepo||run.event!=="pull_request")continue;
   const key=run.name;
   if(typeof key!=="string"||!key)continue;
   const prior=latest.get(key);
   if(!prior||Number(run.id)>Number(prior.id)||(Number(run.id)===Number(prior.id)&&Number(run.run_attempt)>Number(prior.run_attempt)))latest.set(key,run);
  }
  if([...expectedCI].some(name=>!latest.has(name))||[...latest.values()].some(r=>r.status!=="completed"||r.conclusion!=="success"))throw Error("전체 CI가 성공한 후보만 간편 적용할 수 있습니다.");
  const official=latest.get("Clean release code-only validation");
  if(official?.path!==".github/workflows/clean-release-validation.yml")throw Error("공식 종합 CI를 확인할 수 없습니다.");
  return latest.size;
 }
 async function readQuickCandidate(sha,base){
  if(!SHA.test(sha)||!SHA.test(base)||sha===base)throw Error("현재 운영 버전과 다른 40자리 SHA를 입력하세요.");
  const [manifest,runs,comparison]=await Promise.all([
   githubRead("https://raw.githubusercontent.com/"+githubRepo+"/"+sha+"/release-candidate.json"),
   githubRead(githubBase+"/actions/runs?event=pull_request&head_sha="+sha+"&per_page=100"),
   githubRead(githubBase+"/compare/"+base+"..."+sha)
  ]);
  if(comparison.status!=="ahead"||comparison.merge_base_commit?.sha!==base||!Array.isArray(comparison.files)||!comparison.files.length||comparison.files.length>=300)throw Error("현재 운영 버전을 포함하는 독립 후보가 아닙니다.");
  const version=manifest?.version,summary=manifest?.summary;
  if(typeof version!=="string"||!/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(version)||typeof summary!=="string"||summary.length<3||summary.length>500)throw Error("후보의 버전 또는 설명을 확인할 수 없습니다.");
  const count=checkedRuns(runs,sha,version);
  return {sha,base,version,summary,count};
 }
 function liveIsCurrent(base){return SHA.test(base||"")&&liveSHA===base&&Date.now()-liveCheckedAt<=45000;}
 function quickPaint(){
  const c=quickCandidate,s=model?.state;
  el("releaseQuickPreview").hidden=!c;
  if(c){write("releaseQuickVersion",c.version+" · "+short(c.sha));write("releaseQuickSummary",c.summary);write("releaseQuickProof","전체 CI "+c.count+"/"+c.count+" 성공 · 운영 기준 "+short(c.base));}
  el("releaseQuickApply").disabled=busy||quickChecking||!c||!s||c.base!==s.production_sha||!liveIsCurrent(c.base)||!!model?.job||model?.direct_release_v1!==true;
  el("releaseQuickCheck").disabled=busy||quickChecking||!s?.production_sha;
  el("releaseQuickDiscover").disabled=busy||quickChecking||!s?.production_sha;
 }
 async function previewQuick(sha){
  if(busy||quickChecking||!model?.state?.production_sha)return;
  sha=parseQuickSha(sha);
  if(!sha){quickCandidate=null;quickPaint();write("releaseQuickStatus","40자리 SHA 또는 배구지수 공식 간편 업데이트 링크를 입력하세요.");return;}
  const generation=++quickGeneration,base=model.state.production_sha;
  quickChecking=true;quickCandidate=null;quickPaint();write("releaseQuickStatus","후보 메타데이터와 전체 CI 확인 중");
  try{const candidate=await readQuickCandidate(sha,base);
   if(generation!==quickGeneration||model?.state?.production_sha!==base)return;
   quickCandidate=candidate;el("releaseQuickSha").value=sha;write("releaseQuickStatus","검증 완료 · 실제 웹 적용은 관리자 승인 후 실행됩니다.");
  }catch(e){if(generation===quickGeneration)write("releaseQuickStatus",e.message||"후보 확인 실패");}
  finally{quickChecking=false;quickPaint();}
 }
 async function discoverQuick(){
  if(busy||quickChecking||!model?.state?.production_sha)return;
  const generation=++quickGeneration,base=model.state.production_sha,choices=el("releaseQuickChoices");
  quickChecking=true;quickCandidate=null;quickPaint();choices.hidden=true;write("releaseQuickStatus","열린 개발 후보와 CI 확인 중");
  try{
   const [prs,official]=await Promise.all([
    githubRead(githubBase+"/pulls?state=open&sort=updated&direction=desc&per_page=30"),
    githubRead(githubBase+"/actions/workflows/clean-release-validation.yml/runs?event=pull_request&status=success&per_page=30")
   ]);
   if(!Array.isArray(prs)||!Array.isArray(official.workflow_runs))throw Error("후보 목록을 확인할 수 없습니다.");
   const passed=new Set(official.workflow_runs.filter(r=>r.conclusion==="success"&&r.status==="completed").map(r=>r.head_sha));
   const heads=[...new Set(prs.filter(p=>p.head?.repo?.full_name===githubRepo&&SHA.test(p.head.sha)&&passed.has(p.head.sha)&&p.head.sha!==base).map(p=>p.head.sha))].slice(0,5);
   const candidates=(await Promise.allSettled(heads.map(sha=>readQuickCandidate(sha,base)))).filter(r=>r.status==="fulfilled").map(r=>r.value);
   if(generation!==quickGeneration||model?.state?.production_sha!==base)return;
   choices.replaceChildren();const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="검증 후보를 선택하세요";choices.append(placeholder);
   for(const c of candidates){const o=document.createElement("option");o.value=c.sha;o.textContent=c.version+" · "+short(c.sha);choices.append(o);}
   choices.hidden=candidates.length===0;write("releaseQuickStatus",candidates.length?candidates.length+"개 검증 후보 확인 · 원하는 버전을 선택하세요.":"최근 후보에서 검증 완료 버전을 찾지 못했습니다. 정확한 SHA로 확인하세요.");
  }catch(e){if(generation===quickGeneration)write("releaseQuickStatus",e.message||"후보 목록 조회 실패");}
  finally{quickChecking=false;quickPaint();}
 }
 async function applyQuick(){
  const c=quickCandidate,s=model?.state;
  if(busy||el("releaseQuickApply").disabled||!c||!s||!liveIsCurrent(c.base)){quickPaint();return;}
  const snapshot={...s};
  if(!window.confirm(c.version+" ("+short(c.sha)+")을 등록하고 실제 웹에 적용하시겠습니까? 기존 후보가 있다면 교체됩니다.\\n"+c.summary))return;
  busy=true;++refreshSeq;quickPaint();if(model)render(model);
  try{
   let result;
   if(model?.quick_apply_v1===true){
    result=await request("prod_quick_apply",{candidate_sha:c.sha,version:c.version,summary:c.summary,expected_production_sha:c.base,expected_draft_sha:snapshot.draft_sha??null,confirmed_direct:true});
   }else{
    // Compatibility during an independently staged server rollout. Do not retry a failed write on the old route.
    const old=snapshot.draft_sha;
    const registered=await request("register_direct",{version:c.version,candidate_sha:c.sha,...(old&&old!==c.sha&&old!==c.base?{replace_draft_sha:old}:{})});
    if(registered.draft_sha!==c.sha||registered.version!==c.version||registered.summary!==c.summary)throw Error("서버 등록 정보 불일치 · 실제 웹 적용 중단");
    result=await request("prod_direct_apply",{candidate_sha:c.sha,expected_production_sha:c.base,confirmed_direct:true});
   }
   lastDispatch=result.dispatch||null;lastDispatchJobId=result.job_id||null;quickCandidate=null;draftEditing=false;
   message("배포 승인 등록 완료 · "+dispatchMessage(lastDispatch));
  }catch(e){message((e.message||"간편 적용 실패")+" · 등록된 후보는 유지될 수 있습니다. 상태 확인 후 다시 승인하세요.",true);}
  finally{busy=false;await refresh(false);quickPaint();}
 }

 let draftEditing=false;
 function syncDraftForm(state){
  if(!draftEditing){
   el("releaseCandidateSha").value=state.draft_sha&&state.draft_sha!==state.production_sha?state.draft_sha:"";
   el("releaseVersionInput").value=state.draft_version||"";
   el("releaseSummaryInput").value=state.draft_summary||"";
  }
  for(const id of draftFields)el(id).disabled=busy;
  el("releaseDraftReset").disabled=busy||!draftEditing;
  el("releaseDraftEditing").hidden=!draftEditing;
 }
 function markDraftEditing(){if(busy)return;draftEditing=true;if(model)render(model);}
 function resetDraftForm(){if(busy||!model)return;draftEditing=false;render(model);message("서버에 등록된 후보를 다시 불러왔습니다.");}
 const seconds=(a,b)=>{const x=Date.parse(a),y=b?Date.parse(b):Date.now();return Number.isFinite(x)&&Number.isFinite(y)?Math.max(0,Math.floor((y-x)/1000)):null;};
 const elapsed=n=>n===null?'—':Math.floor(n/60)+'분 '+n%60+'초';
 const date=value=>{if(!value)return "—";const d=new Date(value);
   return Number.isFinite(d.getTime())?d.toLocaleString("ko-KR"):"—";};
 const short=value=>value?String(value).slice(0,8):"—";
 function message(text,isError=false){
  const p=el("releaseStatus");p.textContent=text;
  p.classList.toggle("release-status-error",isError);
 }
 function denied(text){
  if(timer)clearInterval(timer);
  timer=null;refreshRequested=false;
  ++refreshSeq;++liveSeq;model=null;readyKey=null;liveSHA=null;draftEditing=false;for(const id of draftFields)el(id).value="";el("releaseLogin").hidden=false;el("releaseDashboard").hidden=true;
  quickCandidate=null;++quickGeneration;quickPaint();message(text,true);
 }
 async function session() {
  let timer;
  try {
   const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error("세션 확인 지연")),12000);
   });
   // Race only the SDK read. An expired read cannot start or repeat a signed command.
   return await Promise.race([auth.getSession(),timeout]);
  } catch {
   throw Error("관리자 세션을 확인하지 못했습니다. 다시 로그인하세요.");
  } finally {clearTimeout(timer);}
 }
 async function request(action,payload={},endpoint=api){
  const {data,error}=await session();
  if(error||!data?.session?.access_token)throw Error("관리자 세션이 만료되었습니다.");
  const response=await fetch(endpoint,{method:"POST",cache:"no-store",
   headers:{"Authorization":"Bearer "+data.session.access_token,
    "apikey":SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},
   body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(action==="verify"?12000:45000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok){
   const messages={
    release_in_progress:"다른 배포가 진행 중입니다. 완료 후 다시 시도하세요.",
    staging_is_stale:"현재 운영 웹보다 오래된 시험 버전으로는 배포할 수 없습니다.",
    no_changes_since_production:"현재 운영 버전과 비교해 변경된 파일이 없습니다. 최소 1개를 수정하세요.",
    release_bootstrap_pending:"배포 관리 시스템의 최초 배포가 아직 끝나지 않았습니다.",
    register_version_first:"먼저 새 업데이트의 버전과 변경 내용을 등록하세요.",
    direct_route_required:"직접 배포 관리자 화면을 새로고침하세요.",
    direct_ci_required:"이 커밋의 코드 검증이 아직 통과하지 않았습니다.",
    direct_candidate_stale:"현재 운영 버전을 포함하지 않는 후보입니다.",
    direct_version_mismatch:"입력한 버전과 후보 SHA의 버전이 다릅니다. 두 값을 확인하세요.",
    direct_confirmation_required:"배포 대상이 변경되었습니다. 새로고침하세요.",
    direct_draft_conflict:"등록 후보가 변경되었습니다. 새로고침하세요.",
    version_already_used:"같은 버전 이름으로 이미 다른 코드가 배포됐습니다.",
    stale_production_base:"운영 코드가 변경되었습니다. 이전 후보를 실행하지 않습니다.",
    staging_required:"시험 웹에 먼저 적용해 주세요.",
    already_on_staging:"이 버전은 이미 시험 웹에 적용되어 있습니다.",
    already_on_production:"이미 운영 웹에 적용된 버전입니다.",
    no_staging_rollback:"되돌릴 수 있는 이전 시험 버전이 없습니다.",
    no_production_rollback:"되돌릴 수 있는 이전 운영 버전이 없습니다.",
    admin_mfa_required:"관리자 2단계 인증이 필요합니다. 다시 로그인하세요.",
    github_unavailable:"GitHub 버전을 확인할 수 없습니다. 잠시 후 다시 시도하세요.",
    release_service_unavailable:"배포 서버가 응답하지 않습니다. 잠시 후 다시 확인하세요."
   };
   const error=Error(messages[result?.error]||"요청 실패 ("+(result?.error||response.status)+")");error.status=response.status;throw error;
  }
  if(!result||typeof result!=="object"||Array.isArray(result))throw Error("서버 응답이 비어 있거나 잘못되었습니다. 다시 요청하기 전에 배포 기록을 확인하세요.");
  return result;
 }
 function write(id,value){el(id).textContent=value;}
 function renderHistory(id,rows){
  const root=el(id);root.replaceChildren();
  if(!rows?.length){const p=document.createElement("p");p.className="subtle";
   p.textContent="아직 배포 기록이 없습니다.";root.append(p);return;}
  for(const entry of rows){
   const item=document.createElement("article");item.className="release-history-item";
   const title=document.createElement("strong");title.textContent=entry.version+" · "+
    (entry.action.includes("rollback")?"이전 버전으로 복원":
      entry.action==="bootstrap"?"최초 설치":"업데이트 적용");
   const when=document.createElement("div");when.className="subtle";when.textContent=date(entry.deployed_at);
   const desc=document.createElement("p");desc.textContent=entry.summary||"변경 내용 없음";
   const sha=document.createElement("code");sha.textContent=short(entry.from_sha)+" → "+short(entry.to_sha);
   item.append(title,when,desc,sha);root.append(item);
  }
 }
 function dispatchMessage(code){
  const labels={
   scheduled_only:"즉시 실행용 서버 인증 미설정 · 예약 실행 또는 GitHub 수동 실행",
   dispatch_rate_limited:"재실행 요청 간격 제한 · 기존 요청 유지",
   dispatch_auth_invalid:"GitHub 실행 인증 만료 또는 무효 · 서버 인증 확인",
   dispatch_permission_denied:"GitHub 실행 권한 부족 · 저장소 및 Actions 권한 확인",
   dispatch_github_rate_limited:"GitHub 요청 제한 · 기존 승인 작업 유지",
   dispatch_workflow_unavailable:"실행 워크플로 확인 필요 · 예약 실행 유지",
   dispatch_request_rejected:"GitHub 실행 요청 거부 · 워크플로 및 실행 대상 확인",
   dispatch_unavailable:"즉시 실행 요청 미확인 · 기존 승인 작업 유지",
   dispatched:"GitHub 즉시 실행 요청 전달 · 실제 시작 및 게시 확인 필요"
  };
  return Object.prototype.hasOwnProperty.call(labels,code)?labels[code]:"실행용 인증 설정 감지 · 실제 실행 권한 미확인";
 }
 function renderJob(data){
  const s=data.state||{},current=data.job,recent=data.recent_jobs||[],job=current||recent[0],now=Date.now();
  const waiting=job?.status==="queued",running=job?.status==="running",published=job?.status==="deployed",failed=job?.status==="failed";
  const verified=!!s.production_sha&&liveSHA===s.production_sha;
  const targetVerified=published&&job.to_sha===liveSHA&&verified;
  write("releaseWaitTime",job?elapsed(seconds(job.created_at,job.started_at||job.finished_at)): "—");
  write("releaseRunTime",job?.started_at?elapsed(seconds(job.started_at,job.finished_at)): "—");
  write("releaseLiveProof",verified?"일치 · "+short(liveSHA):liveSHA?"불일치 · "+short(liveSHA):"확인 불가");
  const stages={approved:!!job,running:!!job?.started_at,deployed:published,verified:targetVerified};
  for(const node of el("releaseJobProgress").querySelectorAll("[data-phase]"))node.dataset.done=String(!!stages[node.dataset.phase]);
  const dispatch=data.dispatch_configured===true;
   const dispatchResult=job?.id===lastDispatchJobId?lastDispatch:null;
   write("releaseDispatchStatus",!dispatch?dispatchMessage("scheduled_only"):running?"승인된 작업 실행 중":published?(targetVerified?"게시 완료 · 실제 웹 일치 확인됨":"게시 완료 · 실제 웹 일치 확인 필요"):failed?"작업 실패 · 운영 상태 확인":dispatchMessage(dispatchResult));
  const eligible=waiting&&["prod_apply","prod_rollback"].includes(job.action)&&job.from_sha===s.production_sha;
  el("releaseWake").hidden=!eligible;el("releaseWake").disabled=busy||!eligible||!dispatch||now-wakeAt<60000;
   el("releaseWake").title=dispatch?"기존 승인 작업만 재실행 요청":"서버 실행 인증 설정이 필요합니다";
  el("releaseManualDispatch").hidden=!eligible;
  const reason=job?.error_code||"";
  write("releaseJobWarning",failed?"최근 작업 실패: "+reason+" · 다시 적용하기 전에 운영 코드 확인":waiting&&seconds(job.created_at)>=60?"승인 완료 · GitHub 실행 대기 중":running&&seconds(job.started_at)>=840?"실행 지연 · 중복 배포를 시작하지 마세요.":liveSHA&&liveSHA!==s.production_sha&&!current?"서버 기록과 실제 웹 코드가 다릅니다. 캐시 전파 또는 기록 오류 확인 필요":"");
  const list=el("releaseRecentJobs");list.replaceChildren();for(const j of recent){const item=document.createElement("article");item.className="release-history-item";const strong=document.createElement("strong");strong.textContent=j.version+" · "+({queued:"대기",running:"실행",deployed:"게시 완료",failed:"실패"}[j.status]||j.status);const p=document.createElement("p");p.textContent=short(j.from_sha)+" → "+short(j.to_sha)+" · "+date(j.created_at)+(j.error_code?" · "+j.error_code:"");item.append(strong,p);list.append(item);}
 }
 async function verifyLive(){
  const seq=++liveSeq;try{const res=await fetch("/release-info.json?check="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(7000)});if(!res.ok)throw Error();const meta=await res.json();if(seq!==liveSeq||!model)return;if(meta.environment!=="production"||!SHA.test(meta.commit))throw Error();liveSHA=meta.commit;liveVersion=meta.version;liveCheckedAt=Date.now();}catch{if(seq!==liveSeq)return;liveSHA=null;liveVersion=null;}if(model)render(model);
 }
 function render(data){
  model=data;
  const s=data.state||{},job=data.job,prodHist=data.production_history||[];
  if(data.head_sha)cachedHead=data.head_sha;
  if(data.suggested_draft)cachedProposal=data.suggested_draft;
  if(cachedProposal?.sha===s.production_sha)cachedProposal=null;

  write("releaseProdVersion",s.production_sha?(s.production_version||"버전 미입력"):"최초 배포 준비 중");

  write("releaseProdSha",s.production_sha?"코드 "+short(s.production_sha):"초기 배포 후 표시됩니다");
  write("releaseHead",cachedHead?"GitHub 최신 코드: "+short(cachedHead):"새로고침하면 GitHub 최신 코드를 확인합니다.");
  const key=String(s.production_sha||"")+":"+String(s.draft_sha||"");
  if(key!==lastKey){readyKey=null;lastKey=key;}
  if(data.direct_candidate_ready===true)readyKey=key;
  else if(data.direct_candidate_ready===false)readyKey=null;
  const candidate=data.direct_release_v1===true&&s.draft_sha?{sha:s.draft_sha,version:s.draft_version}:null;
  const ready=!!candidate&&readyKey===key;
  write("releaseDraftInfo",candidate?
    (ready?"검증 완료 · ":"검증 미확인 · ")+candidate.version+" · "+short(candidate.sha)+(ready?" · 실제 웹 적용 가능":" · 직접 적용 전 검증 필요"):
    s.draft_sha?"등록된 업데이트: "+s.draft_version+" ("+short(s.draft_sha)+")":"새 버전을 등록하세요.");
  syncDraftForm(s);
  const active=!!job;
  const mismatch=!liveIsCurrent(s.production_sha);
  write("releaseQueueText",active?
    ((job.status==="running"?"배포 중":"배포 대기")+" · "+job.version+
     " · "+(job.target==="staging"?"시험 웹":"실제 웹")+
     " · 요청 시각 "+date(job.created_at)):
    "현재 진행 중인 배포가 없습니다.");


  el("releaseProdApply").disabled=busy||draftEditing||active||mismatch||data.direct_release_v1!==true||!ready||!s.draft_sha||s.draft_sha===s.production_sha;
  const lastCodeRelease=prodHist.find(h=>h.action!=="data_refresh");
  el("releaseProdRollback").disabled=busy||draftEditing||active||mismatch||!lastCodeRelease||!lastCodeRelease.from_sha||lastCodeRelease.from_sha===s.production_sha;
  el("releaseRegister").disabled=busy||active||data.direct_release_v1!==true||!s.production_sha;
  el("releaseRefresh").disabled=busy;

  renderHistory("releaseProdHistory",prodHist);
  renderJob(data);quickPaint();
 }
 async function refresh(quiet=false){
  if(busy)return;
  if(refreshInFlight){if(!quiet)refreshRequested=true;return;}
  refreshInFlight=true;
  const seq=++refreshSeq;
  try{
   const data=await request("status",{check_latest:!quiet});
   if(seq!==refreshSeq||busy)return;
   if(!SHA.test(data.state?.production_sha||""))throw Error("운영 상태를 확인할 수 없습니다.");
   el("releaseDashboard").hidden=false;el("releaseLogin").hidden=true;
   render(data);
   if(!quiet||!liveSHA||liveSHA!==data.state?.production_sha||Date.now()-liveCheckedAt>45000)void verifyLive();
   if(!quiet)message("업데이트 관리 연결 완료 · 서버 확인 상태");
   if(!quickLinkUsed){quickLinkUsed=true;const sha=new URLSearchParams(location.hash.slice(1)).get("candidate")||"";if(SHA.test(sha))void previewQuick(sha);}
  }catch(err){
   if(seq!==refreshSeq)return;
   if(err.status===401||err.status===403){denied("관리자 인증 필요: "+err.message);return;}
   if(el("releaseDashboard").hidden){denied("배포 상태 조회 실패: "+err.message);return;}
   readyKey=null;liveSHA=null;liveVersion=null;liveCheckedAt=0;++liveSeq;quickCandidate=null;++quickGeneration;if(model)render({...model,direct_candidate_ready:false});
   if(!quiet)message("배포 상태 조회 실패: "+(err.message||String(err)),true);
  }finally{refreshInFlight=false;if(refreshRequested&&!busy){refreshRequested=false;void refresh(false);}}
 }
 async function command(action){
  if(busy)return;
  if(action==="stage_apply"||action==="stage_rollback")return;
  if(action==="prod_apply"&&(el("releaseProdApply").disabled||!model?.state?.draft_sha))return;
  if(action==="prod_rollback"&&el("releaseProdRollback").disabled)return;
  const snapshot=model?.state?{...model.state}:null,rollback=model?.production_history?.find(h=>h.action!=="data_refresh")?.from_sha;
  if(!snapshot||!liveIsCurrent(snapshot.production_sha)){if(model)render(model);return;}
  const wording={
   stage_apply:"등록된 버전을 시험 웹에 적용하시겠습니까?",
   stage_rollback:"시험 웹을 바로 이전 버전으로 되돌리시겠습니까?",
   prod_apply:"등록된 독립 버전 "+String(model?.state?.draft_version||"")+" ("+short(model?.state?.draft_sha)+")을 실제 웹에 적용하시겠습니까?",
   prod_rollback:"실제 웹 "+short(snapshot.production_sha)+" → "+short(rollback)+" 복원하시겠습니까? 모든 방문자에게 적용됩니다."
  };
  if(!window.confirm(wording[action]))return;
  busy=true;++refreshSeq;if(model)render(model);
  try{
   if(action==="prod_apply"&&model?.direct_release_v1!==true)throw Error("직접 적용 서버가 아직 활성화되지 않았습니다.");
   const result=action==="prod_apply"?await request("prod_direct_apply",{candidate_sha:snapshot.draft_sha,expected_production_sha:snapshot.production_sha,confirmed_direct:true}):await request(action,{expected_production_sha:snapshot.production_sha,expected_rollback_sha:rollback,confirmed_direct:true});
   lastDispatch=result.dispatch||null;lastDispatchJobId=result.job_id||null;
   message("배포 승인 등록 완료 ("+result.job_id.slice(0,8)+"). "+dispatchMessage(lastDispatch));
  }catch(err){message(err.message,true)}
  finally{busy=false;await refresh(true);}
 }
 async function register(event){
  event.preventDefault();if(busy)return;
  const version=el("releaseVersionInput").value.trim();
  const summary=el("releaseSummaryInput").value.trim();
  const candidate_sha=el("releaseCandidateSha").value.trim();
  if(!version||summary.length<3||!SHA.test(candidate_sha)||model?.direct_release_v1!==true){message("버전, 40자리 SHA, 변경 내용을 확인하세요.",true);return;}
  const old=model?.state?.draft_sha;
  const replace=old&&old!==candidate_sha&&old!==model?.state?.production_sha;
  if(replace&&!window.confirm("기존 등록 후보 "+short(old)+"를 이번 독립 후보로 교체하시겠습니까? GitHub 기록은 유지됩니다."))return;
  busy=true;++refreshSeq;if(model)render(model);el("releaseRegister").disabled=true;
  message("GitHub 최신 코드에서 변경된 파일을 확인하는 중입니다.");
  try{
   const result=await request("register_direct",{version,candidate_sha,...(replace?{replace_draft_sha:old}:{})});
   draftEditing=false;
   // Keep the server-authoritative values visible even before the next status response.
   if(model?.state){model={...model,state:{...model.state,draft_sha:result.draft_sha,draft_version:result.version,draft_summary:result.summary},direct_candidate_ready:false};render(model);}
   const list=el("releaseChangedFiles");list.replaceChildren();
   for(const name of result.changed_files||[]){
    const item=document.createElement("li");item.textContent=name;list.append(item);
   }
   el("releaseFileSummary").hidden=false;
   message("업데이트 등록 완료 · "+result.changed_count+"개 변경 파일 확인. 등록 후보를 확인한 후 '실제 웹 적용'을 누르세요.");
  }catch(err){message(err.message,true)}
  finally{busy=false;await refresh(false);}
 }
 el("releaseQuickSha").addEventListener("input",()=>{quickCandidate=null;++quickGeneration;quickPaint();});
 el("releaseQuickCheck").addEventListener("click",()=>void previewQuick(el("releaseQuickSha").value.trim()));
 el("releaseQuickDiscover").addEventListener("click",()=>void discoverQuick());
 el("releaseQuickChoices").addEventListener("change",()=>{const sha=el("releaseQuickChoices").value;if(SHA.test(sha))void previewQuick(sha);});
 el("releaseQuickApply").addEventListener("click",()=>void applyQuick());
 for(const id of draftFields){el(id).addEventListener("input",markDraftEditing);el(id).addEventListener("change",markDraftEditing);}
 el("releaseDraftReset").addEventListener("click",resetDraftForm);
 el("releaseDraftForm").addEventListener("submit",register);
 for(const [id,action] of [
  
  ["releaseProdApply","prod_apply"],["releaseProdRollback","prod_rollback"]])
    el(id).addEventListener("click",()=>void command(action));
 el("releaseRefresh").addEventListener("click",()=>void refresh(false));
 el("releaseWake").addEventListener("click",async()=>{const j=model?.job;if(busy||el("releaseWake").disabled||!j||j.status!=="queued")return;busy=true;++refreshSeq;wakeAt=Date.now();render(model);try{const r=await request("wake_approved_job",{job_id:j.id,candidate_sha:j.to_sha});lastDispatch=r.dispatch;lastDispatchJobId=r.job_id||j.id;message(dispatchMessage(r.dispatch),r.dispatch!=="dispatched");}catch(e){message(e.message,true)}finally{busy=false;await refresh(true)}});
 (async()=>{
  try{
   const proof=await request("verify",{},gate);
   if(proof.permitted!==true||proof.mfa_verified!==true||proof.role!=="owner")
    throw Error("최고 관리자 권한과 2단계 인증이 필요합니다.");
   await refresh();
   if(el("releaseDashboard").hidden)return;
   timer=setInterval(()=>{if(!document.hidden&&!busy)void refresh(true)},10000);
  }catch(err){denied("관리자 인증 필요: "+err.message);}
 })();
 window.addEventListener("pagehide",()=>{++refreshSeq;++liveSeq;if(timer)clearInterval(timer)});
 window.addEventListener("pageshow",event=>{if(event.persisted&&!el("releaseDashboard").hidden){void refresh(false);if(timer)clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&!busy)void refresh(true)},10000);}});
})();
