'use strict';
// Targeted regression: run with node scripts/test-waterway-private-review-cache.cjs.
// No network, source Sheets, credentials, or new CI runner required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const state={now:1000000,props:new Map(),sheets:new Map(),logs:[],failReviewBody:false,failFlush:false,flushes:0};
const makeSheet=name=>({
  name,headers:[],body:[],writes:0,capacity:100,
  getLastRow(){return this.body.length+1},
  getMaxRows(){return this.capacity},
  insertRowsAfter(_start,count){this.capacity+=count},
  getRange(row,_col,count,columns){
    const self=this;
    return {
      getDisplayValues(){return [self.headers.slice(0,columns)]},
      setValues(input){
        if(state.failReviewBody&&name==='2026_전문항_기타_검수대기'&&row===2)
          throw Error('simulated review write failure');
        self.writes++;
        if(row===1)self.headers=[...input[0]];
        else input.forEach((values,i)=>{self.body[row-2+i]=[...values]});
      },
      clearContent(){
        self.writes++;
        if(row>=2)self.body.splice(row-2,count);
      }
    };
  }
});
const master={
  getSheetByName:name=>state.sheets.get(name)||null,
  insertSheet:name=>{const sheet=makeSheet(name);state.sheets.set(name,sheet);return sheet}
};
const sandbox={
  Date:class extends Date {static now(){return state.now}},
  PropertiesService:{getScriptProperties:()=>({
    getProperty:key=>state.props.get(key)||null,
    setProperty:(key,value)=>state.props.set(key,value),
    deleteProperty:key=>state.props.delete(key)
  })},
  Utilities:{
    DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
    computeDigest:(_alg,value)=>Array.from(crypto.createHash('sha256').update(value,'utf8').digest())
  },
  SpreadsheetApp:{flush(){
    assert.equal(state.props.has('BEAGU_2026_REVIEW_SHEETS_ACK_V1'),false,'ACK must be absent before flush');
    state.flushes++;
    if(state.failFlush)throw Error('simulated flush failure');
  }},
  Logger:{log:msg=>state.logs.push(String(msg))}
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname,'beagu-2026-noon-sync.gs'),'utf8'),sandbox,{filename:'beagu-2026-noon-sync.gs'});
const run=(payload,reviewRows,force=false)=>sandbox.beagu26WritePrivateQuestionReviewSheets(master,payload,reviewRows,force);
const payload={schools:[{school_id:'ABCDEFG',school_match_status:'EXACT_REGION_OFFICE_NAME',
  questions:[{id:'Q01',row:-1,valid:1,invalid:0,counts:[1],minutes_sum:0}]}]};
let reviewRows=[[2,'ABCDEFG','Q01',-1,'OTHER','WITHHELD']];
const writes=()=>[...state.sheets.values()].reduce((n,s)=>n+s.writes,0);
const key='BEAGU_2026_REVIEW_SHEETS_ACK_V1';
assert.equal(run(payload,reviewRows),true,'first run must populate both private sheets');
assert.ok(state.props.has(key),'first successful dual write must be acknowledged');
let before=writes();
const beforeFlush=state.flushes;
assert.equal(run(payload,reviewRows),false,'unchanged data must skip all writes');
assert.equal(writes(),before,'skip must not touch either review sheet');
assert.equal(state.flushes,beforeFlush,'skip must not flush pending changes');
assert.equal(run(payload,reviewRows,true),true,'direct manual refresh must rewrite unchanged sheets');
assert.equal(state.flushes,beforeFlush+1,'manual refresh must flush before acknowledgement');
reviewRows=[[2,'ABCDEFG','Q01',-1,'CHECK','WITHHELD']];
assert.equal(run(payload,reviewRows),true,'review-only changes must refresh sheets');
payload.schools[0].questions[0].valid=2;
assert.equal(run(payload,reviewRows),true,'question changes must refresh');
const sheet=state.sheets.get('2026_문항별_검수대기');
sheet.headers[0]='broken';
assert.equal(run(payload,reviewRows),true,'header corruption must force repair');
assert.equal(sheet.headers[0],'학교ID');
sheet.body=[];
assert.equal(run(payload,reviewRows),true,'row-count corruption must force repair');
state.now+=24*3600000+1;
assert.equal(run(payload,reviewRows),true,'unchanged data must reconcile daily');
state.failReviewBody=true;
payload.schools[0].questions[0].valid=3;
assert.throws(()=>run(payload,reviewRows),/simulated review write failure/);
assert.equal(state.props.has(key),false,'partial write must clear prior acknowledgement');
state.failReviewBody=false;
assert.equal(run(payload,reviewRows),true,'partial write must recover on retry');
assert.equal(sheet.body[0][3],3,'latest question data must be retained');
const review=state.sheets.get('2026_전문항_기타_검수대기');
assert.equal(review.body[0][4],'CHECK','latest QA signals must be retained');
assert.ok(!state.logs.some(message=>message.includes('ABCDEFG')),'logs must not contain school identifiers');
state.failFlush=true;
payload.schools[0].questions[0].valid=4;
assert.throws(()=>run(payload,reviewRows),/simulated flush failure/);
assert.equal(state.props.has(key),false,'failed flush cannot retain a successful ACK');
state.failFlush=false;
assert.equal(run(payload,reviewRows),true,'failed flush must be retried');
assert.equal(sheet.body[0][3],4,'retry must retain the newest aggregate');
assert.ok(state.props.has(key),'successful retry must record ACK');
console.log('waterway private review cache: all assertions passed');

