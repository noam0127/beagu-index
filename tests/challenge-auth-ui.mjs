import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const html=read('challenge.html');
const code=read('js/challenge-access-v1.js');
const journey=read('styles/beagu-auth-journey-v1.css');
const shared=read('styles/beagu-auth-unified-v1.css');
const local=read('styles/challenge-access-v1.css');
assert.doesNotThrow(()=>new Script(code));
assert.match(html,/styles\/beagu-auth-unified-v1\.css/);
assert.match(html,/styles\/beagu-auth-journey-v1\.css/);
assert.match(html,/styles\/challenge-access-v1\.css/);
assert.ok(html.indexOf('styles/beagu-auth-unified-v1.css')<html.indexOf('styles/beagu-auth-journey-v1.css'));
assert.ok(html.indexOf('styles/beagu-auth-journey-v1.css')<html.indexOf('styles/challenge-access-v1.css'));
for(const name of ['beagu-auth-card','beagu-auth-heading','beagu-auth-badge',
  'beagu-auth-form','beagu-auth-field','beagu-auth-label','beagu-auth-input-wrap',
  'beagu-auth-toggle','beagu-auth-submit','beagu-auth-message','beagu-auth-help']){
  assert.ok(html.includes(name),'Challenge uses common authentication class '+name);
  assert.ok(shared.includes(name)||journey.includes(name),'Shared CSS owns '+name);
}
assert.match(html,/<h2 id="challengeAccessTitle">회원번호 입력<\/h2>/);
assert.match(html,/id="challengeAccessForm" class="beagu-auth-form"[^>]*hidden/);
assert.match(html,/id="challengeProtected" hidden/);
assert.match(html,/id="challengeAccessToggle"[^>]*type="button"[^>]*aria-pressed="false"/);
assert.match(html,/href="\/go\/survey\/"/);
assert.ok(!local.includes('background:#2563eb'),'The challenge does not duplicate the common button theme');
assert.match(code,/api\('verify',\{\},token\)/,'Session verification remains server-side');
assert.match(code,/Number\.isInteger\(level\)&&level>=1/,'Lv0 stays locked');

const required=['challengeAccessPanel','challengeAccessForm','challengeAccessCode',
 'challengeAccessSubmit','challengeAccessFeedback','challengeProtected',
 'challengeLogout','challengeAccessBadge','challengeAccessToggle','challengePublicPreview'];
