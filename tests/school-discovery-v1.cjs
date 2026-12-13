'use strict';
async function testDiscovery(source){
 let n=0;const ok=(x,label)=>{if(!x)throw Error(label);n++;};
 const module={exports:{}};new Function("module",source)(module);const api=module.exports;
 for(const [mode,min] of [["size",0],["history",1],["current",2],["mbti",2],["bad",Infinity]])for(const lv of [-1,0,1,2,3])ok(api.modeAllowed(mode,lv)===([0,1,2].includes(lv)&&lv>=min),"tier matrix");
 const ids=Array.from({length:6000},(_,i)=>String(1000000+i)),[a,b,c,d,e,g,h]=ids;
 const data={schema_version:2,source:"public.schools",count:ids.length,generated_at:"2026-12-09T00:00:00Z",rows:ids.map((id,i)=>[id,"Fixture "+i,"Region","Office","unused"])};
 const directory=api.directoryIndex(data).map,index=new Map([[a,{percentiles:[20,40,60]}],[b,{percentiles:[null,39,41]}],[c,{percentiles:[null,null,null]}],[d,{percentiles:[0,100,20]}],[e,{percentiles:[50,50,50]}],[g,{percentiles:[40,40,40]}],[h,{percentiles:[null,null,40]}]]);
 const basics=new Map([[a,{student_count:320}],[b,{student_count:318}],[c,{student_count:0}],[d,{student_count:321}]]);
 const avg=api.recommendHistorical(a,directory,index);ok(avg.target.value===40&&avg.rows.length===5,"mean and max5");ok(avg.rows.every(x=>x.id!==a&&x.id!==c),"no self/missing");ok(api.historicalScore(index,d,"2023").value===0&&api.historicalScore(index,c,"mean")===null,"valid zero/missing");ok(api.recommendSize(a,directory,basics).rows[0].id===d,"size distance");
 class Elem{constructor(tag){this.tagName=tag;this.children=[];this.hidden=false;this.textContent="";this.listeners={};this.attrs={};}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}emit(k,e={}){for(const fn of this.listeners[k]||[])fn(e);}}
 const host=new Elem("section"),doc=new Elem("document"),root=new Elem("window");doc.getElementById=()=>host;doc.createElement=t=>new Elem(t);
 let token="a".repeat(64),ctx={id:a,demo:false,index,level:0,token:"",generation:1},calls=[],pending=[],failBasics=false;
 root.BeaguPublicSchoolBasics2026={index:()=>failBasics?Promise.reject(Error("missing basics")):Promise.resolve(basics)};
 const fetch=(url,opt)=>{if(url.startsWith("data/"))return Promise.resolve({ok:true,json:()=>Promise.resolve(data)});calls.push(JSON.parse(opt.body));return new Promise(resolve=>pending.push(resolve));};
 new Function("window","document","localStorage","fetch","SUPABASE_URL",source)(root,doc,{getItem:()=>token},fetch,"https://fixture.invalid");
 const drain=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
 const update=async()=>{root.BeaguSchoolDiscovery.update(()=>ctx);await drain();};
 await update();const tabs=host.children.find(x=>x.className==='discovery-tabs'),choice=host.children.find(x=>x.className==='discovery-year'),desc=host.children.find(x=>x.className==='discovery-description'),list=host.children.find(x=>x.className==='discovery-list'),upgrade=host.children.find(x=>x.className==='discovery-upgrade'),buttons=tabs.children;
 const reveal=host.children.find(x=>x.className==="discovery-reveal"),progress=host.children.find(x=>x.className==="discovery-progress");
 const click=async i=>{buttons[i].emit("click");await drain();};
 const reply=async body=>{const p=pending.shift();ok(typeof p==="function","pending");p({ok:true,json:()=>Promise.resolve(body)});await drain();};
 const current={status:"ready",level:2,year:2026,schoolId:a,target:60,matches:[{schoolId:b,value:61},{schoolId:b,value:62},{schoolId:a,value:60},{schoolId:c,value:NaN},{schoolId:d,value:59}]};
 const mbti={status:"ready",level:2,schoolId:a,type:"ENFJ",edition:"2026:1:12",matches:[{schoolId:b,type:"ENFJ"},{schoolId:c,type:"INTJ"}]};
 ok(list.children.length===3,"anonymous size");ok(list.hidden&&!reveal.hidden,"initially concealed");reveal.emit("click");ok(!list.hidden&&list.children.filter(x=>!x.hidden).length===1&&progress.textContent.startsWith("1 /"),"first discovery");reveal.emit("click");ok(list.children.filter(x=>!x.hidden).length===1&&progress.textContent.startsWith("2 /"),"next discovery");for(const i of [1,2,3]){await click(i);ok(list.children.length===0&&desc.textContent.includes("Lv."),"anonymous locked "+i);}ok(calls.length===0,"no lower tier requests");ok(!upgrade.hidden&&upgrade.textContent==='Lv.2 참여','locked filter explicit upgrade action');await update();ok(!upgrade.hidden,'unchanged locked filter keeps upgrade action');
 ctx={...ctx,level:1,token,generation:2};await update();await click(1);ok(list.children.length===5&&!choice.hidden,"Lv1 history");await click(2);ok(list.children.length===0&&calls.length===0,"Lv1 current locked");
 failBasics=true;ctx={...ctx,level:2,generation:3};await update();ok(calls.length===1&&calls[0].action==="similar-current","Lv2 current independent of basics");
 await reply(current);ok(list.children.length===2,"current invalid/self/duplicate filter");reveal.emit("click");ok(list.children.filter(x=>!x.hidden).length===1,"protected reveal");await click(3);ok(calls.length===2&&calls[1].action==="similar","Lv2 MBTI");await reply(mbti);ok(list.children.length===1,"exact MBTI");
 await click(2);ok(calls.length===3,"fresh current");token="b".repeat(64);root.emit("storage",{key:"beagu-level-session-v1"});await drain();await reply(current);ok(list.children.length===0,"cross-tab stale blocked");
 ctx={...ctx,token,generation:4};await update();ok(calls.length===4,"verified new context");doc.hidden=true;doc.emit("visibilitychange");await reply(current);ok(list.children.length===0,"background stale blocked");doc.hidden=false;doc.emit("visibilitychange");await drain();ok(calls.length===5,"visible fresh request");await reply(current);ok(list.children.length===2,"visible recovery");
 await click(3);ctx={...ctx,id:d,generation:5};await update();await reply(mbti);ok(list.children.length===0,"old school response rejected");
 return n;
}
module.exports=testDiscovery;
if(require.main===module){const fs=require('node:fs');const path=require('node:path');testDiscovery(fs.readFileSync(path.join(__dirname,'../js/school-discovery-v1.js'),'utf8')).then(n=>console.log('PASS discovery fixture: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});}
