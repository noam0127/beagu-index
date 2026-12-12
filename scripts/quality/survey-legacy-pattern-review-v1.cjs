/* Generic legacy-compatible weak signals, not fraud decisions. Use private year-specific ordered item mapping and policy; synthetic fixture only. No historic thresholds, respondent data or official score formula are embedded. */
'use strict';
function inspectLegacyPatterns(answers, mapping, policy){
  if(!Array.isArray(mapping)||mapping.length<2||!answers||!policy)throw Error("CONFIG_REQUIRED");
  if(new Set(mapping.map(x=>x.key)).size!==mapping.length)throw Error("DUPLICATE_ITEM_MAPPING");
  if(!Number.isSafeInteger(policy.minPatternLength)||policy.minPatternLength<4||
    !Number.isSafeInteger(policy.maxPeriod)||policy.maxPeriod<2||
    policy.maxPeriod>8||!(policy.lower>=0&&policy.upper<=1&&policy.lower<policy.upper))throw Error("INVALID_POLICY");
  const raw=[],scored=[];let missing=0;
  for(const item of mapping){
    if(typeof item.key!=="string"||!Array.isArray(item.orderedChoices)||item.orderedChoices.length<2||new Set(item.orderedChoices).size!==item.orderedChoices.length||![1,-1].includes(item.polarity))throw Error("INVALID_ITEM_MAPPING");
    const index=item.orderedChoices.indexOf(answers[item.key]);
    if(index<0){missing++;raw.push(null);continue;}
    const normalized=index/(item.orderedChoices.length-1);
    raw.push(normalized);scored.push(item.polarity===1?normalized:1-normalized);
  }
  const signals=[];
  const full=missing===0&&raw.length>=policy.minPatternLength;
  if(full){
    // Require at least two complete cycles and identical response scales.
    const compatible=mapping.every(x=>JSON.stringify(x.orderedChoices)===JSON.stringify(mapping[0].orderedChoices));
    if(compatible){
      const period=Array.from({length:Math.min(policy.maxPeriod,Math.floor(raw.length/2))},(_,i)=>i+1).find(k=>raw.every((x,i)=>x===raw[i%k]));
      if(period===1)signals.push("UNIFORM_SCALE");
      else if(period!==undefined)signals.push(period===2?"ALTERNATING_SCALE":"PERIODIC_SCALE");
    }
    // Direction is an educational-culture signal, never evidence of dishonesty.
    const score=scored.reduce((a,b)=>a+b,0)/scored.length;
    if(score<=policy.lower)signals.push("LOW_DIRECTIONAL_SCORE");
    if(score>=policy.upper)signals.push("HIGH_DIRECTIONAL_SCORE");
    if(Number.isFinite(policy.midpoint)&&Number.isFinite(policy.midpointTolerance)&&policy.midpointTolerance>=0&&Math.abs(score-policy.midpoint)<=policy.midpointTolerance)signals.push("MIDPOINT_DIRECTIONAL_SCORE");
  }
  return {status:!full?"INSUFFICIENT_EVIDENCE":signals.length?"WEAK_SIGNAL":"NO_FLAG",observed:scored.length,eligible:mapping.length,signals,automaticExclusion:false};
}
function compareSchoolImpact(rows){
  // Input must use the existing official scoring implementation, not a new arbitrary scoring formula.
  // This is a counterfactual only, not the approved publication result.
  if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.reviewCandidate!=="boolean"||!Number.isFinite(r.score)||r.score<0||r.score>100))throw Error("INVALID_SCORE_INPUT");
  const valid=rows.filter(x=>!x.reviewCandidate);
  const mean=a=>a.length?a.reduce((s,r)=>s+r.score,0)/a.length:null;
  const before=mean(rows),after=mean(valid);
  return {allCount:rows.length,candidateCount:rows.length-valid.length,counterfactualCount:valid.length,allMean:before,counterfactualMean:after,delta:after===null||before===null?null:after-before,automaticExclusion:false};
}
function selfTest(){
  const choices=["a","b","c","d","e"];
  const mapping=Array.from({length:6},(_,i)=>({key:"q"+i,orderedChoices:choices,polarity:i%2===0?1:-1}));
  const policy={minPatternLength:4,maxPeriod:3,lower:.1,upper:.9,midpoint:.5,midpointTolerance:0};
  const sample=a=>Object.fromEntries(a.map((x,i)=>["q"+i,x]));
  const p=a=>inspectLegacyPatterns(sample(a),mapping,policy);
  const tests=[];const check=(n,ok)=>{if(!ok)throw Error("FAIL "+n);tests.push(n)};
  check("alternating exact pattern",p(["a","e","a","e","a","e"]).signals.includes("ALTERNATING_SCALE"));
  check("three-item repeated pattern",p(["a","b","c","a","b","c"]).signals.includes("PERIODIC_SCALE"));
  check("direction uses polarity",p(["e","a","e","a","e","a"]).signals.includes("HIGH_DIRECTIONAL_SCORE"));
  check("uniform not automatically excluded",p(["a","a","a","a","a","a"]).status==="WEAK_SIGNAL"&&!p(["a","a","a","a","a","a"]).automaticExclusion);
  check("unknown answer not treated as middle",p(["a","b","unknown","b","a","b"]).status==="INSUFFICIENT_EVIDENCE");
  check("genuine extreme remains weak",!p(["e","a","e","a","e","a"]).automaticExclusion);
  check("impact separates all from hypothetical",compareSchoolImpact([{score:70,reviewCandidate:false},{score:10,reviewCandidate:true}]).delta===30);
  check("one remaining or none does not fabricate a mean",compareSchoolImpact([{score:70,reviewCandidate:true}]).counterfactualMean===null);
  check("mixed response scales cannot form raw pattern",!inspectLegacyPatterns(sample(["a","a","a","a","a","a"]),mapping.map((x,i)=>i===0?{...x,orderedChoices:["a","b","c"]}:x),policy).signals.includes("UNIFORM_SCALE"));
  return tests;
}
module.exports={inspectLegacyPatterns,compareSchoolImpact,selfTest};
if(require.main===module){const tests=selfTest();process.stdout.write(JSON.stringify({passed:tests.length,tests})+'\n');}
