import {createPreferenceSession,bindPreferenceAuthEvents,PREFERENCE_ENDPOINT} from '../preview/beagu-v3/preference-session.mjs';
let count=0;function check(ok,label){if(!ok)throw Error(label);count++}
const A='a'.repeat(64),B='b'.repeat(64),sig=()=>new AbortController().signal;
const reply=(data,status=200,headers={'Content-Type':'application/json'})=>new Response(JSON.stringify(data),{status,headers});
let now=1700000000000,token=A,lease=null,verifyCount=0,requests=[],verified={level:2,provisional:false,expires_at:new Date(now+60000).toISOString()},verifyHold=null,fetchHold=null,waitVerify=false,waitFetch=false,answer=null;
const state={ok:true,state:{enabled:false,revision:0,selected:[]}};
const opts={endpoint:PREFERENCE_ENDPOINT,readToken:()=>token,clock:()=>now,onLease:l=>{lease=l},verify:async()=>{verifyCount++;if(waitVerify){waitVerify=false;return new Promise(r=>{verifyHold=r})}return reply(verified)},fetcher:async(url,o)=>{requests.push({url,o});if(waitFetch){waitFetch=false;return new Promise(r=>{fetchHold=r})}return answer?(answer()):reply(state)},requestMs:100};
const tick=()=>new Promise(r=>setTimeout(r,0));
const s=createPreferenceSession(opts);
try{
 check(!lease&&(await s.request({action:'get'},null,sig())).code==='unauthorized','no auth');
 for(const bad of ['https://evil.invalid/api',PREFERENCE_ENDPOINT+'?x=1',PREFERENCE_ENDPOINT+'/']){let rejected=false;try{createPreferenceSession({...opts,endpoint:bad})}catch{rejected=true}check(rejected,'endpoint pinned')}
 verified.level=1;check(!await s.revalidate()&&!lease,'Lv1 denied');verified.level=2;verified.provisional=true;check(!await s.revalidate()&&!lease,'provisional denied');delete verified.provisional;check(!await s.revalidate()&&!lease,'missing provisional denied');verified.provisional=false;
 verified.expires_at=new Date(now-1).toISOString();check(!await s.revalidate()&&!lease,'expired denied');verified.expires_at=new Date(now+60000).toISOString();
 check(await s.revalidate()&&Object.isFrozen(lease)&&Object.keys(lease).length===0,'opaque lease');let first=lease;
 check((await s.request({action:'get'},lease,sig())).ok,'valid read');let {url,o}=requests.at(-1);
 check(url===PREFERENCE_ENDPOINT&&o.headers['X-Beagu-Session']===A&&o.cache==='no-store'&&o.credentials==='omit'&&o.redirect==='error'&&o.referrerPolicy==='no-referrer'&&o.method==='POST','safe request');
 check(o.body==='{"action":"get"}'&&!o.body.includes(A),'no credential in body');
 let n=requests.length;check(!(await s.request({action:'get',question:'private'},lease,sig())).ok&&requests.length===n,'reject extra command');
 answer=()=>reply({...state,private:'secret'});check((await s.request({action:'get'},lease,sig())).code==='unavailable','reject extra response');
 answer=()=>reply(state,200,{'Content-Type':'text/html'});check((await s.request({action:'get'},lease,sig())).code==='unavailable','reject non-json');
 answer=()=>reply({data:'x'.repeat(5000)});check((await s.request({action:'get'},lease,sig())).code==='unavailable','body cap');
 answer=()=>reply({ok:false,code:'conflict'},409);check((await s.request({action:'get'},lease,sig())).code==='conflict','allowlisted error');answer=null;
 token=B;check((await s.request({action:'get'},first,sig())).code==='unauthorized'&&!lease,'token changed');
 waitVerify=true;const old=s.revalidate();await tick();token=A;check(await s.revalidate()&&lease!==first,'new lease');verifyHold(reply(verified));check(!await old,'late verify ignored');
 waitFetch=true;const pending=s.request({action:'get'},lease,sig());await tick();check((await s.request({action:'get'},lease,sig())).code==='busy','single flight');s.revoke();fetchHold(reply(state));check((await pending).code==='authorization_changed'&&!lease,'late fetch blocked');
 check(await s.revalidate(),'reconnect');const c=new AbortController();waitFetch=true;const cancelled=s.request({action:'get'},lease,c.signal);await tick();c.abort();check((await cancelled).code==='cancelled','caller abort');fetchHold(reply(state));
 waitFetch=true;const timed=s.request({action:'get'},lease,sig());check((await timed).code==='timeout','deadline');fetchHold(reply(state));
 answer=()=>reply({ok:false,code:'unauthorized'},401);check((await s.request({action:'get'},lease,sig())).code==='authorization_changed'&&!lease,'server revoke');answer=null;
 check(await s.revalidate(),'fresh verify');now+=60001;check((await s.request({action:'get'},lease,sig())).code==='unauthorized'&&!lease,'expired before request');now-=60001;
 const win=new EventTarget(),doc=new EventTarget(),store={};const unbind=bindPreferenceAuthEvents({session:s,win,doc,store});
 check(await s.revalidate(),'before event');const before=verifyCount;win.dispatchEvent(new Event('beagu:participation-logged-out'));check(!lease&&verifyCount===before,'logout invalidates without auto-restore');
 check(await s.revalidate(),'before storage');const e=new Event('storage');Object.defineProperties(e,{key:{value:'beagu-level-session-v1'},storageArea:{value:store}});win.dispatchEvent(e);check(!lease,'cross-tab invalidate');
 check(await s.revalidate(),'before departure');win.dispatchEvent(new Event('pagehide'));check(!lease,'departure invalidates');unbind();check(!await s.revalidate(),'disposed');
 console.log('PASS '+count+' preference session checks');
}finally{s.dispose()}
