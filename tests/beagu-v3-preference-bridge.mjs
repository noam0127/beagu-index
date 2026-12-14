import {createPreferenceBridge} from '../preview/beagu-v3/preference-bridge.mjs';
import {createPreferencePanel} from '../preview/beagu-v3/preference-panel.mjs';
import {PREFERENCE_ENDPOINT} from '../preview/beagu-v3/preference-session.mjs';
import {createPreferenceContract,transitionPreference} from '../preview/beagu-v3/preference-contract.mjs';
import {createPreferenceTransport} from '../preview/beagu-v3/preference-transport.mjs';
let count=0;const check=(v,l)=>{if(!v)throw Error(l);count++};
const A='a'.repeat(64),B='b'.repeat(64),now=1700000000000,expires=new Date(now+60000).toISOString();
let token=A,level=2,provisional=false,verifyCount=0,hold=false,release=null,panel;
const calls=[],views=[],rows=new Map(),origin='https://example.test';
const digest=async t=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))),n=>n.toString(16).padStart(2,'0')).join('');
const digests=new Set(await Promise.all([digest(A),digest(B)]));
const handle=createPreferenceContract({clock:()=>now,secret:new Uint8Array(32).fill(7),checkSession:async t=>[A,B].includes(t)?{access_level:2,identity_campaign:'2026',identity_visitor_id:t===A?'fixtureA':'fixtureB',expires_at:expires}:null,executeAuthorized:async ({principal,sessionDigest,expiresAt,command},signal)=>{
 if(signal.aborted||!digests.has(sessionDigest)||expiresAt<=now)return {ok:false,code:'unauthorized'};
 const result=transitionPreference(rows.get(principal)??null,command);if(result.ok&&command.action!=='get')rows.set(principal,result.state);return result;
}});
const transport=createPreferenceTransport({handle,origins:[origin]});
const ids=['Status','Refresh','Enable','Reset','Withdraw','Topics'];
const fake=()=>({disabled:false,children:[],attrs:{},textContent:'',append(b){this.children.push(b)},setAttribute(k,v){this.attrs[k]=v}});
let root,controls;
if(typeof document!=='undefined'){
 root=document.createElement('fieldset');for(const id of ids){const e=document.createElement(['Status','Topics'].includes(id)?'div':'button');e.id='accountInterest'+id;root.append(e)}document.body.append(root);controls=Object.fromEntries(ids.map(id=>[id,root.querySelector('#accountInterest'+id)]));
}else{controls=Object.fromEntries(ids.map(id=>[id,fake()]));root={ownerDocument:{createElement:fake},querySelector:s=>controls[s.slice('#accountInterest'.length)]}}
const win=new EventTarget(),doc=new EventTarget(),store={};
const bridge=createPreferenceBridge({win,doc,store,endpoint:PREFERENCE_ENDPOINT,clock:()=>now,readToken:()=>token,verify:async()=>{verifyCount++;return new Response(JSON.stringify({level,provisional,expires_at:expires}),{headers:{'Content-Type':'application/json'}})},fetcher:async(url,o)=>{
 const command=JSON.parse(o.body);calls.push({command,token:o.headers['X-Beagu-Session']});
 const perform=()=>transport(new Request(url,{method:'POST',headers:{...o.headers,origin},body:o.body}));
 if(hold){hold=false;return new Promise(resolve=>{release=async()=>{const r=await perform();const code=r.status;resolve(r);return code}})}return perform();
},connectPanel:({request,onChange})=>panel=createPreferencePanel({root,topics:{school:'학교',culture:'문화'},request,onChange:s=>{views.push(s);onChange(s)}})});
const click=id=>controls[id].onclick(),tick=()=>new Promise(r=>setTimeout(r,0));
try{
 check(verifyCount===0&&calls.length===0&&controls.Refresh.disabled,'no automatic activation');
 level=1;check(!await bridge.revalidate()&&calls.length===0,'Lv1 denied');level=2;provisional=true;check(!await bridge.revalidate(),'provisional denied');provisional=false;
 check(await bridge.revalidate()&&!controls.Refresh.disabled&&controls.Enable.disabled,'explicit verify only');
 check(await click('Refresh')&&!panel.snapshot().enabled,'explicit read');
 check(await click('Enable')&&panel.snapshot().enabled,'opt in');
 await controls.Topics.children[0].onclick();check(panel.snapshot().selected[0]==='school','topic through real contract');
 hold=true;const old=click('Withdraw');await tick();check(panel.snapshot().withdrawPending&&!panel.snapshot().enabled,'pending hides topics');
 const before=verifyCount;win.dispatchEvent(new Event('focus'));await old;
 check(panel.snapshot().phase==='detached'&&verifyCount===before,'revoke without auto verification');
 check(await bridge.revalidate()&&panel.snapshot().withdrawPending&&controls.Enable.disabled,'same-token recovery');
 await click('Refresh');check(panel.snapshot().withdrawPending&&!panel.snapshot().enabled&&!controls.Withdraw.disabled,'read cannot clear pending');
 await click('Withdraw');check(!panel.snapshot().withdrawPending&&!panel.snapshot().enabled&&controls.Status.textContent.includes('응답 확인'),'confirmed CAS withdrawal');
 check(await release()===409,'stale delayed withdrawal conflicts');
 check([...rows.values()].every(s=>!s.enabled&&!s.selected.length),'server topics erased');
 check(await bridge.revalidate()&&!panel.snapshot().withdrawPending,'confirmed tombstone clears recovery');
 await click('Refresh');await click('Enable');await controls.Topics.children[1].onclick();
 hold=true;const later=click('Withdraw');await tick();token=B;win.dispatchEvent(new Event('beagu:level-state-change'));await later;
 check(await bridge.revalidate()&&!panel.snapshot().withdrawPending,'no cross-token pending transfer');
 await click('Refresh');check(!panel.snapshot().enabled&&!panel.snapshot().selected.length,'new account isolated');
 check(await release()===200,'previous account delayed withdrawal remains isolated');
 check(!panel.snapshot().enabled&&!panel.snapshot().withdrawPending,'late response cannot update new panel');
 const e=new Event('storage');Object.defineProperties(e,{key:{value:'beagu-level-session-v1'},storageArea:{value:store}});win.dispatchEvent(e);check(panel.snapshot().phase==='detached','cross-tab revocation');
 check(views.filter(s=>s.withdrawPending).every(s=>!s.enabled&&!s.selected.length),'pending never reveals interests');
 check(calls.every(c=>Object.keys(c.command).every(k=>['action','expectedRevision','selected'].includes(k))),'no identity in command');
 bridge.dispose();check(!await bridge.revalidate()&&controls.Refresh.disabled,'dispose');
 console.log('PASS '+count+' preference bridge checks');
}finally{bridge.dispose()}
