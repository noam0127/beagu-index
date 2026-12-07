import assert from 'node:assert/strict';
import {buildOpenCourtMatrix} from '../supabase/functions/_shared/open-court-matrix-v12805.mjs';
import {validateVI13Push} from '../supabase/functions/_shared/vi13-sheet-sync.mjs';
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
const realQuestionSend=scope.beagu26SendQuestionSnapshot;
const realReplaceBody=scope.replaceBody;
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
 scope.beagu26BuildOpenCourtEnvelope=()=>({questionSnapshot:{snapshot_at:'test',schools:[{school_id:'A000001'}]},vi13:{rows:[]},mbtiComplete:[],qaCounts:[]});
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
 responseBody={ok:true,status:'PUBLISHED',edition:'2026:42:1',schools:1};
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

// Actual server validator checks the synthetic scheduled VI13 wire format.
const viSchools=Array.from({length:604},(_,i)=>({school_id:'A'+String(i+1).padStart(6,'0'),school_name:'Fixture '+i,sido_standard:'Fixture'}));
const viAgg={schools:viSchools.map((s,i)=>({school_id:s.school_id,observations:i<120?2:1,sum_units:(i<120?2:1)*(i<2?10:20+i%70)*360360,flags:0})),unmatched:2,invalid:3,excluded:1,suspect:0};
const viSnapshot={schools:viSchools,startedAt:new Date().toISOString(),values:[]};
const viWire=scope.beagu26BuildVI13SheetPush(viAgg,viSnapshot);
assert.equal(viWire.kind,'VI13_SHEET_PUSH_V1');
assert.equal(viWire.values[0][3],724);
assert.equal(viWire.values[0][5],730);
assert.equal(viWire.values[2][4],1);
assert.equal(viWire.values[3][4],1);
assert.equal(viWire.values[2][3],99.8);
assert.equal(viWire.values[3][3],99.8);
assert.equal(viWire.values.at(-1)[3],0);
assert.equal(validateVI13Push(viWire).length,606);
assert.throws(()=>scope.beagu26BuildVI13SheetPush({...viAgg,schools:viAgg.schools.slice(1)},viSnapshot),/baseline/);
assert.throws(()=>scope.beagu26BuildVI13SheetPush(viAgg,{...viSnapshot,schools:viSchools.slice(1)}),/schema/);
// Apps Script's save parser rejects bigint literals; keep constructor-based exact arithmetic.
const gasBigIntLiteral=/\b(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+)n\b/;
assert.doesNotMatch(gs,gasBigIntLiteral);
assert.doesNotMatch(read('scripts/beagu-2026-mbti-review-sync.gs'),gasBigIntLiteral);
// Both integer inputs are safe, but cross-products exceed 2^53 and differ by exactly one.
const nearAgg={...viAgg,schools:viAgg.schools.map((s,i)=>i<2?{...s,observations:i===0?24000:23999,sum_units:i===0?863999999999:863963999999}:s)};
assert.equal(nearAgg.schools[0].sum_units*23999-nearAgg.schools[1].sum_units*24000,0);
assert.equal(BigInt(nearAgg.schools[0].sum_units)*BigInt(23999)-BigInt(nearAgg.schools[1].sum_units)*BigInt(24000),BigInt(1));
const nearWire=scope.beagu26BuildVI13SheetPush(nearAgg,viSnapshot);
assert.deepEqual(Array.from(nearWire.values.slice(-2),r=>[r[0],r[4]]),[['A000002',603],['A000001',604]]);
assert.equal(validateVI13Push(nearWire).length,606);
const nearReversed=scope.beagu26BuildVI13SheetPush({...nearAgg,schools:[...nearAgg.schools].reverse()},viSnapshot);
assert.deepEqual(Array.from(nearReversed.values.slice(-2),r=>[r[0],r[4]]),[['A000002',603],['A000001',604]]);
const tiedAgg={...nearAgg,schools:nearAgg.schools.map((s,i)=>i<2?{...s,observations:i===0?24000:12000,sum_units:i===0?864000000000:432000000000}:s)};
const tiedWire=scope.beagu26BuildVI13SheetPush(tiedAgg,viSnapshot);
assert.deepEqual(Array.from(tiedWire.values.slice(-2),r=>[r[0],r[4]]),[['A000001',603],['A000002',603]]);
console.log('PASS: Apps Script constructor syntax preserves exact near-tie and equal-ratio ranks');
scope.beagu26VI13ForSnapshot=()=>viAgg;
scope.PropertiesService={getScriptProperties:()=>({getProperty:()=> 'x'.repeat(32)})};
let viHttp=200,viAck={ok:true,kind:'VI13_SHEET_PUSH_V1',schools:604,observations:724,stored:true},viCalls=0;
scope.UrlFetchApp={fetch:(url,options)=>{viCalls++;assert.equal(JSON.parse(options.payload).kind,'VI13_SHEET_PUSH_V1');return {getResponseCode:()=>viHttp,getContentText:()=>JSON.stringify(viAck)};}};
assert.equal(scope.beagu26SendVI13SheetSnapshot(viSnapshot).stored,true);
viAck.stored=false;assert.equal(scope.beagu26SendVI13SheetSnapshot(viSnapshot).stored,false);
viAck.schools=603;assert.throws(()=>scope.beagu26SendVI13SheetSnapshot(viSnapshot),/invalid ACK/);
viHttp=409;assert.throws(()=>scope.beagu26SendVI13SheetSnapshot(viSnapshot),/HTTP 409/);
assert.equal(viCalls,4);
console.log('PASS: existing private VI13 transport, exact tie ranks, wire validation and ACK failure');

