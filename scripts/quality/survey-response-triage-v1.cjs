/* Read-only survey quality review. Synthetic fixture only. No production thresholds, data, IDs or integrations. Call inside authorized private environment, never in a browser. Input keys must be pseudonymous; map only preapproved categorical item IDs, not text or identifying fields. Output inputIndex is private and only meaningful within this batch. NO_FLAG is not verified authenticity. scanComplete=false invalidates complete-batch interpretation. No automatic exclusion. */
'use strict';
function scanSurveyRows(rows, config) {
  const version=String(config.ruleVersion||"");
  if(!version||!Array.isArray(rows)||!config.forms||!config.policy)throw Error("CONFIG_REQUIRED");
  const p=config.policy;
  const validInt=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  if(!validInt(p.minComparable,2,200)||!validInt(p.clusterSize,2,1000)||!validInt(p.windowMs,1,86400000)||typeof p.similarity!=="number"||p.similarity<=0||p.similarity>1||!validInt(p.maxPairs,1,10000000))throw Error("INVALID_POLICY");
  const key=(x)=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,160}$/.test(x);
  const group=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v);};
  const sourceGroups=new Map(), schools=new Map(), proofGroups=new Map();
  const out=rows.map((row,i)=>{
    const flags=new Map();
    const o={inputIndex:i,flags,form:null,answers:new Map(),time:null,source:null,transportDuplicate:false,cluster:false,coverage:null};
    const add=(code,family)=>flags.set(code,family);
    if(!row||typeof row!=="object"||!key(row.formKey)||!key(row.responseKey)||!key(row.sourceKey)||!key(row.schoolKey)){add("INVALID_SOURCE_OR_SCHOOL_KEY","data");return o;}
    const f=Object.hasOwn(config.forms,row.formKey)?config.forms[row.formKey]:null;
    if(!f||f.year!==row.year){add("FORM_MAPPING_UNAVAILABLE","data");return o;}
    if(!Array.isArray(f.items)||!Array.isArray(f.required)||!Array.isArray(f.scale)||f.items.length!==new Set(f.items).size||!f.items.every(key)||!f.required.every(x=>f.items.includes(x))||!f.scale.every(x=>f.items.includes(x))||!f.values||!f.items.every(x=>Array.isArray(f.values[x])&&f.values[x].length&&f.values[x].every(key)))throw Error("INVALID_FORM_MAPPING");
    o.form=f;
    o.source=JSON.stringify([row.sourceKey,row.formKey,row.responseKey]);
    group(sourceGroups,o.source,o);
    if(Array.isArray(f.schoolKeys)&&!f.schoolKeys.includes(row.schoolKey))add("SCHOOL_CODE_NOT_MATCHED","data");
    const answers=row.answers&&typeof row.answers==="object"?row.answers:{};
    for(const item of f.items){
      if(!Object.hasOwn(answers,item)||answers[item]===null||answers[item]===""){
        if(f.required.includes(item))add("REQUIRED_ITEM_MISSING","data");
        continue;
      }
      const v=answers[item];
      if(typeof v!=="string"||!f.values[item].includes(v)){add("ITEM_VALUE_INVALID","data");continue;}
      o.answers.set(item,v);
    }
    o.coverage={observed:o.answers.size,eligible:f.items.length};
    const scale=f.scale.map(x=>o.answers.get(x));
    if(scale.length>=p.minComparable&&scale.every(x=>x!==undefined)&&new Set(scale).size===1)add("UNIFORM_SCALE","pattern");
    if(Number.isSafeInteger(row.submittedMs)&&row.submittedMs>0)o.time=row.submittedMs;
    // Only authenticated single-use survey proof; never referral, device UUID or unverified user input.
    if(config.allowVerifiedSingleUseProof===true&&row.proofVerified===true&&key(row.singleUseProofKey)){
      group(proofGroups,JSON.stringify([row.year,row.singleUseProofKey]),o);
    }
    o.school=JSON.stringify([row.year,row.formKey,row.schoolKey]);
    o.identity=JSON.stringify([row.year,row.formKey,row.schoolKey,o.time,[...o.answers]]);
    group(schools,o.school,o);
    return o;
  });
  for(const groupRows of sourceGroups.values()){
    if(groupRows.length<2)continue;
    if(new Set(groupRows.map(x=>x.identity)).size!==1){
      for(const o of groupRows)o.flags.set("SOURCE_ID_CONFLICT","data");
    }else{
      for(const o of groupRows.slice(1)){o.transportDuplicate=true;o.flags.set("REPEATED_SOURCE_RECORD","transport");}
    }
  }
  for(const proofRows of proofGroups.values()){
    const ids=new Set(proofRows.filter(x=>!x.transportDuplicate).map(x=>x.source));
    if(ids.size>1)for(const o of proofRows)if(!o.transportDuplicate)o.flags.set("VERIFIED_SINGLE_USE_PROOF_REUSED","proof");
  }
  let compared=0, incomplete=false;
  for(const schoolRows of schools.values()){
    // Exact and approximate comparisons use only mapped nonidentifying categorical answers.
    const eligible=schoolRows.filter(x=>!x.transportDuplicate&&x.answers.size>=p.minComparable&&x.time!==null).sort((a,b)=>a.time-b.time||a.inputIndex-b.inputIndex);
    const adjacent=new Map(eligible.map(x=>[x,new Set()]));
    for(let i=0;i<eligible.length;i++){
      for(let j=i+1;j<eligible.length&&eligible[j].time-eligible[i].time<=p.windowMs;j++){
        if(compared>=p.maxPairs){incomplete=true;break;}
        compared++;
        const a=eligible[i],b=eligible[j];
        if(a.source===b.source)continue;
        let common=0,agree=0;
        for(const [q,v] of a.answers)if(b.answers.has(q)){common++;if(b.answers.get(q)===v)agree++;}
        // Require substantial overlap relative to both answer sets, not merely a small shared core.
        if(common>=p.minComparable&&common/Math.max(a.answers.size,b.answers.size)>=p.similarity&&agree/common>=p.similarity){adjacent.get(a).add(b);adjacent.get(b).add(a);}
      }
      if(incomplete)break;
    }
    // Direct neighbors only: avoid chaining weakly related respondents into an artificial cluster.
    for(const [o,neighbors] of adjacent){
      if(neighbors.size+1>=p.clusterSize){o.flags.set("LOCAL_SIMILAR_RESPONSE_CLUSTER","cluster");o.cluster=true;}
    }
    if(incomplete)break;
  }
  return {ruleVersion:version,scanComplete:!incomplete,comparedPairs:compared,results:out.map(o=>{
    const evidence=[...o.flags.keys()].sort();
    const families=[...new Set(o.flags.values())].sort();
    const status=o.flags.has("SOURCE_ID_CONFLICT")?"DATA_REVIEW":o.transportDuplicate?"TRANSPORT_DUPLICATE":families.includes("proof")?"PRIORITY_REVIEW":families.includes("data")?"DATA_REVIEW":families.includes("cluster")?"REVIEW":families.includes("pattern")?"WEAK_SIGNAL":!o.form?"DATA_REVIEW":o.time===null||o.answers.size<p.minComparable?"INSUFFICIENT_EVIDENCE":"NO_FLAG";
    return {inputIndex:o.inputIndex,status,evidence,families,coverage:o.coverage,submissionTimeAvailable:o.time!==null,automaticExclusion:false};
  })};
}
function selfTest(){
  const items=["q1","q2","q3","q4","q5","q6"];
  const forms={f:{year:2026,items,required:items.slice(0,4),scale:items.slice(0,4),values:Object.fromEntries(items.map(x=>[x,["a","b","c","d"]]))}};
  // Synthetic parameters are test fixtures, not operational settings.
  const cfg={ruleVersion:"synthetic-fixture-v1",forms,policy:{minComparable:4,clusterSize:3,windowMs:1000,similarity:0.9,maxPairs:100},allowVerifiedSingleUseProof:true};
  const row=(id,school="s1",time=10000,arr=["a","b","c","d","a","b"],extra={})=>({year:2026,formKey:"f",sourceKey:"synthetic",responseKey:id,schoolKey:school,submittedMs:time,answers:Object.fromEntries(arr.map((x,i)=>[items[i],x])),...extra});
  const tests=[];
  const check=(label,condition)=>{if(!condition)throw Error("FAIL "+label);tests.push(label);};
  const s=(rows,c=cfg)=>scanSurveyRows(rows,c);
  check("one valid respondent preserved",s([row("r1")]).results[0].status==="NO_FLAG");
  check("extreme uniform answers only weak",s([row("r1","s1",10000,["a","a","a","a","a","a"])]).results[0].status==="WEAK_SIGNAL");
  check("optional blanks valid",s([row("r1","s1",10000,["a","b","c","d"])]).results[0].status==="NO_FLAG");
  check("missing required data review",s([row("r1","s1",10000,["a","b","c"])]).results[0].status==="DATA_REVIEW");
  check("same source replay distinguished",s([row("r1"),row("r1")]).results[1].status==="TRANSPORT_DUPLICATE");
  check("conflicting source id not duplicate",s([row("r1"),row("r1","s2")]).results.every(x=>x.status==="DATA_REVIEW"));
  check("similar clustered submissions review only",s([row("r1"),row("r2","s1",10100),row("r3","s1",10200)]).results.every(x=>x.status==="REVIEW"&&!x.automaticExclusion));
  check("simultaneous diverse responses not flagged",s([row("r1"),row("r2","s1",10000,["b","a","d","c","b","a"]),row("r3","s1",10000,["c","d","a","b","c","d"])]).results.every(x=>x.status==="NO_FLAG"));
  check("different schools not mixed",s([row("r1"),row("r2","s2"),row("r3","s3")]).results.every(x=>x.status==="NO_FLAG"));
  check("missing timestamps not interpreted",s([row("r1","s1",null)]).results[0].status==="INSUFFICIENT_EVIDENCE");
  check("unknown form version not guessed",s([row("r1","s1",10000,undefined,{formKey:"other"})]).results[0].evidence.includes("FORM_MAPPING_UNAVAILABLE"));
  check("verified single-use proof reuse",s([row("r1","s1",10000,undefined,{proofVerified:true,singleUseProofKey:"p"}),row("r2","s2",30000,undefined,{proofVerified:true,singleUseProofKey:"p"})]).results.every(x=>x.status==="PRIORITY_REVIEW"));
  check("unverified proof not evidence",s([row("r1","s1",10000,undefined,{proofVerified:false,singleUseProofKey:"p"}),row("r2","s2",30000,undefined,{proofVerified:false,singleUseProofKey:"p"})]).results.every(x=>x.status==="NO_FLAG"));
  check("comparison cap transparent",s([row("r1"),row("r2"),row("r3")],{...cfg,policy:{...cfg.policy,maxPairs:1}}).scanComplete===false);
  check("output contains no raw keys or answers",!JSON.stringify(s([row("r1")])).includes("r1")&&!JSON.stringify(s([row("r1")])).includes("answers"));
  return tests;
}
module.exports={scanSurveyRows,selfTest};
if(require.main===module){const passed=selfTest();process.stdout.write(JSON.stringify({passed:passed.length,tests:passed})+'\n');}
