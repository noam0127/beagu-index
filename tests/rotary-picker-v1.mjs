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
assert.match(fs.readFileSync(new URL('../school-report.html',import.meta.url),'utf8'),/BeaguRotary\?\.attachButtons\(\$\('tierSelector'\),\{kind:'level'\}\)/);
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

// Report chart uses the original authorized year renderer; execute it with
// synthetic states, without loading any school data or authenticating.
function yearPlotChecks(report,assert){
 const start=report.indexOf('  function renderYearGrid(){');
 const end=report.indexOf('  // A published percentile',start);
 assert.ok(start>=0&&end>start);
 const source=report.slice(start,end);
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
 assert.equal(bar(failed[3]),undefined);assert.match(failed[3].innerHTML,/조회 확인 필요/);
 const approved=draw({2026:null},2,{approved2026:true});
 assert.equal(bar(approved[3]),undefined);assert.match(approved[3].innerHTML,/문항별 자료 있음/);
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
