(() => {
 'use strict';
 if(window.BeaguSchoolSubscription)return;
 const key='beagu-level-session-v1',memberKey='beagu-member-login-session-v2';
 const endpoint='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
 const getToken=()=>{try{const value=localStorage.getItem(key)||localStorage.getItem(memberKey)||'';return /^[a-f0-9]{64}$/.test(value)?value:''}catch{return ''}};
 const element=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 let token='',schools=[],status='idle',generation=0,pending=null,busy=false;
 const sections=new Set(),bound=new Map();
 const current=id=>schools.some(item=>item.id===id);
 // Recommendation signal for this page only: ids are exposed in memory and
 // via a same-page event, never persisted to localStorage. Only a verified
 // personal Lv.1·2 list (status 'ok') yields ids; common-password, Lv.0,
 // signed-out and error states all yield an empty list.
 const ids=()=>status==='ok'?schools.map(item=>item.id):[];
 let lastEmitted='';
 const emit=()=>{const list=ids(),sig=list.join(',');if(sig===lastEmitted)return;lastEmitted=sig;window.dispatchEvent(new CustomEvent('beagu:school-subscription',{detail:{ids:list}}));};
 // v2.02.28i #1717: 잠금 상태(비회원·적립코드·Lv.0 회원)에는 긴 안내문 대신
 // 다른 잠금 항목과 같은 「🔒 Lv.1」 하나만 보여 주고, 누르면 기존 회원번호 입력 창을 연다.
 function openLock(){
  if(document.getElementById('beaguParticipationOverlay')){
   window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{targetLevel:1}}));
   return;
  }
  window.location.href='member-card.html';
 }
 function lockItem(node){
  const bolly=!!(node&&node.closest&&node.closest('.bolly-side'));
  const a=element('a','🔒 Lv.1');
  a.className=bolly?'item bolly-sub-lock':'beagu-home-service-link beagu-sub-lock';
  a.href='#subscription-lv1';a.setAttribute('role','button');
  a.setAttribute('aria-label','구독 · Lv.1 잠금 · 눌러서 회원번호 입력');
  a.title='구독은 Lv.1 이상 회원번호로 로그인한 회원만 이용할 수 있어요.';
  a.dataset.subscriptionLock='1';
  a.addEventListener('click',event=>{event.preventDefault();openLock();});
  return a;
 }
 function render(){
  for(const [button,{id,name}] of bound){
   if(!button.isConnected){bound.delete(button);continue;}
   const active=current(id);
   button.textContent=active?'구독 중':'+ 구독';
   button.setAttribute('aria-label',name+(active?' 구독 해제':' 구독'));
   button.setAttribute('aria-pressed',String(active));
   button.disabled=busy;
  }
  for(const node of sections){
   if(!node.isConnected){sections.delete(node);continue;}
   node.replaceChildren();
   if(status==='locked'||(status==='idle'&&!getToken())){
    node.append(lockItem(node));
    continue;
   }
   if(status!=='ok'||schools.length===0){
    node.append(element('p',({idle:'구독 확인 중…',loading:'구독 확인 중…',error:'구독 목록을 불러오지 못했습니다.'})[status]||'구독한 학교가 없습니다.'));
    if(status==='error'){const retry=element('button','다시 불러오기');retry.type='button';retry.onclick=()=>void load(true);node.append(retry);}
    else if(status==='ok'){const find=element('a','학교 찾기');find.href='index.html';find.setAttribute('style','display:inline-flex;align-items:center;min-height:44px;padding:0 12px;font-size:14px;font-weight:700');node.append(find);}
    continue;
   }
   const list=element('ul');list.setAttribute('style','list-style:none;padding:0;margin:0;max-height:32vh;overflow-y:auto');
   for(const {id,name} of schools){
    const li=element('li'),a=element('a',name);
    a.setAttribute('style','display:flex;align-items:center;min-height:44px;padding:0 12px;white-space:normal;overflow-wrap:anywhere;font-size:14px');
    a.href='school-report.html?school_id='+encodeURIComponent(id);li.append(a);list.append(li);
   }
   node.append(list);
  }
 }
 function reset(){
  token=getToken();generation++;pending=null;busy=false;schools=[];status=token?'idle':'locked';render();emit();
 }
 async function request(action,t,id){
  const res=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},
   body:JSON.stringify({action:'school_subscription_'+action,...(id?{schoolId:id}:{})}),signal:AbortSignal.timeout(8000)});
  const data=await res.json();
  if(!res.ok)return {status:res.status,error:data?.error};
  if(!Array.isArray(data.schools))throw Error('invalid response');
  return {status:200,schools:data.schools.filter(row=>typeof row?.id==='string'&&/^[A-Z0-9]{7}$/.test(row.id)&&typeof row.name==='string')};
 }
 function load(force=false){
  if(token!==getToken())reset();
  if(!token)return Promise.resolve();
  if(pending)return pending;
  if(!force&&['ok','locked','error'].includes(status))return Promise.resolve();
  const stamp=generation,t=token;status='loading';render();
  pending=request('list',t).then(result=>{
   if(stamp!==generation||t!==getToken())return;
   status=result.status===200?'ok':[401,403].includes(result.status)?'locked':'error';
   schools=result.schools||[];render();emit();
  }).catch(()=>{if(stamp===generation&&t===getToken()){schools=[];status='error';render();emit();}}).finally(()=>{if(stamp===generation)pending=null;});
  return pending;
 }
 async function toggle(id){
  if(token!==getToken())reset();
  if(!/^[A-Z0-9]{7}$/.test(id)||!token)return '구독은 Lv.1 이상 회원번호로 로그인한 회원만 이용할 수 있어요. 적립코드나 Lv.0 코드로는 구독할 수 없으니, 회원번호로 다시 로그인해 주세요.';
  const stamp=generation,t=token;
  await load(status==='error');
  if(stamp!==generation||t!==getToken()||busy)return '';
  if(status==='locked')return '구독은 Lv.1 이상 회원번호로 로그인한 회원만 이용할 수 있어요. 적립코드나 Lv.0 코드로는 구독할 수 없으니, 회원번호로 다시 로그인해 주세요.';
  if(status!=='ok')return '구독 상태를 불러오지 못했습니다. 다시 시도해 주세요.';
  const active=current(id);busy=true;render();
  try{
   const result=await request(active?'remove':'add',t,id);
   if(stamp!==generation||t!==getToken())return '';
   if(result.status===200){
    schools=result.schools;status='ok';emit();
    try{localStorage.setItem('beagu-school-subscription-change',String(Date.now()));}catch{}
    return active?'구독을 해제했어요.':'학교를 구독했어요.';
   }
   if([401,403].includes(result.status)){schools=[];status='locked';emit();return '구독은 Lv.1 이상 회원번호로 로그인한 회원만 이용할 수 있어요. 적립코드나 Lv.0 코드로는 구독할 수 없으니, 회원번호로 다시 로그인해 주세요.'}
   if(result.error==='SUBSCRIPTION_LIMIT')return '최대 100개 학교를 구독할 수 있어요.';
  }catch{}
  finally{if(stamp===generation){busy=false;render();}}
  return '구독을 변경하지 못했습니다. 다시 시도해 주세요.';
 }
 function visibleLoad(){if(document.visibilityState==='visible'&&(sections.size||bound.size))void load();}
 function refresh(){if(!busy&&document.visibilityState==='visible'&&(sections.size||bound.size))void load(true);}
 document.addEventListener('click',e=>{if(e.target?.closest?.('#beagu-pocket-toggle,#beaguHomeSidebarToggle'))refresh();},true);
 function register(node,set,value){set.add?set.add(node):set.set(node,value);queueMicrotask(()=>{if(!node.isConnected)return;render();visibleLoad();});}
 const onAuth=()=>{if(token!==getToken()){reset();visibleLoad();}};
 window.addEventListener('storage',e=>{if(e.key===key||e.key===memberKey||e.key===null)onAuth();else if(e.key==='beagu-school-subscription-change'&&!busy)void load(true)});
 window.addEventListener('beagu:level-state-change',onAuth);
 window.addEventListener('beagu:participation-authenticated',onAuth);
 window.addEventListener('beagu:participation-logged-out',()=>{reset()});
 window.addEventListener('pageshow',e=>{onAuth();if(e.persisted){reset();}visibleLoad();});
 document.addEventListener('visibilitychange',refresh);
 // My-records page entry point: load() fetches only the signed-in personal
 // account's own list into memory; state() exposes no ids. Locked states
 // (common password, Lv.0, signed out) keep ids() empty.
 window.BeaguSchoolSubscription={toggle,ids,load:force=>load(force===true),state:()=>status,
  bind:(button,id,name)=>{if(/^[A-Z0-9]{7}$/.test(id))register(button,bound,{id,name});},
  mount:target=>register(target,sections)
 };
 reset();
})();
