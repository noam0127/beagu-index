import {createIntelligenceService} from '../preview/beagu-v3/intelligence-service.mjs';
import {createIntelligenceTransport} from '../preview/beagu-v3/intelligence-transport.mjs';
import {VERIFIED_LINKS} from '../preview/beagu-v3/education-reference-seed.mjs';
async function runChecks(){
 let n=0;const check=(x,label)=>{if(!x)throw Error(label);n++};
 const origin='https://baeguindex.com',token='a'.repeat(64),digest='b'.repeat(64),id='A123456';
 let level=1,valid=true,quota=true,calls=[],auth=0,reservations=[],revoked=false;
 const options={origins:[origin],clock:()=>1000,digestToken:async()=>digest,checkSession:async t=>{auth++;return valid&&t===token?{access_level:level,expires_at:new Date(100000).toISOString(),identity_visitor_id:'PRIVATE',identity_campaign:'2026'}:null},readPublic:async()=>{throw Error('unexpected public')},readReferences:async()=>({revision:1,history:VERIFIED_LINKS}),reserveQuota:async r=>{reservations.push(r);return quota},callSchoolApi:async(t,b)=>{check(t===token,'bound token');calls.push(b);if(revoked)valid=false;return {official2026_status:'OK',official2026:{[id]:{source_year:2026,student_count:400,teacher_total:20,male_teachers:5,female_teachers:15,second_grade_teachers:4,teacher_source_status:'MATCHED',ratio_basis:'ELEMENTARY_TEACHER_CERTIFIED',male_teacher_ratio:25,second_grade_teacher_ratio:20,phone:'PRIVATE'}},respondents:1,raw:'PRIVATE'}},deadlineMs:500,operationDeadlineMs:700,bodyDeadlineMs:100,maxIngress:2,maxConcurrent:1};
 let missingAuthority=false;
 try{createIntelligenceService({...options,readBedubase:async()=>({revision:0,checkedAt:1000,rows:[]})})}catch{missingAuthority=true}
 check(missingAuthority,'composed service rejects approved reader without authoritative revision check');
 let orphanAuthority=false;
 try{createIntelligenceService({...options,checkBedubaseRevision:async()=>true})}catch{orphanAuthority=true}
 check(orphanAuthority,'composed service rejects unpaired revision authority');
 const service=createIntelligenceService(options);
 const guide={mode:0,queries:[{source:'guide',key:'guide'}]},school={mode:1,queries:[{source:'schoolBasicStats',schoolId:id}]};
 function req(data=guide,headers={},method='POST',raw=null,signal){return new Request('https://example.invalid/intelligence',{method,headers:{origin,'content-type':'application/json',...headers},...(method==='POST'?{body:raw??JSON.stringify(data)}:{}),...(signal?{signal}:{})})}
 const send=(data,h={},method='POST',raw=null,signal)=>service(req(data,h,method,raw,signal));
 async function deny(data,h,code,status,method='POST',raw=null){const r=await send(data,h,method,raw);check(r.status===status&&(await r.json()).code===code,code)}
 let r=await send(guide);check(r.status===200&&(await r.json()).results[0].source==='guide','anonymous guide');
 check(r.headers.get('cache-control').includes('no-store')&&r.headers.get('access-control-allow-origin')===origin,'no cache');
 await deny(guide,{origin:'https://evil.invalid'},'origin_denied',403);
 await deny(guide,{},'method_denied',405,'GET');
 r=await send(guide,{'access-control-request-method':'POST','access-control-request-headers':'content-type,x-beagu-session'},'OPTIONS');check(r.status===204,'preflight');
 await deny(guide,{'access-control-request-method':'POST','access-control-request-headers':'authorization'},'preflight_denied',403,'OPTIONS');
 await deny(guide,{'content-type':'text/plain'},'content_type',415);
 await deny(guide,{'content-encoding':'gzip'},'content_type',415);
 await deny(guide,{'content-length':'9999'},'body_too_large',413);
 await deny(guide,{'content-length':'1'},'unsupported',400);
 await deny(guide,{},'body_too_large',413,'POST','x'.repeat(2049));
 await deny(guide,{},'unsupported',400,'POST','{invalid');
 await deny(guide,{'x-beagu-session':'wrong'},'unauthorized',401);
 await deny(school,{},'unauthorized',401);
 await deny({...school,subject:'fake'},{'x-beagu-session':token},'unsupported',400);
 await deny({...school,queries:[{...school.queries[0],raw:'x'}]},{'x-beagu-session':token},'unsupported',400);
 check(calls.length===0&&auth===0,'invalid requests no protected read or auth');
 const h={'x-beagu-session':token};
 await deny({...school,mode:0},h,'source_locked',403);
 await deny({...school,mode:2},h,'level_locked',403);
 quota=false;await deny(school,h,'rate_limited',429);check(calls.length===0,'quota before school read');quota=true;
 r=await send(school,h);let result=await r.json();check(r.status===200&&result.results[0].metrics[0].value===400&&calls.length===1,'actual composed projection');
 check(!/PRIVATE|respondents|session_|raw|phone/.test(JSON.stringify(result)),'no raw data or identity');
 check(reservations.some(x=>x.subject==='session_'+digest),'trusted quota subject');
 level=2;await deny({...school,mode:3},h,'level_locked',403);
 await deny({mode:1,queries:[{source:'schoolDetail2026'}]},h,'source_unavailable',503);
 revoked=true;r=await send(school,h);check(r.status!==200&&!JSON.stringify(await r.json()).includes('400'),'revoke during protected fetch');
 valid=false;await deny(guide,h,'unauthorized',401);valid=true;revoked=false;
 let invalid=false;try{createIntelligenceService({...options,readReferences:null})}catch{invalid=true}check(invalid,'no static server ledger fallback');
 invalid=false;try{createIntelligenceService({...options,operationDeadlineMs:400})}catch{invalid=true}check(invalid,'outer deadline larger');
 let release=null;const transport=createIntelligenceTransport({origins:[origin],open:()=>({}),handle:async()=>new Promise(resolve=>{release=resolve}),maxConcurrent:1,operationDeadlineMs:25});
 const p=transport(req());for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));check(typeof release==='function','handler held');
 r=await transport(req());check(r.status===503&&(await r.json()).code==='busy','ingress bounded');
 r=await p;check(r.status===504&&(await r.json()).code==='timeout','operation deadline');
 check((await transport(req())).status===503,'slot retained while adapter unsettled');
 release({ok:false,code:'unavailable'});await new Promise(r=>setTimeout(r,0));
 const ac=new AbortController();ac.abort();check((await transport(req(guide,{},'POST',null,ac.signal))).status===408,'cancelled');
 const strict=createIntelligenceTransport({origins:[origin],open:()=>({}),handle:async()=>({ok:false,code:'PRIVATE',secret:'PRIVATE'})});
 r=await strict(req());check(r.status===503&&JSON.stringify(await r.json())===JSON.stringify({ok:false,code:'unavailable'}),'sanitize errors');
 return n;
}
console.log('PASS '+await runChecks()+' intelligence transport/service checks');
