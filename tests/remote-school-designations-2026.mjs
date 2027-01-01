import assert from 'node:assert/strict';
import {projectRemoteSchoolDesignations2026 as project} from '../supabase/functions/_shared/remote-school-designations-2026.mjs';
// v2.02.45(석담님 2027-01-01 22:50 지시): 승진 가산점 지정은 Lv.2 이상(2·3)만. 비회원(0)·Lv.1 은 빈 객체.
for (const tier of [0,1,'0','1','x',null,undefined]) assert.deepEqual(project(['8722030'],tier),{});
for (const tier of [2,3,'2']) assert.deepEqual(project(['8722030','7912021','8512066','7681031','AAAAAAA'],tier),{remoteSchoolDesignations2026:{'8722030':'도서','7912021':'벽지','8512066':'도서','7681031':'접적'}});
assert.deepEqual(project(['__proto__'],2),{remoteSchoolDesignations2026:{}});
console.log('remote designation projection passed');

import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('supabase/functions/_shared/remote-school-designations-2026.mjs');
const map=JSON.parse(source.match(/const designationMap=Object.freeze\((\{[\s\S]*?\})\);/)[1]);
assert.equal(Object.keys(map).length,323);
assert.deepEqual(Object.values(map).reduce((a,v)=>(a[v]=(a[v]||0)+1,a),{}),{'도서':58,'벽지':209,'접적':56});
for(const [id,v] of Object.entries(map)){assert.match(id,/^[0-9]{7}$/);assert.deepEqual(project([id],2),{remoteSchoolDesignations2026:{[id]:v}});assert.deepEqual(project([id],3),{remoteSchoolDesignations2026:{[id]:v}});assert.deepEqual(project([id],1),{});assert.deepEqual(project([id],0),{});}
const sql=read('supabase/migrations/20261206230600_remote_school_designations_2026.sql');
assert.match(sql,/enable row level security/i);assert.match(sql,/revoke all on [^;]+ from public,anon,authenticated/i);assert.match(sql,/grant select on [^;]+ to service_role/i);
const api=read('supabase/functions/beagu-level-api/index.ts');
assert.match(api,/projectRemoteSchoolDesignations2026\(ids,tier\)/);
const browser=read('js/level-search.js');assert.match(browser,/if\(document\.hidden\)return;/);assert.match(browser,/if\(!batchCurrent\(\)\)return;/);assert.match(browser,/paintRemoteSchoolDesignation\(card,result\.remoteSchoolDesignations2026\?\.\[id\]/);assert.match(browser,/paintRemoteSchoolDesignation\(card,undefined,true\)/);
const archive=execFileSync('git',['archive','--format=tar','HEAD'],{maxBuffer:128*1024*1024});const names=execFileSync('tar',['-tf','-'],{input:archive,encoding:'utf8',maxBuffer:16*1024*1024});assert.doesNotMatch(names,/remote-school-designations-2026\.mjs|20261206230600_remote_school_designations_2026\.sql|dev\/remote-schools-2026\//);
console.log('PASS exact 323 mappings, Lv.2+ only tiers 2/3, RLS, guarded UI and private snapshot archive exclusion');
