'use strict';
async function testFeed(source){
 let n=0;const ok=(value,label)=>{if(!value)throw Error(label);n++;};
 class E{constructor(){this.children=[];this.textContent='';this.listeners={};}append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}emit(k){for(const fn of this.listeners[k]||[])fn();}}
 const list=new E(),status=new E(),intro=new E(),host=new E(),doc=new E(),win=new E();
 host.querySelector=k=>({'.discovery-list':list,'.discovery-status':status,'.discovery-description':intro}[k]);doc.getElementById=()=>host;doc.createElement=()=>new E();doc.hidden=false;
 let now=Date.parse('2026-12-09T13:59:00Z'),requests=[],pending=[],timers=[];
 class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
 const day=()=>new Clock(now+9*3600000).toISOString().slice(0,10);
 const fetch=(url,opt)=>{requests.push({url,opt,day:day()});return new Promise(resolve=>pending.push(resolve));};
 const setTimeout=(fn,ms)=>{timers.push({fn,ms});};
 const drain=async()=>{for(let i=0;i<25;i++)await Promise.resolve();};
 const response=(date,name='fixture')=>({ok:true,json:async()=>({status:'ready',asOf:date,window:'previous7',rows:[{school_id:'1000001',school_name:name,region:'A',visitors:999,visitor_digest:'secret'},{school_id:'1000001',school_name:'duplicate',region:'A'},{school_id:'bad',school_name:'bad'}]})});
 new Function('window','document','fetch','SUPABASE_URL','Date','setTimeout',source)(win,doc,fetch,'https://fixture.invalid',Clock,setTimeout);
 ok(requests.length===1,'initial request');win.emit('pageshow');await drain();ok(requests.length===1,'same-day in-flight coalesced');
 now+=10*1000;pending.shift()(response(day()));await drain();ok(list.children.length===1,'duplicate and invalid removed');ok(intro.textContent.includes('최근 7일'),'fallback label');ok(!JSON.stringify(list.children).includes('secret')&&!JSON.stringify(list.children).includes('999'),'aggregate-only output');
 now+=2700000-10000;timers.shift().fn();await drain();ok(requests.length===2,'45-minute refresh despite initial response delay');
 // Cross KST midnight while second request is still in flight.
 const previous=day();now=Date.parse('2026-12-09T15:00:01Z');win.emit('pageshow');await drain();ok(requests.length===3,'midnight separate request');ok(list.children.length===0,'old day cleared immediately');pending.pop()(response(day(),'new-day'));await drain();ok(list.children.length===1&&JSON.stringify(list.children).includes('new-day'),'new-day result');
 pending.shift()(response(previous,'stale-day'));await drain();ok(JSON.stringify(list.children).includes('new-day')&&!JSON.stringify(list.children).includes('stale-day'),'late old-day result ignored');
 doc.hidden=true;now+=2700000;win.emit('pageshow');await drain();ok(requests.length===3,'hidden no refresh');doc.hidden=false;doc.emit('visibilitychange');await drain();ok(requests.length===4,'visible refresh');
 pending.shift()({ok:false});await drain();ok(list.children.length===0&&status.textContent.includes('확인하지 못했습니다'),'failed read no stale rows');
 win.emit('pageshow');await drain();ok(requests.length===5,'failed request retry');pending.shift()(response(day()));await drain();
 ok(list.children.length===1,'retry recovered');ok(requests.every(r=>r.opt.headers['X-Beagu-Session']===undefined),'public feed no session');
 return n;
}
module.exports=testFeed;
if(require.main===module){const fs=require('node:fs');testFeed(fs.readFileSync('js/today-school-feed-v1.js','utf8')).then(n=>console.log('PASS feed '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});}
