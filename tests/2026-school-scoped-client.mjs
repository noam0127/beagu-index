import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../school-report.html',import.meta.url),'utf8');
const yearSelectionSource=html.slice(html.indexOf('  function yearData('),html.indexOf('  function client('));
// Include the real domain renderer and reset in each partial school-report VM.
const start26=html.indexOf('  function domainChart26(){'),end26=html.indexOf('  function summaryUI(){',start26);
assert.ok(start26>=0&&end26>start26);
const domainHelpers=html.slice(start26,end26);
const source=[
  domainHelpers,
  html.slice(html.indexOf('  function currentReportAuthProblem('),html.indexOf('  function tierUI(')),
  html.slice(html.indexOf('  const reportAuthLoadingTasks='),html.indexOf('  let restoreAttempt=')),
  html.slice(html.indexOf('  function projectRegistered2026('),html.indexOf('  async function loadJSON('))
].join('\n');
const id='7761038';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const latest=(level=1,extra={})=>({school_id:id,level,scope:'latest',edited2026:true,editedPercentile:72,schoolQuestionResults2026:[{questionId:'Q01',display:'보통'}],...extra});
const history={school_id:id,level:1,scope:'history',historyStatus:'OK',rows:[],schoolQuestionModes:[{year:2025,questionId:'Q01',modeOption:'과거 보기'}],schoolQuestionSelections:[],participationYears:[2025]};
function fixture(tier=1){
  const state={school:{school_id:id,sido:'경기'},reportSerial:1,tier,authLevel:tier,authToken:'fixture-session',requestedTier:tier,years:Object.fromEntries([2023,2024,2025,2026].map(y=>[y,{items:{},percentile:null}])),approvedSummary:{},facilityResults:[],historyStatus:'idle'};
  state.years['2025'].items.Q02={display:'검증된 과거 보기',serverApproved:true};
  state.years['2025'].percentile=51;
  let token=state.authToken;
  const calls=[],renders=[],nodes=new Map();
  const context=vm.createContext({state,yearPanels:new Map(),console:{warn(){}},Object,Array,Number,String,Error,Promise,
    window:{Beagu2026ApprovedResults:{filterResults:rows=>rows,summary:rows=>Object.fromEntries(rows.map(x=>[x.questionId,x.display]))},BeaguHistoricalClosedChoice:(_y,_q,v)=>v},
    geographyComparisonCache:{},canonicalRegion:x=>x,remembered:()=>token,saveToken:t=>{token=t;},
    clearHonorMembership(){},resetHistory(){},clearTierItems(){for(const year of Object.values(state.years))year.items={};},tierUI(){},
    render(){renders.push({latest:state.years['2026'].percentile,history:state.historyStatus});},
    $(key){if(!nodes.has(key))nodes.set(key,{querySelector:()=>null});return nodes.get(key);},
    buildYears:()=>Object.fromEntries([2023,2024,2025].map(y=>[y,{items:{}}])),
    tierCall:async(action,payload)=>{calls.push({action,...payload});return payload.scope==='latest'?latest(tier):history;}
  });
  vm.runInContext(source,context);
  return {state,context,calls,renders,setToken:t=>{token=t;}};
}

