// DEV-0713: browser protocol fixtures and isolated loopback HTTP; synthetic data only.
import assert from 'node:assert/strict';
import {createIntelligenceBrowserSession} from '../preview/beagu-v3/intelligence-browser-session.mjs';
import {bedubaseCommand,createBedubaseController} from '../preview/beagu-v3/bedubase-panel.mjs';
const origin='https://fixture.invalid',now=Date.now(),expiry=now+60000;
const q=bedubaseCommand(2,'07',2026,'survey_response_count'),pub=bedubaseCommand(0,'02',2026,'school_count');
const epoch='a1234567-1234-4123-8123-123456789abc';
const tokenA='a'.repeat(64),tokenB='b'.repeat(64);
let token=tokenA,grant=null,level=2,fetches=[],replyMode='good',watchController=null,verifyCalls=0,panel=null;
const json=(v,status=200,cache='private, no-store, max-age=0')=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cache}});
const year=2026,observedOn=new Date(now).toISOString().slice(0,10),basisOn='2026-01-01';
const projection={room:'07',metric:'survey_response_count',year,basisOn,publishedOn:null,observedOn,sourceUrl:'https://www.data.go.kr/data/12345678/fileData.do',edition:1,value:123,unit:'responses',sampleSize:123};
const answer={ok:true,mode:2,depth:'research',results:[{source:'bedubaseApproved',scope:'national_aggregate',items:[projection],state:'available'}]};
const fetcher=async(url,options)=>{
 fetches.push({url,options});
 assert.equal(options.method,'POST');assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
 if(url===origin+'/v3/bedubase/watch'){
  assert.equal(Object.hasOwn(options,'body'),false);
  return new Response(new ReadableStream({start(c){watchController=c;c.enqueue(new TextEncoder().encode('ready\n'))}}),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Beagu-Watch-Epoch':epoch}});
 }
 assert.equal(url,origin+'/v3/intelligence');
 if(replyMode==='cache')return json(answer,200,'public, max-age=60');
 if(replyMode==='large')return new Response('x'.repeat(5000),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(replyMode==='denied')return json({ok:false,code:'authorization_changed'},403);
 if(replyMode==='late'){await new Promise(r=>setTimeout(r,20));return json(answer)}
 return json(answer);
};
const session=createIntelligenceBrowserSession({endpointOrigin:origin,readToken:()=>token,verify:async(t)=>{verifyCalls++;assert.equal(t,token);return json({level,provisional:false,expires_at:new Date(expiry).toISOString()})},fetcher,onLease:g=>{grant=g;if(g)panel?.attach(g);else panel?.detach()},clock:()=>now,maxBytes:4096});
const signal=()=>new AbortController().signal;
try{
 assert.equal((await session.request(q,null,signal())).ok,false);assert.equal(fetches.length,0);
 await session.request(pub,null,signal());assert.equal(Object.hasOwn(fetches.at(-1).options.headers,'X-Beagu-Session'),false);
 assert.equal(await session.revalidate(),true);assert.equal(verifyCalls,1);assert.equal(grant.level,2);assert.ok(Object.isFrozen(grant.lease));
 const lease=grant.lease;
 assert.deepEqual(await session.request({...q,rawQuestion:'private'},lease,signal()),{ok:false,code:'unsupported'});
 assert.equal(fetches.length,1);
 assert.deepEqual(await session.request(q,lease,signal()),answer);assert.equal(fetches.at(-1).options.headers['X-Beagu-Session'],tokenA);
 assert.equal(fetches.at(-1).options.body,JSON.stringify(q));
 for(const mode of ['cache','large']){replyMode=mode;assert.equal((await session.request(q,lease,signal())).ok,false)}
 replyMode='good';
 panel=createBedubaseController({request:session.request,watch:session.watch,isCurrent:session.isCurrent,clock:()=>now,maxRenewals:0});assert.equal(panel.attach(grant),true);
 assert.equal(await panel.run(2,'07',2026,'survey_response_count'),true);assert.equal(panel.snapshot().items[0].value,123);
 watchController.enqueue(new TextEncoder().encode('changed\n'));
 for(let i=0;i<20&&panel.snapshot().items.length;i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(panel.snapshot().items.length,0);assert.equal(panel.snapshot().issue,'reference_changed');
 replyMode='late';const late=session.request(q,lease,signal());token=tokenB;
 assert.equal((await late).ok,false);assert.equal(session.isCurrent(lease),false);
 replyMode='good';level=1;assert.equal(await session.revalidate(),true);assert.equal(grant.level,1);
 const count=fetches.length;assert.equal((await session.request(q,grant.lease,signal())).ok,false);assert.equal(fetches.length,count);
 replyMode='denied';await session.request(bedubaseCommand(1,'02',2026,'school_count'),grant.lease,signal());assert.equal(grant,null);
 console.log('PASS explicit browser transport: anonymous/verified levels, fixed POST, no-store, bounded body, token rotation, watch withdrawal, no raw question');
}finally{session.dispose();panel?.detach()}

// Real loopback sockets with the actual route, checked host and stream protocol.
// The test adapter maps only the two canonical HTTPS routes to an ephemeral
// local HTTP socket; it is NOT a browser CORS/TLS or production driver test.
import {EventEmitter} from 'node:events';
import {createServer} from 'node:http';
import {createBedubaseRouteCandidate,INTELLIGENCE_PATH,BEDUBASE_WATCH_PATH} from '../preview/beagu-v3/bedubase-routes.mjs';
import {CONNECTION_AUDIT_SQL} from '../preview/beagu-v3/bedubase-connection.mjs';
import {bedubaseExportProof} from '../preview/beagu-v3/bedubase-approved.mjs';
const frontend='https://baeguindex.com';
const row={...projection,id:'bd_'+'1'.repeat(32),minimumLevel:2,status:'verified',aiApproved:true,privacy:'national_aggregate'};
let exportHead={revision:1,checkedAt:now,rows:[row]};
let proof=await bedubaseExportProof(exportHead,now);
function db(kind,pid){
 const client=new EventEmitter(),role='bd_'+kind;
 client.query=async(sql,values)=>{
  assert.deepEqual(values,[]);
  if(sql===CONNECTION_AUDIT_SQL)return {rows:[{login:role,role,database:'isolated',pid,safe:true,canReadExport:kind==='search'}]};
  if(sql==='LISTEN bedubase_approval_changed'){assert.equal(kind,'watch');return {rows:[]}}
  if(sql.includes('checked_at AS "checkedAt"'))return {rows:[{revision:String(exportHead.revision),digest:proof.digest,checkedAt:String(now)}]};
  assert.equal(kind,'search');assert.match(sql,/approved_export AS "approvedExport"/);
  return {rows:[{revision:String(exportHead.revision),digest:proof.digest,approvedExport:exportHead}]};
 };
 return client;
}
const unexpected=async()=>{throw Error('unexpected source')};
const host=await createBedubaseRouteCandidate({endpointOrigin:origin,
 searchClient:db('search',101),notificationClient:db('watch',102),searchRole:'bd_search',watchRole:'bd_watch',database:'isolated',
 origins:[frontend],clock:()=>now,watchRecheckMs:50,
 checkSession:async()=>({access_level:2,expires_at:new Date(expiry).toISOString(),identity_visitor_id:'synthetic',identity_campaign:null}),
 digestToken:async()=> 'b'.repeat(64),readPublic:unexpected,readReferences:unexpected,
 reserveQuota:async()=>true,reserveWatch:async()=>true,callSchoolApi:unexpected});
const server=createServer(async(req,res)=>{
 const abort=new AbortController();res.on('close',()=>abort.abort());
 let reader;
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=Buffer.concat(chunks);
  const response=await host.handle(new Request(origin+req.url,{method:req.method,headers:req.headers,signal:abort.signal,...(body.length?{body}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.flushHeaders();
  if(response.body){
   reader=response.body.getReader();
   while(!abort.signal.aborted){
    const {done,value}=await reader.read();if(done||abort.signal.aborted)break;
    res.write(value);
   }
  }
  if(!res.destroyed)res.end();
 }catch{if(!res.headersSent)res.writeHead(500);if(!res.destroyed)res.end()}
 finally{if(reader){await reader.cancel().catch(()=>{});reader.releaseLock()}}
});
let actual=null,actualPanel=null,actualGrant=null;
const observed=[];
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const local='http://127.0.0.1:'+server.address().port;
 const transport=async(url,options)=>{
  assert.ok([origin+INTELLIGENCE_PATH,origin+BEDUBASE_WATCH_PATH].includes(url));
  const mapped=local+new URL(url).pathname;
  const wire=await fetch(mapped,{...options,headers:{...options.headers,origin:frontend}});
  assert.equal(wire.url,mapped);assert.equal(wire.headers.get('access-control-allow-origin'),frontend);
  observed.push({path:new URL(url).pathname,status:wire.status});
  // Node's local URL is not the canonical logical HTTPS URL. Preserve the
  // real response stream/headers/status, but do not claim a TLS origin check.
  return new Response(wire.body,{status:wire.status,headers:wire.headers});
 };
 actual=createIntelligenceBrowserSession({endpointOrigin:origin,readToken:()=>tokenA,
  verify:async()=>json({level:2,provisional:false,expires_at:new Date(expiry).toISOString()}),
  fetcher:transport,onLease:g=>{actualGrant=g;if(g)actualPanel?.attach(g);else actualPanel?.detach()},clock:()=>now});
 actualPanel=createBedubaseController({request:actual.request,watch:actual.watch,isCurrent:actual.isCurrent,clock:()=>now,maxRenewals:0});
 assert.equal(await actual.revalidate(),true);assert.equal(actualGrant.level,2);
 assert.equal(await actualPanel.run(2,'07',2026,'survey_response_count'),true);
 assert.deepEqual(actualPanel.snapshot().items,[projection]); // includes source, basis and sample; no internal ID
 assert.deepEqual(observed.slice(0,2),[{path:BEDUBASE_WATCH_PATH,status:200},{path:INTELLIGENCE_PATH,status:200}]);
 // No NOTIFY: the authoritative revision probe alone must remove the result.
 const withdrawn={revision:2,checkedAt:now,rows:[{...row,status:'withdrawn',aiApproved:false}]};
 const nextProof=await bedubaseExportProof(withdrawn,now);exportHead=withdrawn;proof=nextProof;
 for(let i=0;i<200&&actualPanel.snapshot().items.length;i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(actualPanel.snapshot().items.length,0);assert.equal(actualPanel.snapshot().issue,'reference_changed');
 assert.equal(await actualPanel.run(2,'07',2026,'survey_response_count'),false);
 assert.equal(actualPanel.snapshot().items.length,0);
 assert.equal(actualPanel.snapshot().issue,'source_unavailable');
 console.log('PASS actual loopback HTTP browser adapter + checked host: projection, streaming silent withdrawal, explicit reread denied (synthetic authority)');
}finally{
 actual?.dispose();actualPanel?.detach();host.close();server.closeAllConnections();
 await new Promise(r=>server.close(r));
}
