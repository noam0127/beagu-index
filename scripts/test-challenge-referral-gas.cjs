const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const code=fs.readFileSync('scripts/beagu-2026-referral-integration.gs','utf8');
const props=new Map();
const logs=[];
const triggers=[];
const outgoing=[];
const officialSheet='1T_rEz1LqX97pC9gOv33SRmspK2IizTU3wFtxA8P1pC4';
const formId='example-form-id-2026';
const fieldId=741258;
const fieldName='배구지수 추천 확인코드 (전용 링크 자동입력 · 수정하지 마세요)';
let items=[];
let formResponseSubmitCount=0;
const item={
  getId:()=>fieldId,
  getTitle:()=>fieldName,
  createResponse:value=>({itemId:fieldId,value}),
  asTextItem(){return this;},
  setTitle(){return this;},
  setHelpText(){return this;},
  setRequired(){return this;},
};
const form={
  getId:()=>formId,
  getDestinationId:()=>officialSheet,
  getPublishedUrl:()=> 'https://docs.google.com/forms/d/e/abc/viewform',
  getResponses:()=>[],
  getItems:()=>items,
  addTextItem:()=>{items.push(item);return item;},
  getItemById:id=>id===fieldId?item:null,
  createResponse:()=>({
    withItemResponse(v){assert.equal(v.value,'REFERRAL_PREVIEW');return this;},
    toPrefilledUrl:()=> 'https://docs.google.com/forms/d/e/abc/viewform?usp=pp_url&entry.741258=REFERRAL_PREVIEW',
    submit(){formResponseSubmitCount++;throw Error('MUST_NOT_SUBMIT');},
  }),
};
const env={
  SpreadsheetApp:{openById(id){assert.equal(id,officialSheet);return{
    getSheetByName:name=>name==='설문지 응답 시트1'?{getFormUrl:()=> 'https://docs.google.com/forms/d/example-form-id-2026/edit'}:null,
  };}},
  FormApp:{openByUrl:()=>form,ItemType:{TEXT:'TEXT'}},
  PropertiesService:{getScriptProperties:()=>({
    setProperty:(k,v)=>props.set(k,v),
    getProperty:k=>props.get(k)||'',
  })},
  ScriptApp:{
    getProjectTriggers:()=>triggers,
    deleteTrigger:t=>{const i=triggers.indexOf(t);if(i!==-1)triggers.splice(i,1);},
    newTrigger:handler=>({
      forForm(f){assert.equal(f,form);return this;},
      onFormSubmit(){return this;},
      timeBased(){return this;},
      everyHours(n){assert.equal(n,1);return this;},
      create(){triggers.push({getHandlerFunction:()=>handler});},
    }),
  },
  UrlFetchApp:{fetch(url,options){outgoing.push({url,options});
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({ok:true,decision:'credited'})};
  }},
  Logger:{log:v=>logs.push(v)},
  Date,JSON,String,Number,Object,Error,
};
vm.createContext(env);
vm.runInContext(code,env);
assert.equal(items.length,0,'preflight must not mutate Form at load');
env.prepareBeaguReferralFormField();
assert.equal(items.length,1,'owner action creates one optional field');
assert.equal(props.get('BEAGU_REFERRAL_FORM_ID'),formId);
assert.equal(props.get('BEAGU_REFERRAL_FORM_ITEM_ID'),String(fieldId));
assert.equal(props.get('BEAGU_REFERRAL_FORM_ENTRY'),'entry.741258');
env.prepareBeaguReferralFormField();
assert.equal(items.length,1,'setup is idempotent and must not create duplicate question');
assert.equal(formResponseSubmitCount,0,'must not fabricate a form submission');

