// Review-only member card component. No production entrypoint, network URL, localStorage or automatic upload.
import {createTitleSyncClient} from './sync-client.mjs';
const POLICY='title-sync-v1',FIELDS=[['school','학교'],['office','교육지원청'],['province','교육청'],['national','대한민국']];
const clone=x=>JSON.parse(JSON.stringify(x));
const message=Object.freeze({error:'활동 기록을 확인하지 못했습니다. 다시 확인해 주세요.',loading:'저장 상태를 확인하는 중입니다.',saving:'저장 동의를 확인하는 중입니다.',withdrawing:'서버 기록 삭제와 동의 철회를 확인하는 중입니다.',inactive:'서버에 활동 기록을 저장하지 않는 상태입니다.',active:'서버 저장에 동의한 상태입니다.'});
export function createTitleMemberController({client,readEligible,confirmWithdrawal}){
 if(!client||![client.refresh,client.consent,client.snapshot,client.invalidate,readEligible,confirmWithdrawal].every(x=>typeof x==='function'))throw TypeError('TITLE_MEMBER_ADAPTER_REQUIRED');
 let generation=0,phase='hidden',checked=false;const subscribers=new Set();
 function eligible(){try{return readEligible()===true;}catch{return false;}}
 function view(){
  if(!eligible())return {phase:'hidden',checked:false,metrics:null,message:''};
  const s=client.snapshot();
  if((phase==='active'||phase==='inactive')&&(!s||s.active!==(phase==='active')))return {phase:'error',checked:false,metrics:null,message:message.error};
  return {phase,checked:phase==='inactive'&&checked,message:message[phase]||'',metrics:phase==='active'&&s?.active?clone({season:s.season,lifetime:s.lifetime,current:s.current,visitDays:s.visitDays,streak:s.streak}):null};
 }
 function notify(){const v=view();for(const listener of subscribers)listener(v);}
 function invalidate(){generation++;client.invalidate();phase='hidden';checked=false;notify();}
 function current(g){if(g!==generation)return false;if(!eligible()){invalidate();return false;}return true;}
 async function settle(g,operation){
  let result;try{result=await operation();}catch{result=null;}
  if(!current(g))return false;
  const s=client.snapshot();
  phase=result?.ok===true&&s?(s.active?'active':'inactive'):'error';checked=false;notify();return phase!=='error';
 }
 async function refresh(){
  if(!eligible()){invalidate();return false;}
  const g=++generation;client.invalidate();phase='loading';checked=false;notify();
  return settle(g,()=>client.refresh());
 }
 function agree(value){if(!eligible()||view().phase!=='inactive')return;checked=value===true;notify();}
 async function save(){
  if(!eligible()||view().phase!=='inactive'||!checked)return false;
  const g=++generation;phase='saving';checked=false;notify();
  return settle(g,()=>client.consent(true,POLICY));
 }
 async function withdraw(){
  if(!eligible()||view().phase!=='active'||confirmWithdrawal()!==true)return false;
  if(!eligible()||view().phase!=='active')return false;
  const g=++generation;phase='withdrawing';checked=false;notify();
  return settle(g,()=>client.consent(false,POLICY));
 }
 return Object.freeze({refresh,agree,save,withdraw,invalidate,snapshot:view,subscribe(fn){subscribers.add(fn);fn(view());return()=>subscribers.delete(fn);}});
}
function render(root,controller,s){
 const d=root.ownerDocument,el=(tag,text,cls)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
 root.replaceChildren();root.hidden=s.phase==='hidden';if(root.hidden)return;
 root.append(el('h3','나의 탐험 기록','title-member-heading'),el('p','서로 다른 학교·지역을 둘러본 기록을 모아, 향후 나만의 칭호를 만드는 데 활용합니다.','title-member-note'));
 const status=el('p',s.message,'title-member-status');status.setAttribute('role','status');root.append(status);
 if(s.phase==='active'&&s.metrics){
  const m=s.metrics,grid=el('div',undefined,'title-member-grid');
  for(const [key,label] of FIELDS){
   const item=el('div',undefined,'title-member-metric');item.append(el('span',label),el('strong',String(m.lifetime[key])),el('small','시즌 '+String(m.current[key])));grid.append(item);
  }
  root.append(grid,el('p',m.season+' 시즌 · 누적 방문 '+m.visitDays+'일 · 연속 방문 '+m.streak+'일','title-member-note'),el('p','이 기록은 학교 발견 활동의 집계이며, 포인트·승급·실제 칭호 지급의 근거가 아닙니다.','title-member-note'));
  root.append(button('동기화 상태 확인',()=>void controller.refresh()),button('저장 동의 철회 및 서버 기록 삭제',()=>void controller.withdraw(),'title-member-withdraw'));
 }else if(s.phase==='inactive'){
  const info=el('p','저장 항목: 학교·교육지원청·교육청·대한민국 발견 대상, 방문 날짜 및 시즌. 설문 응답 원문·참여코드·검색어를 이 원장에 저장하지 않습니다.','title-member-note');
  const label=el('label',undefined,'title-member-agree'),check=el('input');check.type='checkbox';check.checked=s.checked;
  check.addEventListener('change',()=>{const keep=check.checked;controller.agree(keep);root.querySelector('input[type=checkbox]')?.focus();});
  label.append(check,el('span','향후 칭호 및 기기 간 활동 기록 동기화를 위한 서버 저장에 동의합니다.'));
  const save=button('활동 기록 저장 시작',()=>void controller.save(),'title-member-primary');save.disabled=!s.checked;
  root.append(info,el('p','동의하지 않아도 기존 열람 권한은 유지됩니다. 이 기기의 과거 기록은 자동으로 전송하지 않습니다. 동의는 언제든 철회할 수 있습니다.','title-member-note'),label,save);
 }else if(s.phase==='error'){
  root.append(button('다시 확인',()=>void controller.refresh()));
 }
}
export function bindTitleActivityMember({root,enabled=false,readSession,transport,eventTarget,doc,confirmWithdrawal}={}){
 if(!root||typeof root.replaceChildren!=='function')return null;
 const hide=()=>{root.replaceChildren();root.hidden=true;};
 hide();
 if(enabled!==true||root.dataset.titleActivityEnabled!=='true'||typeof readSession!=='function'||typeof transport!=='function'||!eventTarget||!doc||typeof confirmWithdrawal!=='function')return null;
 const protectedArea=doc.getElementById('challengeProtected'),member=doc.getElementById('togetherIdentityDetails'),certificate=doc.getElementById('certificate');
 if(!protectedArea||!member||!certificate||!protectedArea.contains(member)||!member.contains(root)||certificate.contains(root))return null;
 root.setAttribute('data-html2canvas-ignore','true');root.setAttribute('data-referral-secret','');
 const guarded=()=>{
  if(root.dataset.titleActivityEnabled!=='true'||protectedArea.hidden!==false||doc.visibilityState!=='visible')return null;
  try{const v=readSession();return v?.privacyBoundaryVerified===true&&v.verified===true&&typeof v.credential==='string'&&/^[a-f0-9]{64}$/.test(v.credential)&&Number.isSafeInteger(v.generation)&&v.generation>=0?v:null;}catch{return null;}
 };
 const client=createTitleSyncClient({enabled:true,readSession:guarded,transport});
 const controller=createTitleMemberController({client,readEligible:()=>!!guarded(),confirmWithdrawal});
 const unsubscribe=controller.subscribe(s=>render(root,controller,s));
 const listeners=[],listen=(target,name,fn)=>{target.addEventListener(name,fn);listeners.push(()=>target.removeEventListener(name,fn));};
 let disposed=false;
 const clear=()=>controller.invalidate();
 const refresh=()=>{if(!disposed)void controller.refresh();};
 for(const name of ['beagu:challenge-access-granted','beagu:challenge-verified-level-changed','beagu:title-activity-identity-changed'])listen(eventTarget,name,refresh);
 for(const name of ['beagu:challenge-access-revoked','beagu:participation-logged-out','pagehide'])listen(eventTarget,name,clear);
 listen(eventTarget,'storage',clear); // Conservative: never retain another identity's visible counts.
 listen(eventTarget,'pageshow',refresh);
 listen(doc,'visibilitychange',()=>{if(doc.visibilityState==='visible')refresh();else clear();});
 refresh();
 return Object.freeze({refresh,dispose(){if(disposed)return;disposed=true;for(const unlisten of listeners)unlisten();controller.invalidate();unsubscribe();hide();}});
}
