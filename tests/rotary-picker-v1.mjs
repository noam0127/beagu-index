import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=fs.readFileSync(new URL('../js/beagu-rotary-picker-v1.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../styles/beagu-rotary-picker-v1.css',import.meta.url),'utf8');
new vm.Script(root);
const helper=root.slice(root.indexOf('  const wrap='),root.indexOf('  function button('));
const result=vm.runInNewContext(helper+';JSON.stringify([positions(4,3),positions(4,0),positions(3,1),positions(2,0),positions(1,0),wrap(-1,4),wrap(4,4)])');
assert.deepEqual(JSON.parse(result),[['next','off','previous','center'],['center','next','off','previous'],['previous','center','next'],['center','next'],['center'],3,0]);
assert.match(root,/touch-action|pointercancel/);
assert.match(root,/select\.dispatchEvent\(new Event\('change'/);
assert.match(root,/e\.defaultPrevented/);
assert.match(root,/articles\.forEach|for\(const a of articles\)/);
assert.match(css,/touch-action:pan-y/);
assert.match(css,/\.beagu-rotary-arrow\s*\{\s*position:relative;z-index:2;/);
assert.match(css,/prefers-reduced-motion:reduce/);
for(const name of ['school-report.html','survey.html','levels.html','statistics.html']){
 const html=fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
 assert.equal((html.match(/beagu-rotary-picker-v1\.js/g)||[]).length,1);
 assert.equal((html.match(/beagu-rotary-picker-v1\.css/g)||[]).length,1);
}
assert.match(fs.readFileSync(new URL('../school-report.html',import.meta.url),'utf8'),/BeaguRotary\?\.clearButtons/);
const flowReport=fs.readFileSync(new URL('../school-report.html',import.meta.url),'utf8');
if(flowReport.includes('data-detail-access="compact"')){assert.match(root,/tier\.dataset\.detailAccess!=='compact'/);assert.doesNotMatch(flowReport,/BeaguRotary\?\.attachButtons\(\$\('tierSelector'\)/);}
else assert.match(flowReport,/BeaguRotary\?\.attachButtons\(\$\('tierSelector'\),\{kind:'level'\}\)/);
assert.match(css,/rotateY\(27deg\) scaleX\(\.92\)/);
console.log('rotary picker structural and circular-position checks passed');

// Run actual shared picker code in a minimal event/DOM model, not a browser.
function eventChecks(root,assert){
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.hidden=false;this.disabled=false;this.handlers={};this.textContent='';this.parentNode=null;this.classList={add(){},toggle(){}};this.style={setProperty(){},removeProperty(){}};}
  get isConnected(){return !!this.parentNode;}
  append(...nodes){for(const n of nodes){if(n.parentNode)n.parentNode.children.splice(n.parentNode.children.indexOf(n),1);n.parentNode=this;this.children.push(n);}}
  before(n){const p=this.parentNode;n.parentNode=p;p.children.splice(p.children.indexOf(this),0,n);}
  after(n){const p=this.parentNode;n.parentNode=p;p.children.splice(p.children.indexOf(this)+1,0,n);}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  addEventListener(k,fn,capture=false){(this.handlers[k]??=[]).push({fn,capture})}
  emit(k,opts={}){const e={target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){this.stopped=true},...opts};for(const h of this.handlers[k]||[]){h.fn(e);if(e.stopped)break;}return e;}
  click(){if(!this.disabled)this.emit('click',{detail:0});}
  focus(){this.focused=true}
  setPointerCapture(i){this.capture=i}
  hasPointerCapture(i){return this.capture===i}
  releasePointerCapture(){this.capture=null}
  closest(){return null}
  querySelector(){return this.children.find(b=>b.getAttribute('aria-pressed')==='true')||null}
  dispatchEvent(e){this.emit(e.type,e)}
 }
 const document={readyState:'loading',createElement:t=>new Element(t),addEventListener(){},querySelectorAll:()=>[]};
 const window={matchMedia:()=>({matches:true})};
 const perf={now:()=>100};
 class FakeEvent{constructor(type,opts){this.type=type;Object.assign(this,opts)}}
 new Function('document','window','performance','Event',root)(document,window,perf,FakeEvent);
 const api=window.BeaguRotary,host=new Element('div'),group=new Element('div');
 host.append(group);let chosen=3,calls=0;
 const years=['2023','2024','2025','2026'].map((y,i)=>{const b=new Element('button');b.dataset.year=y;b.textContent=y;b.addEventListener('click',()=>{calls++;chosen=i;sync()});return b});
 function sync(){years.forEach((b,i)=>b.setAttribute('aria-selected',String(i===chosen)));api.attachButtons(group)}
 group.append(...years);sync();
 const shell=host.children[0],prev=shell.children[0],next=shell.children[2];
 assert.equal(years[3].dataset.rotaryPos,'center');
 next.click();assert.equal(chosen,0);assert.equal(calls,1);
 prev.click();assert.equal(chosen,3);assert.equal(calls,2);
 group.emit('keydown',{key:'ArrowLeft',target:years[3]});assert.equal(chosen,2);
 function pointer(type,x,y){return group.emit(type,{pointerType:'touch',pointerId:1,isPrimary:true,button:0,clientX:x,clientY:y})}
 pointer('pointerdown',150,100);pointer('pointermove',105,102);
 // Real touch transfers implicit pointer capture from the child to the track.
 group.emit('lostpointercapture',{pointerId:1,target:years[2]});
 pointer('pointerup',90,103);assert.equal(chosen,3);assert.equal(calls,4);
 const blocked=group.emit('click',{detail:1});assert.equal(blocked.defaultPrevented,true);
 pointer('pointerdown',150,100);pointer('pointermove',145,160);pointer('pointerup',140,185);assert.equal(chosen,3);assert.equal(calls,4);
 pointer('pointerdown',150,100);pointer('pointermove',100,100);pointer('pointercancel',90,100);assert.equal(chosen,3);assert.equal(calls,4);
 pointer('pointerdown',150,100);pointer('pointermove',136,100);pointer('pointerup',130,100);assert.equal(chosen,3);
 pointer('pointerdown',150,100);pointer('pointermove',100,100);group.emit('lostpointercapture',{pointerId:1,target:group});pointer('pointerup',90,100);assert.equal(chosen,3);assert.equal(calls,4);
 group.hidden=true;sync();assert.equal(shell.hidden,true);group.hidden=false;sync();assert.equal(shell.hidden,false);
 api.clearButtons(group);assert.equal(shell.hidden,true);sync();assert.equal(shell.hidden,false);
 const select=new Element('select');select.options=[{value:'2023',textContent:'2023년'},{value:'2024',textContent:'2024년',disabled:true},{value:'2025',textContent:'2025년'}];select.value='2025';select.dataset.rotaryKey='mock';host.append(select);
 let changed=0;select.addEventListener('change',()=>{changed++});api.attachSelect(select);
 const nativeShell=host.children[host.children.length-1],nativeGroup=nativeShell.children[1];
 assert.equal(select.hidden,true);assert.equal(nativeGroup.children.length,2);
 nativeShell.children[2].click();assert.equal(select.value,'2023');assert.equal(changed,1);
 nativeShell.children[0].click();assert.equal(select.value,'2025');assert.equal(changed,2);
 return 'actual handler mock: arrows, wrap, keyboard, swipe, vertical scroll, cancel, threshold, click suppression, hide/restore, disabled native options and single change';
}

console.log(eventChecks(root,assert));

// Detail rail controller: selection policy and actual event handlers in a
// minimal DOM model. No production requests, token state or hidden clicks.
const flowSource=fs.readFileSync(new URL('../js/beagu-detail-rails-v1.js',import.meta.url),'utf8');
const flowModule={exports:{}};new Function('module',flowSource)(flowModule);
const flow=flowModule.exports;
const a={hash:'#reportSchoolBasics',dataset:{}},b={hash:'#reportHistory',dataset:{locked:'true'}},c={hash:'#schoolAiTools',dataset:{locked:'true'}},d={hash:'#reportSimilarSchools',dataset:{}};
assert.equal(flow.adjacent([a,b,c,d],0,1,x=>flow.isAutoAllowed('navigation',x)),2);
assert.equal(flow.adjacent([a,b,c,d],2,-1,x=>flow.isAutoAllowed('navigation',x)),0);
assert.equal(flow.adjacent([a,b,c,d],3,1,()=>true),-1);
assert.equal(flow.adjacent([a,b,c,d],3,1,()=>true,true),0);
assert.equal(flow.adjacent([a,b,c,d],0,-1,()=>true,true),3);
assert.equal(flow.adjacent([a,b,c,d],0,1,x=>flow.isAutoAllowed('navigation',x),true),2);
assert.equal(flow.adjacent([a,b,c,d],0,1,()=>false,true),-1);
assert.deepEqual(flow.rotaryPositions(4,0),['center','next','far','previous']);
assert.deepEqual(flow.rotaryPositions(4,3),['next','far','previous','center']);
assert.deepEqual(flow.rotaryPositions(3,1),['previous','center','next']);
assert.deepEqual(flow.rotaryPositions(2,0),['center','next']);
assert.equal(flow.isAutoAllowed('filter',b),true);
assert.equal(flow.isAutoAllowed('navigation',{...b,dataset:{locked:'false'}}),true);
assert.equal(flow.wheelDelta({deltaMode:1,deltaX:0,deltaY:-3}),-48);
assert.equal(flow.wheelDelta({deltaMode:0,deltaX:75,deltaY:12}),75);
function exerciseDetailRail(source,mobile=false,kind='navigation'){
 let time=1000,active=0,calls=[],capture=null;
 const group={dataset:{detailRail:kind},children:[],clientWidth:180,scrollWidth:340,scrollLeft:0,handlers:{},style:{setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn)},
  getBoundingClientRect(){return {left:0,width:180}},
  scrollTo(o){this.scrollLeft=o.left},
  setPointerCapture(id){capture=id},hasPointerCapture(id){return capture===id},releasePointerCapture(){capture=null}
 };
 const links=[a,b,c,d].map((x,i)=>({...x,hidden:false,disabled:false,matches:()=>true,
  getAttribute:k=>k===(kind==='navigation'?'aria-expanded':'aria-pressed')?String(active===i):null,
  getBoundingClientRect:()=>({left:85*i-group.scrollLeft,width:85}),
  click(){calls.push(i);active=i},focus(){}
 }));
 group.children=links;
 const m={exports:{}};new Function('module','performance','window',source)(m,{now:()=>time},{matchMedia:()=>({matches:mobile,addEventListener(){}})});
 m.exports.mount(group);m.exports.mount(group);
 const emit=(type,opts={})=>{let prevented=false;const e={target:group,detail:1,deltaX:0,deltaY:0,deltaMode:0,cancelable:true,pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:150,clientY:100,preventDefault(){prevented=true},stopImmediatePropagation(){},...opts};for(const fn of group.handlers[type]||[])fn(e);return prevented};
 if(kind==='feed'){
  assert.equal(group.dataset.detailRotary,'true');assert.equal(links[0].dataset.detailPosition,'center');assert.equal(links[3].dataset.detailPosition,'previous');
  emit('wheel',{deltaY:-120});assert.equal(active,3,'desktop feed wheel wraps backward');time+=500;emit('wheel',{deltaY:120});assert.equal(active,0,'desktop feed wheel wraps forward');
  emit('pointerdown',{pointerType:'mouse'});emit('pointermove',{pointerType:'mouse',clientX:70});emit('pointerup',{pointerType:'mouse',clientX:65});assert.equal(active,1,'home desktop mouse drag selects');assert.equal(emit('click'),true,'drag ghost click suppressed');
  emit('pointerdown');emit('pointermove',{clientX:220});emit('pointerup',{clientX:225});assert.equal(active,0,'touch drag selects');
  emit('keydown',{key:'ArrowLeft',target:links[0]});assert.equal(active,3,'keyboard wraps');
  group.children=[];m.exports.sync(group);assert.equal(group.dataset.detailRotary,undefined,'empty feed clears rotary state');group.children=links;active=0;m.exports.sync(group);assert.equal(group.dataset.detailRotary,'true');assert.equal(links[0].dataset.detailPosition,'center');return;
 }
 if(mobile){
  assert.equal(group.dataset.detailRotary,'true');assert.equal(links[0].dataset.detailPosition,'center');assert.equal(links[3].dataset.detailPosition,'previous');
  emit('pointerdown');emit('pointermove',{clientX:220});assert.ok(group.style['--beagu-detail-drag']);emit('pointerup',{clientX:225});assert.equal(active,3,'right drag wraps basics to last');assert.equal(links[3].dataset.detailPosition,'center');assert.equal(group.style['--beagu-detail-drag'],undefined);
  emit('pointerdown');emit('pointermove',{clientX:70});emit('pointerup',{clientX:65});assert.equal(active,0,'left drag wraps last to basics');
  emit('pointerdown');emit('pointermove',{clientX:70});emit('pointerup',{clientX:65});assert.equal(active,2,'mobile drag skips locked history');assert.equal(emit('click'),true);emit('pointerdown',{pointerType:'mouse'});assert.equal(emit('click'),false,'deliberate mouse press not mistaken for ghost click');
  emit('pointerdown');emit('pointermove',{clientX:70});emit('pointercancel',{clientX:65});assert.equal(active,2,'canceled drag never activates');assert.equal(group.style['--beagu-detail-drag'],undefined);
  emit('pointerdown');emit('pointermove',{clientY:170});emit('pointerup',{clientY:180});assert.equal(active,2,'vertical scroll remains native');return;
 }
 assert.equal(emit('wheel',{deltaY:120}),true);assert.equal(active,2);
 assert.equal(emit('wheel',{deltaY:120}),true);assert.deepEqual(calls,[2]);
 time+=500;emit('wheel',{deltaY:120});assert.equal(active,3);
 assert.equal(emit('wheel',{deltaY:120}),true,'short momentum tail stops at the last tab');
 time+=350;assert.equal(emit('wheel',{deltaY:120}),false,'new gesture returns normal page scroll at end');
 emit('wheel',{deltaY:-120,ctrlKey:true});assert.equal(active,3);
 time+=20;emit('wheel',{deltaY:-120});assert.equal(active,2,'reverse immediately');
 time+=20;emit('wheel',{deltaY:120});assert.equal(active,3,'quick reverse is not blocked by cooldown');
 time+=500;emit('pointerdown');emit('pointermove',{clientX:200});emit('lostpointercapture',{target:links[3]});emit('pointerup',{clientX:215});assert.equal(active,2);
 assert.equal(emit('click'),true,'ghost click suppressed');
 emit('pointerdown');emit('pointermove',{clientX:150,clientY:160});emit('pointerup',{clientY:180});assert.equal(active,2);
 emit('keydown',{key:'ArrowLeft',target:links[2]});assert.equal(active,2,'locked tab focused but never activated automatically');
 emit('keydown',{key:'Home',target:links[1]});assert.equal(active,0);
 assert.deepEqual(calls,[2,3,2,3,2,0]);
}
exerciseDetailRail(flowSource);
exerciseDetailRail(flowSource,true);
exerciseDetailRail(flowSource,false,'feed');
console.log('PASS detail rails: wheel, touch, keyboard, locked skip, boundary release and duplicate suppression');

