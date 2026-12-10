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
assert.equal(flow.isAutoAllowed('filter',b),true);
assert.equal(flow.isAutoAllowed('navigation',{...b,dataset:{locked:'false'}}),true);
assert.equal(flow.wheelDelta({deltaMode:1,deltaX:0,deltaY:-3}),-48);
assert.equal(flow.wheelDelta({deltaMode:0,deltaX:75,deltaY:12}),75);
function exerciseDetailRail(source){
 let time=1000,active=0,calls=[],capture=null;
 const group={dataset:{detailRail:'navigation'},children:[],clientWidth:180,scrollWidth:340,scrollLeft:0,handlers:{},
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn)},
  getBoundingClientRect(){return {left:0,width:180}},
  scrollTo(o){this.scrollLeft=o.left},
  setPointerCapture(id){capture=id},hasPointerCapture(id){return capture===id},releasePointerCapture(){capture=null}
 };
 const links=[a,b,c,d].map((x,i)=>({...x,hidden:false,disabled:false,matches:()=>true,
  getAttribute:k=>k==='aria-expanded'?String(active===i):null,
  getBoundingClientRect:()=>({left:85*i-group.scrollLeft,width:85}),
  click(){calls.push(i);active=i},focus(){}
 }));
 group.children=links;
 const m={exports:{}};new Function('module','performance',source)(m,{now:()=>time});
 m.exports.mount(group);m.exports.mount(group);
 const emit=(type,opts={})=>{let prevented=false;const e={target:group,detail:1,deltaX:0,deltaY:0,deltaMode:0,cancelable:true,pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:150,clientY:100,preventDefault(){prevented=true},stopImmediatePropagation(){},...opts};for(const fn of group.handlers[type]||[])fn(e);return prevented};
 assert.equal(emit('wheel',{deltaY:120}),true);assert.equal(active,2);
 assert.equal(emit('wheel',{deltaY:120}),true);assert.deepEqual(calls,[2]);
 time+=500;emit('wheel',{deltaY:120});assert.equal(active,3);
 assert.equal(emit('wheel',{deltaY:120}),false,'no page-scroll trap at end');
 emit('wheel',{deltaY:-120,ctrlKey:true});assert.equal(active,3);
 time+=500;emit('pointerdown');emit('pointermove',{clientX:200});emit('lostpointercapture',{target:links[3]});emit('pointerup',{clientX:215});assert.equal(active,2);
 assert.equal(emit('click'),true,'ghost click suppressed');
 emit('pointerdown');emit('pointermove',{clientX:150,clientY:160});emit('pointerup',{clientY:180});assert.equal(active,2);
 emit('keydown',{key:'ArrowLeft',target:links[2]});assert.equal(active,2,'locked tab focused but never activated automatically');
 emit('keydown',{key:'Home',target:links[1]});assert.equal(active,0);
 assert.deepEqual(calls,[2,3,2,0]);
}
exerciseDetailRail(flowSource);
console.log('PASS detail rails: wheel, touch, keyboard, locked skip, boundary release and duplicate suppression');
