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
// Publication failure must not silently look like a successful enabled attempt.
const logs=[];scope.Logger={log:m=>logs.push(String(m))};
scope.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)})};
scope.beagu26BuildOpenCourtEnvelope=()=>({questionSnapshot:{snapshot_at:'2026-12-06T00:00:00Z',schools:[]},vi13:{rows:[]},mbtiComplete:[],qaCounts:[]});
scope.Utilities={computeDigest:()=>[1,2,3],DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'}};
let responseCode=200,responseBody={status:'AUTO_DISABLED'};
scope.UrlFetchApp={fetch:()=>({getResponseCode:()=>responseCode,getContentText:()=>JSON.stringify(responseBody)})};
assert.equal(scope.beagu26MaybePushOpenCourt({}, {}, [], 'synthetic-token'),false);
assert.ok(logs.includes('OPEN_COURT_STATUS AUTO_DISABLED_LOCAL'));
props.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');
const reset=()=>{props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');props.delete('BEAGU_OPEN_COURT_ACK');};
for(const status of ['AUTO_DISABLED','SCOPE_UNCONFIRMED','VI13_STALE','QUESTION_SOURCE_STALE','private-secret-status']){
 reset();responseBody={status};assert.throws(()=>scope.beagu26MaybePushOpenCourt({}, {}, [], 'synthetic-token'),/partial sync/);
 assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
}
assert.ok(!logs.some(l=>l.includes('private-secret-status')));
reset();responseCode=503;assert.throws(()=>scope.beagu26MaybePushOpenCourt({}, {}, [], 'synthetic-token'),/HTTP 503/);
reset();responseCode=200;responseBody={status:'PUBLISHED'};
assert.equal(scope.beagu26MaybePushOpenCourt({}, {}, [], 'synthetic-token'),true);
assert.ok(props.has('BEAGU_OPEN_COURT_ACK'));
assert.equal(scope.beagu26MaybePushOpenCourt({}, {}, [], 'synthetic-token'),false);
assert.ok(logs.includes('OPEN_COURT_STATUS THROTTLED'));
scope.refreshBeagu2026QuestionResults=()=>{throw Error('OPEN_COURT partial sync failed');};
assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/partial sync/);
assert.equal(reports.at(-1).stages[1].reason,'PARTIAL_SYNC');
assert.equal(reports.at(-1).stages[2].status,'SUCCESS');
validateWaterwayRun(reports.at(-1));
console.log('PASS: bounded private heartbeat, safe reason codes, publication failure visibility, failure isolation, authentication and monotonic storage');
