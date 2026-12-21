// Fresh ephemeral PostgreSQL lab only. Never consult a connection string.
import {readFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare} from '../scripts/domain50/review.mjs';
import {catalogRows} from '../scripts/domain50/calculate.mjs';
import {packet} from '../scripts/domain50/owner/packet.mjs';
import {formula} from '../scripts/domain50/catalog.mjs';
const pg=createRequire(import.meta.url)('pg');
const dir=mkdtempSync(join(tmpdir(),'r4lab-')),db=join(dir,'db');
const run=(name,...args)=>execFileSync(join(process.env.LAB_PGBIN,name),args,{stdio:'pipe',env:{PATH:process.env.PATH,LC_ALL:'C'}});
run('initdb','-U','lab','--no-sync','--auth-local=trust','--auth-host=reject','-D',db,'-E','UTF8');
run('pg_ctl','-D',db,'-l',join(dir,'db.log'),'-o',"-k "+dir+" -h '' -p 55430",'-w','start');
const c=new pg.Client({host:dir,user:'lab',port:55430,database:'postgres',ssl:false});
try{
 await c.connect();
 const q=(sql,args)=>c.query(sql,args);
 const actor='00000000-0000-4000-8000-000000000001',session='00000000-0000-4000-8000-000000000002';
 await q(`create role anon; create role authenticated;create role service_role;
 create schema beagu_private;
 create table beagu_admin_accounts(user_id uuid,role text,enabled boolean);
 insert into beagu_admin_accounts values('${actor}','owner',true);
 create function beagu_admin_active_mfa_session(uuid,uuid) returns boolean language sql as $$select $1='${actor}' and $2='${session}'$$;
 create table beagu_edited_school_rows(school_id text,source_row int,survey_year int,source_tab text,release_status text,imported_at timestamptz,reviewed_at timestamptz,reviewed_by text);
 insert into beagu_edited_school_rows select 'Z'||lpad(i::text,6,'0'),3846+i,2026,'2026 최종 편집본','APPROVED',now(),now(),'fixture' from generate_series(1,1188) i;
 create table schools as select school_id from beagu_edited_school_rows;
 create table beagu_private.beagu_2026_civic_publication_hold(school_id text,active boolean);
 create table beagu_private.beagu_2026_percentile_v13_decisions(school_id text,access_level int,decision text,decided_at timestamptz,id int);
 create table beagu_metric_catalog(survey_year smallint,question_id text,label text,meaning text,interpretation text,direction text,unit text,spatial_scope text,source_ref text,scoring jsonb,value_type text,minimum numeric,maximum numeric,access_level smallint,verified boolean,primary key(survey_year,question_id));
 create table beagu_release_metrics_v2(school_id text,survey_year smallint,question_id text,access_level smallint,n_valid int,teacher_count int,label text,value text,topic text,source_ref text,quality_status text,release_version text,approval_status text,privacy_status text,payload_sha256 text,identity_reviewed boolean,question_reviewed boolean,small_cell_reviewed boolean,differencing_reviewed boolean,approved_at timestamptz,unique(school_id,survey_year,question_id,release_version));
 insert into beagu_release_metrics_v2(school_id,survey_year,question_id,release_version,approval_status,value) values('Z000001',2025,'existing','prior','APPROVED','42.0')`);
 await q(readFileSync(new URL('../scripts/domain50/owner/pending-only.sql',import.meta.url),'utf8'));
 const mat='a'.repeat(64),version='2026:3847:1188',defs=catalogRows(mat,version);
 const metric={school_id:'Z000001',survey_year:2026,question_id:'D26R4_01',access_level:2,n_valid:1,teacher_count:10,label:'교직관행',value:'42.0',topic:'2026년 분야별 지수',source_ref:formula+':'+mat,release_version:version,approval_status:'PENDING',privacy_status:'NEEDS_REVIEW',approved_by:null,approved_at:null,approval_evidence:null,identity_reviewed:false,question_reviewed:false,small_cell_reviewed:false,differencing_reviewed:false};
 const hash=s=>createHash('sha256').update(s).digest('hex'),ref=hash(JSON.stringify(metric));
 const rows=[{...metric,payload_sha256:ref,quality_status:null}],review=prepare(defs,rows);
 const editionPin=(await q(`select encode(sha256(convert_to(string_agg(concat_ws('|',school_id,source_row,extract(epoch from imported_at)::numeric(24,6),extract(epoch from reviewed_at)::numeric(24,6)),chr(10) order by source_row),'UTF8')),'hex') d from beagu_edited_school_rows`)).rows[0].d;
 const scope={source:review.source_sha256,editionPin,denominators:{[ref]:{school:metric.school_id,key:metric.question_id,joint:1,available:1,teacherCount:10}}};
 assert.throws(()=>packet(defs,rows,review,scope),/No quality/);
 Object.assign(review.items[0],{active:true,withdrawn:false,quality_status:'REVIEWED',topic:'교육활동',quality_evidence_ref:'synthetic',active_scope_ref:'synthetic'});
 const {body,digest}=packet(defs,rows,review,scope);
 scope.denominators[ref].joint=0;
 assert.throws(()=>packet(defs,rows,review,scope),/Denominator/);
 const call=async(action,pin=digest,sid=session)=>(await q('select beagu_domain50_owner($1,$2,$3,$4) as r',[actor,sid,action,pin])).rows[0].r;
 assert.deepEqual(await call('preview'),{state:'EMPTY'});
 assert.equal((await q("select has_function_privilege('authenticated','beagu_domain50_owner(uuid,uuid,text,text)','execute') allowed")).rows[0].allowed,false);
 await q('insert into beagu_private.domain50_packet values($1,$2,true)',[digest,body]);
 await assert.rejects(call('preview',digest,actor),/OWNER_MFA/);
 await q("update beagu_admin_accounts set role='viewer'");await assert.rejects(call('register'),/OWNER_MFA/);
 await q("update beagu_admin_accounts set role='owner'");
 for(const [sql,pattern] of [
  ["insert into beagu_private.beagu_2026_civic_publication_hold values('Z000001',true)",/INELIGIBLE/],
  ["insert into beagu_private.beagu_2026_percentile_v13_decisions values('Z000001',2,'REVOKE',now(),1)",/INELIGIBLE/],
  ["delete from schools where school_id='Z000001'",/INELIGIBLE/],
  ["update beagu_edited_school_rows set reviewed_at=now() where source_row=3848",/EDITION_CHANGED/]
 ]){
  await q('begin');await q(sql);await assert.rejects(call('register'),pattern);await q('rollback');
 }
 for(const change of [p=>p.formula='2026-DOMAIN-Q50-R2',p=>p.edition='prior',p=>p.definitions[0].access_level=1,p=>p.metrics[0].n=2,p=>p.metrics.push(p.metrics[0])]){
  const bad=JSON.parse(body);change(bad);const t=JSON.stringify(bad);
  await q('begin');await q('update beagu_private.domain50_packet set digest=$1,body=$2',[hash(t),t]);
  await assert.rejects(call('register',hash(t)),/INELIGIBLE|WRONG_CONTRACT|INVALID_SET/);await q('rollback');
 }
 assert.deepEqual(await call('preview'),{digest,state:'READY',schools:1,items:1});
 await assert.rejects(call('register','b'.repeat(64)),/STALE_PREVIEW/);
 assert.equal((await call('register')).state,'PENDING');
 await assert.rejects(call('register'),/ALREADY_PROCESSED/);
 const r=(await q('select * from beagu_release_metrics_v2 where survey_year=2026')).rows;
 assert.ok(r.length===1&&r[0].approval_status==='PENDING'&&r[0].privacy_status==='NEEDS_REVIEW'&&!r[0].small_cell_reviewed&&!r[0].approved_at);
 assert.equal((await call('retract')).state,'RETRACTED');
 await assert.rejects(call('register'),/ALREADY_PROCESSED/);
 assert.equal((await q("select value from beagu_release_metrics_v2 where approval_status='APPROVED'")).rows[0].value,'42.0');
 assert.equal((await q('select * from beagu_private.domain50_event')).rowCount,2);
 console.log('PASS PostgreSQL owner MFA, masked preview, grade/edition/roster/denominators, hold/revoke, replay, pending-only, retract and prior version');
}finally{await c.end();run('pg_ctl','-D',db,'-w','stop','-m','fast')}
