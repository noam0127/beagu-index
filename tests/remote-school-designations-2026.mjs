import assert from 'node:assert/strict';
import {projectRemoteSchoolDesignations2026 as project} from '../supabase/functions/_shared/remote-school-designations-2026.mjs';
for (const tier of [0,1,3,'2',null]) assert.deepEqual(project(['8722030'],tier),{});
assert.deepEqual(project(['8722030','7912021','8512066','7681031','AAAAAAA'],2),{remoteSchoolDesignations2026:{'8722030':'도서','7912021':'벽지','8512066':'도서','7681031':'접적'}});
assert.deepEqual(project(['__proto__'],2),{remoteSchoolDesignations2026:{}});
console.log('remote designation projection passed');
