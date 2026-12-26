import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,createContext} from 'node:vm';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pages=['home.html','search.html','search-lv1.html','challenge.html',
 'statistics.html','levels.html','school-report.html',
 'teacher-run.html','teacher-volleyball.html','arcade-history.html',
 'participate.html','survey.html','release-policy.html'];
for(const page of pages){
 const html=read(page);
 assert.match(html,/id="beaguLevelState"/,'Shared status on '+page);
 assert.match(html,/js\/beagu-participation-auth-v2\.js/,'Shared code dialog on '+page);
 assert.match(html,/styles\/beagu-participation-auth-v2\.css/,'Shared styling on '+page);
}
const ui=read('js/beagu-participation-auth-v2.js');
assert.doesNotThrow(()=>new Script(ui),'Shared auth module parses');
for(const phrase of ['회원번호 입력','로그인',
 '회원번호 입력','Lv.2 회원번호 받기',
 '✓ Lv.1 · 설문 참여 완료','♛ Lv.2 · 챌린지 달성']){
 assert.ok(ui.includes(phrase),'Shared copy: '+phrase);
}
assert.doesNotMatch(ui,/발급받은 참여코드를 입력하면 이용 가능한 학교정보가 열립니다\./);
assert.doesNotMatch(ui,/beagu-header-code/,'No second header participation form');
assert.match(ui,/const headerReady=/,'Header badge opens the only shared form');
assert.ok(ui.includes('beagu:participation-authenticated'));
assert.ok(ui.includes('beagu:participation-logged-out'));
assert.ok(ui.includes("action,payload={},token=''"));
assert.match(ui,/localStorage\.setItem\(level===0\?MEMBER_KEY:KEY,result\.token\)/);
assert.match(ui,/let checked=await request\('verify',\{\},result\.token\)/);
assert.match(ui,/localStorage\.removeItem\(KEY\)/);
assert.doesNotMatch(ui,/Lv3 활성화|Lv3 승급|회원가입 유도/,'No Lv3 prompts or account registration UI');
assert.doesNotMatch(ui,/beaguParticipationExpiry|인증 만료:/);
const css=read('styles/beagu-participation-auth-v2.css');
assert.match(css,/@media\(max-width:760px\)/);
assert.match(css,/#beaguParticipationForm\[hidden\]\{display:none!important\}/);
assert.match(read('home.html'),/button\s*\{\s*width:\s*100%/);
assert.match(css,/#beaguParticipationToggle\s*\{[^}]*width:58px!important/s);
assert.match(css,/#beaguParticipationCode\s*\{[^}]*padding-right:78px/s);

assert.match(ui,/form\.hidden=level>=2/,'Lv1 keeps the upgrade code field visible');
assert.match(ui,/targetLevel===2&&\(level!==2\|\|checked\.provisional!==false\)/,'Explicit upgrade preserves the current session on unearned codes');
assert.match(css,/\.beagu-participation-host \.beagu-participation-legacy/);
assert.ok(!css.includes('display:contents'));
assert.ok(css.includes('#tierCodeForm.beagu-participation-legacy'), 'School report legacy form hidden behind the shared dialog');
assert.ok(!ui.includes('고유번호 인증')&&!ui.includes('beaguLevelUpOverlay'), 'No retired identity-code button or overlay');
if(releaseContract.hasFeature('openingCourtWelcome',JSON.parse(read('release-info.json')).version)){
 const report=read('school-report.html');for(const n of [0,1,2])assert.equal((report.match(new RegExp('id="tier'+n+'"','g'))||[]).length,1);
 assert.doesNotMatch(report,/id="tier(?:Submit|CodeForm)"|function loginTier\(/,'One shared authentication form');
 assert.match(report,/new CustomEvent\('beagu:participation-open',\{detail:\{targetLevel:level\}\}\)/);
 assert.match(ui,/checked\.provisional===false/);assert.match(ui,/request\('claim_level2_welcome',\{welcomeVersion:1\},result\.token,1400\)/);
}else assert.match(read('school-report.html'),/id="tierSubmit" type="submit">Lv\.1 인증<\/button>/, 'School report fallback label is consistent');
for(const file of ['js/level-search.js','js/statistics-compare.js','js/challenge-access-v1.js','school-report.html'])
 assert.ok(read(file).includes('beagu:participation-authenticated'),'Page state sync '+file);

const server=read('supabase/functions/beagu-level-api/index.ts');
const unifiedSQL=read('supabase/migrations/20261216002000_member_login_v2.sql');
assert.ok(unifiedSQL.includes("expiry:=now()+interval '30 days'"),'Participation login preserves the 30-day session lifetime');
const referral=read('supabase/functions/beagu-referral-link-v1/index.ts');
const migration=read('supabase/migrations/20261121_earned_challenge_participation_auth.sql');
assert.ok(unifiedSQL.includes('public.beagu_earned_challenge_visitor(c.identity_code)'),
 'Lv2 identity must be earned');
assert.ok(!server.includes("admin.rpc('beagu_check_class_diary_guest_code'"),
 'Preissued unearned challenge code must not unlock Lv2');
assert.ok(unifiedSQL.includes("case when tier=2 then '2026' end,case when tier=2 then owner end"));
assert.ok(server.includes("admin.rpc('beagu_has_earned_challenge_visitor'"),
 'Every protected request must confirm current credit');
assert.ok(referral.includes("identity_campaign: '2026', identity_visitor_id: visitor"),
 'Referral-triggered session upgrades bind stable identity');
assert.ok(migration.includes('p.valid_referrals>=1')&&migration.includes('p.upgraded_at is not null')
 &&migration.includes('p.disabled=false'),'Credential checks real earned credit');
assert.ok(migration.includes('to service_role'),'RPCs are service-role only');
if(releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version)){
 releaseContract.assertEditionReadGate(server,JSON.parse(read('release-info.json')).version);
 assert.ok(server.includes("if(![1,2].includes(tier))return await sendSchoolProfiles({},{})"),'Unauthenticated tiers receive no 2026 percentile');
 assert.ok(!server.includes("beagu_2026_lv2_released_question_results"),'No fallback to retired automatic publication');
}else assert.ok(server.includes("beagu_2026_lv2_released_question_results"),
 'Preserve newer immediate reviewed-release feature');
assert.match(read('levels.html'),/유효 초대 1명/);
assert.doesNotMatch(read('levels.html'),/정식 계정 준비중|Lv\.2\(임시\)|Lv\.2\(진\)/);

function fakeElement(name='div'){
 const handlers={};
 const attrs={};
 const classes=new Set();
 return {
  name,handlers,attrs,style:{},dataset:{},classList:{
   add(x){classes.add(x)},remove(x){classes.delete(x)},contains(x){return classes.has(x)},
   toggle(x,v){if(v)classes.add(x);else classes.delete(x)}
  },textContent:'',value:'',type:'password',hidden:false,disabled:false,
  setAttribute(k,v){attrs[k]=String(v)},getAttribute(k){return attrs[k]},
  addEventListener(k,f){(handlers[k]??=[]).push(f)},
  dispatch(k,event){return Promise.all((handlers[k]||[]).map(f=>f(event)))},
  focus(){},getClientRects(){return [1]},append(){},before(){},
  querySelector(){return null},closest(){return null},matches(){return false}
 };
}
async function exercise(level){
 const nodes=new Map(),storage=new Map(),events=[],calls=[];
 const selectors=['#beaguParticipationTitle','#beaguParticipationDescription',
 '#beaguParticipationForm','#beaguParticipationCode',
 '#beaguParticipationSubmit','#beaguParticipationMessage','#beaguParticipationRetry','#beaguParticipationDetail',
 '#beaguParticipationCodeLabel',
 '#beaguParticipationTier','#beaguParticipationToggle',
 '[data-beagu-close]','#beaguParticipationLogout','[role="dialog"]',
 '#beaguParticipationChallengeLink','#beaguParticipationGetLv1','#beaguParticipationGetLv2'];
 for(const id of selectors)nodes.set(id,fakeElement());
 const badge=fakeElement('a');badge.dataset.level='0';
 const modal=fakeElement('div');modal.querySelector=id=>nodes.get(id)||null;
 let appended=null;const body=fakeElement('body');
 body.append=el=>{appended=el};
 const doc={body,createElement:tag=>tag==='div'?modal:fakeElement(tag),
  getElementById:id=>id==='beaguLevelState'?badge:null,
  querySelectorAll:()=>[],addEventListener(){}};
 const token='b'.repeat(64);
 let issuedLevel=level,issuedToken=token;
 const storageAPI={
  getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),
  removeItem:k=>storage.delete(k)
 };
 const win={
  self:null,top:null,location:{assign:()=>assert.fail('Unexpected redirect')},
  dispatchEvent:e=>events.push(e.type),
  handlers:{},
  addEventListener(k,f){(this.handlers[k]??=[]).push(f)}
 };
 win.self=win;win.top=win;
 const context=createContext({
  document:doc,window:win,localStorage:storageAPI,sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},AbortController,setTimeout,clearTimeout,
  CustomEvent:class{constructor(type,o){this.type=type;this.detail=o?.detail}},
  Event:class{constructor(type){this.type=type}},
  fetch:async (_url,opts)=>{
   const action=JSON.parse(opts.body).action;
   calls.push(action);
   if(action==='login')return {ok:true,json:async()=>({token:issuedToken,level:issuedLevel})};
   if(action==='verify')return {ok:true,json:async()=>({level:issuedLevel,provisional:false,expires_at:'2026-11-21T11:00:00+09:00'})};
   if(action==='logout')return {ok:true,json:async()=>({ok:true})};
   throw Error('unknown action');
  }
 });
 new Script(ui).runInContext(context);
 assert.equal(appended,modal);
 assert.equal(badge.textContent,'비회원');
 assert.equal(nodes.get('#beaguParticipationChallengeLink').hidden,true);
 assert.equal(nodes.get('#beaguParticipationGetLv1').hidden,false);
 assert.equal(nodes.get('#beaguParticipationGetLv2').hidden,false);
 await nodes.get('#beaguParticipationForm').dispatch('submit',{preventDefault(){}});
 // Empty codes are always rejected locally.
 assert.equal(storage.size,0);
 nodes.get('#beaguParticipationCode').value='ABCDEF123456';
 await nodes.get('#beaguParticipationForm').dispatch('submit',{preventDefault(){}});
 assert.equal(storage.get('beagu-level-session-v1'),token);
 assert.equal(badge.textContent,'Lv.'+level);
 assert.equal(nodes.get('#beaguParticipationChallengeLink').hidden,level<2);
 assert.equal(nodes.get('#beaguParticipationGetLv1').hidden,true);
 assert.equal(nodes.get('#beaguParticipationGetLv2').hidden,level>=2);
 assert.equal(nodes.get('#beaguParticipationForm').hidden,level===2);
 assert.ok(events.includes('beagu:participation-authenticated'));
 if(level===1){
  assert.equal(nodes.get('#beaguParticipationCodeLabel').textContent,'회원번호');
  win.handlers['beagu:participation-open'][0]({detail:{targetLevel:2}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('#beaguParticipationSubmit').textContent,'로그인');
  issuedToken='c'.repeat(64);issuedLevel=1;
  nodes.get('#beaguParticipationCode').value='NOTUPGRADED12';
  await nodes.get('#beaguParticipationForm').dispatch('submit',{preventDefault(){}});
  assert.equal(storage.get('beagu-level-session-v1'),token,'Unqualified code must not replace Lv1');
  assert.match(nodes.get('#beaguParticipationMessage').textContent,/기존 인증은 유지/);
 assert.equal(calls.at(-1),'logout','Rejected newly issued token is revoked');
  issuedToken='d'.repeat(64);issuedLevel=2;
  nodes.get('#beaguParticipationCode').value='EARNEDLV2CODE';
  await nodes.get('#beaguParticipationForm').dispatch('submit',{preventDefault(){}});
  assert.equal(storage.get('beagu-level-session-v1'),issuedToken,'Earned code upgrades session');
  assert.equal(badge.textContent,'Lv.2');
  assert.equal(nodes.get('#beaguParticipationForm').hidden,true);
 }
 await nodes.get('#beaguParticipationLogout').dispatch('click');
 assert.equal(storage.size,0);
 assert.ok(events.includes('beagu:participation-logged-out'));
 assert.deepEqual(calls,level===1?['login','verify','verify','login','verify','logout','login','verify','logout','logout']:['login','verify','logout']);
}
await exercise(1);await exercise(2);

// Exercise the actual shared dialog with delayed requests; no live credentials or API writes.
function recoveryHarness({initialLevel='0',initialToken='',respond,welcome=false}={}){
 const nodes=new Map(),storage=new Map(),events=[],calls=[],key='beagu-level-session-v1';
 if(initialToken)storage.set(key,initialToken);
 const selectors=['#beaguParticipationTitle','#beaguParticipationDescription','#beaguParticipationForm',
 '#beaguParticipationCode','#beaguParticipationSubmit','#beaguParticipationMessage','#beaguParticipationRetry',
 '#beaguParticipationDetail','#beaguParticipationCodeLabel','#beaguParticipationTier','#beaguParticipationToggle',
 '[data-beagu-close]','#beaguParticipationLogout','[role="dialog"]','#beaguParticipationChallengeLink',
 '#beaguParticipationGetLv1','#beaguParticipationGetLv2'];
 for(const id of selectors)nodes.set(id,fakeElement());
 const badge=fakeElement('a');badge.dataset.level=initialLevel;
 const modal=fakeElement('div');modal.querySelector=id=>nodes.get(id)||null;
 const body=fakeElement('body'),welcomeDialog=fakeElement('dialog'),welcomeNodes=new Map();
 welcomeDialog.querySelector=id=>{if(!welcomeNodes.has(id))welcomeNodes.set(id,fakeElement());return welcomeNodes.get(id)};
 welcomeDialog.showModal=()=>{welcomeDialog.open=true};welcomeDialog.remove=()=>{};
 welcomeDialog.close=()=>welcomeDialog.dispatch('close',{});
 const document={body,createElement:tag=>tag==='div'?modal:tag==='dialog'?welcomeDialog:fakeElement(tag),
  getElementById:id=>id==='beaguLevelState'?badge:null,querySelectorAll:()=>[],addEventListener(){}};
 const storageAPI={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const window={self:null,top:null,handlers:{},location:{assign:()=>assert.fail('Unexpected redirect')},
  matchMedia:()=>({matches:true}),addEventListener(k,f){(this.handlers[k]??=[]).push(f)},
  dispatchEvent(e){events.push(e);for(const f of this.handlers[e.type]||[])f(e)}};
 window.self=window;window.top=window;
 const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
 const context={document,window,localStorage:storageAPI,sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  AbortController,setTimeout,clearTimeout,CustomEvent:class{constructor(type,o){this.type=type;this.detail=o?.detail}},
  Event:class{constructor(type){this.type=type}},fetch:async(_url,opts)=>{
   const body=JSON.parse(opts.body),token=opts.headers['X-Beagu-Session']||'';
   calls.push({action:body.action,token});return respond({action:body.action,token,body,response});
  }};
 if(welcome)context.HTMLDialogElement=class{showModal(){}};
 new Script(ui).runInContext(createContext(context));
 return {nodes,storage,events,calls,badge,modal,welcomeDialog,window,key,
  submit(){nodes.get('#beaguParticipationCode').value='SYNTHETICCODE123';return nodes.get('#beaguParticipationForm').dispatch('submit',{preventDefault(){}})}};
}
const oldSession='a'.repeat(64),newSession='b'.repeat(64);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
{
 let finishLogout;
 const delayed=new Promise(resolve=>{finishLogout=resolve});
 const h=recoveryHarness({initialLevel:'1',initialToken:oldSession,respond:({action,response})=>
  action==='login'?response(200,{token:newSession}):action==='verify'?response(200,{level:2,provisional:false}):delayed});
 const submitted=h.submit();await settle();
 try{
  assert.equal(h.storage.get(h.key),newSession);
  assert.equal(h.events.filter(e=>e.type==='beagu:participation-authenticated').length,1,
   'A verified upgrade updates protected pages before old-session logout settles');
 }finally{finishLogout({ok:true,status:200,json:async()=>({ok:true})});await submitted;}
}
for(const status of [401,403]){
 const h=recoveryHarness({initialLevel:'checking',initialToken:oldSession,respond:({action,token,response})=>
  action==='verify'&&token===oldSession?response(status,{error:'AUTH_REQUIRED'}):
  action==='login'?response(200,{token:newSession}):action==='verify'?response(200,{level:1}):response(200,{ok:true})});
 h.window.addEventListener('beagu:level-state-change',()=>{
  if(!h.storage.get(h.key)){
   h.window.dispatchEvent({type:'beagu:level-state-updated',detail:{level:0,status:'0'}});
   h.window.dispatchEvent({type:'beagu:participation-logged-out'});
  }
 });
 await h.submit();
 assert.equal(h.storage.get(h.key),newSession,'A stale saved session does not discard the first valid code submission');
 assert.equal(h.calls.filter(x=>x.action==='login').length,1);
}
{
 let rejectOld;
 const pending=new Promise(resolve=>{rejectOld=resolve});
 const h=recoveryHarness({initialLevel:'checking',initialToken:oldSession,respond:({action,token,response})=>
  action==='verify'&&token===oldSession?pending:action==='login'?response(200,{token:newSession}):
  action==='verify'?response(200,{level:1}):response(200,{ok:true})});
 const submitted=h.submit();await settle();
 // The coalesced badge consumer can process the same rejection first.
 h.storage.delete(h.key);
 h.window.dispatchEvent({type:'beagu:level-state-updated',detail:{level:0,status:'0'}});
 h.window.dispatchEvent({type:'beagu:participation-logged-out',detail:{status:401}});
 rejectOld({ok:false,status:401,json:async()=>({error:'AUTH_REQUIRED'})});await submitted;
 assert.equal(h.storage.get(h.key),newSession,'Shared badge expiry does not force a second code submission');
}
for(const change of ['logout','replacement']){
 let finishVerify;
 const pending=new Promise(resolve=>{finishVerify=resolve});
 const h=recoveryHarness({initialLevel:'checking',initialToken:oldSession,respond:()=>pending});
 const submitted=h.submit();await settle();
 if(change==='logout'){
  h.storage.delete(h.key);
  h.window.dispatchEvent({type:'beagu:level-state-updated',detail:{level:0,status:'0'}});
  h.window.dispatchEvent({type:'beagu:participation-logged-out'});
 }else h.storage.set(h.key,newSession);
 finishVerify({ok:false,status:401,json:async()=>({error:'AUTH_REQUIRED'})});await submitted;
 assert.equal(h.storage.get(h.key),change==='logout'?undefined:newSession);
 assert.equal(h.calls.some(x=>x.action==='login'),false,'Late verification cannot undo '+change);
}
{
 const h=recoveryHarness({initialLevel:'checking',initialToken:oldSession,respond:({response})=>response(503,{error:'AUTH_CHECK_UNAVAILABLE'})});
 await h.submit();
 assert.equal(h.storage.get(h.key),oldSession);
 assert.equal(h.calls.some(x=>x.action==='login'),false,'Temporary failure does not discard or bypass an existing session');
}
{
 const h=recoveryHarness({initialLevel:'1',initialToken:oldSession,respond:({action,response})=>
  action==='login'?response(200,{token:newSession}):action==='verify'?response(401,{error:'AUTH_REQUIRED'}):response(200,{ok:true})});
 await h.submit();
 assert.equal(h.storage.get(h.key),oldSession,'A rejected candidate never replaces existing Lv.1');
 assert.equal(h.events.some(e=>e.type==='beagu:participation-authenticated'),false);
 assert.equal(h.calls.some(x=>x.action==='logout'&&x.token===newSession),true,'Unaccepted issued session is cleaned up');
}
{
 let failing=true;
 const h=recoveryHarness({initialLevel:'2',initialToken:oldSession,respond:({response})=>
  failing?response(503,{error:'AUTH_CHECK_UNAVAILABLE'}):response(200,{level:2,provisional:false})});
 await h.badge.dispatch('click',{preventDefault(){}});await settle();
 assert.equal(h.storage.get(h.key),oldSession,'Temporary verification failure keeps the saved session');
 assert.equal(h.nodes.get('#beaguParticipationRetry').hidden,false,'Shared auth has a visible explicit retry');
 assert.equal(h.nodes.get('#beaguParticipationForm').hidden,true,'Unverified level is not presented as a code upgrade');
 assert.doesNotMatch(h.nodes.get('#beaguParticipationDescription').textContent,/인증이 완료/);
 failing=false;await h.nodes.get('#beaguParticipationRetry').dispatch('click',{});
 assert.equal(h.nodes.get('#beaguParticipationRetry').hidden,true);
 assert.match(h.nodes.get('#beaguParticipationDescription').textContent,/Lv\.2 인증이 완료/);
}
{
 const h=recoveryHarness({initialLevel:'2',initialToken:oldSession,respond:({response})=>response(200,{})});
 await h.badge.dispatch('click',{preventDefault(){}});await settle();
 assert.equal(h.storage.get(h.key),oldSession);
 assert.equal(h.nodes.get('#beaguParticipationRetry').hidden,false,'Malformed verification cannot produce Lv.NaN');
 assert.doesNotMatch(h.badge.textContent,/NaN/);
}
{
 const h=recoveryHarness({welcome:true,respond:({action,response})=>
  action==='login'?response(200,{token:newSession}):action==='verify'?response(200,{level:2,provisional:false}):response(200,{firstLevelUp:true})});
 const submitted=h.submit();await settle();
 try{
  assert.equal(h.welcomeDialog.open,true,'Server-issued first-level welcome still appears');
  assert.equal(h.events.filter(e=>e.type==='beagu:participation-authenticated').length,1,
   'Welcome dismissal is not an authentication prerequisite');
 }finally{await h.welcomeDialog.close();await submitted;}
}
console.log('PASS: shared code authentication, first-submit expiry recovery, immediate page sync, visible retry and optional welcome');


{
 let finish;
 const pending=new Promise(resolve=>{finish=resolve});
 const h=recoveryHarness({initialLevel:'2',initialToken:oldSession,respond:()=>pending});
 h.window.dispatchEvent({type:'beagu:level-state-updated',detail:{level:null,status:'error'}});
 await h.badge.dispatch('click',{preventDefault(){}});await settle();
 assert.equal(h.nodes.get('#beaguParticipationForm').hidden,true,'Unconfirmed token cannot show an upgrade form');
 assert.doesNotMatch(h.nodes.get('#beaguParticipationDescription').textContent,/인증이 완료/);
 assert.equal(h.nodes.get('#beaguParticipationChallengeLink').hidden,true);
 assert.ok(h.events.some(e=>e.type==='beagu:level-state-change'),'Opening the modal refreshes shared badge and page recovery listeners');
 finish({ok:true,status:200,json:async()=>({level:2,provisional:false})});await settle();
 assert.match(h.nodes.get('#beaguParticipationDescription').textContent,/Lv\.2 인증이 완료/);
}
for(const result of [{level:'2'},{level:3},null]){
 const h=recoveryHarness({initialLevel:'2',initialToken:oldSession,respond:({response})=>response(200,result)});
 await h.badge.dispatch('click',{preventDefault(){}});await settle();
 assert.equal(h.storage.get(h.key),oldSession);
 assert.equal(h.nodes.get('#beaguParticipationRetry').hidden,false);
 assert.equal(h.nodes.get('#beaguParticipationForm').hidden,true);
}

console.log('PASS: unconfirmed modal, shared recheck and strict response.');
