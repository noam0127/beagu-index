import assert from 'node:assert/strict';
import releaseContract from './helpers/release-contract.cjs';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const paths=['search.html','search-lv1.html','statistics.html','challenge.html'];
const level=read('js/beagu-level-state-v1.js');
const unified=read('js/beagu-participation-auth-v2.js');
const css=read('styles/beagu-participation-auth-v2.css');
for(const path of paths){
 const page=read(path);
 for(const asset of ['js/beagu-level-state-v1.js','js/beagu-participation-auth-v2.js','styles/beagu-participation-auth-v2.css'])
  assert.ok(page.includes(asset),path+' loads '+asset);
}
for(const [path,id] of Object.entries({
 'search.html':'lv1QuickAuth','search-lv1.html':'loginPanel',
 'statistics.html':'compareLv1AuthPanel','challenge.html':'challengeAccessPanel'
}))assert.ok(read(path).includes('id="'+id+'"'),path+' retains protected gate DOM');
for(const path of ['js/beagu-level-state-v1.js','js/beagu-participation-auth-v2.js',
  'js/statistics-compare.js','js/challenge-access-v1.js'])
 assert.doesNotThrow(()=>new Script(read(path),{filename:path}));
for(const s of [
 '회원번호 입력',
 '회원번호 입력','로그인',
 '✓ Lv.1 · 설문 참여 완료','♛ Lv.2 · 챌린지 달성',
 'Lv.1 회원번호 받기','Lv.2 회원번호 받기'
])assert.ok(unified.includes(s),'Shared UI copy: '+s);
assert.ok(unified.includes("request('login',{code:value})"),'Login is verified server-side');
assert.ok(unified.includes("request('verify',{},result.token)"),'Login session independently verified');
assert.ok(unified.includes("localStorage.setItem(level===0?MEMBER_KEY:KEY,result.token)")&&unified.includes("const KEY='beagu-level-session-v1'"),'Same key in persistent storage');
assert.ok(!unified.includes('sessionStorage.setItem(KEY,'),'Session token is not duplicated in tab storage');
assert.ok(unified.includes("request('logout',{},token)"),'Session revocation supported');
assert.ok(unified.includes("e.preventDefault();open()"),'Click level badge opens shared modal');
assert.ok(css.includes('@media(max-width:760px)')&&css.includes('.beagu-participation-overlay'),'Responsive modal');
assert.ok(css.includes('display:none!important'),'Legacy inline forms hidden, not silently called');
assert.ok(css.includes('#tierCodeForm.beagu-participation-legacy'),
 'School report legacy auth form remains hidden when shared verification dialog is present');
