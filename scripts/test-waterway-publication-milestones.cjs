// Existing Apps Script source, isolated synthetic inputs only. No network or real user data.
function runMilestoneTests(source){
 const start=source.indexOf('function beagu26OpenCourtMilestoneDecision(');
 if(start<0)throw Error('milestone helper missing');
 let count=0;
 function equal(actual,expected,label){if(actual!==expected)throw Error(label+': '+String(actual)+' !== '+String(expected));count++;}
 const state=(n=0,pending=null)=>JSON.stringify({version:1,confirmedOfficialRows:n,confirmedEdition:n===0?null:'2026:1:1',pending});
 const data=(n,unmatched=0)=>({totals:{source_rows:n+1,official_rows:n,prelaunch_rows:1,undated_rows:0,unmatched_rows:unmatched},schools:n>unmatched?[{school_response_rows:n-unmatched}]:[]});
 const ok={ok:true,status:'PUBLISHED',edition:'2026:2:1',schools:1};
 const values=new Map();let builds=0,sends=0,clock=7200000,outcome=ok;
 const props={getProperty:k=>values.get(k)||null,setProperty:(k,v)=>values.set(k,v),deleteProperty:k=>values.delete(k)};
 const key='BEAGU_OPEN_COURT_MILESTONE_V1';
 const api=Function('PropertiesService','Utilities','Date','Logger','UrlFetchApp','BEAGU26','beagu26BuildOpenCourtEnvelope',source.slice(start)+'\nreturn {decide:beagu26OpenCourtMilestoneDecision,push:beagu26MaybePushOpenCourt};')(
  {getScriptProperties:()=>props},{DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},computeDigest:()=>[1,2]},
  {now:()=>clock},{log:()=>{}},{fetch:()=>{sends++;if(outcome instanceof Error)throw outcome;return {getResponseCode:()=>outcome.http||200,getContentText:()=>JSON.stringify(outcome)}}},
  {supabaseUrl:'https://example.invalid'},(_,p)=>{builds++;return {questionSnapshot:p,vi13:{rows:[]},mbtiComplete:[],qaCounts:[]};});
 const d=(n,s)=>api.decide(data(n),s).status;
 equal(d(999,state()),'WAITING_MILESTONE','999');
 equal(d(1000,state()),'DUE','1000');
 equal(d(1999,state(1568)),'WAITING_MILESTONE','1999');
 equal(d(2000,state(1568)),'DUE','2000');
 equal(d(3100,state(1568)),'DUE','multi-bucket catch-up');
 equal(d(1500,state(1568)),'MILESTONE_COUNT_REGRESSION','regression');
 equal(d(1000,null),'MILESTONE_STATE_UNCONFIRMED','missing baseline');
 equal(d(1000,'bad'),'MILESTONE_STATE_UNCONFIRMED','malformed baseline');
 equal(d(2000,state(0,{officialRows:1000,at:1})),'MILESTONE_OUTCOME_UNCONFIRMED','pending');
 equal(api.decide(data(1000,20),state()).status,'DUE','official including unmatched');
 equal(api.decide({...data(1000),totals:{...data(1000).totals,source_rows:999}},state()).status,'MILESTONE_SOURCE_UNCONFIRMED','source integrity');
 equal(api.decide({...data(1000),schools:[]},state()).status,'MILESTONE_SOURCE_UNCONFIRMED','matched integrity');
 const push=n=>api.push({},data(n),[],'synthetic');
 equal(push(1000),'AUTO_DISABLED','flag preserved');
 values.set('BEAGU_OPEN_COURT_AUTO_ENABLED','1');
 equal(push(1000),'MILESTONE_STATE_UNCONFIRMED','no implicit baseline');
 values.set(key,state());
 equal(push(999),'WAITING_MILESTONE','skip expensive envelope');
 equal(builds,0,'no build');equal(sends,0,'no network');
 outcome={ok:true,status:'SCOPE_UNCONFIRMED'};
 equal(push(1000),'SCOPE_UNCONFIRMED','explicit nonpublication');
 equal(JSON.parse(values.get(key)).confirmedOfficialRows,0,'no checkpoint advance');
 equal(JSON.parse(values.get(key)).pending,null,'retry eligible');
 clock+=3600001;outcome=ok;
 equal(push(1568),'PUBLISHED','first successful registration');
 equal(JSON.parse(values.get(key)).confirmedOfficialRows,1568,'actual count recorded');
 equal(push(1999),'WAITING_MILESTONE','no repeated same bucket');
 equal(sends,2,'exact attempt count');
 clock+=3600001;outcome={ok:true,status:'PUBLISHED',edition:'2026:2:2',schools:2};
 equal(push(2000),'UNCONFIRMED','invalid ACK');
 equal(JSON.parse(values.get(key)).confirmedOfficialRows,1568,'invalid ACK preserves last good');
 clock+=3600001;
 equal(push(2100),'MILESTONE_OUTCOME_UNCONFIRMED','uncertain ACK blocks duplicate');
 equal(sends,3,'no blind repeat');
 values.set(key,state(1568));outcome=new Error('simulated lost response');
 try{push(2000);}catch(_){}
 equal(JSON.parse(values.get(key)).pending.officialRows,2000,'durable pending before network');
 clock+=3600001;
 equal(push(3000),'MILESTONE_OUTCOME_UNCONFIRMED','uncertain attempt blocks later bucket');
 values.set(key,state(1568));outcome={http:500};
 equal(push(2000),'HTTP_500','HTTP failure reported');
 equal(JSON.parse(values.get(key)).pending.officialRows,2000,'HTTP ambiguous held');
 values.set(key,state(1568));clock+=3600001;outcome={ok:true,status:'UNCHANGED'};
 equal(push(2000),'UNCHANGED','no new edition');
 equal(JSON.parse(values.get(key)).confirmedOfficialRows,1568,'unchanged does not advance');
 equal(JSON.parse(values.get(key)).pending,null,'explicit unchanged retry eligible');
 const f=source.slice(source.indexOf('function refreshBeagu2026QuestionResults('),source.indexOf('function beagu26BuildOpenCourtEnvelope('));
 equal(f.indexOf('beagu26SendQuestionSnapshot(')<f.indexOf('beagu26MaybePushOpenCourt('),true,'private snapshot precedes publication');
 equal(source.includes('"ACKNOWLEDGED_UNCHANGED","WAITING_MILESTONE"'),true,'wait counted as normal stage');
 return count;
}
if(typeof require==='function'&&typeof module!=='undefined'){
 const fs=require('node:fs'),path=require('node:path');
 console.log('Milestone checks: '+runMilestoneTests(fs.readFileSync(path.join(__dirname,'beagu-2026-noon-sync.gs'),'utf8'))+' PASS');
}
