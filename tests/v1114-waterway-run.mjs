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

 // Actual Apps Script publication path: HTTP 200 alone is not a publication acknowledgment.
 const state=new Map(),outcomes=[];
 const properties={getProperty:k=>state.get(k)||null,setProperty:(k,v)=>state.set(k,v),deleteProperty:k=>state.delete(k)};
 scope.PropertiesService={getScriptProperties:()=>properties};
 scope.Utilities={DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},computeDigest:()=>[1,2]};
 scope.beagu26BuildOpenCourtEnvelope=()=>({questionSnapshot:{snapshot_at:'test'},vi13:{rows:[]},mbtiComplete:[],qaCounts:[]});
 let http=200,reply={ok:true,status:'PUBLISHED'},calls=0;
 scope.UrlFetchApp={fetch:()=>{calls++;return {getResponseCode:()=>http,getContentText:()=>JSON.stringify(reply)}}};
 const push=()=>scope.beagu26MaybePushOpenCourt({}, {}, [], 'test',status=>outcomes.push(status));
 assert.equal(push(),false);
 assert.equal(outcomes.at(-1),'LOCAL_AUTO_DISABLED');
 assert.equal(calls,0);
 for(const status of ['AUTO_DISABLED','SCOPE_UNCONFIRMED','VI13_STALE','QUESTION_SOURCE_STALE','SKIPPED_HOURLY']){
   state.clear();state.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');reply={ok:true,status};
   assert.equal(push(),false);assert.equal(outcomes.at(-1),status);
   assert.equal(state.has('BEAGU_OPEN_COURT_ACK'),false);
 }
 state.clear();state.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');http=409;
 assert.equal(push(),false);assert.equal(outcomes.at(-1),'HTTP 409');
 assert.equal(state.has('BEAGU_OPEN_COURT_ACK'),false);
 state.clear();state.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');http=200;reply={ok:false,status:'PUBLISHED'};
 assert.equal(push(),false);assert.equal(outcomes.at(-1),'INVALID_ACK');
 state.clear();state.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');reply={ok:true,status:'PUBLISHED'};
 assert.equal(push(),true);assert.equal(outcomes.at(-1),'PUBLISHED');
 assert.ok(state.has('BEAGU_OPEN_COURT_ACK'));
 state.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');
 assert.equal(push(),false);assert.equal(outcomes.at(-1),'ACK_CACHED');
 // A blocked publication does not prevent legacy private ingestion, but is not a successful stage.
 state.clear();state.set('BEAGU_2026_INGEST_TOKEN','x'.repeat(32));
 const sheet={getRange:()=>({setValues(){}})};
 scope.SpreadsheetApp={openById:()=>({getSheetByName:()=>sheet})};
 scope.beagu26BuildResults=()=>({schools:[],reviewRows:[]});
 scope.replaceBody=()=>{};
 let legacySends=0;
 scope.beagu26SendQuestionSnapshot=()=>{legacySends++;return true;};
 assert.throws(()=>realQuestionRefresh({startedAt:'test',values:[],schools:[]}),/LOCAL_AUTO_DISABLED/);
 assert.equal(legacySends,1);
 console.log('PASS: explicit publication outcomes, acknowledgment checks and private-ingest preservation');