let threw=false;
try {env.installBeaguReferralFormSubmitTrigger();}
catch(e){threw=true;assert.match(e.message,/SECRET/);}
assert.equal(threw,true,'install requires owner configured server secret');
props.set('BEAGU_REFERRAL_INGEST_SECRET','t'.repeat(48));
env.installBeaguReferralFormSubmitTrigger();
env.installBeaguReferralFormSubmitTrigger();
assert.equal(triggers.length,2,'trigger installer replaces duplicates and retains recovery');
assert.ok(Number.isSafeInteger(Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS'))));

const proof='BR1.'+'a'.repeat(64)+'.ab8afb27-c498-42c1-8df6-064b6b8102a4.1795248000.'+'f'.repeat(64);
const mockSubmittedAt=new Date(Date.now()-60*1000);
const event={
  source:form,
  response:{
    getItemResponses:()=>[
      {getItem:()=>({getId:()=>42}),getResponse:()=> 'PRIVATE-SURVEY-ANSWER'},
      {getItem:()=>({getId:()=>fieldId}),getResponse:()=>proof},
    ],
    getId:()=> 'response_key_123456789',
    getTimestamp:()=>mockSubmittedAt,
  },
};
env.onBeaguReferralFormSubmitted({...event,source:{getId:()=> 'wrong-form'}});
assert.equal(outgoing.length,0,'foreign forms ignored');
env.onBeaguReferralFormSubmitted({
  ...event,response:{...event.response,
    getItemResponses:()=>[{getItem:()=>({getId:()=>fieldId}),getResponse:()=> 'bad-proof'}]},
});
assert.equal(outgoing.length,0,'invalid referral proof ignored');
env.onBeaguReferralFormSubmitted(event);
assert.equal(outgoing.length,1,'valid trigger sends exactly one event');
const {url,options}=outgoing[0];
assert.match(url,/beagu-referral-ingest-v1/);
assert.ok(options.headers['X-Beagu-Referral-Ingest-Token']);
const body=JSON.parse(options.payload);
assert.deepEqual(Object.keys(body).sort(),
  ['sourceSpreadsheetId','formResponseId','submittedAt','proof','qualityVerified','qualitySignals'].sort());
assert.equal(body.sourceSpreadsheetId,officialSheet);
assert.equal(body.proof,proof);
assert.equal(body.formResponseId,'response_key_123456789');
assert.equal(body.submittedAt,event.response.getTimestamp().toISOString());
assert.equal(body.qualityVerified,true);
assert.ok(body.qualitySignals.includes('MISSING_REQUIRED_CORE'),'missing mandatory items must require review');
assert.ok(!options.payload.includes('PRIVATE-SURVEY-ANSWER'),
  'actual teacher answers must not leave Google Forms');
assert.ok(!logs.join('|').includes(proof),'proof must not appear in logs');
form.getResponses=since=>{
  assert.ok(since instanceof Date,'recovery scans Form API with date checkpoint');
  return [event.response];
};
env.reconcileBeaguReferralResponses();
assert.equal(outgoing.length,2,'backup sends missed event again for server-side dedup');
assert.equal(JSON.parse(outgoing[1].options.payload).formResponseId,body.formResponseId);
const checkpointAfter=Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS'));
assert.ok(checkpointAfter>=Date.parse(body.submittedAt),'recovery checkpoint advanced after successful scan');
// If backend is temporarily unavailable, the checkpoint must not advance.
env.UrlFetchApp.fetch=()=>{throw Error('TRANSIENT_OUTAGE');};
assert.throws(()=>env.reconcileBeaguReferralResponses(),/TRANSIENT_OUTAGE/);
assert.equal(Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS')),checkpointAfter);


/* Recovery must continue after known 422, without rewarding rejected proof or
   treating ambiguous key/configuration failures as completed work. */
const oldCheckpoint=Date.now()-120000;
const lateProof='BR1.'+'a'.repeat(64)+'.ab8afb27-c498-42c1-8df6-064b6b8102a4.1000000000.'+'f'.repeat(64);
const freshProof='BR1.'+'a'.repeat(64)+'.ab8afb27-c498-42c1-8df6-064b6b8102a4.'+
  String(Math.floor(Date.now()/1000)+3600)+'.'+'f'.repeat(64);
const makeResponse=(id,p)=>({...event.response,getId:()=>id,getItemResponses:()=>[
  {getItem:()=>({getId:()=>fieldId}),getResponse:()=>p},
]});
const rejectedResponse=makeResponse('response_rejected_001',lateProof);
const nextResponse=makeResponse('response_followup_001',freshProof);
const seen=[];
const reply=(status,body)=>({getResponseCode:()=>status,getContentText:()=>JSON.stringify(body)});
form.getResponses=()=>[rejectedResponse,nextResponse];
props.set('BEAGU_REFERRAL_RECONCILE_FROM_MS',String(oldCheckpoint));
env.UrlFetchApp.fetch=(_url,opts)=>{
  const id=JSON.parse(opts.payload).formResponseId;seen.push(id);
  return id===rejectedResponse.getId()?reply(422,{error:'PROOF_OUT_OF_WINDOW'}):reply(200,{ok:true,decision:'credited'});
};
env.reconcileBeaguReferralResponses();
assert.deepEqual(seen,[rejectedResponse.getId(),nextResponse.getId()]);
assert.ok(Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS'))>oldCheckpoint);
assert.ok(logs.some(s=>s.includes('확정 1건, 재확인 0건')));
assert.throws(()=>env.onBeaguReferralFormSubmitted({source:form,response:rejectedResponse}),/HTTP 422/);
const ambiguous=makeResponse('response_ambiguous_001',freshProof);
form.getResponses=()=>[ambiguous,nextResponse];
seen.length=0;
props.set('BEAGU_REFERRAL_RECONCILE_FROM_MS',String(oldCheckpoint));
env.UrlFetchApp.fetch=(_url,opts)=>{
  const id=JSON.parse(opts.payload).formResponseId;seen.push(id);
  return id===ambiguous.getId()?reply(422,{error:'INVALID_PROOF'}):reply(200,{ok:true,decision:'credited'});
};
assert.throws(()=>env.reconcileBeaguReferralResponses(),/재확인 필요/);
assert.deepEqual(seen,[ambiguous.getId(),nextResponse.getId()]);
assert.equal(Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS')),oldCheckpoint);
for(const [status,error] of [[422,'UNKNOWN'],[401,'AUTH_REQUIRED'],[503,'CREDIT_UNAVAILABLE']]){
  env.UrlFetchApp.fetch=()=>reply(status,{error});
  assert.throws(()=>env.reconcileBeaguReferralResponses(),new RegExp('HTTP '+status));
  assert.equal(Number(props.get('BEAGU_REFERRAL_RECONCILE_FROM_MS')),oldCheckpoint);
}
assert.ok(!logs.join('|').includes(ambiguous.getId()));
assert.ok(!logs.join('|').includes(freshProof));

env.UrlFetchApp.fetch=(endpoint,options)=>{
  assert.match(endpoint,/beagu-referral-ingest-v1/);
  assert.deepEqual(JSON.parse(options.payload),{action:'preflight'});
  assert.equal(options.headers['X-Beagu-Referral-Ingest-Token'],'t'.repeat(48));
  assert.ok(!options.payload.includes('PRIVATE-SURVEY-ANSWER'));
  return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({ok:true,enabled:false})};
};
env.testBeaguReferralConnection();
assert.ok(logs.some(s=>s.includes('비밀키 일치 확인')),'preflight connects to server without a survey');

// Compatibility shape: the installed script predates optional quality signals.
// Exercise only the recovery delta; do not add a new quality payload or policy.
const qualityStart=code.indexOf('function beaguReferralSubmissionQuality_(');
const qualityEnd=code.indexOf('\n/** FormTriggerBuilder',qualityStart);
assert.ok(qualityStart>=0&&qualityEnd>qualityStart,'known optional helper boundary');
const legacySource=(code.slice(0,qualityStart)+code.slice(qualityEnd))
  .replace('submittedAt:timestamp.toISOString(),proof:proof,\n      ...beaguReferralSubmissionQuality_(event.response)',
    'submittedAt:timestamp.toISOString(),proof:proof');
assert.ok(!legacySource.includes('beaguReferralSubmissionQuality_'));
const legacyProps=new Map(props),legacyLogs=[],legacyPayloads=[];
let legacyResponses=[],legacyReply=()=>reply(200,{ok:true,decision:'credited'});
const legacyForm={...form,getResponses:()=>legacyResponses};
const legacyEnv={
  SpreadsheetApp:env.SpreadsheetApp,
  FormApp:{...env.FormApp,openByUrl:()=>legacyForm},
  PropertiesService:{getScriptProperties:()=>({
    getProperty:k=>legacyProps.get(k)||'',setProperty:(k,v)=>legacyProps.set(k,v),
  })},
  ScriptApp:env.ScriptApp,
  UrlFetchApp:{fetch(_url,opts){
    const payload=JSON.parse(opts.payload);legacyPayloads.push(payload);
    assert.deepEqual(Object.keys(payload).sort(),
      ['sourceSpreadsheetId','formResponseId','submittedAt','proof'].sort(),
      'the installed-shape fixture must not add quality fields');
    return legacyReply(payload);
  }},
  Logger:{log:v=>legacyLogs.push(v)},Date,JSON,String,Number,Object,Error,
};
vm.createContext(legacyEnv);
vm.runInContext(legacySource,legacyEnv);
function resetLegacy(responses,rejection){
  legacyResponses=responses;legacyPayloads.length=0;
  legacyProps.set('BEAGU_REFERRAL_RECONCILE_FROM_MS',String(oldCheckpoint));
  legacyReply=payload=>payload.formResponseId===responses[0].getId()
    ?rejection:reply(200,{ok:true,decision:'credited'});
}
resetLegacy([rejectedResponse,nextResponse],reply(422,{error:'PROOF_OUT_OF_WINDOW'}));
legacyEnv.reconcileBeaguReferralResponses();
assert.equal(legacyPayloads.length,2,'terminal rejection does not stop later real responses');
assert.ok(Number(legacyProps.get('BEAGU_REFERRAL_RECONCILE_FROM_MS'))>oldCheckpoint);
assert.throws(()=>legacyEnv.onBeaguReferralFormSubmitted({source:legacyForm,response:rejectedResponse}),/HTTP 422/);
resetLegacy([ambiguous,nextResponse],reply(422,{error:'INVALID_PROOF'}));
assert.throws(()=>legacyEnv.reconcileBeaguReferralResponses(),/재확인 필요/);
assert.equal(legacyPayloads.length,2,'ambiguous rejection still permits later responses');
assert.equal(Number(legacyProps.get('BEAGU_REFERRAL_RECONCILE_FROM_MS')),oldCheckpoint);
for(const [status,error] of [[422,'UNKNOWN'],[401,'AUTH_REQUIRED'],[503,'CREDIT_UNAVAILABLE']]){
  resetLegacy([ambiguous,nextResponse],reply(status,{error}));
  assert.throws(()=>legacyEnv.reconcileBeaguReferralResponses(),new RegExp('HTTP '+status));
  assert.equal(legacyPayloads.length,1,'unknown or transport rejection retains the existing stop');
  assert.equal(Number(legacyProps.get('BEAGU_REFERRAL_RECONCILE_FROM_MS')),oldCheckpoint);
}
assert.ok(!legacyLogs.join('|').includes(freshProof));
assert.ok(!legacyLogs.join('|').includes(lateProof));
assert.ok(!legacyLogs.join('|').includes(ambiguous.getId()));
console.log('PASS: owner-only field install, idempotency, trigger, rejection, minimal response metadata');