// Installation inspection is owner-scoped, read-only and does not disclose property values.
let installTriggers=['runBeagu2026Hourly','unrelatedTrigger'],installLogs=[];
const installProps=new Map([['SUPABASE_PUBLISHABLE_KEY','fixture-public-key'],['BEAGU_2026_INGEST_TOKEN','fixture-secret-'.repeat(3)],['BEAGU_OPEN_COURT_AUTO_ENABLED','1']]);
scope.Logger={log:m=>installLogs.push(String(m))};
scope.PropertiesService={getScriptProperties:()=>({getProperty:k=>installProps.get(k)||null})};
scope.ScriptApp={getProjectTriggers:()=>installTriggers.map(n=>({getHandlerFunction:()=>n})),newTrigger:()=>{throw Error('inspection must not create')},deleteTrigger:()=>{throw Error('inspection must not delete')}};
const installed=scope.inspectBeagu2026Sync();
assert.equal(installed.triggerLayoutOK,true);
assert.equal(installed.scope,'CURRENT_INSTALLER_ONLY');
assert.equal(installed.hourlyTriggers,1);
assert.equal(installed.legacyTriggers,0);
assert.equal(installed.localAutoPublishEnabled,true);
assert.equal(installed.ingestTokenConfigured,true);
assert.equal(installed.publishableKeyConfigured,true);
assert.equal(installed.actualPublication,'NOT_CHECKED');
assert.equal(installed.serverConfiguration,'NOT_CHECKED');
assert.ok(!installLogs.join('').includes('fixture-secret'));
assert.ok(!installLogs.join('').includes('fixture-public-key'));
assert.ok(!installLogs.join('').includes('unrelatedTrigger'));
// A direct VI13 trigger bypasses the shared snapshot and must not look like a clean hourly install.
installTriggers.push('refreshBeagu2026VI13Private');
const directVI13=scope.inspectBeagu2026Sync();
assert.equal(directVI13.triggerLayoutOK,false);
assert.equal(directVI13.hourlyTriggers,1);
assert.equal(directVI13.legacyTriggers,1);
assert.equal(directVI13.managedTriggerCounts.refreshBeagu2026VI13Private,1);
assert.deepEqual(installTriggers,['runBeagu2026Hourly','unrelatedTrigger','refreshBeagu2026VI13Private']);
installTriggers.pop();
// The standalone noon sheet-sync alias was observed in the owner's live project.
installTriggers.push('refreshBeagu2026VI13SheetSync');
const sheetVI13=scope.inspectBeagu2026Sync();
assert.equal(sheetVI13.triggerLayoutOK,false);
assert.equal(sheetVI13.legacyTriggers,1);
assert.equal(sheetVI13.managedTriggerCounts.refreshBeagu2026VI13SheetSync,1);
assert.deepEqual(installTriggers,['runBeagu2026Hourly','unrelatedTrigger','refreshBeagu2026VI13SheetSync']);
installTriggers.pop();
installTriggers.push('refreshBeagu2026Stats','refreshBeagu2026SchoolCulture','runBeagu2026Hourly');
const duplicate=scope.inspectBeagu2026Sync();
assert.equal(duplicate.triggerLayoutOK,false);
assert.equal(duplicate.hourlyTriggers,2);
assert.equal(duplicate.legacyTriggers,2);
installProps.clear();
const missing=scope.inspectBeagu2026Sync();
assert.equal(missing.publishableKeyConfigured,false);
assert.equal(missing.ingestTokenConfigured,false);
assert.equal(missing.localAutoPublishEnabled,false);
// The owner-authorized installer removes the direct VI13 schedule only after a new hourly trigger exists.
installTriggers=['runBeagu2026Hourly','refreshBeagu2026VI13Private','refreshBeagu2026VI13SheetSync','unrelatedTrigger','onBeaguReferralFormSubmitted','reconcileBeaguReferralResponses'];
const installOperations=[];
scope.ScriptApp={
 getProjectTriggers:()=>installTriggers.map(n=>({getHandlerFunction:()=>n})),
 newTrigger:name=>({timeBased:()=>({everyHours:hours=>({create:()=>{
  assert.equal(name,'runBeagu2026Hourly');assert.equal(hours,1);
  installOperations.push('create:'+name);installTriggers.push(name);
 }})})}),
 deleteTrigger:trigger=>{
  const name=trigger.getHandlerFunction();installOperations.push('delete:'+name);
  installTriggers.splice(installTriggers.indexOf(name),1);
 }
};
scope.setupBeagu2026BatchTrigger();
assert.deepEqual(installOperations,['create:runBeagu2026Hourly','delete:runBeagu2026Hourly','delete:refreshBeagu2026VI13Private','delete:refreshBeagu2026VI13SheetSync']);
assert.deepEqual(installTriggers,['unrelatedTrigger','onBeaguReferralFormSubmitted','reconcileBeaguReferralResponses','runBeagu2026Hourly']);
const migrated=scope.inspectBeagu2026Sync();
assert.equal(migrated.triggerLayoutOK,true);
assert.equal(migrated.managedTriggerCounts.refreshBeagu2026VI13Private,0);
assert.equal(migrated.managedTriggerCounts.refreshBeagu2026VI13SheetSync,0);
console.log('PASS: installation preflight is read-only, owner-scoped and secret-free');
console.log('PASS: direct VI13 trigger detection and owner-authorized migration preserve unrelated schedules');