for(const tier of [1,2]){
  const f=fixture(tier);
  f.state.domains26={stale:true};
  await f.context.protectedReport(id,true);
  assert.equal(f.state.domains26,null,'latest read drops earlier domain evidence');
  assert.equal(f.calls.length,1);assert.equal(f.calls[0].scope,'latest');
  assert.equal(f.state.years['2026'].percentile,72);
  assert.equal(f.state.years['2025'].items.Q02.display,'검증된 과거 보기');
  assert.equal(f.state.years['2025'].percentile,51,'2026 refresh preserves history');
}
{
  const f=fixture(),held=deferred();
  f.context.tierCall=async(_action,payload)=>{f.calls.push(payload);return payload.scope==='latest'?latest():held.promise;};
  await f.context.protectedReport(id);
  assert.deepEqual(f.calls.map(x=>x.scope),['latest','history']);
  assert.equal(f.renders[0].latest,72,'latest is rendered before history completes');
  held.reject(Error('injected historical timeout'));
  await new Promise(r=>setImmediate(r));
  assert.equal(f.state.historyStatus,'error');assert.equal(f.state.years['2026'].percentile,72);
}
{
  const f=fixture();
  f.context.tierCall=async(_action,payload)=>{f.calls.push(payload);return {...latest(),...history,scope:undefined,edited2026:true,editedPercentile:72,schoolQuestionResults2026:latest().schoolQuestionResults2026};};
  await f.context.protectedReport(id);
  assert.equal(f.calls.length,1,'old Edge full response is reused without a duplicate school request');
  assert.equal(f.state.years['2025'].items.Q01.display,'과거 보기');
}
// A 2026 lookup failure must not hide independently approved historical modes.
// No percentile, summary row or 2026 result is needed to render an older record.
for(const tier of [1,2])for(const status of [undefined,429,503]){
  const f=fixture(tier);
  for(const year of Object.values(f.state.years)){year.items={};year.percentile=null;}
  f.state.years['2026'].items.Q01={display:'stale latest fixture',serverApproved:true};
  f.state.years['2026'].percentile=72;
  f.context.SUPABASE_URL='https://fixture.invalid';
  f.context.fetch=async()=>({ok:true,json:async()=>({rows:[]})});
  f.context.tierCall=async(_action,payload)=>{
    f.calls.push(payload);
    if(payload.scope==='latest')throw Object.assign(Error('injected latest failure'),{status});
    return {...history,level:tier,participationYears:[],schoolQuestionModes:[{year:2024,questionId:'Q01',modeOption:'과거 보기'}]};
  };
  await f.context.protectedReport(id);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(f.calls.map(x=>x.scope),['latest','history'],'failed latest requests historical data once');
  assert.equal(f.state.historyStatus,'ready');
  assert.equal(f.state.years['2024'].items.Q01.display,'과거 보기');
  assert.equal(f.state.years['2024'].percentile,null,'historical presence never invents a percentile');
  assert.equal(f.state.yearLookupError,true,'successful history does not hide the latest outage');
  assert.equal(f.state.years['2026'].percentile,null);
  assert.equal(Object.keys(f.state.years['2026'].items).length,0,'failed latest remains closed');
}
for(const status of [401,403]){
  const f=fixture();
  f.context.tierCall=async(_action,payload)=>{
    f.calls.push(payload);
    throw Object.assign(Error('injected authentication denial'),{status});
  };
  await f.context.protectedReport(id);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(f.calls.map(x=>x.scope),['latest'],'authentication denial must not start historical reads');
  assert.equal(f.state.tier,0);
  assert.equal(f.state.authToken,'');
  assert.ok(Object.values(f.state.years).every(year=>Object.keys(year.items).length===0),'denied sessions lose all protected historical values');
}
for(const change of [f=>{f.state.school={school_id:'7761039'};},f=>{f.state.tier=2;},f=>f.setToken('different-session'),f=>{f.state.reportSerial++;}]){
  const f=fixture(),held=deferred();
  f.context.tierCall=(_action,payload)=>{f.calls.push(payload);return held.promise;};
  const reading=f.context.protectedReport(id);change(f);held.reject(Object.assign(Error('superseded latest failure'),{status:503}));await reading;
  assert.deepEqual(f.calls.map(x=>x.scope),['latest'],'superseded latest failures cannot start history for an obsolete context');
}
for(const change of [f=>{f.state.school={school_id:'7761039'};},f=>{f.state.tier=2;},f=>f.setToken('different-session'),f=>{f.state.reportSerial++;}]){
  const f=fixture(),held=deferred();f.context.tierCall=()=>held.promise;
  const reading=f.context.protectedReport(id,true);change(f);held.resolve(latest());await reading;
  assert.equal(f.state.years['2026'].percentile,null,'stale school/tier/session responses are discarded');
}
{
  const f=fixture(),old=deferred();let count=0;
  f.context.tierCall=()=>++count===1?old.promise:Promise.reject(Error('new release check failed'));
  const oldRead=f.context.protectedReport(id,true);await f.context.protectedReport(id,true);
  old.resolve(latest());await oldRead;
  assert.equal(f.state.yearLookupError,true);assert.equal(f.state.years['2026'].percentile,null,'older success cannot resurrect a failed/newer release check');
}
{
  const f=fixture();await f.context.protectedReport(id,true);
  f.context.tierCall=async()=>latest(1,{editedPercentile:null,schoolQuestionResults2026:[]});
  await f.context.protectedReport(id,true);
  assert.equal(f.state.yearLookupError,false);assert.equal(f.state.years['2026'].approved,false,'genuine empty release is distinct from failure');
  f.context.tierCall=async()=>{throw Error('latest read failed');};await f.context.protectedReport(id,true);
  assert.equal(f.state.yearLookupError,true);assert.equal(f.state.years['2025'].percentile,51);
}
{
  const f=fixture();f.context.tierCall=async()=>latest(1,{school_id:'7761039'});await f.context.protectedReport(id,true);
  assert.equal(f.state.yearLookupError,true);assert.equal(f.state.years['2026'].percentile,null);
  f.state.tier=0;f.calls.length=0;await f.context.protectedReport(id,true);assert.equal(f.calls.length,0);
}