const report=read('school-report.html');
if(releaseContract.hasFeature('openingCourtWelcome',JSON.parse(read('release-info.json')).version)){
 for(const level of [0,1,2])assert.ok(report.includes('id="tier'+level+'"'));
 assert.doesNotMatch(report,/id="tier(?:Submit|CodeForm)"|function loginTier\(/);
 assert.ok(report.includes("detail:{targetLevel:level}"));
}else assert.ok(report.includes('id="tierSubmit" type="submit">Lv.1 인증</button>'),'School report fallback submit matches Level1 label');
assert.ok(!unified.includes('고유번호 인증') && !unified.includes('beaguLevelUpOverlay'),
 'Global shared UI does not resurrect removed identity-code auth button');

const begin=level.indexOf('  const syncLevelCards='),end=level.indexOf('  const setState=',begin);
assert.ok(begin>=0&&end>begin);
const cards={};
for(const id of ['lv1QuickAuth','loginPanel','compareLv1AuthPanel','challengeAccessPanel','signed']){
 const badge={textContent:'',classList:{toggle(){}}};
 const card={dataset:{},querySelector(){return badge;}};
 cards[id]={card,badge};
}
const badges={lv1QuickBadge:'lv1QuickAuth',compareLv1Badge:'compareLv1AuthPanel',challengeAccessBadge:'challengeAccessPanel'};
const document={
 getElementById(id){return cards[id]?.card||cards[badges[id]]?.badge||null},
 querySelector(selector){return selector==='.beagu-levelup-status'?cards.signed.card:null}
};
const sync=runInNewContext('(()=>{'+level.slice(begin,end)+'return syncLevelCards})()', {document});
for(const [rank,provisional,label] of [
 ['0',false,'미인증'],['1',false,'✓ Lv1 · 설문 참여 완료'],
 ['2',true,'♛ Lv2 · 챌린지 달성'],['2',false,'♛ Lv2 · 챌린지 달성']
]){
 sync(rank,provisional);
 for(const obj of Object.values(cards)){
  assert.equal(obj.badge.textContent,label);
  assert.equal(obj.card.dataset.provisional,String(provisional));
 }
}
assert.match(read('js/challenge-access-v1.js'),/beagu:participation-authenticated/);
assert.match(read('js/statistics-compare.js'),/beagu:participation-authenticated/);
assert.match(read('js/level-search.js'),/beagu:participation-authenticated/);

// Exercise the production lock/restore handlers, including a successful shared
// server check after a temporary error. The old UI stranded this page hidden.
const searchSource=read('js/level-search.js');
const searchFunctions=searchSource.slice(searchSource.indexOf('  function loggedOut('),searchSource.indexOf('  function restoreHonorSearch('));
const searchListener=searchSource.slice(searchSource.indexOf("  window.addEventListener('beagu:level-state-updated'"),searchSource.indexOf("  $('lv2UpgradeForm').addEventListener"));
const restoreStart=searchSource.indexOf('  async function restoreSession()');
const restoreFunction=searchSource.slice(restoreStart,searchSource.indexOf('  void restoreSession();',restoreStart));
assert.ok(searchFunctions&&searchListener&&restoreFunction);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function recoveryElement(){
 let text='';
 return {hidden:false,value:'',dataset:{},children:[],listeners:{},disabled:false,
  get textContent(){return text},set textContent(value){text=value;this.children=[]},
  replaceChildren(...values){this.children=values},append(...values){this.children.push(...values)},
  addEventListener(name,fn){this.listeners[name]=fn}};
}
async function exerciseSearchRecovery(){
 const nodes=new Map(),handlers={},key='beagu-level-session-v1';
 const $=id=>{if(!nodes.has(id))nodes.set(id,recoveryElement());return nodes.get(id)};
 const firstToken='a'.repeat(64),otherToken='b'.repeat(64);
 let stored=firstToken,reply=async()=>({level:2}),calls=0,redirects=0,searches=0;
 const context={$,key,storedToken:()=>stored,session:firstToken,authRecoveryToken:'',authGeneration:0,viewerTier:2,
  arcadeTargetOpened:false,visiblePageSchools:[],geographyComparisons:new Map(),
  homeEmbed:false,homeSearchQuery:'',arcadeTargetValid:false,level:1,
  document:{createElement:()=>recoveryElement()},
  localStorage:{getItem:()=>stored,removeItem:()=>{stored=''}},
  invalidateSearch(){},showUpgrade(){},restoreHonorSearch:()=>false,
  search:()=>{searches++},api:async()=>{calls++;return reply()},
  window:{addEventListener:(name,fn)=>{handlers[name]=fn},dispatchEvent(){},location:{replace(){redirects++}}},
  Event:class{constructor(type){this.type=type}},URL,location:{href:'https://example.invalid/search-lv1.html'}};
 runInNewContext(searchFunctions+restoreFunction+searchListener,context);
 const state=(status,level)=>handlers['beagu:level-state-updated']({detail:{status,level}});
 const retry=()=>$('loginMessage').children.find(x=>x&&typeof x==='object');

 reply=async()=>{throw Object.assign(Error('unavailable'),{status:503})};
 await context.restoreSession();
 assert.equal(stored,firstToken,'Transient failure preserves the stored credential');
 assert.equal($('searchPanel').hidden,true,'Protected content is locked during a failed check');
 assert.equal($('loginPanel').dataset.beaguAuthRecovery,'true','The recovery card is exempt from the retired-card hide rule');
 assert.equal(retry().textContent,'인증 다시 확인');
 $('searchInput').value='학교';
 state('2',2);
 assert.equal($('searchPanel').hidden,false,'A fresh same-token server result restores the locked search');
 assert.equal(context.session,firstToken);
 assert.equal($('loginPanel').dataset.beaguAuthRecovery,undefined);
 assert.equal(searches,1,'The retained query is restored once');
 state('2',2);assert.equal(searches,1,'Ordinary badge events do not repeat the restored query');

 state('error',null);
 const clickRetry=retry();
 reply=async()=>({level:1});
 clickRetry.listeners.click();await flush();await flush();
 assert.equal($('searchPanel').hidden,false,'The visible retry performs a fresh server verification');
 assert.equal(context.viewerTier,1,'Recovery uses the current server tier');
 assert.equal(calls,2);
 assert.equal(searches,2,'Explicit retry also resumes the retained query once');
 state('error',null);
 const obsoleteRetry=retry(),callsBefore=calls;
 stored=otherToken;
 obsoleteRetry.listeners.click();
 state('2',2);
 assert.equal(calls,callsBefore,'An old recovery button cannot start work for another identity');
 assert.equal($('searchPanel').hidden,true,'A different token cannot reuse the failed identity state');

 stored=firstToken;context.session=firstToken;
 reply=async()=>{throw Object.assign(Error('expired'),{unauthorized:true})};
 await context.restoreSession();
 assert.equal(stored,'','A real authorization failure removes the expired credential');
 assert.equal(context.authRecoveryToken,'');
 assert.equal($('searchPanel').hidden,true);
 assert.equal(redirects,1);

 stored=firstToken;context.session=firstToken;
 let resolveLate;
 reply=()=>new Promise(resolve=>{resolveLate=resolve});
 const late=context.restoreSession();
 context.loggedOut();
 resolveLate({level:2});await late;
 assert.equal(stored,'');assert.equal($('searchPanel').hidden,true,'Late successful verification cannot undo logout');
}
await exerciseSearchRecovery();
console.log('PASS: shared auth UI, temporary search recovery, visible retry, current tier, expiry and stale identity guards.');

// Regression: exercise the real badge and concurrent-only verifier.

async function exerciseBadgeFailure(run,source,assert){
 const a='a'.repeat(64),b='b'.repeat(64);
 let stored='',mask='mask',reply,seq=0;
 const handlers={},events=[];
 const badge={dataset:{},style:{},textContent:'',closest(){return null;},setAttribute(){},getAttribute(){return 'button';}};
 const window={self:null,top:null,location:{reload(){throw Error('Unexpected reload');}},addEventListener(k,f){handlers[k]=f;},dispatchEvent(e){events.push(e);}};
 window.self=window;window.top=window;
 const document={getElementById:id=>id==='beaguLevelState'?badge:null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},documentElement:{style:{}},readyState:'complete'};
 const context={window,document,localStorage:{getItem:()=>stored,removeItem(){stored='';}},sessionStorage:{removeItem(){mask='';}},
  fetch:()=>reply(),AbortController:class{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}},
  setTimeout(fn,ms){const id=++seq;if(ms<1000)Promise.resolve().then(fn);return id;},clearTimeout(){},
  Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type,o){this.type=type;this.detail=o?.detail;}}};
 const response=(status,body,badJson=false)=>({status,ok:status>=200&&status<300,clone(){return response(status,body,badJson);},arrayBuffer:async()=>new ArrayBuffer(0),json:async()=>{if(badJson)throw Error('JSON');return body;}});
 run(source,context);
 const refresh=()=>handlers['beagu:level-state-change']();
 const state=()=>badge.dataset.level;
 const logoutCount=()=>events.filter(e=>e.type==='beagu:participation-logged-out').length;
 const valid=async()=>{stored=a;mask='mask';reply=async()=>response(200,{level:2,provisional:false});await refresh();assert.equal(state(),'2');};
 for(const [status,body,badJson] of [[200,{}],[200,null],[200,{level:0}],[200,{level:3}],[200,{level:'2'}],[200,{level:1.5}],[200,{},true],[429,{}],[503,{}]]){
  await valid();const count=logoutCount();
  reply=async()=>response(status,body,badJson);await refresh();
  assert.equal(stored,a,'Unexpected response must retain token '+JSON.stringify([status,body,badJson]));
  assert.equal(mask,'mask');assert.equal(state(),'error');assert.equal(logoutCount(),count);
  reply=async()=>response(200,{level:1});await refresh();assert.equal(state(),'1');assert.equal(stored,a);
 }
 for(const status of [401,403]){
  await valid();const count=logoutCount();
  reply=async()=>response(status,{});await refresh();
  assert.equal(stored,'');assert.equal(mask,'');assert.equal(state(),'0');assert.equal(logoutCount(),count+1);
 }
 for(const replacement of ['',b]){
  await valid();let fail;
  const delayed=new Promise((_,reject)=>{fail=reject;});
  reply=()=>delayed;const attempt=refresh();
  await Promise.resolve();stored=replacement;const count=events.length;
  fail(Error('offline'));await attempt;
  assert.equal(stored,replacement);assert.equal(events.length,count,'Stale failure cannot publish a state for a changed identity');
 }
 stored=b;reply=async()=>response(200,{level:2,accountLevel:3});await refresh();
 assert.equal(state(),'2');assert.equal(badge.dataset.accountLevel,'3');
}

await exerciseBadgeFailure(runInNewContext,level,assert);
console.log('PASS: malformed success, throttling, 503, recovery, expiry and identity guards.');