// Require the actual publisher's registration evidence; cached ACK is never
// written for malformed success or an unchanged response without a new edition.
props.clear();props.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');
scope.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v),deleteProperty:k=>props.delete(k)})};
scope.UrlFetchApp={fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(responseBody)})};
scope.Logger={log(){}};
for(const value of [
 {ok:true,status:'PUBLISHED'},
 {ok:true,status:'PUBLISHED',edition:'2026:42:1',schools:2},
 {ok:true,status:'PUBLISHED',edition:'2026:42:2',schools:1},
 {ok:true,status:'PUBLISHED',edition:'private-invalid-edition',schools:1},
 {ok:true,status:'PUBLISHED',edition:'2026:42:1',schools:'1'}
]){
 props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');responseBody=value;
 assert.equal(publish(),'UNCONFIRMED');assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
}
props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');responseBody={ok:true,status:'UNCHANGED'};
assert.equal(publish(),'UNCHANGED');assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),false);
props.delete('BEAGU_OPEN_COURT_LAST_ATTEMPT');responseBody={ok:true,status:'PUBLISHED',edition:'2026:42:1',schools:1};
assert.equal(publish(),'PUBLISHED');assert.equal(props.has('BEAGU_OPEN_COURT_ACK'),true);
const questionPayload={snapshot_at:'test',schools:[{school_id:'A000001'}]};
for(const value of [{ok:true},{ok:true,schools:0},{ok:true,schools:'1'},{ok:false,schools:1}]){
 responseBody=value;assert.throws(()=>realQuestionSend(questionPayload,'fixture-token',true),/invalid ACK/);
 assert.equal(props.has('BEAGU_2026_QUESTION_SNAPSHOT_ACK_V1'),false);
}
responseBody={ok:true,schools:1};
assert.equal(realQuestionSend(questionPayload,'fixture-token',true),true);
assert.equal(realQuestionSend(questionPayload,'fixture-token',false),false);
console.log('PASS: publisher edition/count evidence and private snapshot ACK validation');

