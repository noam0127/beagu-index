// DEV-0713: browser candidate protocol with synthetic responses only.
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
  return new Response(new ReadableStream({start(c){watchController=c;c.enqueue(new TextEncoder().encode('ready\\n'))}}),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Beagu-Watch-Epoch':epoch}});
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
 watchController.enqueue(new TextEncoder().encode('changed\\n'));
 for(let i=0;i<20&&panel.snapshot().items.length;i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(panel.snapshot().items.length,0);assert.equal(panel.snapshot().issue,'reference_changed');
 replyMode='late';const late=session.request(q,lease,signal());token=tokenB;
 assert.equal((await late).ok,false);assert.equal(session.isCurrent(lease),false);
 replyMode='good';level=1;assert.equal(await session.revalidate(),true);assert.equal(grant.level,1);
 const count=fetches.length;assert.equal((await session.request(q,grant.lease,signal())).ok,false);assert.equal(fetches.length,count);
 replyMode='denied';await session.request(bedubaseCommand(1,'02',2026,'school_count'),grant.lease,signal());assert.equal(grant,null);
 console.log('PASS explicit browser transport: anonymous/verified levels, fixed POST, no-store, bounded body, token rotation, watch withdrawal, no raw question');
}finally{session.dispose();panel?.detach()}
