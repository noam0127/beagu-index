import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGUSER,'postgres');assert.equal(process.env.PGDATABASE,'postgres');
const read=name=>readFileSync('supabase/migrations/'+name,'utf8');
const targets=[
 ['20261120_admin_dashboard_v1.sql','beagu_admin_dashboard_v1','text'],
 ['20261120_admin_hourly_live_presence.sql','beagu_admin_live_traffic_v1','text'],
 ['20261120_admin_page_perf_v1.sql','beagu_admin_page_perf_v1','text'],
 ['20261120_admin_mfa_session_collector_guard.sql','beagu_admin_active_mfa_session','uuid,uuid'],
 ['20261120120000_beagu_2026_admin_private_review_queue.sql','beagu_2026_admin_review_queue','text,integer,integer']
];
let sql="begin; create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz);\n";
sql+=read('20261120_admin_access_mfa_audit.sql')+'\n';
sql+='set check_function_bodies=off;\n';
for(const [file,name,args] of targets){
 const src=read(file);
 const re=new RegExp('create or replace function public\\.'+name+'\\([\\s\\S]*?\\bas\\s+(\\$[a-zA-Z0-9_]*\\$)[\\s\\S]*?\\1;','i');
 const def=src.match(re)?.[0];assert.ok(def,name+' original function missing');
 const acl=src.split('\n').filter(line=>new RegExp('^(revoke|grant) .*function public\\.'+name+'\\(','i').test(line));
 assert.equal(acl.length,2,name+' ACL missing');
 sql+=def+'\n'+acl.join('\n')+'\n';
}
sql+='do $$ begin\n';
for(const role of ['anon','authenticated']) {
 for(const table of ['beagu_admin_accounts','beagu_admin_audit_events'])sql+="if has_table_privilege('"+role+"','public."+table+"','SELECT') then raise exception 'unexpected table select'; end if;\n";
 for(const [,name,args] of targets)sql+="if has_function_privilege('"+role+"','public."+name+"("+args+")','EXECUTE') then raise exception 'unexpected RPC execute: "+name+"'; end if;\n";
}
for(const [,name,args] of targets)sql+="if not has_function_privilege('service_role','public."+name+"("+args+")','EXECUTE') then raise exception 'service missing execute'; end if;\n";
sql+="if (select count(*) from pg_class where oid in ('public.beagu_admin_accounts'::regclass,'public.beagu_admin_audit_events'::regclass) and relrowsecurity)<>2 then raise exception 'RLS missing'; end if; end $$; rollback;\n";
// Actual migration definitions/ACLs; body checking disabled, so no aggregate dependency execution.
execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d','postgres'],{input:sql,stdio:['pipe','inherit','inherit'],env:{PATH:process.env.PATH,PGPASSWORD:process.env.PGPASSWORD}});
console.log('PASS actual migration ACL/RLS in disposable PostgreSQL');

/* Reuse this existing disposable-PostgreSQL CI job for the school-comment
 * migration regression. No production endpoint, new CI job or dependency.
 * Explicit loopback and a separately named empty database; the fixture
 * itself checks its database name and rolls back every synthetic row.
 */
