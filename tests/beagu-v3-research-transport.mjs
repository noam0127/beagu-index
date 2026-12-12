import assert from 'node:assert/strict';
import {createResearchTransport} from '../preview/beagu-v3/research-transport.mjs';
const origin='https://example.test', url=origin+'/research', token='a'.repeat(64);
let calls=[], result={ok:true,cards:[]};
const run=createResearchTransport({origins:[origin],open:t=>({t}),handle:async(q,c,s)=>{calls.push([q,c,s]);return result;}});
const req=(body=JSON.stringify({action:'publicResearch',year:2026}),opts={})=>new Request(url,{method:'POST',body,...opts,headers:{origin,'content-type':'application/json',...opts.headers}});
let count=0;
async function check(request,status,code){const response=await run(request);assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');if(code)assert.deepEqual(await response.json(),{ok:false,code});count++;return response;}
await check(req(),200);assert.deepEqual(calls[0].slice(0,2),[{action:'publicResearch',year:2026},{t:null}]);
await check(req(undefined,{headers:{'x-beagu-session':token}}),200);assert.equal(calls[1][1].t,token);
await check(req(undefined,{headers:{origin:'https://evil.test'}}),403,'origin_denied');
await check(new Request(url,{method:'POST',body:'{}'}),403,'origin_denied');
await check(new Request(url,{headers:{origin}}),405,'method_denied');
await check(req(undefined,{headers:{'content-type':'text/plain'}}),415,'content_type');
await check(req(undefined,{headers:{'content-length':'9999'}}),413,'body_too_large');
await check(req(' '.repeat(513)),413,'body_too_large');
await check(req(undefined,{headers:{'x-beagu-session':'bad'}}),401,'unauthorized');
for(const body of ['{','null','[]','{"action":"publicResearch","year":2027}','{"action":"publicResearch","year":2026,"level":2}','{"action":"publicResearch","year":2026,"question":"private"}']) await check(req(body),400,'unsupported');
const pre=await check(new Request(url,{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':'content-type,x-beagu-session'}}),204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);assert.equal(pre.headers.get('access-control-allow-credentials'),null);
await check(new Request(url,{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':'authorization'}}),403,'preflight_denied');
const abort=new AbortController();abort.abort();await check(req(undefined,{signal:abort.signal}),408,'cancelled');assert.equal(calls.length,2);
for(const [code,status] of Object.entries({unauthorized:401,authorization_changed:403,rate_limited:429,busy:503,timeout:504,cancelled:408,invalid_selection:502,unavailable:503})){result={ok:false,code,secret:'must not leak'};await check(req(),status,code);}
result={ok:false,code:'constructor',secret:'must not leak'};await check(req(),503,'unavailable');
assert.throws(()=>createResearchTransport({open(){},handle(){},origins:['*']}));
const slow=createResearchTransport({origins:[origin],open(){throw Error('must not open');},handle(){throw Error('must not handle');},bodyDeadlineMs:15});
const stalled=new ReadableStream({start(){}});
const slowRes=await slow(req(stalled,{duplex:'half'}));assert.equal(slowRes.status,408);assert.deepEqual(await slowRes.json(),{ok:false,code:'timeout'});count++;
const during=new AbortController();const abortRes=slow(req(new ReadableStream({start(){}}),{duplex:'half',signal:during.signal}));during.abort();assert.deepEqual(await (await abortRes).json(),{ok:false,code:'cancelled'});count++;
console.log(`${count} HTTP cases passed`);
