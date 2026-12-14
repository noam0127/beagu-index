import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {HOME_FEED_MEAN_ACTION,HOME_FEED_MEAN_METHOD,parseHomeFeedMeanRequest,projectHomeFeedMeans,createPublicHomeFeedMeanAction} from '../supabase/functions/_shared/home-feed-percentile-mean-v1.mjs';
const require=createRequire(import.meta.url);
const {createHomeFeedMeanLoader,parseResponse}=require('../js/home-feed-percentile-mean-v1.js');
const scope=(schoolIds=[],regionIds=[])=>({action:HOME_FEED_MEAN_ACTION,schoolIds,regionIds});
const ready=(id,mean=50,years=[2023,2024,2025,2026],schoolCount=1)=>({id,mean,years,schoolCount,status:'ready'});
const missing=id=>({id,mean:null,years:[],schoolCount:0,status:'missing'});
const payload=(schools=[],regions=[])=>({schema:1,period:[2023,2026],method:HOME_FEED_MEAN_METHOD,schools,regions});
const response=data=>({ok:true,status:200,json:async()=>data});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const ids=length=>Array.from({length},(_,i)=>'A'+String(i+1).padStart(6,'0'));
const echo=request=>payload(request.schoolIds.map(id=>ready(id)),request.regionIds.map(id=>ready(id,60,[2023,2026],3)));

test('public scope is bounded, canonical and has no session/level input',()=>{
 assert.deepEqual(parseHomeFeedMeanRequest(scope(['A000001'],['national','부산\u001f','강원\u001f강릉교육지원청'])),{schoolIds:['A000001'],regionIds:['national','부산\u001f','강원\u001f강릉교육지원청']});
 for(const value of [null,{},scope(),scope(ids(21)),scope([],Array(7).fill('national')),scope(['A000001','A000001']),scope(['bad']),scope([],['전국']),scope([],['부산\u001f잘못된이름']),scope([],['부산\u001f북부교육지원청\u0000']),scope([],['경남\u001f창원교육지원청(마산센터)']),{...scope(['A000001']),level:2},{...scope(['A000001']),token:'secret'},{action:HOME_FEED_MEAN_ACTION,schoolIds:null}])assert.equal(parseHomeFeedMeanRequest(value),null);
});

test('projection preserves zero and explicit missing, refuses extra or inconsistent data',()=>{
 const request=parseHomeFeedMeanRequest(scope(['A000001','A000002']));
 const good=payload([ready('A000001',0,[2026]),missing('A000002')]);
 assert.deepEqual(projectHomeFeedMeans(good,request),good);
 assert.equal(parseResponse(good,request.schoolIds,[]).schools.get('A000001').mean,0);
 const invalid=[
  {...good,percentile2026:0},payload([{...ready('A000001'),questions:[]},missing('A000002')]),
  payload([ready('A000001'),ready('A000001')]),payload([ready('A000001'),ready('A000003')]),
  payload([ready('A000001',1,[]),missing('A000002')]),payload([ready('A000001',1,[2026,2023]),missing('A000002')]),
  payload([ready('A000001',1,[2026],2),missing('A000002')]),payload([ready('A000001',NaN),missing('A000002')]),
  payload([ready('A000001',100.01),missing('A000002')]),payload([ready('A000001'),{...missing('A000002'),mean:0}]),
  {...good,period:[2023,2025]}
 ];
 for(const data of invalid){assert.equal(projectHomeFeedMeans(data,request),null);assert.throws(()=>parseResponse(data,request.schoolIds,[]));}
});