const commentDb='beagu_school_comments_fixture';
const fixtureEnv={PATH:process.env.PATH,PGPASSWORD:process.env.PGPASSWORD};
const localPsql=(db,args)=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d',db,...args],{stdio:'inherit',env:fixtureEnv});
// Reuse the same disposable fixture transaction, but commit it only in this
// guarded CI database so separate PostgreSQL clients can see the synthetic rows.
// Default standalone SQL fixture still rolls back; DROP DATABASE is mandatory.
const fixture=readFileSync('tests/school-comments-postgres-fixture.sql','utf8');
assert.equal((fixture.match(/^ROLLBACK;$/gm)||[]).length,1);
assert.ok(fixture.includes("current_database() <> 'beagu_school_comments_fixture'"));
const setup=fixture.replace(/^\\ir \.\.\/supabase\//gm,'\\i supabase/')
 .replace(/^ROLLBACK;$/m,"UPDATE beagu_private.challenge_referral_profiles SET disabled=false,valid_referrals=1;\nCOMMIT;")
 .replace('sequential fixture passed (not concurrency or production integration)','sequential fixture passed; synthetic rows retained for concurrency only');
assert.ok(!setup.includes('\\ir ../supabase/'));
const cli=['-X','-A','-t','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d',commentDb];
const scalar=sql=>execFileSync('psql',[...cli,'-c',sql],{encoding:'utf8',env:fixtureEnv,timeout:5000}).trim();
const q=x=>x===null?'NULL':"'"+String(x).replaceAll("'","''")+"'";
const call=(s,d,op,req=null,target=null,body=null,liked=null)=>
 'SELECT public.beagu_school_comments_v1('+[s.repeat(64),d.repeat(64),op,'B000002',req,target,body,liked].map(q).join(',')+');';
const jsonLine=out=>JSON.parse(out.split(/\r?\n/).find(l=>l.startsWith('{')));
const children=new Set();
function client(name){
 const p=spawn('psql',cli,{env:{...fixtureEnv,PGAPPNAME:name},stdio:['pipe','pipe','pipe']});
 children.add(p);
 let out='',err='';
 p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8');
 p.stdout.on('data',s=>out+=s);p.stderr.on('data',s=>err+=s);
 p.stdin.on('error',()=>{});
 const done=new Promise(resolve=>{
  p.once('error',e=>resolve({code:-1,out,err:String(e)}));
  p.once('close',code=>{children.delete(p);resolve({code,out,err});});
 });
 return {p,done,output:()=>out};
}
async function until(check,label){
 for(let i=0;i<100;i++){if(check())return;await delay(50);}
 throw Error('Timed out: '+label);
}
async function completed(c){
 let result=await Promise.race([c.done,delay(10000, null,{ref:false})]);
 assert.ok(result,'psql client timeout');
 assert.equal(result.code,0,result.err);
 return jsonLine(result.out);
}
async function pair(first,second,label){
 const a=client('beagu_comment_fixture_first');
 let b;
 try{
  a.p.stdin.write("BEGIN;\nSET LOCAL statement_timeout='15s';\n"+first+"\n\\echo LOCK_HELD\n");
  await until(()=>a.output().includes('LOCK_HELD'),label+' first transaction');
  b=client('beagu_comment_fixture_second');
  b.p.stdin.end("SET statement_timeout='15s';\n"+second+"\n\\q\n");
  await until(()=>scalar("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE datname=current_database() AND application_name='beagu_comment_fixture_second' AND cardinality(pg_blocking_pids(pid))>0);")==='t',label+' actual lock contention');
  a.p.stdin.end("COMMIT;\n\\q\n");
  const results=await Promise.all([completed(a),completed(b)]);
  console.log('PASS actual overlapping transactions and lock contention: '+label);
  return results;
 }finally{
  if(children.has(a.p))a.p.kill();
  if(b&&children.has(b.p))b.p.kill();
 }
}
localPsql('postgres',['-c','CREATE DATABASE '+commentDb]);
try {
 execFileSync('psql',cli,{input:setup,stdio:['pipe','inherit','inherit'],env:fixtureEnv,timeout:60000});
 const nonce='00000000-0000-4000-8000-000000000030';
 const create=call('b','2','create',nonce,null,'concurrent synthetic fixture');
 const [created,replayed]=await pair(create,create,'same author and nonce');
 assert.equal(created.replayed,false);assert.equal(replayed.replayed,true);
 assert.equal(created.id,replayed.id);
 const id=created.id;assert.match(id,/^[a-f0-9-]{36}$/);
 assert.equal(scalar("SELECT count(*) FROM public.beagu_postit_posts WHERE client_request_id="+q(nonce)+";"),'1');
 const like=call('c','3','set_like',null,id,null,true);
 const likes=await pair(like,like,'same actor duplicate like');
 assert.deepEqual(likes.map(x=>x.likes),[1,1]);
 const reports=await pair(call('c','3','report',null,id),call('d','4','report',null,id),'independent reports');
 assert.deepEqual(reports.map(x=>x.hidden),[false,false]);
 assert.equal(scalar("SELECT count(*) FROM public.beagu_postit_reactions WHERE target_id="+q(id)+" AND kind='report';"),'2');
 assert.equal(JSON.parse(scalar(call('a','1','report',null,id))).hidden,true);
 assert.equal(JSON.parse(scalar(call('b','2','list'))).count,0);
 assert.equal(scalar("SELECT status FROM public.beagu_postit_posts WHERE id="+q(id)+";"),'school_hidden');
 console.log('PASS concurrent nonce/like/report and final visibility assertions');
} finally {
 for(const p of children)p.kill();
 await delay(100);
 localPsql('postgres',['-c','DROP DATABASE '+commentDb+' WITH (FORCE)']);
}
console.log('PASS school-comment migration and concurrent requests in disposable PostgreSQL');