// A private sheet write failure must not deliberately erase the previous body.
// This tests call ordering and shape, not a Sheets transactional guarantee.
function privateSheetFixture(old,capacity,failWrite=false,failClear=false){
 const events=[];
 const sheet={
  getLastRow:()=>old+1,getMaxRows:()=>capacity,
  insertRowsAfter:(r,n)=>events.push(['expand',r,n]),
  getRange:(r,c,n,w)=>({
   setValues:data=>{events.push(['write',r,c,n,w]);if(failWrite)throw Error('fixture write failed');},
   clearContent:()=>{events.push(['clear',r,c,n,w]);if(failClear)throw Error('fixture clear failed');}
  })
 };
 return {sheet,events};
}
const same=privateSheetFixture(2,3);realReplaceBody(same.sheet,[[1,2],[3,4]],2);
assert.equal(JSON.stringify(same.events),JSON.stringify([['write',2,1,2,2]]));
const grow=privateSheetFixture(1,2);realReplaceBody(grow.sheet,[[1],[2],[3]],1);
assert.equal(JSON.stringify(grow.events),JSON.stringify([['expand',2,2],['write',2,1,3,1]]));
const shrink=privateSheetFixture(4,5);realReplaceBody(shrink.sheet,[[1,2]],2);
assert.equal(JSON.stringify(shrink.events),JSON.stringify([['write',2,1,1,2],['clear',3,1,3,2]]));
const failed=privateSheetFixture(4,5,true);assert.throws(()=>realReplaceBody(failed.sheet,[[1,2]],2),/write failed/);
assert.equal(JSON.stringify(failed.events),JSON.stringify([['write',2,1,1,2]]));
const bad=privateSheetFixture(4,5);assert.throws(()=>realReplaceBody(bad.sheet,[[1]],2),/schema/);
assert.equal(bad.events.length,0);
const empty=privateSheetFixture(4,5);realReplaceBody(empty.sheet,[],2);
assert.equal(JSON.stringify(empty.events),JSON.stringify([['clear',2,1,4,2]]));
const trailing=privateSheetFixture(4,5,false,true);assert.throws(()=>realReplaceBody(trailing.sheet,[[1,2]],2),/clear failed/);
assert.equal(JSON.stringify(trailing.events),JSON.stringify([['write',2,1,1,2],['clear',3,1,3,2]]));
console.log('PASS: private sheet write-first replacement and minimal trailing clear');

