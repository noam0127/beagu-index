/* DEV-0723 phase 1: public school search, existing Lv2-only preview. No submission or entitlement bypass. */
import {parseDirectory,findSchools,parseAuthorizedTypes} from './mbti-discovery-model-v1.mjs';
import {parsePublicPreview} from './mbti-discovery-preview-v1.mjs';
import {mountQuestionnaire} from './mbti-discovery-form-v1.mjs';
import {mountTypeExplorer} from './mbti-type-explorer-v1.mjs';
// OFF until a separately approved server adapter and public release gate exist.
const PUBLIC_PREVIEW_ENABLED=false;
// No actual approved provider is wired. Both the public preview and type list remain OFF.
const TYPE_LIST_ENABLED=false,TYPE_LIST_PROVIDER=null;
const query=document.getElementById('mbtiDiscoveryQuery'),status=document.getElementById('mbtiDiscoveryStatus'),results=document.getElementById('mbtiDiscoveryResults'),selection=document.getElementById('mbtiDiscoverySelection'),badge=document.getElementById('beaguLevelState');
const KEY='beagu-level-session-v1',ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-culture-v1';
if(query&&status&&results&&selection&&badge)mount();
function mount(){
 let schools=[],rows=[],types=new Map(),publicStates=new Map(),selectedId=null,epoch=0,timer=null,ttl=null,controller=null,ready=false;
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
 const token=()=>{try{return localStorage.getItem(KEY)||''}catch{return ''}};
 const authorized=()=>!document.hidden&&badge.dataset.level==='2'&&badge.dataset.provisional==='false'&&/^[a-f0-9]{64}$/.test(token());
 function cancel(){epoch++;clearTimeout(timer);clearTimeout(ttl);timer=ttl=null;controller?.abort();controller=null;types=new Map();publicStates=new Map()}
 function paintSelection(){
  selection.replaceChildren();const s=rows.find(x=>x.id===selectedId);selection.hidden=!s;if(!s)return;
  const type=types.get(s.id),state=publicStates.get(s.id)?.state;
  selection.append(node('strong',s.name),node('p',type?'2026년 등록 유형 · '+type:state==='unregistered'?'학교 MBTI 미등록':state==='withheld'?'공개 보류':'학교 유형을 확인할 수 없습니다. 미등록을 의미하지 않습니다.'));
  const link=node('a','학교 상세 보기');link.href='school-report.html?school_id='+encodeURIComponent(s.id);selection.append(link);
  if(type){const a=node('a',type+' 유형 살펴보기');a.href='#'+type;selection.append(a)}
  else if(state==='unregistered'){const btn=node('button','4문항으로 우리 학교 유형 확인');btn.type='button';btn.className='mbti-discovery-start';btn.addEventListener('click',()=>{if(publicStates.get(s.id)?.state!=='unregistered'||selectedId!==s.id)return;if(mountQuestionnaire(selection,window.Beagu2026Questionnaire))btn.remove();else btn.textContent='문항을 불러오지 못했습니다.';});selection.append(btn)}
 }
 function paintTypes(state='미확인'){
  for(const el of results.querySelectorAll('[data-mbti-school-id]')){const type=types.get(el.dataset.mbtiSchoolId);const record=publicStates.get(el.dataset.mbtiSchoolId);el.textContent=type||(record?.state==='unregistered'?'미등록':record?.state==='withheld'?'공개 보류':state);el.classList.toggle('is-known',Boolean(type))}
  paintSelection();
 }
 async function readTypes(seq,t,ids){
  if(seq!==epoch||!authorized()||t!==token())return;const ac=new AbortController();controller=ac;
  try{
   const response=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',signal:ac.signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'batch',schoolIds:ids})});
   if(!response.ok)throw Error('MBTI_UNAVAILABLE');const body=await response.json();
   if(seq!==epoch||!authorized()||t!==token())return;
   types=parseAuthorizedTypes(body,ids);paintTypes('미확인');
   ttl=setTimeout(()=>{if(seq===epoch){cancel();paintTypes('다시 검색해 주세요')}},300000);
  }catch(error){if(seq===epoch&&!ac.signal.aborted){types=new Map();paintTypes('조회 불가')}}
  finally{if(controller===ac)controller=null}
 }
 async function readPublic(seq,q,ids){
  if(seq!==epoch||!PUBLIC_PREVIEW_ENABLED||document.hidden)return;const ac=new AbortController();controller=ac;
  try{
   const response=await fetch(ENDPOINT.replace(/beagu-school-culture-v1$/,'beagu-mbti-discovery-preview-v1'),{method:'POST',cache:'no-store',credentials:'omit',signal:ac.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preview',query:q})});
   if(!response.ok)throw Error('PREVIEW_UNAVAILABLE');const body=await response.json();
   if(seq!==epoch||document.hidden||ac.signal.aborted)return;
   const parsed=parsePublicPreview(body,ids);if(!parsed)throw Error('INVALID_PREVIEW');
   publicStates=parsed;types=new Map([...parsed].filter(([,r])=>r.state==='published').map(([id,r])=>[id,r.type]));
   paintTypes('미확인');
   ttl=setTimeout(()=>{if(seq===epoch){cancel();paintTypes('다시 검색해 주세요')}},300000);
  }catch{if(seq===epoch&&!ac.signal.aborted){types=new Map();publicStates=new Map();paintTypes('조회 불가')}}
  finally{if(controller===ac)controller=null}
 }
 function search(){
  cancel();selectedId=null;rows=[];results.replaceChildren();selection.hidden=true;if(!ready||document.hidden)return;
  const q=query.value.trim();if(q.replace(/\s+/g,'').length<2){status.textContent='학교 이름을 두 글자 이상 입력하세요.';return}
  rows=findSchools(schools,q);status.textContent=rows.length?'검색 결과 '+rows.length+'개교'+(rows.length===12?' · 최대 12개 표시':''):'검색 결과가 없습니다.';
  const initial=PUBLIC_PREVIEW_ENABLED||authorized()?'확인 중':'미리보기 준비 중';
  for(const s of rows){
   const item=node('li'),btn=node('button',undefined,'mbti-discovery-row');btn.type='button';const identity=node('span',undefined,'mbti-discovery-identity'),line=node('span',undefined,'mbti-discovery-line');
   const tag=node('span',initial,'mbti-discovery-type');tag.dataset.mbtiSchoolId=s.id;line.append(node('strong',s.name),tag);identity.append(line,node('small',s.region||'지역 정보 미제공'));btn.append(identity);
   btn.addEventListener('click',()=>{selectedId=s.id;paintSelection()});item.append(btn);results.append(item)
  }
  if(rows.length&&PUBLIC_PREVIEW_ENABLED){const seq=epoch,ids=rows.map(s=>s.id);timer=setTimeout(()=>void readPublic(seq,q,ids),300)}else if(rows.length&&authorized()){const seq=epoch,t=token(),ids=rows.map(s=>s.id);timer=setTimeout(()=>void readTypes(seq,t,ids),300)}
 }
 function invalidate(){cancel();paintTypes('미확인')}
 query.addEventListener('input',search);
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-granted','beagu:challenge-access-revoked','pagehide'])window.addEventListener(event,invalidate);
 window.addEventListener('beagu:level-state-updated',search);
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)invalidate()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else search()});
 window.addEventListener('pageshow',e=>{if(e.persisted)search()});
 (async()=>{try{const res=await fetch('data/public-compare-school-directory-v1.json',{cache:'no-store'});if(!res.ok)throw Error('DIRECTORY_UNAVAILABLE');schools=parseDirectory(await res.json());ready=true;query.disabled=false;search();mountTypeExplorer({root:document,schools,enabled:TYPE_LIST_ENABLED,provider:TYPE_LIST_PROVIDER})}catch{status.textContent='공개 학교 목록을 불러오지 못했습니다. 새로고침해 주세요.'}})();
}
