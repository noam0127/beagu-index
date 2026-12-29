/* v2.02.33d — 2026년 학교알리미 공시 교감 수 2명 이상 초등학교 지도.
 * Lv.1 이상 회원 전용. 서버 게이트: beagu-level-api action 'vice_principals_2026'
 * (검증된 세션 access_level>=1 에게만 {schools:{schoolId:교감수}} 를 돌려준다. 비회원·Lv.0은 401/403).
 * 데이터는 메모리에만 둔다(저장소·캐시 저장 없음). 로그아웃·등급 하락·pagehide·숨김 때 비운다.
 * 출처: public.beagu_2026_official_school_profiles (2026 · closed/suspended N · 교원 수 검증 MATCHED)의 교감 수. */
(function(root){
'use strict';
if(!root||!root.document)return;
const LEVEL_KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
let state={token:'',schools:null,loading:null,loadingToken:''};
const tokenOf=()=>{try{const a=root.localStorage.getItem(LEVEL_KEY)||'';if(/^[a-f0-9]{64}$/.test(a))return a;const b=root.localStorage.getItem(MEMBER_KEY)||'';return /^[a-f0-9]{64}$/.test(b)?b:'';}catch{return'';}};
const endpoint=()=>{const u=(typeof SUPABASE_URL==='string'&&SUPABASE_URL)||(typeof root.SUPABASE_URL==='string'&&root.SUPABASE_URL)||'https://snvzwrexuqavnfvzgxqj.supabase.co';return u+'/functions/v1/beagu-level-api';};
function emit(loaded){try{root.dispatchEvent(new CustomEvent('beagu:vice-principals',{detail:{loaded:!!loaded}}));}catch(_){}}
function clear(){
 state={token:'',schools:null,loading:null,loadingToken:''};
 emit(false);
}
function isLoaded(){return !!state.schools&&state.token===tokenOf();}
function get(id){
 const key=String(id||'');
 if(!isLoaded()||!Object.prototype.hasOwnProperty.call(state.schools,key))return null;
 const n=Number(state.schools[key]);
 return Number.isInteger(n)&&n>=2?n:null;
}
function has(id){return get(id)!==null;}
function load(token){
 const t=/^[a-f0-9]{64}$/.test(String(token||''))?String(token):tokenOf();
 if(!t||!endpoint())return Promise.resolve(false);
 if(state.schools&&state.token===t)return Promise.resolve(true);
 if(state.loading&&state.loadingToken===t)return state.loading;
 const request=(async()=>{
  try{
   const res=await fetch(endpoint(),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'vice_principals_2026'})});
   if(!res.ok)return false;
   const data=await res.json();
   if(!data||typeof data!=='object'||!data.schools||typeof data.schools!=='object'||Array.isArray(data.schools))return false;
   if(tokenOf()!==t)return false;
   state={token:t,schools:data.schools,loading:null,loadingToken:''};
   emit(true);
   return true;
  }catch(_){return false;}
  finally{if(state.loadingToken===t&&state.loading===request){state.loading=null;state.loadingToken='';}}
 })();
 state.loading=request;state.loadingToken=t;
 return request;
}
if(typeof root.addEventListener==='function'){
 for(const e of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-revoked'])root.addEventListener(e,clear);
 root.addEventListener('pagehide',clear);
 root.addEventListener('storage',e=>{if(e.key===null||e.key===LEVEL_KEY||e.key===MEMBER_KEY)clear();});
 root.document.addEventListener('visibilitychange',()=>{if(root.document.hidden)clear();});
}
root.BeaguVicePrincipals2026=Object.freeze({load,get,has,isLoaded,clear,all:()=>isLoaded()?state.schools:null,
 get count(){return state.schools?Object.keys(state.schools).length:0;}});
})(window);