// Keep VI13 storage independent of private core/review sheet failure.
scope.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0});
let coreCalls=0,vi13Calls=0,cultureCalls=0;
scope.refreshBeagu2026Stats=()=>{coreCalls++;throw Error('HTTP 503');};
scope.refreshBeagu2026VI13Private=()=>{vi13Calls++;};
scope.refreshBeagu2026SchoolCulture=()=>{cultureCalls++;};
assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/HTTP 503/);
assert.equal(coreCalls,1);assert.equal(vi13Calls,1);assert.equal(cultureCalls,1);
assert.equal(reports.at(-1).stages[2].status,'ERROR');
scope.refreshBeagu2026Stats=()=>{coreCalls++;return {privateQaStatus:'SENT_1'};};
scope.refreshBeagu2026VI13Private=()=>{vi13Calls++;throw Error('HTTP 409');};
assert.throws(()=>scope.refreshBeagu2026AllPrivateStats(),/HTTP 409/);
assert.equal(coreCalls,2);assert.equal(vi13Calls,2);assert.equal(cultureCalls,2);
assert.equal(reports.at(-1).stages[2].reason,'HTTP_409');
console.log('PASS: core and VI13 independent failure isolation');

// Existing standalone VI13 callers may supply their verified resolver; hourly keeps the exact default.
const resolverScope={Logger:{log(){}}};
vm.createContext(resolverScope);vm.runInContext(gs,resolverScope);
const resolverColumns={q:Array.from({length:13},(_,i)=>i+1),school:14,schoolType:15,region:16,office:[17]};
const resolverSchools=[{school_id:'A000001',school_name:'Fixture',status:'운영'}];
const resolverHeaders=['timestamp',...Array.from({length:13},(_,i)=>'Q'+String(i+1).padStart(2,'0')+'.'),'school','type','region','office'];
const resolverRow=['2026-12-07 12:34:56',...Array(13).fill('fixture-answer'),'fixture-alias','type','region','office'];
const resolverValues=[resolverHeaders,resolverRow,[...resolverRow]];
let exactResolverCalls=0,customResolverCalls=0;
resolverScope.questionColumns=()=>resolverColumns;
resolverScope.beagu26PrepareSchoolIndex=()=>{};
resolverScope.getSubmittedDay=()=> '2026-12-07';
resolverScope.questionScore=()=>50;
resolverScope.resolveSchool=()=>{exactResolverCalls++;return {};};
const suppliedResolver=(row,columns,schools)=>{
 customResolverCalls++;assert.ok(resolverValues.includes(row));
 assert.equal(columns,resolverColumns);assert.equal(schools,resolverSchools);
 return {school:resolverSchools[0],typeConflict:false};
};
const exactOnly=resolverScope.beagu26BuildVI13(resolverValues,resolverSchools);
assert.equal(exactOnly.schools.length,0);assert.equal(exactOnly.unmatched,2);
assert.equal(exactResolverCalls,4);assert.equal(customResolverCalls,0);
const customOnly=resolverScope.beagu26BuildVI13(resolverValues,resolverSchools,suppliedResolver);
assert.equal(customResolverCalls,4);assert.equal(exactResolverCalls,4);
assert.equal(customOnly.schools.length,1);assert.equal(customOnly.schools[0].observations,2);
assert.equal(customOnly.schools[0].flags,2);assert.equal(customOnly.suspect,2);
const customSignals=resolverScope.beagu26RowReviewSignals(resolverValues,resolverColumns,resolverSchools,suppliedResolver);
assert.equal(customSignals.size,2);
assert.equal(customSignals.get(1).has('DUPLICATE_SUSPECT'),true);
assert.equal(customSignals.get(2).has('DUPLICATE_SUSPECT'),true);
assert.equal(resolverScope.beagu26RowReviewSignals(resolverValues,resolverColumns,resolverSchools).size,0);
const customCallsBeforeHourly=customResolverCalls;
const realResolverBuild=resolverScope.beagu26BuildVI13;
resolverScope.beagu26BuildVI13=(...args)=>{assert.equal(args.length,2);return realResolverBuild(...args);};
const hourlyExact=resolverScope.beagu26VI13ForSnapshot({values:resolverValues,schools:resolverSchools});
assert.equal(hourlyExact.schools.length,0);assert.equal(hourlyExact.unmatched,2);
assert.equal(customResolverCalls,customCallsBeforeHourly);
const exactCallsBeforeFailure=exactResolverCalls;
assert.throws(()=>realResolverBuild(resolverValues,resolverSchools,()=>{throw Error('fixture resolver failure');}),/fixture resolver failure/);
assert.equal(exactResolverCalls,exactCallsBeforeFailure);
console.log('PASS: optional VI13 resolver delegates aggregation and review signals while hourly matching stays exact');

