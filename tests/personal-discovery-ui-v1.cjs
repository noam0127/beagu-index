'use strict';
// Deterministic mock DOM and guarded request tests; not a real browser.
async function run(coreSource,uiSource,mbtiSource){
 let count=0;const check=(v,label)=>{if(!v)throw Error(label);count++;};
 class Element{constructor(tag='div'){this.tagName=tag;this.classList={add:()=>{}};this.children=[];this.parent=null;this.dataset={};this.hidden=false;this.textContent='';this.events={};this.attrs={};this.value='';this.options=[];this.disabled=false;}append(...c){for(const n of c){n.parent=this;this.children.push(n);}}replaceChildren(...c){for(const n of this.children)n.parent=null;this.children=[];this.append(...c);}contains(n){return this===n||this.children.some(c=>c.contains(n));}querySelectorAll(s){return this.children.flatMap(c=>[...(c.selector===s?[c]:[]),...c.querySelectorAll(s)]);}setAttribute(k,v){this.attrs[k]=String(v);}addEventListener(k,fn){(this.events[k]??=[]).push(fn);}emit(k,e={}){for(const fn of this.events[k]||[])fn({target:this,...e});}click(){this.emit('click',{isTrusted:false});}dispatchEvent(e){this.emit(e.type,e);return true;}querySelector(s){return this.lookup?.[s]||this.querySelectorAll(s)[0]||null;}before(n){if(this.parent){const p=this.parent;n.parent=p;p.children.splice(p.children.indexOf(this),0,n);}}replaceWith(n){if(this.parent){const p=this.parent;n.parent=p;p.children.splice(p.children.indexOf(this),1,n);this.parent=null;}}closest(){return null;}scrollIntoView(){}}
 class Controller{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}}
 async function fixture(mode='school',{initialTier=0,failDirectory=false,deny=false,deferProtected=false,denyBatch=false,changeEdition=false,deferBatch=false,invalidValue=false,home=true,contextMode='ready'}={}){
  const root=new Element('window'),doc=new Element('document'),host=new Element('section');doc.documentElement={dataset:{}};doc.hidden=false;host.dataset.feedMode=mode;if(home)host.dataset.feedHideName='true';
  const keys=['grid','status','intro','more','sentinel','filters','pause','clear'];host.lookup=Object.fromEntries(keys.map(k=>['[data-feed-'+k+']',new Element(k)]));if(home&&mode==='school')host.lookup['[data-feed-filters]'].dataset.detailRail='feed';
  let railMounts=0,railSyncs=0;root.BeaguDetailRails={mount(){railMounts++;},sync(){railSyncs++;}};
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
  root.BeaguPublicSchoolBasics2026={index:async()=>basic,render:()=>{}};root.BeaguPublic={buildIndex:()=>new Map(rows.map(r=>[r[0],{percentiles:[10,20,30]}])),values:r=>r?.percentiles||[null,null,null]};
  let factoryCalls=0,publicCardValues=[],mbtiPaints=[],publicBatchSizes=[],historyPaints=0;
  root.BeaguSchoolSearchCard={percentiles:opts=>{publicCardValues.push(opts);const p=new Element('section');p.selector='.percentile-panel';p.opts=opts;return p;},createCard:(school,opts)=>{factoryCalls++;const card=new Element('article'),heading=new Element('div'),open=new Element('a'),slot=new Element('div'),label=new Element('strong');card.dataset.schoolId=school.school_id;card.dataset.accessLevel=String(opts.level);slot.selector='.glory-mbti-slot';label.selector='.beagu-mbti-text';label.textContent='확인 중';slot.append(label);open.href='school-report.html?school_id='+school.school_id;heading.append(open);card.append(heading,opts.percentile,slot);if(opts.level===2){card.lookup={};for(const selector of ['[data-fact-key="housing_price_won"] .glory-fact-value','.beagu-promotion-meta .glory-context-value','[data-beagu-september-participation] .glory-context-value']){const field=new Element('strong');field.textContent='확인 중';card.lookup[selector]=field;card.append(field);}}card.emit=(kind,e={})=>{if(kind==='click'&&e.isTrusted){open.emit('click',{isTrusted:false,activation:e});}};return {card,open};},formatHousingPrice:n=>n.toLocaleString('ko-KR')+'원',activationEvent:(_open,e)=>e.activation||e,prependSchoolContext:()=>{},updateRecordedYears:()=>{}};
  root.BeaguHonorUI={readPublicHistory:async()=>({schoolIdsByYear:{2023:[id(1)],2024:[],2025:[id(2)]}}),historicalCard:()=>{historyPaints++;}};
  for(const name of ['BeaguSchoolLikes','BeaguSchoolViewCounts','BeaguSchoolGamePoints'])root[name]={refreshCards:async scope=>{publicBatchSizes.push(scope.querySelectorAll('.percentile-panel').length);}};
  const parser={exports:{}};new Function('module',mbtiSource)(parser);root.BeaguRegisteredMBTI=parser.exports;
  root.BeaguMBTIChipCandidate={mount:(badge,opt)=>{mbtiPaints.push(opt);badge.textContent=opt.result?.type||'판정 보류';}};
  let tier=initialTier,verifyCount=0,apiCount=0,batchCalls=[],fail=failDirectory,hold=null,holdBatch=null,regionChange=null;
  root.BeaguVerifyLevelSession=async()=>{verifyCount++;return {ok:true,json:async()=>({level:tier,provisional:false})}};
  const frames=[];let frameId=0;root.requestAnimationFrame=fn=>{frames.push([++frameId,fn]);return frameId;};root.cancelAnimationFrame=id=>{const i=frames.findIndex(f=>f[0]===id);if(i>=0)frames.splice(i,1);};
  let observer=null;class Observer{constructor(fn){this.fn=fn;observer=this;this.active=false;}observe(){this.active=true;this.observations=(this.observations||0)+1;}unobserve(){this.active=false;}fire(){if(this.active)this.fn([{target:el('sentinel'),isIntersecting:true}]);}}
  class Mutation{observe(){}}
  region.addEventListener('change',e=>{regionChange=e.detail?.rankingOffice??'';if(typeof e.detail?.onSelected==='function')e.detail.onSelected();});
  const response=body=>({ok:true,status:200,json:async()=>body});
  const transport=async(url,opt)=>{
   if(url.startsWith('data/public-compare')){if(fail)throw Error('offline');return response(dir);}
   if(url.startsWith('data/public-lv0'))return response({});
   const body=JSON.parse(opt.body);
   if(body.action==='percentiles'||body.action==='batch'){
    batchCalls.push({action:body.action,ids:body.schoolIds,level:body.viewLevel,housingSchoolIds:body.housingSchoolIds,includeSeptemberParticipation2023:body.includeSeptemberParticipation2023});
    if(denyBatch&&body.action==='percentiles')return {ok:false,status:403};
    if(deferBatch&&body.action==='percentiles'&&!holdBatch)await new Promise(r=>{holdBatch=r});
    if(body.action==='percentiles'){
     const data={values:Object.fromEntries([...body.schoolIds.map((s,i)=>[s,i===0?0:invalidValue?101:60]),['9999999',99]])};
     if(body.viewLevel===2&&body.includeSeptemberParticipation2023===true&&Array.isArray(body.housingSchoolIds)){
      const [first,second]=body.schoolIds;
      if(contextMode==='unavailable')Object.assign(data,{housingPricesStatus:'UNAVAILABLE',housingPrices:{[first]:123000000},septemberParticipationStatus:'UNAVAILABLE',septemberParticipationRate2023:{[first]:0}});
      else Object.assign(data,{housingPricesStatus:'OK',septemberParticipationStatus:'OK',housingPrices:contextMode==='missing'?{}:{[first]:contextMode==='invalid'?'123000000':123000000,[second]:null,'9999999':777777777},remoteSchoolDesignations2026:contextMode==='missing'?{}:{[first]:contextMode==='invalid'?'unexpected':'벽지'},septemberParticipationRate2023:contextMode==='missing'?{}:{[first]:contextMode==='invalid'?101:0,[second]:42.5,'9999999':99}});
     }
     return response(data);
    }
    const edition=changeEdition?'2026:2:38':'2026:1:37';
    return response({status:'ready',level:2,edition,values:Object.fromEntries(body.schoolIds.map(s=>[s,{status:'published',schoolId:s,year:2026,edition,type:'ENFJ'}]))});
   }
   if(body.action==='similar-pattern'){apiCount++;return response({status:'ready',level:2,schoolId:body.schoolId,year:2026,scope:'bounded_shortlist',matches:[{schoolId:id(2)}]});}
   apiCount++;if(deny&&body.action==='similar')return {ok:false,status:403};
   if(deferProtected&&!hold)await new Promise(r=>{hold=r});
   return response({status:'ready',level:2,schoolId:body.schoolId,year:2026,target:60,type:'ENFJ',edition:'2026:1:37',matches:[{schoolId:id(2),value:60,type:'ENFJ'}]});
  };
  const timers=new Map();let timerId=0;
  new Function('window','document','localStorage','fetch','SUPABASE_URL','IntersectionObserver','MutationObserver','Event','CustomEvent','AbortController','queueMicrotask','setTimeout','clearTimeout',uiSource)(root,doc,root.localStorage,transport,'https://fixture.invalid',Observer,Mutation,eventClass,eventClass,Controller,fn=>Promise.resolve().then(fn),fn=>{timers.set(++timerId,fn);return timerId},id=>timers.delete(id));
  async function drain(){for(let i=0;i<100;i++)await Promise.resolve();while(frames.length){frames.shift()[1]();for(let i=0;i<15;i++)await Promise.resolve();}}
  await drain();return {root,doc,host,el,hist,local,region,office,drain,railMounts:()=>railMounts,railSyncs:()=>railSyncs,observer:()=>observer,verifyCount:()=>verifyCount,apiCount:()=>apiCount,batchCalls:()=>batchCalls,mbtiPaints:()=>mbtiPaints,publicBatchSizes:()=>publicBatchSizes,historyPaints:()=>historyPaints,resolveBatch:()=>holdBatch?.(),factoryCalls:()=>factoryCalls,publicCardValues:()=>publicCardValues,setTier:v=>tier=v,setFail:v=>fail=v,resolve:()=>hold?.(),regionChange:()=>regionChange};
 }
 let f=await fixture('school',{home:false});check(f.el('filters').children.some(b=>b.textContent==='이름'),'non-home school filter unchanged');check(f.el('filters').children[0].textContent==='전체'&&f.railMounts()===0,'non-home all label and rail unchanged');
 f=await fixture();check(!f.el('filters').children.some(b=>b.textContent==='이름'),'home name filter removed at Lv0');check(f.el('filters').children[0].textContent==='추천'&&f.el('filters').children[0].dataset.feedFilter==='all'&&f.el('filters').children[0].attrs['aria-pressed']==='true','home recommendation is still the all filter');check(f.railMounts()>0&&f.railSyncs()>0,'home rail mounted and synchronized');check(f.el('grid').children.length===12,'first twelve');check(f.factoryCalls()===12,'canonical card factory called once per card');check(f.publicCardValues().every(x=>x.viewerTier===0&&x.meanOnly!==true&&x.publicValues[2]===30),'region card public history display reused');check(f.apiCount()===0&&f.batchCalls().length===0,'anonymous no protected requests');check(f.historyPaints()>=12,'public participation reused');check(f.publicBatchSizes().every(n=>n===12),'public card readers bounded to new cards');
 check(f.observer().active,'initial observer armed');f.observer().fire();await f.drain();check(f.el('grid').children.length===24,'second batch');check(f.observer().observations>=2,'sentinel rearmed');f.observer().fire();await f.drain();check(f.el('grid').children.length===36&&f.el('more').hidden&&!f.observer().active,'finite feed end');check(new Set(f.el('grid').children.map(c=>c.children[0].children[0].href)).size===36,'unique school links');
 const exploreButton=f.el('filters').children.find(b=>b.textContent==='새로운 발견');exploreButton.click();await f.drain();check(f.el('grid').children.length>0&&f.el('grid').children.length<=12,'filter resets pagination');check(f.el('filters').children.includes(exploreButton)&&exploreButton.attrs['aria-pressed']==='true','rotary filter keeps the original focused button');
 const card=f.el('grid').children[0];card.emit('click',{isTrusted:true,button:0,target:card,defaultPrevented:false});await f.drain();check(f.hist.read().schools.length===2,'whole card records school');
 f.el('pause').click();await f.drain();check(f.hist.read().paused&&f.el('intro').textContent.includes('중지'),'pause generic feed');f.el('clear').click();await f.drain();check(f.hist.read().schools.length===0,'delete history');
 f=await fixture('school',{initialTier:2});check(f.apiCount()===3,'one seed two guarded reads plus bounded pattern');check(f.verifyCount()===3,'reverify before protected ranking and card paint');check(f.batchCalls().length===2&&f.batchCalls()[0].ids.length===12&&f.batchCalls()[1].ids.length===12,'only new-card twelve protected batch');check(f.mbtiPaints().length===12&&f.mbtiPaints().every(x=>x.level===2&&x.result?.type==='ENFJ'),'validated MBTI mounted');check(f.el('grid').children[0].querySelector('.percentile-panel').opts.value2026===0,'approved zero percentile preserved');check(f.el('filters').children.some(b=>b.textContent==='교직문화'),'Lv2 culture visible');check(!f.el('filters').children.some(b=>b.textContent==='이름'),'home name filter removed at Lv2');check(f.el('filters').children.map(b=>b.textContent).join('|')==='추천|관심 지역|규모|교직문화|새로운 발견','verified home rotary sequence');f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});check(f.el('grid').children.length===0&&f.el('filters').children.length===0,'downgrade immediately clears');await f.drain();check(!f.el('filters').children.some(b=>b.textContent==='교직문화'),'no protected filter after downgrade');
 f=await fixture('school',{initialTier:2,deny:true});check(f.apiCount()===2,'guarded sequential calls');check(!f.el('filters').children.some(b=>b.textContent==='교직문화'),'403 discards all parallel matches');f.root.emit('beagu:level-state-updated',{detail:{status:'2',level:2}});await f.drain();let before=f.apiCount();f.root.emit('beagu:level-state-updated',{detail:{status:'2',level:2}});await f.drain();check(f.apiCount()===before,'same badge does not loop');
 f=await fixture('school',{initialTier:2,deferProtected:true});f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});await f.drain();f.resolve();await f.drain();check(!f.el('filters').children.some(b=>b.textContent==='교직문화'),'old async response cannot restore private ranking');
 f=await fixture('school',{failDirectory:true});check(f.el('more').textContent==='다시 불러오기','retry visible');f.setFail(false);f.el('more').click();await f.drain();check(f.el('grid').children.length===12&&f.el('more').textContent==='더 많은 곳 둘러보기','retry recovers correct button');
 f=await fixture('school',{initialTier:1,invalidValue:true});check(f.batchCalls().length===1&&f.batchCalls()[0].level===1&&f.mbtiPaints().length===0,'Lv1 current card permitted, no MBTI');
 check(f.el('grid').children[1].querySelector('.percentile-panel').opts.value2026===null,'invalid percentile omitted');
 f.observer().fire();await f.drain();check(f.batchCalls().length===2&&f.batchCalls()[1].ids.every(s=>!f.batchCalls()[0].ids.includes(s)),'second page fetches only new cards');
 f=await fixture('school',{initialTier:2,denyBatch:true});check(f.batchCalls().length===1&&f.el('grid').children.every(c=>c.dataset.accessLevel==='0'),'protected batch denied falls back to Lv0');
 f=await fixture('school',{initialTier:2,changeEdition:true});check(f.mbtiPaints().length===0&&f.el('grid').children.every(c=>c.dataset.accessLevel==='0'),'changed MBTI edition discards old ranking and card results');
 f=await fixture('school',{initialTier:2,deferBatch:true});check(f.batchCalls().length===1,'delayed first protected batch');f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});await f.drain();f.resolveBatch();await f.drain();
 check(f.el('grid').children.every(c=>c.dataset.accessLevel==='0')&&f.mbtiPaints().length===0,'late batch after logout cannot paint');
 const facts=c=>['[data-fact-key="housing_price_won"] .glory-fact-value','.beagu-promotion-meta .glory-context-value','[data-beagu-september-participation] .glory-context-value'].map(s=>c.querySelector(s)?.textContent);
 f=await fixture('school',{initialTier:2});
 const req=f.batchCalls()[0];
 check(req.housingSchoolIds.length===12&&JSON.stringify(req.housingSchoolIds)===JSON.stringify(req.ids)&&req.includeSeptemberParticipation2023===true,'Lv2 requests existing bounded context in same batch');
 check(JSON.stringify(facts(f.el('grid').children[0]))===JSON.stringify(['123,000,000원','벽지지역','0%']),'verified actual housing designation and zero participation');
 check(JSON.stringify(facts(f.el('grid').children[1]))===JSON.stringify(['자료 없음','자료 미확인','42.5%']),'missing designation and null price do not become zero');
 f=await fixture('school',{initialTier:2,contextMode:'missing'});check(facts(f.el('grid').children[0]).every(v=>v==='자료 미확인'),'successful missing map entries distinguished');
 f=await fixture('school',{initialTier:2,contextMode:'unavailable'});check(facts(f.el('grid').children[0]).every(v=>v==='조회 실패'),'failed responses do not expose supplied values');
 f=await fixture('school',{initialTier:2,contextMode:'invalid'});check(JSON.stringify(facts(f.el('grid').children[0]))===JSON.stringify(['자료 없음','자료 미확인','자료 없음']),'invalid values rejected');
 f=await fixture('school',{initialTier:1});check(f.batchCalls().every(b=>b.housingSchoolIds===undefined&&b.includeSeptemberParticipation2023===undefined),'Lv1 sends no Lv2 context keys');check(facts(f.el('grid').children[0]).every(v=>v===undefined),'Lv1 paints no context');
 f=await fixture('school',{initialTier:2,deferBatch:true});f.local.delete('beagu-level-session-v1');f.root.emit('storage',{key:'beagu-level-session-v1'});await f.drain();f.resolveBatch();await f.drain();check(f.el('grid').children.every(c=>c.dataset.accessLevel==='0'&&facts(c).every(v=>v===undefined)),'late reference facts after logout not painted');
 f=await fixture('region');check(f.factoryCalls()===0&&f.apiCount()===0&&f.el('grid').children.length===0,'school module does not initialize region feed');
 return count;
}
module.exports=run;
if(require.main===module){const fs=require('node:fs'),path=require('node:path');run(fs.readFileSync(path.join(__dirname,'../js/personal-discovery-v1.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../js/personal-discovery-ui-v1.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../js/mbti-registered-transport-v12307.js'),'utf8')).then(n=>console.log('PASS personal feed UI mock: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});}
