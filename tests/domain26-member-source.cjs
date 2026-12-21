'use strict';
// Isolated changes anywhere in the protected paths must fail closed.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const chain=require('./helpers/member-stage2-contract.cjs');
const read=p=>readFileSync(p,'utf8');
const files=chain.approved(read);
assert.equal(files.size,7);
assert.ok(!files.has('supabase/functions/unrelated/index.ts'));
chain.beforeUnified(read);
for(const path of files){
 assert.throws(()=>chain.approved(p=>read(p)+(p===path?' ':'')),/source|reviewed/);
}
console.log('PASS complete R4, #857, #855 and pre-login source equivalence; seven independent changes rejected');
