'use strict';
// Deterministic mock DOM and guarded request tests; not a real browser.
async function run(coreSource,uiSource){
 let count=0;const check=(v,label)=>{if(!v)throw Error(label);count++;};
 class Element{constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.hidden=false;this.textContent='';this.events={};this.attrs={};this.value='';this.options=[];this.disabled=false;}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(k,fn){(this.events[k]??=[]).push(fn);}emit(k,e={}){for(const fn of this.events[k]||[])fn({target:this,...e});}click(){this.emit('click',{isTrusted:false});}dispatchEvent(e){this.emit(e.type,e);return true;}querySelector(s){return this.lookup?.[s]||null;}closest(){return null;}scrollIntoView(){}}
 class Controller{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}}
 async function fixture(mode='school',{initialTier=0,failDirectory=false,deny=false,deferProtected=false}={}){
  const root=new Element('window'),doc=new Element('document'),host=new Element('section');doc.documentElement={dataset:{}};doc.hidden=false;host.dataset.feedMode=mode;
  const keys=['grid','status','intro','more','sentinel','filters','pause','clear'];host.lookup=Object.fromEntries(keys.map(k=>['[data-feed-'+k+']',new Element(k)]));
  const el=k=>host.lookup['[data-feed-'+k+']'];const region=new Element('select'),office=new Element('select'),panel=new Element('section');region.options=[{value:'부산'},{value:'강원'}];
  doc.getElementById=id=>id==='beaguPersonalFeed'?host:mode==='region'?({regionSelect:region,officeSelect:office,regionPanel:panel}[id]||null):null;doc.createElement=t=>new Element(t);root.document=doc;root.confirm=()=>true;
  const local=new Map([['beagu-visitor-v1','11111111-1111-4111-8111-111111111111']]);if(initialTier)local.set('beagu-level-session-v1','a'.repeat(64));
  root.localStorage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
  const eventClass=class{constructor(type,props){this.type=type;Object.assign(this,props||{});}};
  new Function('window','Event',coreSource)(root,eventClass);
  const hist=root.BeaguPersonalFeedHistory,id=n=>String(7000000+n);hist.recordSchool(id(0));
  const rows=Array.from({length:37},(_,i)=>[id(i),'테스트'+i+'초등학교',i<20?'부산':'강원','검증지원청'+i,'공립']);
  const dir={schema_version:2,source:'public.schools',generated_at:'2026-12-10',count:rows.length,rows};
  const basic=new Map(rows.map((r,i)=>[r[0],{student_count:i+20,teacher_total:5,male_teacher_ratio:40,second_grade_teacher_ratio:20}]));
  root.BeaguPublicSchoolBasics2026={index:async()=>basic};root.BeaguPublic={buildIndex:()=>new Map(rows.map(r=>[r[0],{percentiles:[10,20,30]}]))};
  let tier=initialTier,verifyCount=0,apiCount=0,fail=failDirectory,hold=null,regionChange=null;
  root.BeaguVerifyLevelSession=async()=>{verifyCount++;return {ok:true,json:async()=>({level:tier,provisional:false})}};
  const frames=[];let frameId=0;root.requestAnimationFrame=fn=>{frames.push([++frameId,fn]);return frameId;};root.cancelAnimationFrame=id=>{const i=frames.findIndex(f=>f[0]===id);if(i>=0)frames.splice(i,1);};
  let observer=null;class Observer{constructor(fn){this.fn=fn;observer=this;this.active=false;}observe(){this.active=true;this.observations=(this.observations||0)+1;}unobserve(){this.active=false;}fire(){if(this.active)this.fn([{target:el('sentinel'),isIntersecting:true}]);}}
  class Mutation{observe(){}}
  region.addEventListener('change',e=>{regionChange=e.detail?.rankingOffice??'';if(typeof e.detail?.onSelected==='function')e.detail.onSelected();});
  const response=body=>({ok:true,status:200,json:async()=>body});
  const transport=async(url,opt)=>{if(url.startsWith('data/public-compare')){if(fail)throw Error('offline');return response(dir);}if(url.startsWith('data/public-lv0'))return response({});if(url.startsWith('data/public-region'))return response({schema:1,scope:'verified_public_official_observations_partial',rows:[{region:'부산',office:'검증지원청1',name:'검증 교육장',role:'education_office_head',occupancy:'INCUMBENT',confirmedOn:new Date().toISOString().slice(0,10),source:'https://example.invalid/official'}]});apiCount++;const body=JSON.parse(opt.body);if(deny&&body.action==='similar')return {ok:false,status:403};if(deferProtected&&!hold)await new Promise(r=>{hold=r});return response({status:'ready',level:2,schoolId:body.schoolId,year:2026,target:60,type:'ENFJ',edition:'2026:1:37',matches:[{schoolId:id(2),value:60,type:'ENFJ'}]});};
  const timers=new Map();let timerId=0;
  new Function('window','document','localStorage','fetch','SUPABASE_URL','IntersectionObserver','MutationObserver','Event','CustomEvent','AbortController','queueMicrotask','setTimeout','clearTimeout',uiSource)(root,doc,root.localStorage,transport,'https://fixture.invalid',Observer,Mutation,eventClass,eventClass,Controller,fn=>Promise.resolve().then(fn),fn=>{timers.set(++timerId,fn);return timerId},id=>timers.delete(id));
  async function drain(){for(let i=0;i<100;i++)await Promise.resolve();while(frames.length){frames.shift()[1]();for(let i=0;i<15;i++)await Promise.resolve();}}
  await drain();return {root,doc,host,el,hist,local,region,office,drain,observer:()=>observer,verifyCount:()=>verifyCount,apiCount:()=>apiCount,setTier:v=>tier=v,setFail:v=>fail=v,resolve:()=>hold?.(),regionChange:()=>regionChange};
 }
 let f=await fixture();check(f.el('grid').children.length===12,'first twelve');check(f.apiCount()===0,'anonymous no protected requests');
 check(f.observer().active,'initial observer armed');f.observer().fire();await f.drain();check(f.el('grid').children.length===24,'second batch');check(f.observer().observations>=2,'sentinel rearmed');f.observer().fire();await f.drain();check(f.el('grid').children.length===36&&f.el('more').hidden&&!f.observer().active,'finite feed end');check(new Set(f.el('grid').children.map(c=>c.children[0].children[0].href)).size===36,'unique school links');
 f.el('filters').children.find(b=>b.textContent==='새로운 발견').click();await f.drain();check(f.el('grid').children.length>0&&f.el('grid').children.length<=12,'filter resets pagination');
 const card=f.el('grid').children[0];card.emit('click',{isTrusted:true,button:0,target:card,defaultPrevented:false});await f.drain();check(f.hist.read().schools.length===2,'whole card records school');
 f.el('pause').click();await f.drain();check(f.hist.read().paused&&f.el('intro').textContent.includes('중지'),'pause generic feed');f.el('clear').click();await f.drain();check(f.hist.read().schools.length===0,'delete history');
 f=await fixture('school',{initialTier:2});check(f.apiCount()===2,'one seed two guarded reads');check(f.verifyCount()===2,'reverify before protected render');check(f.el('filters').children.some(b=>b.textContent==='비슷한 교직문화'),'Lv2 culture visible');f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});check(f.el('grid').children.length===0&&f.el('filters').children.length===0,'downgrade immediately clears');await f.drain();check(!f.el('filters').children.some(b=>b.textContent==='비슷한 교직문화'),'no protected filter after downgrade');
 f=await fixture('school',{initialTier:2,deny:true});check(f.apiCount()===2,'guarded parallel calls');check(!f.el('filters').children.some(b=>b.textContent==='비슷한 교직문화'),'403 discards all parallel matches');f.root.emit('beagu:level-state-updated',{detail:{status:'2',level:2}});await f.drain();let before=f.apiCount();f.root.emit('beagu:level-state-updated',{detail:{status:'2',level:2}});await f.drain();check(f.apiCount()===before,'same badge does not loop');
 f=await fixture('school',{initialTier:2,deferProtected:true});f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});await f.drain();f.resolve();await f.drain();check(!f.el('filters').children.some(b=>b.textContent==='비슷한 교직문화'),'old async response cannot restore private ranking');
 f=await fixture('school',{failDirectory:true});check(f.el('more').textContent==='다시 불러오기','retry visible');f.setFail(false);f.el('more').click();await f.drain();check(f.el('grid').children.length===12&&f.el('more').textContent==='더 많은 곳 둘러보기','retry recovers correct button');
 f=await fixture('region');check(f.el('grid').children.length===12,'region feed');const targets=f.el('grid').children.map(c=>c.children[0].children[0]);const target=targets.find(n=>n.textContent.startsWith('검증지원청'));check(!!target,'office card');target.click();await f.drain();check(f.regionChange()===target.textContent&&f.hist.read().regions.length===1,'existing office selection callback records resolved region');
 check(f.apiCount()===0,'no region protected data fanout');
 return count;
}
module.exports=run;
if(require.main===module){const fs=require('node:fs'),path=require('node:path');run(fs.readFileSync(path.join(__dirname,'../js/personal-discovery-v1.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../js/personal-discovery-ui-v1.js'),'utf8')).then(n=>console.log('PASS personal feed UI mock: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});}
