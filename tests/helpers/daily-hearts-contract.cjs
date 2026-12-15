'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const digest=text=>createHash('sha256').update(text).digest('hex');
const sql='supabase/school-likes-v1.sql';
const entry='supabase/functions/beagu-level-api/index.ts';
function beforeDailyHearts(read){
 const before=execFileSync('git',['show','f6747de70c3e75603b1d5855203790cf2b84cbd6:'+entry],{encoding:'utf8',maxBuffer:4*1024*1024});
 const current=require('./member-stage2-contract.cjs').beforeUnified(read);
 assert.equal(digest(read(sql)),'20b14138c3ed2e17c58387dbf322675be9b804d2e818f4d9c4fe53bd54a064b5','reviewed KST heart migration');
 assert.equal(digest(current),'95784d3a861cfd07b009418a41dfb8d79fa44aacda1df362f31899efb6b0cd7d','reviewed daily hearts entrypoint');
 // Preserve the byte comparison with the deployed API outside these two changes.
 const markers=[['  // DEV-0760:', '  // National detail'],['   const {data:acc,error}', '   const {error:writeError}']];
 let restored=current;
 for(const [a,b] of markers){
  const part=s=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
  restored=restored.replace(part(current),part(before));
 }
 assert.equal(restored,before,'only heart handling and credential binding may differ');
 return restored;
}
module.exports={sql,beforeDailyHearts};
