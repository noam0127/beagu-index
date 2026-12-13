// Run: node tests/culture-chat-cms-v1.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync('js/beagu-culture-magazine-v1.js','utf8');
new Function(code);
const start=code.indexOf('const CARIBE_TAG='),end=code.indexOf('function cmsSetCanonical',start);
assert.ok(start>=0&&end>start);
const {cmsRoute,cmsDate,cmsNormalize,cmsArchiveUrl}=new Function(code.slice(start,end)+'\nreturn {cmsRoute,cmsDate,cmsNormalize,cmsArchiveUrl}')();
const route=s=>cmsRoute(new URLSearchParams(s));
assert.deepEqual(route('issue=31'),{kind:'detail',issue:31});
assert.deepEqual(route('article=r031'),{kind:'detail',issue:31});
assert.deepEqual(route('article=r1000'),{kind:'detail',issue:1000});
assert.deepEqual(route('issue=999999'),{kind:'detail',issue:999999});
for(const n of [1,20,30])assert.equal(route('article=r'+String(n).padStart(3,'0')),null);
for(const bad of ['issue=30','issue=031','issue=1000000','issue=-1','issue=31&issue=32','issue=31&article=r031','issue=31&source=x','article=r000031','archive=1&page=1001','archive=1&page=0&page=1'])assert.equal(route(bad).kind,'invalid',bad);
assert.deepEqual(route('archive=1&page=10'),{kind:'archive',page:10});
assert.deepEqual(route('archive=1&tag=caribe-records&page=10'),{kind:'archive',page:10,tag:'caribe-records'});
assert.equal(cmsArchiveUrl(10,'caribe-records'),'culture-reports.html?archive=1&tag=caribe-records&page=10');
for(const bad of ['archive=1&tag=invalid','archive=1&tag=caribe-records&tag=caribe-records','issue=31&tag=caribe-records','tag=caribe-records'])assert.equal(route(bad).kind,'invalid');
assert.equal(cmsDate('2026-12-10T21:00:00Z'),'2026-12-11');
const doc={issue:31,title:'공개 검증용 가상 글',body:'<script>not executable</script>',source:'공개 출처',limitations:'가상 테스트',published_at:'2026-12-11T00:00:00Z',private_field:'never render'};
assert.equal(cmsNormalize(doc,31,true).body,doc.body);
assert.deepEqual(cmsNormalize({...doc,tags:['caribe-records','unknown']},31,true).tags,['caribe-records']);
assert.equal(cmsNormalize({...doc,tags:['unknown']},31,true).tags,undefined);
assert.equal(cmsNormalize(doc,31,true).private_field,undefined);
for(const bad of [{...doc,issue:32},{...doc,published_at:null},{...doc,body:''},{...doc,source:'x'.repeat(2001)}])assert.throws(()=>cmsNormalize(bad,31,true));
assert.match(code,/markdown\(body,doc\.body\)/);
assert.match(code,/cache:'no-store'/);
assert.match(code,/r\.status===404\?'not_found'/);
const sql=fs.readFileSync('supabase/sql/culture_chat_publish_v1_install.sql','utf8');
assert.equal((sql.match(/security invoker set search_path=''/g)||[]).length,2);
assert.doesNotMatch(sql,/language plpgsql security definer/i);
assert.match(sql,/revoke all on public\.beagu_culture_chat_receipts_v1 from public, anon, authenticated, service_role/);
assert.match(sql,/enable row level security/);
assert.match(sql,/p_issue not between 31 and 999999/);
assert.match(sql,/receipt\.digest<>p_expected_digest or d<>p_expected_digest/);
assert.match(sql,/for update/);
assert.match(sql,/pg_advisory_xact_lock/);
const robots=fs.readFileSync('robots.txt','utf8');
for(const bot of ['GPTBot','ClaudeBot','Google-Extended'])assert.match(robots,new RegExp('User-agent: '+bot+'\\nDisallow: /\\n\\n'));
for(const agent of ['OAI-SearchBot','Claude-SearchBot','*']){const group=robots.split('User-agent: '+agent+'\n')[1].split('\n\n')[0];assert.ok(group.includes('Allow: /culture-reports.html?issue='));}
assert.match(fs.readFileSync('styles/beagu-site-header-v1.css','utf8'),/#beagu-primary-nav > a\[href="culture-reports\.html"\]/);
assert.match(fs.readFileSync('sitemap.xml','utf8'),/\?archive=1/);
console.log('CMS reader / route / ACL source / discovery contract passed; not a Postgres or browser integration test.');


/* Exact candidate source, isolated RPC/HTTP fixture. No live credentials or network. */
async function checkCmsCounters(edgeSource,frontendSource,ResponseCtor,URLCtor,hashCrypto,Encoder){
 let checks=0;const check=(value,label)=>{if(!value)throw Error(label);checks++;};
 const src=edgeSource.replace("import { createClient } from 'npm:@supabase/supabase-js@2.58.0';","")
  .replace("(s:unknown):number|null=>","(s)=>")
  .replace("const out:Record<string,{views:number,hearts:number,liked:boolean}>={};","const out={};");
 let handle,reply,calls=[];
 const deno={env:{get:()=> 'fixture-only'},serve:fn=>handle=fn};
 const client=()=>({rpc:async(name,args)=>{calls.push({name,args});return reply;}});
 new Function('Deno','createClient','Response','URL','crypto','TextEncoder',src)(deno,client,ResponseCtor,URLCtor,hashCrypto,Encoder);
 const visitor='11111111-1111-4111-8111-111111111111';
 async function request(method,record,expected){
  calls=[];reply={data:method==='GET'?{r031:record}:record,error:null};
  const res=await handle({method,url:'https://fixture.invalid/?keys=r031',headers:{get:k=>k==='origin'?'https://baeguindex.com':k==='content-type'?'application/json':null},
   text:async()=>JSON.stringify({key:'r031',visitor,action:'heart'})});
  check(res.status===expected,method+' expected '+expected+' for '+JSON.stringify(record));
  check(calls.length===1&&calls[0].name===(method==='GET'?'beagu_culture_cms_counts_v1':'beagu_culture_cms_engage_v1'),'existing RPC only');
  check(!JSON.stringify(calls[0]).includes(visitor),'no raw visitor RPC payload');
  const output=await res.json();
  if(expected===200){const row=method==='GET'?output.counts.r031:output;check(row.views===record.views&&row.hearts===record.hearts&&row.liked===true&&Object.keys(row).sort().join(',')==='hearts,liked,views','exact nonnegative response allowlist');}
  else check(output.error==='service_unavailable'&&Object.keys(output).length===1,'invalid counters fail closed');
 }
 for(const method of ['GET','POST']){
  for(const value of [0,1,Number.MAX_SAFE_INTEGER])await request(method,{views:value,hearts:value,liked:true,private_field:'fixture'},200);
  for(const bad of [-1,null,'', '1',1.5,Number.MAX_SAFE_INTEGER+1,undefined])for(const key of ['views','hearts']){
   const record={views:1,hearts:1,liked:true};record[key]=bad;await request(method,record,503);
  }
 }
 const start=frontendSource.indexOf('async function act(item,action){'),end=frontendSource.indexOf('async function shareItem(',start);
 check(start>=0&&end>start,'actual frontend act found');
 const makeAct=new Function('state','metrics','safeStatus','detail','updateDetailMetrics','render',frontendSource.slice(start,end)+'\nreturn act;');
 for(const [v,h] of [[-1,2],[2,-1],[0,0]]){
  const state={available:true,visitor,counts:{r031:{views:7,hearts:3,liked:false}},cmsBusy:false};
  const messages=[];const act=makeAct(state,async()=>({views:v,hearts:h,liked:true}),x=>messages.push(x),null,()=>{},()=>{});
  await act({id:'r031',kind:'cms'},'heart');
  check(state.counts.r031.views===(v<0||h<0?7:v)&&state.counts.r031.hearts===(v<0||h<0?3:h),'frontend keeps last valid counts');
  check(state.cmsBusy===false,'busy released');
  check(messages.length===1&&(v<0||h<0?messages[0].includes('다시 시도'):messages[0].includes('반영되었습니다')),'frontend visible result');
 }
 return checks;
}

checkCmsCounters(fs.readFileSync('supabase/functions/beagu-culture-cms-engagement-v1/index.ts','utf8'),code,Response,URL,require('node:crypto').webcrypto,TextEncoder).then(n=>console.log('CMS exact handler counter regression: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});

// Actual board handler, read-only fixture for tagged summaries and detail.
async function checkCaribeBoard(){
 const {createBoardHandler}=await import('../supabase/functions/beagu-culture-board-v1/handler.mjs');
 const data=[{issue:40,title:'기록 원제',source:'[카리브해매너티의 기록] 인디스쿨',body:'원문',limitations:'과거 기록',status:'published',published_at:'2026-12-13T00:00:00Z',updated_at:'2026-12-13T00:00:00Z'},{issue:39,title:'다른 리포트',source:'기록 속 카리브해매너티의 기록',status:'published'},{issue:41,title:'초안',source:'[카리브해매너티의 기록] 인디스쿨',status:'draft'}];
 const db={from(){let rows=data.slice(),selected='';const q={select(v){selected=v;return q},eq(k,v){rows=rows.filter(r=>r[k]===v);return q},like(k,v){assert.equal(v,'[카리브해매너티의 기록] %');rows=rows.filter(r=>r[k].startsWith(v.slice(0,-1)));return q},order(){return q},range(a,b){return Promise.resolve({data:rows.slice(a,b+1).map(project),error:null})},maybeSingle(){return Promise.resolve({data:rows[0]?project(rows[0]):null,error:null})}};function project(r){return Object.fromEntries(selected.split(',').map(k=>[k,r[k]]))}return q}};
 const handle=createBoardHandler(db,()=>false);async function get(query,status=200){const r=await handle(new Request('https://fixture.invalid/?'+query));assert.equal(r.status,status);return r.json()}
 const all=await get('action=reports');assert.equal(all.items.length,2);assert.deepEqual(all.items[0].tags,['caribe-records']);assert.equal(all.items[0].source,undefined);assert.equal(all.items[1].tags,undefined);
 const filtered=await get('action=reports&tag=caribe-records');assert.deepEqual(filtered.items.map(x=>x.issue),[40]);assert.equal(filtered.items[0].title,'기록 원제');
 const agent=await get('action=reports&tag=caribe-records&format=agent');assert.deepEqual(agent.items[0].tags,['caribe-records']);assert.equal(agent.items[0].source,undefined);
 const detail=await get('action=report&issue=40');assert.equal(detail.item.body,'원문');assert.deepEqual(detail.item.tags,['caribe-records']);
 await get('action=report&issue=41',404);await get('action=reports&tag=unknown',400);await get('action=reports&tag=caribe-records&tag=caribe-records',400);
}
checkCaribeBoard().then(()=>console.log('Caribe tag fixture passed')).catch(e=>{console.error(e);process.exitCode=1;});
