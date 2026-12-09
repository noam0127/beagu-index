// DEV-0591: exercise actual stored issuer dispatch with synthetic DB/session.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('supabase/functions/beagu-referral-link-v1/index.ts','utf8');
let n=0;
const check=(ok,label)=>{assert.ok(ok,label);n++};
const start=source.indexOf('    const token = await referralToken(visitor, identityCode);');
const end=source.indexOf('  } catch (err) {',start);
check(start>=0&&end>start,'dispatch fragment present');
check(!/db\.rpc\('beagu_referral_(enroll|short_issue)'/.test(source),'no direct new issuance');
check(source.includes(".select('revision,config')")&&source.includes('referralFormAliases.has(cfg.surveyUrl)'),'trusted policy revision and alias');
check(source.indexOf("'beagu_referral_issue_guarded_v1'")>source.indexOf("Deno.env.get('BEAGU_REFERRAL_LINK_ENABLED') !== 'true'"),'feature gate precedes guard');
check(source.indexOf("if (session.identity_visitor_id) {")<start,'personal Lv2 recovery remains separate');
const fragment=source.slice(start,end).replaceAll('(row: any)','(row)');
const run=new Function('db','json','origin','policy','referralsOpen','session','sessionToken','visitor','identityCode','body','referralToken','digest','verifiedReferralCredit','return (async()=>{'+fragment+'})()');
const open={revision:7,surveyUrl:'synthetic-allowed-alias',open:true};
const closed={...open,open:false};
const issued={decision:'issued',revision:7,shortCode:'TEST0001',level:1,validReferrals:0};
const old={shortCode:'TEST0002',level:2,validReferrals:2};
const guard='beagu_referral_issue_guarded_v1',read='beagu_referral_existing_link_v1',bind='beagu_issue_challenge_identity_bound';
const ok=data=>({data,error:null}),err=code=>({data:null,error:{code}});
const code='BG26-ABCD-ABCD-ABCD-ABCD-ABCD';
async function scenario(name,policy,answers,status,expected,upgradeResult,expectedLevel,expectedError){
  const calls=[],writes=[],filters=[];let i=0;
  const db={rpc:async(fn,args)=>{calls.push({fn,args});if(i>=answers.length)throw Error('unexpected RPC '+fn);return answers[i++]},
    from(table){check(table==='beagu_level_sessions',name+' upgrade table');return {update(values){writes.push(values);const chain={eq(k,v){filters.push(['eq',k,v]);return chain},lte(k,v){filters.push(['lte',k,v]);return chain},gt(k,v){filters.push(['gt',k,v]);return chain},is(k,v){filters.push(['is',k,v]);return chain},select(){return chain},async maybeSingle(){return upgradeResult||ok({access_level:2,identity_visitor_id:'visitor'})}};return chain}}}};
  const response=await run(db,(_o,status,data)=>({status,data}),'synthetic',policy,policy?.open===true,{access_level:1,identity_visitor_id:null},'session','visitor',code,{deviceSecret:'secret'},async()=> 'token',async v=>'hash:'+v,p=>{const raw=p?.validReferrals;const count=typeof raw==='number'&&Number.isSafeInteger(raw)&&raw>=0?raw:0;return{count,earned:p?.level===2&&count>=1}});
  check(response.status===status,name+' status');
  check(JSON.stringify(calls.map(x=>x.fn))===JSON.stringify(expected),name+' ordered RPCs');
  check(i===answers.length,name+' mock responses consumed');
  if(calls[0]?.fn===guard){const a=calls[0].args;check(a.p_expected_revision===7&&a.p_expected_survey_url===open.surveyUrl&&a.p_device_hash==='hash:secret'&&a.p_referral_hash==='hash:token',name+' trusted guard arguments')}
  if(expectedLevel!==undefined)check(response.data.level===expectedLevel,name+' response level');
  if(expectedError)check(response.data.error===expectedError,name+' error');
  if(upgradeResult||expectedLevel===2){check(writes.length===1&&writes[0].access_level===2,name+' upgrade once');check(filters.some(f=>f[0]==='is'&&f[1]==='identity_visitor_id')&&filters.some(f=>f[0]==='gt'&&f[1]==='expires_at')&&filters.some(f=>f[0]==='eq'&&f[1]==='access_level'&&f[2]===1),name+' CAS expiry and binding filters')}
  else check(writes.length===0,name+' no upgrade');
  return response;
}
(async()=>{
  await scenario('open new',open,[ok(issued)],200,[guard],null,1);
  await scenario('open earned',open,[ok({...issued,level:2,validReferrals:2})],200,[guard],null,2);
  await scenario('revision changed',open,[ok({decision:'policy_changed'})],503,[guard],null,undefined,'LINK_POLICY_UNAVAILABLE');
  await scenario('inactive race',open,[ok({decision:'inactive'})],503,[guard],null,undefined,'LINK_POLICY_UNAVAILABLE');
  for(const x of ['55P03','40001','42883','55000']) await scenario('guard '+x,open,[err(x)],503,[guard],null,undefined,'REFERRAL_UNAVAILABLE');
  await scenario('disabled',open,[err('42501')],503,[guard],null,undefined,'REFERRAL_NOT_READY');
  await scenario('bad result',open,[ok({...issued,shortCode:'bad'})],503,[guard],null,undefined,'REFERRAL_UNAVAILABLE');
  await scenario('wrong revision result',open,[ok({...issued,revision:6})],503,[guard],null,undefined,'REFERRAL_UNAVAILABLE');
  await scenario('other device recovery',open,[err('28000'),ok(old)],200,[guard,read],null,1);
  await scenario('ownership failure',open,[err('28000'),ok(null)],403,[guard,read],null,undefined,'OWNERSHIP_VERIFICATION_FAILED');
  await scenario('closed no prior link',closed,[ok(null)],409,[read],null,undefined,'REFERRAL_CAMPAIGN_INACTIVE');
  await scenario('unavailable no prior link',null,[ok(null)],503,[read],null,undefined,'LINK_POLICY_UNAVAILABLE');
  await scenario('closed existing earned',closed,[ok(old),ok({identity_code:code})],200,[read,bind],null,2);
  await scenario('closed other device',closed,[ok(old),err('28000')],200,[read,bind],null,1);
  await scenario('closed failed binding',closed,[ok(old),err('55000')],403,[read,bind],null,undefined,'OWNERSHIP_VERIFICATION_FAILED');
  await scenario('closed read error',closed,[err('55000')],503,[read],null,undefined,'REFERRAL_UNAVAILABLE');
  await scenario('expired or rebound CAS',open,[ok({...issued,level:2,validReferrals:2})],503,[guard],ok(null),undefined,'SESSION_UPGRADE_UNAVAILABLE');
  console.log('PASS '+n+' actual-fragment static/synthetic assertions; PostgreSQL and Deno untested');
})().catch(e=>{throw e});