const elems=Object.fromEntries(required.map(id=>[id,{
  hidden:id==='challengeProtected'||id==='challengeAccessForm',
  value:'',type:id==='challengeAccessCode'?'password':'',disabled:false,textContent:'',
  attrs:{},dataset:{},listeners:{},classes:new Set(),children:[],
  classList:{toggle(name,on){if(on)this.owner.classes.add(name);else this.owner.classes.delete(name);}},
  addEventListener(event,handler){this.listeners[event]=handler;},
  setAttribute(name,value){this.attrs[name]=value;},getAttribute(name){return this.attrs[name]},
  append(...values){this.children.push(...values)}
}]));
for(const el of Object.values(elems))el.classList.owner=el;
let level=0;
let token='';const storage=new Map();
let memberToken=''; // v2.02.33c: 회원증과 같이 두 번째 저장 키(beagu-member-login-session-v2)도 읽는다
const eventNames=[];
const calls=[];
const handlers={};
const win={addEventListener(name,fn){handlers[name]=fn},dispatchEvent(event){eventNames.push(event.type);}};
let verifyStatus=200,verifyDeferred=null;
const fakeFetch=async(_url,options)=>{
  const payload=JSON.parse(options.body);
  calls.push(payload.action);
  if(payload.action==='verify'&&verifyDeferred)return verifyDeferred;
  if(payload.action==='verify'&&verifyStatus!==200)return {ok:false,status:verifyStatus,json:async()=>({error:'UNAVAILABLE'})};
  return {ok:true,status:200,json:async()=>payload.action==='login'
    ? {level,token:'b'.repeat(64)}:{level}};
};
runInNewContext(code,{
  SUPABASE_URL:'https://sample.supabase.co',window:win,
  document:{getElementById:id=>elems[id],createElement:()=>({listeners:{},addEventListener(name,fn){this.listeners[name]=fn}})},
  Event:class{constructor(type){this.type=type;}},
  localStorage:{
    getItem(key){assert.ok(key==='beagu-level-session-v1'||key==='beagu-member-login-session-v2','unexpected storage key '+key);
      return (key==='beagu-level-session-v1'?token:memberToken)||null;},
    setItem(key,value){assert.equal(key,'beagu-level-session-v1');token=value;},
    removeItem(key){assert.ok(key==='beagu-level-session-v1'||key==='beagu-member-login-session-v2','unexpected storage key '+key);
      if(key==='beagu-level-session-v1')token='';else memberToken='';}
  },
  sessionStorage:{
    getItem(key){assert.notEqual(key,'beagu-level-session-v1');return storage.get(key)||null;},
    setItem(key,value){assert.notEqual(key,'beagu-level-session-v1');storage.set(key,value);},
    removeItem(key){assert.notEqual(key,'beagu-level-session-v1');storage.delete(key);}
  },
  fetch:fakeFetch
});
assert.equal(elems.challengeAccessForm.hidden,false);
assert.equal(elems.challengeProtected.hidden,true);
assert.equal(elems.challengeAccessBadge.textContent,'Lv.0 · 미인증');
assert.equal(elems.challengeAccessPanel.attrs['data-auth-level'],'0');
elems.challengeAccessCode.value='testcode';
elems.challengeAccessToggle.listeners.click();
assert.equal(elems.challengeAccessCode.type,'text');
assert.equal(elems.challengeAccessToggle.attrs['aria-pressed'],'true');
elems.challengeAccessToggle.listeners.click();
assert.equal(elems.challengeAccessCode.type,'password');
assert.equal(elems.challengeAccessToggle.attrs['aria-pressed'],'false');
await elems.challengeAccessForm.listeners.submit({preventDefault(){}});
assert.equal(token,'','Lv0 cannot obtain persisted session');
assert.equal(elems.challengeProtected.hidden,true,'Lv0 cannot view certificate');
level=1;
elems.challengeAccessCode.value='testcode';
await elems.challengeAccessForm.listeners.submit({preventDefault(){}});
assert.equal(token,'b'.repeat(64));
assert.deepEqual(JSON.parse(storage.get('beagu-login-code-mask-v1')),{token,level:1,mask:'te******'});
assert.equal(elems.challengeProtected.hidden,false);
assert.equal(elems.challengeAccessForm.hidden,true);
assert.equal(elems.challengeAccessBadge.textContent,'Lv.1 인증 완료');
assert.ok(elems.challengeAccessBadge.classes.has('is-authenticated'));
assert.equal(elems.challengeAccessPanel.attrs['data-auth-level'],'1');
assert.equal(elems.challengeLogout.hidden,false);
assert.equal(elems.challengeAccessCode.value,'');
assert.equal(elems.challengeAccessCode.type,'password');
assert.ok(eventNames.includes('beagu:challenge-access-granted'));
await elems.challengeLogout.listeners.click();
assert.equal(token,'');
assert.equal(storage.has('beagu-login-code-mask-v1'),false);
assert.equal(elems.challengeProtected.hidden,true);
assert.equal(elems.challengeAccessForm.hidden,false);
assert.equal(elems.challengeAccessBadge.textContent,'Lv.0 · 미인증');
assert.equal(elems.challengeLogout.hidden,true);
assert.ok(eventNames.includes('beagu:challenge-access-revoked'));
assert.deepEqual(calls.filter(a=>a==='login'),['login','login']);
assert.ok(calls.includes('logout'));

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const fire=(name,detail)=>handlers[name]({detail});
const retry=()=>elems.challengeAccessFeedback.children.filter(x=>x&&typeof x==='object').at(-1);
token='c'.repeat(64);level=2;
fire('beagu:participation-authenticated',{token,level:2,provisional:false});
fire('beagu:level-state-updated',{status:'error',level:null});
assert.equal(token,'c'.repeat(64),'A transient badge error retains the credential');
assert.equal(elems.challengeProtected.hidden,true);
assert.equal(elems.challengeAccessPanel.dataset.beaguAuthRecovery,'true','The retry card remains visible under shared auth CSS');
assert.equal(elems.challengeAccessPanel.classes.has('clean-public-active'),false,'Public-preview CSS must not hide the recovery card');
assert.equal(retry().textContent,'인증 다시 확인');
fire('beagu:level-state-updated',{status:'2',level:2,provisional:false});
assert.equal(elems.challengeProtected.hidden,false,'Same-token server recovery unlocks the challenge again');
assert.equal(elems.challengeAccessPanel.dataset.beaguAuthRecovery,undefined);

verifyStatus=503;
handlers.pageshow({persisted:true});await flush();await flush();
assert.equal(elems.challengeProtected.hidden,true);
assert.equal(elems.challengeAccessPanel.dataset.beaguAuthRecovery,'true');
verifyStatus=200;level=1;
retry().listeners.click();await flush();await flush();
assert.equal(elems.challengeProtected.hidden,false,'Explicit retry restores a valid session');
assert.equal(elems.challengeAccessPanel.attrs['data-challenge-verified-level'],'1');

fire('beagu:level-state-updated',{status:'error',level:null});
const staleRetry=retry(),before=calls.length;
token='d'.repeat(64);
staleRetry.listeners.click();
fire('beagu:level-state-updated',{status:'2',level:2});
assert.equal(calls.length,before,'An obsolete retry must not verify a replacement token');
assert.equal(elems.challengeProtected.hidden,true,'Recovery is scoped to the failed token');
token='c'.repeat(64);
verifyStatus=401;
handlers.pageshow({persisted:true});await flush();await flush();
assert.equal(token,'');
assert.equal(elems.challengeProtected.hidden,true);
assert.equal(elems.challengeAccessPanel.dataset.beaguAuthRecovery,undefined);

token='e'.repeat(64);
let resolveLate;
verifyDeferred=new Promise(resolve=>{resolveLate=resolve});
handlers.pageshow({persisted:true});
fire('beagu:participation-logged-out');token='';
resolveLate({ok:true,status:200,json:async()=>({level:2})});
await flush();await flush();
assert.equal(elems.challengeProtected.hidden,true,'A late successful response cannot undo logout');
console.log('PASS: challenge authentication, temporary recovery, visible retry, current tier, expiry and stale identity guards');
