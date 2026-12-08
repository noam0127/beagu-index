import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';

// Execute the production authentication functions and listeners with synthetic
// sessions. No network, real credentials, or production writes are used.
const source=path=>process.env.BEAGU_AUTH_RECOVERY_BASE
  ?execFileSync('git',['show',process.env.BEAGU_AUTH_RECOVERY_BASE+':'+path],{encoding:'utf8'})
  :readFileSync(path,'utf8');
function section(text,start,end){
  const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'Production authentication section exists: '+start);
  return text.slice(a,b);
}
const shared=source('js/beagu-level-state-v1.js');
const sharedVerify=section(shared,'  const verifying=new Map();','  let generation=0;');
const search=source('js/level-search.js');
const compare=source('js/statistics-compare.js');
const challenge=source('js/challenge-access-v1.js');
const A='a'.repeat(64),B='b'.repeat(64),KEY='beagu-level-session-v1';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function flush(){for(let i=0;i<8;i++)await tick();await new Promise(resolve=>setTimeout(resolve,2));for(let i=0;i<4;i++)await tick();}
function node(){
  const listeners=new Map(),classes=new Set();let text='';
  return {hidden:false,value:'',type:'password',disabled:false,dataset:{},attrs:{},children:[],
    get textContent(){return text;},set textContent(value){text=String(value);this.children=[];},
    classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);},remove(k){classes.delete(k);}},
    addEventListener(type,fn,options={}){const list=listeners.get(type)||[];list.push({fn,once:options.once===true});listeners.set(type,list);},
    dispatch(type,event={}){for(const item of [...(listeners.get(type)||[])]){item.fn(event);if(item.once)listeners.set(type,(listeners.get(type)||[]).filter(x=>x!==item));}},
    setAttribute(k,v){this.attrs[k]=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v);},
    getAttribute(k){return this.attrs[k]??null;},append(...items){this.children.push(...items);},
    replaceChildren(...items){this.children=items;},focus(){},scrollIntoView(){},querySelector(){return null;}
  };
}
function setup(kind,initialResponses=[]){
  let saved=A;const listeners=new Map(),requests=[],plans=[...initialResponses],events=[];
  const nodes=new Map();const $=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const metrics={search:0,approved:0,public:0,renders:0};
  const storage={getItem:k=>k===KEY?saved:null,setItem(k,v){if(k===KEY)saved=v;},removeItem(k){if(k===KEY)saved='';}};
  const win={location:{search:'',replace(){},assign(){}},
    addEventListener(type,fn){const list=listeners.get(type)||[];list.push(fn);listeners.set(type,list);},
    dispatchEvent(event){events.push(event.type);for(const fn of [...(listeners.get(event.type)||[])])fn(event);}
  };
  const emit=detail=>win.dispatchEvent({type:'beagu:level-state-updated',detail});
  const fetch=async(_url,options)=>{
    const body=JSON.parse(options.body);requests.push({action:body.action,token:options.headers['X-Beagu-Session']});
    const plan=plans.shift()??{status:200};
    const result=plan.promise?await plan.promise:plan;
    if(result.error)throw result.error;
    return new Response(JSON.stringify(result.body??{level:2,accountLevel:2,provisional:false,expires_at:'2099-01-01T00:00:00Z'}),{status:result.status??200});
  };
  const context=vm.createContext({window:win,document:{getElementById:$,createElement:node,querySelector:()=>null},
    localStorage:storage,sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},SUPABASE_URL:'https://fixture.invalid',
    fetch,AbortController,Response,URL,URLSearchParams,location:{href:'https://fixture.invalid/search-lv1.html',origin:'https://fixture.invalid',search:''},
    Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
    setTimeout:(fn,ms)=>setTimeout(fn,ms>=12000?ms:0),clearTimeout,console,
    VERIFY_URL:'https://fixture.invalid/verify',getToken:()=>saved,metrics,
    renderTable:()=>{metrics.renders++;},loadApprovedSchool:()=>{metrics.approved++;},loadPublic2026:()=>{metrics.public++;}
  });
  vm.runInContext(sharedVerify,context);
  let host,message,locked;
  if(kind==='search'){
    host=$('loginPanel');message=$('loginMessage');$('regionSelect').value='강원';$('searchPanel').hidden=true;
    const authStart=search.includes('  function clearAuthRetry(){')?'  function clearAuthRetry(){':'  function loggedOut(';
    vm.runInContext(`
      const $=id=>document.getElementById(id),key='${KEY}',level=1,base='https://fixture.invalid';
      ${section(search,'  let session =','  function invalidateSearch(')}
      let viewerTier=2,arcadeTargetOpened=false,visiblePageSchools=[];
      const geographyComparisons=new Map(),homeEmbed=false,homeSearchQuery='',arcadeTargetValid=false;
      let serial=0;const invalidateSearch=()=>{serial++;$('results').replaceChildren();};
      const showUpgrade=()=>{},restoreHonorSearch=()=>false,openArcadeTarget=()=>{};
      const search=async()=>{metrics.search++;};
      ${section(search,authStart,'  function restoreHonorSearch(')}
      ${section(search,'  const pendingSignedReads=new Map();',"  $('loginForm').addEventListener('submit'")}
      ${section(search,"  window.addEventListener('beagu:participation-authenticated'","  $('lv2UpgradeForm').addEventListener(")}
      ${section(search,'  async function restoreSession() {','  void restoreSession();')}
      void restoreSession();`,context);
    locked=()=>$('searchPanel').hidden;
  }else if(kind==='compare'){
    const elements=Object.fromEntries(['authMessage','authForm','authSignedIn','lv2Upgrade','lv2Message','authBadge','authCard','lv2Code'].map(k=>[k,$(k)]));
    const state={authEpoch:0,sessionToken:'',authLevel:0,authProvisional:false,selected:[{id:'A000001'}],approvedBySchool:new Map(),approvedLoading:new Map(),public2026:new Map(),public2026Checked:new Set(),public2026Loading:new Map(),public2026Error:new Map()};
    context.elements=elements;context.state=state;host=elements.authCard;message=elements.authMessage;
    vm.runInContext(`${section(compare,"  const SESSION_KEY='beagu-level-session-v1';",'  function selectedPair(')}
      ${section(compare,"  window.addEventListener('beagu:participation-authenticated'",'  updateAuthUI();\n  verifyStoredSession();')}
      updateAuthUI();void verifyStoredSession();`,context);
    locked=()=>state.authLevel===0&&state.sessionToken==='';
  }else{
    host=$('challengeAccessPanel');message=$('challengeAccessFeedback');
    vm.runInContext(challenge,context);locked=()=>$('challengeProtected').hidden;
  }
  return {kind,host,message,metrics,requests,events,locked,emit,plans,
    saved:()=>saved,setSaved:value=>{saved=value;},
    authenticated:token=>win.dispatchEvent({type:'beagu:participation-authenticated',detail:{token,level:2,accountLevel:2,provisional:false}}),
    logout(){saved='';win.dispatchEvent({type:'beagu:participation-logged-out'});},
    retry(){const button=message.children.find(x=>typeof x==='object'&&x.textContent==='인증 다시 확인');assert.ok(button,kind+': reachable recovery control exists');button.dispatch('click');},
    hold(){let resolve;const promise=new Promise(r=>{resolve=r;});plans.push({promise});return resolve;}
  };
}
const success={status:'2',level:2,accountLevel:2,provisional:false};
const failure={status:'error',level:null};
let scenarios=0;
for(const kind of ['search','compare','challenge']){
  const h=setup(kind);await flush();assert.equal(h.locked(),false,kind+': initial session verified');
  h.emit(failure);assert.equal(h.locked(),true);assert.equal(h.saved(),A);
  assert.equal(h.host.dataset.beaguAuthRetry,'true',kind+': transient failure must expose recovery outside retired forms');
  const before=h.requests.length,loads={...h.metrics},resolve=h.hold();
  h.retry();h.emit(success);h.emit(success);await flush();
  assert.equal(h.requests.length,before+1,kind+': button and badge recovery share one pending verification');
  assert.equal(h.locked(),true,kind+': a badge event alone cannot authorize the screen');
  resolve({status:200});await flush();assert.equal(h.locked(),false);assert.equal(h.saved(),A);
  assert.equal(h.host.dataset.beaguAuthRetry,undefined);
  if(kind==='search')assert.equal(h.metrics.search,loads.search+1,'The interrupted current region is searched once');
  if(kind==='compare')assert.equal(h.metrics.approved,loads.approved+1,'Selected schools reload once after verification');
  const recovered=h.requests.length,afterLoads={...h.metrics};h.emit(success);h.emit(success);await flush();
  assert.equal(h.requests.length,recovered,kind+': ordinary successful focus does not reverify or reload');
  assert.deepEqual(h.metrics,afterLoads);scenarios++;

  for(const status of [401,403]){
    const denied=setup(kind);await flush();denied.emit(failure);denied.plans.push({status});denied.retry();await flush();
    assert.equal(denied.locked(),true);assert.equal(denied.saved(),'');assert.equal(denied.host.dataset.beaguAuthRetry,undefined);
    const count=denied.requests.length;denied.emit(success);await flush();assert.equal(denied.requests.length,count,kind+': denial is not a retry episode');scenarios++;
  }

  const stale=setup(kind);await flush();stale.emit(failure);const finish=stale.hold();stale.retry();await flush();
  stale.setSaved(B);stale.emit({status:'checking',level:null});finish({status:200});await flush();
  assert.equal(stale.saved(),B);assert.equal(stale.locked(),true);assert.equal(stale.host.dataset.beaguAuthRetry,undefined);scenarios++;

  const logout=setup(kind);await flush();logout.emit(failure);const old=logout.hold();logout.retry();await flush();
  logout.logout();old({status:200});await flush();assert.equal(logout.saved(),'');assert.equal(logout.locked(),true);assert.equal(logout.host.dataset.beaguAuthRetry,undefined);scenarios++;

  const startup=setup(kind,[{status:503},{status:503}]);await flush();
  assert.equal(startup.locked(),true);assert.equal(startup.saved(),A);assert.equal(startup.host.dataset.beaguAuthRetry,'true');
  startup.retry();await flush();assert.equal(startup.locked(),false);assert.equal(startup.host.dataset.beaguAuthRetry,undefined);scenarios++;

  const automatic=setup(kind);await flush();automatic.emit(failure);automatic.plans.push({status:500});automatic.emit(success);await flush();
  assert.equal(automatic.locked(),true);assert.equal(automatic.host.dataset.beaguAuthRetry,'true');const attempted=automatic.requests.length;
  automatic.emit(success);automatic.emit(success);await flush();assert.equal(automatic.requests.length,attempted,kind+': repeated header successes cannot create a retry loop');
  automatic.retry();await flush();assert.equal(automatic.locked(),false);scenarios++;

  const swap=setup(kind);await flush();swap.emit(failure);const oldIdentity=swap.hold();swap.retry();await flush();
  swap.logout();swap.setSaved(B);swap.authenticated(B);await flush();swap.emit(failure);swap.retry();await flush();
  assert.equal(swap.locked(),false,kind+': old identity pending work must not block a new identity retry');assert.equal(swap.saved(),B);
  oldIdentity({status:200});await flush();assert.equal(swap.saved(),B);assert.equal(swap.locked(),false);scenarios++;
}
console.log(`PASS: ${scenarios} auth recovery scenarios across search, comparison and challenge; fresh server verification, bounded retry, selected-view restoration, denial/logout/token-race protection`);