// Restore only server-verified access, coalesce concurrent checks and reject
// stale/expired/provisional sessions. Badge events never grant access directly.
async function exerciseReportSync(report,assert){
 const begin=report.indexOf('  function verifiedReportTier(auth){');
 const end=report.indexOf('  async function chooseTier(level){',begin);
 const raw=report.slice(begin,end);
 const verify=raw.slice(0,raw.indexOf('  const reportAuthLoadingTasks'));
 const restore=raw.slice(raw.indexOf('  let restoreAttempt=0,reportRestorePending=null;'));
 let token='a'.repeat(64),requests=0,pending=[],choices=[],failures=[],clears=0;
 const state={school:{school_id:'7003900'},demo:false,reportSerial:1,authToken:'',authLevel:0,tier:0,selected:2025};
 const links=[{hash:'#reportHistory',hidden:false}];
 const $=()=>({querySelectorAll:()=>links,querySelector:()=>links[0]});
 const calls={tierCall:()=>{requests++;return new Promise(resolve=>pending.push(resolve));},chooseTier:async level=>{choices.push(level);state.tier=level;state.reportSerial++;},clearTierItems:()=>{clears++;state.reportSerial++;},tierUI:()=>{},render:()=>{},selectReportPanel:()=>{},lockReportAfterAuthFailure:status=>failures.push(status)};
 const api=new Function('state','remembered','$','calls',`const {tierCall,chooseTier,clearTierItems,tierUI,render,selectReportPanel,lockReportAfterAuthFailure}=calls;\n`+verify+restore+';return {restoreReportTier,syncReportTierFromBadge};')(state,()=>token,$,calls);
 const valid=(level,provisional=false)=>({level,provisional,expires_at:'2099-01-01T00:00:00Z'});
 const wait=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
 const p=api.restoreReportTier(1);const same=api.restoreReportTier(1);
 assert.equal(requests,1,'coalesce verification');pending.shift()(valid(2));await Promise.all([p,same]);
 assert.deepEqual(choices,[2],'automatic highest verified tier');assert.equal(state.tier,2);
 api.syncReportTierFromBadge({level:2,status:'2',provisional:false});assert.equal(requests,1,'no duplicate verification');
 api.syncReportTierFromBadge({level:1,status:'1'});assert.equal(state.tier,0,'hide old data before rechecking');assert.equal(clears,1);assert.equal(requests,2);
 pending.shift()(valid(1));await wait();assert.equal(state.tier,1);
 api.syncReportTierFromBadge({level:2,status:'2',provisional:true});assert.equal(requests,2,'provisional level remains Lv1');
 api.syncReportTierFromBadge({level:2,status:'2',provisional:false});assert.equal(state.tier,0);assert.equal(requests,3);
 token='b'.repeat(64);pending.shift()(valid(2));await wait();assert.equal(state.tier,0,'stale token never grants');
 const p2=api.restoreReportTier();pending.shift()({level:2,provisional:false,expires_at:'2000-01-01T00:00:00Z'});await p2;
 assert.deepEqual(failures,[401]);assert.deepEqual(choices,[2,1]);
 const p3=api.restoreReportTier();pending.shift()(valid(2,true));await p3;assert.equal(state.tier,1,'server provisional response remains Lv1');
 return 'PASS report access synchronization: highest verified level, coalescing, downgrade, provisional, stale and expired';
}
console.log(await exerciseReportSync(flowReport,assert));

