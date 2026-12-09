import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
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
localPsql('postgres',['-c','CREATE DATABASE '+commentDb]);
try {
 localPsql(commentDb,['-f','tests/school-comments-postgres-fixture.sql']);
} finally {
 localPsql('postgres',['-c','DROP DATABASE '+commentDb]);
}
console.log('PASS school-comment migration in disposable PostgreSQL');
