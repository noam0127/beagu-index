// Regression tests for public school loading, arcade server validation and private RLS.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const cp=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
for(const p of ['js/statistics-directory-v2.js','js/statistics-compare.js','js/level-search.js','js/arcade-school-picker-v1.js']){
  cp.execFileSync(process.execPath,['--check',p],{stdio:'inherit'});
}
const compare=read('js/statistics-directory-v2.js');
const comparison=read('js/statistics-compare.js');
const publicSearch=read('search.html');
const lv1=read('js/level-search.js');
const picker=read('js/arcade-school-picker-v1.js');
const backend=read('supabase/functions/arcade-leaderboard/index.ts');
assert.match(compare,/DIRECTORY_TTL_MS/);
assert.match(compare,/Promise.all\(Array.from/);
assert.match(compare,/snapshotOnly:true/);
assert.match(comparison,/detail.snapshotOnly===true/);
assert.match(comparison,/!detail.snapshotPending/);
assert.match(publicSearch,/renderSchools\(list,count\|\|0\);\s*(?:perfSucceeded=true;\s*)?void \(async\(\)=>/);
assert.match(lv1,/render\(data,count,sortValue,false,true\);\s*perfSucceeded=true;\s*refreshCardAuxiliary\(data,request\);\s*void \(async\(\)=>/);
assert.match(lv1,/if\(!deferAuxiliary\)refreshCardAuxiliary\(list,serial\)/);
assert.match(lv1,/refreshCardPublicData\(data,request\)/);
assert.match(lv1,/if\(!stillCurrent\(\)\)return;/);
assert.match(backend,/const \[rows,annualRows\]=await Promise.all\(\[/);
assert.match(picker,/const requestCache=new Map\(\)/);
assert.match(picker,/if\(cached\)return cached/);
for(const p of ['teacher-run.html','teacher-volleyball.html']){
  assert.match(read(p),/js\/arcade-school-picker-v1\.js\?v=20261218-entry1/);
}
// Inline script syntax checks for the modified public search page.
const block=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let match,checked=0;
while((match=block.exec(publicSearch))){
  if(/\bsrc\s*=/.test(match[1])||!match[2].trim())continue;
  if(/type\s*=\s*["']application\/json/.test(match[1]))continue;
  new vm.Script(match[2],{filename:'search.html script '+(++checked)});
}
assert.ok(checked>0,'search page inline scripts checked');
// Functional comparison directory regression: it must show schools before
// the public percentile JSON has returned.
async function progressive(){
  const events=[],school={school_id:'S123456',school_name:'테스트초등학교',status:'운영'};
  let completeSnapshot;
  const sandbox={
    window:{
      BeaguLoading:{start:()=>1,finish:()=>{}},
      BeaguPublic:{buildIndex:()=>new Map([['S123456',{percentiles:[20,30,40]}]])},
      dispatchEvent:e=>events.push(e.detail)
    },
    document:{getElementById:()=>({textContent:''})},
    CustomEvent:class{constructor(_,init){this.detail=init.detail}},
    sessionStorage:{getItem:()=>null,setItem:()=>{}},
    supabaseClient:{from:()=>({
      select:()=>({
        eq:()=>({
          order:()=>({
            range:()=>Promise.resolve({data:[school],count:1,error:null})
          })
        })
      })
    })},
    fetch:url=>String(url).includes('public-compare-school-directory-v1.json')?
      Promise.reject(new Error('simulate unavailable static snapshot')):
      new Promise(resolve=>{completeSnapshot=()=>resolve({ok:true,json:async()=>({})})}),
    console,Map,Date,Array,Promise,Set
  };
  sandbox.performance={now:()=>100};
  vm.runInNewContext(compare,sandbox);
  for(let i=0;i<12;i++)await Promise.resolve();
  assert.equal(events.length,1);
  assert.equal(events[0].schools[0].school_name,school.school_name);
  assert.equal(events[0].snapshotPending,true);
  completeSnapshot();
  for(let i=0;i<12;i++)await Promise.resolve();
  assert.equal(events.length,2);
  assert.equal(events[1].snapshotOnly,true);
  assert.equal(events[1].snapshotReady,true);
}
// Run the production search orchestration and signed batch with independently
// deferred public fetches. No elapsed-time assertion or production I/O is needed:
// a signed result must paint while the public responses are still unresolved.
const piece=(start,end)=>{
  const a=lv1.indexOf(start),b=lv1.indexOf(end,a);
  assert.ok(a>=0&&b>a,'production source boundaries: '+start);
  return lv1.slice(a,b);
};
const publicLoad=piece('  const loaded = fetch(', '  async function recoverPublicIndex(');
const officialPaint=piece('  function renderOfficial2026(', '  function paintRemoteSchoolDesignation(');
const batchRead=piece('  let pagePercentileGeneration=', '  function yearlyPercentileHistory(');
const auxiliary=piece('  function refreshCardAuxiliary(', '  // R5:');
const searchFresh=piece('  async function searchFresh(reset,entry)', '  // Poll only');
assert.equal((searchFresh.match(/refreshCardAuxiliary\(data,request\)/g)||[]).length,1);
assert.equal((searchFresh.match(/render\(data,count,sortValue/g)||[]).length,1);
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const flush=async()=>{for(let n=0;n<24;n++)await Promise.resolve();};
function replaceable(card,key,node){
  node.replaceWith=next=>{card[key]=replaceable(card,key,next);};return node;
}
function historyNode(){
  const cells=['2023','2024','2025','2026'].map(year=>({dataset:{year},classList:{toggle(name,value){this[name]=value;}}}));
  return {id:'',tabIndex:-1,childNodes:cells,cells,querySelectorAll(){return this.cells;},replaceChildren(...nodes){this.childNodes=nodes;this.cells=nodes;}};
}
function searchCard(school){
  const fields=Object.fromEntries(['student_count','male_teacher_ratio','junior_teacher_ratio','teacher_total'].map(key=>{
    const value={textContent:''},year={textContent:''};
    return [key,{value,year,querySelector:selector=>selector==='.glory-fact-value'?value:selector==='.glory-fact-year'?year:null}];
  }));
  const card={dataset:{schoolId:school.school_id,accessLevel:'2'},fields,heading:{textContent:'',title:''},detail:{hidden:false},selectedYear:'2025'};
  card.facts={querySelector:selector=>fields[selector.match(/data-fact-key="([^"]+)"/)?.[1]]||null};
  card.panel=replaceable(card,'panel',{status:'loading',value:null});
  card.history=replaceable(card,'history',historyNode());
  card.querySelector=selector=>({
    '.glory-facts':card.facts,'.official-school-basics-2026':card.heading,
    '.percentile-panel':card.panel,'.beagu-yearly-percentiles':card.history,
    '.school-detail':card.detail,'.year-tabs button[aria-selected="true"]':{dataset:{year:card.selectedYear}}
  })[selector]||null;
  return card;
}
const createProtectedSearch=new Function('state','searchCard','historyNode',`
  let session='fixture-token',authGeneration=1,viewerTier=2,serial=0,page=0,mode='school',key='session';
  let current2026=new Map(),visiblePageSchools=[],historicalPresenceByYear={},publicIndex=new Map(),publicStaticAvailable=false,publicLoadError=false;
  let officialBasicsIndex=new Map(),honorBatchGeneration=0;
  const LIMIT=20,localStorage={getItem:()=>state.token},document={hidden:false},performance={now:()=>0};
  const memberKey='member',storedToken=()=>localStorage.getItem(key)||localStorage.getItem(memberKey)||'';
  const host={querySelectorAll:()=>state.cards},nodes={searchPanel:{hidden:false},searchInput:{value:'테스트'},resultCount:{},pager:{},results:host};
  const $=id=>nodes[id],console={warn(){},error:err=>{throw err;}};
  const BeaguPublic={buildIndex:data=>new Map([[state.school.school_id,{percentiles:data.percentiles}]])};
  const fetch=()=>state.public.promise;
  ${publicLoad}
  const historicalPresenceReady=state.history.promise.then(()=>{historicalPresenceByYear={'2025':new Set([state.school.school_id])};});
  const basicsReady=state.basics.promise.then(value=>{officialBasicsIndex=new Map([[state.school.school_id,value]]);});
  const window={
    BeaguSchoolMBTI:{decorateCards(){state.aux.mbti++;}},
    BeaguSchoolLikes:{refreshCards(){state.aux.likes++;}},
    BeaguSchoolViewCounts:{refreshCards(){state.aux.views++;}},
    BeaguSchoolGamePoints:{refreshCards(){state.aux.games++;}},
    BeaguHonorUI:{authorizedCards(){},historicalCard(){state.publicPaints++;}},
    BeaguPerf:{record(){}}
  };
  const BeaguSchoolMBTI=window.BeaguSchoolMBTI;
  ${read('js/school-search-card-v1.js')}
  const BeaguSchoolSearchCard={...window.BeaguSchoolSearchCard,updateRecordedYears(card,years){if(years)card.recorded=years;}};
  const percentilePanel=school=>({...current2026.get(school.school_id),status:current2026.get(school.school_id)?.status||'loading',publicValues:publicIndex.get(school.school_id)?.percentiles});
  const yearlyPercentileHistory=()=>historyNode(),sync2026SortPrimary=()=>{},updateRank2026Notice=()=>{};
  const searchHousingIds=()=>[],paintSearchHousing=()=>{};
  const paintRemoteSchoolDesignation=(card,value)=>{card.remote=value;},paintSeptemberParticipation=()=>{};
  const loggedOut=()=>{throw Error('unexpected logout');};
  const checkedRankPage=value=>value,localPublicRank=()=>{throw Error('unexpected local ranking');};
  const api=(action,payload)=>{
    if(action==='ranked_schools')return Promise.resolve({schools:[state.school],total:1});
    if(action!=='percentiles')throw Error('unexpected signed action '+action);
    state.payloads.push(payload);
    return new Promise((resolve,reject)=>state.signed.push({resolve,reject}));
  };
  const recoverPublicIndex=async()=>{state.recoveries++;await state.recovery.promise;publicIndex=new Map([[state.school.school_id,{percentiles:[10,20,30]}]]);};
  ${officialPaint}
  ${batchRead}
  ${auxiliary}
  function render(list){state.renders++;state.cards=list.map(searchCard);for(const card of state.cards)renderOfficial2026(card,null,'LOADING',list[0]);}
  ${searchFresh}
  return {
    run:()=>searchFresh(false,{explicitEnter:false}),
    refresh:()=>loadPagePercentiles([state.school],serial),
    changeAuth(){++authGeneration;++serial;session='next-token';state.token=session;state.cards=[];current2026.clear();},
    value:()=>current2026.get(state.school.school_id)
  };
`);
function protectedFixture(){
  const state={token:'fixture-token',school:{school_id:'S123456',school_name:'테스트초등학교',male_teacher_ratio:12},
    public:deferred(),history:deferred(),basics:deferred(),recovery:deferred(),signed:[],payloads:[],cards:[],renders:0,publicPaints:0,recoveries:0,aux:{mbti:0,likes:0,views:0,games:0}};
  const f=createProtectedSearch(state,searchCard,historyNode);
  f.state=state;
  f.completePublic=()=>{
    state.public.resolve({ok:true,json:async()=>({percentiles:[10,20,30]})});
    state.history.resolve();state.basics.resolve({student_count:600,teacher_total:40});
  };
  return f;
}
const published={values:{S123456:73},official2026:{S123456:{source_year:2026,student_count:500,male_teacher_ratio:47,ratio_basis:'ELEMENTARY_TEACHER_CERTIFIED'}},remoteSchoolDesignations2026:{S123456:'벽지'}};
const expectOneAuxiliary=f=>{
  assert.deepEqual(f.state.aux,{mbti:1,likes:1,views:1,games:1});
  assert.equal(f.state.renders,1,'public hydration never replaces the school cards');
};
async function progressiveProtectedSearch(){
  const fast=protectedFixture();await fast.run();
  assert.equal(fast.state.signed.length,1,'signed read starts before any public response');
  const card=fast.state.cards[0],detail=card.detail,jumpTarget=card.history;
  jumpTarget.id='expanded-history';
  fast.state.signed[0].resolve(published);await flush();
  assert.equal(card.history,jumpTarget,'signed batch preserves the existing jump target');
  assert.equal(card.panel.value,73,'signed result paints while static responses are stalled');
  assert.equal(card.fields.male_teacher_ratio.value.textContent,'47%');
  fast.completePublic();await flush();
  assert.equal(card,fast.state.cards[0]);assert.equal(card.detail,detail);
  assert.equal(card.history,jumpTarget,'public hydration preserves the existing jump target');
  assert.equal(card.history.id,'expanded-history');assert.equal(card.history.cells.find(c=>c.dataset.year==='2025').classList['is-current-year'],true);
  assert.deepEqual(card.panel.publicValues,[10,20,30]);assert.equal(card.panel.value,73);
  assert.equal(card.fields.student_count.value.textContent,'600명');
  assert.equal(card.fields.male_teacher_ratio.value.textContent,'47%','missing public field preserves signed value');
  assert.equal(card.remote,'벽지');assert.equal(fast.state.signed.length,1);expectOneAuxiliary(fast);

  const slow=protectedFixture();await slow.run();slow.completePublic();await flush();
  assert.equal(slow.state.cards[0].panel.status,'loading');assert.equal(slow.state.signed.length,1);
  slow.state.signed[0].resolve(published);await flush();
  assert.equal(slow.state.cards[0].panel.value,73);assert.equal(slow.state.cards[0].fields.student_count.value.textContent,'600명');expectOneAuxiliary(slow);

  for(const outcome of ['withdrawn','failed']){
    const f=protectedFixture();await f.run();
    const newer=f.refresh();
    if(outcome==='withdrawn')f.state.signed[1].resolve({values:{}});else f.state.signed[1].reject(Error('fixture outage'));
    await newer;f.state.signed[0].resolve(published);await flush();
    f.completePublic();await flush();
    const c=f.state.cards[0];
    assert.equal(c.panel.status,outcome==='withdrawn'?'unpublished':'error');
    assert.equal(c.panel.value,undefined);assert.equal(c.remote,undefined);
    assert.equal(c.fields.male_teacher_ratio.value.textContent,'12%','late public hydration cannot replay superseded official data');
    assert.equal(f.state.signed.length,2,'only the explicitly requested fresh batch adds a call');expectOneAuxiliary(f);
  }

  const auth=protectedFixture();await auth.run();auth.changeAuth();
  auth.state.signed[0].resolve(published);auth.completePublic();await flush();
  assert.equal(auth.state.cards.length,0);assert.equal(auth.state.publicPaints,0);assert.equal(auth.value(),undefined);assert.equal(auth.state.signed.length,1);

  const fallback=protectedFixture();await fallback.run();
  fallback.state.public.reject(Error('fixture public file unavailable'));fallback.state.history.resolve();fallback.state.basics.resolve({});await flush();
  assert.equal(fallback.state.recoveries,1);
  fallback.state.signed[0].resolve(published);await flush();
  assert.equal(fallback.state.cards[0].panel.value,73,'signed result does not await public DB recovery');
  fallback.state.recovery.resolve();await flush();
  assert.equal(fallback.state.signed.length,1);assert.equal(fallback.state.cards[0].panel.value,73);expectOneAuxiliary(fallback);

  // showDetails keeps the history section in its jump-link closure. Its own
  // delayed public callback must update the same attached target as the batch.
  const ready=deferred(),detailCard=searchCard(fast.state.school),target=detailCard.history;
  target.id='detail-jump-target';
  const detailHydration=piece('    void loaded.then(()=>{','    approved2026Views.set(host,');
  const jump=new Function('fixture','historyNode',`
    const loaded=fixture.loaded,historySection=fixture.card.history,school={},viewerTier=2;
    let vals=[],currentYear=2026;
    const detailCurrent=()=>true,asPublicPercentiles=()=>[10,20,30],yearlyPercentileHistory=()=>historyNode();
    const markSelectedYear=year=>{fixture.selected=year;},choose=()=>{throw Error('unexpected historical selection');};
    ${detailHydration}
    return ()=>historySection;
  `)({loaded:ready.promise,card:detailCard},historyNode);
  ready.resolve();await flush();
  assert.equal(detailCard.history,target);assert.equal(jump(),detailCard.history);
  assert.equal(target.id,'detail-jump-target');
}
progressive().then(progressiveProtectedSearch).then(()=>console.log('School loading/RLS progressive checks passed: signed/static response order, withdrawal, failure, auth replacement and public recovery'))
  .catch(err=>{console.error(err);process.exitCode=1});
