/* v2.02.45 — 초등교사 전보 급지(시·도교육청 공식 인사관리기준 별표).
 * Lv.1 이상 회원 전용. 서버 게이트: beagu-level-api action 'transfer_tiers'
 * (검증된 세션 access_level>=1 에게만 전체 지도를 돌려준다. 비회원·Lv.0은 401/403).
 * 승진가산점(도서·벽지·접적 지정 · 연구학교 · 교육실습학교 · 추가 지역가산점)과는
 * 다른 제도이므로 별도 배지(📍 급지 · 연도)로 표시하고, 승진가산점 행에는 섞지 않는다.
 * 모든 값은 항목의 school_year 학년도 기준이며 2027학년도 현행 값이 아니다.
 * 데이터는 메모리에만 둔다(저장소·캐시 저장 없음). 로그아웃·등급 하락·pagehide·숨김 때 비운다. */
(function(root){
'use strict';
if(!root||!root.document)return;
const LEVEL_KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
let state={token:'',data:null,loading:null,loadingToken:''};
const tokenOf=()=>{try{const a=root.localStorage.getItem(LEVEL_KEY)||'';if(/^[a-f0-9]{64}$/.test(a))return a;const b=root.localStorage.getItem(MEMBER_KEY)||'';return /^[a-f0-9]{64}$/.test(b)?b:'';}catch{return '';}};
// supabase-config.js의 SUPABASE_URL은 최상위 const(lexical)이라 window에 붙지 않는다 — 전역 식별자 우선, fallback은 정확한 프로젝트 주소.
const endpoint=()=>{const u=(typeof SUPABASE_URL==='string'&&SUPABASE_URL)||(typeof root.SUPABASE_URL==='string'&&root.SUPABASE_URL)||'https://snvzwrexuqavnfvzgxqj.supabase.co';return u+'/functions/v1/beagu-level-api';};
function emit(loaded){try{root.dispatchEvent(new CustomEvent('beagu:transfer-tiers',{detail:{loaded:!!loaded}}));}catch(_){}}
function removeAll(doc){
 if(!doc||!doc.querySelectorAll)return;
 for(const n of doc.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]'))n.remove();
}
function clear(){
 state={token:'',data:null,loading:null,loadingToken:''};
 removeAll(root.document);
 emit(false);
}
function isLoaded(){return !!state.data&&state.token===tokenOf();}
function get(id){
 const key=String(id||'');
 if(!isLoaded()||!Object.prototype.hasOwnProperty.call(state.data.schools||{},key))return null;
 const rec=state.data.schools[key];
 return rec&&typeof rec==='object'&&Array.isArray(rec.entries)&&rec.entries.length?rec:null;
}
function latestEntry(rec){
 if(!rec||!Array.isArray(rec.entries)||!rec.entries.length)return null;
 return [...rec.entries].sort((a,b)=>(Number(b.school_year)||0)-(Number(a.school_year)||0)||String(a.source_region||'').localeCompare(String(b.source_region||'')))[0]||null;
}
function validUrl(u){return typeof u==='string'&&/^https?:\/\/\S+$/.test(u);}
function regulation(region,kind){
 if(!isLoaded())return null;
 const regs=state.data.regulations;if(!regs||typeof regs!=='object')return null;
 const sido=String(region||'');
 const branch=regs[sido]&&typeof regs[sido]==='object'?regs[sido][kind==='promotion'?'promotion':'transfer']:null;
 return branch&&typeof branch==='object'?branch:null;
}
function labelFor(entry){return entry?'📍 '+String(entry.tier||'')+'급지 · '+String(entry.school_year||''):'';}
function titleFor(rec,entry){
 if(!rec||!entry)return '';
 const parts=[];
 parts.push(String(entry.school_year||'')+'학년도 '+(rec.region||'')+' 초등교사 전보 급지 — '+String(entry.tier||'')+'급지');
 const src=[entry.source_title,entry.source_section].filter(Boolean).join(' ');
 if(src)parts.push(src);
 if(Number.isInteger(entry.source_pdf_page))parts.push('PDF '+entry.source_pdf_page+'쪽'+(Number.isInteger(entry.source_print_page)?'(인쇄 '+entry.source_print_page+'쪽)':''));
 parts.push(String(entry.school_year||'')+'학년도 기준이며 2027학년도 현행 값이 아님');
 parts.push('도서·벽지·승진가산점과 별개의 전보 제도');
 return parts.join(' · ');
}
function badges(id){const rec=get(id),entry=latestEntry(rec);return entry?[labelFor(entry)]:[];}
function regLink(region,kind){
 const reg=regulation(region,kind);
 if(!reg||!validUrl(reg.url))return null;
 return {href:reg.url,label:kind==='promotion'?'승진 규정 →':'전보 규정 →',title:(reg.title?reg.title+' · ':'')+(kind==='promotion'?'승진 규정 원문 보기 (새 탭)':'전보 규정 원문 보기 (새 탭)')};
}
function makeLink(doc,region,kind,cls){
 const link=regLink(region,kind);if(!link)return null;
 const a=doc.createElement('a');a.className=cls;a.href=link.href;a.target='_blank';a.rel='noopener noreferrer';
 a.textContent=link.label;a.title=link.title;
 a.style.cssText='font-size:11px;font-weight:650;color:#0e6b52;text-decoration:underline;white-space:nowrap';
 a.setAttribute('aria-label',(String(region||'해당 시도'))+' '+(kind==='promotion'?'승진 규정':'전보 규정')+' 원문 보기 (새 탭)');
 return a;
}
function decorateCard(card){
 if(!card||!card.querySelector)return false;
 const level=Number(card.dataset?.accessLevel||0),id=String(card.dataset?.schoolId||'');
 if(level<1||!id)return false;
 for(const old of card.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]'))old.remove();
 const rec=get(id),entry=latestEntry(rec);
 if(!rec||!entry)return false;
 const doc=root.document;
 // 1) 기본카드(공용 createCard): 「전보 급지」 행을 승진 가산점 행 옆에 따로 만든다.
 const promoRow=card.querySelector('.beagu-promotion-meta');
 if(promoRow&&promoRow.parentNode){
  const row=doc.createElement('div');
  row.className='glory-fact glory-context-row beagu-transfer-tier-meta';
  row.dataset.beaguTransferTier='1';
  const label=doc.createElement('span');label.className='glory-fact-label glory-context-label';label.textContent='전보 급지';
  const tags=doc.createElement('div');tags.className='glory-context-tags';
  const span=doc.createElement('span');
  span.className='glory-context-tag beagu-transfer-tier-tag';
  span.dataset.beaguTransferTierBadge=String(entry.tier||'')+'|'+String(entry.school_year||'');
  span.textContent=labelFor(entry);
  span.title=titleFor(rec,entry);
  tags.append(span);
  const link=makeLink(doc,rec.region,'transfer','beagu-transfer-tier-regulation');
  if(link)tags.append(link);
  row.append(label,tags);
  promoRow.parentNode.insertBefore(row,promoRow);
  return true;
 }
 // 2) 압축 피드 카드: 소속 줄에 배지를 붙인다.
 const aff=card.querySelector('.beagu-feed-affiliation');
 if(aff){
  const sep=doc.createElement('span');sep.className='beagu-feed-promotion-sep';sep.dataset.beaguTransferTierAffil='sep';sep.textContent=' · ';
  const span=doc.createElement('span');
  span.className='beagu-feed-promotion-tag beagu-feed-transfer-tag';
  span.dataset.beaguTransferTierAffil='1';
  span.textContent=labelFor(entry);
  span.title=titleFor(rec,entry);
  aff.append(sep,span);
  const link=makeLink(doc,rec.region,'transfer','beagu-feed-transfer-regulation');
  if(link){link.dataset.beaguTransferTierAffil='link';const gap=doc.createElement('span');gap.className='beagu-feed-promotion-sep';gap.dataset.beaguTransferTierAffil='gap';gap.textContent=' ';aff.append(gap,link);}
  return true;
 }
 return false;
}
function decorateCards(scope){
 const doc=scope||root.document;
 if(!doc||!doc.querySelectorAll)return 0;
 let n=0;
 for(const card of doc.querySelectorAll('.school-card[data-school-id]'))if(decorateCard(card))n++;
 return n;
}
function load(token){
 const t=/^[a-f0-9]{64}$/.test(String(token||''))?String(token):tokenOf();
 if(!t||!endpoint())return Promise.resolve(false);
 if(state.data&&state.token===t)return Promise.resolve(true);
 if(state.loading&&state.loadingToken===t)return state.loading;
 const request=(async()=>{
  try{
   const res=await fetch(endpoint(),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'transfer_tiers'})});
   if(!res.ok)return false;
   const data=await res.json();
   if(!data||typeof data!=='object'||!data.schools||typeof data.schools!=='object'||Array.isArray(data.schools))return false;
   if(tokenOf()!==t)return false;
   state={token:t,data:{schools:data.schools,regulations:data.regulations&&typeof data.regulations==='object'?data.regulations:{},count:Number(data.count)||Object.keys(data.schools).length,years:Array.isArray(data.years)?data.years:[]},loading:null,loadingToken:''};
   decorateCards(root.document);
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
root.BeaguTransferTier=Object.freeze({load,get,isLoaded,clear,decorateCard,decorateCards,badges,labelFor,titleFor,latestEntry,regulation,regLink,regulations:()=>isLoaded()?state.data.regulations:null,all:()=>isLoaded()?state.data:null,
 get count(){return state.data?Number(state.data.count)||Object.keys(state.data.schools).length:0;}});
})(window);
