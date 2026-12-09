/* School-only comments. No protected content in storage, URL or shared DOM. */
(()=>{
'use strict';
const deviceKey='beagu-referral-device-secret-v1',sessionKey='beagu-level-session-v1';
const keyPattern=/^[a-f0-9]{64}$/,schoolPattern=/^[A-Z0-9]{7}$/;
const stored=k=>{try{return localStorage.getItem(k)||''}catch{return ''}};
function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function button(text,fn){const n=element('button','outline-btn',text);n.type='button';n.addEventListener('click',fn);return n;}
function create(host,context,endpoint){
 let generation=0,active=null,opened=false,busy=false,request=null,retry=null,refreshTimer=null;
 const eligible=()=>{
  const c=context(),device=stored(deviceKey);
  return c&&!c.demo&&!document.hidden&&c.level===2&&schoolPattern.test(c.schoolId)&&
   keyPattern.test(c.session)&&c.session===stored(sessionKey)&&keyPattern.test(device)
   ?{school:c.schoolId,token:c.session,device}:null;
 };
 const same=(a,b)=>Boolean(a&&b&&a.school===b.school&&a.token===b.token&&a.device===b.device);
 function clear(){
  generation++;request?.abort();request=null;clearInterval(refreshTimer);refreshTimer=null;
  active=null;opened=false;busy=false;retry=null;
  if(input)input.value='';list?.replaceChildren();if(count)count.textContent='';if(status)status.textContent='';
  list=count=status=input=submit=chars=null;host.replaceChildren();host.hidden=true;
 }
 function sync(){
  const c=eligible();
  if(!c){if(active||!host.hidden)clear();return;}
  if(same(active,c))return;
  clear();active=c;host.hidden=false;
  const open=button('우리 학교 이야기 열기',()=>openPanel());
  host.append(element('h3','','우리 학교 이야기'),element('p','school-comment-sub','동료 선생님들과 학교생활에 관한 경험을 나눠요.'),open);
 }
 async function call(operation,fields={}){
  const snap=active,serial=generation;
  if(!same(snap,eligible())){clear();throw Error('STALE');}
  const controller=new AbortController();request=controller;
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
   const response=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,
    headers:{'Content-Type':'application/json','X-Beagu-Level-Session':snap.token},
    body:JSON.stringify({action:'school_comments',operation,school_id:snap.school,deviceSecret:snap.device,...fields})});
   const answer=await response.json().catch(()=>({}));
   if(serial!==generation||!same(snap,eligible())){if(serial===generation)clear();throw Error('STALE');}
   if(response.status===401||response.status===403){clear();throw Error('STALE');}
   if(!response.ok)throw Error(answer.error||'TEMPORARY_ERROR');
   return answer;
  }finally{clearTimeout(timeout);if(request===controller)request=null;}
 }
 const msg=code=>({POST_RATE_LIMIT:'작성 간격 또는 하루 작성 한도에 도달했어요.',INVALID_COMMENT:'1~200자 이내로 작성하고 개인정보나 링크를 제외해 주세요.',REQUEST_CONFLICT:'작성 내용이 바뀌었어요. 다시 입력해 주세요.',TARGET_UNAVAILABLE:'이미 삭제되거나 숨겨진 이야기입니다.'}[code]||'연결이 원활하지 않아요. 다시 시도해 주세요.');
 let list,count,status,input,submit,chars;
 function setBusy(value){
  busy=value;if(submit)submit.disabled=value||!input.value.trim();
  if(input)input.disabled=value;
  list?.querySelectorAll('button').forEach(b=>b.disabled=value);
 }
 function openPanel(){
  if(!same(active,eligible())){clear();return;}
  if(opened)return;opened=true;
  host.replaceChildren();
  const heading=element('div','school-comment-head');
  heading.append(element('h3','','우리 학교 이야기'),button('접기',()=>{clear();sync();}));
  count=element('p','school-comment-sub','');count.setAttribute('aria-live','polite');
  const notice=element('p','school-comment-notice','익명으로 나누는 공간입니다. 실명, 연락처, 개인을 알아볼 수 있는 정보, 비방 및 확인되지 않은 주장은 작성하지 말아 주세요.');
  const form=element('form','school-comment-form');
  input=element('textarea');input.rows=3;input.maxLength=200;input.placeholder='학교생활에 대한 경험을 나눠 주세요.';input.setAttribute('aria-label','익명 댓글');
  chars=element('span','school-comment-sub','0 / 200');
  submit=element('button','primary-btn','익명으로 남기기');submit.type='submit';submit.disabled=true;
  const controls=element('div','school-comment-head');controls.append(chars,submit);
  form.append(input,controls);
  input.addEventListener('input',()=>{chars.textContent=String([...input.value].length)+' / 200';submit.disabled=busy||!input.value.trim();if(retry&&retry.text!==input.value.trim())retry=null;});
  form.addEventListener('submit',e=>{
   e.preventDefault();const value=input.value.trim();
   if(!value||busy)return;
   if(!retry||retry.text!==value)retry={text:value,id:crypto.randomUUID()};
   void mutate('create',{text:value,request_id:retry.id});
  });
  status=element('p','school-comment-sub');status.setAttribute('role','status');
  list=element('div','school-comment-list');
  host.append(heading,count,notice,form,status,list,button('새로고침',()=>void refresh()));
  void refresh();
  refreshTimer=setInterval(()=>{if(!same(active,eligible()))clear();else if(!busy)void refresh();},30000);
 }
 async function refresh(){
  if(!opened||busy)return;const serial=generation;
  setBusy(true);status.textContent='확인 중…';
  try{
   const answer=await call('list');if(serial!==generation)return;
   if(answer.school_id!==active.school||!Array.isArray(answer.comments)||!Number.isSafeInteger(answer.count))throw Error('TEMPORARY_ERROR');
   count.textContent='이야기 '+answer.count+'개'+(answer.count>30?' · 최신 30개':'');
   list.replaceChildren();
   if(!answer.comments.length)list.append(element('p','school-comment-sub','아직 이야기가 없어요. 첫 이야기를 남겨 보세요.'));
   for(const row of answer.comments){
    const article=element('article','school-comment-item'),meta=element('div','school-comment-head');
    const date=new Date(row.created_at);
    meta.append(element('strong','',row.mine?'익명 선생님 · 내 글':'익명 선생님'),
      element('span','school-comment-sub',Number.isFinite(date.getTime())?date.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):''));
    const actions=element('div','school-comment-actions');
    const like=button((row.liked?'♥ ':'♡ ')+String(row.likes),()=>void mutate('set_like',{target_id:row.id,liked:!row.liked}));
    like.setAttribute('aria-pressed',String(row.liked===true));like.setAttribute('aria-label','공감 '+String(row.likes));actions.append(like);
    if(row.mine)actions.append(button('삭제',()=>{if(confirm('내 이야기를 삭제할까요?'))void mutate('remove',{target_id:row.id});}));
    else actions.append(button('신고',()=>{if(confirm('신고하면 이 이야기는 내 화면에서 숨겨집니다. 신고할까요?'))void mutate('report',{target_id:row.id});}));
    article.append(meta,element('p','school-comment-body',String(row.body)),actions);list.append(article);
   }
   status.textContent='';
  }catch(e){if(serial===generation){list.replaceChildren();count.textContent='';status.textContent=msg(e.message);}}
  finally{if(serial===generation)setBusy(false);}
 }
 async function mutate(operation,fields){
  if(!opened||busy)return;const serial=generation;
  setBusy(true);status.textContent='처리 중…';
  let completed=false;
  try{
   await call(operation,fields);if(serial!==generation)return;
   completed=true;
   if(operation==='create'){retry=null;input.value='';chars.textContent='0 / 200';}
   list.replaceChildren();count.textContent='';
  }catch(e){if(serial===generation){list.replaceChildren();count.textContent='';status.textContent=msg(e.message);}}
  finally{if(serial===generation){setBusy(false);if(completed)void refresh();}}
 }
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:referral-status-changed','pagehide'])window.addEventListener(event,clear);
 window.addEventListener('beagu:level-state-updated',e=>{if(e.detail?.status==='error'||!same(active,eligible()))clear();});
 window.addEventListener('pageshow',sync);
 window.addEventListener('storage',e=>{if(e.key===null||[deviceKey,sessionKey].includes(e.key))clear();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();else sync();});
 return {clear,sync};
}
window.BeaguSchoolComments={create};
})();
