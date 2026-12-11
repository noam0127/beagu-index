/* 최초 명시적 위임 및 철회만 담당. 배포 요청/토큰을 외부에 노출하지 않는다. */
(() => {
 "use strict";
 const status=document.getElementById("delegationStatus"),grant=document.getElementById("delegationGrant"),revoke=document.getElementById("delegationRevoke");
 const auth=supabaseClient.auth,api=SUPABASE_URL+"/functions/v1/beagu-release-manager-v1";
 async function request(action,payload={}){
  const {data,error}=await auth.getSession();
  if(error||!data?.session?.access_token)throw Error("관리자 로그인 및 2단계 인증이 필요합니다.");
  const r=await fetch(api,{method:"POST",cache:"no-store",headers:{"Authorization":"Bearer "+data.session.access_token,"apikey":SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},body:JSON.stringify({action,...payload})});
  const value=await r.json().catch(()=>({})); if(!r.ok)throw Error(value.error==="delegation_disabled"?"위임 기능이 아직 운영 승인되지 않았습니다.":"요청이 거부되었습니다. 관리자 인증 및 운영 연결을 확인하세요.");
  return value;
 }
 async function refresh(){
  grant.disabled=true;revoke.disabled=true;
  try{const result=await request("delegation_status");status.textContent=result.active?"위임 활성 · 만료 "+new Date(result.expiresAt).toLocaleString("ko-KR"):"현재 활성 위임 없음";grant.disabled=result.enabled!==true;revoke.disabled=result.active!==true;}catch(e){status.textContent=e.message;}
 }
 async function command(action){
  const yes=window.confirm(action==="delegation_grant"?"배구지수 운영 배포 요청 권한을 지정 GitHub 연결 앱에 최대 7일 위임하시겠습니까?":"새로운 위임 배포 승인을 차단하시겠습니까?");
  if(!yes)return;
  grant.disabled=true;revoke.disabled=true;
  try{await request(action,{confirmed:true});await refresh();}catch(e){status.textContent=e.message;}
 }
 grant.addEventListener("click",()=>void command("delegation_grant"));revoke.addEventListener("click",()=>void command("delegation_revoke"));void refresh();
})();