'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {reviewReducedOffice,OFFICE,ADDRESS}=require('./helpers/596-reduced-office-release-contract.cjs');
const read=p=>fs.readFileSync(p,'utf8');
const staged=read('docs/596-office-public-projection-20261212.json');
// Overlay the proposed bytes on the runtime path, not a change to the real
// independent ledger. The central candidate must instead read its actual path.
const overlay=p=>p===OFFICE?staged:read(p);
const unrelated='data/private-survey.json',doc='docs/596-office-public-projection-20261212.json';
assert.deepEqual([...reviewReducedOffice(overlay,[OFFICE,ADDRESS,unrelated,doc])],[OFFICE]);
assert.deepEqual([...reviewReducedOffice(overlay,[OFFICE])],[OFFICE]);
assert.deepEqual([...reviewReducedOffice(()=>{throw Error('unexpected read');},[ADDRESS,unrelated,doc])],[]);
assert.throws(()=>reviewReducedOffice(read,[OFFICE]),/exact reduced office blob required/);
assert.throws(()=>reviewReducedOffice(p=>p===OFFICE?staged+' ':overlay(p),[OFFICE]),/exact reduced office blob required/);
assert.throws(()=>reviewReducedOffice(p=>p===OFFICE?JSON.stringify({...JSON.parse(staged),private_answers:['synthetic']}):overlay(p),[OFFICE]),/exact reduced office blob required/);
assert.throws(()=>reviewReducedOffice(p=>p===ADDRESS?overlay(p)+' ':overlay(p),[OFFICE]),/existing verified address dependency changed/);
assert.throws(()=>reviewReducedOffice(p=>p===ADDRESS?(()=>{throw Error('missing dependency')})():overlay(p),[OFFICE]),/missing dependency/);
console.log('PASS #596 reduced office runtime guard: exact 28 rows only, existing address dependency, no other path exemption');