// Report chart uses the original authorized year renderer; execute it with
// synthetic states, without loading any school data or authenticating.
function yearPlotChecks(report,assert){
 const start=report.indexOf('  function renderYearGrid(){');
 const end=report.indexOf('  // A published percentile',start);
 assert.ok(start>=0&&end>start);
 const stateHelpers=report.slice(report.indexOf('  function reportCurrentStatus('),report.indexOf('  function recordedReportYears('));
 const renderer=fs.readFileSync(new URL('../js/school-search-card-v1.js',import.meta.url),'utf8');
 const source=renderer+'\n'+stateHelpers+report.slice(start,end);
 function draw(values,tier,extra={}){
  const host={children:[],replaceChildren(){this.children=[]},append(el){this.children.push(el)}};
  const document={createElement(tag){return {tag,children:[],dataset:{},style:{},attrs:{},setAttribute(k,v){this.attrs[k]=String(v)},append(el){this.children.push(el)},addEventListener(){}}}};
  const state={school:{school_id:'7003900'},tier,demo:false,selected:2026,publicParticipationByYear:{},participationYears:[],...extra};
  const num=v=>(v===null||v===undefined||v===''||typeof v==='boolean')?null:(Number.isFinite(Number(v))?Number(v):null);
  const yearData=y=>({percentile:values[y],approved:extra.approved2026===true});
  new Function('$','document','state','num','yearData','escapeHTML','window',source+';renderYearGrid();')(()=>host,document,state,num,yearData,String,{BeaguRotary:{attachButtons(){}}});
  return host.children;
 }
 const bar=card=>card.children[0].children.find(x=>x.className==='report-year-fill');
 const values=draw({2023:0,2024:28.9,2025:null,2026:100},1);
 assert.deepEqual(values.map(x=>x.dataset.yearPlotState),['zero','value','unavailable','value']);
 assert.equal(bar(values[0]).style.height,'0%');
 assert.equal(bar(values[1]).style.height,'28.9%');
 assert.equal(bar(values[2]),undefined);
 assert.equal(bar(values[3]).style.height,'100%');
 assert.equal(values[1].attrs['aria-label'],'2024년 · 백분위 28.9%');
 assert.equal(values[3].attrs['aria-selected'],'true');
 const unavailable=draw({2023:-1,2024:101,2025:true,2026:93},0);
 assert.ok(unavailable.every(x=>!bar(x)));
 assert.ok(unavailable[3].innerHTML.includes('Lv.1 잠금')&&!unavailable[3].innerHTML.includes('93'));
 const loading=draw({2026:null},1,{latestLoading:true});
 assert.equal(bar(loading[3]),undefined);assert.match(loading[3].innerHTML,/확인 중/);
 const failed=draw({2026:null},1,{yearLookupError:true});
 assert.equal(bar(failed[3]),undefined);assert.match(failed[3].innerHTML,/조회 실패/);
 const approved=draw({2026:null},2,{approved2026:true});
 assert.equal(bar(approved[3]),undefined);assert.match(approved[3].innerHTML,/조사 기록 있음 · 지수 없음/);
 assert.equal(approved[3].children[0].attrs['aria-hidden'],'true');
 return 'PASS report year plot: exact 0/28.9/100, invalid/missing, locked, loading, error, approved without percentile';
}
const reportPlotHtml=fs.readFileSync(new URL('../school-report.html',import.meta.url),'utf8');
const reportPlotCss=fs.readFileSync(new URL('../styles/beagu-report-year-plot-v1.css',import.meta.url),'utf8');
assert.match(reportPlotHtml,/beagu-report-year-plot-v1\.css\?v=/);
assert.match(reportPlotHtml,/연도별 문항·산식·비교집단이 달라/);
assert.match(reportPlotCss,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
assert.match(reportPlotCss,/grid-column:auto!important;grid-row:auto!important/);
assert.match(reportPlotCss,/transform:none!important;opacity:1!important/);
console.log(yearPlotChecks(reportPlotHtml,assert));
