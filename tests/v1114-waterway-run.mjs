import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {validateWaterwayRun} from '../supabase/functions/_shared/waterway-run-v1.mjs';
const read=p=>fs.readFileSync(p,'utf8');
const gs=read('scripts/beagu-2026-noon-sync.gs');
const api=read('supabase/functions/beagu-2026-results-ingest/index.ts');
const sql=read('supabase/2026-waterway-run-telemetry-v1.sql');
const reports=[],scope={Logger:{log(){}},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})}};
vm.createContext(scope);vm.runInContext(gs,scope);
const realQuestionRefresh=scope.refreshBeagu2026QuestionResults;
scope.beagu26SendRunReport=r=>reports.push(JSON.parse(JSON.stringify(r)));
scope.readBeagu2026SourceSnapshot=()=>({values:[],schools:[]});
scope.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0});
scope.refreshBeagu2026Stats=()=>({privateQaStatus:'SENT_1',publishStatus:'PUBLISHED'});
scope.refreshBeagu2026SchoolCulture=()=>{};
scope.refreshBeagu2026VI13Private=()=>{};
scope.refreshBeagu2026AllPrivateStats();
assert.equal(reports[0].stages.every(s=>s.status==='SUCCESS'),true);
// Synthetic empty fixture has no headers, so count remains unknown.
reports[0].source_rows=0;
validateWaterwayRun(reports[0]);
scope.refreshBeagu2026QuestionResults=()=>{throw Error('HTTP 401 secret-private-text');};
assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/HTTP 401/);
assert.equal(reports[1].stages[1].reason,'HTTP_401');
assert.equal(reports[1].stages[2].status,'SUCCESS');
assert.ok(!JSON.stringify(reports[1]).includes('secret-private-text'));
validateWaterwayRun(reports[1]);
scope.readBeagu2026SourceSnapshot=()=>{throw Error('원본 오류');};
assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/원본 오류/);
assert.equal(reports[2].stages[0].reason,'SOURCE_OR_SCHEMA');
validateWaterwayRun(reports[2]);
for(const change of [x=>x.raw_answer='private',x=>x.stages[1].reason='private',x=>x.stages[0].stage='OTHER',x=>x.source_rows=-1,x=>x.finished_at='2020-01-01']){
 const r=structuredClone(reports[0]);change(r);assert.throws(()=>validateWaterwayRun(r));
}
assert.ok(api.indexOf('if(diff)return send(401')<api.indexOf("parsed?.kind==='WATERWAY_RUN_V1'"));
assert.match(sql,/enable row level security/);
assert.match(sql,/old\.finished_at<excluded\.finished_at/);
assert.match(sql,/revoke all on function public\.beagu_2026_waterway_record_run_v1\(jsonb\) from public,anon,authenticated/);
// All legacy scheduled entrypoints share one hourly bucket; manual repair remains available.
const props=new Map();
scope.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v)})};
scope.readBeagu2026SourceSnapshot=()=>({values:[],schools:[]});
scope.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0});
const before=reports.length;
scope.runBeagu2026Hourly();
scope.runBeagu2026QuarterHour();
scope.pollBeagu2026VI13Requests();
assert.equal(reports.length,before+1);
scope.refreshBeagu2026AllPrivateStats();
assert.equal(reports.length,before+2);
// The two VI13 consumers share a private, Q01–13-only aggregate per run.
let computations=0;
scope.questionColumns=()=>({q:[1],school:2,schoolType:3,region:4,office:[5]});
scope.beagu26BuildVI13=(values)=>{computations++;assert.equal(values[0].length,6);return {schools:[]};};
const sample={values:[['timestamp','Q01.','school','type','region','office','Q14.']],schools:[]};
assert.equal(scope.beagu26VI13ForSnapshot(sample),scope.beagu26VI13ForSnapshot(sample));
assert.equal(computations,1);
console.log('PASS: bounded private heartbeat, safe reason codes, failure isolation, authentication and monotonic storage');


 // Private ingest success must not mask an unconfirmed public release.
 const cases=[['AUTO_DISABLED','AUTH_CONFIG'],['HTTP_503','HTTP_5XX'],['HTTP_429','HTTP_429'],['SCOPE_UNCONFIRMED','PARTIAL_SYNC'],['ATTEMPT_DEFERRED','PARTIAL_SYNC'],['SOURCE_FAILED','PARTIAL_SYNC'],['SKIPPED_HOURLY','PARTIAL_SYNC'],['UNCONFIRMED','PARTIAL_SYNC']];
 for(const [publicationStatus,reason] of cases){
  scope.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0,publicationStatus});
  assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/OPEN_COURT/);
  const report=reports.at(-1);
  assert.equal(report.stages[1].reason,reason);
  assert.equal(report.stages[2].status,'SUCCESS');
  report.source_rows=0;validateWaterwayRun(report);
 }
 for(const publicationStatus of ['PUBLISHED','UNCHANGED','ACKNOWLEDGED_UNCHANGED']){
  scope.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0,publicationStatus});
  scope.refreshBeagu2026AllPrivateStats();
  assert.equal(reports.at(-1).stages[1].status,'SUCCESS');
 }
 // Exercise the real publication client with synthetic content and fake transport.
 const calls=[];
 props.clear();
 scope.Utilities={DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},computeDigest:()=>[1,2,3]};
 scope.beagu26BuildOpenCourtEnvelope=()=>({questionSnapshot:{snapshot_at:'test',schools:[]},vi13:{rows:[]},mbtiComplete:[],qaCounts:[]});
 scope.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)})};
 let code=200,responseBody={ok:true,status:'PUBLISHED'};
 scope.UrlFetchApp={fetch:()=>{calls.push(1);return {getResponseCode:()=>code,getContentText:()=>JSON.stringify(responseBody)}}};
 const publish=()=>scope.beagu26MaybePushOpenCourt({}, {}, [],'synthetic-test-token');
 assert.equal(publish(),'AUTO_DISABLED');
 props.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');
 code=503;assert.equal(publish(),'HTTP_503');
 assert.equal(publish(),'ATTEMPT_DEFERRED');
 assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
 props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');
 code=200;responseBody={ok:false,status:'PUBLISHED'};
 assert.equal(publish(),'UNCONFIRMED');
 assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
 props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');
 responseBody={ok:true,status:'PUBLISHED'};
 assert.equal(publish(),'PUBLISHED');
 assert.equal(publish(),'ACKNOWLEDGED_UNCHANGED');
 assert.equal(calls.length,3);
 // Keep #505's fixed vocabulary logging and #506's actual private ingest regression.
 const logs=[];scope.Logger={log:m=>logs.push(String(m))};
 props.clear();props.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');
 responseBody={ok:true,status:'PRIVATE_UNEXPECTED_STATUS'};
 assert.equal(publish(),'UNCONFIRMED');
 assert.ok(!logs.some(l=>l.includes('PRIVATE_UNEXPECTED_STATUS')));
 assert.ok(logs.includes('OPEN_COURT_STATUS UNCONFIRMED'));
 props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');
 responseBody={ok:true,status:'PUBLISHED_SCHOOL_SOURCE_MISSING'};
 assert.equal(publish(),'PUBLISHED_SCHOOL_SOURCE_MISSING');
 assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
 props.clear();props.set('BEAGU_2026_INGEST_TOKEN','x'.repeat(32));
 const sheet={getRange:()=>({setValues(){}})};
 scope.SpreadsheetApp={openById:()=>({getSheetByName:()=>sheet})};
 scope.beagu26BuildResults=()=>({schools:[],reviewRows:[]});
 scope.replaceBody=()=>{};
 let legacySends=0;
 scope.beagu26SendQuestionSnapshot=()=>{legacySends++;return true;};
 const result=realQuestionRefresh({startedAt:'test',values:[],schools:[]});
 assert.equal(result.publicationStatus,'AUTO_DISABLED');
 assert.equal(legacySends,1);
 scope.refreshBeagu2026QuestionResults=()=>result;
 assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/OPEN_COURT/);
 assert.equal(reports.at(-1).stages[1].reason,'AUTH_CONFIG');
 assert.equal(reports.at(-1).stages[2].status,'SUCCESS');
 console.log('PASS: public release acknowledgements are distinct from private ingest success');
