// #592: isolated public-input snapshot regression; no production access.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {staticReportInputs,captureStaticSources,assertStaticSourcesUnchanged} from '../scripts/stage-institution-reports.mjs';

const temp=await fs.mkdtemp(path.join(os.tmpdir(),'beagu-static-input-test-'));
try {
 const root=path.join(temp,'root'), snapshot=path.join(temp,'snapshot');
 for(const [i,p] of staticReportInputs.entries()){
  const file=path.join(root,p);
  await fs.mkdir(path.dirname(file),{recursive:true});
  await fs.writeFile(file,JSON.stringify({synthetic:i}));
 }
 const before=await captureStaticSources(root,snapshot);
 assert.equal(Object.keys(before).length,7);
 assertStaticSourcesUnchanged(before,await captureStaticSources(root));
 for(const p of staticReportInputs){
  const original=await fs.readFile(path.join(root,p));
  assert.deepEqual(await fs.readFile(path.join(snapshot,p)),original);
  assert.equal(before[p],createHash('sha256').update(original).digest('hex'));
  await fs.writeFile(path.join(root,p),'{"synthetic":"changed"}');
  assert.throws(()=>assertStaticSourcesUnchanged(before,{...before,[p]:'f'.repeat(64)}),/PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED/);
  const changed=await captureStaticSources(root);
  assert.throws(()=>assertStaticSourcesUnchanged(before,changed),/PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED/);
  assert.deepEqual(await fs.readFile(path.join(snapshot,p)),original);
  await fs.writeFile(path.join(root,p),original);
 }
 const missing={...before};delete missing[staticReportInputs[0]];
 assert.throws(()=>assertStaticSourcesUnchanged(before,missing),/PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED/);
 assert.throws(()=>assertStaticSourcesUnchanged(before,{...before,extra:'0'.repeat(64)}),/PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED/);
 assert.throws(()=>assertStaticSourcesUnchanged(before,{...before,[staticReportInputs[0]]:'bad'}),/PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED/);
 await assert.rejects(captureStaticSources(root,snapshot),{code:'EEXIST'});
 assertStaticSourcesUnchanged(before,await captureStaticSources(root));
 console.log('institution static inputs: snapshot and seven mutation regressions passed');
} finally {await fs.rm(temp,{recursive:true,force:true});}
