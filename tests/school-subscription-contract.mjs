import assert from 'node:assert/strict';
import test from 'node:test';
import {createSchoolSubscription,isSchoolSubscriptionAction} from '../supabase/functions/_shared/school-subscription-v1.mjs';
const token='a'.repeat(64);
const action='school_subscription_add',schoolId='1234567';
function rig(data,error){const calls=[];return {calls,run:createSchoolSubscription({hash:async t=>{assert.equal(t,token);return 'b'.repeat(64)},admin:{rpc:async(...args)=>{calls.push(args);return {data,error}}}})}}
test('only exact public actions match',()=>{assert.equal(isSchoolSubscriptionAction(action),true);assert.equal(isSchoolSubscriptionAction('constructor'),false);});
test('bad input, client member override, and missing token never reach storage',async()=>{const x=rig();for(const b of [{action,schoolId:1234567},{action,schoolId,memberId:'arbitrary'},{action:'school_subscription_list',schoolId}])assert.equal((await x.run(b,token)).status,400);assert.equal((await x.run({action,schoolId},'')).status,401);assert.equal(x.calls.length,0);});
test('owner is derived server-side; only safe output fields are returned',async()=>{const x=rig({schools:[{id:schoolId,name:'시험초등학교',memberId:'ignored'}]});assert.deepEqual(await x.run({action,schoolId},token),{status:200,body:{schools:[{id:schoolId,name:'시험초등학교'}]}});assert.deepEqual(x.calls,[['beagu_school_subscription_v1',{p_action:'add',p_token_hash:'b'.repeat(64),p_school_id:schoolId}]]);});
test('shared-code or low-level denial stays a denial',async()=>{assert.equal((await rig({error:'PERSONAL_LEVEL_REQUIRED'}).run({action,schoolId},token)).status,403)});
test('list, remove, cap, and service failures remain distinct',async()=>{const x=rig({schools:[]});assert.equal((await x.run({action:'school_subscription_list'},token)).status,200);assert.equal(x.calls[0][1].p_school_id,null);assert.equal((await x.run({action:'school_subscription_remove',schoolId},token)).status,200);assert.equal(x.calls[1][1].p_action,'remove');assert.equal((await rig({error:'SUBSCRIPTION_LIMIT'}).run({action,schoolId},token)).status,409);assert.equal((await rig(null,{}).run({action,schoolId},token)).status,503);});