{
  const f=fixture(),old=deferred();let count=0;
  f.context.tierCall=()=>++count===1?old.promise:Promise.reject(Error('new history read failed'));
  const oldRead=f.context.protectedHistory(id);await f.context.protectedHistory(id);
  old.resolve(history);await oldRead;
  assert.equal(f.state.historyStatus,'error','older historical success cannot overwrite newer failure');
}
{
  const search=readFileSync(new URL('../js/level-search.js',import.meta.url),'utf8');
  const part=search.slice(search.indexOf('  const pendingSignedReads='),search.indexOf("  $('loginForm').addEventListener"));
  const held=deferred();
  const ctx=vm.createContext({fetch:()=>held.promise,window:{},localStorage:{getItem:()=> 'fixture-session'},console,Promise,Map,Set,Error,JSON,Number,String,Math,setTimeout});
  vm.runInContext("let serial=1,authGeneration=1,viewerTier=1,session='fixture-session',key='fixture',memberKey='member',storedToken=()=>localStorage.getItem(key)||localStorage.getItem(memberKey)||'',base='endpoint';"+part+";globalThis.changeTier=()=>{viewerTier=2;};",ctx);
  const reading=ctx.api('school',{schoolId:id,scope:'latest'},1);ctx.changeTier();
  held.resolve({ok:true,status:200,json:async()=>latest()});
  await assert.rejects(reading,error=>error.stale===true,'view-level changes invalidate a response even without an auth event');
}

