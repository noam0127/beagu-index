// DEV-0713: independent approved-evidence viewer. No direct endpoint or persistent storage.
import {withDeadline} from './chat-lifecycle.mjs';
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const rooms=['01','02','03','04','05','06','07','08'];
const metrics={reference:null,school_count:'schools',teacher_count:'teachers',survey_response_count:'responses'};
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const source=v=>typeof v==='string'&&(/^https:\/\/www\.data\.go\.kr\/data\/[0-9]{8}\/(standard|fileData)\.do$/.test(v)||/^https:\/\/www\.moe\.go\.kr\/boardCnts\/viewRenew\.do\?boardID=(294|351)&boardSeq=[0-9]{1,9}&lev=0&m=020402$/.test(v));
const copy=v=>JSON.parse(JSON.stringify(v));
const fail=code=>({ok:false,code});
const codes=['unauthorized','authorization_changed','level_locked','source_locked','source_unavailable','source_stale','reference_changed','cancelled','timeout','busy','rate_limited','unavailable','unsupported'];
export function bedubaseCommand(mode,room,year,metric){
 if(![0,1,2].includes(mode)||!rooms.includes(room)||!Number.isInteger(year)||year<1900||year>2100||!Object.hasOwn(metrics,metric)||!(metric==='reference'||room==='02'&&['school_count','teacher_count'].includes(metric)||room==='07'&&mode===2&&metric==='survey_response_count'))return null;
 return {mode,queries:[{source:'bedubaseApproved',room,year,metric}]};
}
export function validateBedubaseReply(req,reply,now=Date.now()){
 const q=req?.queries?.[0],canonical=bedubaseCommand(req?.mode,q?.room,q?.year,q?.metric);
 if(!canonical||JSON.stringify(req)!==JSON.stringify(canonical)||!Number.isSafeInteger(now))return fail('unavailable');
 if(exact(reply,['ok','code'])&&reply.ok===false&&codes.includes(reply.code))return fail(reply.code);
 if(!exact(reply,['ok','mode','depth','results'])||reply.ok!==true||reply.mode!==req.mode||reply.depth!==['guide','explore','research'][req.mode]||!Array.isArray(reply.results)||reply.results.length!==1)return fail('unavailable');
 const r=reply.results[0],today=new Date(now).toISOString().slice(0,10);
 if(!exact(r,['source','scope','items','state'])||r.source!==q.source||r.scope!==(q.metric==='reference'?'public_document_reference':'national_aggregate')||!Array.isArray(r.items)||r.items.length>10||r.state!==(r.items.length?'available':'unavailable'))return fail('unavailable');
 for(const v of r.items){
  if(!exact(v,['room','metric','year','basisOn','publishedOn','observedOn','sourceUrl','edition','value','unit','sampleSize'])||v.room!==q.room||v.metric!==q.metric||v.year!==q.year||!date(v.basisOn)||v.basisOn.slice(0,4)!==String(q.year)||!date(v.observedOn)||v.basisOn>v.observedOn||v.observedOn>today||!(v.publishedOn===null||date(v.publishedOn)&&v.publishedOn<=v.observedOn)||!source(v.sourceUrl)||!Number.isSafeInteger(v.edition)||v.edition<1||v.unit!==metrics[q.metric])return fail('unavailable');
  if(q.metric==='reference'?(v.value!==null||v.sampleSize!==null):(!Number.isSafeInteger(v.value)||v.value<0||v.value>100000000||(q.metric==='survey_response_count'?(v.sampleSize!==v.value||v.sampleSize<=0):v.sampleSize!==null)))return fail('unavailable');
 }
 if(q.metric!=='reference'&&new Set(r.items.map(v=>JSON.stringify([v.basisOn,v.value,v.unit,v.sampleSize]))).size>1)return fail('unavailable');
 return {ok:true,items:copy(r.items)};
}
// Only a planned local display-lease expiry may renew a watch, within a finite budget.
// Clear before reconnect; a signal, error or changed projection always needs explicit user action.
export function createBedubaseController({request=null,watch=null,isCurrent=()=>false,onChange=()=>{},clock=Date.now,schedule=setTimeout,unschedule=clearTimeout,leaseMs=10000,deadlineMs=7000,maxRenewals=1}={}){
 if(request!==null&&typeof request!=='function'||watch!==null&&typeof watch!=='function'||![isCurrent,onChange,clock,schedule,unschedule].every(f=>typeof f==='function')||!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>15000||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000||!Number.isSafeInteger(maxRenewals)||maxRenewals<0||maxRenewals>3)throw Error('invalid Bedubase panel configuration');
 let grant=null,active=null,watcher=null,timer=null,items=[],phase='idle',issue=null,until=0,generation=0;
 const live=()=>{try{return !!grant&&grant.expiresAt>clock()&&isCurrent(grant.lease)===true}catch{return false}};
 const snapshot=()=>({connected:!!request,maxLevel:live()?grant.level:0,phase,issue,items:until>clock()&&(!grant||live())?copy(items):[]});
 const emit=()=>onChange(snapshot());
 function stop(){generation++;if(timer!==null)unschedule(timer);timer=null;const old=active;active=null;old?.abort();const previous=watcher;watcher=null;previous?.abort();items=[];until=0}
 function reset(){stop();phase='idle';issue=null;emit()}
 function detach(){grant=null;reset()}
 // A content-free hint clears both visible evidence and in-flight responses.
 // It never refreshes or grants access; the next lookup is explicit.
 function invalidate(){stop();phase='error';issue='reference_changed';emit()}
 function attach(g){detach();if(!request||!exact(g,['level','expiresAt','lease'])||![1,2].includes(g.level)||!Number.isSafeInteger(g.expiresAt)||!g.lease||typeof g.lease!=='object'||!Object.isFrozen(g.lease))return false;grant={...g};if(!live()){detach();return false}emit();return true}
 async function query(req,previous=null,remaining=maxRenewals,previousMarker=null){
  if(!request||req.mode>0&&(!live()||req.mode>grant.level)){detach();return false}
  stop();const epoch=generation,g=grant,t=new AbortController();active=t;phase='loading';issue=null;emit();
  const current=()=>active===t&&!t.signal.aborted&&grant===g&&(!g||live());
  try{
   let marker=null;
   if(watch){
    const w=new AbortController();watcher=w;
    const onInvalid=()=>{if(watcher===w&&!w.signal.aborted)invalidate()};
    const ready=await withDeadline(t.signal,()=>watch(g?.lease??null,w.signal,onInvalid,previous!==null,value=>{if(typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value))marker=value}),deadlineMs);
    if(!current()||watcher!==w||w.signal.aborted)return false;
    if(ready!==true||previous!==null&&(marker===null||marker!==previousMarker)){invalidate();return false}
   }
   const raw=await withDeadline(t.signal,signal=>request(req,g?.lease??null,signal),deadlineMs);
   if(!current()){if(active===t)detach();return false}
   const result=validateBedubaseReply(req,raw,clock());
   if(!result.ok){phase='error';issue=result.code;if(['unauthorized','authorization_changed','level_locked'].includes(issue))grant=null;return false}
   if(previous!==null&&JSON.stringify(result.items)!==previous){phase='error';issue='reference_changed';return false}
   if(!result.items.length){phase='error';issue='source_unavailable';return false}
   items=result.items;phase='ready';until=Math.min(clock()+leaseMs,g?.expiresAt??Infinity);
   const fingerprint=JSON.stringify(items);
   timer=schedule(()=>{
    // A queued callback from a stopped watch cannot affect a newer query.
    if(generation!==epoch||active!==null||phase!=='ready')return;
    if(clock()<until)return reset();
    if(remaining>0&&(!g||live())&&grant===g&&(!watch||marker!==null)){void query(req,fingerprint,remaining-1,marker)}
    else{stop();phase='error';issue='reference_changed';emit()}
   },Math.max(0,until-clock()));
   return true;
  }catch(e){if(current()){phase='error';issue=e?.message==='timeout'?'timeout':'unavailable'}else if(active===t)detach();return false}
  finally{if(active===t){active=null;if(phase!=='ready'){const w=watcher;watcher=null;w?.abort()}emit()}}
 }
 function run(mode,room,year,metric){const req=bedubaseCommand(mode,room,year,metric);if(!req)return Promise.resolve(false);return query(req)}
 return Object.freeze({snapshot,attach,detach,reset,invalidate,run});
}
const labels={reference:'공개 문서',school_count:'학교 수',teacher_count:'교원 수',survey_response_count:'조사 응답 수'};
const units={schools:'개교',teachers:'명',responses:'건'};
export function createBedubasePanel({root,request=null,watch=null,isCurrent,doc=document}={}){
 const $=s=>root.querySelector(s),mode=$('[data-bd-mode]'),room=$('[data-bd-room]'),year=$('[data-bd-year]'),metric=$('[data-bd-metric]'),run=$('[data-bd-run]'),status=$('[data-bd-status]'),results=$('[data-bd-results]');
 if(![mode,room,year,metric,run,status,results].every(Boolean))throw Error('Bedubase controls required');
 const make=(tag,t)=>{const n=doc.createElement(tag);n.textContent=t;return n};
 function render(s){
  for(const o of mode.options)o.disabled=Number(o.value)>s.maxLevel;
  if(Number(mode.value)>s.maxLevel)mode.value='0';
  for(const o of metric.options)o.disabled=!bedubaseCommand(Number(mode.value),room.value,Number(year.value),o.value);
  if(metric.selectedOptions[0]?.disabled)metric.value='reference';
  run.disabled=!s.connected||s.phase==='loading'||!bedubaseCommand(Number(mode.value),room.value,Number(year.value),metric.value);
  status.textContent=!s.connected?'승인 자료 서버 미연결 · 조회 잠김':s.phase==='loading'?'현재 승인 상태 확인 중 · 이전 근거 숨김':s.phase==='ready'?'승인된 근거 · 제한된 횟수만 다시 확인합니다.':s.issue==='reference_changed'?'표시 기간 만료 또는 승인 자료 변경 · 직접 다시 조회하세요.':s.phase==='error'?'승인 자료를 확인하지 못했어요. 수치를 추정하지 않습니다.':'분야·연도·자료를 선택하세요.';
  results.replaceChildren();
  for(const v of s.items){
   const card=make('article','');card.className='intelligence-evidence';
   const a=make('a','공식 출처 열기');a.href=v.sourceUrl;a.rel='noopener noreferrer';
   card.append(make('strong',labels[v.metric]+(v.value===null?'': ' · '+v.value.toLocaleString('ko-KR')+units[v.unit])),make('small','자료 연도: '+v.year+' · 판본: '+v.edition),make('small','기준일: '+v.basisOn),make('small','발표일: '+(v.publishedOn??'미확인')),make('small','관측일: '+v.observedOn),make('small','표본: '+(v.sampleSize===null?'해당 없음 (공식 문서/전국 집계)':v.sampleSize.toLocaleString('ko-KR')+'건')),a);results.append(card);
  }
 }
 // Direct controller remains available for isolated unit fixtures. The actual UI
 // must never query evidence without a verified watch adapter.
 const c=createBedubaseController({request:typeof watch==='function'?request:null,watch,isCurrent,onChange:render,maxRenewals:3});
 for(const e of [mode,room,year,metric])e.onchange=()=>c.reset();
 run.onclick=()=>void c.run(Number(mode.value),room.value,Number(year.value),metric.value);
 render(c.snapshot());
 return Object.freeze({attach:c.attach,detach:c.detach,reset:c.reset,invalidate:c.invalidate,dispose(){c.detach();for(const e of [mode,room,year,metric])e.onchange=null;run.onclick=null}});
}