// Private VI13 storage reuses the installed resolver without changing the public cohort.
const memoScope={Logger:{log(){}}};
vm.createContext(memoScope);vm.runInContext(gs,memoScope);
const memoColumns={q:Array.from({length:13},(_,i)=>i+1),school:14,schoolType:15,region:16,office:[17]};
const memoSchools=[{school_id:'A000001',status:'운영'},{school_id:'A000002',status:'운영'}];
const memoHeaders=['timestamp',...Array.from({length:13},(_,i)=>'Q'+String(i+1).padStart(2,'0')+'.'),'school','type','region','office','Q14.','Q15.','Q16.','Q17.'];
const memoValues=[memoHeaders,['2026-12-07 12:34:56',...Array(13).fill('fixture-answer'),'name','type','region','office',...Array(4).fill('excluded-after-Q13')]];
const memoSnapshot=()=>({startedAt:new Date().toISOString(),values:memoValues,schools:memoSchools});
let sourceReadAttempts=0,exactBuilds=0,privateBuilds=0,failPrivate=false;
memoScope.readBeagu2026SourceSnapshot=memoScope.fetchSchools=()=>{sourceReadAttempts++;throw Error('must reuse supplied snapshot');};
memoScope.questionColumns=()=>memoColumns;
memoScope.resolveSchool=()=>({school:memoSchools[0]});
memoScope.getSubmittedDay=()=> '2026-12-07';
memoScope.beagu26Selections=()=>[0];
const privateResolver=()=>({school:memoSchools[1]});
memoScope.beagu26VI13Resolve=privateResolver;
memoScope.beagu26BuildVI13=(values,schools,resolve)=>{
 assert.equal(schools,memoSchools);assert.ok(values.every(r=>r.length===18));
 assert.ok(!values.some(r=>r.includes('excluded-after-Q13')));
 if(resolve===privateResolver){privateBuilds++;if(failPrivate)throw Error('private resolver fixture failure');return {schools:[{school_id:'A000002',observations:1,sum_units:360360}]};}
 assert.equal(resolve,undefined);exactBuilds++;return {schools:[{school_id:'A000001',observations:1,sum_units:360360}]};
};
const memoFirst=memoSnapshot(),exactMemo=memoScope.beagu26VI13ForSnapshot(memoFirst);
assert.equal(memoScope.beagu26VI13ForSnapshot(memoFirst),exactMemo);assert.equal(exactBuilds,1);
let privateWireAggregate=null;
memoScope.beagu26BuildVI13SheetPush=(aggregate,snapshot)=>{
 privateWireAggregate=aggregate;assert.equal(snapshot.values,memoValues);
 return {kind:'VI13_SHEET_PUSH_V1',values:[['VI13_SYNC_V1',snapshot.startedAt,604,724]]};
};
const privatePropertyReads=[];
memoScope.PropertiesService={getScriptProperties:()=>({getProperty:key=>{privatePropertyReads.push(key);return 'fixture-token'.repeat(3);}})};
memoScope.UrlFetchApp={fetch:(url,options)=>{
 assert.equal(JSON.parse(options.payload).kind,'VI13_SHEET_PUSH_V1');
 return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({ok:true,kind:'VI13_SHEET_PUSH_V1',schools:604,observations:724,stored:true})};
}};
memoScope.beagu26SendVI13SheetSnapshot(memoFirst);
const privateMemo=privateWireAggregate;
assert.notEqual(privateMemo,exactMemo);assert.equal(privateBuilds,1);
memoScope.beagu26SendVI13SheetSnapshot(memoFirst);assert.equal(privateWireAggregate,privateMemo);assert.equal(privateBuilds,1);
const memoEnvelope=snapshot=>memoScope.beagu26BuildOpenCourtEnvelope(snapshot,{snapshot_at:snapshot.startedAt,schools:[{school_id:'A000001'}]},[]);
assert.equal(memoEnvelope(memoFirst).vi13.rows,exactMemo.schools);assert.equal(exactBuilds,1);
const memoSecond=memoSnapshot();
memoScope.beagu26SendVI13SheetSnapshot(memoSecond);assert.equal(privateBuilds,2);
assert.equal(memoEnvelope(memoSecond).vi13.rows[0].school_id,'A000001');assert.equal(exactBuilds,2);
delete memoScope.beagu26VI13Resolve;
memoScope.beagu26SendVI13SheetSnapshot(memoSnapshot());
assert.equal(privateWireAggregate.schools[0].school_id,'A000001');assert.equal(exactBuilds,3);
assert.equal(privateBuilds,2);assert.ok(privatePropertyReads.every(k=>k==='BEAGU_2026_INGEST_TOKEN'));
memoScope.beagu26VI13Resolve=privateResolver;
const memoFailure=memoSnapshot();failPrivate=true;
assert.throws(()=>memoScope.beagu26VI13ForSnapshot(memoFailure,privateResolver),/private resolver fixture failure/);
assert.equal(memoScope.beagu26VI13ForSnapshot(memoFailure).schools[0].school_id,'A000001');
failPrivate=false;
const recoveredPrivate=memoScope.beagu26VI13ForSnapshot(memoFailure,privateResolver);
assert.equal(recoveredPrivate.schools[0].school_id,'A000002');
assert.equal(memoScope.beagu26VI13ForSnapshot(memoFailure,privateResolver),recoveredPrivate);
assert.equal(privateBuilds,4);assert.equal(exactBuilds,4);assert.equal(sourceReadAttempts,0);
// Actual server guards still reject a VI13-only identity and incompatible per-school counts.
const cohortStamp=new Date().toISOString(),cohortQuestion={snapshot_at:cohortStamp,totals:{},schools:[{school_id:'A000001',school_response_rows:1,questions:[]}]};
const cohortArgs={questionSnapshot:cohortQuestion,vi13:{generatedAt:cohortStamp,rows:privateMemo.schools},mbtiComplete:[],qaCounts:[],directory:new Map(),basics:new Map(),catalog:{},validateEditedSnapshot(){}};
assert.throws(()=>buildOpenCourtMatrix(cohortArgs),/OPEN_COURT_MATRIX_SOURCE_COHORT/);
assert.throws(()=>buildOpenCourtMatrix({...cohortArgs,
 vi13:{generatedAt:cohortStamp,rows:[{school_id:'A000001',observations:2,sum_units:360360}]},
 mbtiComplete:[{school_id:'A000001',complete:0}],qaCounts:[{school_id:'A000001',typeConflict:0,unknown:0,duplicateSuspect:0,mandatoryMissing:0}],
 directory:new Map([['A000001',{status:'운영',school_kind:'초등학교'}]]),basics:new Map([['A000001',['A000001',20,10,5,5]]])
}),/OPEN_COURT_MATRIX_COUNTS/);
console.log('PASS: private resolver memo isolation, exact public cohort, no source reread and existing server guards');
