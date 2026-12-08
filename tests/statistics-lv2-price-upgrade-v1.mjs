import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,createContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('statistics.html');
const js=read('js/statistics-compare.js');
const css=read('styles/beagu-compare-lv2-upgrade-v1.css');
const server=read('supabase/functions/beagu-level-api/index.ts');
assert.doesNotThrow(()=>new Script(js));
for(const id of ['compareLv2Upgrade','compareLv2Form','compareLv2Code','compareLv2Submit','compareLv2Message'])
  assert.ok(html.includes('id="'+id+'"'),id+' is missing');
assert.match(html,/Lv\.2에 도전하세요!/);
assert.match(html,/학교가 위치한 행정동의 공동주택 평균값/);
assert.match(js,/elements\.lv2Upgrade\.hidden=!\(authenticated && state\.authLevel===1\)/);
assert.match(js,/if\(Number\(verified\?\.level\)<2\)/);
assert.match(js,/Lv\.1 인증은 그대로 유지됩니다/);
assert.match(js,/district_housing_price_mean/);
assert.match(js,/state\.authLevel<1/);
assert.match(js,/₩ •••,•••,•••/);
assert.match(server,/\['district_housing_price_mean','september_participation_rate'\]\.includes\(fact_key\)\?2:/);
assert.match(js,/key==='district_housing_price_mean' && \(!state\.sessionToken \|\| state\.authLevel<2\)/);
assert.match(server,/sort==='housing_price_won'&&Number\(session\.access_level\)<2/);
assert.match(js,/if\(state\.authLevel<2&&factKey==='district_housing_price_mean'\)continue;/);
assert.match(css,/#compareLv2Upgrade\[hidden\]/);
assert.match(css,/#compareLv2Submit/);
assert.ok(html.indexOf('id="compareLv1AuthPanel"')<html.indexOf('id="compareLv2Upgrade"'));
assert.ok(html.indexOf('id="compareLv2Upgrade"')<html.indexOf('id="searchInput"'));
console.log('PASS: compare Lv1 upgrade box; Lv2-only official housing prices; no client price leakage');


// Run the actual comparison authentication functions and recovery listeners with
// controlled transport. These fixtures never use real participation credentials.
function authHarness(respond){
  const handlers=new Map(),events=[],timers=[],storage=new Map();
  const nodes=new Map();
  const node=()=>({hidden:false,disabled:false,value:'',dataset:{},children:[],handlers:{},_text:'',
    get textContent(){return this._text;},set textContent(value){this._text=value;this.children=[];},
    classList:{toggle(){}},setAttribute(){},append(...children){this.children.push(...children);},
    addEventListener(type,fn){this.handlers[type]=fn;}});
  for(const name of ['authForm','authSignedIn','lv2Upgrade','lv2Message','authBadge','authCard','authMessage','lv2Code'])nodes.set(name,node());
  const elements=Object.fromEntries(nodes);
  const state={sessionToken:'',authLevel:0,authProvisional:false,authEpoch:0,selected:[],
    approvedBySchool:new Map(),approvedLoading:new Set(),public2026:new Map(),
    public2026Checked:new Set(),public2026Loading:new Set(),public2026Error:new Set()};
  const window={addEventListener(type,fn){handlers.set(type,fn);},dispatchEvent(event){events.push(event.type);handlers.get(event.type)?.(event);}};
  const calls=[];
  const context=createContext({state,elements,window,
    document:{createElement:node},
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    SESSION_KEY:'beagu-level-session-v1',AUTH_URL:()=>'/auth',
    Event:class{constructor(type){this.type=type;}},
    setTimeout:fn=>timers.push(fn),renderTable(){},loadPublic2026(){},
    fetch:async (_url,options)=>{calls.push(JSON.parse(options.body).action);return respond(options);}
  });
  const start=js.indexOf('  const storedAuthToken='),stop=js.indexOf('  function selectedPair(',start);
  const eventsStart=js.indexOf("  window.addEventListener('beagu:participation-authenticated',event=>{");
  const eventsStop=js.indexOf('  updateAuthUI();\n  verifyStoredSession();',eventsStart);
  assert.ok(start>0&&stop>start&&eventsStart>stop&&eventsStop>eventsStart);
  const helpers=js.slice(js.indexOf('  function make('),js.indexOf('  function currentYear()'));
  new Script(helpers+js.slice(start,stop)+js.slice(eventsStart,eventsStop)+
    '\nthis.auth={verifyStoredSession,activateAuth,clearAuth};').runInContext(context);
  return {auth:context.auth,state,elements,storage,calls,events,
    emit:(type,detail)=>window.dispatchEvent({type,detail})};
}
const authKey='beagu-level-session-v1',oldToken='a'.repeat(64),newToken='b'.repeat(64);
const reply=(status,body={level:2,provisional:false})=>({ok:status===200,status,json:async()=>body});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
{
  let response=reply(503);
  const h=authHarness(async()=>response);h.storage.set(authKey,oldToken);
  await h.auth.verifyStoredSession();
  assert.equal(h.storage.get(authKey),oldToken,'Transient failure preserves the saved credential');
  assert.equal(h.elements.authCard.dataset.beaguAuthRecovery,'true','The retry message escapes the retired-card hiding rule');
  assert.equal(h.state.authLevel,0);assert.equal(h.state.sessionToken,'');
  const retry=h.elements.authMessage.children.find(n=>n.textContent==='인증 다시 확인');
  assert.ok(retry,'A visible, usable retry must exist after initial verification failure');
  response=reply(200);retry.handlers.click();await flush();
  assert.equal(h.state.sessionToken,oldToken);assert.equal(h.state.authLevel,2);
  assert.equal(h.elements.authCard.dataset.beaguAuthRecovery,undefined);
  assert.equal(h.elements.authMessage.children.length,0);
  assert.equal(h.calls.length,2,'An explicit retry sends only one new verification');
}
{
  let resolve;const h=authHarness(()=>new Promise(r=>{resolve=r;}));h.storage.set(authKey,oldToken);
  const a=h.auth.verifyStoredSession(),b=h.auth.verifyStoredSession();await flush();
  assert.equal(h.calls.length,1,'Concurrent recovery shares verification');
  h.storage.set(authKey,newToken);resolve(reply(200));await Promise.all([a,b]);
  assert.equal(h.storage.get(authKey),newToken,'A late previous identity cannot overwrite the new saved credential');
  assert.equal(h.state.authLevel,0);assert.equal(h.state.sessionToken,'');
}
{
  let resolve;const h=authHarness(()=>new Promise(r=>{resolve=r;}));h.storage.set(authKey,oldToken);
  const pending=h.auth.verifyStoredSession();await flush();
  h.emit('beagu:participation-logged-out');resolve(reply(200));await pending;
  assert.equal(h.storage.has(authKey),false);assert.equal(h.state.authLevel,0);
  assert.equal(h.elements.authCard.dataset.beaguAuthRecovery,undefined);
}
for(const status of [401,403]){
  const h=authHarness(async()=>reply(status));h.storage.set(authKey,oldToken);
  await h.auth.verifyStoredSession();
  assert.equal(h.storage.has(authKey),false,'Expired or revoked sessions are removed');
  assert.equal(h.state.authLevel,0);assert.equal(h.elements.authCard.dataset.beaguAuthRecovery,undefined);
}
{
  const h=authHarness(async()=>reply(200));h.storage.set(authKey,oldToken);
  h.auth.activateAuth(oldToken,2);h.state.approvedBySchool.set('SYN0001',{private:true});
  const eventsBefore=h.events.length;
  h.emit('beagu:level-state-updated',{status:'error',level:null});
  assert.equal(h.state.authLevel,0);assert.equal(h.state.approvedBySchool.size,0);
  assert.equal(h.storage.get(authKey),oldToken);assert.equal(h.elements.authCard.dataset.beaguAuthRecovery,'true');
  assert.equal(h.events.slice(eventsBefore).includes('beagu:level-state-change'),false,'An auth failure must not start a retry loop');
  h.emit('beagu:level-state-updated',{status:'2',level:2,provisional:false});await flush();
  assert.equal(h.state.authLevel,2,'A fresh successful badge verification restores the comparison');
  assert.equal(h.calls.length,1);
  h.emit('beagu:participation-authenticated',{token:newToken,level:2});
  assert.equal(h.storage.get(authKey),oldToken,'A stale authentication event cannot replace the current identity');
}

{
  const pending=[];const h=authHarness(()=>new Promise(resolve=>pending.push(resolve)));
  h.storage.set(authKey,oldToken);h.auth.activateAuth(oldToken,2);
  const first=h.auth.verifyStoredSession();await flush();
  h.emit('beagu:level-state-updated',{status:'error',level:null});
  const retry=h.elements.authMessage.children.find(n=>n.textContent==='인증 다시 확인');
  retry.handlers.click();await flush();
  assert.equal(pending.length,2,'A request invalidated by an auth boundary cannot trap the next explicit retry');
  pending[1](reply(200));await flush();pending[0](reply(401));await first;
  assert.equal(h.state.authLevel,2);assert.equal(h.storage.get(authKey),oldToken);
}
{
  let resolve;const h=authHarness(()=>new Promise(r=>{resolve=r;}));h.storage.set(authKey,oldToken);
  const pending=h.auth.verifyStoredSession();await flush();
  h.storage.set(authKey,newToken);resolve(reply(401));await pending;
  assert.equal(h.storage.get(authKey),newToken,'A late denial cannot remove a replacement identity');
}
console.log('PASS: comparison auth transient recovery, visible retry, singleflight, expiry, revocation and stale-response isolation');