// New ACK routing cases: real candidate helper, fake transport and no public requests.
const ackKey='BEAGU_2026_QUESTION_SNAPSHOT_ACK_V1';
const tokenKey='BEAGU_2026_INGEST_TOKEN';
const events=[];
let http=200,body={ok:true,schools:1},publication='AUTO_DISABLED',revision=1;
let lastReport;
const fakeSnapshot={startedAt:'2026-12-12T00:00:00Z',values:[['header']],schools:[]};
sandbox.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
sandbox.SpreadsheetApp.openById=()=>master;
sandbox.readBeagu2026SourceSnapshot=()=>fakeSnapshot;
sandbox.questionColumns=()=>({school:0});
sandbox.beagu26BuildResults=()=>({reviewRows:[],schools:[{synthetic:revision}]});
sandbox.beagu26WritePrivateQuestionReviewSheets=()=>{events.push('review');return true};
sandbox.beagu26MaybePushOpenCourt=()=>{
  events.push('publication');
  if(publication==='THROW')throw Error('simulated publication failure');
  return publication;
};
sandbox.UrlFetchApp={fetch:()=>{
  events.push('private');
  assert.equal(state.props.has(ackKey),false,'old private ACK cleared before transport');
  return {getResponseCode:()=>http,getContentText:()=>JSON.stringify(body)};
}};
sandbox.refreshBeagu2026Stats=()=>({});
sandbox.refreshBeagu2026VI13Private=()=>{};
sandbox.refreshBeagu2026SchoolCulture=()=>{};
sandbox.beagu26SendRunReport=r=>{lastReport=r};
state.props.set(tokenKey,'synthetic-test-token-not-a-real-credential');
state.props.delete(ackKey);
function runHourly(){events.length=0;return sandbox.refreshBeagu2026AllPrivateStats(false)}
function questionStage(){return lastReport.stages[1]}
runHourly();
assert.deepEqual(events,['review','private','publication'],'private ACK before optional publication');
assert.equal(questionStage().status,'SUCCESS','disabled publication must not mark private ACK failed');
assert.equal(questionStage().reason,'NONE');
assert.ok(state.props.has(ackKey));
assert.ok(state.logs.includes('BEAGU26_QUESTION_PRIVATE_ACK STORED'));
assert.ok(state.logs.includes('OPEN_COURT_PUBLICATION AUTO_DISABLED'));
publication='SCOPE_UNCONFIRMED';
runHourly();
assert.deepEqual(events,['review','publication'],'fresh unchanged ACK skips private retransmission');
assert.equal(questionStage().status,'SUCCESS');
assert.ok(state.logs.includes('BEAGU26_QUESTION_PRIVATE_ACK ACKNOWLEDGED_UNCHANGED'));
assert.ok(state.logs.includes('OPEN_COURT_PUBLICATION SCOPE_UNCONFIRMED'));
publication='THROW';
runHourly();
assert.equal(questionStage().status,'SUCCESS','public exception cannot erase private ACK');
assert.ok(state.logs.includes('OPEN_COURT_PUBLICATION SOURCE_FAILED'));
revision++;
http=409;
assert.throws(runHourly,/HTTP 409/);
assert.deepEqual(events,['review','private'],'failed private save must not attempt publication');
assert.equal(questionStage().reason,'HTTP_409');
assert.equal(state.props.has(ackKey),false);
http=200;
body={ok:true,schools:0};
assert.throws(runHourly,/invalid ACK/);
assert.deepEqual(events,['review','private']);
assert.equal(questionStage().reason,'PARTIAL_SYNC');
assert.equal(state.props.has(ackKey),false);
body={ok:true,schools:1};
publication='AUTO_DISABLED';
runHourly();
assert.equal(questionStage().status,'SUCCESS');
assert.ok(state.props.has(ackKey),'next run can recover after ambiguous ACK');
state.props.delete(tokenKey);
assert.throws(runHourly,/설정 필요/);
assert.deepEqual(events,['review']);
assert.equal(questionStage().reason,'AUTH_CONFIG','actual missing private token stays an error');
state.props.set(tokenKey,'synthetic-test-token-not-a-real-credential');
events.length=0;
const manual=sandbox.refreshBeagu2026QuestionResults();
assert.equal(manual.privateStatus,'STORED');
assert.equal(manual.publicationStatus,null);
assert.deepEqual(events,['review','private'],'manual repair forces private send and never publishes');
const originalRefresh=sandbox.refreshBeagu2026QuestionResults;
sandbox.refreshBeagu2026QuestionResults=()=>({basicReviewRows:0,publicationStatus:'PUBLISHED'});
assert.throws(runHourly,/missing private ACK/);
assert.equal(questionStage().reason,'PARTIAL_SYNC','publication is not evidence of private ACK');
sandbox.refreshBeagu2026QuestionResults=originalRefresh;
console.log('waterway private ACK routing: all assertions passed');
