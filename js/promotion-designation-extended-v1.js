/* v2.02.31f — 2026·2027학년도 승진가산점 확정 추가 자료(연구학교·교육실습학교·추가 지역가산점).
 * Lv.1 이상 회원 전용. 서버 게이트: beagu-level-api action 'promotion_extended'
 * (검증된 세션 access_level>=1 에게만 전체 지도를 돌려준다. 비회원·Lv.0은 401/403).
 * 데이터는 메모리에만 둔다(저장소·캐시 저장 없음). 로그아웃·등급 하락·pagehide·숨김 때 비운다.
 * 기존 323교 법정 지정(도서·벽지·접적)의 공개 목록과는 다른, 정보공개청구·교육청 확정 추가분. */
(function(root){
'use strict';
if(!root||!root.document)return;
const LEVEL_KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
let state={token:'',schools:null,loading:null,loadingToken:''};
const tokenOf=()=>{try{const a=root.localStorage.getItem(LEVEL_KEY)||'';if(/^[a-f0-9]{64}$/.test(a))return a;const b=root.localStorage.getItem(MEMBER_KEY)||'';return /^[a-f0-9]{64}$/.test(b)?b:'';}catch{return'';}};
// v2.02.33: supabase-config.js의 SUPABASE_URL은 최상위 const(lexical)이라 window에 붙지 않는다 — 전역 식별자 우선, fallback은 정확한 프로젝트 주소.
const endpoint=()=>{const u=(typeof SUPABASE_URL==='string'&&SUPABASE_URL)||(typeof root.SUPABASE_URL==='string'&&root.SUPABASE_URL)||'https://snvzwrexuqavnfvzgxqj.supabase.co';return u+'/functions/v1/beagu-level-api';};
function emit(loaded){try{root.dispatchEvent(new CustomEvent('beagu:promotion-extended',{detail:{loaded:!!loaded}}));}catch(_){}}
function removeTags(doc){
 if(!doc||!doc.querySelectorAll)return;
 for(const n of doc.querySelectorAll('[data-beagu-promotion-extended]')){
  const row=n.closest('.glory-context-row');
  n.remove();
  const ph=row?.querySelector('.glory-context-value');
  if(ph&&!row.querySelector('[data-beagu-remote-designation]')&&!row.querySelector('[data-beagu-promotion-extended]')){
   ph.hidden=false;
   if(!ph.textContent||ph.textContent==='확인 중')ph.textContent='해당 없음';
  }
 }
}
function clear(){
 state={token:'',schools:null,loading:null,loadingToken:''};
 removeTags(root.document);
 emit(false);
}
function isLoaded(){return !!state.schools&&state.token===tokenOf();}
function get(id){
 const key=String(id||'');
 if(!isLoaded()||!Object.prototype.hasOwnProperty.call(state.schools,key))return null;
 return state.schools[key];
}
function badges(id){const r=get(id);return r&&Array.isArray(r.badges)?r.badges:[];}
function titleFor(record,badge){
 if(!record||!Array.isArray(record.entries))return '';
 const b=String(badge||'');
 const items=record.entries.filter(e=>b==='🎓'?e.kind==='practice':(b==='🔬26'||b==='🔬27')?e.kind==='research'&&e.badge===b:e.kind==='region'&&e.badge===b);
 const titles=[...new Set(items.map(e=>String(e.title||'')).filter(Boolean))];
 return titles.join(' / ')||'승진가산점 확정 추가 자료';
}
function load(token){
 const t=/^[a-f0-9]{64}$/.test(String(token||''))?String(token):tokenOf();
 if(!t||!endpoint())return Promise.resolve(false);
 if(state.schools&&state.token===t)return Promise.resolve(true);
 if(state.loading&&state.loadingToken===t)return state.loading;
 const request=(async()=>{
  try{
   const res=await fetch(endpoint(),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'promotion_extended'})});
   if(!res.ok)return false;
   const data=await res.json();
   if(!data||typeof data!=='object'||!data.schools||typeof data.schools!=='object'||Array.isArray(data.schools))return false;
   if(tokenOf()!==t)return false;
   state={token:t,schools:data.schools,loading:null,loadingToken:''};
   decorateCards(root.document);
   emit(true);
   return true;
  }catch(_){return false;}
  finally{if(state.loadingToken===t&&state.loading===request){state.loading=null;state.loadingToken='';}}
 })();
 state.loading=request;state.loadingToken=t;
 return request;
}
/* Search-result card (.school-card) decoration — only for cards whose access level is 1 or more. */
function decorateCard(card){
 if(!card||!card.querySelector)return false;
 const level=Number(card.dataset?.accessLevel||0),id=String(card.dataset?.schoolId||'');
 if(level<1||!id)return false;
 const tags=card.querySelector('.beagu-promotion-meta .glory-context-tags');
 if(!tags)return false;
 for(const old of tags.querySelectorAll('[data-beagu-promotion-extended]'))old.remove();
 const rec=get(id),list=rec&&Array.isArray(rec.badges)?rec.badges:[];
 if(!list.length)return false;
 for(const badge of list){
  const span=root.document.createElement('span');
  span.className='beagu-remote-designation-tag beagu-promotion-extended-tag';
  span.dataset.beaguPromotionExtended=String(badge);
  span.textContent=String(badge);
  span.title=titleFor(rec,badge);
  tags.append(span);
 }
 const ph=card.querySelector('.beagu-promotion-meta .glory-context-value');
 if(ph)ph.hidden=true;
 return true;
}
function decorateCards(scope){
 const doc=scope||root.document;
 if(!doc||!doc.querySelectorAll)return 0;
 let n=0;
 for(const card of doc.querySelectorAll('.school-card[data-school-id]'))if(decorateCard(card))n++;
 return n;
}
if(typeof root.addEventListener==='function'){
 for(const e of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-revoked'])root.addEventListener(e,clear);
 root.addEventListener('pagehide',clear);
 root.addEventListener('storage',e=>{if(e.key===null||e.key===LEVEL_KEY||e.key===MEMBER_KEY)clear();});
 root.document.addEventListener('visibilitychange',()=>{if(root.document.hidden)clear();});
}
root.BeaguPromotionExtended=Object.freeze({load,get,badges,titleFor,isLoaded,clear,decorateCard,decorateCards,all:()=>isLoaded()?state.schools:null,
 get count(){return state.schools?Object.keys(state.schools).length:0;}});
})(window);
