import assert from "node:assert/strict";
import {createLevelAuthorizer} from "../preview/beagu-v3/level-authorizer.mjs";
const token="a".repeat(64),digest="b".repeat(64);
let now=Date.parse("2026-12-11T00:00:00Z"),calls=0;
let row={access_level:2,expires_at:new Date(now+120000).toISOString(),identity_visitor_id:"visitor-fixture",identity_campaign:"2026"};
const make=(overrides={})=>createLevelAuthorizer({clock:()=>now,digestToken:async()=>digest,checkSession:async t=>{calls++;assert.equal(t,token);return row},...overrides});
const adapter=make(),anonymous=adapter.open(null),context=adapter.open(token);
assert.equal((await adapter.authorize(anonymous)).level,0);
assert.equal((await adapter.authorize(anonymous)).subject,"anonymous_public");
assert.equal(calls,0);
for(const bad of ["","bad",undefined,123,"A".repeat(64),token+","+token]){
 assert.equal(await adapter.authorize(adapter.open(bad)),null);
}
assert.equal(calls,0);
assert.equal(await adapter.authorize({level:2,subject:"forged"}),null);
assert.equal(await make().authorize(context),null);
const first=await adapter.authorize(context);
assert.equal(first.level,2);assert.equal(first.subject,"session_"+digest);
assert.equal(first.revision,0);assert.equal(calls,1);
assert.ok(!JSON.stringify(first).includes(token));assert.ok(!JSON.stringify(first).includes("visitor-fixture"));
assert.deepEqual(await adapter.authorize(context),first);assert.equal(calls,2);
row={...row,identity_visitor_id:"other-fixture"};
assert.equal((await adapter.authorize(context)).revision,1);
row={...row,access_level:1};
assert.equal((await adapter.authorize(context)).revision,2);
row={...row,expires_at:new Date(now+180000).toISOString()};
assert.equal((await adapter.authorize(context)).revision,3);
const good=row;
for(const bad of [null,{...good,access_level:3},{...good,access_level:"2"},{...good,expires_at:"bad"},{...good,expires_at:new Date(now).toISOString()},{...good,identity_visitor_id:undefined},{...good,identity_campaign:{}},{...good,level3_account_id:12}]){
 row=bad;assert.equal(await adapter.authorize(context),null);
}
row=good;
assert.equal(await adapter.authorize(context,{aborted:true}),null);
const interrupted=make({checkSession:async()=>{signal.aborted=true;return good}}),signal={aborted:false};
assert.equal(await interrupted.authorize(interrupted.open(token),signal),null);
const badHash=make({digestToken:async()=>token.slice(1)});
assert.equal(await badHash.authorize(badHash.open(token)),null);
const failing=make({checkSession:async()=>{throw Error("database unavailable")}});
await assert.rejects(()=>failing.authorize(failing.open(token)),/database unavailable/);
now+=60000;
assert.equal(await adapter.authorize(anonymous),null);
assert.throws(()=>createLevelAuthorizer({}));
console.log("PASS level authorizer: trusted contexts, Lv0 separation, current checks, revocation and identity changes");
