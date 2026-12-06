import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inspectOpenCourtCohort} from '../supabase/functions/_shared/open-court-ingest-v12805.mjs';
const cases=[
[[],[],{source:0,published:0,common:0,sourceOnly:0,publishedOnly:0}],
[['A000001'],[],{source:1,published:0,common:0,sourceOnly:1,publishedOnly:0}],
[['A000001'],[{school_id:'A000001'}],{source:1,published:1,common:1,sourceOnly:0,publishedOnly:0}],
[['A000001','A000002'],[{school_id:'A000001'},{school_id:'A000003'}],{source:2,published:2,common:1,sourceOnly:1,publishedOnly:1}],
[['A000001','A000002'],[{school_id:'A000001'}],{source:2,published:1,common:1,sourceOnly:1,publishedOnly:0}]];
for(const [source,edition,expected] of cases)assert.deepEqual(inspectOpenCourtCohort(source,edition),expected);
const source=Array.from({length:961},(_,i)=>'A'+String(i+1).padStart(6,'0'));
const edition=[...source.slice(0,731),...Array.from({length:38},(_,i)=>'B'+String(i+1).padStart(6,'0'))].map(school_id=>({school_id}));
assert.deepEqual(inspectOpenCourtCohort(source,edition),{source:961,published:769,common:731,sourceOnly:230,publishedOnly:38});
const code=fs.readFileSync('supabase/functions/_shared/open-court-ingest-v12805.mjs','utf8');
const guard=code.indexOf("if(coverage.publishedOnly>0)return {status:'PUBLISHED_SCHOOL_SOURCE_MISSING',counts:coverage};");
assert.ok(guard>=0&&guard<code.indexOf('const directory=new Map();')&&guard<code.indexOf('const full=buildOpenCourtMatrix('));
console.log('PASS: 7 cohort coverage and guard assertions');

// Existing validateSnapshot is tested separately; this structural regression
// verifies the exact directory guard precedes the matrix and registration.
assert.ok(code.includes("if(!expected.delete(id)||directory.has(id))fail('DIRECTORY_IDENTITY')"));
assert.ok(code.indexOf("if(expected.size)fail('DIRECTORY_IDENTITY')")<code.indexOf('const full=buildOpenCourtMatrix('));