test('actual public action validates before admission and returns only reviewed RPC projection',async()=>{
 let admissions=0,releases=0;const calls=[];
 const read=createPublicHomeFeedMeanAction({readAdmission:{acquire:async()=>{admissions++;return ()=>releases++;}},admin:{rpc:async(name,args)=>{calls.push({name,args});return {data:payload([ready('A000001',0,[2026])]),error:null};}}});
 assert.equal((await read({...scope(['A000001']),level:2})).status,400);assert.equal(admissions,0);assert.equal(calls.length,0);
 const result=await read(scope(['A000001']));assert.equal(result.status,200);assert.equal(result.body.schools[0].mean,0);
 assert.deepEqual(calls,[{name:'beagu_home_feed_means_v1',args:{p_school_ids:['A000001'],p_region_ids:[]}}]);assert.equal(releases,1);
 for(const rpcResult of [{error:{code:'PGRST202'}},{data:null},{data:payload([ready('A000002')])}]){
  const action=createPublicHomeFeedMeanAction({readAdmission:{acquire:async()=>()=>releases++},admin:{rpc:async()=>rpcResult}});
  assert.deepEqual(await action(scope(['A000001'])),{status:503,body:{error:'HOME_FEED_MEANS_UNAVAILABLE'}});
 }
 const busy=createPublicHomeFeedMeanAction({readAdmission:{acquire:async()=>null},admin:{rpc:()=>assert.fail('no read without admission')}});
 assert.equal((await busy(scope(['A000001']))).body.error,'READ_BUSY');
 const thrown=createPublicHomeFeedMeanAction({readAdmission:{acquire:async()=>()=>releases++},admin:{rpc:async()=>{throw Error('private detail');}}});
 assert.deepEqual(await thrown(scope(['A000001'])),{status:503,body:{error:'HOME_FEED_MEANS_UNAVAILABLE'}});assert.equal(releases,5);
});

