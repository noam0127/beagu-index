// DEV-0591: review-only static and synthetic submission boundary tests.
// No production data, DB, Edge, or real concurrent transactions are exercised.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync('docs/referral-policy-credit-v1-candidate.sql','utf8').replace(/^\s*--.*$/gm,'');
const patch=fs.readFileSync('docs/referral-policy-writer-clock-review.md','utf8');
let n=0;
const check=(x,label)=>{assert.ok(x,label);n++;};
const ordered=(s,...terms)=>terms.every((t,i)=>s.indexOf(t)>=0&&(i===0||s.indexOf(t)>s.indexOf(terms[i-1])));
check(/security invoker set search_path = ''/.test(sql),'invoker');
check(ordered(sql,"current_setting('transaction_isolation')","pg_try_advisory_xact_lock_shared(11600001::bigint)","p_submitted_at > pg_catalog.clock_timestamp()","with timeline as","where changed_at <= p_submitted_at","result := public.beagu_referral_credit_quality_gate"),'policy before credit in same transaction');
check(sql.includes("using errcode='55P03'"),'lock retry');
check(sql.includes("first_revision is distinct from 1 or latest_revision is distinct from revision_count"),'no gap');
check(sql.includes('changed_at <= previous_time'),'strict clock order');
check(sql.includes("elsif cfg->>'mode'='survey-closed' then"),'only explicit closure');
check(sql.includes("'survey_closed_at_submission'"),'terminal closure response');
check(/from public,anon,authenticated;/.test(sql)&&/to service_role;/.test(sql),'restricted execute');
check(!/exception\s+when/i.test(sql),'rollback errors propagate');
check(ordered(patch,'select changed_at into previous_time','effective_time := pg_catalog.clock_timestamp()','effective_time <= previous_time','values(latest+1,next_config,p_actor,p_restore,effective_time)'),'writer time after validation, strictly increasing');
check(!/https?:\/\//.test(sql+patch),'no literal URLs');

// Model actual desired decision contract, not PostgreSQL behavior.
const decide=(rows,t,now,busy=false)=>{
 if(busy||t>now)return 'retry';
 if(!rows.length||rows.some((r,i)=>r.rev!==i+1||!Number.isFinite(r.t)||!['survey-open','survey-closed','individual','home'].includes(r.mode)||(i>0&&r.t<=rows[i-1].t)))return 'retry';
 const current=rows.filter(r=>r.t<=t).at(-1);
 return current?.mode==='survey-closed'?'closed':'gate';
};
const row=(rev,t,mode)=>({rev,t,mode});
const open=row(1,100,'survey-open'),closed=row(2,200,'survey-closed'),reopen=row(3,300,'survey-open');
check(decide([open,closed],99,400)==='gate','pre-ledger recovery');
check(decide([open,closed],199,400)==='gate','delayed pre-close recovery');
check(decide([open,closed],200,400)==='closed','exact boundary closed');
check(decide([open,closed],201,400)==='closed','after close');
check(decide([open,closed,reopen],250,400)==='closed','reopen does not backdate');
check(decide([open,closed,reopen],300,400)==='gate','exact reopening');
check(decide([open,row(2,200,'home')],250,400)==='gate','redirect not closure');
check(decide([open,row(2,200,'individual')],250,400)==='gate','individual not closure');
check(decide([],150,400)==='retry','missing ledger not open');
check(decide([open,row(3,200,'survey-closed')],150,400)==='retry','missing revision');
check(decide([open,row(2,99,'survey-closed')],150,400)==='retry','inverted timestamps');
check(decide([open,row(2,100,'survey-closed')],150,400)==='retry','ties');
check(decide([open,row(2,200,'unknown')],150,400)==='retry','unknown mode');
check(decide([open],150,400,true)==='retry','exclusive writer held');
check(decide([open],401,400)==='retry','future timestamp retry');
const before={credits:2,links:1};const copy=JSON.stringify(before);
if(decide([open,closed],201,400)==='gate')before.credits++;
check(JSON.stringify(before)===copy,'closure does not change previous credits or links');
console.log('PASS '+n+' static/synthetic checks; DB concurrency untested');
