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
 // personal member list — 회원증(회원번호) 보유, Lv.0부터 (status 'ok') — yields ids;
 // common-password(shared) and signed-out states yield an empty list.
 const ids=()=>status==='ok'?schools.map(item=>item.id):[];
 let lastEmitted='';
 const emit=()=>{const list=ids(),sig=list.join(',');if(sig===lastEmitted)return;lastEmitted=sig;window.dispatchEvent(new CustomEvent('beagu:school-subscription',{detail:{ids:list}}));};
 // v2.02.28m: 회원증(개인 회원번호)이 있으면 Lv.0부터 구독을 쓸 수 있다. 잠금 상태(비회원·적립코드)
 // 에는 다른 잠금 항목과 같은 「🔒 Lv.0」 하나만 보여 주고, 누르면 회원번호 입력/회원번호 만들기 창을 연다.
 const SUBSCRIPTION_LOCK_MESSAGE='학교 구독은 회원증(회원번호)으로 로그인하면 Lv.0부터 쓸 수 있어요. 회원번호로 로그인하거나, 회원번호가 없으면 회원번호 입력 창의 「회원번호가 없나요? Lv.0 바로 만들기」로 만들어 보세요.';
 function openLock(){
  if(document.getElementById('beaguParticipationOverlay')){
   window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{targetLevel:0}}));
   return;
  }
  window.location.href='member-card.html';
 }
 function lockItem(node){
  const bolly=!!(node&&node.closest&&node.closest('.bolly-side'));
  const a=element('a','🔒 Lv.0');
  a.className=bolly?'item bolly-sub-lock':'beagu-home-service-link beagu-sub-lock';
  a.href='#subscription-lv0';a.setAttribute('role','button');
  a.setAttribute('aria-label','구독 · Lv.0 잠금 · 눌러서 회원번호 입력');
  a.title='회원증(회원번호)이 있으면 Lv.0부터 학교를 구독할 수 있어요. 눌러서 로그인하거나 회원번호를 만드세요.';
  // 메뉴 항목처럼 보이게 한다(파란 글씨·밑줄 링크 모양 금지).
  a.setAttribute('style','text-decoration:none;color:#222b36');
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
    // v2.02.28m: 구독 학교 이름은 하이퍼링크 모양(파란 글씨·밑줄)이 아니라 일반 메뉴 글씨로 보여 준다.
    const li=element('li'),a=element('a',name);
    a.className='beagu-sub-school-link';
    a.setAttribute('style','display:flex;align-items:center;min-height:44px;padding:0 12px;white-space:normal;overflow-wrap:anywhere;font-size:14px;font-weight:560;color:#222b36;text-decoration:none;border-radius:24px');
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
  if(!/^[A-Z0-9]{7}$/.test(id)||!token)return SUBSCRIPTION_LOCK_MESSAGE;
  const stamp=generation,t=token;
  await load(status==='error');
  if(stamp!==generation||t!==getToken()||busy)return '';
  if(status==='locked')return SUBSCRIPTION_LOCK_MESSAGE;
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
   if([401,403].includes(result.status)){schools=[];status='locked';emit();return SUBSCRIPTION_LOCK_MESSAGE}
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
 // (common password, signed out) keep ids() empty. Lv.0 개인 회원은 개인 회원이다.
 window.BeaguSchoolSubscription={toggle,ids,load:force=>load(force===true),state:()=>status,
  bind:(button,id,name)=>{if(/^[A-Z0-9]{7}$/.test(id))register(button,bound,{id,name});},
  mount:target=>register(target,sections)
 };
 reset();
})();