{
  const f=fixture(2),oldEdited=deferred();let fetches=0;
  f.context.SUPABASE_URL='https://fixture.invalid';
  f.context.tierCall=async()=>({...history,level:2});
  f.context.fetch=async()=>++fetches===1?oldEdited.promise:{ok:true,json:async()=>({rows:[{year:2025,values:{P:200}}]})};
  const first=f.context.protectedHistory(id);await new Promise(r=>setImmediate(r));
  await f.context.protectedHistory(id);
  oldEdited.resolve({ok:true,json:async()=>({rows:[{year:2025,values:{P:999}}]})});await first;
  assert.ok(f.state.approvedSummary['2025'].some(x=>x.value==='200'));
  assert.ok(!f.state.approvedSummary['2025'].some(x=>x.value==='999'),'superseded edited history cannot append stale values');
}
{
  // Exercise the real selection and facilities renderer with delayed public profiles.
  const facilityStart=html.indexOf('  function renderSchoolFacilities(){'),facilityEnd=html.indexOf('  function render(){',facilityStart);
  assert.ok(facilityStart>=0&&facilityEnd>facilityStart);
  const clearStart=html.indexOf('  function clearReportEnhancements(){'),clearEnd=html.indexOf('  function renderReportHistoryChart(){',clearStart);
  assert.ok(clearStart>=0&&clearEnd>clearStart);
  const part=[yearSelectionSource,domainHelpers,html.slice(clearStart,clearEnd),html.slice(html.indexOf('  let schoolSelection=0;'),html.indexOf('  function clearHonorMembership(){')),html.slice(facilityStart,facilityEnd)].join('\n');
  const held=deferred(),nodes=new Map(),profiles=[],state={reportSerial:0,demo:false,publicParticipationByYear:{}};
  const node=(tag='div')=>({tag,dataset:{},children:[],attrs:{},replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(){},querySelector:()=>({remove(){},textContent:''})});
  const dockSchools=[];
  const ctx=vm.createContext({state,console,Number,String,Object,Array,encodeURIComponent,URLSearchParams,location:{search:''},
    reportActionDock:{sync(){},prepareLike(schoolId){dockSchools.push(schoolId);}},
    yearPanels:new Map(),$:key=>{if(!nodes.has(key))nodes.set(key,node());return nodes.get(key);},document:{getElementById:()=>null,createElement:node},
    window:{BeaguLoading:{start:()=>null,finish(){}},BeaguSchoolLikes:{create(){},refreshCards(){}},BeaguSchoolSearchCard:{createReportFlag(){},createSubscription:school=>school.school_id},BeaguPublicSchoolBasics2026:{render(){},load(ids){const p=deferred();profiles.push({id:ids[0],...p});return p.promise;}}},
    clearHonorMembership(){},resetHistory(){},tierUI(){},render(){ctx.renderSchoolFacilities();},remembered:()=>'',publicYearDB(){},num:x=>x==null?null:Number(x),
    buildYears:()=>Object.fromEntries([2023,2024,2025,2026].map(y=>[y,{items:{}}])),
    client:()=>({from:()=>({select(){return this;},eq(){return this;},maybeSingle:()=>held.promise})})});
  vm.runInContext(readFileSync(new URL('../js/school-facilities-v11126.js',import.meta.url),'utf8'),ctx);
  vm.runInContext(part,ctx);
  const flush=()=>new Promise(r=>setImmediate(r));
  const scaleIds=()=>Array.from(nodes.get('reportFacilities').children.flatMap(section=>section.children.filter(x=>x.tag==='ul').flatMap(grid=>grid.children.map(tile=>tile.dataset.facilityKey))));
  const oldLookup=ctx.selectSchoolById(id);
  ctx.showSchool({school_id:'7761039',school_name:'new'},ctx.buildYears());
  held.resolve({data:{school_id:id,school_name:'old'},error:null});await oldLookup;
  assert.equal(state.school.school_id,'7761039','direct search selection invalidates an older URL lookup');
  assert.deepEqual(nodes.get('reportSubscription').children,['7761039'],'subscription stays on selected school');
  assert.deepEqual(dockSchools,['7761039'],'stale lookups cannot rebind dock actions to the old school');
  ctx.location.search='?school_id='+id+'&year=2024';
  ctx.showSchool({school_id:id,school_name:'explicit year'},ctx.buildYears());
  assert.equal(state.selected,2024);assert.equal(state.selectedExplicit,true,'a valid year URL remains explicit across school initialization');
  assert.equal(profiles.length,2);
  profiles[1].resolve({[id]:{source_year:2026,student_count:800}});await flush();
  assert.deepEqual(scaleIds(),['large'],'the current public profile is rendered by the actual school scale component');
  profiles[0].resolve({'7761039':{source_year:2026,student_count:60}});await flush();
  assert.equal(state.facilityProfile.student_count,800,'stale public profile cannot replace the newly selected school');
  assert.deepEqual(scaleIds(),['large'],'late profile never changes the visible school badge');
  ctx.showSchool({school_id:'7761040',school_name:'third'},ctx.buildYears());
  assert.equal(state.facilityProfile,null,'school switch clears previous profile immediately');
  assert.deepEqual(scaleIds(),[],'school switch clears old badge before network returns');
  profiles[2].reject(Error('injected public profile error'));await flush();
  assert.equal(state.facilityProfile,null);
  assert.equal(nodes.get('reportFacilities').hidden,true,'failed public profile never fabricates small school');
}
// Run the actual default-year selector with record-only schools and late assets.
{
  const state={school:{school_id:id},tier:1,demo:false,selected:2026,selectedExplicit:false,
    publicParticipationByYear:{2024:new Set([id])},participationYears:[],approvedSummary:{},
    years:Object.fromEntries([2023,2024,2025,2026].map(y=>[y,{items:{},percentile:null,approved:false}]))};
  const ctx=vm.createContext({state,window:{},Set,Number,String,Object,Array,num:v=>v==null?null:Number(v)});
  vm.runInContext(readFileSync(new URL('../js/school-search-card-v1.js',import.meta.url),'utf8'),ctx);
  vm.runInContext(yearSelectionSource,ctx);
  ctx.selectDefaultReportYear();assert.equal(state.selected,2024,'2024-only record is selected without a percentile');
  state.publicParticipationByYear[2025]=new Set([id]);
  ctx.selectDefaultReportYear();assert.equal(state.selected,2025,'a later recorded year wins before explicit selection');
  state.years[2026].approved=true;
  ctx.selectDefaultReportYear();assert.equal(state.selected,2026,'published current-year questions take precedence without requiring a score');
  state.selected=2023;state.selectedExplicit=true;
  ctx.selectDefaultReportYear();assert.equal(state.selected,2023,'late current/history data cannot move an explicit year');
  state.selectedExplicit=false;state.years[2026].approved=false;state.publicParticipationByYear={};
  state.years[2024].items.Q01={display:'approved mode',serverApproved:true};
  ctx.selectDefaultReportYear();assert.equal(state.selected,2024,'approved modes are enough when the public presence file is delayed');
  state.years[2025].percentile=0;
  ctx.selectDefaultReportYear();assert.equal(state.selected,2025,'zero is a real percentile');
  state.years[2025].percentile=null;state.years[2024].items={};
  state.approvedSummary[2023]=[{label:'approved summary',value:'12'}];
  ctx.selectDefaultReportYear();assert.equal(state.selected,2023,'approved summaries count as historical results');
  state.tier=0;state.publicParticipationByYear[2024]=new Set([id]);
  state.years[2025].items.Q01={display:'protected fixture',serverApproved:true};
  state.years[2026].approved=true;
  ctx.selectDefaultReportYear();assert.equal(state.selected,2024,'anonymous selection uses public history and ignores protected modes/current-year results');
  assert.deepEqual(Array.from(ctx.recordedReportYears()),[2024]);
}
{
  const box={classList:{toggle(){}},innerHTML:''};
  const state={tier:1,demo:false,selected:2025,historyStatus:'partial',historyErrors:{officialNumbers:'COMPARISON_DATA_UNAVAILABLE'},approvedSummary:{2025:[{group:'편집본 공식 학교정보',label:'교원 수',value:'10명',comparisonKind:'average'}]}};
  const ctx=vm.createContext({state,$:()=>box,Set,Map,Array,Object,escapeHTML:x=>x,isSchoolOverviewRepeat:()=>false,normalizedOverviewLabel:x=>x,schoolBenchmark:()=>'',formatOfficialFact:(_x,v)=>v,window:{}});
   const facilities=readFileSync(new URL('../js/school-facilities-v11126.js',import.meta.url),'utf8');
   const viceStart=facilities.indexOf('const viceLabel='),viceEnd=facilities.indexOf('function viceValue(',viceStart);
   assert.ok(viceStart>=0&&viceEnd>viceStart,'use actual school scale fact classifier');
   vm.runInContext(facilities.slice(viceStart,viceEnd)+';window.BeaguSchoolFacilities={isVicePrincipalFact};',ctx);
  vm.runInContext(domainHelpers+html.slice(end26,html.indexOf('  function clearTierItems(){')),ctx);ctx.summaryUI();
  assert.ok(box.innerHTML.includes('조회 실패'));assert.ok(!box.innerHTML.includes('비교 자료 없음'),'comparison failure is never relabeled as no data');
   state.approvedSummary[2025].push({group:'편집본 공식 학교정보',label:'교감 수(2025)',factKey:'vice_principals',value:'2명'});
   ctx.summaryUI();assert.ok(!box.innerHTML.includes('교감 수(2025)'),'vice principal fact moved out of yearly summary');
   assert.ok(box.innerHTML.includes('교원 수'),'unrelated official data is preserved');
}

