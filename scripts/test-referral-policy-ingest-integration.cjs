// DEV-0591: exercise the actual guarded credit dispatch fragment with synthetic inputs.
// This does not run Deno, PostgreSQL, a live Form, or the full authenticated handler.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const source=fs.readFileSync('supabase/functions/beagu-referral-ingest-v1/index.ts','utf8');
let checks=0;
const check=(condition,label)=>{assert.ok(condition,label);checks++;};
const start=source.indexOf("    const {data,error}=await db.rpc('beagu_referral_credit_guarded_v1'");
const end=source.indexOf('  }catch(e){',start);
check(start>=0&&end>start,'guarded dispatch fragment exists');
check(!source.includes("db.rpc('beagu_referral_credit_quality_gate'"),'no unguarded fallback');
check(!source.includes('surveyClosedAt('),'no stale split ledger read');
check(source.indexOf('if(!await matches(signature,signed))')<start&&source.indexOf('if(!await matches(signature,signed))')>=0,'proof verification before dispatch');
check(source.indexOf("!await matches(provided,ingestKey)")<start&&source.indexOf("!await matches(provided,ingestKey)")>=0,'secret verification before dispatch');
const fragment=source.slice(start,end);
const run=new Function('db','response','console','eventHash','refHash','respondentHash','respondent','attested','signals','submittedAt','return (async()=>{'+fragment+'})()');
const time=Date.parse('2026-12-09T01:02:03.456Z');
async function invoke(result){
  let calls=[];
  const response=await run({rpc:async(name,args)=>{calls.push({name,args});return result}},(status,body)=>({status,body}),{error(){}},'e'.repeat(64),'a'.repeat(64),'b'.repeat(64),'00000000-0000-4000-8000-000000000001',true,[],time);
  check(calls.length===1&&calls[0].name==='beagu_referral_credit_guarded_v1','one guarded call');
  check(calls[0].args.p_submitted_at==='2026-12-09T01:02:03.456Z','trusted exact timestamp');
  check(calls[0].args.p_quality_attested===true&&calls[0].args.p_quality_signals.length===0,'quality fields retained');
  return response;
}
(async()=>{
  for(const [credited,decision] of [[true,'credited'],[false,'duplicate_event'],[false,'pending_quality_review'],[false,'survey_closed_at_submission']]){
    const a=await invoke({data:{credited,decision},error:null});
    check(a.status===200&&a.body.ok===true&&a.body.credited===credited&&a.body.decision===decision,'terminal result preserved '+decision);
  }
  for(const code of ['55P03','40001','55000','42883','PGRST202']){
    const a=await invoke({data:null,error:{code}});
    check(a.status===503&&a.body.error==='LINK_POLICY_UNAVAILABLE','retry policy failure '+code);
  }
  const a=await invoke({data:null,error:{code:'XX000'}});
  check(a.status===503&&a.body.error==='CREDIT_UNAVAILABLE','other DB failure retries');
  for(const data of [null,{}, {credited:'true',decision:'credited'},{credited:false,decision:''}]){
    const a=await invoke({data,error:null});
    check(a.status===503&&a.body.error==='CREDIT_UNAVAILABLE','malformed result not acknowledged');
  }
  console.log('PASS '+checks+' actual-fragment/synthetic assertions; full runtime and PostgreSQL untested');
})().catch(e=>{console.error(e);process.exitCode=1;});