test('browser loader coalesces calls, bounds batches and sends no credentials',async()=>{
 const calls=[];let clock=0;
 const loader=createHomeFeedMeanLoader({now:()=>clock,fetchImpl:async(url,options)=>{const request=JSON.parse(options.body);calls.push({url,options,request});return response(echo(request));}});
 const [a,b]=await Promise.all([loader.loadSchools(ids(18)),loader.loadSchools(ids(25))]);
 assert.equal(a.size,18);assert.equal(b.size,25);assert.equal(calls.length,2);assert.deepEqual(calls.map(x=>x.request.schoolIds.length),[20,5]);
 for(const {options} of calls){assert.deepEqual(options.headers,{'Content-Type':'application/json'});assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');}
 await loader.loadSchools(ids(25));assert.equal(calls.length,2);
 clock=30001;await loader.loadSchools(['A000001']);assert.equal(calls.length,3);
 const regionIds=['national',...Array.from({length:10},(_,i)=>'부산\u001f'+('가'.repeat(100))+i+'교육지원청')];
 await loader.loadRegions(regionIds);
 for(const {options,request} of calls.slice(3)){assert.ok(request.regionIds.length<=6);assert.ok(Buffer.byteLength(options.body)<=900);}
});

test('global browser adapter is independent of stored session and level',async()=>{
 const script=await readFile(new URL('../js/home-feed-percentile-mean-v1.js',import.meta.url),'utf8'),calls=[];
 for(const level of [0,1,2,3]){
  const window={document:{documentElement:{dataset:{level}}},fetch:async(url,options)=>{calls.push(options);return response(echo(JSON.parse(options.body)));}};
  Object.defineProperty(window,'localStorage',{get(){assert.fail('public mean must not read session storage');}});
  vm.runInNewContext(script,{window,TextEncoder,AbortController,setTimeout,clearTimeout,queueMicrotask,Map,Set,console});
  assert.equal((await window.BeaguHomeFeedMeans.loadSchools(['A000001'])).get('A000001').mean,50);
 }
 assert.equal(new Set(calls.map(x=>x.body)).size,1);assert.ok(calls.every(x=>Object.keys(x.headers).length===1));
});

test('missing data resolves explicitly; unavailable or malformed endpoints reject and are retryable',async()=>{
 let mode='unavailable',count=0;
 const loader=createHomeFeedMeanLoader({fetchImpl:async()=>{count++;return mode==='unavailable'?{ok:false,status:503}:mode==='malformed'?response(payload([])):response(payload([missing('A000001')]));}});
 await assert.rejects(loader.loadSchools(['A000001']),{code:'HOME_FEED_MEANS_UNAVAILABLE'});
 mode='malformed';await assert.rejects(loader.loadSchools(['A000001']),{code:'INVALID_HOME_FEED_MEANS'});
 mode='missing';assert.deepEqual((await loader.loadSchools(['A000001'])).get('A000001'),{mean:null,years:[],schoolCount:0,status:'missing'});assert.equal(count,3);
});

test('aborting a card consumer does not abort another consumer of the shared request',async()=>{
 const pending=deferred();let networkSignal,calls=0;
 const loader=createHomeFeedMeanLoader({fetchImpl:async(url,options)=>{calls++;networkSignal=options.signal;return pending.promise;}});
 const signal=new AbortController(),a=loader.loadSchools(['A000001'],{signal:signal.signal}),b=loader.loadSchools(['A000001']);
 const aborted=assert.rejects(a,{name:'AbortError'});await tick();signal.abort();await aborted;assert.equal(networkSignal.aborted,false);
 pending.resolve(response(payload([ready('A000001')])));assert.equal((await b).get('A000001').mean,50);assert.equal(calls,1);
 const already=new AbortController();already.abort();await assert.rejects(loader.loadSchools(['A000002'],{signal:already.signal}),{name:'AbortError'});assert.equal(calls,1);
});

test('forced and cleared reads cannot let a late response overwrite newer cached values',async()=>{
 const requests=[];const loader=createHomeFeedMeanLoader({fetchImpl:()=>{const request=deferred();requests.push(request);return request.promise;}});
 const old=loader.loadSchools(['A000001']);await tick();const fresh=loader.loadSchools(['A000001'],{force:true});await tick();
 requests[1].resolve(response(payload([ready('A000001',80)])));assert.equal((await fresh).get('A000001').mean,80);
 requests[0].resolve(response(payload([ready('A000001',20)])));assert.equal((await old).get('A000001').mean,20);
 assert.equal((await loader.loadSchools(['A000001'])).get('A000001').mean,80);assert.equal(requests.length,2);
 const beforeClear=loader.loadSchools(['A000002']);await tick();loader.clearCache();requests[2].resolve(response(payload([ready('A000002',10)])));await beforeClear;
 const afterClear=loader.loadSchools(['A000002']);await tick();assert.equal(requests.length,4);requests[3].resolve(response(payload([ready('A000002',60)])));assert.equal((await afterClear).get('A000002').mean,60);
});

test('dispatch stays at two requests and force before dispatch coalesces',async()=>{
 const pending=[];let running=0,max=0;
 const loader=createHomeFeedMeanLoader({fetchImpl:async(url,options)=>{running++;max=Math.max(max,running);const item=deferred();pending.push({item,request:JSON.parse(options.body)});try{return await item.promise;}finally{running--;}}});
 const all=loader.loadSchools(ids(65));await tick();assert.equal(pending.length,2);
 for(let i=0;i<4;i++){const entry=pending[i];entry.item.resolve(response(echo(entry.request)));await tick();}
 assert.equal((await all).size,65);assert.equal(max,2);
 const x=loader.loadSchools(['A000100']),y=loader.loadSchools(['A000100'],{force:true});await tick();assert.equal(pending.length,5);pending[4].item.resolve(response(echo(pending[4].request)));await Promise.all([x,y]);
});

// Optional runner dependency is deliberately outside the git repository. Set
// BEAGU_PGLITE_PATH to @electric-sql/pglite's installed directory to execute the
// real migration and fixture locally; it never connects to Supabase.
test('real SQL computes available-year then equal-school means and enforces release filters',{skip:!process.env.BEAGU_PGLITE_PATH},async()=>{
 const {PGlite}=require(process.env.BEAGU_PGLITE_PATH),db=new PGlite();
 try{
  await db.exec(await readFile(new URL('./fixtures/home-feed-percentile-mean-v1.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/home-feed-percentile-mean-v1.sql',import.meta.url),'utf8'));
  const call=async(schools=[],regions=[])=>{const {rows}=await db.query('SELECT public.beagu_home_feed_means_v1($1::text[],$2::text[]) AS result',[schools,regions]);return rows[0].result;};
  let data=await call(ids(7),['부산\u001f','경남\u001f창원교육지원청','national']);
  assert.ok(projectHomeFeedMeans(data,parseHomeFeedMeanRequest(scope(ids(7),['부산\u001f','경남\u001f창원교육지원청','national']))));
  const schools=new Map(data.schools.map(row=>[row.id,row])),regions=new Map(data.regions.map(row=>[row.id,row]));
  assert.equal(schools.get('A000001').mean,30);assert.equal(schools.get('A000002').mean,100);assert.deepEqual(schools.get('A000002').years,[2023]);
  assert.equal(schools.get('A000003').mean,0);assert.equal(schools.get('A000004').status,'missing');assert.equal(schools.get('A000005').mean,40);assert.equal(schools.get('A000006').mean,20);assert.equal(schools.get('A000007').mean,80);
  assert.equal(regions.get('부산\u001f').mean,65);assert.equal(regions.get('부산\u001f').schoolCount,2);assert.deepEqual(regions.get('부산\u001f').years,[2023,2024,2025,2026]);
  assert.equal(regions.get('경남\u001f창원교육지원청').mean,20);assert.equal(regions.get('national').mean,45);assert.equal(regions.get('national').schoolCount,6);
  assert.equal(JSON.stringify(data).includes('questions'),false);assert.equal((await call(['Z999999'])).schools[0].status,'missing');
  for(const bad of [[ids(21),[]],[['bad'],[]],[['A000001','A000001'],[]],[[],['부산']],[[],[]]])assert.equal(await call(...bad),null);
  await db.exec("INSERT INTO beagu_private.beagu_2026_percentile_v13_decisions VALUES(4,'A000007',1,'REVOKE','2026-01-03T00:00:00Z')");
  assert.equal((await call(['A000007'])).schools[0].status,'missing');
  await db.exec("INSERT INTO beagu_private.beagu_2026_percentile_v13_decisions VALUES(5,'A000007',1,'APPROVE','2026-01-04T00:00:00Z')");
  assert.equal((await call(['A000007'])).schools[0].mean,80);
  await db.exec("INSERT INTO public.beagu_school_report_yearly VALUES('A000001',2023,10,'PUBLISHED',true)");assert.equal((await call(['A000001'])).schools[0].mean,30);
  await db.exec("INSERT INTO public.beagu_school_report_yearly VALUES('A000001',2023,11,'PUBLISHED',true)");assert.equal(await call(['A000001']),null);
  await db.exec("DELETE FROM public.beagu_school_report_yearly WHERE percentile=11; INSERT INTO public.beagu_edited_school_rows SELECT * FROM public.beagu_edited_school_rows WHERE school_id='A000003'");assert.equal(await call(['A000003']),null);
  await db.exec("DELETE FROM public.beagu_edited_school_rows WHERE school_id='A000003'; INSERT INTO public.beagu_edited_school_rows VALUES('A000003',2026,'2026 최종 편집본','APPROVED','{\"percentile\":\"0\"}')");assert.equal(await call(['A000003']),null);
  await db.exec("SET ROLE anon");await assert.rejects(call(['A000001']),/permission denied/);await db.exec('RESET ROLE; SET ROLE authenticated');await assert.rejects(call(['A000001']),/permission denied/);
  await db.exec('RESET ROLE; SET ROLE service_role');assert.equal((await call(['A000001'])).schools[0].mean,30);await db.exec('RESET ROLE');
  await db.exec("UPDATE public.beagu_edited_school_rows SET release_status='REJECTED'");assert.equal(await call(['A000001']),null);
 }finally{await db.close();}
});
