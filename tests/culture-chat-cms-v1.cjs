// Run: node tests/culture-chat-cms-v1.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync('js/beagu-culture-magazine-v1.js','utf8');
new Function(code);
const start=code.indexOf('const cmsIssue='),end=code.indexOf('function cmsSetCanonical',start);
assert.ok(start>=0&&end>start);
const {cmsRoute,cmsDate,cmsNormalize}=new Function(code.slice(start,end)+'\nreturn {cmsRoute,cmsDate,cmsNormalize}')();
const route=s=>cmsRoute(new URLSearchParams(s));
assert.deepEqual(route('issue=31'),{kind:'detail',issue:31});
assert.deepEqual(route('article=r031'),{kind:'detail',issue:31});
assert.deepEqual(route('article=r1000'),{kind:'detail',issue:1000});
assert.deepEqual(route('issue=999999'),{kind:'detail',issue:999999});
for(const n of [1,20,30])assert.equal(route('article=r'+String(n).padStart(3,'0')),null);
for(const bad of ['issue=30','issue=031','issue=1000000','issue=-1','issue=31&issue=32','issue=31&article=r031','issue=31&source=x','article=r000031','archive=1&page=1001','archive=1&page=0&page=1'])assert.equal(route(bad).kind,'invalid',bad);
assert.deepEqual(route('archive=1&page=10'),{kind:'archive',page:10});
assert.equal(cmsDate('2026-12-10T21:00:00Z'),'2026-12-11');
const doc={issue:31,title:'공개 검증용 가상 글',body:'<script>not executable</script>',source:'공개 출처',limitations:'가상 테스트',published_at:'2026-12-11T00:00:00Z',private_field:'never render'};
assert.equal(cmsNormalize(doc,31,true).body,doc.body);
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


/* Reader UI interaction regression, executing the exact archive renderer with an
   isolated DOM fixture. This does not substitute for a real browser/layout test. */
