// Synthetic HTTP/RPC boundary cases; no service key, DB, or live token.
import {createLv3HttpHandler} from '../supabase/functions/_shared/lv3-http-boundary-v1.mjs';
export async function runBoundaryTests(){
 const token='a'.repeat(64),digest='b'.repeat(64),revision='12345678-1234-1234-1234-123456789abc';
 const profile={region:'부산',support_office:null,school_size:null,school_mbti:null,school_type64:null,beagu_grade:null};
 const input={schema_version:1,catalog_version:'fixture-v1',consent_version:'consent-v1',consent:true,selection_method:'manual',profile};
 const save={action:'save',revision,input};const calls=[];let count=0;
 const activeResult={eligible:true,lv3:true,revision,catalog_version:'fixture-v1',consent_version:'consent-v1',selection_method:'manual',profile};
 const deps={enabled:()=>true,hash:async()=>digest,decoderFactory:()=>({decode:chunk=>chunk?.text||''}),respond:(body,status,headers)=>({body,status,headers}),rpc:async(name,args)=>{calls.push({name,args});return {data:args.p_action==='withdraw'?{lv3:false,withdrawn:true,visitor_id:'secret'}:name==='beagu_lv3_visit_gate_v1'?{visit_count:2,eligible:true,visitor_id:'secret'}:{...activeResult,visitor_id:'secret'},error:null};}};
 const req=(body,opts={})=>{const raw=opts.raw??JSON.stringify(body);const headers={origin:'https://baeguindex.com','content-type':'application/json','x-beagu-session':token,...opts.headers};let done=false;return {method:opts.method||'POST',signal:{aborted:!!opts.aborted},headers:{get:k=>headers[k.toLowerCase()]??null},body:{getReader:()=>({read:async()=>done?{done:true}:(done=true,{done:false,value:{text:raw,byteLength:opts.size??raw.length}}),cancel:async()=>{},releaseLock:()=>{}})}};};
 const check=(condition,name)=>{if(!condition)throw Error(name);count++;};
 const h=createLv3HttpHandler(deps);
 let r=await h(req({action:'observe'}));check(r.status===200&&r.body.eligible&&r.body.visit_count===2,'observe');
 check(calls.at(-1).name==='beagu_lv3_visit_gate_v1'&&calls.at(-1).args.p_session_hash===digest&&calls.at(-1).args.p_action==='observe','server digest only');
 check(!('visitor_id' in r.body)&&r.headers['Cache-Control']==='no-store','private response');
 r=await h(req({action:'visit_status'}));check(r.status===200&&calls.at(-1).args.p_action==='status','read gate');
 r=await h(req({action:'status'}));check(r.status===200&&r.body.lv3&&r.body.profile.school_type64===null&&!('visitor_id' in r.body),'read profile');
 r=await h(req(save));check(r.status===200&&calls.at(-1).args.p_revision===revision&&calls.at(-1).args.p_offer===null,'manual save');
 r=await h(req({action:'withdraw'}));check(r.status===200&&r.body.withdrawn&&!('visitor_id' in r.body),'withdraw projection');
 const negative=[
  [req(save,{headers:{origin:'https://bad.example'}}),403],
  [req(save,{headers:{'x-beagu-session':'fake'}}),401],
  [req(save,{method:'GET'}),405],
  [req(save,{headers:{'content-type':'text/plain'}}),415],
  [req(save,{headers:{'content-length':'4097'}}),413],
  [req(save,{size:4097}),413],
  [req(save,{raw:'{'}),400],
  [req(save,{aborted:true}),400],
  [req({action:'status',visitor:'fake'}),400],
  [req({...save,offer:profile}),400],
  [req({...save,revision:'bad'}),400],
  [req({...save,input:{...input,profile:{...profile,school_name:'fake'}}}),400],
  [req({...save,input:{...input,level:3}}),400],
  [req({...save,input:{...input,consent:false}}),409],
  [req({...save,input:{...input,selection_method:'confirmed_prediction'}}),409],
  [req({action:'delete_other_user'}),400],
 ];
 for(const [request,status] of negative){const before=calls.length;r=await h(request);check(r.status===status&&calls.length===before,'reject '+JSON.stringify([status,r.body]));}
 r=await h(req(save,{method:'OPTIONS'}));check(r.status===204&&r.body===null,'preflight');
 r=await createLv3HttpHandler({...deps,enabled:()=>false})(req(save));check(r.status===503&&r.body.error==='LV3_NOT_READY','disabled default');
 r=await createLv3HttpHandler({...deps,rpc:async()=>({data:{error:'STALE_REVISION'}})})(req(save));check(r.status===409&&r.body.error==='STALE_REVISION','stale save');
 r=await createLv3HttpHandler({...deps,rpc:async()=>({data:{error:'PRIVATE_DB_DETAIL'}})})(req(save));check(r.status===503&&r.body.error==='LV3_UNAVAILABLE','unknown error suppressed');
 r=await createLv3HttpHandler({...deps,rpc:async()=>({data:{...activeResult,profile:{...profile,school_id:'secret'}}})})(req(save));check(r.status===503,'malformed sensitive response');
 r=await createLv3HttpHandler({...deps,rpc:async()=>{throw Error('SECRET');}})(req(save));check(r.status===503&&r.body.error==='LV3_UNAVAILABLE','thrown detail suppressed');
 const confirm={...save,input:{...input,selection_method:'confirmed_prediction'}};
 r=await createLv3HttpHandler({...deps,resolveOffer:async ctx=>ctx.sessionHash===digest&&ctx.revision===revision?profile:null})(req(confirm));check(r.status===200&&calls.at(-1).args.p_offer.region==='부산','trusted prediction');
 r=await createLv3HttpHandler({...deps,resolveOffer:async()=>({...profile,region:'강원'})})(req(confirm));check(r.status===409,'changed offer');
 let finish,started;const ready=new Promise(resolve=>started=resolve);const hold=new Promise(resolve=>finish=resolve);
 const concurrent=createLv3HttpHandler({...deps,rpc:async()=>{started();await hold;return {data:activeResult};}});
 const first=concurrent(req(save));await ready;
 r=await concurrent(req(save));check(r.status===503&&r.body.error==='LV3_BUSY','same digest occupancy');
 finish();check((await first).status===200,'inflight completes');
 check((await concurrent(req(save))).status===200,'occupancy released');
 let done,begin;const began=new Promise(resolve=>begin=resolve),pending=new Promise(resolve=>done=resolve);
 const global=createLv3HttpHandler({...deps,maxInFlight:1,rpc:async()=>{begin();await pending;return {data:activeResult};}});
 const one=global(req(save));await began;r=await global(req(save,{headers:{'x-beagu-session':'c'.repeat(64)}}));check(r.status===503,'global bound');done();await one;
 // Paused mode: explicitly approved deletion only, no profile or catalog reads.
 const paused=createLv3HttpHandler({...deps,enabled:()=>false,erasureEnabled:()=>true});
 const beforePause=calls.length;
 r=await paused(req({action:'withdraw'}));check(r.status===200&&r.body.withdrawn===true&&r.body.lv3===false&&!('visitor_id' in r.body),'paused erasure');
 check(calls.length===beforePause+1&&calls.at(-1).name==='beagu_lv3_profile_v1'&&Object.keys(calls.at(-1).args).length===5&&calls.at(-1).args.p_action==='withdraw'&&calls.at(-1).args.p_session_hash===digest&&calls.at(-1).args.p_revision===null&&calls.at(-1).args.p_input===null&&calls.at(-1).args.p_offer===null,'paused exact erasure RPC');
 for(const body of [{action:'status'},{action:'catalog'},{action:'observe'},{action:'visit_status'},save]){
  const before=calls.length;r=await paused(req(body));check(r.status===503&&r.body.error==='LV3_NOT_READY'&&calls.length===before,'paused blocks '+body.action);
 }
 for(const request of [req({action:'withdraw',visitor_id:'other'}),req({action:'withdraw',revision}),req({action:'withdraw',input}),req({action:'withdraw',offer:profile})]){
  const before=calls.length;r=await paused(request);check(r.status===400&&calls.length===before,'paused denies forged target');
 }
 r=await paused(req({action:'withdraw'},{headers:{'x-beagu-session':'bad'}}));check(r.status===401,'paused requires session');
 r=await paused(req({action:'withdraw'},{headers:{origin:'https://bad.example'}}));check(r.status===403,'paused origin gate');
 r=await createLv3HttpHandler({...deps,enabled:()=>false,erasureEnabled:()=>true,rpc:async()=>({data:{error:'LV2_REQUIRED'}})})(req({action:'withdraw'}));check(r.status===403&&r.body.error==='LV2_REQUIRED','server rejects expired or unbound session');
 r=await createLv3HttpHandler({...deps,enabled:()=>false,erasureEnabled:()=>false})(req({action:'withdraw'}));check(r.status===503,'erasure default off');
 let allowed=true;
 const racing=createLv3HttpHandler({...deps,enabled:()=>allowed,erasureEnabled:()=>true,resolveOffer:async()=>{allowed=false;return profile;}});
 const preRace=calls.length;r=await racing(req(confirm));check(r.status===503&&calls.length===preRace,'collection pause during offer blocks write');
 let erase=true;
 const eraseRace=createLv3HttpHandler({...deps,enabled:()=>false,erasureEnabled:()=>erase,hash:async()=>{erase=false;return digest;}});
 const preErase=calls.length;r=await eraseRace(req({action:'withdraw'}));check(r.status===503&&calls.length===preErase,'erasure disabled before RPC');
 return count;
}
