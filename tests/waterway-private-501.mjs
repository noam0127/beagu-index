// Run only in an empty throwaway PostgreSQL cluster on a private Unix socket.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../supabase/functions/_shared/questionnaire-2026.mjs';
import {routePrivate501} from '../supabase/functions/_shared/waterway-private-501.mjs';
const socket=process.env.WW501_TEST_SOCKET;
assert.match(socket||'',/^\/tmp\/ww501-[a-zA-Z0-9]+$/);
assert.equal(fs.realpathSync(socket),socket);
assert.equal(fs.statSync(socket).mode&0o077,0);
const {Client}=createRequire(import.meta.url)('pg');
const client=new Client({host:socket,port:55482,user:'labowner',database:'postgres',ssl:false});
await client.connect();
const sql=async(s,v)=>(await client.query(s,v)).rows;
const read=p=>fs.readFileSync(p,'utf8');
const actor='b3705bda-9b40-4722-8651-cf674b1085cb',session='ac541ff0-d022-4a0a-b640-88aa425c2f2b';
const call=async(op,rev,payload)=>(await sql('select public.beagu_2026_private_501_v1($1,$2,$3) r',[op,rev,payload]))[0].r;
try{
 assert.equal((await sql("select current_setting('listen_addresses') a"))[0].a,'');
 await sql(`create schema beagu_private; create role anon; create role authenticated; create role service_role;
 create table public.beagu_admin_accounts(user_id uuid,enabled boolean,role text);
 insert into public.beagu_admin_accounts values('${actor}',true,'owner');
 create function public.beagu_admin_active_mfa_session(uuid,uuid) returns boolean language sql as $f$select $1='${actor}' and $2='${session}'$f$;`);
 await sql(read('docs/2026-edited-edition-archive-candidate.sql'));
 await sql(read('supabase/2026-waterway-private-501.sql'));
 assert.equal((await call('control',0,{})).status,'HOLD');
 const scope={Utilities:{DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},
   computeDigest:(_,v)=>[...createHash('sha256').update(v).digest()]}};
 vm.createContext(scope);vm.runInContext(read('scripts/beagu-2026-noon-sync.gs'),scope);
 const schools=Array.from({length:4},(_,i)=>({school_id:'X00000'+i,school_name:'가상'+i+'초등학교',
  status:'운영',establishment:'공립',sido_standard:'서울',support_office:'가상교육지원청',school_kind:'초등학교',address:'가상동 '+i}));
 const ids=schools.map(s=>s.school_id);
 scope.beagu26PrepareSchoolIndex(schools);
 const h=['date','B01.','B02.','B03.','B04.',...Object.entries(catalog).flatMap(([id,m])=>m.kind==='grid'?m.rows.map(v=>id+'. ['+v+']'):[id+'.'])];
 const col=scope.questionColumns(h),values=[h],decisions=[];
 for(let i=0;i<4004;i++){
  const school=schools[i%4],row=h.map(()=>''),at=Date.UTC(2026,10,1)+i*60000;
  row[0]=new Date(at).toISOString().slice(0,19).replace('T',' ');
  row[col.region]=school.sido_standard;row[col.office[0]]=school.support_office;
  row[col.school]=school.school_name;row[col.schoolType]='공립';
  h.forEach((field,j)=>{const id=field.slice(0,3);if(catalog[id]&&+id.slice(1)<=17)row[j]='① '+catalog[id].options[0]});
  values.push(row);
  decisions.push([i+2,i===6?'WITHDRAWN':i===20?'INVALID':'ELIGIBLE',school.school_id]);
 }
 const snapshot={startedAt:new Date().toISOString(),schools,values};
 const pin=scope.beagu26ReviewPin501_(snapshot,7,decisions);
 await sql(`insert into beagu_private.waterway_501_control
 (revision,high_water,approved_edition,approved_schools,stopped_schools,paused,pending,reconciled,corrections_verified,review_hash)
 values(7,3000,3000,$1,'{}',false,false,true,true,$2)`,[ids,pin]);
 const basic={version:'schoolinfo-2026-certified-v1',source_year:2026,rows:ids.map(id=>[id,150,20,7,5])};
 const db={rpc:async(name,args)=>{
  assert.equal(name,'beagu_2026_private_501_v1');
  return {data:await call(args.p_op,args.p_revision,args.p_payload)};
 },from:name=>{assert.equal(name,'schools');return {select:()=>({in:async()=>({data:schools})})}}};
 const control=await routePrivate501({kind:'WATERWAY_PRIVATE_501_V1',op:'control',revision:0,payload:{}},db,basic);
 const props=new Map([['BEAGU26_PRIVATE_501','REVIEW_ONLY'],['BEAGU_2026_INGEST_TOKEN','synthetic-only'.repeat(3)]]);
 let wire;const logs=[];
 Object.assign(scope,{
  readBeagu2026SourceSnapshot:()=>snapshot,Logger:{log:s=>logs.push(s)},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
  SpreadsheetApp:{openById:()=>({getSheetByName:n=>{assert.equal(n,'물길_501_검수');return {
   getLastRow:()=>decisions.length+1,getRange:()=>({getFormulas:()=>[],getValues:()=>decisions})}}})},
  beagu26WritePrivateQuestionReviewSheets:()=>true,beagu26SendQuestionSnapshot:()=>true,
  refreshBeagu2026Stats:()=>({privateQaStatus:'OK'}),refreshBeagu2026SchoolCulture:()=>{},
  refreshBeagu2026VI13Private:()=>{},beagu26SendRunReport:()=>{},
  UrlFetchApp:{fetch:(url,opt)=>{
    assert.ok(url.endsWith('/beagu-2026-results-ingest'));
    const r=JSON.parse(opt.payload);
    assert.equal(r.kind,'WATERWAY_PRIVATE_501_V1');
    assert.ok(['control','put'].includes(r.op));
    if(r.op==='put'){assert.ok(!wire);wire=r}
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(r.op==='control'?control:
      {ok:true,status:'AWAITING_501',target:4000,publicationAuthorized:false})};
  }}
 });
 scope.runBeagu2026Hourly();
 assert.ok(wire,logs.filter(x=>x.startsWith('BEAGU26_PRIVATE_501')).join());
 assert.equal(wire.payload.target,4000);assert.equal(wire.payload.carry,2);
 assert.ok(!('rows' in wire.payload)&&!('review' in wire.payload));
 const first=await routePrivate501(wire,db,basic);
 assert.equal(first.status,'AWAITING_501');
 assert.equal((await call('status',0,{actor,session})).target,4000);
 const pending=await call('status',0,{actor,session});
 const claim={actor,session,digest:pending.digest};
 await assert.rejects(call('stage',7,{...claim,session:actor}),/MFA/);
 assert.equal((await call('stage',7,{...claim,digest:'0'.repeat(64)})).status,'HOLD');
 const ack=await call('stage',7,claim);
 assert.equal(ack.status,'STAGED');assert.equal(ack.publicationAuthorized,false);
 assert.equal((await sql('select count(*)::int n from beagu_private.beagu_2026_edition_archive_v1'))[0].n,1);
 await sql("update beagu_private.waterway_501_control set revision=8,stopped_schools=array['X000001']");
 assert.equal((await call('stage',7,claim)).status,'HOLD');
 assert.equal((await call('status',0,{actor,session})).status,'HOLD');
 console.log(JSON.stringify({test:'synthetic GAS with simulated Google/HTTP, real validators + isolated PostgreSQL + fixture MFA',
   scheduledRequests:1,selected:pending.target,carry:pending.carry,queued:first.status,
   invalidSession:'denied',wrongDigest:'held',privateArchive:ack.status,withdrawnRevision:'held',publicationAuthorized:false}));
}finally{await client.end()}