{
  // Exercise the actual search detail closure: lazy historical loading and a
  // latest-only refresh must not replace the historical arrays it captured.
  class Node{
    constructor(tag,cls='',value=''){Object.assign(this,{tag,className:cls,textContent:value,children:[],events:{},dataset:{},attrs:{},hidden:false,isConnected:true,classList:{toggle(){},add(){}}});}
    append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
    prepend(...nodes){for(const n of nodes)n.parent=this;this.children.unshift(...nodes);}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}
    setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];}
    addEventListener(k,v){this.events[k]=v;}
    querySelector(q){return this.children.find(x=>q==='.'+x.className)||null;}
    querySelectorAll(){return [];}
    closest(){return null;}
  }
  const make=(tag,cls,value)=>new Node(tag,cls,value),host=make('div','school-detail'),draws=[],calls=[],syncs=new WeakMap();
  const search=readFileSync(new URL('../js/level-search.js',import.meta.url),'utf8');
  const part=search.slice(search.indexOf('  function showDetails('),search.indexOf('  function render(list',search.indexOf('  function showDetails(')));
  const held=deferred();
  const ctx=vm.createContext({make,serial:1,authGeneration:1,session:'fixture-session',key:'fixture',memberKey:'member',storedToken:()=>'fixture-session',localStorage:{getItem:()=> 'fixture-session'},window:{},YEARS:[2023,2024,2025,2026],loaded:held.promise,
    URLSearchParams,location:{search:''},historicalPresenceByYear:{},historicalPresenceReady:held.promise,valid2026:v=>typeof v==='number'&&v>=0&&v<=100,
    asPublicPercentiles:()=>[1,2,3],yearlyPercentileHistory:()=>make('section','beagu-yearly-percentiles'),current2026:new Map([[id,{status:'published'}]]),approved2026Views:syncs,
    renderYear:(_host,year,rows,_pv,_id,modes,_school,_comparison,status,_selections,results)=>draws.push({year,rows,modes,status,results}),
    loadGeographyComparisons:async()=>({}),loggedOut:()=>assert.fail('unexpected logout'),
    api:async(_action,payload)=>{calls.push(payload);return {...history,rows:[{year:2025,summary:{metrics:[{label:'historical fixture',value:'15'}]}}]};}});
  vm.runInContext(part,ctx);ctx.showDetails(host,undefined,{school_id:id},undefined,undefined,latest().schoolQuestionResults2026,1,latest());
  assert.equal(draws.at(-1).year,2026);assert.equal(calls.length,0,'opening latest never requests historical comparisons');
  const section=host.children.find(n=>n.className==='detail beagu-history-detail'),tabs=section.children.find(n=>n.className==='year-tabs');
  tabs.children.find(n=>n.dataset.year==='2025').events.click();await new Promise(r=>setImmediate(r));
  assert.equal(calls.length,1);assert.equal(calls[0].scope,'history');assert.equal(draws.at(-1).rows[0].summary.metrics[0].value,'15');
  syncs.get(host)(latest(1,{editedPercentile:null,schoolQuestionResults2026:[]}),false);
  tabs.children.find(n=>n.dataset.year==='2025').events.click();
  assert.equal(draws.at(-1).rows[0].summary.metrics[0].value,'15','latest refresh retains historical closure data');
  tabs.children.find(n=>n.dataset.year==='2026').events.click();assert.equal(draws.at(-1).results.length,0);
  syncs.get(host)(latest(),false);syncs.get(host)(null,true);
  tabs.children.find(n=>n.dataset.year==='2025').events.click();tabs.children.find(n=>n.dataset.year==='2026').events.click();
  assert.equal(draws.at(-1).status,'error');assert.equal(draws.at(-1).results.length,0,'tab switching cannot revive failed/withdrawn latest answers');
}