async function checkReaderArchive(frontendSource){
 let checks=0;const check=(ok,label)=>{if(!ok)throw Error('reader UI: '+label);checks++;};
 function cut(start,end){const a=frontendSource.indexOf(start),b=frontendSource.indexOf(end,a);check(a>=0&&b>a,'source boundaries '+start);return frontendSource.slice(a,b);}
 class Node{
  constructor(tag,txt,klass){this.tag=tag;this.txt=txt??'';this.klass=klass??'';this.children=[];this.attrs={};this.events={};this.disabled=false;this.value='';this.classList={add:x=>this.klass+=' '+x};}
  append(...nodes){for(const n of nodes){this.children.push(n);if(this.tag==='select'&&this.children.length===1)this.value=n.value;}}
  prepend(...nodes){this.children.unshift(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  get options(){return this.children;}
  get textContent(){return this.txt+this.children.map(n=>n.textContent).join(' ');}
  set textContent(v){this.txt=String(v);this.children=[];}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this.events[k]=fn;}
  fire(k){this.events[k]();}
 }
 const el=(tag,txt,klass)=>new Node(tag,txt,klass);
 const append=(p,...c)=>{p.append(...c);return p;};
 const link=(txt,href,klass)=>{const n=el('a',txt,klass);n.href=href;return n;};
 const find=(node,pred)=>pred(node)?node:node.children.map(n=>find(n,pred)).find(Boolean);
 const all=(node,pred)=>[...(pred(node)?[node]:[]),...node.children.flatMap(n=>all(n,pred))];
 const {cmsNormalize,cmsKey}=new Function(cut('const cmsIssue=','async function cmsMetrics')+'\nreturn {cmsNormalize,cmsKey};')();
 const {matchesQuery}=new Function(cut('const normalizeQuery=','const detail=')+'\nreturn {matchesQuery};')();
 const countTextFactory=new Function('state',cut('const countText=','function browserVisitor')+'\nreturn countText;');
 const renderer= cut('async function cmsRender','function cmsError');
 const make=new Function('state','cmsRead','cmsNormalize','cmsShell','el','append','link','matchesQuery','cmsKey','publicDate','countText','cmsSetCanonical','cmsMetrics',renderer+'\nreturn cmsRender;');
 const rows=[
  {issue:31,title:'민원대응팀',published_at:'2026-12-11T01:00:00Z',private_field:'PRIVATE_TEST_ONLY'},
  {issue:32,title:'졸업앨범',published_at:'2026-12-11T02:00:00Z'},
  {issue:33,title:'<script>안전한 텍스트</script>',published_at:'2026-12-12T01:00:00Z'}
 ];
 const counts={r031:{views:30,hearts:1},r032:{views:10,hearts:8},r033:{views:2,hearts:2}};
 async function fixture(items,page,ok){
  const state={counts:{},available:false};let root,canonical,reads=0,metricReads=0;
  const run=make(state,async(action,params)=>{reads++;check(action==='reports'&&params.page===page,'existing list endpoint');return {items};},cmsNormalize,title=>{root=el('article');root.append(el('h1',title));return root;},el,append,link,matchesQuery,cmsKey,s=>s,countTextFactory(state),q=>canonical=q,async()=>{metricReads++;if(ok){state.counts=counts;state.available=true;}});
  await run({kind:'archive',page});
  check(reads===1&&metricReads===1,'one list request and one metrics pass');
  check(canonical==='?archive=1'+(page?'&page='+page:''),'canonical route preserved');
  return {root,state};
 }
 const {root}=await fixture(rows,0,true);
 const field=find(root,n=>n.tag==='input'),order=find(root,n=>n.tag==='select');
 const list=find(root,n=>n.klass==='culture-archive-list');
 const titles=()=>all(list,n=>n.klass==='culture-item-title').map(n=>n.textContent);
 check(titles().join('|')==='<script>안전한 텍스트</script>|졸업앨범|민원대응팀','newest order and literal title');
 check(!root.textContent.includes('PRIVATE_TEST_ONLY')&&!find(root,n=>n.tag==='script'),'private field excluded and title never executable');
 check(all(root,n=>n.tag==='a').every(n=>n.href.startsWith('culture-reports.html')),'local navigation only');
 check(root.textContent.includes('조회 30')&&root.textContent.includes('♡ 8'),'real fixture counts');
 check(order.options.every(n=>!n.disabled),'valid metrics unlock sort');
 order.value='views';order.fire('change');check(titles()[0]==='민원대응팀','views sort');
 order.value='hearts';order.fire('change');check(titles()[0]==='졸업앨범','heart sort');
 field.value='민원';field.fire('input');check(titles().length===1&&titles()[0]==='민원대응팀','title filtering');
 field.value='2026';field.fire('input');check(!titles().length&&list.textContent.includes('일치하는 글이 없습니다'),'title-only search and empty result');
 field.value='';field.fire('input');check(titles().length===3,'clear search restores list');
 check(!find(root,n=>n.klass==='culture-page-link'),'short first page no fake next');
 const {root:failed}=await fixture(rows,1,false);
 const failOrder=find(failed,n=>n.tag==='select');
 check(failOrder.options.slice(1).every(n=>n.disabled),'unavailable counts disable popularity sorts');
 check(failed.textContent.includes('조회 —')&&failed.textContent.includes('♡ —'),'unknown counts not zero');
 check(find(failed,n=>n.href==='culture-reports.html?archive=1&page=0'),'previous page navigation');
 const full=Array.from({length:30},(_,i)=>({issue:31+i,title:'리포트 '+i,published_at:'2026-12-11T01:00:00Z'}));
 const {root:fullRoot}=await fixture(full,2,false);
 check(find(fullRoot,n=>n.href==='culture-reports.html?archive=1&page=3'),'full page next navigation');
 const {root:empty}=await fixture([],0,false);
 check(empty.textContent.includes('현재 이 페이지에 발행된 글이 없습니다'),'empty archive safe state');
 return checks;
}
checkReaderArchive(code).then(n=>console.log('Reader archive DOM fixture: '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});