{
  const f=fixture(2);f.context.SUPABASE_URL='https://fixture.invalid';
  f.context.tierCall=async()=>({...history,level:2});f.context.fetch=async()=>({ok:false,status:401});
  await f.context.protectedHistory(id);
  assert.equal(f.state.tier,0);assert.equal(f.state.authToken,'','historical supplemental auth failure cannot be ignored as optional data failure');
}

// Execute the real initializer with unresolved auxiliary assets: school selection
// and signed restoration must complete without waiting for any of those assets.
{
  const events=[],held=deferred(),state={};
  const initialize=html.slice(html.indexOf('  async function initialize(){'),html.indexOf('  function selectReportPanel('));
  const ctx=vm.createContext({state,params:new URLSearchParams('school_id='+id),JSON,Number,
    document:{documentElement:{classList:{remove(){}}},getElementById:()=>({textContent:'{"years":{}}'})},
    window:{BeaguLoading:{start:()=>null,finish(){}}},bind(){},questionCatalogDB(){},
    selectSchoolById:async()=>events.push('school'),render(){},
    loadPublicReportAssets:()=>{events.push('auxiliary');return held.promise;},
    restoreReportTier:async()=>events.push('signed'),$:()=>({})});
  vm.runInContext(initialize,ctx);await ctx.initialize();
  assert.deepEqual(events,['school','auxiliary','signed']);
}
// Run the actual public-year reader with independent delayed transports. Only
// simultaneous public 2025 reads may be shared across an authentication restore.
{
  const part=html.slice(html.indexOf('  const pendingPublic2025Reads='),html.indexOf('  async function questionCatalogDB('));
  function publicFixture(tier=1){
    const state={tier,reportSerial:1,school:{school_id:id},years:Object.fromEntries([2023,2024,2025,2026].map(y=>[y,{percentile:null}]))};
    state.years['2026'].percentile=72;
    const calls=[],queues={beagu_school_report_yearly:[],beagu_2025_empirical_percentiles:[]};let renders=0;
    const ctx=vm.createContext({state,Map,Promise,Number,String,console:{warn(){}},num:v=>v==null?null:Number(v),render:()=>renders++,
      client:()=>({from(table){
        const request={table,filters:{}};
        const run=()=>{calls.push(request);const response=queues[table]?.shift();assert.ok(response,'unexpected public request: '+table);return response.promise;};
        return {select(){return this;},eq(k,v){request.filters[k]=v;return this;},in:run,maybeSingle:run};
      }})});
    vm.runInContext(part,ctx);
    const enqueue=table=>{const pending=deferred();queues[table].push(pending);return pending;};
    return {state,calls,ctx,enqueue,renders:()=>renders};
  }
  {
    const f=publicFixture(),yearly=f.enqueue('beagu_school_report_yearly'),ranked=f.enqueue('beagu_2025_empirical_percentiles');
    const reading=f.ctx.publicYearDB(id);await Promise.resolve();
    assert.equal(f.calls.length,2,'2025 read starts while yearly read remains unresolved');
    ranked.resolve({data:{national_percentile:61},error:null});
    yearly.resolve({data:[{survey_year:2024,percentile:44}],error:null});await reading;
    assert.equal(f.state.years['2024'].percentile,44);assert.equal(f.state.years['2025'].percentile,61);
    assert.equal(f.state.years['2026'].percentile,72,'public reads never modify the signed 2026 projection');
    assert.ok(f.calls.every(c=>c.filters.publication_status==='PUBLISHED'));
  }
  {
    const f=publicFixture(0),ranked=f.enqueue('beagu_2025_empirical_percentiles');
    const anonymous=f.ctx.publicYearDB(id);await Promise.resolve();
    f.state.reportSerial++;f.state.tier=1;
    const yearly=f.enqueue('beagu_school_report_yearly'),restored=f.ctx.publicYearDB(id);await Promise.resolve();
    assert.equal(f.calls.filter(c=>c.table==='beagu_2025_empirical_percentiles').length,1,'authentication restore shares the unfinished public request');
    yearly.resolve({data:[],error:null});ranked.resolve({data:{national_percentile:61},error:null});await Promise.all([anonymous,restored]);
    assert.equal(f.renders(),1,'the superseded anonymous reader cannot redraw the authenticated state');
    f.state.reportSerial++;f.state.tier=0;f.state.years['2025'].percentile=null;
    const fresh=f.enqueue('beagu_2025_empirical_percentiles'),reading=f.ctx.publicYearDB(id);await Promise.resolve();
    assert.equal(f.calls.filter(c=>c.table==='beagu_2025_empirical_percentiles').length,2,'completed public data is not cached');
    fresh.resolve({data:null,error:null});await reading;
    assert.equal(f.state.years['2025'].percentile,null,'a withdrawn public value is not replayed');
  }
  for(const change of [f=>f.state.reportSerial++,f=>f.state.school={school_id:'7761039'}]){
    const f=publicFixture(0),ranked=f.enqueue('beagu_2025_empirical_percentiles');
    const reading=f.ctx.publicYearDB(id);await Promise.resolve();change(f);
    ranked.resolve({data:{national_percentile:61},error:null});await reading;
    assert.equal(f.state.years['2025'].percentile,null);assert.equal(f.renders(),0,'stale public responses cannot repaint a different context');
  }
  {
    const f=publicFixture(0),failed=f.enqueue('beagu_2025_empirical_percentiles');
    const first=f.ctx.publicYearDB(id);await Promise.resolve();failed.reject(Error('temporary public read failure'));await first;
    assert.equal(f.state.historicalLookupError,true);
    const fresh=f.enqueue('beagu_2025_empirical_percentiles'),second=f.ctx.publicYearDB(id);await Promise.resolve();
    assert.equal(f.calls.length,2,'a failed in-flight read is removed before retry');
    fresh.resolve({data:{national_percentile:62},error:null});await second;
    assert.equal(f.state.historicalLookupError,false);assert.equal(f.state.years['2025'].percentile,62);
  }
}
console.log('PASS: scoped school clients preserve latest/history, reject stale responses, share only unfinished public reads, and initialize independently');

// DEV-0612: verify new recommendation access rules and delayed responses in existing CI.
{
 const {default:testDiscovery}=await import('./school-discovery-v1.cjs');
 const {readFileSync}=await import('node:fs');
 console.log('PASS school discovery:',await testDiscovery(readFileSync(new URL('../js/school-discovery-v1.js',import.meta.url),'utf8')),'assertions');
}

{
 const {default:testFeed}=await import('./today-school-feed-v1.cjs');
 const {readFileSync}=await import('node:fs');
 console.log('PASS today-school-feed:',await testFeed(readFileSync(new URL('../js/today-school-feed-v1.js',import.meta.url),'utf8')),'assertions');
}
